# Civic Tectonics — procedural tower district with construction and blast states

## What this validates

`Experimental/CivicTectonics` is a deterministic city generator that emits complete buildings, not block-outs. Every
tower carries a foundation, a column and core frame, floor slabs with reinforcement mats and bar cages, service risers
and branch pipework, a named envelope style, a double-height arrival hall, fitted office plates, a fitted top-floor sky
lounge and a roof plant deck. The same primitive ledger is re-filtered by two independent dimensions:

1. **Construction time** — every primitive owns a start and end date in a per-building chronology, so the same city
   can be watched from piling to handover floor by floor.
2. **Blast damage** — every primitive owns a fragility, an exposure sampled from the detonation field, a collapse
   height derived from that exposure and a char factor, so the same city can be shattered top-down into a ruin that
   exposes slabs, columns, ducts, pipes and reinforcement.

| Item | Value |
| --- | --- |
| Stack | Vite 7.1.0 + three.js 0.180.0, ES modules, no framework |
| Seed / grid / blast | `2437` / `3 × 3 towers` / `edge` |
| Primitives | **211,555** |
| Triangles implied | ≈ 4.2 M |
| Generate time (Node 22, 2 vCPU) | 1.18–1.59 s per city |
| Production build | 743.01 kB JS (214.51 kB gzip), 14.74 kB CSS |
| Validation checks | **18 / 18 pass** (`Results/blueprint-validation.json`) |

## Images

| File | Shows |
| --- | --- |
| `Images/aerial.png` | The 3 × 3 district, road grid, kerbs, crossings, street trees, parked cars, roof plants |
| `Images/exterior.png` | Ground-level composition: finned, ribbon-stone and panel-grid envelopes, glazed two-storey lobbies |
| `Images/cutaway.png` | Hero tower section: lift core, slabs, partitions, furniture, risers, adjacent towers intact |
| `Images/construction.png` | Superstructure at 44 % of the chronology: bare topped-out frame, formwork, scaffold, hoarding |
| `Images/lobby.png` | Arrival hall: reception counter, timber slat wall, stone tile floor, ceiling services, columns |
| `Images/top.png` | Sky lounge: bar, stools, corner glazing, acoustic ceiling, exposed duct runs |
| `Images/roof.png` | Roof plant, louvred crown, antenna and parapet |
| `Images/ruin.png` | Post-blast state: stripped cladding, sheared crown, collapsed floors, rubble field, char |
| `Images/ruinDetail.png` | Torn slab edge: exposed reinforcement, dangling services, open floor plates |

## Verified behaviour

**Construction chronology** (primitives drawn at seed 2437):

| Time | 0.00 | 0.20 | 0.35 | 0.50 | 0.70 | 1.00 |
| --- | --- | --- | --- | --- | --- | --- |
| Drawn | 46 | 15,317 | 70,636 | 129,940 | 190,912 | 194,224 |

**Blast damage** (primitives drawn with reinforcement revealed):

| Damage | 0.00 | 0.35 | 0.70 | 1.00 |
| --- | --- | --- | --- | --- |
| Drawn | 194,224 | 168,341 | 111,805 | 106,850 |
| Cladding | 39,856 | — | — | 6,409 |
| Embedded bars visible | 0 | — | — | 60,998 |
| Debris | 0 | — | — | 10,542 |

**Assembly inventory:** site 2,171 · debris 10,542 · structure 19,871 · interior 13,476 · services 10,157 · roof 1,707 ·
reinforcement 103,825 · envelope 39,856 · lobby 3,161 · construction 6,789. Bounds X/Z −109…108.5 m, Y −5.1…110.9 m.

**Acceptance checks:** building inventory, primitive floor, reinforcement floor, service floor, interior floor, finite
coordinates, tower height invariant, structural grid invariant, rising construction population, handover population,
falling blast population, cladding shed, reinforcement concealed when intact, reinforcement exposed by damage, debris
damage-only, site equipment removed at handover, floor progress monotonic, ruin survival top-down.

## Reproduction

```bash
cd Experimental/CivicTectonics
npm install
node tools/validate-blueprint.mjs                      # machine-readable report on stdout
node tools/software-capture.mjs --view cutaway --width 1440 --height 900 --output cutaway.png
npm run dev                                            # interactive WebGL viewport on 0.0.0.0:5183
npm run build
```

`Code/` holds a byte-identical copy of the source, tools and configuration used for these results.

## Evidence limits

The exhibit images come from `tools/software-capture.mjs`, a CPU rasterizer that shares the generator and the
presentation filter with the browser viewport. It has no shadow maps, image-based lighting, ambient occlusion, bloom,
tonemapping or texture sampling, so it grades flat next to the real viewport and its cladding reads more matte than the
shipped `MeshPhysicalMaterial` set. The WebGL viewport is the authoritative visual; neither the CPU rasterizer nor the
browser prototype is the C++ editor renderer, so this exhibit validates generator geometry, ordering and visibility,
not production renderer parity.

Known gaps, stated rather than hidden: the district is nine towers on a uniform grid with no low-rise street wall
or party-wall fabric; there are no people; the lobby layout is a single arrangement with a reception counter, lounge,
security line and mezzanine; roof plant is a generic kit rather than a per-tenant design.
