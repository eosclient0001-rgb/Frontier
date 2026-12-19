# 🧩 AutoSpace Tyre-Smoke Crash Fix, Thermal Buoyancy & 3D Vortex Turbulence Report (`2026-12-06`)

> **TL;DR**: **`AutoSpace` runs crash-free on `GTX 1650 SUPER` (`4144 MiB`, `LowVRAM=YES`) and simulates physically buoyant, curl-turbulent, wheel-spin-driven 3D volumetric tyre smoke and continuous flame trails from stationary burnout through high-speed drifting to open-sky dissipation.**
> - **Phase 1** resolved the `VK_ERROR_DEVICE_LOST` swapchain/overlay synchronization race and fixed VRAM budgeting (`16.4 MB` fixed 3D budget on `80×32×80 @ 0.22 m`).
> - **Phase 2** resolved sealed `InfiniteFloor` boundary fog blow-ups (`vol.CellOriginSparse`), GPU velocity self-advection + sweep-0 pressure retention, `40 Hz` `SweptCapsule` moving-wheel ribbons, and `680 m` split-portal wheel contact jumps.
> - **Phase 3** resolved flat ground-hugging ribbons, beaded moving fire spheres, and static smooth wheel puffs by restoring **Boussinesq thermal convection (`BuoyancyPerTemp = 11.20`)**, wiring live **2-octave `CurlNoiseTurbulence` + per-wheel `Orbit` tyre-spin vortex + rear diffuser `RotationalColumn` upwash** `ForceModelGpuRecord`s into `FluidForcesCompute`, switching moving burning wheels from `SpherePair` to **`SweptCapsule`** continuous fire streaks, and upgrading volumetric raymarching with a **`48³` periodic Schneider Worley-FBM + divergence-free 3D curl vector texture (`ImgDetailNoise32_`)**, Worley-sculpted directional self-shadowing, and adaptive fixed-pitch anti-aliased stepping — verified across **`166 / 166` `VehicleTyreSmokeValidation --gpu` checks**, **`32 / 32` `FluidSolverValidation` checks**, and live `AutoSpace` burnout & drift captures.

---

## 🔍 1. Root-Cause Diagnosis Across Phases 1 – 3

