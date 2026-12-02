# Tool deck prototype (Follow-up 88)

The workspace toolbar for the Project Zero editor viewport, built standalone before it joins the editor. Status: 🚧 awaiting approval.
Build with `node Build.mjs` (writes `ToolDeck.html`). Screenshots: `Exhibits/ProjectZeroEditor/FollowUp88/`.

| Part | Behaviour |
| --- | --- |
| Rail (38 px) | Pinned workspaces (Scene · UV editor · Material by default) with a sliding accent marker; each workspace has its own hue |
| Workspaces | Library of every workspace by shelf (Essentials · Surface · Simulation · World · Optimise · Plugins); pin or unpin, click to open |
| Deck (52 px) | Every tool of the open workspace, in captioned groups; tools are exclusive, toggles stay lit, commands flash once |
| Folding | When the dock is narrow, groups fold into stacks (highest rank number first), and leftover room reopens the most important groups. A stack shows its last-used tool; open the rest from the corner notch, a right-click or a press-and-hold. Past that, trailing groups go into one overflow stack. The deck never wraps or grows |
| Right side | Active tool readout (wide docks only) and the workspace's view selector |
| Keys | Tool shortcuts per workspace · Ctrl+1…9 pinned workspaces · Ctrl+[ / Ctrl+] cycle · Esc closes overlays |
| Memory | Pins, the open workspace, and each workspace's tool, toggles, stack faces and view persist in localStorage |

| File | Role |
| --- | --- |
| `Decks.js` | Workspaces, shelves and their tool groups (data only); `Register` for plugin workspaces |
| `TyrePlugin.js` | Example plugin workspace (Tyre) registered through `Register` |
| `ToolDeck.jsx` / `.css` | Rail, deck, folding plan (`PlanFolds`), stacks, flyout, hints and the workspace library |
| `Preview.jsx` / `.css` | Editor shell around the deck: side docks, viewport header rows, and a strip that switches dock widths |

Workspaces: Scene, UV editor, Material, Texture paint, Texture baking, Physics, Audio, Forces, Fluid, Foliage, Hair & fur, Landscape,
Spline, LOD, plus the Tyre plugin — 15 in all, 14–32 tools each.
