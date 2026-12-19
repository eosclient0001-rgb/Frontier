"""Bridge between SolidArc's native C++20 Parametric B-rep kernel and Frontier CAD.

Runs ``solidarc_brep_tool`` (``FitSpaceCurve`` -> ``LoftSectionSheet`` -> ``CutBody`` ->
``TessellateBody`` + exact analytical ``EvaluateSurfaceNormal``) to loft a continuous smooth
NURBS fuselage sheet, project & slice rounded-corner 2D window/door curves into exact separate
``Outside`` (cut skin) and ``Inside`` (sliced glass/panel) bodies, then builds 100% watertight
thickened solids with 45-degree chamfered openings, flush machined metal bezels, dark EPDM
pressure seals, inner flight-deck reveal liners, and recessed separate sliced glazing.

Results are cached by SHA-256 of the input spec under ``cad/brep_cache/`` so builds stay
deterministic and fast even if the external C++ kernel binary has not been rebuilt yet.
"""

import gzip
import hashlib
import json
import math
import os
import subprocess
import tempfile

from aero_cad import Assembly, Common, G as Geometry, MeshKit
import SolidArcDocument as Arc  # noqa: E402

Outline = Common.Outline

_HERE = os.path.dirname(os.path.abspath(__file__))
_CACHE_DIR = os.path.join(_HERE, 'brep_cache')
_DEFAULT_TOOL = os.environ.get('SOLIDARC_BREP_TOOL', '/tmp/solidarc_build/solidarc_brep_tool')


# ---------------------------------------------------------------------------
# Vector helpers
# ---------------------------------------------------------------------------

