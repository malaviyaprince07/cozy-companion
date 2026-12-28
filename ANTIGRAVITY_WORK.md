# Cozy Companion (Pix Buddy) — Shared Agent Handoff Log

> Use this file to coordinate changes between **Antigravity** and **Claude** on the same repository (`malaviyaprince07/cozy-companion`).
> Always run `git pull` before editing, add a short entry under your section, run tests, and push back to `main`.

---

## Antigravity work:

- **Assets & Pixel Art (`tools/`, `dist/assets/`, `src-tauri/icons/`)**
  - Extracted the user's exact dog house (`IMG_0262.jpg`) and espresso-brown couch (`IMG_0278.JPG`) with clean corner flood-fill background removal.
  - Built high-resolution realistic hi-bit pixel-art sprites (`dist/assets/pets.png`, `960x320`, `160x160` per frame, 6 cols x 2 rows: `idle`, `walk`, `happy`, `eat`, `sleep`, `watch`) for both **Golden Pup** and **Tabby Cat**.
    - All 6 Golden Pup poses generated natively.
    - Tabby Cat has `idle`, `walk`, `sleep` generated natively; `happy`, `eat`, `watch` are temporary cohesive variants (watch has a tiny sliver near the popcorn bucket to trim when quota resets / replaced).
  - Placed the realistic curled-up sleeping dog/cat inside the glowing arched doorway (`house_sleep_dog.png`, `house_sleep_cat.png`).
  - Upgraded ceramic `bowl_water.png` and `bowl_food.png` (with bone emblem), `toy_bone.png`, `toy_ball.png`, `toy_bear.png`, and kept the user-approved `lamp_off.png`, `lamp_on.png`, `heart.png`, `zzz.png`, `door_closed.png`, `basket.png`.
  - Generated `adopt_dog.png`, `adopt_cat.png`, and `src-tauri/icons/` (`png`, `ico`, `icns`).

- **Frontend (`dist/`) — Plain HTML/CSS/JS ES modules (zero bundler)**
  - `onboarding.html`, `css/onboarding.css`, `js/onboarding.js`: 640x480 door-and-basket adoption flow with pulsing doorknob, door-creak synth sound, species picker, and naming.
  - `index.html`, `css/style.css`, `js/main.js`: Transparent overlay inside Tauri; warm twilight dusk room with arched/4-pane moon-and-stars window, wooden floorboards, drifting motes, grounded shadows, Bond/Mood card, and 1-click toolbar (`Pet`, `Feed`, `Treat`, `Water`, `Fetch`, `Zoomies`, `Stretch`, `Couch`, `Sleep`, `Coding`, `Video`, `Meeting`, `Switch to Cat`, `Sound`) in browser preview mode.
  - `js/config.js`, `js/assets.js`, `js/audio.js` (pure Web Audio API synthesized `doorCreak`, `happyChirp`, `squeak`, `pop`, `knock`).
  - `js/pet.js`: Fixed 30-tick simulation, 60 fps awake / 10 fps sleep, critically damped squash-and-stretch springs, ease-out deceleration, dual-harmonic breathing, shrinking ground contact shadow, paw-dust puffs, bouncing tossed treats, zoomies, stretch, double-click belly rub, drag-to-pet, idle cursor attention glance, spilled kibble crumbs, and pet-before-house click priority.
  - `js/brain.js`: Utility AI with species temperaments, internal drives, anti-loop memory, softmax selection, and `loadMemory()` loading the Python-trained Q-table (`dist/assets/brain_memory.json`).
  - Fixed `roundRect` corner-radius clamping bug in `dist/js/main.js`.

- **Python AI & ML Engine (`brain_py/`, zero pip dependencies)**
  - `ai_brain.py`: Two-layer **Utility AI + Contextual Bandit Q-learning** (`Q(s, a) <- Q(s, a) + alpha * (r - Q(s, a))`) with circadian time-of-day rhythm, per-pet personality traits, `novelty` drive, anti-loop recency penalty, and JSON save/load.
  - `pet_sim.py`: Full Python `PetWorld` state machine.
  - `train_eval.py`: 600-episode multi-context trainer (`coding`, `idle`, `video` x morning/afternoon/evening/night). Result: Utility AI baseline `+0.322` -> Contextual Bandit first 100 ep `+0.480` -> next 500 ep **`+0.583`** (**`+0.261` improvement**, 12 contexts saved to `dist/assets/brain_memory.json`).
  - `server.py`: Localhost stdlib JSON bridge (`GET /state`, `GET /explain`, `POST /tick`, `POST /action`, `POST /context`, `POST /reward`) on `http://127.0.0.1:8765`.

- **Tauri 2 Native Shell (`src-tauri/`)**
  - `Cargo.toml`, `build.rs`, `tauri.conf.json` (`macOSPrivateApi: true`), `Info.plist` (`LSUIElement: true`), `capabilities/default.json`.
  - `src/main.rs`, `src/commands.rs`, `src/cursor.rs` (40 ms click-through loop), `src/os_watch.rs` (`lsappinfo` 3 s poll + single-shot optional AppleScript browser title check), `src/profile.rs` (safe JSON persistence), `src/state.rs`.

- **Verification & Git**
  - `npm test`: `All 14 Cozy Companion smoke checks passed.`
  - `python3 -m tests.test_brain_py`: `All 4 Python AI/ML test suites passed.`
  - Live browser check at `http://localhost:8080/index.html`: HTTP 200, zero console errors, zero 404s, spotless rendering after `roundRect` fix.
  - Python server E2E: all 6 endpoints returned valid JSON.
  - GitHub pushed: `malaviyaprince07/cozy-companion` (`b829053`, `bd8aa3e`).
  - Local VM location moved to `/home/antigravity/Downloads/cozy-companion` (with symlink at `/home/antigravity/cozy-companion`).

- **Remaining to verify on a real Mac**
  - Native `npm run dev` / `npm run build` Tauri 2 compile & `.dmg` bundling.
  - Real `lsappinfo` context detection and 40 ms click-through above the macOS Dock.
  - 5-minute idle & active RAM/CPU measurements in Activity Monitor.
  - Replace the 3 temporary Tabby Cat sprites (`happy`, `eat`, `watch`) with dedicated generated frames when desired.

---

## Claude work:

*(No commits or notes from Claude were present on `origin/main` yet as of Dec 28, 2026. Add your work and notes here when you commit!)*
