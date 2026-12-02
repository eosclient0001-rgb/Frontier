# Tool deck prototype (Follow-ups 89–90)

The workspace toolbar for the Project Zero editor viewport, built standalone before it joins the editor. Status: 🚧 awaiting approval.
Build with `node Build.mjs` (writes `ToolDeck.html`). Screenshots: `Exhibits/ProjectZeroEditor/FollowUp89/` (first version, coloured
workspace tabs) and `FollowUp90/` (current: one row, monochrome with one blue accent).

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

Around the deck, `Preview.jsx` mocks the editor dock: the level switcher (the scene name at the top), Edit · Sim · Play, the
Construct row, a heading that names the selected object (its kind above it), and an Outliner that selects objects per level.

| File | Role |
| --- | --- |
| `Decks.js` | Workspaces, shelves, tool groups and debug views (data only); `Register` for plugin workspaces |
| `TyrePlugin.js` | Example plugin workspace (Tyre) registered through `Register` |
| `ToolDeck.jsx` / `.css` | Workspace button and picker, deck, folding plan (`PlanFolds`), stacks, flyout and hints |
| `Preview.jsx` / `.css` | Editor shell: level switcher, Outliner, selection heading, viewport with the debug indicator, dock width strip |

Workspaces: Scene, UV editor, Material, Texture paint, Texture baking, Physics, Audio, Forces, Fluid, Foliage, Hair & fur, Landscape,
Spline, LOD, plus the Tyre plugin — 15 in all, 14–32 tools each.
