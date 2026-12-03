# Follow-up 93 — Cabin HMIs become Android-style launchers

Each of the three cabin HMI prototypes (Contour, Afterglow, Nocturne) now runs an Android-style launcher on top of
its live 3D world: a paged home grid of app icons, home widgets that survive app switches, an app tray with search,
a recents shelf with per-app close, and back / home / recents system keys (Escape backs out). Apps stay resident in
the background; their icons show a running dot and recents resumes them where they left off.

## Shared kit (new, `Experimental/CabinHmi/Shared/`)

- `AppLauncher.js` / `.css` — the chrome: home pages, dock, tray + search, recents, system keys, zoom-from-icon.
  Variants Line / Gloss / Flat give each HMI its own icon language; the HMI supplies a `Present(App, Icon, Open)`
  hook that owns how windows open (Contour: window column; Afterglow: the frosted sheet; Nocturne: full layers).
- `VehicleApps.js` / `.css` — eight reusable app bodies (Suspension, Drivetrain, Powertrain, Navigate, Tyres,
  Climate, Media, Settings), skinned off the host HMI's own CSS variables.
- `EdgeRig.js` — feature-edge wireframe skin (`MountEdges` → `EnableEdges`, `TintAxles`, `GlowAxles`) used by the
  Powertrain apps.
- `AppGlyphs.js` — the stroked SVG icon set.

## Captures (Playwright, 1600 × 900, zero page errors in every run)

| HMI | Shots |
|---|---|
| Contour (Line) | `Contour-Home/Tray/Recents` plus 13 apps: Terrain, Suspension, Drivetrain, Powertrain, Navigate, Tyres, Tilt, Sensors, Lights, Climate, Media, Vehicle, Settings |
| Afterglow (Gloss) | `Afterglow-Home/Tray/Recents` plus 10 apps: Horizon, Drive, Lights, Climate, Rest, Media, Navigate, Tyres, Powertrain (edge wireframe visible), Settings |
| Nocturne (Flat) | `Nocturne-Home/Tray/Recents`, the Moonrise greeting (`Nocturne-Greet`) plus 9 apps: Drive (power current), Lights, Charge (aurora rig), Comfort (3D seats), Media (cover flow), Navigate, Tyres, Powertrain (edge wireframe), Settings |

`CaptureContour.cjs`, `CaptureAfterglow.cjs`, `CaptureNocturne.cjs` are the exact capture drivers (they ride
`window.HmiCondition`: `OpenMenu` / `OpenApp`, `Launcher.ShowTray`, `Launcher.ToggleRecents`).
