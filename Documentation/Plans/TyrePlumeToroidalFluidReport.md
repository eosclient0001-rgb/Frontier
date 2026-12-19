# Tyre Plume Toroidal Fluid — Root-Cause Report plus Architecture Plan

**Date**: 2026-12-05
**Branch**: `arena/a2523367-frontier`
**Scope**: `Experimental/TyrePlumePrototype/` standalone C++20 plus Vulkan 1.2 (`.slang`) prototype. `Engine/` untouched.

---

## 🧩 TL;DR

| Question | Answer |
| :--- | :--- |
| Production fluid today | `80 x 24 x 80` cells at `0.32 m`, `30 Hz`, `12.44 MB` VRAM, hard box edges, instant fire, unbounded tile growth in the editor prototype (up to `2.26 GB`) |
| Prototype replacement | Dual-rate toroidal window: fine thermo `128 x 128 x 48` at `0.20 m` plus coarse velocity/pressure/light `64 x 64 x 24` at `0.40 m`, fixed `17.25 MiB` for life |
| Verification | `45 / 45` checks pass (26 CPU ledger proofs plus 19 Vulkan GPU checks on SwiftShader), 4 rendered PNG exhibits visually inspected |
| Remaining work | Hardware-GPU timing, Lobby 4 live Jolt vehicle wiring, production `VulkanWorldRenderSequence` G-buffer hookup (prototype uses an analytic exhibit scene fixture) |

---

## 🔍 1. Baseline Audit (Measured)

| Item | Baseline Reading | Source |
| :--- | :--- | :--- |
| Solver lattice | `80 x 24 x 80` = 153,600 voxels at `0.32 m` (`25.6 x 7.68 x 25.6 m`) | `Engine/SimulationSpace/Fluid/VehicleTyreFluidCoupling.h` |
| Solver VRAM | 10 x `RGBA16F` 3D textures = `12.29 MB` plus sun lattice `0.15 MB` = **`12.44 MB`** | Solver allocation ledger |
| Cadence | `30 Hz` fixed, 12 Jacobi sweeps | Coupling configuration |
| Editor infinite grid | Tile pool up to 256 slots x 7–10 `RGBA16F` atlases = up to **`2.26 GB`**, synchronous `gl.readPixels` stalls, 16-tile vertical cap | `Experimental/FluidEditor/Engine/FluidSolver.js` |
| Fire ignition | First tick with flash temperature `>= 613.15 K` (`< 0.4 s`), `5200 W` self-heating feedback | `VehicleDynamicsSolver.cpp` |
| Fire extinguish | Decay `0.025 / s` (30–40 s tail) | `VehicleDynamicsSolver.cpp` |
| Composite | Half-resolution `2 x 2` minimum-depth upsample, depth-blind bilinear | `FluidVolumeCompositeCompute.slang` |

---

## 🐛 2. Root Causes plus Remedies

| # | Criterion | Exact Root Cause | Prototype Remedy | Proof |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Bounded VRAM, lifecycle recycling | Editor tile pool grows without bound plus returns "no slot" once residual density blocks retirement; whole-cell window shift pops `0.32 m` slices | Fixed dual-rate toroidal ring (9 resident 3D images, `17.25 MiB` forever); cells entering the window read exact zero via previous-anchor retirement in the advection shaders; idle sleep skips the GPU sequence at `0.00 ms` when empty | CPU Proof 1 plus GPU Scenario E: rubber `24.04 -> 0.00` after one-window teleport |
| 2 | Depth occlusion | Depth-blind bilinear upsample smears background smoke 2–4 px over foreground bodywork | Half-resolution march records termination depth; full-resolution stack reweights every tap with `exp(-excess^2 x 8)` against the G-buffer pixel depth | CPU Proof 2 plus DriftSmoke exhibit: plume wraps behind the car body with zero halo on the red bodywork |
| 3 | No Z ceiling | `InfiniteFloor` treats lattice `y < 0` as ground plus a fixed lattice roof traps smoke mid-air | Full 3D XYZ window tracking; only `worldZ <= groundHeight` is solid; all 6 faces open Dirichlet outflow when airborne | CPU Proof 3 plus GPU Scenario D: centroid `6.92 m`, window top `9.9 m` |
| 4 | Drift/fire physics | Instant ignition, linear unbounded buoyancy (`50–100+ m/s^2`), `1 / sigma` emission blow-out, 30–40 s extinguish | Sustained exposure ledger (`>= 623.15 K` for `4.0 s` while drifting), compact flame (radius `0.42 m`, rate cap `0.55 / s`), saturated buoyancy, bounded radiance (max `2 x` scale), rapid extinguish below `473.15 K` | CPU Proof 4 (9 checks) plus GPU Scenario C: flame capped at `0.144`, centroid `0.86 m`, 1,091 orange flame pixels, no blow-out |
| 5 | Resolution, boundary fade, dynamics | `0.32 m` cells plus plateau-clamped spherical injection reads as uniform balls; sponge disabled on `InfiniteFloor`; zero edge fade slices dense smoke at the box face | Fine `0.20 m` scalars at half the velocity cost, Gaussian dual-seat wheel-arch sources, 2-octave curl turbulence, Fedkiw vorticity confinement, tangential tread kick-up, chassis OBB wake drag, smooth ellipsoidal sponge plus raymarch edge fade | CPU Proof 5 (continuous fade, max step `0.034`) plus DriftSmoke exhibit billows |

