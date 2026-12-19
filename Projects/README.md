# `Projects/` — Runtime Game Projects

🧩 Container for concrete user/game projects built against the engine, kept isolated from engine
source. Each project ships its own `CMakeLists.txt`, `Configuration/` defaults, `Content/`
(`.ProjectIndex`, `.WorldSpace`, `.NetworkSpace`) and `Source/` launch + lifecycle code.

| Project | What it is |
| :--- | :--- |
| [`AutoSpace/`](AutoSpace/) | Drivable vehicle playground (cockpit instrumentation, editor scene adapter, fluid/tyre work — see `Documentation/Plans/SessionNotes.md`) |
| [`Untitled/`](Untitled/) | **Lean reference project** — the intentionally minimal scaffold named by [`../Documentation/Plans/ProjectLifecyclePolicyPlan.md`](../Documentation/Plans/ProjectLifecyclePolicyPlan.md) (`UntitledLaunch`, `UntitledLifecycle`, zero-Editor `RuntimeLifecycle` fixed-step loop). The placeholder-looking name is deliberate; rename only together with its CMake targets and `Source/` files. |

## Relationship to `Frontier/Projects/`

This directory is the **current** projects root. `../Frontier/Projects/` is the *portable-overlay
era* tree (2026-10) that still carries `Project-Zero/`, `Project-VehicleHmiDemo/`,
`Project-Networking/` and `Project-ProvingGrounds/` reference material — see
[`../Docs/README.md`](../Docs/README.md) for provenance. Do not add new projects there.
