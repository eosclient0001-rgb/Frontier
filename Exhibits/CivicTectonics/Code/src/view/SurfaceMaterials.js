/*============================================================================================================================================
                                                          SURFACEMATERIALS.JS
============================================================================================================================================*/
// 🧩 Three.js material construction from the blueprint surface catalogue, with per-surface texture repeats.

import * as THREE from "three";
import { SURFACE_CATALOGUE } from "../blueprint/SurfaceCatalogue.js";

const GLASS_KEYS = new Set(["glass", "glassLobby", "glassBroken", "glassBalustrade", "carGlass", "water"]);
const EMISSIVE_KEYS = new Set(["lightWarm", "lightCool", "beacons", "signage", "ember"]);

export function CreateSurfaceMaterials(TextureAtlas)
{
    const Materials = {};

    for (const [Key, Definition] of Object.entries(SURFACE_CATALOGUE))
    {
        const Parameters = {
            color: 0xffffff,
            roughness: Definition.roughness,
            metalness: Definition.metalness,
            envMapIntensity: Definition.envIntensity ?? 1.0
        };

        if (GLASS_KEYS.has(Key))
        {
            const Material = new THREE.MeshPhysicalMaterial({
                ...Parameters,
                transmission: 0,
                transparent: true,
                opacity: Definition.transparency ?? 0.5,
                depthWrite: false,
                side: THREE.DoubleSide,
                clearcoat: 1.0,
                clearcoatRoughness: 0.06,
                ior: 1.52,
                specularIntensity: 1.0
            });
            Material.userData.isGlass = true;
            Materials[Key] = Material;
            continue;
        }

        const Material = new THREE.MeshStandardMaterial(Parameters);

        if (EMISSIVE_KEYS.has(Key))
        {
            Material.emissive = new THREE.Color(Definition.emissive ?? Definition.colour);
            Material.emissiveIntensity = Definition.emissiveStrength ?? 1.5;
            Material.toneMapped = true;
        }

        if (Definition.texture && TextureAtlas[Definition.texture])
        {
            const Source = TextureAtlas[Definition.texture];
            const Map = Source.Map.clone();
            Map.needsUpdate = true;
            Map.repeat.set(Definition.textureRepeat[0], Definition.textureRepeat[1]);
            Material.map = Map;

            const NormalMap = Source.NormalMap.clone();
            NormalMap.needsUpdate = true;
            NormalMap.repeat.copy(Map.repeat);
            Material.normalMap = NormalMap;
            Material.normalScale = new THREE.Vector2(Definition.normalStrength, Definition.normalStrength);
        }

        Materials[Key] = Material;
    }

    return Materials;
}

export function DisposeSurfaceMaterials(Materials)
{
    for (const Material of Object.values(Materials))
    {
        if (Material.map) Material.map.dispose();
        if (Material.normalMap) Material.normalMap.dispose();
        Material.dispose();
    }
}