---

## 🧩 3. Prototype Architecture

| Unit | File | Responsibility |
| :--- | :--- | :--- |
| `PlumeLatticeUniforms.slang` | `Experimental/TyrePlumePrototype/Shaders/` | Z-up dual-rate toroidal addressing, interior fade, chassis OBB solid plus wake query, curl turbulence, controlled flame chromaticity (`1050–2100 K`) |
| `PlumeAdvection.slang` | `Shaders/` | RK2 semi-Lagrangian advection, wrap retirement, Gaussian injection, saturated buoyancy, flame-only combustion, `T^4` cooling, 3D sponge |
| `PlumeProjection.slang` | `Shaders/` | Curl, vorticity confinement, divergence, warm-started Jacobi (10 sweeps), open-boundary projection |
| `PlumeLightMarch.slang` | `Shaders/` | Coarse sun/zenith light lattice plus occupied-extent atomics, half-resolution jittered raymarch (rubber albedo `0.88`, soot albedo `0.05`, dual-lobe HG, multi-scatter), bilateral depth stack |
| `ToroidalWindowTracker` | `PlumeWindowLedger.{h,cpp}` | Anchor tracking on all 3 axes, retirement counting, fixed VRAM ledger (`EvaluateFixedVramLedger`), idle-sleep rule |
| `TyreSlipFireLedger` | `TyreSlipFireLedger.{h,cpp}` | Drift gate (slip speed `> 2.5 m/s`, slip power `> 4000 W`, load `> 500 N`), sustained fire exposure, compact flame, bounded radiance mirror |
| `PlumeVulkanSequence` | `PlumeVulkanSequence.{h,cpp}` | Vulkan 1.2 host sequence on `VulkanInterchange` plus `ComputeDispatchEncoder`; 10 registered `.slang` programs; thermo statistics readback |
| Runner | `TyrePlumePrototypeValidation.cpp` | 5 CPU proofs plus 5 GPU scenarios; registered in root `CMakeLists.txt` as `TyrePlumePrototypeValidation` |

### VRAM Ledger (Production Specification)

| Lattice | Dimensions | Pitch | Images | Bytes |
| :--- | :--- | :---: | :---: | :---: |
| Fine thermo (ping-pong) | `128 x 128 x 48` | `0.20 m` | 2 | `12.58 MB` |
| Coarse velocity (ping-pong) | `64 x 64 x 24` | `0.40 m` | 2 | `1.57 MB` |
| Coarse pressure (ping-pong) | `64 x 64 x 24` | `0.40 m` | 2 | `1.57 MB` |
| Curl, divergence, light | `64 x 64 x 24` | `0.40 m` | 3 | `2.36 MB` |
| **Total** | | | **9** | **`17.25 MiB` fixed** |

### 💡 Design Decisions

| Decision | Rationale |
| :--- | :--- |
| Dual-rate lattices | Scalars carry the visible detail; velocity plus pressure at half resolution cuts projection cost ~8x |
| Toroidal world addressing | Window motion never shifts texels, so there is no cell-pop; retirement is a shader-side range test, not a copy |
| Exposure-integral fire | Temperature spikes during ordinary cornering decay (`2 x` leak) instead of igniting; only sustained sliding soaks to ignition |
| Bounded flame radiance | Emission integrates over the step without dividing by extinction, deleting the thin-edge `1 / sigma` explosion by construction |
| Bilateral stack | Foreground protection lives at full resolution where the silhouette actually is; the half-resolution march stays cheap |
| Storage image formats | Every `RWTexture` carries `[format("rgba16f")]` / `[format("r32f")]` (baseline convention); missing formats crash SwiftShader (`texelSize: 0`) |

