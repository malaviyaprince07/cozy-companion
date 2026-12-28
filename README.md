# Cozy Companion (Pix Buddy)

A lightweight, cozy pixel-art dog or cat that lives on your desktop above the Dock. Built with **Tauri 2 (Rust)**, plain **HTML/CSS/JS ES modules** (zero bundler, zero framework), and a **Python + Pillow** asset pipeline.

## Privacy Pledge
Cozy Companion reads **only** the name of the frontmost app (via `lsappinfo` on macOS) and, when a browser is active, optionally attempts a single AppleScript call for the tab title. If permission is denied once, it turns off for the session and never asks again. It **never** reads keystrokes, takes screenshots, reads page contents or files, or makes any network calls.

## Project Structure
```text
cozy-companion/
├── package.json            scripts: dev, build, assets, test
├── README.md
├── dist/                   index.html, onboarding.html, css/, js/, assets/
│   └── js/                 config.js, assets.js, audio.js, pet.js, main.js, onboarding.js
├── src-tauri/              tauri.conf.json, Info.plist, capabilities/, icons/
│   └── src/                main.rs, commands.rs, cursor.rs, os_watch.rs, profile.rs, state.rs
├── tools/                  pixel.py, pets.py, make_assets.py, build_realistic_pets.py
└── tests/smoke.mjs         headless test of the simulation logic
```

## Quick Start (macOS)
1. Install [Rust](https://rustup.rs/), Node.js 18+, and Python 3 with Pillow (`pip3 install pillow`). Restart your terminal after installing Rust.
2. Run headless tests:
   ```bash
   npm test
   ```
3. Run the desktop app in development mode:
   ```bash
   npm run dev
   ```
4. Build the macOS `.app` / `.dmg` bundle:
   ```bash
   npm run build
   ```

## Python AI & ML Brain (`brain_py/`)
All core pet logic, Utility AI, and on-device Contextual Bandit Q-learning live in pure Python (zero pip dependencies):
```bash
python3 -m brain_py.train_eval   # train & benchmark Utility AI vs Contextual Bandit
python3 -m tests.test_brain_py   # run Python AI/ML test suite
python3 -m brain_py.server       # optional local JSON server on http://127.0.0.1:8765
```

## Regenerating Assets
```bash
npm run assets
```
All generated art lives in `dist/assets/` and app icons in `src-tauri/icons/`.
