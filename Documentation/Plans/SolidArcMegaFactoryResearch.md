# SolidArc Mega-Factory Equipment — Schematic Research & Dimension Dossier

**Date**: 2026-12-04  
**Branch**: `arena/65bd1caf-frontier`  
**Scope**: New `Factory` modular category (10 dual-gated exact B-rep generators: 3 cranes, 3 access systems, 4 plant props)  
**Engine**: `Engine/Workspaces/ParametricSketcher/Document/SolidArcFactoryEquipment.{h,cpp}`

---

## 🧭 Design Basis

Every generator below is parameterized from published safety standards and manufacturer catalogue callouts rather than freehand proportions. Shared structural helpers emit genuine rolled **I/W-beam** (12-vertex web+flange contour) and **U-channel** (8-vertex contour) extrusions along arbitrary 3D axes, hot-dip galvanized tubular guard-rails (top + knee rail + 100 mm toeboard), bar-grating/diamond-plate treads with contrast nosings, and **DIN 15401** forged single-hook load blocks.

---

## 1. Cranes & Hoisting

### 1.1 Double-Girder Overhead Travelling Crane (`Factory.BridgeCrane`) — CMAA Spec 70 / QD 10 t
Source callouts: CED Engineering *Overview of EOT Cranes*; Yuantai QD 10 t table; Henan Mine double-girder dimension table.

| Parameter / Callout | Published Range / Value | SolidArc Default |
| :--- | :--- | :--- |
| Clear span `S` (rail centre-to-centre) | 10.5 – 31.5 m (workstation bays from 6 m) | **12.0 m** |
| Rail top to crane top `H` | 1350 – 1926 mm | **1450 mm** (`GirderDepth` 1.20 m + rail/trolley) |
| End-truck wheelbase `W` | 2700 – 4050 mm (10.5–22.5 m span) | **3.60 m** |
| End-truck overall length `B` | 3200 – 5704 mm | **4.40 m** |
| Trolley rail gauge `K` | 1400 – 2550 mm | **1.80 m** |
| Runway rail | P43 (43 kg/m) / QU70 high-strength flat | P43 head 70 mm × 140 mm |
| Crane travel wheels | Double-flange forged, Ø400–630 mm | Ø500 mm |
| Electrification / access | Conductor bar + festoon; service walkway w/ guardrail & toeboard | Walkway + pendant/cab gated |

**Schematic layout** (world axes: bridge spans **X**, runway travels along **Y**, lift along **Z**):
```
        Runway I-beam + P43 rail (Y = ±RunwayLength/2) on H-columns w/ corbels
  Y ▲   ┌═══════════[End truck ○───○]════════════════════════════┐
    │   ║  Box girder 1 (X span)          ┌──────┐               ║
    │   ║  ═══════════╪═══════════════════╪ Drum ╪══════════════ ║  ← Crab trolley (gauge K)
    │   ║  Box girder 2 + walkway+rail    └─┬──┬─┘               ║
    │   └═══════════[End truck ○───○]═══════╪══╪═════════════════┘
    │                                  4 rope falls
    │                                    [Sheave block]
    │                                  DIN 15401 J-hook
    └──────────────────────────────────────────────────────────► X (Span S)
```

### 1.2 Free-Standing Pillar Jib Crane (`Factory.JibCrane`) — Gorbel FS300 / Spanco 2 t
Source callouts: Spanco `100-17W16-1514` (2 t, 15 ft span, 14 ft HUB) & `100-1208-1109` (0.5 t); HSI Model 351; Gorbel FS300.

| Callout | Spanco 2 t (15'×14') | Spanco 0.5 t (11'×9') | SolidArc Default |
| :--- | :--- | :--- | :--- |
| Span (mast CL → boom tip) | 4.572 m (15 ft) | 3.353 m (11 ft) | **4.50 m** |
| Height under boom (HUB) | 4.267 m (14 ft) | 2.743 m (9 ft) | **4.20 m** |
| Mast pipe OD | 406 mm (16 in) | 324 mm (12¾ in) | **0.406 m** |
| Boom section | W16×45 (406 mm deep, 181 mm flange) | S8 / W8 | W16 I-beam (0.406 × 0.18 m) |
| Base plate | Hexagonal, 12 × Ø25 mm anchors | Hexagonal, 6 anchors | Hexagonal + 12 anchors |
| Knee gussets | 6 radial, 741 mm tall | 6 radial, 518 mm | 6 radial gussets |
| Rotation / stops | 360° continuous (top collector) | 360° | `BoomYawDeg` + tie-rod / underbrace / cantilever choice |