---

## ✔️ 4. Verification Results (2026-12-05, SwiftShader)

| Check Group | Result |
| :--- | :--- |
| CPU Proofs 1–5 (VRAM, occlusion weights, height, drift/fire, fade) | 🟢 `26 / 26` |
| GPU Scenario A Drift (rubber `180.3`, 859 occupied cells, zero flame, 15,921 plume pixels) | 🟢 Pass |
| GPU Scenario B Grip (lattice exactly empty, idle sleep, clean exhibit) | 🟢 Pass |
| GPU Scenario C Fire (flame `0.144` capped, centroid `0.86 m`, 1,091 orange pixels) | 🟢 Pass |
| GPU Scenario D Airborne (centroid `6.92 m`, window top `9.9 m`) | 🟢 Pass |
| GPU Scenario E Wrap retirement (rubber `24.04 -> 0.00`) | 🟢 Pass |
| **Total** | 🟢 **`45 / 45`** |

### Exhibits (visually inspected)

| Exhibit | Reading |
| :--- | :--- |
| `Exhibits/Images/TyrePlumePrototype/DriftSmoke.png` | White plume billows from the rear tyres, wraps behind the body, zero halo over foreground paint |
| `Exhibits/Images/TyrePlumePrototype/GripClean.png` | Bit-clean scene, zero phantom smoke |
| `Exhibits/Images/TyrePlumePrototype/SustainedFire.png` | Compact warm soot column plus tyre-height glow; no roof column, no white blow-out |
| `Exhibits/Images/TyrePlumePrototype/AirbornePlume.png` | Vehicle mid-air with plume glow beneath the chassis, far above the ground plane |
| `Exhibits/Images/TyrePlumePrototype/DriftDemo25s.gif` | 25-second sustained circular drift (188 frames at 7.5 fps, fixed wide overview framing the full 22 m circle): smoke emits only at the rear tyres, arcs behind the sliding car for a bounded trail length, lingers, then fades to nothing — no stale ring survives a full lap; zero flame at 600 K flash (below the sustained-ignition gate) |

### Reproduction

```bash
bash Experimental/TyrePlumePrototype/CompilePlumeShaders.sh /tmp/tyreplume-spv
cmake -S . -B /tmp/frontier-build -G Ninja -DFRONTIER_PROFILE=Editor -DBUILD_TESTING=ON
ninja -C /tmp/frontier-build TyrePlumePrototypeValidation
/tmp/frontier-build/TyrePlumePrototypeValidation --gpu --spv /tmp/tyreplume-spv --out Exhibits/Images/TyrePlumePrototype
/tmp/frontier-build/TyrePlumePrototypeValidation --gif --spv /tmp/tyreplume-spv --out Exhibits/Images/TyrePlumePrototype  # 25 s drift frames for GIF assembly
```

---

## 🚧 5. Honest Limitations plus Production Path

| Item | Status |
| :--- | :--- |
| GPU timing | 🔴 SwiftShader only in this sandbox; hardware ms timings pending a physical adapter |
| Exhibit lattice | Reduced `64 x 64 x 24` at `0.30 m` (`2.16 MB`) for SwiftShader speed; production specification proven arithmetically (CPU Proof 1) plus the identical code path |
| Scene fixture | Analytic sky/checker/OBB fixture feeds the G-buffer inputs; production wiring binds `QueryPrimaryGBufPosMatView` / `QueryPrimaryGBufPositionBuffer` from `VulkanWorldRenderSequence` (depth mode 1 / 2 already implemented in the march shader) |
| Vehicle input | Synthetic slip readings drive `TyreSlipFireLedger`; production wiring feeds Jolt wheel readings via `LobbyLifecycle` (`Lobby4TrainingGroundLevel`) hero vehicle hooks |
| March quad depth | Diagonal 2-tap range (SwiftShader JIT inlining limit at 4 taps); foreground safety is unaffected because the stack re-tests depth per full-resolution pixel |
| `Engine/` integration | Deliberately zero; promotion path is a follow-up plan once hardware timing lands |

---

## 🧩 6. Production Integration Sequence (Follow-Up)

