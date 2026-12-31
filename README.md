# Space Focus — WebXR Neurofeedback for ADHD

**Space Focus** is a browser-based 3D WebXR flight game built for the **DidAfza & Amirkabir University of Technology VR Neurofeedback Challenge**.

It runs on **Meta Quest 3**, **Desktop browsers**, and **Mobile phones** — with no headset required in Simulator mode. When you connect a **Muse 2** or **Emotiv Insight** EEG headset to a Windows 11 laptop, live brain-signal scores control ship agility, obstacle density, flow bonuses, and recovery mechanics inside the game.

- **Live Game (GitHub Pages):** `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
- **GitHub Repository:** `https://github.com/TGSina/spacefocus-vr-neurofeedback`
- **Unified Local EEG Port:** `http://127.0.0.1:8001` (auto-detects Muse 2 or Emotiv Insight via `GET /api/eeg/info`)

## Contents

- [Quick Start Without Hardware](#quick-start-without-hardware)
- [Main Game and VR EEG Workflow](#main-game-and-vr-eeg-workflow)
- [The 5 Main Parameters](#the-5-main-parameters)
- [Core Gameplay Highlights](#core-gameplay-highlights)
- [Meta Quest 3 Hand Gestures Summary](#meta-quest-3-hand-gestures-summary)
- [Summary of EEG Tests and Analysis Results](#summary-of-eeg-tests-and-analysis-results)
- [Important Folder Map](#important-folder-map)
- [Full Documentation Map](#full-documentation-map)
- [Automated Verification](#automated-verification)
- [Scientific Note](#scientific-note)

---

## Quick Start Without Hardware

1. Open **`https://tgsina.github.io/spacefocus-vr-neurofeedback/`** in **Meta Quest Browser**, **Chrome**, or **Edge**.
   *(Or run `python -m http.server 8000` in this folder and open `http://localhost:8000`.)*
2. Pick your **Spaceship**, **Cosmic Environment**, **Cockpit Companion**, and **VR Camera View**.
3. Click **BEGIN FLIGHT →** (or **ENTER VR** on Meta Quest 3). The game starts immediately in **Simulator mode**.

To view every button, key, controller input, hand gesture, mobile touch control, and setup setting, see **[CONTROLS.md](CONTROLS.md)**.

---

## Main Game and VR EEG Workflow

1. **Install and connect your headset on Windows 11:** Clone or download this repository, install Python 3.11 and the dependencies, then start either **Muse 2** (`eeg/live_game.py --quest-tunnel`) or **Emotiv Insight** (`Monitor/run_eeg_bridge.py --quest-tunnel`) on port `8001`.
2. **Expose port `8001` to GitHub Pages, Quest 3, or mobile:** Use **Tailscale Funnel** (recommended wireless HTTPS), **Cloudflare Quick Tunnel**, or a wired **USB-C `adb reverse`** connection to Quest 3.
3. **Connect and calibrate inside the game:** Paste your `https://...` URL (leave blank for same-origin `localhost:8001` or wired ADB), click **Connect EEG**, complete obstacle-free baseline calibration (`60` clean windows for Muse 2 or `CAL 20s` for Emotiv Insight), and launch flight.
4. **Play on your preferred device:** Steer with Quest 3 Touch Plus controllers, Quest 3 Hand Gestures, optional head-tilt assist, desktop keyboard, or Android touch joystick.

Follow the complete step-by-step Windows 11 instructions in **[SETUP_AND_RUN.md](SETUP_AND_RUN.md)**, and check every platform's controls in **[CONTROLS.md](CONTROLS.md)**.

---

## The 5 Main Parameters

All 5 parameters are normalized to **`0.00 – 1.00`**.

| Parameter | What it changes in the game | **Muse 2** source (`eeg/`) | **Emotiv Insight `v2`** source (`Monitor/`) |
|---|---|---|---|
| **1. Attention** | Ship steering agility (`35%–135%`), responsiveness, cockpit mist below `0.50`, plasma flame color, dodge points | **Direct EEG** — frontal `AF7`/`AF8` `θ/β` ratio (baseline median/MAD) | **Direct EEG (`v2`)** — `-z(log1p(Pz/alpha))` |
| **2. Cognitive Workload** | Adaptive obstacle speed, spawn gap, and cluster density (`1`, `2`, or `3` asteroids) | **Direct EEG** — frontal `AF7`/`AF8` `θ` power (baseline median/MAD) | **Direct EEG (`v2`)** — `0.5×(-z(log1p(T7/att_betaH))) + 0.5×z(Pz/rel_theta)` with automatic `Pz_fallback` |
| **3. Relaxation** | `×2.0 FLOW` progress & score multiplier when `≥ 0.60` (and `Attention ≥ 0.50`) | **Not from Muse 2 (`null`)** — stays at game default / Judge slider | **EEG + EMG** — frontal `AF3`/`AF4` log-gamma stillness minus EMG penalties |
| **4. Mental Fatigue** | Triggers restorative **Safe Dock** autopilot (`10s` default, `+1` hull repair, breathing pacer) | **Not from Muse 2 (`null`)** — collision hits add `+0.25` in sim mode (`thetaAlphaBaselineFold` saved offline only) | **Hybrid (EEG + Hits)** — slow `Pz/T7` drift (capped at `0.55`) `+ hitFatigueOffset` (`+0.30` per hit, decays `0.008/s`) |
| **5. Distraction Level** | Spawns peripheral distractors outside the flight lane; resisting them unlocks **Shield Wave** | **Not from Muse 2 (`null`)** — stays at game default / Judge slider | **Game-driven (`GAME`)** — 26s cosine wave + gentle level boost (`0.00` in warmup/Safe Dock) |

---

## Core Gameplay Highlights

- **Obstacle-Free Start:** Standard mode begins with an `8s` warmup (`Getting Familiar`). In EEG mode, 360° VR stays obstacle-free until baseline lock (`60` clean windows for Muse 2 or `20s` resting calibration for Emotiv Insight).
- **Calm Default Preset (`Relaxed Default`):** Default on the setup screen (`5` hull hits, `0.40×` level pace, `15s` Shield Wave focus hold / `10` dodge streak, `10s` Safe Dock hold, `8s` anti-overlap gap). Switch to **Classic Tempo**, **Gentle Practice**, or **Fast QA / Demo** inside **Game Workflow Settings**.
- **24-Level Gentle Ramp & Mid-Session Gifts:** Levels `5, 9, 13, 17` grant 3D upgrades (**Wings**, **Engine**, **Hull**, **Companion Aura**).
- **Fair Play:** `0.4s` hit progress freeze, anti-idling targeting after `1.0s` idle, anti-camping corner targeting, and **Continue Mission** vs **Restart** on hull breach (Mission Accomplished fires only after clearing Level `24`).
- **Keep Live EEG Connected:** Clicking **GO TO MENU** (`FIRST PAGE` in VR) on Pause returns to the setup menu without disconnecting your live EEG stream, and the setup box remembers your **last 2 EEG URLs**.

---

## Meta Quest 3 Hand Gestures Summary

Touch Plus controllers are always the default priority (`Quest 3 Input Mode: Auto`). If you enter WebXR VR with **no controllers active** (or select **Force Hand Gestures** in **Game Workflow Settings**), **Hand Gestures** turn on automatically using dedicated `#left-hand-ray` / `#right-hand-ray` pointers (`targetRaySpace` with thumb/index joint fallback):

- **Point ray + pinch tap:** Click VR menu cards, calibration buttons, or the expandable **Neuro & Live EEG** side panel.
- **Right hand hold pinch + move:** Smoothed virtual air-joystick steering (`1.2 cm` deadzone, `2.0–3.6 cm` pinch hysteresis, release to center).
- **Left hand quick pinch:** Finish calibration / skip warmup, or toggle Pause / Resume.

> **What Hand Gestures Cannot Do (Compared to Touch Plus Controllers):**
> - No 5 single-button instant Judge preset hotkeys during flight (`X`, `Y`, `L-Trigger`, `L-Grip`, `L-Stick Click` on controllers). Instead, left-pinch to pause and pinch presets on the side **Neuro & Live EEG** panel.
> - No direct physical Restart button during flight (`R-Grip` / `R-Stick Click`). Open Pause and pinch **RESTART**.
> - No physical haptic vibration rumble on bare hands.

See **[CONTROLS.md](CONTROLS.md)** for full tables for Meta Quest 3, Desktop, and Mobile.

---

## Summary of EEG Tests and Analysis Results

The Emotiv Insight formulas used in this project (`v2`) were evaluated in **[docs/analysis/eeg_master_comprehensive_analysis.ipynb](docs/analysis/eeg_master_comprehensive_analysis.ipynb)** across **11 valid CSV recordings, 4 players (`S1–S4`), 20 real gameplay collisions (`HIT`), and 2 counterbalanced Cognitive Load Benchmark runs** (`EASY → HARD` and `HARD → EASY`, after excluding `391` corrupted `SERIAL_7` rows and one unlabeled `IDLE` file):

- **Independent `Pz` artifact gate:** Separating `Pz` from frontal eye-blink freezes reduced frozen-data rates from **`23.1%–100.0%`** (frontal channels) down to **`0.0%–6.7%`** on `Pz`.
- **Attention `v2` (`-z(log1p(Pz/alpha))`):** Achieved `REST` vs `PLAY`/`SART` AUC **`0.716–0.849`**, detected real pre-collision attention lapses (**`14/20` HITs shifted upward** in `-2..0 s`, **Wilcoxon `p = 0.0169`**, raw median `1.635 → 1.851`), and showed near-zero motor correlation (`r = -0.04` to `+0.13`).
- **Cognitive Load `v2` (`0.5(-z T7/att_betaH) + 0.5(z Pz/rel_theta)`):** Replaced old `v1` (`Pz theta/alpha`, which failed `EASY vs HARD` at pooled AUC **`0.510`**, `p = 0.8708`, and overlapped Attention at **`r = +0.70`**). `v2` reached pooled AUC **`0.671` (`p = 0.0043`)** with low overlap against Attention (**`r = +0.16`**), and falls back automatically to `z(Pz/rel_theta)` (pooled AUC **`0.633`**, `p = 0.0264`) if `T7` fails EMG or contact checks.
- **Cross-session ML transfer (`LOSO`):** A compact 2-feature `Pz alpha+theta` classifier generalized best (mean ROC AUC **`0.768`** vs `0.720` for all 25 spectral bands).
- **Muse 2 & pilot caveat:** The statistical validation above used **Emotiv Insight** recordings (`AF3, T7, Pz, T8, AF4`), and `Cognitive Load v2` currently rests on `n = 2` counterbalanced benchmark sessions (`S1` and `S4`). Muse 2 uses frontal `AF7/AF8` proxies and includes a synthetic `256 Hz` test file (`examples/synthetic_eeg.csv`).

Read the full tables, motor checks, and limitations in **[docs/analysis/EEG_ANALYSIS_RESULTS.md](docs/analysis/EEG_ANALYSIS_RESULTS.md)**.

---

## Important Folder Map

Because the Python code folders keep their original paths so scripts never break:

| Path | Purpose |
|---|---|
| `eeg/` | **Muse 2** Python pipeline (`live_game.py`, `extract_parameters.py`, `preprocessing_v3.py`, etc.) — see **[eeg/README.md](eeg/README.md)** |
| `Monitor/` | **Emotiv Insight** Python pipeline (`run_eeg_bridge.py`, `emotiv_insight_attention_cognitive_load_monitor.py`, `spacefocus_ws_bridge.py`, `.env.example`) — see **[Monitor/README.md](Monitor/README.md)** |
| `js/neuro/` | Browser EEG connectors, signal store, math mapping rules, Judge panel, and 80-col CSV recorder |
| `js/vr/` | A-Frame / Three.js 3D world, Quest 3 controllers & hand tracking, VR HUD, ship, asteroids, distractors, cosmos, audio |
| `js/game/` | Game loop (`game.js`), 2D HUD (`ui-hud.js`), and workflow presets/sliders (`workflow-settings.js`) |
| `js/vendor/` | Bundled offline `aframe-1.8.0.min.js` runtime |
| `examples/` | `synthetic_eeg.csv` (hardware-free 256 Hz Muse 2 sample recording) |
| `tools/` | Automated test suite (`test_improvements.js` — **24 test suites**) and asset/legacy tools |
| `docs/` | Organized technical documentation and the Jupyter analysis notebook |

---

## Full Documentation Map

### Root Guides
| Document | What it covers |
|---|---|
| **[README.md](README.md)** | Project overview, main workflow, 5 parameters, EEG analysis summary, and folder map |
| **[SETUP_AND_RUN.md](SETUP_AND_RUN.md)** | Step-by-step Windows 11 setup: clone or `.zip`, Python 3.11 & `bitstring<5`, Muse 2 & Emotiv Insight tests, Tailscale Funnel / Cloudflare Tunnel / USB-C `adb reverse`, mobile HTTPS EEG, troubleshooting |
| **[CONTROLS.md](CONTROLS.md)** | Full reference for Meta Quest 3 (controllers + hands + head-tilt), Desktop, Mobile (Android / iOS), pre-flight setup options, 1st/3rd-person VR views, VR Neuro panel, and Workflow Settings |

### Technical & Research Docs (`docs/`)
| Document | Topic |
|---|---|
| **[docs/muse2/MUSE2_GUIDE.md](docs/muse2/MUSE2_GUIDE.md)** | **Muse 2** pipeline (`eeg/`), Bluetooth/`muselsl`/BlueMuse setup, exact formulas for the 2 direct EEG parameters, why the other 3 are `null`, 60-window calibration, and `.jsonl` replay |
| **[docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md](docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md)** | **Emotiv Insight `v2`** reference (`Monitor/`): Cortex `pow` + `fac` streams, independent `Pz` & `T7` gates with `Pz_fallback`, exact `v2` formulas, legacy Tkinter UI formulas, and 44-col / 80-col CSV schemas |
| **[docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md](docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md)** | **Emotiv Insight** Cortex `.env` setup, Launcher approval, `run_eeg_bridge.py` & `--demo`, HTTP `:8001` + WebSocket `:8765` protocol contract, 2.5-minute Load Benchmark, and AR notes |
| **[docs/game/GAME_DESIGN_AND_PARAMETERS.md](docs/game/GAME_DESIGN_AND_PARAMETERS.md)** | Exact math mapping from all 5 parameters to gameplay, Muse 2 vs Emotiv `v2`, `Relaxed Default` vs `Classic Tempo`, dual-path Shield Wave, Safe Dock, anti-idling/anti-camping, and 24-level pacing |
| **[docs/analysis/EEG_ANALYSIS_RESULTS.md](docs/analysis/EEG_ANALYSIS_RESULTS.md)** | Full English report of the EEG statistical tests (`Wilcoxon`, `Mann-Whitney U`, `Spearman`, `LOSO` ML), data audit, and limitations |
| **[docs/analysis/eeg_master_comprehensive_analysis.ipynb](docs/analysis/eeg_master_comprehensive_analysis.ipynb)** | Source Jupyter notebook with saved plots and printed outputs *(markdown cells inside the notebook are written in Persian)* |
| **[docs/architecture/EEG_ARCHITECTURE.md](docs/architecture/EEG_ARCHITECTURE.md)** | Subsystem boundaries (`js/neuro/`, `js/vr/`, `js/game/`), shared `:8001` API contract, adding new EEG devices, and known minor code notes |

### Folder-Pointer READMEs
- **[eeg/README.md](eeg/README.md)** → **`eeg/` is for Muse 2** (not Emotiv Insight).
- **[Monitor/README.md](Monitor/README.md)** → **`Monitor/` is for Emotiv Insight** (not Muse 2).

---

## Automated Verification

Run the Node.js regression suite from the project root:

```bash
node tools/test_improvements.js
```

Runs **24 automated test suites** covering anti-camping, ships/upgrades, 360° cosmos, 4-level gifts, Judge shortcuts, mode isolation, warmup, `0.4s` hit freeze, anti-idling, modular architecture, Android mobile joystick/360° lock, Quest 3 VR & Hand Gestures, calm 24-level pacing, Muse 2 live/replay/calibration, Emotiv Insight unified auto-detect + 80-col CSV + Load Benchmark, expandable VR Neuro panel, `Classic Tempo` / dual-path Shield Wave, and `Go to Menu` + recent EEG links.

*(Note: `tools/test_stage3_offline.py` is a legacy script from an older version and does not match the current game code.)*

---

## Scientific Note

All EEG metrics in this repository are **experimental within-session gameplay proxies** based on spectral band powers. They are **not** medical or clinical diagnostic tools. See **[docs/analysis/EEG_ANALYSIS_RESULTS.md](docs/analysis/EEG_ANALYSIS_RESULTS.md)** for full empirical findings and honest limitations.
