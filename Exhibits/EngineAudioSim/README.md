# REVSIM — reference build (theirs)

A static build of the reference engine-audio demo, hosted here so both demos can be served side by side
(and via `raw.githack.com`) from this repository.

- Source: `github.com/eosclient0001-rgb/EngineAudioSim`, branch `main`, commit `af6d231a8eed81a8f550a82680fad410bec7b793`
- Build: `npm install && npx vite build --base=./` (Vite 6 + React 19 + Tailwind 4); `dist/` copied here verbatim
- Architecture: AudioWorklet per-cylinder pulse scheduling through an asymmetric combustion-pulse wavetable with
  dynamic harmonics, plus continuous nodes for supercharger / turbo / EV layers

Compare against ours: `Experimental/EngineAudioLab/`.