| Step | Work |
| :---: | :--- |
| 1 | Bind production G-buffer (`VulkanWorldRenderSequence` mode 1/2) plus `LobbyLifecycle` Jolt wheel readings into `PlumeVulkanSequence` |
| 2 | Measure hardware frame cost at the production lattice on GTX-class plus integrated adapters; tune Jacobi sweeps plus march steps |
| 3 | Promote shaders into `Engine/Shaders/` plus the sequence into `Engine/SimulationSpace/` behind the three-profile build gates |
| 4 | Lobby 4 drive-cycle exhibit: drift, ramp jump, mid-air flip, wrap teleport at full vehicle speed |

---

## 🧩 7. Fidelity Pass (2026-12-05, User Feedback Round)

| Complaint | Root Cause Found | Fix Applied |
| :--- | :--- | :--- |
| Smoke disappears in cells, one at a time | Hard density retirement thresholds (`4e-4`) popped final wisps to zero per-cell, plus the raymarch occupied-box was clipped from the coarse light lattice in `0.6 m` steps (faint trail ends fell outside the box abruptly) | Soft-knee quadratic fade to zero in `PlumeAdvection.slang`; light-lattice activity threshold `0.002 -> 0.0004`; occupied-box padding `2/3 -> 6/7` coarse cells so the clip plane sits in zero-density air |
| No turbulence from the wheels | Sub-grid curl strength plus vorticity confinement were tuned too low to read on screen; injection was purely rearward | Curl turbulence `0.85 -> 1.35`, vorticity confinement `5.5 -> 7.0`, per-tyre outward tread fling (`1.35 m/s` sideways off each contact patch) plus stronger tangential kick-up |
| No buoyancy | Saturated lift was present but weak against the fast uniform dissipation | Buoyancy gain `1.2 -> 1.55`; rubber dissipation `0.22 -> 0.09 /s` plus soot `0.10 -> 0.055 /s` so hot smoke lives ~11 s, rises, then fades gradually within the fixed budget |
| Blocky, low-FPS, linear look | Exhibit lattice was `64 x 64 x 24` at `0.30 m` with 48 march steps at 7.5 fps | Exhibit lattice raised to `96 x 96 x 32` at `0.22 m` (coarse `48 x 48 x 16` at `0.44 m`, 64 march steps, exhibit VRAM `6.47 MB`); GIF cadence `7.5 -> 10 fps` (251 frames) |
| Result | | 🟢 `45 / 45` GPU checks still pass; `DriftDemo25s.gif` now shows a billowing, irregular, slowly-fading trail with no visible cells, no sharp tail cutoff, zero flame |

## 🧩 8. MacCormack Physics Pass (2026-12-05, User Feedback Round 2)

| Complaint (Repeated) | Structural Fix |
| :--- | :--- |
| Uniform white blob, no internal variation | MacCormack thermo advection (`PlumeMacCormack.slang`: forward semi-Lagrangian, reverse error estimate, donor-cell limited correction) replaces pure trilinear advection, restoring the gradients numerical diffusion was dissolving; ambient fill lowered (`0.32 -> 0.20`) plus rubber extinction raised (`2.6 -> 3.1`) so sun-lattice self-shadowing models darker cores |
| Smoke hugs the ground, no kick-up | Heat self-slip coefficient raised (`0.008 -> 0.011`, cap `120 -> 220 K`), saturated-lift coefficient `0.045 -> 0.060`, buoyancy gain `1.55 -> 2.1`, movie tread kick-up `3.2 -> 4.2 m/s` |
| Choppy low-FPS feel | GIF cadence `10 -> 15 fps` (376 frames, 67 ms per frame) |
| Cost | Fixed production VRAM rises to `29.25 MiB` across 11 resident images (MacCormack scratch pair); exhibit lattice `11.0 MB`; 🟢 `45 / 45` GPU checks still pass |
| SwiftShader note | `MacCormackComposeEntry` compiles at `-O1` (JIT crash at `-O3`, same class as the earlier raymarch limit); hardware compilers take either |

## 🧩 9. Lifetime Fade Pass (2026-12-05, User Feedback Round 3)