| Observed Live `AutoSpace` Symptom | Exact Root Cause in Code | Implemented Fix |
| :--- | :--- | :--- |
| **1. `GTX 1650 SUPER` crash on smoke onset (`Phase 1`)** | `ViewportSwapchainPresenter::BlitRenderUnit` lacked external subpass/source barriers and `PresentImageView` bypassed `VulkanInterchange::TimelineSyncHandle`, racing `SimulationViewportOverlayRasterization` on `ImgFluidCompositeOut_[slot]`. | 3-slot `ViewportSwapchainPresenter` + 4-slot `SimulationViewportOverlayRasterization` barriers, triple-buffered `BufForceRecords_`, `1.15x` step clamp, and `ForHardwareVramBytes` (`80×32×80 @ 0.22 m` on `<= 5 GiB`). |
| **2. End-of-drift full-screen fog & blob grid (`Phase 2`)** | `DispatchGpuAsync` left `vol.CellOriginSparse = { -24, -48, -24, 0 }`, sealing all 6 `InfiniteFloor` faces; GPU lacked velocity self-advection/dissipation; `FluidVolumeMarchCompute` boosted thin haze (`* 1.32`) into periodic Worley spheres. | Exact world-cell `vol.CellOriginSparse` + open-sky `OpenFace` (`WorldFromCell.y >= 0.0`), GPU velocity self-advection (`0.984`) + sweep-0 `0.94` pressure retention, `SampleVolumeDenseOpenAware`, and subtractive-only Worley carving. |
| **3. Beaded glowing fire spheres while driving (`Phase 3`, `image-1.png`)** | Burning wheels branched unconditionally into `SpherePair` (`shape = 3`, discrete `0.15 m` spheres) and bypassed `SweptCapsule` (`shape = 4`). At `60–90 km/h` (`0.55 m/tick`), `0.15 m` flame spheres separated into glowing orange beads; `stepEmission / effSig` also blew out thin flame fringes. | Added separate `PrevBurnAnchorYUp_` / `BurnStreakActive_` tracking: stationary burning wheels retain `SpherePair` (`60/40` sidewall/tread), while moving burning wheels (`chord > 0.08 m`) emit continuous **`SweptCapsule` flame & smoke streaks**, integrated directly over optical step `ds`. |
| **4. Flat ground-hugging smoke ribbons with zero lift (`Phase 3`, `image-2.png`, `image-3.png`)** | Non-burning smoke injected `Temperature = 0.22..1.07` with `BuoyancyPerTemp = 1.95` and `WeightPerDensity = 0.09`, giving `< 0.02 m/s` vertical impulse after Helmholtz ground projection; `SweptCapsule` diluted momentum (`0.22x`) across long chords; `LowVRAM` ceiling was `6.16 m`. | Raised `BuoyancyPerTemp = 11.20`, lowered `WeightPerDensity = 0.028`, injected `1.05..2.45` hot pyrolysis vapour on non-burning tyres (`< 4.20` fire threshold), scaled `SweptCapsule` momentum (`0.58` velocity blend), raised `LowVRAM` height `28 -> 32` (`7.04 m`), and added `5.0 m` `RotationalColumn` rear slipstream upwash. |
| **5. Smooth, static puffs around spinning wheels (`Phase 3`, `image-4.png`)** | `VehicleTyreFluidCoupling` emitted zero `CurlNoiseTurbulence` or wheel-spin `Orbit` force fields; `ImgDetailNoise32_` (`32³`) stored low-variance positive scalars (`mean ~ 0.58`) with Nyquist-blurred `period=16` in `.b`, `< 0.07 m` effective coordinate warp, and `sunT^0.25` multi-scatter wash-out under `SunIntensity = 5.0`. | Emitted live macro + meso `CurlNoiseTurbulence` (`28.0 / 22.0`, `1.85 m / 0.72 m`) + per-wheel `Orbit` vortex fields (`|WheelSpinRadPerSec|`) into `FluidForcesCompute`; upgraded `ImgDetailNoise32_` to **`48³` RGBA8** (`R` = 3-octave Schneider cumulus Worley-FBM, `GBA` = periodic central-difference 3D curl vector) with `3.10 * cellSize` raymarch warp, `SweptCapsule` radial lobe undulation, Worley-sculpted directional self-shadowing, and fixed-pitch R2-jittered stepping. |

---

## 🧩 2. Modified Engine, Shader & Validation Units

| Unit | Summary of Changes |
| :--- | :--- |
| **`Engine/SimulationSpace/Fluid/VehicleTyreFluidCoupling.{h,cpp}`** | `LowVRAM` `80×32×80 @ 0.22 m` (`7.04 m` vertical plume headroom), `BuoyancyPerTemp = 11.20f`, `VorticityStrength = 3.60f`, hot non-burning pyrolysis vapour (`1.05..2.45`), moving burning `SweptCapsule` (`PrevBurnAnchorYUp_`), live macro/meso `CurlNoiseTurbulence` + top-2 `Orbit` wheel-spin vortex + rear slipstream `RotationalColumn` force fields. |
| **`Engine/SimulationSpace/SimulationViewportOverlayRasterization.{h,cpp}`** | Upgraded `ImgDetailNoise32_` (`BuildPeriodicDetailNoise32`) to `48×48×48` RGBA8: `R` packs high-contrast 3-octave periodic Schneider cumulus Worley-FBM (`periods 3, 6, 12`), and `GBA` packs divergence-free central-difference 3D curl (`0.5 + 0.5 * tanh(curl)`) of 3 independent multi-octave potentials. |
| **`Engine/Shaders/Fluid/{FluidInjectCompute,FluidVolumeMarchCompute}.slang`** | Added 1:1 CPU/GPU `SweptCapsule` radial lobe wobble + `0.58` chord velocity blend; upgraded half-res volumetric raymarch with 2-octave `det.gba` 3D curl coordinate warping (`3.10 * cellSize`), `det.r` cumulus billow carving, Worley-aware directional self-shadowing, high-contrast dual-octave sun scattering, direct `emission * ds` flame integration, and fixed-pitch R2-decorrelated stepping. |
| **`Engine/SimulationSpace/Fluid/FluidGpuSolver.cpp`** | Matched `EvaluateReleaseSourceMaskCpu` `SweptCapsule` radial lobe modulation 1:1 with `FluidInjectCompute.slang` and ensured `ActiveFluidTimerSec_` refreshes strictly on active `sources` so lingering force fields never prevent idle sleep. |
| **`Exhibits/VehicleTyreSmokeValidation.cpp` & `Projects/AutoSpace/Source/AutoSpaceLaunch.cpp`** | Added Test 7A–7C GPU regressions (`Orbit` + `CurlNoiseTurbulence` force submission, `> 1.1 m` buoyant smoke elevation `elevatedCells = 39`, `+1.0 s` post-drift convective centroid rise `1.434 m > 0.391 m`, force decay to `0`, and moving burning `SweptCapsule` continuity) plus `--drive-test={drift,burnout,drift-dissipate}` with `56` adaptive raymarch steps. |

