#!/usr/bin/env python3
"""Build, validate, and export all 8 Frontier aircraft using SolidArc StudioKit.

Outputs:
  cad/solidarc/<Name>.solidarc   — Intact parametric SolidArc Sketcher v1 CAD documents
  public/cad/<key>.glb           — Frontier-aligned (+Z fwd, +Y up, +X port) binary glTF 2.0
                                   meshes with per-solid crease-angle normals & 0 textures.
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

CAD_DIR = Path(__file__).resolve().parent
REPO_DIR = CAD_DIR.parent
if str(CAD_DIR) not in sys.path:
    sys.path.insert(0, str(CAD_DIR))
if str(CAD_DIR / 'solidarc_kit') not in sys.path:
    sys.path.insert(0, str(CAD_DIR / 'solidarc_kit'))

import aero_cad as C  # noqa: E402
import ValidateSolidArc  # noqa: E402
from planes import (  # noqa: E402
    airbus_a400m,
    atr_72,
    bf109_g6,
    boeing_737,
    boeing_b17g,
    boeing_c17,
    douglas_c47,
    p38_lightning,
    p51d_mustang,
    spitfire_mk9,
)

CATALOGUE = [
    ('boeing_737', boeing_737),
    ('atr_72', atr_72),
    ('airbus_a400m', airbus_a400m),
    ('boeing_c17', boeing_c17),
    ('douglas_c47', douglas_c47),
    ('p51d_mustang', p51d_mustang),
    ('spitfire_mk9', spitfire_mk9),
    ('bf109_g6', bf109_g6),
    ('p38_lightning', p38_lightning),
    ('boeing_b17g', boeing_b17g),
]


def main() -> int:
    ap = argparse.ArgumentParser(description='Build Frontier aircraft via SolidArc CAD.')
    ap.add_argument('--only', nargs='*', help='Build only specific aircraft key(s) (e.g. boeing_737 atr_72)')
    ap.add_argument('--skip-solidarc', action='store_true', help='Skip writing .solidarc documents')
    args = ap.parse_args()

    only_set = set(args.only) if args.only else None
    items = [item for item in CATALOGUE if not only_set or item[0] in only_set]
    if not items:
        print(f'Unknown key {args.only!r}. Available: {[k for k, _ in CATALOGUE]}', file=sys.stderr)
        return 2

    solid_dir = CAD_DIR / 'solidarc'
    glb_dir = REPO_DIR / 'public' / 'cad'
    solid_dir.mkdir(parents=True, exist_ok=True)
    glb_dir.mkdir(parents=True, exist_ok=True)

    print('SolidArc CAD -> Frontier v8 Aircraft Build')
    print('-' * 108)
    print(f'{"KEY":<16} {"NAME":<18} {"BODIES":>7} {"TRIS":>8} {"VERTS":>8} {"GLB KB":>8} {"ARC KB":>8}  STATUS')
    print('-' * 108)

    t0 = time.time()
    total_faults = 0
    total_tris = 0
    total_glb = 0
    for key, mod in items:
        # 1. Intact parametric CAD part -> .solidarc (validated against SketcherDocumentCodec rules!)
        intact = mod.build(include_detached=False)
        arc_path = solid_dir / f'{intact.Name}.solidarc'
        faults = []
        facts = {'Bodies': len(intact.Solids)}
        if not args.skip_solidarc:
            doc = intact.Author()
            doc.Write(arc_path)
            faults, facts = ValidateSolidArc.ValidateDocument(arc_path)
            faults.extend(intact.CheckRig())
            leaks = C.check_open_solids(intact)
            if leaks:
                faults.append(f'{len(leaks)} open solid(s): {", ".join(leaks[:5])}')
        arc_kb = (arc_path.stat().st_size / 1024.0) if arc_path.exists() else 0.0

        # 2. Runtime crash-ready CAD part -> public/cad/<key>.glb
        runtime = mod.build(include_detached=True)
        rt_leaks = C.check_open_solids(runtime)
        if rt_leaks:
            faults.append(f'runtime {len(rt_leaks)} open solid(s): {", ".join(rt_leaks[:5])}')
        glb_path = glb_dir / f'{key}.glb'
        tris, verts, nbytes = C.write_frontier_glb(runtime, glb_path)
        glb_kb = nbytes / 1024.0
        total_tris += tris
        total_glb += nbytes
        total_faults += len(faults)

        status = 'ok' if not faults else f'{len(faults)} FAULT(S)'
        print(f'{key:<16} {intact.Name:<18} {facts.get("Bodies", 0):>7} {tris:>8} {verts:>8} {glb_kb:>8.1f} {arc_kb:>8.1f}  {status}')
        for flt in faults:
            print(f'    ! {flt}')

    print('-' * 108)
    print(f'{len(items)} aircraft · {total_tris:,} tris · {total_glb/1048576:.2f} MB GLB · {time.time() - t0:.1f} s')
    if total_faults:
        print(f'FAILED with {total_faults} fault(s).')
        return 1
    print('All .solidarc documents passed SolidArc decoder validation and all solids are closed/watertight.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