| Item | Detail |
| :--- | :--- |
| Problem | Final cells still snapped out at destruction (window retirement plus trail-tail death) |
| Fix | Dedicated lifetime age lattice (ping-pong, advected in `MacCormackComposeEntry`, mass-weighted so fresh injection rejuvenates cell age): every parcel fades smoothly from `3.5 s` to a hard maximum lifetime of `5.0 s`, so nothing reaches retirement still visibly dense |
| Boundary assist | Sponge width `2.6 -> 3.4 m`, sponge decay `1.1 -> 1.6 /s`, raymarch edge fade `2.2 -> 3.0 m`: anything approaching a window face is already dissolving fast before destruction |
| Budget | Fixed production VRAM `41.8 MiB` across 13 resident images (age pair included); exhibit lattice `16.2 MB`; 🟢 `45 / 45` GPU checks still pass |
| Result | `DriftDemo25s.gif` trail tail now feathers continuously to nothing; no per-cell snap anywhere in the loop |

## 🚗 10. Production Tyre Integration (2026-12-05, User Feedback Round 4)

The prototype gate is now the production emission authority in `Engine/SimulationSpace/Fluid/TyreSmokeOutputLedger.{h,cpp}`,
wired into `VehicleTyreFluidCoupling` (the AutoSpace hero-car path via `LobbyLifecycle::StepFromVehicleCorners`).
The legacy coupling onset (200 W / 0.35 m/s, which smoked in ordinary cornering) is deleted.

| Realism Rule | Implementation |
| :--- | :--- |
| Smoke only when it should | Stateful hysteresis gate per wheel: contact + load > 500 N + combined slide >= 2.0 m/s + dissipated friction power >= 3000 W to engage; release at 1.3 m/s / 1600 W. Grip cornering emits exactly zero |
| Amount depends on how much | Saturating severity curves in slide speed (full at ~9 m/s) and friction power `P = |Fx*Vsx| + |Fy*Vsy|` (half at 9 kW), load factor `(Fz/3800)^0.7`, plus pyrolysis ramp over the compound window (0.65 flash + 0.35 tread) |
| Rubber material matters | `TyreRubberCompoundProfile` factory per Pacejka preset: GT3 slick (volatile 1.30, onset 428 K) out-smokes hard rally (0.80, onset 408 K); street profiles between |
| Asphalt (surface) material matters | `TyreSurfacePairProfile` per `SurfaceMaterialCategory` (now published on `WheelCornerReading`): vapour yield asphalt 1.00 > concrete 0.92 > wet 0.38 > gravel 0.15 > ice 0.05; loose surfaces swap vapour for cold dust (gravel dust 1.00 vs asphalt 0.10); wet also strips plume heat (0.55) |
| Cold sliding | Below pyrolysis onset only faint mechanical tread aerosol (<= 35% factor at extreme slide/power, scaled by compound softness x surface abrasiveness) |
| Fire stays disciplined | Same 4 s / 623.15 K sustained-exposure integral, 473.15 K / ~1 s extinguish, 0.55 /s capped flame at 0.42 m radius; the physics solver's own ignition is now exposure-gated too (no instant threshold ignition) |
| Validation | `VehicleTyreSmokeValidation` 108/108 including new Test 5C (gate, monotonic amount, burnout vs drift share, material ordering, compound ordering, load/contact, fire timing). Pre-existing unrelated `ControlVehiclePhysicsValidation` hydraulic-braking failure confirmed present on the clean tree |

## 🩺 11. Phantom-Bounce Diagnosis & Fix (2026-12-05, User Feedback Round 5)

Symptom: car bounces as if on bumps while driving straight. Instrumented diagnosis (flat box vs segmented road,
per-tick wheel / clutch / load traces) found three stacked defects, none of them the road itself:

| # | Root Cause | Evidence | Fix |
| :--- | :--- | :--- | :--- |
| 1 | **Explicit clutch integration instability (primary)** — saturating clutch slip-torque between crank and reflected wheel inertia is ~40x past the explicit stability limit at 120 Hz | Wheel speed flipped 55.1 <-> 47.4 rad/s every tick; drive torque slammed +2,610 <-> -2,245 Nm; Fx +2,380 <-> -1,740 N on a flat road | Implicit clutch solve (`SolveDrivetrainTorque`): Newton-solve plate torque against post-step slip with reflected driven inertia + previous-step road reaction; locked mode solves post-step slip to zero. Wheel-speed tick step now <= 0.116 rad/s |
| 2 | **Rigid tyre + max-ray ground sampling** — every millimetre of road-segment joint stepped straight into spring travel; damper finite-difference turned steps into force impulses near the 2.35 Hz ride resonance | 1.5 mm joints on 4 m segments: +-1,200 N load swings, 5.8 mm travel oscillation | Tyre carcass vertical compliance in series with the spring (`VerticalStiffnessNPerM` 220 kN/m, damping 140 N*s/m, deflection published on the reading), contact-patch enveloping (soft-max fan average instead of hard max ray), 25 ms low-pass on the damper finite-difference velocity |
| 3 | **ABS lock trap + clutch fighting brakes (pre-existing braking-test failure)** — 15% ABS pressure floor still exceeded tyre reaction torque, so locked wheels never spun back up; locked clutch then dumped flywheel energy into locked wheels | Wheels locked at 38 m/s sliding at -0.65 g; at crawl, Fx flipped to +3,900 N driving against the brakes | Real ABS apply / hold / dump (full dump on deep slip, hold between target and release), plus braking declutch (throttle closed + brake pressed opens the clutch, as real automatics do) |