### 1.3 Rail-Mounted Portal Gantry Crane (`Factory.GantryCrane`)
A-frame / box-leg portal gantry for indoor heavy bays & steel yards: twin box girders on splayed portal legs with knee struts, 2-wheel sill bogies with rail sweeps on floor rails, top-running hoist crab + DIN hook block, and gated leg access ladder.

### 1.4 Forged Load Hook (`AddForgedHookBlock`) — DIN 15401 / EN 13001-3-5
Published single-hook table (Heuer / KPK / van Beest):

| Hook No. | WLL (class P / M) | Throat `a1` | Depth `h1` | Length `l1` | Shank `d1` | Saddle `b1` | Nut |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 2.5 | 6.3 t / 12.5 t | 63 mm | 67 mm | 253 mm | 42 mm | 53 mm | M36 |
| **4** | **10 t / 20 t** | **71 mm** | **80 mm** | **285 mm** | **48 mm** | **63 mm** | **M42** |
| 5 | 12.5 t / 25 t | 80 mm | 90 mm | 318 mm | 53 mm | 71 mm | M45 |
| 6 | 16 t / 32 t | 90 mm | 100 mm | 380 mm | 60 mm | 80 mm | Rd50×6 |

SolidArc extrudes the forged C/J meridian contour symmetric about its centre plane (`b1` thickness), adds the spring safety latch across throat `a1`, crosshead, thrust-bearing locknut and twin-cheek sheave block with 4 reeved wire-rope falls.

---

## 2. Industrial Stairs, Platforms & Fixed Ladders

### 2.1 Steel Access Stair (`Factory.IndustrialStair`) — EN ISO 14122-2 / -3 & OSHA 1910.25/29
| Rule | Standard Requirement | SolidArc Implementation |
| :--- | :--- | :--- |
| Pitch | 30°–45° (38°–42° preferred; >45° = stepladder) | `InclineDeg` 30…45° (default **40°**) |
| Riser / going | h = 150–200 mm, g = 200–300 mm, overlap ≥ 10 mm | `Risers = round(Rise / 0.195)`, `Going = Rise / tan(θ)` (clamped 0.21–0.30 m) |
| Clear width | ≥ 600 mm single, ≥ 800 mm general, ≥ 1000 mm two-way | `ClearWidth` 0.60…1.60 m (default **1.00 m**) |
| Tread section | 30×3 mm bearing bars, serrated nosing, 1.5 kN point load | 30 mm grating-equivalent tread + 40 mm contrast anti-slip nosing |
| Guard-rail height | ≥ 1100 mm above pitch line / platform (OSHA 42 in = 1067 mm) | `GuardrailHeight` default **1.10 m** |
| Handrail grip | Circular Ø 25–50 mm | Ø42.4 mm CHS (`r = 21.2 mm`) |
| Knee rail | Gap ≤ 500 mm clear to top rail & pitch line | Mid-rail at 0.55 m (Ø33.7 mm) |
| Toeboard | ≥ 100 mm high at platform / open edges | 100 × 6 mm flat bar (`ToeBoardsEnabled`) |
| Post spacing | ≤ 1500 mm | `ceil(Span / 1.40)` posts |

### 2.2 Crossover Stair Bridge (`Factory.CrossoverPlatform`)
Two opposed ISO 14122 flights + elevated bar-grating bridge deck over conveyors/pipework on HSS perimeter columns with optional knee bracing, full perimeter 1100 mm guard-rails + 100 mm toeboards, and stair-entry openings.

### 2.3 Caged Fixed Ladder (`Factory.CagedLadder`) — EN ISO 14122-4:2016
Source callouts: Metronel 6 m ISO 14122-4 worked example; Dengtai / JOMY catalogue.

