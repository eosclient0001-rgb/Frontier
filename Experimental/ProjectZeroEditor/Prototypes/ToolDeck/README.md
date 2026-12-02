# Tool deck prototype (Follow-ups 89–91)

The workspace toolbar for the Project Zero editor viewport, built standalone before it joins the editor. Status: 🚧 awaiting approval.
Build by running `Build.mjs` (writes `ToolDeck.html`). Screenshots: `Exhibits/ProjectZeroEditor/FollowUp89/` (first version, coloured
workspace tabs), `FollowUp90/` (one row, monochrome with one blue accent) and `FollowUp91/` (current: each workspace's own
Outliner and Inspector, right-click tool settings).

| Part | Behaviour |
| --- | --- |
| Look | Black and white with one accent, the editor's blue `#3b82f6`: active tool, lit switches, the open workspace and selection |
| One row (52 px) | Workspace button · tool groups · active tool readout (wide docks only) · debug view. The row never wraps or grows |
| Workspace button | Names the open workspace and opens the picker; shrinks to its icon on narrow docks. Replaces the old row of tabs |
| Picker | Search field (also matches tool names: “collider” finds Physics), pinned workspaces on Ctrl+1…9, then every other workspace by shelf (Essentials · Surface · Simulation · World · Optimise · Plugins). Arrow keys and Enter; pin or unpin from each row |
| Folding | When the dock is narrow, groups fold into stacks (highest rank number first) and leftover room reopens the most important ones. A stack shows its last-used tool; open the rest from the corner notch, a right-click or a press-and-hold. Past that, trailing groups go into one overflow stack |
| Debug view | Each workspace has its own debug views (Scene: Lit, Wireframe, Overdraw…; Physics: Colliders, Contacts, Sleeping…) and remembers its choice |
| Keys | Tool shortcuts per workspace · ` opens the picker · Ctrl+1…9 pinned workspaces · Ctrl+[ / Ctrl+] cycle · Esc closes overlays |
| Memory | Pins, the open workspace, and each workspace's tool, switches, stack faces and debug view persist in localStorage |

Around the deck, `Preview.jsx` mocks the editor: the level switcher (the scene name at the top), Edit · Sim · Play, the Construct
row, and a heading that names the piece selected in the Scene outliner (its category above it).

**Outliner and Inspector per workspace.** Both docks follow the Project Zero editor's Outliner and Inspector (heading and subtitle,
two tally tiles, round search, 42 px thumbnail rows with a one-line summary and a visibility eye, readout footer; breadcrumb, name,
hero picture, tally tiles, titled sections), monochrome with the blue accent for the selection. What they hold depends on the
workspace (`WorkspaceDocks.js`):

| Workspace | Outliner | Inspector |
| --- | --- | --- |
| Scene | The level's pieces in folders (Vehicles · World · Props · Cameras) | The piece: transform plus vehicle, sky, light, camera… settings |
| UV editor | UV channels and islands of the selected piece | Channel packing, or island rotation, scale and texel density |
| Material | Material slots with sphere previews | Shading, albedo, roughness, metallic, clear coat, glow |
| Texture paint | The layer stack (folders, fill, smart and decal layers); drag to reorder | The selected layer: blend, opacity, mask generator, fill, channels |
| Texture baking | Bake outputs | Resolution, samples, ray distance, format |
| Physics | Bodies and constraints | Rigid body, or joint stiffness, damping and limits |
| Audio | Sources, zones, receiver | Playback and reach, or zone settings |
| Forces · Fluid | Force fields · container, sources, obstacles, gas | Field strength, turbulence, bounds · rate, temperature… |
| Foliage | Procedural plant species and scatter zones | The plant's procedural parameters with a live preview grown from them (growth, leaves, variation, scatter, wind) |
| Hair · Landscape · Spline · LOD | Grooms · tiles, paint layers, paths · splines · levels of detail | Strands · tile, layer or path · profile · screen size and reduction |
| Tyre (plugin) | Tyre specs and the rim | Profile and tread |

Each workspace keeps its own selection, numbers, hidden rows and layer order; Reset puts a selection back to its starting numbers.
Thumbnails: generated white-clay renders (`Thumbnails/*.webp`), the editor's own vehicle, camera and constraint pictures, canvas-painted
layer swatches and CSS material spheres (`Thumbs.js`); `Build.mjs` inlines them all.

**Right-click in the viewport** opens the current tool's panel at the pointer (`ToolOptions.jsx`): the tool and its shortcut, its
settings (`ToolSettings.js` — e.g. Brush: radius, strength, spacing, falloff, pen pressure, mirror), the other tools of its group to
switch to, repeat the last one-shot command, and reset. Each tool remembers its own settings. Esc or a click outside closes it.

| File | Contents |
| --- | --- |
| `Decks.js` | Workspaces, shelves, tool groups and debug views (plain lists); `Register` for plugin workspaces |
| `TyrePlugin.js` | Example plugin workspace (Tyre) registered through `Register` |
| `ToolDeck.jsx` / `.css` | Workspace button and picker, deck, folding plan (`PlanFolds`), stacks, flyout and hints |
| `Preview.jsx` / `.css` | Editor surroundings: level switcher, selection heading, viewport (debug indicator, right-click), dock width strip |
| `Levels.js` | The four levels and their pieces |
| `WorkspaceDocks.js` | Each workspace's Outliner rows and Inspector sections |
| `Outliner.jsx` / `.css` | The Outliner and the shared `Thumb` |
| `Inspector.jsx` / `.css` | The Inspector |
| `Fields.jsx` / `.css` | Slider, switch tile, choice, colour and readout fields shared by the Inspector and the tool panel |
| `PlantPreview.jsx` | Procedural plant preview for Foliage (crowns, conifers, bushes, grass, ferns, flowers, rocks) |
| `ToolOptions.jsx` / `.css` · `ToolSettings.js` | The right-click tool panel and every tool's settings |
| `Thumbs.js` · `Thumbnails/` | Thumbnail pictures, swatches and spheres |

Workspaces: Scene, UV editor, Material, Texture paint, Texture baking, Physics, Audio, Forces, Fluid, Foliage, Hair & fur, Landscape,
Spline, LOD, plus the Tyre plugin — 15 in all, 14–32 tools each.
