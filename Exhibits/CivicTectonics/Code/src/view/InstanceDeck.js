/*============================================================================================================================================
                                                          INSTANCEDECK.JS
============================================================================================================================================*/
// 🧩 Batches every primitive into per-building, per-surface instanced draws and rewrites visible transforms per view state.

import * as THREE from "three";
import { SURFACE_CATALOGUE } from "../blueprint/SurfaceCatalogue.js";
import { EvaluatePresentation } from "../presentation/PresentationFilter.js";

const AXIS_Y = new THREE.Vector3(0, 1, 0);
const GLASS_SURFACES = new Set(["glass", "glassLobby", "glassBroken", "glassBalustrade", "carGlass", "water"]);
const NO_CAST_SURFACES = new Set(["lightWarm", "lightCool", "beacons", "signage", "ember", "glass", "glassLobby", "glassBalustrade", "carGlass", "water", "foliage"]);

function ComposeBaseMatrix(Primitive, Target, Offset)
{
    const Position = new THREE.Vector3();
    const Scale = new THREE.Vector3();
    const Quaternion = new THREE.Quaternion();
    const Euler = new THREE.Euler();

    if (Primitive.type === "segment")
    {
        const Start = new THREE.Vector3(Primitive.ax, Primitive.ay, Primitive.az);
        const End = new THREE.Vector3(Primitive.bx, Primitive.by, Primitive.bz);
        const Direction = new THREE.Vector3().subVectors(End, Start);
        const Length = Direction.length() || 0.001;
        Position.copy(Start).addScaledVector(Direction, 0.5);
        Quaternion.setFromUnitVectors(AXIS_Y, Direction.normalize());
        Scale.set(Primitive.radius * 2, Length, Primitive.radius * 2);
    }
    else
    {
        Position.set(Primitive.x, Primitive.y, Primitive.z);
        Scale.set(Primitive.sx, Primitive.sy, Primitive.sz);
        Euler.set(Primitive.rx ?? 0, Primitive.ry ?? 0, Primitive.rz ?? 0);
        Quaternion.setFromEuler(Euler);
    }

    const Matrix = new THREE.Matrix4().compose(Position, Quaternion, Scale);
    Matrix.toArray(Target, Offset);
}

function WriteRevealMatrix(Primitive, Reveal, Target, Offset)
{
    const Position = new THREE.Vector3();
    const Scale = new THREE.Vector3();
    const Quaternion = new THREE.Quaternion();
    const Euler = new THREE.Euler();

    if (Primitive.type === "segment")
    {
        const StartX = Primitive.ax, StartY = Primitive.ay, StartZ = Primitive.az;
        const DirectionX = (Primitive.bx - Primitive.ax) * Reveal;
        const DirectionY = (Primitive.by - Primitive.ay) * Reveal;
        const DirectionZ = (Primitive.bz - Primitive.az) * Reveal;
        const Length = Math.hypot(DirectionX, DirectionY, DirectionZ) || 0.001;
        Position.set(StartX + DirectionX / 2, StartY + DirectionY / 2, StartZ + DirectionZ / 2);
        Quaternion.setFromUnitVectors(AXIS_Y, new THREE.Vector3(DirectionX / Length, DirectionY / Length, DirectionZ / Length));
        Scale.set(Primitive.radius * 2, Length, Primitive.radius * 2);
    }
    else
    {
        let Height = Primitive.sy;
        let CentreY = Primitive.y;
        if (Primitive.reveal === "growY")
        {
            Height = Primitive.sy * Reveal;
            CentreY = Primitive.y - Primitive.sy / 2 + Height / 2;
        }
        Position.set(Primitive.x, CentreY, Primitive.z);
        Scale.set(Primitive.sx, Height, Primitive.sz);
        Euler.set(Primitive.rx ?? 0, Primitive.ry ?? 0, Primitive.rz ?? 0);
        Quaternion.setFromEuler(Euler);
    }

    const Matrix = new THREE.Matrix4().compose(Position, Quaternion, Scale);
    Matrix.toArray(Target, Offset);
}

function GeometryFor(Primitive, Geometries)
{
    if (Primitive.type === "segment") return Geometries.cylinder;
    if (Primitive.type === "sphere") return Geometries.sphere;
    if (Primitive.type === "chunk") return Geometries.chunks[(Primitive.variant ?? 0) % Geometries.chunks.length];
    return Geometries.box;
}

