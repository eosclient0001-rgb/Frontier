# Building Generator (Follow-up 87)

**Folder:** `Experimental/BuildingGenerator/` · **Build:** `node Build.mjs` produces a standalone `index.html` · **Look:** Project Zero Editor
(`Experimental/ProjectZeroEditor/Editor.css`, `PageCarousel.jsx`, `InspectorTabs.jsx` imported as-is).

## Goal

A procedural generator for city buildings that look built, not stamped: residential, shops, offices and mixed city blocks. Every opening,
railing and door picks its style from a vocabulary per building, varies per level and per bay, and repeats only where a real facade repeats.

## Layout (Project Zero Editor)

| Dock | Contents |
| --- | --- |
| Left · Outliner | Scene → Building(s) → Ground level / Level 1…N / Roof / Site, each level → Facade, Balconies, Slab + rooms, Stair flights |
| Centre · Viewport | Three.js through the shared `Experimental/Shared/Studio/Render.js` viewport (same camera rig as the editor), PZE viewport header |
| Right · Inspector | Numbered pages: Preset · Massing · Facade · Openings · Balconies · Interior · Roof; part pages for levels, stairs, roof, site |

## Generator

1. **Specification** — `Presets.js` holds weighted ranges per preset; `ResolveSpecification(Preset, Seed, Overrides)` samples every field from
   its own seeded stream, so editing one field never reshuffles the others. Inspector edits become overrides; *Reroll* keeps them.
2. **Massing** — level footprints (setbacks for Art Deco, penthouse insets), ground level taller, slabs 0.3 m, walls 0.3 m.
3. **Facade** — bays with corner piers; per level an opening plan (window, door, shopfront, blank); walls built as piers, sill walls and
   headers around each opening (arched headers extruded); string courses, plinth, quoins, cornice, downpipes.
4. **Openings** — window styles (sash, casement, French, arched, industrial, picture, ribbon, curtain wall, tilt), glazing bar patterns,
   surrounds (sill, lintel, architrave, pediment, keystone, brick header, projecting box), shutters, rooms behind glass with curtains or blinds
   at random positions, lit rooms at dusk and night. Door styles: panelled, half-glazed, shop, double glass, revolving, arched, steel, roller.
5. **Ground level** — residential lobby (steps, canopy, lamps, mailboxes), shopfronts per unit (stall riser, fascia sign, awning, blade sign),
   office lobby (double height, revolving door, colonnade, canopy letters, reception), loft arches with roller doors.
6. **Balconies + railings** — cantilever, Juliet, loggia, continuous, corbelled; patterns per facade; railings: glass, vertical bars,
   horizontal bars, solid upstand, wrought iron, perforated, stone balustrade, cable. Fire escapes for tenements.
7. **Stairs** — dog-leg stair shaft per level from real risers (≈175 mm) and goings (280 mm), half-landings, waist slabs, balusters,
   inclined rail, newels; lift shaft with doors.
8. **Roof** — parapet + coping, mansard with dormers, gable, penthouse, Art Deco crown; plant, water tank, solar, bulkhead, chimneys.
9. **Site** — pavement, kerb, road markings, lamps, bollards, planting, benches, bins, café seating, post box, zebra crossing, parking bays, parked cars.
10. **City documents** — City block and Downtown block lay 3–6 lots along one street, each with its own preset and seed; inner lots share
    party walls, the ends show their sides. Inspector edits are kept per building.

Geometry is written straight into per-part, per-surface buffers (one render call per surface per part); surfaces use procedural canvas textures
with world-scaled UVs. Section height uses a renderer clipping plane.

## Files

| File | Role |
| --- | --- |
| `Random.js` | Seeded streams (`Stream`, `HashText`) and colour shifts |
| `Surfaces.js` | `SurfaceLibrary`: procedural canvas textures, looks resolved by name, glow at dusk and night, section planes |
| `Accumulator.js` | Per-part, per-surface buffers; outliner rows (`Describe`) and counts |
| `Presets.js` | Fields, pages, presets, `ResolveSpecification`, `ResolveDocument` (lots along a street) |
| `Openings.js` | Walls around openings, windows, rooms behind glass, doors, roller shutters, house numbers |
| `Railings.js` | Railings, balconies, fire escapes |
| `Stairs.js` | Stair shafts from real risers and goings, lifts |
| `Ground.js` | Shop units, shopfronts, entrances, office lobbies, loft bays |
| `Roofs.js` | Cornices, flat roofs, mansards, gables, Art Deco crowns, plant |
| `Building.js` | `ConstructBuilding`: massing, levels, facades, interiors, stairs, roof |
| `Site.js` | `ConstructSite`: pavement, road, lamps, planting, furniture, cars |
| `Generator.js` | `ConstructDocument`: buildings and street in one scene group |
| `Workspace.jsx` / `.css` | Outliner, viewport (time of day, section cut, reroll, focus, pick) and paged inspector |

## Checks

Playwright: page loads without errors, every preset generates, outliner selection drives the inspector, screenshots per preset
(`Exhibits/ProjectZeroEditor/FollowUp87/`). Headless stress run: 15 presets × 5 seeds construct without errors (largest city block ≈ 560k
triangles, under 0.7 s).