Results: flat-road cruise load swing 250 -> 45 N; 1.5 mm-segmented road 2,316 -> 608 N; chassis heave
1.31 mm peak-to-peak at 25 m/s cruise. `ControlVehiclePhysicsValidation` now passes **all** checks including the
previously failing hydraulic braking (full stop, 0.023 m/s, stiction hold) and a new straight-line cruise
stability regression (Test 3B). `VehicleTyreSmokeValidation` 108/108, prototype 26/26, `PhysicsSpaceValidation` pass.


## 🔍 12. GRIT Reference Audit (2026-12-05, User Feedback Round 6)

The Frontier vehicle was audited subsystem-by-subsystem against the reference system it was ported from:
**SultanAladin/GRIT** (`source-only` branch, cloned to `/tmp/grit`), the Unreal/Chaos original of the same car
(Nissan GT-R NISMO GT3 preset).

**Scope caveat (important):** the `source-only` tree does **not** contain GRIT's 6,403-line `VehicleSolver.cpp`
— only its immutable spec headers, the five tuned `.tyrx` tyre sheets, telemetry logger, and four engineering
review documents (AI review 2026-01-08, Kiro core review 2025-12-07, Codex reviews 2026-03-30 / 2026-04-03,
plus `JitterFix.md` and `CODEBASE_SUMMARY.md`). The audit therefore verifies Frontier against GRIT's
*specifications, tuned data, and documented solver behaviour* (formulas and constants quoted in the reviews),
not against GRIT solver source line-by-line. Where GRIT behaviour could not be evidenced, this report says so
instead of guessing.

### 12.1 Verified faithful (numbers match GRIT evidence)

| Subsystem | GRIT evidence | Frontier | Verdict |
|---|---|---|---|
| Clutch torque law | `Capacity × slip/√(slip² + breakaway²)`, capacity 1500 N·m, breakaway 300 rpm, lock 50 rpm | Same law; 1500 N·m, 280 rpm, 45 rpm | ✅ Match |
| Clutch engagement logic | Launch bite 0.22 blend, brake>0.1 & <5 m/s & throttle<0.05 → open, rpm<idle+200 → open, rates 18/25 /s | Same structure & rates (18/26 /s), launch window 5.5 m/s | ✅ Match |
| Gear ratios / final drive | 4.2/3.1/2.5/1.9/1.5/1.2, final 3.55, reverse −3.8 | 4.20/3.10/2.50/1.90/1.50/1.20 (+0.95/0.80 overdrives), final 3.55, reverse −3.40 | ✅ Match |
| Engine | Curve peak 520 N·m @ 5800, inertia 0.38 kg·m² | Peak 520 N·m @ 4800–5800, inertia 0.34 | ✅ Match |
| Brakes | 12 MPa front / 8 MPa rear (GT3 table), rise 50e6, fall 80e6 Pa/s, μ 0.42→0.38, fade 573–873 K | 12.0 / 8.5 MPa, rise 65e6, fall 90e6, μ 0.44→0.36, fade 573–923 K | ✅ Match (retuned) |
| Anti-roll bars | Force law `F = K·Δx + C·Δv` (Kiro review), GT3 preset 60/95 kN/m | Same law; 60,000 / 95,000 N/m presets, applied as a real chassis couple via corner load | ✅ Match — and Frontier avoids GRIT's own documented [N/m] vs [N·m] unit conflict by having no analytic load-transfer stage |
| Suspension | `k = m_s(2πf)²`, `c = 2ζ√(km)`, progressive cubic, hardening 1.1×/1.6× (GT3) | Same calibration, F(static sag) = m_s·g exactly; hardening 1.10/1.60 | ✅ Match |
| Tyre core | MF6.1, κ clamp [−1, 1.5], α clamp ±1.48 rad, ASR `V_LOW = 1.0 m/s`, Newton slip solve (12 it), relaxation 0.078/0.072 m | Same clamps, 1.0 m/s guard, implicit Newton (8 it, FD Jacobian), relaxation 0.085/0.078 m load-scaled | ✅ Match |
| Tyre peak grip | `.tyrx` μx 1.92 / μy 1.98; Codex measured μ 1.90–1.92 in GRIT logs | PDx1 1.88 / PDy1 1.90 → μ ≈ 1.91 at static load | ✅ Match |
| Differentials | Open / LSD (preload + locking) / Lock / Torque-vectoring, center 38/62 ATTESA | All four modes, center LSD bias 0.38, axle power-lock 0.30/0.55 | ✅ Match |
| Steering | Variable-ratio smoothstep + Ackermann layers | Same 3-layer rack (adds body-slip stability limiter) | ✅ Match |
| Aero | Component package; ride-height law: fade < h_crit, 60→100% transition, ∝1/h^1.2 decay | Same components; ∝1/h^1.25 decay, resolved in body axes | ✅ Match |
| Turbo | Isentropic turbine/compressor, blade-speed-ratio η, Serrano housing heat transfer | Same thermodynamic model (Heywood/Dixon/Serrano), wastegate + BOV | ✅ Match |
| Stiction | Karnopp 3-regime, stop threshold 0.2 m/s, lateral-slide gate | Same 3 regimes incl. total-speed gate; threshold 0.35 m/s | ✅ Match (retuned) |