export function CreateInstanceDeck(Data, Scene, Materials)
{
    const Group = new THREE.Group();
    Group.name = "PrimitiveDeck";
    Scene.add(Group);

    const Geometries = {
        box: new THREE.BoxGeometry(1, 1, 1),
        cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false),
        sphere: new THREE.SphereGeometry(0.5, 10, 7),
        chunks: [
            new THREE.DodecahedronGeometry(0.5, 0),
            new THREE.IcosahedronGeometry(0.5, 0),
            new THREE.OctahedronGeometry(0.5, 0),
            new THREE.DodecahedronGeometry(0.5, 0)
        ]
    };

    const BatchMap = new Map();
    for (const Primitive of Data.primitives)
    {
        const GeometryCategory = Primitive.type === "chunk" ? `chunk${(Primitive.variant ?? 0) % Geometries.chunks.length}` : Primitive.type;
        const Key = `${Primitive.building}|${Primitive.surface}|${GeometryCategory}`;
        let Batch = BatchMap.get(Key);
        if (!Batch)
        {
            Batch = { key: Key, primitiveType: Primitive.type, surface: Primitive.surface, items: [], baseMatrices: null, baseColours: null, mesh: null };
            BatchMap.set(Key, Batch);
        }
        Batch.items.push(Primitive);
    }

    const Meshes = [];
    const HeroMaterials = [];
    let TotalInstances = 0;
    const HeroId = Data.city?.hero?.id ?? -1;

    for (const Batch of BatchMap.values())
    {
        const Count = Batch.items.length;
        const Colour = new THREE.Color();
        const Matrices = new Float32Array(Count * 16);
        const Colours = new Float32Array(Count * 3);
        const Surface = SURFACE_CATALOGUE[Batch.surface] || SURFACE_CATALOGUE.concreteWall;

        for (let Index = 0; Index < Count; ++Index)
        {
            const Primitive = Batch.items[Index];
            ComposeBaseMatrix(Primitive, Matrices, Index * 16);
            Colour.setHex(Surface.colour);
            Colours[Index * 3] = Colour.r * Primitive.shade;
            Colours[Index * 3 + 1] = Colour.g * Primitive.shade;
            Colours[Index * 3 + 2] = Colour.b * Primitive.shade;
        }

        Batch.baseMatrices = Matrices;
        Batch.baseColours = Colours;

        const SourceMaterial = Materials[Batch.surface] || Materials.concreteWall;
        const IsHero = Batch.items[0].building === HeroId;
        const Material = IsHero ? SourceMaterial.clone() : SourceMaterial;
        if (IsHero) HeroMaterials.push(Material);
        const Mesh = new THREE.InstancedMesh(GeometryFor(Batch.items[0], Geometries), Material, Count);
        Mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        Mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Count * 3), 3);
        Mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        Mesh.frustumCulled = false;
        Mesh.castShadow = !NO_CAST_SURFACES.has(Batch.surface);
        Mesh.receiveShadow = true;
        Mesh.userData.batch = Batch;
        Mesh.userData.building = Batch.items[0].building;
        Mesh.renderOrder = GLASS_SURFACES.has(Batch.surface) ? 4 : 0;
        Mesh.name = Batch.key;
        Group.add(Mesh);
        Batch.mesh = Mesh;
        Meshes.push(Mesh);
        TotalInstances += Count;
    }

    const Update = (View) =>
    {
        let Visible = 0;
        for (const Mesh of Meshes)
        {
            const Batch = Mesh.userData.batch;
            const Items = Batch.items;
            const BaseMatrices = Batch.baseMatrices;
            const BaseColours = Batch.baseColours;
            const MatrixArray = Mesh.instanceMatrix.array;
            const ColourArray = Mesh.instanceColor.array;
            let Cursor = 0;

            for (let Index = 0; Index < Items.length; ++Index)
            {
                const Primitive = Items[Index];
                const Presentation = EvaluatePresentation(Primitive, View);
                if (!Presentation) continue;

                const TargetOffset = Cursor * 16;
                if (Presentation.reveal >= 0.999)
                {
                    MatrixArray.set(BaseMatrices.subarray(Index * 16, Index * 16 + 16), TargetOffset);
                }
                else
                {
                    WriteRevealMatrix(Primitive, Presentation.reveal, MatrixArray, TargetOffset);
                }

                const SourceColour = Index * 3;
                const TargetColour = Cursor * 3;
                ColourArray[TargetColour] = BaseColours[SourceColour] * Presentation.soot;
                ColourArray[TargetColour + 1] = BaseColours[SourceColour + 1] * Presentation.soot;
                ColourArray[TargetColour + 2] = BaseColours[SourceColour + 2] * Presentation.soot;

                ++Cursor;
            }

            Mesh.count = Cursor;
            Mesh.instanceMatrix.needsUpdate = true;
            Mesh.instanceColor.needsUpdate = true;
            Visible += Cursor;
        }
        return { visibleInstances: Visible, drawCalls: Meshes.length };
    };

    const SetClipping = (Plane) =>
    {
        for (const Material of HeroMaterials)
        {
            Material.clippingPlanes = Plane ? [Plane] : null;
            Material.clipShadows = true;
            Material.needsUpdate = true;
        }
    };

    const Dispose = () =>
    {
        Scene.remove(Group);
        for (const Mesh of Meshes)
        {
            if (Mesh.material && HeroMaterials.includes(Mesh.material)) Mesh.material.dispose();
            Mesh.geometry.dispose?.();
            if (Mesh.instanceColor) Mesh.instanceColor = null;
        }
        Object.values(Geometries).flat().forEach(Geometry => Geometry.dispose?.());
    };

    return { group: Group, update: Update, dispose: Dispose, setClipping: SetClipping, meshCount: Meshes.length, instanceCount: TotalInstances };
}
