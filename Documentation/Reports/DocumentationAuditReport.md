# 🧩 Documentation Audit — Full Repository Study (2026-12-19)

> **TL;DR**: The documentation system is rich (343 Markdown files, strong Engine module coverage) but has drifted one generation behind the code: **111 of 544 internal links (20%) are broken**, two competing rulesets exist (`Documentation/` vs `EngineDocs/`), the canonical `FolderStructure.md` omits the entire web/tools side of the repo, and the "SDF/GI redo baseline" that `CLAUDE.md` and 13 other documents point to (`Experimental/RemovedSdfGi/`) is no longer in the tree. This report is the study the cleanup work will execute against.
>
> **🟢 UPDATE (2026-12-19)**: the full cleanup plan (§6) has been executed — internal link count is now **0 broken of 499**. Findings F1–F12 status and the execution ledger are in **§8**.

---

## 🏷️ 1. What "the apps" are, and where their documentation lives

| App / Area | What it is | Docs today | Rating |
| :--- | :--- | :--- | :---: |
| **C++ Engine (`Engine/`)** | 22 modules · 9 workspaces · 9 desktop launchers (`Frontier*Launch`) | 128 module `README.md`s; indexed from root `README.md`, `CLAUDE.md` §1.1, `Documentation/README.md` | ✔️ strong |
| **Web Viewer (`src/`, `index.html`, `vite`)** | Three.js + React + TS viewer (shipwrecks, CAD aircraft, biomes) | `README_WEB_VIEWER.md` (root) only; **no `src/` README**, no module map | 🚩 thin |
| **SolidArc CAD (`cad/`, `Automation/StudioKit/`)** | Parametric Python aircraft CAD → `.solidarc` + `.glb` | `cad/README.md` + `Automation/StudioKit/README.md` (58.7 KB monolith) | 🚩 split/oversized |
| **Asset exports (`exports/`, `public/`)** | 28 `.glb` packs, buildings, race paths | `exports/ASSET_GUIDE.md`; nothing for `public/` | 🚩 partial |
| **Terrain Studio v2 (`tools/terrain-studio-v2/`)** | Pure-GPU terrain solver, Project Zero Editor UI | `README_IMPORT.md` only; audit at `tools/TERRAIN_STUDIO_PORT_AUDIT.md` | 🚩 thin |
| **Asset generators (`tools/exhibits/`)** | Standalone C++20 generators (buildings, shacks) | `tools/exhibits/README.md` | ✔️ ok |
| **Exhibits (`Exhibits/`)** | Validation binaries + retained evidence (per-exhibit `Images/`, `Results/`) | `Exhibits/README.md` + 37 per-exhibit docs | ✔️ strong |
| **Experimental (`Experimental/`)** | HTML/JS reference studios + prototypes | `Experimental/README.md` + 35 docs | ✔️ ok |
| **Projects (`Projects/` + `Frontier/Projects/`)** | Game/demo projects (AutoSpace; legacy overlay: Project-Zero, VehicleHmiDemo, Networking, ProvingGrounds) | Per-project READMEs in `Frontier/Projects/`; `Projects/` has none; `Projects/Untitled/` placeholder dir | 🚩 split |
| **Automation (`Automation/`)** | Dependency pinning, shader toolchain, markdown studio builder | Referenced from `CLAUDE.md` §2.6; `StudioKit/README.md` only | 🚩 partial |
| **Governance (`Documentation/`)** | Skills, standards, banned words, folder map, tracker, plans | Self-indexed via `Documentation/README.md` | ✔️ strong but drifting |

---

## 🧭 2. The documentation system — three roots across three eras