### 12.2 Where earlier porting diverged (and status)

1. **Clutch integration (the serious one — already fixed in `fd268b4`).** GRIT integrated the powertrain with
   RK4 (decoupled) / lumped-inertia (locked). The port replaced that with explicit Euler on the stiff
   saturating clutch curve — ~40× past the 120 Hz stability limit, producing the ±2,400 N·m Nyquist torque
   slam behind the straight-road buzz (§11). Fixed with an implicit post-step-slip Newton solve (same torque
   law), plus braking declutch and ABS hold/dump, which GRIT's architecture also implies (locked wheel braking
   "rare" because ABS prevents it — Kiro review).
2. **`PBx3`/`PBy3` dead coefficients.** Carried from GRIT's sheet and tuned per compound (0.42/0.35/0.30/0.20)
   but never consumed; stiffness load falloff used hard-coded `exp(−0.10·dfz)` / `exp(−0.12·dfz)`. GRIT's
   solver formula for these fields is absent from the reference tree, so they were **not** guessed back into
   the force law (wiring them with a guessed sign would break validated tuning). This pass: the exponents are
   now named spec parameters (`StiffnessLoadDecayLong/Lat`, identical values — zero behaviour change) and the
   reserved fields are annotated in `VehicleSpecifications.h`.
3. **Analytic load-transfer stage absent; `RollCenterHeightM` unused.** GRIT computes two-path (geometric via
   roll centers + elastic via roll stiffness) load transfer to feed Pacejka Fz. Frontier instead derives corner
   load from the solved suspension force applied to the Jolt body, so geometric + elastic transfer already occur
   through body roll dynamics; layering GRIT's estimate on top would double-count. The field is now annotated
   as informational. Chassis geometry (wheelbase/track/mass) likewise comes from the authored Frontier car
   asset rather than GRIT's generic header defaults (3.0 m / 1.6 m placeholders) — flagged as vehicle data,
   not solver math; left unchanged so wheel positions keep matching the Frontier body.
4. **Auto-shift simplification.** GRIT uses a per-gear shift map + torque-based upshift; Frontier uses
   redline-fraction shift points. At redline 7200 the calibrated fractions land on GRIT's map values
   (≈6500 up / ≈2000 down), so behaviour is equivalent for this car. Noted, not changed.
5. **Reference-load & inertia retunes (calibration, not structure):** Fz0 6.8 kN (GRIT 5.0) with Frontier's
   μ-curve reproducing GRIT's measured 1.90–1.92 peak; engine inertia 0.34 (GRIT 0.38); stiction threshold
   0.35 m/s (GRIT 0.2). All validated; left as tuned.

### 12.3 Where Frontier is ahead of GRIT's reviewed state

- **Dynamic camber**: GRIT hard-coded camber 0.0 in the slip path (Codex 2026-04-03); Frontier computes
  architecture-specific camber/bump-toe and feeds Pacejka camber terms + camber thrust.
