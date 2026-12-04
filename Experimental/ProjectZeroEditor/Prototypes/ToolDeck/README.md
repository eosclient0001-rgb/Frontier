# Tool deck prototype (Follow-ups 89–92, 95)

The workspace toolbar for the Project Zero editor viewport, built standalone before it joins the editor. Status: 🚧 awaiting approval.
Build by running `Build.mjs` (writes `ToolDeck.html`). Screenshots: `Exhibits/ProjectZeroEditor/FollowUp89/` (first version, coloured
workspace tabs), `FollowUp90/` (one row, monochrome with one blue accent), `FollowUp91/` (each workspace's own Outliner and
Inspector, right-click tool settings), `FollowUp92/` (the docks in Alloy's look, ported as is) and `FollowUp95/` (current: split-view
tool panels, channel cards, outliner layers, folder inspector, Pattern and Stamp workspaces).

**Follow-up 95** (design sources: the Texture Studio's context menus, texture-paint inspectors and layer stacks, and the Project
Zero / Frontier editors' folder inspector):

| Part | Behaviour |
| --- | --- |
| Split-view tool panel | Right-click in the viewport opens the tool's settings as a two-column panel, never a grid: the left rail lists the tool's setting groups (Stroke, Spacing & falloff, Pen & mirror…), each row summarising its current numbers; the right side is the picked group's full inspector (Stroke → radius, strength, stroke colour, stroke angle). The group's other tools sit under the rail; ↑/↓ walk the groups. Groups come from `ToolSettings.js` (`Grp(Key, Label, Fields, Note)`), so every tool keeps its own numbers as before |
| Channel cards | Texture paint layers inspect their channels exactly as the texture studio's texture paint: a Channel targets block holding one card per channel (Colour, Roughness, Metallic, Height) — enable switch, value preview, Value / Texture / Generator source switch, then the source's own editor (colour control, scalar slider, texture drop tile with tiling, or generator seed) plus Strength and Invert. All values are row numbers, so History and Reset cover them (`Channels.jsx`, field constructor `Cards()`) |
| Outliner layers | Every outliner can load a layer — a named collection of scene pieces. Collections are assigned in the Scene workspace (each piece's Collections section) and listed in Scene's own Collections folder. A loader strip under the outliner's heading names the loaded layer ("Whole level" otherwise) and opens a chooser (filterable once there are many); loading one filters the outliner to the layer's pieces — UV shows each member with its own channels and islands, Texture paint / Material / Baking show each member's own stack / slots / outputs |
| Folder inspector | Folders and collections inspect as a manifest in the Project Zero / Frontier editors' design (`FolderInspector.jsx`): hierarchy hero canvas (tinted root, bezier branches), contents card (entries, leaves, folders, levels), Visible / Hidden tiles, composition stack with per-type filters, a searchable / sortable / paged contents browser with per-entry eyes, and collection state (branch visible, locked, accent tint, show/hide all) |
| Pattern · Stamp | Two new workspaces on the Surface shelf: Pattern (motif layers — weave, tiles, braid, lattice — with motif, symmetry, colours and tiling inspectors; new Weave and Tiles swatches) and Stamp (stamp library with stroke, shape, colour and channel inspectors). Both bring full tool groups, split-view tool settings and dock tabs |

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

**Outliner and Inspector per workspace, in Alloy's look.** Both docks are ported as is from Alloy, the texture workspace prototype in
`Experimental/TextureStudio` (its layer stack, layer inspector and history): same markup, same stylesheet rules, same fonts (DM Sans,
Space Grotesk), same sizes (Outliner 278 px, Inspector 338 px, both resizable from their dividers). Alloy's sources are untouched.

| Alloy part | In the tool deck |
| --- | --- |
| Layer stack | Every workspace's Outliner: document tab, light heading with count, Visible / Hidden tiles (press one to filter), round search, order caption, rows with grip, disclosure, 34 px thumbnail, summary line, eye and lock; command strip (move up / down, copy, hide, lock, remove); readout footer |
| Locked “Layer 0” row | Texture paint's surface fallback under the layer stack |
| Layer inspector | Every workspace's Inspector: trail, identity (type icon, eyebrow, large name, position line), Visible / Unlocked chips plus Reset, section caption, rounded blocks with the small accent bar (Identity with the editable name, Preview, Readouts, then the workspace's own sections), closing note, footer |
| Fields | Alloy's slider (typed number, unit, bar), select rows, bake-dock segmented switch (three options or fewer), check rows, colour control |
| History tab | Alloy's document timeline per workspace: undo, redo, the last edit, All edits / This row, return to any point. Numbers, names, eyes and locks are recorded |
| Bake dock readouts | The Inspector's Readouts block |

`AlloyDocks.css` is generated by `PortAlloy.mjs` from Alloy's built stylesheet: it keeps the 357 rules whose classes belong to those docks
(plus the resets they inherit), scopes them under `.alloy-themed` so nothing reaches the deck or the viewport, copies declarations
untouched, and renames class, attribute and variable names that collide with the banned vocabulary (the list is `Renames` in
`PortAlloy.mjs`; e.g. `tp-property-block`, `tp-type-icon`, `tp-lock-chip`, `tp-layer-commands`, `slider-number`). `AlloyGlue.css` holds the few lines Alloy
has no counterpart for (dock wrappers, sphere thumbnails, preview plate, the right-click panel). Alloy's colours replace the blue accent
inside the docks (amber selection edge, sage bars and checks); the deck and viewport keep the F90 monochrome-and-blue look. What the docks
hold depends on the workspace (`WorkspaceDocks.js`):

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

Each workspace keeps its own selection, numbers, names, hidden and locked rows, copies, removals, layer order and history; Reset puts a
selection back to its starting numbers. Locked rows show their numbers read-only.
Thumbnails: generated white-clay renders (`Thumbnails/*.webp`), the editor's own vehicle, camera and constraint pictures, canvas-painted
layer swatches and CSS material spheres (`Thumbs.js`); `Build.mjs` inlines them all.

**Right-click in the viewport** opens the current tool's panel at the pointer (`ToolOptions.jsx`, drawn as one Alloy block): the tool and its shortcut, its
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
| `Outliner.jsx` | The Outliner (Alloy layer stack) and the shared `Thumb` |
| `Inspector.jsx` | The Inspector and History tabs (Alloy layer inspector and timeline) |
| `Fields.jsx` | Alloy slider, check rows, segmented switch / select, colour control and readout rows, shared by the Inspector and the tool panel |
| `AlloyDocks.css` · `PortAlloy.mjs` | Alloy's dock rules (generated) and the porter that writes them |
| `AlloyGlue.css` · `AlloyFonts.css` · `Fonts/` | Wrapper and gap-filling rules; Alloy's @fontsource files (SIL Open Font License 1.1, licences beside them) |
| `PlantPreview.jsx` | Procedural plant preview for Foliage (crowns, conifers, bushes, grass, ferns, flowers, rocks) |
| `ToolOptions.jsx` · `ToolSettings.js` | The right-click tool panel (split view: setting-group rail + inspector) and every tool's grouped settings |
| `Channels.jsx` | The per-channel cards (Value / Texture / Generator sources) used by the texture paint layer inspector |
| `FolderInspector.jsx` | The folder / collection manifest inspector (hierarchy hero, contents, composition, browser, state) |
| `Thumbs.js` · `Thumbnails/` | Thumbnail pictures, swatches and spheres |

Workspaces: Scene, UV editor, Material, Texture paint, Pattern, Stamp, Texture baking, Physics, Audio, Forces, Fluid, Foliage,
Hair & fur, Landscape, Spline, LOD, plus the Tyre plugin — 17 in all, 14–32 tools each.
