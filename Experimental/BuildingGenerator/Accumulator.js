//============================================================================================================================================
//                                                              ACCUMULATOR.JS
//============================================================================================================================================
// 🧩 Writes building geometry straight into per-part, per-surface buffers: one render call per surface per part, however many sills, balusters
// or treads a level holds. Boxes are written directly (24 vertices); other shapes are appended from three.js geometry. UVs are in metres,
// projected on the dominant axis of each vertex normal, so brick courses line up across every wall piece.

import { THREE } from "../Shared/Studio/Render.js";

const Corners = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
];

const Scratch = new THREE.Vector3(), ScratchNormal = new THREE.Vector3(), NormalRotation = new THREE.Matrix3();

// Placement helpers (all rotations are about the vertical axis unless named).
export function Place(X = 0, Y = 0, Z = 0, Turn = 0)
{
  const Placement = new THREE.Matrix4().makeRotationY(Turn);
  Placement.setPosition(X, Y, Z);
  return Placement;
}

export function Within(Outer, X = 0, Y = 0, Z = 0, Turn = 0)
{
  return Outer.clone().multiply(Place(X, Y, Z, Turn));
}

export function Tilt(Outer, AboutX = 0, AboutZ = 0)
{
  const Rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(AboutX, 0, AboutZ));
  return Outer.clone().multiply(Rotation);
}

export class Accumulator
{
  constructor(Library, Prefix)
  {
    this.Library = Library;
    this.Prefix = Prefix;
    this.Buckets = new Map();
    this.Rows = [];
    this.RowIds = new Set();
    this.Extras = [];
    this.Counts = { Windows: 0, Doors: 0, Balconies: 0, Risers: 0, Shops: 0, Props: 0 };
  }

  // Outliner rows, in construction order. Id is relative to the building ("L3/Facade").
  Describe(Id, Label, Note = "", Symbol = "Box")
  {
    const Full = Id ? this.Prefix + "/" + Id : this.Prefix;
    if (this.RowIds.has(Full))
    {
      const Row = this.Rows.find((Entry) => Entry.Id === Full);
      if (Note) Row.Note = Note;
      return Full;
    }
    this.RowIds.add(Full);
    this.Rows.push({ Id: Full, Label, Note, Symbol });
    return Full;
  }

  Bucket(Part, Surface)
  {
    const Key = Part + "|" + Surface;
    let Bucket = this.Buckets.get(Key);
    if (!Bucket)
    {
      Bucket = { Part, Surface, Positions: [], Normals: [], Uvs: [], Indices: [], KeepUv: this.Library.KeepsUv(Surface) };
      this.Buckets.set(Key, Bucket);
    }
    return Bucket;
  }

  // Box centred at (X, Y, Z) of size (SX, SY, SZ) in the placement's space.
  Box(Part, Surface, Placement, X, Y, Z, SX, SY, SZ)
  {
    if (SX <= 0.0005 || SY <= 0.0005 || SZ <= 0.0005) return;
    const Bucket = this.Bucket(Part, Surface);
    const E = Placement.elements;
    const HX = SX / 2, HY = SY / 2, HZ = SZ / 2;
    for (const Face of Corners)
    {
      const Base = Bucket.Positions.length / 3;
      const N = Face[4];
      const NX = E[0] * N[0] + E[4] * N[1] + E[8] * N[2];
      const NY = E[1] * N[0] + E[5] * N[1] + E[9] * N[2];
      const NZ = E[2] * N[0] + E[6] * N[1] + E[10] * N[2];
      const AX = Math.abs(NX), AY = Math.abs(NY), AZ = Math.abs(NZ);
      for (let At = 0; At < 4; At++)
      {
        const C = Face[At];
        const LX = X + C[0] * HX, LY = Y + C[1] * HY, LZ = Z + C[2] * HZ;
        const WX = E[0] * LX + E[4] * LY + E[8] * LZ + E[12];
        const WY = E[1] * LX + E[5] * LY + E[9] * LZ + E[13];
        const WZ = E[2] * LX + E[6] * LY + E[10] * LZ + E[14];
        Bucket.Positions.push(WX, WY, WZ);
        Bucket.Normals.push(NX, NY, NZ);
        if (Bucket.KeepUv) Bucket.Uvs.push(At === 1 || At === 2 ? 1 : 0, At >= 2 ? 1 : 0);
        else if (AY >= AX && AY >= AZ) Bucket.Uvs.push(WX, WZ);
        else if (AX >= AZ) Bucket.Uvs.push(NX > 0 ? -WZ : WZ, WY);
        else Bucket.Uvs.push(NZ > 0 ? WX : -WX, WY);
      }
      Bucket.Indices.push(Base, Base + 1, Base + 2, Base, Base + 2, Base + 3);
    }
  }