| Root | Era (content dates) | Role today | Problem |
| :--- | :--- | :--- | :--- |
| **`Documentation/`** (102 files) | 2026-11 → 2026-12-06 | **Canonical**: governance, skills, standards, tracker, 85 plans/reports | Indexes and mandates point to folders that no longer exist |
| **`Docs/`** (8 files) | 2026-10-07 → 2026-10-22 | "Portable overlay" era: VehicleHMI port plan, EOS/Photon/Xsolla networking, texture complaint report | Describes a **different repo layout** (`Source/XsollaStore.*`, `app/lobby.html` in `streamlinkinbox/Frontier`); `Docs/References.md` says *"do not edit `CLAUDE.md` here"* — contradicts current ownership |
| **`EngineDocs/`** (8 files) | 2026-07 → 2026-08 | Migration-era notepad | `Backlog.md`/`FolderStructure.md` self-label *"Historical reference only"* — but `AgenticInstuctions/` (sic) + `ImportantNotes.md` + `PlanGpuEditingModelingToolset.md` carry **no** historical banner and **diverge** from the canonical copies |

The intended single chain — `AGENTS.md` → `CLAUDE.md` §1 → `Documentation/AgenticInstructions/*` → `Documentation/*` standards — is clean. `EngineDocs/` and `Docs/` break the "never maintain a second divergent ruleset" rule that `AGENTS.md` itself states.

---

## 🔍 3. Findings (severity-ranked)