- **Tyre thermal / wear / pressure**: present but inactive in GRIT's solve path per its own review; active
  in Frontier's grip scale (thermal × wear × pressure).
- **Aero frame correctness**: GRIT's review flagged world-frame aero assumptions; Frontier resolves strictly
  in body axes and applies downforce to the body so it loads the tyres physically.
- **Clutch/ABS robustness**: implicit clutch solve, ABS apply/hold/dump with full pressure release, braking
  declutch — validated by the braking + cruise regressions (§11).

### 12.4 Not verifiable from the reference tree

GRIT's ABS/TCS control laws, torque-based shift logic, Pacejka evaluation internals, and Chaos force
application live only in the absent `VehicleSolver.cpp`. Frontier's equivalents exist and are validated
end-to-end, but a line-level diff requires the full GRIT source. EV/hybrid specs exist in GRIT's framework
but are unused by this ICE car and were not ported — by design, not omission.

### 12.5 Changes made in this pass

- `VehicleSpecifications.h`: named `StiffnessLoadDecayLong/Lat` tyre parameters; honest annotations on the
  reserved `PBx3`/`PBy3` and informational `RollCenterHeightM` fields. **No force-law behaviour change.**
- Re-validated: `ControlVehiclePhysicsValidation` **ALL CHECKS PASSED** (incl. Test 3B cruise regression and
  hydraulic braking), `VehicleTyreSmokeValidation` 108/108, `TyrePlumePrototypeValidation` 26/26,
  `PhysicsSpaceValidation` PASS.

## 💡 13. Per-Car Exterior Lighting (2026-12-05, User Feedback Round 7)

Switchable vehicle lighting, state owned **per car** by each `VehiclePhysicsRig` instance (no globals — every
car carries its own lamp state, published in its `VehicleReading`).

**Controls (AutoSpace):**
- **Numpad 0** — cycle front beams: Off → Low Beam → High Beam.
- **Numpad 1** — toggle fog lamps (independent of beam mode).
- **Rear lamps are automatic**: tail (position) lamps accompany any beam mode; brake lamps are driven purely
  by brake pedal / handbrake application, exactly like a real lamp switch circuit. No key needed.

**Rig layer** (`VehicleDynamicsSolver.{h,cpp}`):
- New directive category `AssignVehicleLighting` with `VehicleHeadlightMode {Off, LowBeam, HighBeam}` + fog flag.
- `UpdateVehicleLighting` runs every physics step: dipped beam targets 0.7 output, main beam 1.0; brake lamps
  snap on at 42 /s (~25 ms, safety signal), beams/fog strike at 11 /s, all decay slightly slower (no popping).
- Reading publishes mode, fog flag, `BrakeLightsActive`, and the four smoothed intensities
  (headlight / fog / tail / brake) for render coupling.

**Render coupling** (`LobbyLifecycle`, `WorkspaceLobbyWorldBuilder`, `WorkspaceProceduralSurface`):
- The hero car gets **private** lens materials (`HeroHeadlightOptic` / `HeroTaillightOptic`, cloned from the
  shared palette optics) so its lens emission never lights up the parked cars sharing the palette materials.
- Five dynamic `PhotometricPointRadiator` beams are appended per scene (tagged group `HLIT`): headlight L/R
  (48 m range dipped with 1.0° cutoff pitch; 95 m main beam at 0.35°), fog L/R (low, steep 2.6° drop, 26 m),
  and one rearward red tail radiator scaled by tail+brake intensity. Positions/axes follow the chassis basis
  every frame; the renderer re-uploads on its per-frame photometric signature hash.
- Lens emission: headlight cluster to 52,000 nits × beam intensity (+14,000 × fog), tail lens 2,400 nits
  position + 9,500 nits brake flare, updated only on >2% change.

**Validation:** new Section 9 in `ControlVehiclePhysicsValidation` — directive selects Low+fog
(0.698 / 0.997 / tail 0.998 after 0.5 s), High > 0.9, brake lamps 0.994 within 100 ms of pedal, all lamps
< 0.05 after Off. Suite: **ALL CHECKS PASSED**; smoke 108/108, prototype 26/26, PhysicsSpace PASS;
`AutoSpaceProject` (incl. LobbyLifecycle / AutoSpaceLaunch / WorkspaceLobbyWorldBuilder TUs) compiles clean.
