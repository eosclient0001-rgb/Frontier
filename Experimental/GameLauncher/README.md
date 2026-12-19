# Shelf — Autospace Launcher Prototype

Modular zero-build HTML/CSS/ES-module prototype served locally via `ServeLauncher.py` on `0.0.0.0:8780`.

> Browser prototype for UI/UX exploration only — not the native C++ launcher implementation.

## Run Locally

```bash
python3 Experimental/GameLauncher/ServeLauncher.py
```

Open `http://localhost:8780/`.

## Structure

- `index.html` — Semantic shell loading modular CSS and `js/app.js`
- `css/base.css` — Tokens, offline `DM Sans` fonts, layout, header, Library, Downloads, Profile & modals
- `css/cards.css` — Pixelcoin card finishes (`Quartz`, `Carbon`, `Emerald`, `Amber`, `Arctic`, `Chrome`), carousel & inline top-up drawer
- `css/animations.css` — Centralized `@keyframes`, self-animations, carousel parallax & `prefers-reduced-motion` rules
- `js/data.js` — Constants, Pixelcoin catalog, state store `S`, DOM & file helpers
- `js/animations.js` — Dedicated motion controller (toast, 3D card tilt, page carousel, card parallax, top-up drawer toggle)
- `js/components/icons.js` — Status icons, Pixelcoin marks, minted bullion coin SVGs & formatters
- `js/components/cards.js` — Card surface renderers (`Quartz` clear glass, `Carbon` ribbons, `Emerald` aurora) & shared pricing bar
- `js/components/telemetry.js` — Live `Transfer Speed` SVG graph & hairline progress bar
- `js/views/{library,downloads,wallet,profile,panel}.js` — Page and drawer view renderers
- `js/app.js` — Actions map, checkout flow, tick loop, event delegation & bootstrap
- `Assets/Fonts/` — Local offline `DM Sans` (`300`/`400`/`500`) woff2 font files
