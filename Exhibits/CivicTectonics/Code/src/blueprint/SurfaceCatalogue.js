/*============================================================================================================================================
                                                          SURFACECATALOGUE.JS
============================================================================================================================================*/
// 🧩 Physical surface definitions for the structural, envelope, mechanical and interior vocabulary. Render-agnostic colours only.

// 📝 `textureRepeat` is the number of texture tiles across a unit-box face; larger civil elements receive higher repeats so
//    procedural grain stays at a plausible physical scale without a per-instance UV shader.
export const SURFACE_CATALOGUE = {
    concreteSlab:      { colour: 0xb3ac9e, roughness: 0.93, metalness: 0.02, texture: "concrete",     textureRepeat: [7.0, 7.0], normalStrength: 0.55 },
    concreteColumn:    { colour: 0xaca596, roughness: 0.91, metalness: 0.02, texture: "concrete",     textureRepeat: [1.6, 2.4], normalStrength: 0.55 },
    concreteWall:      { colour: 0xb6afa1, roughness: 0.92, metalness: 0.02, texture: "concrete",     textureRepeat: [4.0, 3.0], normalStrength: 0.5 },
    concreteSoffit:    { colour: 0xbfb8aa, roughness: 0.94, metalness: 0.02, texture: "concreteFine", textureRepeat: [5.0, 4.0], normalStrength: 0.4 },
    concreteFoundation:{ colour: 0x9c968b, roughness: 0.96, metalness: 0.02, texture: "concrete",     textureRepeat: [3.0, 3.0], normalStrength: 0.7 },
    rebar:             { colour: 0x8a5a36, roughness: 0.62, metalness: 0.55, texture: "rust",         textureRepeat: [1.0, 1.0], normalStrength: 0.4 },
    rebarBright:       { colour: 0x9b6440, roughness: 0.55, metalness: 0.6,  texture: "rust",         textureRepeat: [1.0, 1.0], normalStrength: 0.4 },
    structuralSteel:   { colour: 0x3b4046, roughness: 0.45, metalness: 0.85, texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    galvanisedDuct:    { colour: 0xaeb5ba, roughness: 0.34, metalness: 0.82, texture: "steel",        textureRepeat: [3.0, 1.0], normalStrength: 0.2 },
    darkMetal:         { colour: 0x2c3033, roughness: 0.38, metalness: 0.88, texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    mullion:           { colour: 0x2f3439, roughness: 0.32, metalness: 0.9,  texture: "steel",        textureRepeat: [4.0, 4.0], normalStrength: 0.15 },
    mullionLight:      { colour: 0x7b8085, roughness: 0.3,  metalness: 0.92, texture: "steel",        textureRepeat: [4.0, 4.0], normalStrength: 0.15 },
    metalPanel:        { colour: 0x5f656a, roughness: 0.42, metalness: 0.7,  texture: "panel",        textureRepeat: [3.0, 3.0], normalStrength: 0.35 },
    metalPanelPale:    { colour: 0x9a9a92, roughness: 0.46, metalness: 0.55, texture: "panel",        textureRepeat: [3.0, 3.0], normalStrength: 0.35 },
    stoneBand:         { colour: 0xaaa294, roughness: 0.72, metalness: 0.03, texture: "stone",        textureRepeat: [4.0, 1.2], normalStrength: 0.45 },
    stoneFloor:        { colour: 0xd7d0c2, roughness: 0.26, metalness: 0.03, texture: "stoneFloor",   textureRepeat: [6.0, 6.0], normalStrength: 0.18 },
    terrazzo:          { colour: 0xbcb8ae, roughness: 0.3,  metalness: 0.02, texture: "terrazzo",     textureRepeat: [4.0, 4.0], normalStrength: 0.2 },
    glass:             { colour: 0x556a74, roughness: 0.05, metalness: 0.1,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.42, envIntensity: 2.1 },
    glassLobby:        { colour: 0x7b9096, roughness: 0.04, metalness: 0.08, texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.3,  envIntensity: 2.2 },
    glassBroken:       { colour: 0x4c5a5e, roughness: 0.5,  metalness: 0.1,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.12 },
    glassBalustrade:   { colour: 0x7f959d, roughness: 0.04, metalness: 0.05, texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.26, envIntensity: 2.0 },
    plaster:           { colour: 0xe4dfd5, roughness: 0.9,  metalness: 0.0,  texture: "plaster",      textureRepeat: [4.0, 3.0], normalStrength: 0.25 },
    plasterWarm:       { colour: 0xd9cdb9, roughness: 0.88, metalness: 0.0,  texture: "plaster",      textureRepeat: [4.0, 3.0], normalStrength: 0.25 },
    ceilingTile:       { colour: 0xd8d3c8, roughness: 0.92, metalness: 0.0,  texture: "ceiling",      textureRepeat: [6.0, 6.0], normalStrength: 0.3 },
    carpet:            { colour: 0x575f62, roughness: 0.98, metalness: 0.0,  texture: "carpet",       textureRepeat: [6.0, 6.0], normalStrength: 0.5 },
    wood:              { colour: 0x8d6a44, roughness: 0.55, metalness: 0.0,  texture: "wood",         textureRepeat: [3.0, 1.0], normalStrength: 0.35 },
    darkWood:          { colour: 0x4f3a29, roughness: 0.5,  metalness: 0.0,  texture: "wood",         textureRepeat: [3.0, 1.0], normalStrength: 0.35 },
    asphalt:           { colour: 0x33363a, roughness: 0.97, metalness: 0.0,  texture: "asphalt",      textureRepeat: [22.0, 22.0], normalStrength: 0.75 },
    pavement:          { colour: 0x9a978f, roughness: 0.9,  metalness: 0.0,  texture: "pavement",     textureRepeat: [8.0, 8.0], normalStrength: 0.5 },
    pedestrianDeck:    { colour: 0xb0a89b, roughness: 0.86, metalness: 0.0,  texture: "pavement",     textureRepeat: [5.0, 5.0], normalStrength: 0.4 },
    paintWhite:        { colour: 0xdedad0, roughness: 0.72, metalness: 0.0,  texture: "paint",        textureRepeat: [1.0, 1.0], normalStrength: 0.1 },
    paintYellow:       { colour: 0xc9a227, roughness: 0.7,  metalness: 0.0,  texture: "paint",        textureRepeat: [1.0, 1.0], normalStrength: 0.1 },
    safetyYellow:      { colour: 0xd7a51f, roughness: 0.6,  metalness: 0.25, texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    copper:            { colour: 0xa96a44, roughness: 0.4,  metalness: 0.9,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    waterPipe:         { colour: 0x2c6f9e, roughness: 0.5,  metalness: 0.3,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    drainPipe:         { colour: 0x4a4a4a, roughness: 0.62, metalness: 0.2,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    gasPipe:           { colour: 0xc9a227, roughness: 0.5,  metalness: 0.3,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    firePipe:          { colour: 0x9c2f27, roughness: 0.5,  metalness: 0.3,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    conduit:           { colour: 0x8d8f8c, roughness: 0.6,  metalness: 0.45, texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    rubber:            { colour: 0x1b1c1d, roughness: 0.95, metalness: 0.0,  texture: "rubber",       textureRepeat: [2.0, 2.0], normalStrength: 0.4 },
    foliage:           { colour: 0x3d5535, roughness: 0.95, metalness: 0.0,  texture: "foliage",      textureRepeat: [2.0, 2.0], normalStrength: 0.7 },
    trunk:             { colour: 0x4a3a2c, roughness: 0.95, metalness: 0.0,  texture: "wood",         textureRepeat: [1.0, 2.0], normalStrength: 0.5 },
    soil:              { colour: 0x504232, roughness: 1.0,  metalness: 0.0,  texture: "soil",         textureRepeat: [3.0, 3.0], normalStrength: 0.8 },
    rubble:            { colour: 0x9a9386, roughness: 0.97, metalness: 0.02, texture: "concrete",     textureRepeat: [1.4, 1.4], normalStrength: 0.9 },
    soot:              { colour: 0x232120, roughness: 0.95, metalness: 0.05, texture: "soot",         textureRepeat: [2.0, 2.0], normalStrength: 0.4 },
    charredPanel:      { colour: 0x2a2724, roughness: 0.9,  metalness: 0.2,  texture: "soot",         textureRepeat: [2.0, 2.0], normalStrength: 0.4 },
    carPaintPale:      { colour: 0xb9b6ad, roughness: 0.34, metalness: 0.5,  texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    carPaintDark:      { colour: 0x2a3238, roughness: 0.34, metalness: 0.55, texture: "steel",        textureRepeat: [2.0, 2.0], normalStrength: 0.2 },
    carGlass:          { colour: 0x1f2a2e, roughness: 0.1,  metalness: 0.3,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.5 },
    lightWarm:         { colour: 0xfff2d8, roughness: 0.5,  metalness: 0.0,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, emissive: 0xffd9a0, emissiveStrength: 2.4 },
    lightCool:         { colour: 0xe8f4ff, roughness: 0.5,  metalness: 0.0,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, emissive: 0xbfd8ff, emissiveStrength: 2.0 },
    beacons:           { colour: 0xff4b3a, roughness: 0.5,  metalness: 0.0,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, emissive: 0xff2c1c, emissiveStrength: 5.0 },
    signage:           { colour: 0xf2e7cf, roughness: 0.5,  metalness: 0.0,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, emissive: 0xffe2b0, emissiveStrength: 1.2 },
    scaffolding:       { colour: 0x8a8f93, roughness: 0.44, metalness: 0.8,  texture: "steel",        textureRepeat: [3.0, 3.0], normalStrength: 0.2 },
    hoarding:          { colour: 0x9c8f79, roughness: 0.85, metalness: 0.05, texture: "panel",        textureRepeat: [4.0, 1.0], normalStrength: 0.3 },
    water:             { colour: 0x2d5c63, roughness: 0.12, metalness: 0.1,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, transparency: 0.6 },
    ember:             { colour: 0xff7b32, roughness: 0.5,  metalness: 0.0,  texture: null,           textureRepeat: [1.0, 1.0], normalStrength: 0.0, emissive: 0xff5518, emissiveStrength: 6.0 }
};

const FALLBACK_SURFACE = SURFACE_CATALOGUE.concreteWall;

export function ResolveSurface(Key)
{
    return SURFACE_CATALOGUE[Key] || FALLBACK_SURFACE;
}

export function SurfaceKeys()
{
    return Object.keys(SURFACE_CATALOGUE);
}

export const SYSTEM_KEYS = [
    "structure", "rebar", "envelope", "lobby", "roof", "interior", "mep", "site", "construction", "debris"
];