  // Box from corner to corner (axis-aligned in the placement's space).
  Span(Part, Surface, Placement, X0, Y0, Z0, X1, Y1, Z1)
  {
    this.Box(Part, Surface, Placement, (X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2, Math.abs(X1 - X0), Math.abs(Y1 - Y0), Math.abs(Z1 - Z0));
  }

  // Box laid between two points in the placement's XZ plane at height Y (rails, beams, kerbs).
  Beam(Part, Surface, Placement, AX, AZ, BX, BZ, Y, Height, Width)
  {
    const Length = Math.hypot(BX - AX, BZ - AZ);
    if (Length < 0.001) return;
    const Turn = Math.atan2(-(BZ - AZ), BX - AX);
    this.Box(Part, Surface, Within(Placement, (AX + BX) / 2, Y, (AZ + BZ) / 2, Turn), 0, 0, 0, Length, Height, Width);
  }

  // Box between two arbitrary 3D points (inclined rails, stringers, braces).
  Strut(Part, Surface, Placement, From, To, Height, Width)
  {
    const A = new THREE.Vector3(...From), B = new THREE.Vector3(...To);
    const Length = A.distanceTo(B);
    if (Length < 0.001) return;
    const Direction = B.clone().sub(A).normalize();
    const Rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), Direction);
    const Local = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), Rotation, new THREE.Vector3(1, 1, 1));
    this.Box(Part, Surface, Placement.clone().multiply(Local), 0, 0, 0, Length, Height, Width);
  }

  // Appends any three.js geometry under a placement.
  Shape(Part, Surface, Geometry, Placement)
  {
    const Bucket = this.Bucket(Part, Surface);
    const Position = Geometry.attributes.position, Normal = Geometry.attributes.normal, Uv = Geometry.attributes.uv;
    if (!Normal) Geometry.computeVertexNormals();
    const Normals = Geometry.attributes.normal;
    NormalRotation.getNormalMatrix(Placement);
    const Base = Bucket.Positions.length / 3;
    for (let At = 0; At < Position.count; At++)
    {
      Scratch.fromBufferAttribute(Position, At).applyMatrix4(Placement);
      ScratchNormal.fromBufferAttribute(Normals, At).applyMatrix3(NormalRotation).normalize();
      Bucket.Positions.push(Scratch.x, Scratch.y, Scratch.z);
      Bucket.Normals.push(ScratchNormal.x, ScratchNormal.y, ScratchNormal.z);
      if (Bucket.KeepUv && Uv) Bucket.Uvs.push(Uv.getX(At), Uv.getY(At));
      else
      {
        const AX = Math.abs(ScratchNormal.x), AY = Math.abs(ScratchNormal.y), AZ = Math.abs(ScratchNormal.z);
        if (AY >= AX && AY >= AZ) Bucket.Uvs.push(Scratch.x, Scratch.z);
        else if (AX >= AZ) Bucket.Uvs.push(ScratchNormal.x > 0 ? -Scratch.z : Scratch.z, Scratch.y);
        else Bucket.Uvs.push(ScratchNormal.z > 0 ? Scratch.x : -Scratch.x, Scratch.y);
      }
    }
    if (Geometry.index)
    {
      const Index = Geometry.index;
      for (let At = 0; At < Index.count; At++) Bucket.Indices.push(Base + Index.getX(At));
    }
    else
    {
      for (let At = 0; At < Position.count; At++) Bucket.Indices.push(Base + At);
    }
  }

  // Flat four-cornered face (points given counter-clockwise seen from the front), both sides optional.
  Quad(Part, Surface, Placement, A, B, C, D, BothSides = false)
  {
    const Geometry = new THREE.BufferGeometry();
    const Points = BothSides ? [...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C] : [...A, ...B, ...C, ...A, ...C, ...D];
    Geometry.setAttribute("position", new THREE.Float32BufferAttribute(Points, 3));
    Geometry.computeVertexNormals();
    this.Shape(Part, Surface, Geometry, Placement);
  }

  // Additions that need their own surface (signs with unique textures).
  Extra(Part, Addition)
  {
    Addition.userData.Part = Part;
    this.Extras.push(Addition);
  }

  // Builds one group per part.
  Construct()
  {
    const Groups = new globalThis.Map();
    const Group = (Part) =>
    {
      if (!Groups.has(Part))
      {
        const Holder = new THREE.Group();
        Holder.name = Part;
        Holder.userData.PartId = Part;
        Groups.set(Part, Holder);
      }
      return Groups.get(Part);
    };
    let Triangles = 0;
    for (const Bucket of this.Buckets.values())
    {
      if (!Bucket.Indices.length) continue;
      const Geometry = new THREE.BufferGeometry();
      Geometry.setAttribute("position", new THREE.Float32BufferAttribute(Bucket.Positions, 3));
      Geometry.setAttribute("normal", new THREE.Float32BufferAttribute(Bucket.Normals, 3));
      Geometry.setAttribute("uv", new THREE.Float32BufferAttribute(Bucket.Uvs, 2));
      Geometry.setIndex(Bucket.Indices.length > 65535 ? new THREE.Uint32BufferAttribute(Bucket.Indices, 1) : new THREE.Uint16BufferAttribute(Bucket.Indices, 1));
      if (Bucket.Positions.length / 3 > 65535) Geometry.setIndex(new THREE.Uint32BufferAttribute(Bucket.Indices, 1));
      Geometry.computeBoundingSphere();
      const Solid = new THREE.Mesh(Geometry, this.Library.Resolve(Bucket.Surface));
      const Shadowed = this.Library.CastsShadow(Bucket.Surface);
      Solid.castShadow = Shadowed;
      Solid.receiveShadow = true;
      Solid.userData.Surface = Bucket.Surface;
      Group(Bucket.Part).add(Solid);
      Triangles += Bucket.Indices.length / 3;
    }
    for (const Addition of this.Extras) Group(Addition.userData.Part).add(Addition);
    return { Groups, Triangles };
  }
}
