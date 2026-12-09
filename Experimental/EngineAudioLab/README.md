# Engine Audio Lab — Frontier's procedural engine-audio demo

Single-file Web Audio demo (`index.html`, no build step, no assets) built for a side-by-side comparison with the reference
REVSIM build (`Exhibits/EngineAudioSim/`, source at `github.com/eosclient0001-rgb/EngineAudioSim`).

**Architecture — deliberately a different take from the reference:** the reference schedules per-cylinder asymmetric pulses
through a shared wavetable; this lab instead synthesises the engine block as **crank-order additive harmonics** (half and whole
orders, firing order emphasised per configuration) and gives the exhaust its voice through **two modelled pipes** — one per
cylinder bank — implemented as damped feedback-delay lines with three fixed odd-mode formant resonators each, excited by
N-wave pressure pulses (sharp front, blowdown, rarefaction tail). Cross-plane V8s fire with physically uneven per-bank
intervals (the idle lope), 90° V10s get the 54/90° limp, flat-planes stay even.

- **Intake** — cam-order tone through two high formants, gain ∝ load²
- **Mechanical** — valve clicks on firing events, timing-drive whine at 3× crank
- **Turbo** — first-order boost lag, compressor whine ∝ boost², wastegate flutter on lift
- **Supercharger** — fixed-ratio straight-cut gear whine
- **EV** — PWM inverter carrier with phase-modulated sidebands + reduction-gear whine, 2-speed box
- **Events** — starter crank-and-catch, overrun pops, rev-match blips, shift torque cuts, auto box with kickdown
- **Lab panel** — per-layer mix sliders, event toggles, live waveform + spectrum

Serve the folder statically (`python3 -m http.server`) or open `index.html` directly. Keys: ↑ throttle · ↓ brake · A/Z gear ·
Space start/stop.