---

## ✔️ 3. Quantitative Validation & Visual Proofs

| Target / Suite | Result | Verified Quantitative Metrics |
| :--- | :---: | :--- |
| `./build/VehicleTyreSmokeValidation --gpu build/CompiledShaders` | 🟢 **`166 / 166` passed** | `80 km/h` drift (`80×32×80 @ 0.22 m`, `40 Hz`): **`12 / 12` continuous wake planes**, **`elevatedCells = 39` (`> 1.1 m`)**, `peakD = 3.004`, `peakSpeed = 8.29 m/s`, `meanHeightM = 0.391 m`; parked-in-cloud `+1.0 s` convective rise **`meanHeightM = 1.434 m`** (`peakD = 0.233`, `v = 4.45 m/s`) -> `+2.5 s` (`visibleFrac = 0`, `peakD = 0.040`) -> `+4.5 s` (`ActiveForceCount = 0`, `FluidActive = false`, `0.00 ms` sleep); moving fire emits `SweptCapsule`. |
| `./build/FluidSolverValidation` | 🟢 **`32 / 32` passed** | All `54 / 54` `.FluidGrid` presets, sparse infinite drift/plume expansion (`4 -> 10` tiles), projection divergence (`0.898 -> 0.0084`), `8,192` tracers & `8,192` debris. |
| `./build/TexturePaintWorkspaceUIValidation` | 🟢 **All checks passed** | Preserves 100% of Track 1 dual-UV `UV1` projection, depth occlusion, Voronoi seam dilation, 2D UV pan/zoom picking, and stationary right-click menus. |
| `AutoSpace --lobby=4 --drive-test={burnout,drift,drift-dissipate}` | 🟢 **`0` errors** | `burnout` (`29.2 km/h`, `RearSlipRL = 0.86`, `RearTempC = 198.4°C`): towering `4+ m` 3D cumulus column + wheel-arch vortex tendrils; `drift` (`61.0 km/h`, `Solves = 65`, `SmokeWheels = 4`): buoyant curling drift plumes rising past the rear spoiler; `drift-dissipate`: clean open-sky dissipation. |

### 3.1 Live `AutoSpace` Burnout & Donut Vortex Plume (`AutoSpaceBurnoutVortexPlume.png`)
![AutoSpace Burnout Vortex Plume](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceBurnoutVortexPlume.png)

### 3.2 Live `AutoSpace` High-Speed Moving Drift Plume (`AutoSpaceDriftSmokeRibbon.png`)
![AutoSpace High-Speed Moving Drift Plume](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceDriftSmokeRibbon.png)

### 3.3 Live `AutoSpace` Post-Drift Open-Sky Dissipation (`AutoSpaceDriftTailDissipation.png`)
![AutoSpace Post-Drift Tail Dissipation](../../Exhibits/Images/VehicleTyreFluid/AutoSpaceDriftTailDissipation.png)