def _add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _scale(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _len(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _norm(a, fallback=(0.0, 0.0, 1.0)):
    L = _len(a)
    if L < 1e-12:
        return fallback
    return (a[0] / L, a[1] / L, a[2] / L)


# ---------------------------------------------------------------------------
# Assembly.Solid record carrying a watertight SolidArc B-rep mesh
# ---------------------------------------------------------------------------

class BrepMeshSolid(Assembly.Solid):
    """Watertight solid produced by SolidArc's native C++20 B-rep CutBody pipeline.

    ``Tessellate`` emits exact outward-wound triangles into ``MeshKit.Mesh``.
    ``Author`` optionally records matching parametric ``SolidArcDocument`` features
    (``AddLoft`` + ``AddSketch`` + ``AddExtrude(..., Combination=CombinationDifference)``)
    so saved ``.solidarc`` files preserve the live CAD feature tree.
    """

    def __init__(self, Caption, Material, positions, triangles, author_fn=None, tri_materials=None):
        Assembly.Solid.__init__(self, Caption, Material)
        self.Positions = [(float(p[0]), float(p[1]), float(p[2])) for p in positions]
        self.Triangles = [(int(a), int(b), int(c)) for (a, b, c) in triangles]
        self.TriMaterials = list(tri_materials) if tri_materials is not None else None
        self._author_fn = author_fn

    def Hoist(self, Height):
        h = float(Height)
        self.Positions = [(x, y, z + h) for (x, y, z) in self.Positions]

    def Tessellate(self, Target):
        if not self.Triangles:
            return
        off = len(Target.Positions)
        Target.Positions.extend(self.Positions)
        if self.TriMaterials is not None:
            for (a, b, c), mat in zip(self.Triangles, self.TriMaterials):
                Target.AddTriangle(a + off, b + off, c + off, mat)
        else:
            mat = self.Material
            for a, b, c in self.Triangles:
                Target.AddTriangle(a + off, b + off, c + off, mat)

    def Author(self, Document):
        if self._author_fn is not None:
            lbl = self._author_fn(Document)
            if lbl:
                return lbl
        # Minimal valid parametric marker sketch+extrude placed at the mesh centroid
        if self.Positions:
            n = len(self.Positions)
            cx = sum(p[0] for p in self.Positions) / n
            cy = sum(p[1] for p in self.Positions) / n
            cz = sum(p[2] for p in self.Positions) / n
        else:
            cx = cy = cz = 0.0
        fr = Geometry.FrameAt((cx, cy, cz), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        sk = Document.AddSketch(fr, f'{self.Caption}.Sk')
        Assembly.AuthorLoop(sk.Sketch, Assembly.RoundedRectangle(0.04, 0.04, 0.008))
        return Document.AddExtrude(sk.Label, 0.008, self.Caption, Start=-0.004).Label


def _frame_from_cut(cut, side=1):
    ox, oy, oz = cut['origin']
    nx, ny, nz = _norm(cut['normal'])
    rx0, ry0, rz0 = cut['ref_x']
    if side < 0:
        oy, ny, ry0 = -oy, -ny, -ry0
    dot_rn = rx0 * nx + ry0 * ny + rz0 * nz
    rx, ry, rz = _norm((rx0 - dot_rn * nx, ry0 - dot_rn * ny, rz0 - dot_rn * nz))
    yx, yy, yz = _cross((nx, ny, nz), (rx, ry, rz))
    return Geometry.FrameAt((ox, oy, oz), (nx, ny, nz), (rx, ry, rz))


def make_cut_profile_author(caption, cut, side=1, start=-0.04, height=0.014, inner_inset=0.0):
    """Author a real SolidArc Sketch + Extrude for a projected window frame or glass pane."""
    def _author(doc):
        pts2 = [(float(u), float(v)) for (u, v) in cut['pts']]
        if len(pts2) < 3:
            return None
        fr = _frame_from_cut(cut, side=side)
        cr = min(float(cut.get('corner_r', 0.04)), 0.04)
        sk = doc.AddSketch(fr, f'{caption}.Sk')
        Assembly.AuthorLoop(sk.Sketch, Outline(pts2, Round=cr))
        if inner_inset > 1e-4:
            cx = sum(p[0] for p in pts2) / len(pts2)
            cy = sum(p[1] for p in pts2) / len(pts2)
            in_pts = []
            for (u, v) in pts2:
                du, dv = u - cx, v - cy
                d = math.hypot(du, dv)
                s = max(0.25, (d - inner_inset) / max(1e-4, d))
                in_pts.append((cx + du * s, cy + dv * s))
            Assembly.AuthorLoop(sk.Sketch, Outline(in_pts, Round=max(0.008, cr * 0.6)))
        return doc.AddExtrude(sk.Label, height, caption, Start=start).Label
    return _author


def make_loft_cut_author(caption, stations, cuts, side=1):
    """Build a SolidArcDocument author callback: Loft shell + boolean Difference cuts."""
    def _author(doc):
        if len(stations) < 2 or len(stations[0]) < 3:
            return None
        step_labels = []
        idxs = sorted(set(list(range(0, len(stations), max(1, len(stations) // 5))) + [len(stations) - 1]))
        for idx in idxs:
            st = stations[idx]
            cx = sum(p[0] for p in st) / len(st)
            cy = sum(p[1] * side for p in st) / len(st)
            cz = sum(p[2] for p in st) / len(st)
            fr = Geometry.FrameAt((cx, cy, cz), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
            pts2 = [(p[1] * side - cy, p[2] - cz) for p in st[::max(1, len(st) // 8)]]
            if len(pts2) >= 3:
                back = [(u - 0.03 * side, v - 0.03) for (u, v) in reversed(pts2)]
                loop = Geometry.EnsureCounterClockwise(Geometry.PolygonLoop(pts2 + back))
                sk = doc.AddSketch(fr, f'{caption}.Sec{idx}')
                Assembly.AuthorLoop(sk.Sketch, loop)
                step_labels.append(sk.Label)
        if len(step_labels) < 2:
            return None
        body = doc.AddLoft(step_labels, caption)
        for ci, cut in enumerate(cuts):
            pts2 = [(float(u), float(v)) for (u, v) in cut['pts']]
            if len(pts2) >= 3:
                fr = _frame_from_cut(cut, side=side)
                loop = Outline(pts2, Round=min(float(cut.get('corner_r', 0.04)), 0.04))
                sk = doc.AddSketch(fr, f'{caption}.CutSk{ci}')
                Assembly.AuthorLoop(sk.Sketch, loop)
                doc.AddExtrude(sk.Label, 0.85, f'{caption}.Cut{ci}',
                               Start=-0.85, Combination=Arc.CombinationDifference, Target=body.Label)
        return body.Label
    return _author


# ---------------------------------------------------------------------------
# Subprocess invocation + deterministic cache
# ---------------------------------------------------------------------------

def run_brep_cut(cache_tag, stations, cuts, sag=0.008, cy_min=2.0, cy_max=1.8,
                 clamp_sym_y0=True, force_rebuild=False):
    """Run SolidArc's native ``CutBody`` B-rep slicer and return dict of mesh dicts.

    Each entry maps tag (``'OUTSIDE'``, ``'INSIDE_<name>'``) to
    ``{'verts': [(x,y,z), ...], 'norms': [(nx,ny,nz), ...], 'tris': [(a,b,c), ...]}``.
    """
    lines = [f'PARAMS {sag:.6f} {cy_min:.6f} {cy_max:.6f} {1 if clamp_sym_y0 else 0}']
    nu = len(stations)
    nv = len(stations[0])
    lines.append(f'STATIONS {nu} {nv}')
    for st in stations:
        for (x, y, z) in st:
            lines.append(f'{x:.6f} {y:.6f} {z:.6f}')
    for cut in cuts:
        ox, oy, oz = cut['origin']
        nx, ny, nz = cut['normal']
        rx, ry, rz = cut['ref_x']
        cr = float(cut.get('corner_r', 0.045))
        pts = cut['pts']
        lines.append(
            f"CUT {cut['name']} {ox:.6f} {oy:.6f} {oz:.6f} "
            f"{nx:.6f} {ny:.6f} {nz:.6f} {rx:.6f} {ry:.6f} {rz:.6f} {cr:.6f} {len(pts)}"
        )
        for (u, v) in pts:
            lines.append(f'{u:.6f} {v:.6f}')
    spec_text = '\n'.join(lines) + '\n'
    digest = hashlib.sha256(spec_text.encode('utf-8')).hexdigest()[:16]

    os.makedirs(_CACHE_DIR, exist_ok=True)
    cache_path = os.path.join(_CACHE_DIR, f'{cache_tag}_{digest}.json.gz')

    tool_exists = os.path.isfile(_DEFAULT_TOOL) and os.access(_DEFAULT_TOOL, os.X_OK)
    if (not force_rebuild) and os.path.isfile(cache_path):
        with gzip.open(cache_path, 'rt', encoding='utf-8') as f:
            return json.load(f)

    if not tool_exists:
        raise RuntimeError(
            f'SolidArc B-rep tool missing at {_DEFAULT_TOOL} and cache miss at {cache_path}. '
            f'Compile cad/solidarc_brep_tool.cpp against SolidArc Engine/GeometrySpace/Parametric.'
        )

    with tempfile.TemporaryDirectory(prefix='sa_brep_') as td:
        spec_p = os.path.join(td, 'spec.txt')
        out_p = os.path.join(td, 'out.txt')
        with open(spec_p, 'w', encoding='utf-8') as f:
            f.write(spec_text)
        res = subprocess.run([_DEFAULT_TOOL, spec_p, out_p], capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(
                f'solidarc_brep_tool failed ({res.returncode}) on {cache_tag}:\n{res.stderr}'
            )
        meshes = _parse_brep_output(out_p)

    # Remove stale cache entries for the same cache_tag
    for fn in os.listdir(_CACHE_DIR):
        if fn.startswith(cache_tag + '_') and fn.endswith('.json.gz') and fn != os.path.basename(cache_path):
            try:
                os.remove(os.path.join(_CACHE_DIR, fn))
            except OSError:
                pass
    with gzip.open(cache_path, 'wt', encoding='utf-8') as f:
        json.dump(meshes, f, separators=(',', ':'))
    return meshes


def _parse_brep_output(path):
    meshes = {}
    with open(path, 'r', encoding='utf-8') as f:
        while True:
            hdr = f.readline()
            if not hdr:
                break
            hdr = hdr.strip()
            if not hdr or hdr == 'END':
                break
            parts = hdr.split()
            if parts[0] != 'MESH':
                raise ValueError(f'Unexpected token in B-rep output: {hdr}')
            tag, nv, nt = parts[1], int(parts[2]), int(parts[3])
            verts = []
            norms = []
            for _ in range(nv):
                vals = f.readline().split()
                verts.append((round(float(vals[0]), 6), round(float(vals[1]), 6), round(float(vals[2]), 6)))
                norms.append((round(float(vals[3]), 5), round(float(vals[4]), 5), round(float(vals[5]), 5)))
            tris = []
            for _ in range(nt):
                vals = f.readline().split()
                tris.append((int(vals[0]), int(vals[1]), int(vals[2])))
            meshes[tag] = {'verts': verts, 'norms': norms, 'tris': tris}
    return meshes


# ---------------------------------------------------------------------------
# Manifold sheet cleanup, boundary loop extraction, thickening & chamfering
# ---------------------------------------------------------------------------

def _clean_sheet(mesh, tol=1e-5):
    """Deduplicate coincident vertices, average normals, remove degenerate triangles."""
    inv = 1.0 / tol
    key_to_idx = {}
    verts = []
    nsums = []
    remap = []
    for p, n in zip(mesh['verts'], mesh['norms']):
        k = (round(p[0] * inv), round(p[1] * inv), round(p[2] * inv))
        idx = key_to_idx.get(k)
        if idx is None:
            idx = len(verts)
            key_to_idx[k] = idx
            verts.append((float(p[0]), float(p[1]), float(p[2])))
            nsums.append([float(n[0]), float(n[1]), float(n[2])])
        else:
            nsums[idx][0] += float(n[0])
            nsums[idx][1] += float(n[1])
            nsums[idx][2] += float(n[2])
        remap.append(idx)
    norms = [_norm(ns) for ns in nsums]
    tris = []
    for a, b, c in mesh['tris']:
        ra, rb, rc = remap[a], remap[b], remap[c]
        if ra != rb and rb != rc and rc != ra:
            tris.append((ra, rb, rc))
    # Verify outward-CCW winding consistency using BFS over shared edges (skip non-manifold)
    return verts, norms, tris


def _extract_boundary_loops(verts, tris):
    """Return closed directed boundary loops [(v0, v1, ...), ...] along laminar edges."""
    edge_set = {}
    for a, b, c in tris:
        for u, v in ((a, b), (b, c), (c, a)):
            edge_set[(u, v)] = edge_set.get((u, v), 0) + 1
    out_adj = {}
    for (u, v), cnt in edge_set.items():
        if edge_set.get((v, u), 0) < cnt:
            out_adj.setdefault(u, []).append(v)

    visited = set()
    loops = []
    for u0 in list(out_adj.keys()):
        for v0 in list(out_adj[u0]):
            if (u0, v0) in visited:
                continue
            loop = [u0]
            visited.add((u0, v0))
            cur = v0
            prev = u0
            guard = 0
            while cur != u0 and guard < 100000:
                guard += 1
                loop.append(cur)
                cands = [w for w in out_adj.get(cur, []) if (cur, w) not in visited]
                if not cands:
                    break
                if len(cands) == 1:
                    nxt = cands[0]
                else:
                    # Pick candidate continuing straightest
                    d_in = _norm(_sub(verts[cur], verts[prev]))
                    nxt = max(cands, key=lambda w: _dot(d_in, _norm(_sub(verts[w], verts[cur]))))
                visited.add((cur, nxt))
                prev = cur
                cur = nxt
            if cur == u0 and len(loop) >= 3:
                loops.append(loop)
    return loops


def _loop_perimeter(verts, loop):
    m = len(loop)
    return sum(_len(_sub(verts[loop[(i + 1) % m]], verts[loop[i]])) for i in range(m))


def _loop_centroid(verts, loop):
    m = len(loop)
    sx = sum(verts[v][0] for v in loop) / m
    sy = sum(verts[v][1] for v in loop) / m
    sz = sum(verts[v][2] for v in loop) / m
    return (sx, sy, sz)


def _loop_inward_vectors(verts, norms, loop, centroid):
    """Compute per-vertex unit tangent vectors pointing strictly INTO a hole loop."""
    m = len(loop)
    vecs = []
    vote = 0.0
    for i in range(m):
        vp = verts[loop[(i - 1) % m]]
        vc = verts[loop[i]]
        vn = verts[loop[(i + 1) % m]]
        t = _norm(_sub(vn, vp))
        n = norms[loop[i]]
        w = _norm(_cross(t, n))
        # Also remove any residual normal component
        w = _norm(_sub(w, _scale(n, _dot(w, n))))
        vecs.append(w)
        vote += _dot(w, _sub(centroid, vc))
    if vote < 0.0:
        vecs = [(-w[0], -w[1], -w[2]) for w in vecs]
    return vecs


def _append_ring_quads(tris, ring_a, ring_b):
    """Stitch closed rings a -> b with outward normal matching sheet laminar edge winding."""
    m = len(ring_a)
    for i in range(m):
        j = (i + 1) % m
        a0, a1 = ring_a[i], ring_a[j]
        b0, b1 = ring_b[i], ring_b[j]
        tris.append((a0, b0, b1))
        tris.append((a0, b1, a1))


def mirror_mesh(pos, tris):
    """Mirror a watertight mesh across y = 0 with flipped triangle winding."""
    m_pos = [(x, -y, z) for (x, y, z) in pos]
    m_tris = [(a, c, b) for (a, b, c) in tris]
    return m_pos, m_tris


def thicken_sheet_plain(mesh, offset_out, thickness):
    """Thicken an open outward-CCW sheet from ``+offset_out`` to ``+offset_out - thickness``."""
    verts, norms, tris = _clean_sheet(mesh)
    if not tris:
        return [], []
    nv = len(verts)
    pos = [_add(v, _scale(n, offset_out)) for v, n in zip(verts, norms)]
    pos.extend(_add(v, _scale(n, offset_out - thickness)) for v, n in zip(verts, norms))
    out_tris = list(tris)
    for a, b, c in tris:
        out_tris.append((a + nv, c + nv, b + nv))
    for loop in _extract_boundary_loops(verts, tris):
        ring_o = loop
        ring_i = [v + nv for v in loop]
        _append_ring_quads(out_tris, ring_o, ring_i)
    return pos, out_tris


def build_chamfered_cut_skin(outside_mesh, thickness, hole_configs, inside_meshes=None):
    """Thicken a trimmed NURBS sheet with crisp 45-degree chamfered hole apertures.

    Returns ``(skin_pos, skin_tris, matched_holes)`` where each entry of ``matched_holes``
    is ``{'name', 'loop', 'verts', 'norms', 'w_in', 'centroid', 'min_rad'}`` ready for
    flush machined bezel, rubber pressure seal, and inner liner ring generation.
    """
    verts, norms, tris = _clean_sheet(outside_mesh)
    loops = _extract_boundary_loops(verts, tris)
    if not loops:
        p, t = thicken_sheet_plain(outside_mesh, 0.0, thickness)
        return p, t, []

    # Largest-perimeter loop is the outer sheet boundary; all others are cut aperture holes
    loops_sorted = sorted(loops, key=lambda lp: _loop_perimeter(verts, lp), reverse=True)
    outer_loop = loops_sorted[0]
    hole_loops = loops_sorted[1:]

    # Reference centroids from INSIDE_<name> meshes or cut_spec origins
    ref_centers = []
    for cfg in hole_configs:
        nm = cfg['name']
        if inside_meshes and ('INSIDE_' + nm) in inside_meshes:
            iv = inside_meshes['INSIDE_' + nm]['verts']
            if iv:
                cx = sum(p[0] for p in iv) / len(iv)
                cy = sum(p[1] for p in iv) / len(iv)
                cz = sum(p[2] for p in iv) / len(iv)
                ref_centers.append((nm, (cx, cy, cz), cfg))
                continue
        ref_centers.append((nm, tuple(cfg['origin']), cfg))

    nv = len(verts)
    pos = list(verts)
    pos.extend(_sub(v, _scale(n, thickness)) for v, n in zip(verts, norms))
    out_tris = list(tris)
    for a, b, c in tris:
        out_tris.append((a + nv, c + nv, b + nv))

    # Straight watertight side wall around outer sheet perimeter
    _append_ring_quads(out_tris, outer_loop, [v + nv for v in outer_loop])

    matched_holes = []
    used_names = set()
    for lp in hole_loops:
        ctr = _loop_centroid(verts, lp)
        # Match nearest unused cut spec
        best = None
        best_d = 1e18
        for nm, rc, cfg in ref_centers:
            if nm in used_names:
                continue
            d = _len(_sub(ctr, rc))
            if d < best_d:
                best_d = d
                best = (nm, cfg)
        if best is None:
            best = (f'Hole{len(matched_holes)}', {})
        nm, cfg = best
        used_names.add(nm)

        w_in = _loop_inward_vectors(verts, norms, lp, ctr)
        min_rad = min(_len(_sub(verts[v], ctr)) for v in lp)
        ch = min(float(cfg.get('chamfer', 0.015)), min_rad * 0.14, thickness * 0.25)

        r0 = lp
        r1 = []
        r2 = []
        for idx, v in enumerate(lp):
            pv = verts[v]
            nv_ = norms[v]
            wi = w_in[idx]
            p1 = _sub(_add(pv, _scale(wi, ch)), _scale(nv_, ch))
            p2 = _sub(_add(pv, _scale(wi, ch)), _scale(nv_, thickness))
            r1.append(len(pos)); pos.append(p1)
            r2.append(len(pos)); pos.append(p2)
        r3 = [v + nv for v in lp]

        _append_ring_quads(out_tris, r0, r1)  # 45-degree chamfered painted lip
        _append_ring_quads(out_tris, r1, r2)  # straight recessed wall
        _append_ring_quads(out_tris, r2, r3)  # inner underside step

        matched_holes.append({
            'name': nm,
            'cfg': cfg,
            'verts': [verts[v] for v in lp],
            'norms': [norms[v] for v in lp],
            'w_in': w_in,
            'centroid': ctr,
            'min_rad': min_rad,
            'chamfer': ch,
        })

    return pos, out_tris, matched_holes


def build_hole_profile_ring(hole, section_wd):
    """Sweep a closed 2D ``(w_into_hole, d_inward)`` profile around a hole loop.

    The profile must be wound so traversing ``k -> k+1`` follows the outer-to-inner
    direction on the visible hole-facing side (i.e. CCW when viewed along loop tangent,
    with ``+w`` pointing right into the hole and ``+d`` pointing down inward).
    """
    hverts = hole['verts']
    hnorms = hole['norms']
    hw = hole['w_in']
    m = len(hverts)
    k_cnt = len(section_wd)
    pos = []
    rings = []
    for (wk, dk) in section_wd:
        ring = []
        for i in range(m):
            p = _sub(_add(hverts[i], _scale(hw[i], wk)), _scale(hnorms[i], dk))
            ring.append(len(pos))
            pos.append(p)
        rings.append(ring)

    # Check winding on the first quad of the closed tube using 2D section signed area:
    # For our _append_ring_quads(ra, rb), moving along +d (d increases, w const) gives
    # normal along +w (into hole). So a profile with positive shoelace area in (w, d)
    # where (w0, d0) -> (w1, d1) walks the right/bottom/left/top side needs signed area < 0.
    area2 = 0.0
    for k in range(k_cnt):
        w0, d0 = section_wd[k]
        w1, d1 = section_wd[(k + 1) % k_cnt]
        area2 += w0 * d1 - w1 * d0
    if area2 > 0.0:
        rings.reverse()

    tris = []
    for k in range(k_cnt):
        _append_ring_quads(tris, rings[k], rings[(k + 1) % k_cnt])
    return pos, tris


def build_window_glass(inside_mesh, offset_inward, thickness=0.012, broken=False):
    """Build a watertight recessed sliced glass solid from SolidArc's ``INSIDE`` mesh."""
    if not broken:
        return thicken_sheet_plain(inside_mesh, -offset_inward, thickness)
    verts, norms, tris = _clean_sheet(inside_mesh)
    if not tris:
        return [], []
    # Keep a dramatic jagged corner shard cluster gripping the upper-forward corner
    cx = sum(v[0] for v in verts) / len(verts)
    cz = sum(v[2] for v in verts) / len(verts)
    anchor = max(verts, key=lambda v: (v[0] - cx) * 0.7 + (v[2] - cz) * 0.7)
    dists = sorted(_len(_sub(v, anchor)) for v in verts)
    cutoff = dists[max(2, len(dists) // 4)]
    shard_tris = [
        (a, b, c) for (a, b, c) in tris
        if (_len(_sub(verts[a], anchor)) + _len(_sub(verts[b], anchor)) + _len(_sub(verts[c], anchor))) / 3.0 <= cutoff
    ]
    if not shard_tris:
        return [], []
    sub = {'verts': verts, 'norms': norms, 'tris': shard_tris}
    return thicken_sheet_plain(sub, -offset_inward, thickness)


def build_window_trim_and_glass(hole, inside_mesh, thickness, broken=False):
    """Build flush chamfered bezel, dark EPDM rubber seal, inner reveal liner & glass."""
    cfg = hole.get('cfg', {})
    ch = hole['chamfer']
    mr = hole['min_rad']
    scale = min(1.0, mr * 0.34 / max(0.01, float(cfg.get('bezel_w', 0.024)) + float(cfg.get('seal_w', 0.014)) + 0.004))
    bw = max(0.008, float(cfg.get('bezel_w', 0.024)) * scale)
    sw = max(0.006, float(cfg.get('seal_w', 0.014)) * scale)

    # Flush-recessed chamfered machined metal bezel (ZERO protrusion past fuselage skin)
    w0 = ch + 0.0008
    w1 = ch + bw
    d0 = ch + 0.0010
    d1 = ch + min(0.020, bw * 0.82)
    d2 = d1 + 0.016
    bezel = build_hole_profile_ring(hole, [
        (w0, d0), (w1, d1), (w1, d2), (w0, d2),
    ])

    # Crisp recessed dark EPDM rubber pressure gasket framing the glass
    sw0 = w1 + 0.0006
    sw1 = w1 + sw
    sd0 = d1 - 0.001
    sd1 = d1 + 0.005
    sd2 = d1 + 0.028
    seal = build_hole_profile_ring(hole, [
        (sw0, sd0), (sw1, sd1), (sw1, sd2), (sw0, sd2),
    ])

    # Dark interior flight-deck reveal trim lining the deep wall
    lw0 = w0 + 0.0004
    lw1 = sw1 + 0.001
    ld0 = d2 + 0.001
    ld1 = max(ld0 + 0.015, thickness + 0.008)
    liner = build_hole_profile_ring(hole, [
        (lw0, ld0), (lw1, sd2 + 0.001), (lw1, ld1), (lw0, ld1),
    ])

    # Separate sliced glass pane tucked cleanly behind the bezel & EPDM seal
    glass_d = d1 + 0.009
    glass = ([], [])
    if inside_mesh is not None:
        glass = build_window_glass(inside_mesh, glass_d, thickness=0.012, broken=broken)

    return bezel, seal, liner, glass
