# Initial Zontes SMART

Web-based **1280×720 TFT Dashboard Emulator & Theme Installer** for **Zontes 368G**, built with **Rust + WebAssembly + React (Vite)**.

## Features
- **Clean White UI** matched to `Logo.png` (`#FFFFFF`, `#0B2545`, `#0090F7`, `#F78C14`) with **Noto Sans Thai**
- **Dedicated Pages:**
  - `/` — My Garage (`Zontes 368G` quick status, `TOUR/SPORT` wheel)
  - `/themes` — Full Theme Gallery (57+ themes from `zt_theme.so`)
  - `/emulator/:id` — Real-layer `1280×720` TFT Emulator powered by Rust WASM (`*_thr.png` threshold mask + turn-signal rear camera preview)
  - `/install` — Theme Switcher, **RGB565 (1,843,200 bytes)** WASM exporter/uploader (`/bg`), `ZTMINE 1` (`/mine`), and GitHub OTA update checker
  - `/system` — Admin-protected bike computer info, `/etc/zt` storage bar, `/report` viewer, and turn-signal rear camera controls (`admin` / `admin`)
  - `/account` — Profile & welcome message settings
- **Rust WASM Engine (`wasm-engine/`):**
  - `apply_threshold_mask()` — exact `zt_theme.so` gauge segment masking
  - `rgba_to_rgb565_dither()` — Bayer 4×4 ordered dithering to RGB565 LE
  - `recolor_pict_layer()` — `p_` + `z_` + `l_` channel recoloring
  - `compute_telemetry_json()` — live derived vehicle metrics

## Development
```bash
# Build Rust WASM engine
wasm-pack build wasm-engine --target web --release --out-dir src/wasm

# Run React app (proxies /th, /fonts, /f, /state, /set, /bg, /mine, /sys, /report to mock server)
npm install
npm run dev
```

---
พัฒนาโดย **ธนภูมิ แดงประดับ**