| # | Severity | Finding | Evidence |
| :-- | :---: | :--- | :--- |
| F1 | 🔴 | **111 broken internal links (20.4% of 544)** across 23 documents | Automated link scan (§5) |
| F2 | 🔴 | **Two diverged rulesets**: `Documentation/AgenticInstructions/` vs `EngineDocs/AgenticInstuctions/` — all 4 SKILL docs differ (`SKILL-Naming` 121 vs 276 lines); `Backlog.md` 9 KB vs 102 KB; `FolderStructure.md` 70 KB vs 56 KB; `ImportantNotes.md` 12.5 KB vs 3.4 KB | `cmp` per pair |
| F3 | 🔴 | **Canonical `Documentation/FolderStructure.md` (68 KB) omits half the repo**: 0 mentions of `src/`, `tools/`, `cad/`, `exports/`, `public/`, `package.json`, `StudioKit` — yet root `README.md` calls it "Authoritative repository directory tree" | grep counts |
| F4 | 🔴 | **SDF/GI redo baseline is gone**: `Experimental/RemovedSdfGi/`, `Experimental/DeterministicPathTracer/`, `Experimental/SdfLightingDemoCpp/`, `EngineContent/MatCaps/`, `Exhibits/EditorMirror/`, `Documentation/Plans/References/InheritedEngine/` are all absent — referenced by `CLAUDE.md` §1.1–1.2 & §2.6, `README.md`, `Documentation/README.md`, `Tracker.md` Phase 6, `Plans/README.md`, and 13+ documents | existence checks |
| F5 | 🚩 | **`Documentation/Plans/README.md` index drift**: 21 of 85 plan/report files are unindexed (incl. `WorldRenderingAuditRemediationPlan/Report`, `ProductNamingEvaluation`, `StudioKitSceneReplacementReport`…); index still links to missing `RemovedSdfGi/README.md` | diff index vs files |
| F6 | 🚩 | **`Docs/` legacy root with contradictory provenance** — describes another repository (`SultanAladin/Frontier-`, `streamlinkinbox/Frontier`), commands "do not edit `CLAUDE.md` here", references `Source/XsollaStore.*` paths that don't exist here | `Docs/References.md`, `Docs/NetworkingLogin.md` |
| F7 | 🚩 | **Missing READMEs for whole apps**: `src/`, `scripts/`, `public/`, `tools/terrain-studio-v2/`, `Projects/` | directory scans |
| F8 | 🚩 | **Naming-rule violations in doc filenames** (repo's own §2.8 zero-`And` rule): `Docs/MaterialFlakeReport.md`, `Documentation/Plans/DesktopZeroIdleRetainedUiApocalypticCityReport.md`, `Documentation/Plans/GtxShadowSwitchScalingPlan.md`, `EngineDocs/PlanGpuEditingModelingToolset.md`; plus case hazard `SKILL-formatting.md` vs `SKILL-Formatting.md` and hyphen outlier `IntegrationAssessment.md` | filename scan |
| F9 | 🚩 | **Giant monolith documents** hurt skimmability: `EngineDocs/Backlog.md` 102 KB · `Docs/VehicleHmiEnginePlan.md` 72 KB · `Documentation/FolderStructure.md` 68 KB · `Automation/StudioKit/README.md` 59 KB · `UnifiedFluidParticleForceFieldPortPlan.md` 69 KB · `SerializationArchitecturePlan.md` 62 KB | size scan |
| F10 | 🚩 | **Duplicate project trees**: `Projects/` (AutoSpace, `Untitled` placeholder) vs legacy `Frontier/Projects/` (Project-Zero, VehicleHmiDemo, Networking, ProvingGrounds) — no doc explains their relationship | tree listing |
| F11 | 🚩 | **Evidence-convention migration left docs behind**: `Exhibits/README.md` defines per-exhibit `Images/ Results/`, but `CLAUDE.md` §2.6 still mandates global `Exhibits/Images/<Domain>/` — the root cause of ~70 broken image links | `Exhibits/README.md` vs §2.6 |
| F12 | ✔️ | **Healthy core**: every tool `CLAUDE.md` mandates exists (`BuildMarkdownViewer.py`, `ServeMarkdownStudio.py`, `PrepareDependencies.py`, `ApplyImGuiPatches.py`…); root `README.md` key-doc table resolves except `RemovedSdfGi`; 128 Engine module READMEs; `AGENTS.md` is a clean 12-line pointer | existence checks |

---

## 🔗 4. Broken-link clusters (111 total)

| Cluster | Count | Root cause | Fix |
| :--- | :---: | :--- | :--- |
| `Exhibits/Images/**` screenshots | ~70 | Evidence moved to per-exhibit `Images/ Capture/ Results/`; reports not updated (F11) | Repoint links to per-exhibit paths where evidence survives; else banner "evidence retired" |
| `Experimental/RemovedSdfGi` · `DeterministicPathTracer` · `SdfLightingDemoCpp` · `BotanicalWorkbench` · `LightingArchitectureLab` | ~20 | Redo-baseline folders removed from tree (F4) | **User decision**: restore pointers to where the baseline now lives, or rewrite the SDF/GI narrative as external |
| `EngineContent/MatCaps/README.md` | 3 | Folder gone | Drop or repoint rows in `CLAUDE.md` §1.1, `Documentation/README.md` |
| Moved paths (`Documentation/Governance/BannedWordsVocabulary.md`, `Plans/Ongoing/MaterialGlintResearch.md`, `MegaPlant.html`, misc) | ~15 | Files moved/removed during earlier cleanups | Mechanical link repair |
| Worst files | — | `TexturePaintStudioReport` (19), `WorldRenderingAuditRemediationReport` (17), `WorldRenderingRedoReport` (17), `MegaPlantLevelReport` (10), `SolidArcCommercialEquipmentReport` (8), `CLAUDE.md` (4) | Fix top-down |

---

## 📋 5. Per-app documentation status

| Area | Files | Broken links | Index coverage | Gaps |
| :--- | :---: | :---: | :---: | :--- |
| Root (`README`, `README_WEB_VIEWER`, `CLAUDE`, `AGENTS`) | 4 | 4 | — | `RemovedSdfGi`/`MatCaps` rows stale |
| `Documentation/` | 102 | ~85 | 21 files unindexed in `Plans/README.md` | F3–F5, F8 |
| `Docs/` | 8 | 0 | not indexed anywhere | F6 era clash |
| `EngineDocs/` | 8 | 0 | not indexed anywhere | F2 divergence, typo dir |
| `Engine/` | 128 | 0 | good | none found |
| `Exhibits/` | 38 | 2 | good (`Exhibits/README.md`) | stale global-Images refs elsewhere |
| `Experimental/` | 36 | 5 | good | `Experimental/README.md` references missing `Plans/References/.../Prototypes` |
| `tools/` | 5 | 0 | referenced from root README only | no `terrain-studio-v2/README.md` |
| `Automation/` | 1 | 0 | — | 58.7 KB monolith (F9) |
| `Frontier/` · `Projects/` | 8 | 0 | — | F10 split; `Projects/` undocumented |
| `cad/` · `exports/` · `VisualProof/` · `EngineContent/` | 5 | 0 | linked from `README_WEB_VIEWER.md` | ok |

---

## 🧹 6. Proposed cleanup plan (ordered)

| Step | Action | Severity addressed | Notes |
| :--: | :--- | :---: | :--- |
| 1 | **User decision — SDF/GI baseline**: where did `Experimental/RemovedSdfGi/` go (external repo? intentionally deleted)? Then rewrite `CLAUDE.md` §1.1–1.2, `README.md`, `Documentation/README.md`, `Tracker.md` Phase 6, `Plans/README.md` accordingly | F4 | Blocks ~20 links and the core redo narrative |
| 2 | **One ruleset only**: keep `Documentation/AgenticInstructions/`; fold unique history from `EngineDocs/` into `Documentation/Plans/References/` (or banner it `ARCHIVE`); fix `AgenticInstuctions` typo / `SKILL-formatting.md` case if kept | F2, F8 | `AGENTS.md` already forbids a second ruleset |
| 3 | **Link repair pass**: rewrite `Exhibits/Images/**` links to per-exhibit evidence; fix moved paths; fix `CLAUDE.md`'s 4 broken links | F1, F11 | Mechanical; re-run link checker to 0 |
| 4 | **Rebuild `Documentation/Plans/README.md` index** (add 21 missing entries, remove dead links) | F5 | It is the designated ledger |
| 5 | **Extend `FolderStructure.md`** with `src/ tools/ cad/ exports/ public/ Projects/` sections (or explicitly scope it to the C++ engine + add a web-side map) | F3 | README_WEB_VIEWER can cross-link |
| 6 | **Retire/rehome `Docs/`**: move VehicleHMI + networking plans under `Documentation/Plans/` with provenance banners, or add `Docs/README.md` declaring it an archived era; fix `References.md`'s stale "do not edit CLAUDE.md" rule | F6 | Keep `Docs/TextureWorkspaceEvidence/` with its report |
| 7 | **Add missing READMEs**: `src/` (module map), `tools/terrain-studio-v2/`, `Projects/`; explain `Frontier/` vs `Projects/`; rename `Projects/Untitled/` | F7, F10 | |
| 8 | **Rename zero-`And` filenames** (4 files) with link updates; `IntegrationAssessment.md` → PascalCase | F8 | |
| 9 | **Split or banner giant docs**; optionally split `StudioKit/README.md` into spec sections | F9 | Low risk if banner-marked first |
| 10 | Rebuild `MarkdownStudioViewer.html` (`python3 Automation/BuildMarkdownViewer.py`) after each pass | — | Per `CLAUDE.md` §2.7 |

---

## 📎 7. Method (reproducible)

| Check | How |
| :--- | :--- |
| Link audit | Python scan of all 343 `.md` files: 544 internal links resolved against file dir + repo root; 103 external/anchor links skipped |
| Duplication | `cmp`/`wc` of same-named docs across `Documentation/` vs `EngineDocs/` |
| Existence checks | `[ -e ]` on every path mandated or linked by `CLAUDE.md`, `README.md`, `Documentation/README.md`, `Plans/README.md`, `Tracker.md` |
| Coverage | Per-directory `.md` inventory; grep counts for web-side terms in `FolderStructure.md` |
| Naming | Filename scan against §2.8 zero-`And` rule |

**Baseline**: `egoistinbox-hue/Frontier @ arena/88696ba4-frontier` (tip `2d34c6d2`), adopted tree-identically into this session branch (tree `485505077`).

---

## 🟢 8. Cleanup Execution Ledger (2026-12-19)

> **Result**: **0 broken internal links** (re-scan: 499 checked). All findings below are resolved or
> explicitly dispositioned. Key discovery during execution: `RemovedSdfGi/`, `Exhibits/Images/`, and
> 15 of 16 HTML reference studios **never existed in this repository's git history** — they belong to
> the external `SultanAladin/Frontier` tree line (`940a125`), which the docs of this tree referenced.
> Fixes therefore align documents with tree reality and record the external provenance.

| # | Finding | Resolution | Status |
| :-- | :--- | :--- | :---: |
| F1 | 111 broken internal links | 101 rewritten by scripted pass (moved files redirected: `Governance/BannedWordsVocabulary.md` → `Documentation/BannedWordsVocabulary.md`; retired evidence → `*[asset retired — …]*` markers / de-linked code spans); remaining 10 resolved by governance rewrites (F4) | 🟢 |
| F2 | Two diverged rulesets | `EngineDocs/AgenticInstuctions/` (5 diverged skill copies) **deleted**; `EngineDocs/` reduced to a banner-marked archive with new [`EngineDocs/README.md`](../../EngineDocs/README.md) pointing at the canonical `Documentation/AgenticInstructions/` set | 🟢 |
| F3 | `FolderStructure.md` omitted web/tools side | New **"Browser Tooling Side"** section appended (src/, public/, scripts/, exports/, cad/, tools/, Projects/, Frontier/); stale table rows (EngineDocs, Exhibits, Experimental, Projects) corrected | 🟢 |
| F4 | SDF/GI baseline + 15 missing studios referenced as in-tree | All claims rewritten to record external provenance (`SultanAladin/Frontier` line, `940a125`) + in-repo records (`WorldRenderingRedoPlan/Report.md`, `Exhibits/*Validation`): `CLAUDE.md` §1.1/§1.2/§2.6/§3, `README.md`, `Documentation/README.md`, `Tracker.md` (Phase 6 + provenance note), `Plans/README.md` §3, `Experimental/README.md` (full rewrite to describe actual contents) | 🟢 |
| F5 | `Plans/README.md` index drift (21 unindexed) | All 21 files indexed (17 into §1, 4 into §4); dead `RemovedSdfGi` links replaced | 🟢 |
| F6 | `Docs/` legacy root contradictions | New [`Docs/README.md`](../../Docs/README.md) marks the root as 2026-10 archive; `Docs/References.md` gets an explicit correction note (root `CLAUDE.md` is repo-owned, not a verbatim sync) | 🟢 |
| F7 | Missing READMEs | Added [`src/README.md`](../../src/README.md) (module map), [`tools/terrain-studio-v2/README.md`](../../tools/terrain-studio-v2/README.md), [`Projects/README.md`](../../Projects/README.md) | 🟢 |
| F8 | Naming-rule violations | Renamed with inbound links updated: `MaterialAndFlakesReport` → `MaterialFlakeReport`, `DesktopZeroIdleRetainedUiAndApocalypticCityReport` → `DesktopZeroIdleRetainedUiApocalypticCityReport`, `GtxShadowSwitchAndScalingPlan` → `GtxShadowSwitchScalingPlan`, `PLAN-GpuEditingAndModelingToolset` → `PlanGpuEditingModelingToolset`, `Integration-Assessment` → `IntegrationAssessment`; case hazard removed with the `AgenticInstuctions/` deletion | 🟢 |
| F9 | Giant monoliths | Quick-map TOC prepended to `Automation/StudioKit/README.md`; archive banners added (`EngineDocs/*`, `Docs/*`). Deep splitting deferred (low risk, cosmetic) | 🟡 partial |
| F10 | Duplicate project trees + `Untitled` | Documented in [`Projects/README.md`](../../Projects/README.md): `Untitled/` is the **intentional** lean reference project named by `ProjectLifecyclePolicyPlan.md` (no rename — it would ripple into CMake targets and `Source/`); `Frontier/Projects/` marked as portable-overlay era | 🟢 |
| F11 | Evidence-convention drift (`Exhibits/Images/`) | `CLAUDE.md` §2.6 mandate rewritten to the per-exhibit `Exhibits/<Name>/{Images|Capture}/` structure of `Exhibits/README.md`; historical `Tracker.md` log entries annotated with a provenance note | 🟢 |
| F12 | Healthy core | Verified and kept as-is | ✔️ |

**Follow-ups deliberately left to code/asset work (not docs)**: restoring the external baseline into
this tree if wanted (git-restore from `SultanAladin/Frontier@940a125`); renaming `Projects/Untitled/`
(a C++/CMake rename, not a docs change); splitting the multi-thousand-line plans (F9).