| Rule | Requirement | SolidArc Default |
| :--- | :--- | :--- |
| Rung pitch | Constant 225–300 mm (6 m = 21 spaces @ 285.7 mm) | **0.28 m** |
| Rung section | Flat walking surface ≥ 20 mm (round bar non-compliant) | 30×30×2 SHS flat side up |
| Clear width between stiles | 400–600 mm | **0.50 m** (exit widened to 0.60 m) |
| Stile extension above arrival | ≥ 1100 mm walk-through grab rails | **1.10 m** |
| Cage trigger / start | Fall > 3 m; lowest hoop 2200–3000 mm above base | **2.40 m** |
| Hoop inside diameter / depth | 650–800 mm | **Ø750 mm**, rung face → back 700 mm |
| Hoop spacing | ≤ 1500 mm (≤ 1000 mm preferred) | **1.00 m** |
| Cage vertical straps | ≥ 5 bars, chord pitch ≤ 300 mm, max opening ≤ 0.40 m² | **6 straps** on 40×5 mm flat hoops |
| Rest platform | Every ≤ 6–10 m climb | Gated `RestPlatformEnabled` + self-closing gate |

---

## 3. Mega-Factory Plant Props

### 3.1 Troughed Belt Conveyor (`Factory.BeltConveyor`) — CEMA 35° 3-Roll Idlers
- Lattice/channel truss along X, 3-roll troughing carrying idlers (`TroughAngleDeg`: 0° flat / 20° / 35° / 45°) + flat return idlers underneath.
- Head & tail drums (Ø400 mm), continuous top carrying + bottom return belt runs (separate rubber bodies), shaft-mounted gearmotor with gated torque-arm guard, bolted HSS support bents (`SupportBays`), optional weather hood.

### 3.2 Bolted Bulk Storage Silo (`Factory.StorageSilo`)
- Welded cylindrical shell (default **Ø3.0 m × 6.0 m**), **60° conical hopper** (mass-flow grain/plastic pellet angle), discharge slide-gate flange at 1.4 m ground clearance.
- Ring girder on 4/6/8 HSS legs with X-bracing, 20° conical roof with fill inlet + pressure-relief vent, gated roof guard-rail ring and side caged ladder.

### 3.3 MCC Switchgear Lineup (`Factory.SwitchgearLineup`) — IEC 61439-1/-2 / ABB MNS-MCC
- Standard section **2200–2300 mm H × 500–600 mm D**, modular bay widths 500 / 600 / 800 / 1000 mm (default **4 bays × 0.60 m × 2.20 m H × 0.60 m D**).
- 100 mm channel plinth, roof lifting angles, segregated top horizontal busbar compartment (Form 4b), 6E (150 mm) withdrawable starter drawers with rotary disconnect handles, vertical wireway doors, louvred vents, emissive R/Y/G pilot lamps, and gated main-incomer HMI + top cable trunking.

### 3.4 Selective Pallet Racking (`Factory.PalletRack`) — Teardrop Heavy-Duty Rack
- **2700 mm** box-beam bays (1.8–3.6 m), **1100 mm** deep blue upright frames with horizontal + diagonal lattice bracing and anchored footplates, orange roll-formed box beams (`LevelCount` 2–5, default 3 @ 1.35 m pitch).
- Optional EUR pallets (1200×800×144 mm, 9 blocks + deck boards) with gated load style (**kraft cartons / steel drums / timber crates**) and upright frame protectors.

---

## 📚 References Consulted
1. item Industrietechnik — *Stairways and platforms: EN ISO 14122-2 / -3 guidelines* (`us.item24.com`).
2. Tubesca-Comabi / Krause — *EN ISO 14122 45° industrial stairways* (1100 mm rails, ≤1500 mm posts, ≥100 mm toeboards, 225 mm going).
3. ULAMEX / WEMA — *Galvanized grating stair treads* (600/800/1000 mm widths, 240/270/300 mm depths, 30×3 mm bearing bars).
4. Metronel — *Fixed ladder with a safety cage: EN ISO 14122-4* (`metronel.com/blog/fixed-ladder-safety-cage`).
5. CED Engineering — *Overview of Electric Overhead Traveling (EOT) Cranes* (`cedengineering.com`).
6. Yuantai / Henan Mine — *QD 10 t double-girder EOT crane dimension tables* (H, H2, H4, W, B, K, P43 rail).
7. Cisco-Eagle / Spanco / Gorbel / HSI — *Free-standing base-plate jib crane specification sheets* (FS300, 100-17W16-1514, Model 351).
8. Heuer Hebetechnik / KPK Cranes — *DIN 15401 machined single forged hook tables* (No. 2.5–10).
9. ABB / Mitsubishi Electric — *MNS-MCC & Type-D LV Motor Control Center technical manuals* (IEC 61439, 2200/2300 mm H, 6E = 150 mm grid).
