# Space Focus — WebXR Neurofeedback for ADHD

A browser-based 3D WebXR flight simulation developed for the **DidAfza & Amirkabir University of Technology VR Neurofeedback Challenge**.

Designed for ADHD cognitive rehabilitation, it maps 5 real-time neuro-cognitive signals (simulated or EEG-driven) to flight agility, dynamic obstacle density, and restorative clinical mechanics. **No VR headset or physical EEG hardware is required** — all feedback loops can be tested directly in standard desktop browsers via the integrated Judge Simulation HUD.

---

## Quick Start (How to Run & Play)

1. **Launch a local web server:**
   ```bash
   python -m http.server 8000
   ```
   *(or `npx serve -l 8000`)*
2. **Open in browser:** Navigate to **`http://localhost:8000`** in Chrome, Edge, or Firefox.
3. **Mission Setup:** Select your **Spaceship** (Aegis, Vanguard, Solaris), **Cosmic Theme** (Deep Cosmos, Crimson Expanse, Amethyst Void), and **Companion** (Solo, Astro-Cat, Cyber-Drone).
4. **Begin Flight:** Click **BEGIN FLIGHT** to launch.

The local server also serves the bundled **A-Frame 1.8.0** runtime (`js/vendor/aframe-1.8.0.min.js`), so the game initializes even when the external A-Frame CDN is unavailable.

### Muse 2 Live EEG Mode (Branch: `quest3-muse2`)

Live EEG drives **Attention** and **Cognitive Workload** via **Muse 2 → Bluetooth / LSL → Python (`eeg/live_game.py`) → Browser / Meta Quest 3**. Relaxation, Fatigue, and Distraction remain controlled by the existing game panel and gameplay logic. If Muse 2 is not connected, **BEGIN FLIGHT** and **ENTER VR** work immediately in **Simulator mode**.

1. **Install Python 3.11 dependencies** (Windows or Conda env):
   ```bash
   python -m pip install -r requirements.txt
   ```
   *(Optional Qt viewers in `eeg/acquisition.py` and `eeg/preprocessing*.py` also need `PyQt6==6.12.1 pyqtgraph==0.14.0`.)*
2. **Muse 2 Bluetooth → LSL stream** (Terminal 1, on the **Windows laptop** with Bluetooth — WSL2 cannot access native BLE reliably):
   * Power on **Muse 2** (keep it near your laptop; do **not** leave it connected to the Muse phone app, because Muse only accepts one Bluetooth connection at a time).
   * In Windows PowerShell with your Python 3.11 environment active (for example `.venv-win`):
     ```powershell
     .\.venv-win\Scripts\python.exe -m muselsl list
     .\.venv-win\Scripts\python.exe -m muselsl stream
     ```
   * Leave Terminal 1 running once it prints `Streaming EEG...` (4 channels: `TP9`, `AF7`, `AF8`, `TP10` at **256 Hz**). *(Windows GUI alternative: [BlueMuse](https://github.com/kowalej/BlueMuse/releases).)*
3. **Start the live EEG server** (Terminal 2, from the repo root):
   ```powershell
   .\.venv-win\Scripts\python.exe eeg/live_game.py
   ```
   Or test the full live pipeline **without a headset** using the bundled synthetic 256 Hz recording:
   ```powershell
   .\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv
   ```
4. **Desktop play:** Open [`http://127.0.0.1:8001/`](http://127.0.0.1:8001/), click **Connect Muse 2** in the **MUSE 2 LIVE EEG** card at the **top** of the first page (this auto-selects **EEG Baseline Calibration**), click **ENTER EEG CALIBRATION →** (or **ENTER VR**) to look around obstacle-free 360° space while the **60 clean windows** (~52 s with clean EEG) complete, and asteroids begin automatically when baseline locks. Click **Continue without EEG** at any time to return immediately to Simulator mode. Live CSVs are saved under `data/raw_eeg/`.

### Meta Quest 3 + Muse 2 over HTTPS (Why Not `localhost`?)

Previously, playing on the same laptop used `http://127.0.0.1:8001/` (`localhost`). That does **not** work wirelessly on Meta Quest 3 for three reasons:
1. **`localhost` points to the headset itself:** Inside Quest 3 Browser, `127.0.0.1` means "the Quest 3", not your laptop running Muse 2 and `eeg/live_game.py`.
2. **WebXR requires `https://`:** Quest 3 disables immersive VR over plain `http://` LAN addresses (like `http://192.168.1.25:8001`).
3. **GitHub Pages blocks `http://` (Mixed Content):** Because `https://tgsina.github.io/...` is loaded over HTTPS, the browser refuses any request to a plain `http://` EEG server.

To bridge your **Windows laptop** (`127.0.0.1:8001`) to **Quest 3** over trusted `https://`, pick **either** free tunnel method below:

#### Method 1 — Tailscale Funnel *(Recommended: permanent URL, uses port `443`)*
Works cleanly on networks or ISPs that block Cloudflare's port `7844`, gives a **fixed permanent URL** (`https://<your-pc>.<tailnet>.ts.net`), and has no browser warning page.

1. Install & sign in: `winget install Tailscale.Tailscale` (enable **HTTPS Certificates** and **Funnel** in the Tailscale admin dashboard).
2. **Terminal 2 (EEG server allowing `.ts.net` + GitHub Pages CORS):**
   ```powershell
   .\.venv-win\Scripts\python.exe eeg/live_game.py --allow-host .ts.net --allow-origin https://tgsina.github.io
   ```
   *(Add `--replay-raw examples/synthetic_eeg.csv` to test without Muse 2 hardware.)*
3. **Terminal 3 (expose port `8001` via HTTPS Funnel):**
   ```powershell
   tailscale funnel 8001
   ```
   Copy the printed `https://<machine>.<tailnet>.ts.net` URL.

#### Method 2 — Cloudflare Quick Tunnel (`cloudflared`)
Zero account required, creates a temporary `https://<random>.trycloudflare.com` URL. *(Requires outbound TCP port `7844` and normal SRV DNS; some VPNs or Wi-Fi ISPs block port `7844` — use `--protocol http2` or switch to Method 1 Tailscale Funnel if it times out.)*

```powershell
# Terminal 2: live EEG server allowing *.trycloudflare.com + https://tgsina.github.io CORS
.\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel

# Terminal 3: free trusted HTTPS URL pointing to loopback port 8001
cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001
```
Wait until Terminal 3 logs **`INF Registered tunnel connection ... protocol=http2`**, then copy the printed `https://<random>.trycloudflare.com` URL.

#### Connect Inside Meta Quest 3 (Same for Both Methods)
* **Option A (GitHub Pages + Tunnel URL):** Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/` in Quest 3 Browser, paste the tunnel `https://...` URL into the **EEG Server URL** box in the top **MUSE 2 LIVE EEG** card, tap **Connect Muse 2**, and tap **ENTER VR** (you can look around obstacle-free 360° space while the **60 clean windows** calibrate, then flight begins automatically). *(If your fork uses a different Pages domain, pass `--allow-origin https://<your-origin>` to `eeg/live_game.py`.)*
* **Option B (Same-Origin Tunnel — simplest):** Open the printed `https://...` tunnel URL **directly** in Quest 3 Browser, leave **EEG Server URL** blank, and tap **Connect Muse 2**. Zero CORS needed.
* **Wired Alternative (no internet/tunnel):** Connect Quest 3 over USB-C, run `adb reverse tcp:8001 tcp:8001`, and open `http://localhost:8001/` on Quest 3.

### Replay a Muse 2 Recording (`.jsonl`)

Export a raw Muse 2 CSV to features JSONL:
```bash
python eeg/extract_parameters.py examples/synthetic_eeg.csv
```
Then expand the right-hand **Judge Neuro-Simulation** drawer, click **Load EEG recording (.jsonl)**, and open the exported `*_features.jsonl` file from `data/features/`. Replay starts at the first `ready` window and drives **Attention** and **Cognitive Workload** in sync with flight time (Pause pauses replay; Restart rewinds it). Rejected/missing windows hold the last valid scores for up to 2 seconds, then fall back to simulation defaults until valid scores resume. Click **Return to simulation** to restore manual control.

See [eeg/README.md](eeg/README.md) for full signal-processing, quality-gating, and scientific notes.

---

## Core Game Concepts

### 1. Getting Familiar Warmup (First 8s)
Every flight begins with an **8-second calibration phase** with zero obstacles and zero distractors. Players can freely maneuver using `WASD` or `Arrow Keys` to test steering responsiveness and viewport boundaries without collision anxiety. Press **`Space`** at any time to skip warmup and spawn asteroids immediately.

### 2. Closed-Loop Cognitive Signals (5 Neuro Parameters)
Adjustable live via the right-hand **Judge Simulation HUD** (sliders or keyboard shortkeys):

| Cognitive Parameter | Biological Proxy | Real-Time In-Game Effect |
|---|---|---|
| **Attention** (`0.0 - 1.0`) | $\theta/\beta$ Ratio | **Agility & Fog:** Scales steering speed (35%–135%) and control inertia. Low attention creates milky cockpit fog; high attention turns engine plasma cyan blue. |
| **Relaxation** (`0.0 - 1.0`) | SMR (12–15 Hz) | **2.0x Flow Multiplier:** Reaching $\ge 0.60$ doubles progression speed, reinforcing calm focus without muscular tension. |
| **Cognitive Workload** (`0.0 - 1.0`) | Frontal Theta | **Adaptive Relief:** High workload reduces obstacle density (`density = 1`) and speed to prevent cognitive overload; low workload increases challenge with dense clusters (`density = 3`). |
| **Mental Fatigue** (`0.0 - 1.0`) | Error Accumulation | **Autopilot Safe Dock:** Sustained fatigue ($\ge 0.78$ for `10s`) or `3` hits in `30s` (configurable in **Game Workflow Settings**) trigger a **10-second non-punitive recovery phase** (autopilot, guided breathing pacer, 1 hull repair). |
| **Distraction Level** (`0.0 - 1.0`) | Peripheral ERP | **Impulse Control:** Spawns peripheral neon comets and buoys. Resisting distractions while maintaining focus ($\ge 0.70$) discharges a **Shield Wave** (vaporizes obstacles + 15% progress boost). |

### 3. Gamified Progression & 3D Upgrades
- **Cumulative Level Bar:** Fills as obstacles are bypassed, accelerated by the 2x Flow Multiplier.
- **Mid-Session Gifts (Every 4 Level Upgrades):** To maintain long-term motivation without reward fatigue, a random 3D upgrade is awarded every 4 level upgrades (Levels 5, 9, 13, 17):
  - 🪽 **Aerofoil Wings** (+steering responsiveness)
  - 🚀 **Overdrive Engine** (+plasma thrust output)
  - 🛡️ **Core Hull Armor** (+deflective resistance)
  - 🐱 **Companion Aura** (energizes cockpit companion with a harmonic light ring)

### 4. Fair Play & Anti-Exploit Mechanics
- **Impact Progress Freeze (0.4s Window):** When an obstacle collision occurs, the progress bar stays frozen at its exact value. A 0.4-second freeze window prevents nearby obstacles in a cluster from erroneously awarding neuro points or progress.
- **Anti-Idling & Stationary Targeting:** Prohibits passive score farming. If a player sits idle in a single position for > 1.0s, continuous progress is suspended, and incoming obstacles are actively spawned directly on the ship's coordinates to compel active spatial dodging.

---

## Keyboard Controls & Shortkeys

All controls use layout-independent physical keycodes (compatible with English, Persian, and standard keyboards):

### Main Flight Controls

| Key | Action |
|---|---|
| **W / A / S / D** or **Arrow Keys** | Steer Spaceship (Up / Left / Down / Right) |
| **Space** | Skip Getting Familiar warmup immediately |
| **P** | Pause / Resume flight |
| **R** | Restart mission fresh |
| **Enter** | Start flight from menu overlay |

### Judge Keyboard Shortkeys (Live Evaluation)

> [!NOTE]
> **Default is OFF:** Enable the **Judge Shortcuts Toggle** in the pre-flight menu (Section 6) or click the toggle inside the Judge HUD at any time.

#### Parameter Stepping ($\pm 0.10$ Step Size, Clamped 0.00 – 1.00):
- **Keys `1` to `5`:** Decrease parameter by `0.10`
- **`Shift` + Keys `1` to `5`:** Increase parameter by `0.10`
  - `1`: Attention | `2`: Relaxation | `3`: Workload | `4`: Fatigue | `5`: Distraction
- **`+` / `-` (or `[` / `]`):** Step the active/last modified parameter $\pm 0.10$

#### Quick Test Presets (1-Click Evaluation Scenarios):
- **`Z` (or `F1`):** **⚡ Deep Flow (2x)** — High attention (0.85) & relaxation (0.75) $\rightarrow$ Agile flight + 2x multiplier.
- **`X` (or `F2`):** **💤 Low Attention** — Low attention (0.25) $\rightarrow$ Sluggish controls + cockpit fog.
- **`C` (or `F3`):** **🛑 Trigger Safe Dock** — Critical fatigue (0.85) $\rightarrow$ 10s restorative autopilot cruise.
- **`V` (or `F4`):** **💥 Distractor Storm** — High distraction (0.85) $\rightarrow$ Peripheral storm + Shield Wave trigger.
- **`B` (or `F5`):** **RESET ALL SIGNALS** — Restores all 5 parameters to standard defaults.

---

## Meta Quest 3 WebXR Controls (Controllers & Automatic Hand Gestures)

### Input Source Priority (Safe Controllers-First Design)
* **Touch Plus Controllers (Default):** Controllers are always prioritized whenever connected (`Quest 3 Input Mode: Auto` in **Game Workflow Settings**).
* **Automatic Hand Gesture Fallback:** If you enter WebXR VR with **no controllers active/found** (e.g., controllers asleep on a desk; gaze/profileless sources are ignored) or select **Force Hand Gestures** in **Game Workflow Settings**, hand tracking (`hand-tracking-controls`) activates automatically with dedicated `#left-hand-ray` / `#right-hand-ray` pointers following WebXR `targetRaySpace` (and `thumb-tip`/`index-finger-tip` joint fallback). Waking up a controller switches back to controllers seamlessly.
* **Gesture Feedback Visuals:** Glowing pinch-point beads sit between thumb and index fingertips, cursor rings snap onto hovered menu cards during menus/pause, and a translucent 3D virtual air-joystick ring + knob anchors at the right-hand pinch point during flight steering.

### How to Use Hand Gestures
| Gesture | Active State | Action |
|---|---|---|
| **Point Hand Ray + Pinch (Index + Thumb Tap)** | Menu / Paused / Breach / Completed | Select Ships, Cosmic Themes, Companions, 1st/3rd View, Calibration Mode, Begin/Resume/Restart, or adjust Paused **Judge Neuro-Simulation** `±0.1` / Preset chips |
| **Right Hand: Hold Pinch + Move Hand** | Active Flight / Warmup | **Smoothed Virtual Air-Joystick** steering (rig-local WebXR `refSpace` coordinates projected onto camera right/up, 1.2 cm deadzone, 2.0–3.6 cm pinch hysteresis, release to center) |
| **Left Hand: Quick Pinch Tap** | Calibration / Flight / Pause | Finish EEG Calibration / Skip Warmup, or **Pause / Resume** flight |
| **Head-Tilt Steer (Menu Toggle)** | Active Flight | Optional gentle head-tilt assist works alongside or instead of pinching |

> [!NOTE]
> **What Hand Gestures Cannot Do Directly (Compared to Touch Plus Controllers):**
> * **No 5 single-button instant Judge Neuro preset hotkeys during active flight** (on controllers: `X`, `Y`, `Left Trigger`, `Left Grip`, `Left Stick Click`). Instead, **Left Pinch** to Pause and pinch presets/sliders on the side **Judge Neuro-Simulation** panel.
> * **No direct physical Restart button during flight** (`Right Grip / Stick Click`) — open Pause via Left Pinch and pinch **`↺ RESTART`**.
> * **No physical haptic vibration rumble** on bare hands.

---

## File Architecture (Modular Branch-Ready Layout)

The codebase cleanly separates **EEG/Signal Acquisition & Cognitive Effects (`js/neuro/`)** from **3D/WebXR Components (`js/vr/`)** and **Core Game Orchestration & 2D HUD (`js/game/`)** so parallel feature branches can evolve and merge cleanly:

| Module / File | Domain | Purpose |
|---|---|---|
| [index.html](index.html) | Entry / Scene | A-Frame 3D WebXR scene, ship-specific 360° cabins, dedicated hand-ray pointers, pre-flight Muse 2 connection card, and Judge Simulation HUD |
| [style.css](style.css) | Styling | Sci-fi HUD styling, pre-flight EEG card, Android compact mobile layout, glassmorphism, banners, and peripheral overlays |
| [js/neuro/signal-acquisition.js](js/neuro/signal-acquisition.js) | `neuro` (EEG) | Raw cognitive signals store, simulator presets, `skipKeys`, fatigue tracking & external EEG stream API |
| [js/neuro/neuro-effects.js](js/neuro/neuro-effects.js) | `neuro` (EEG) | Closed-loop EEG-to-gameplay directives (agility, fog, 2x flow, workload scaling, impulse Shield Wave) |
| [js/neuro/neuro-panel.js](js/neuro/neuro-panel.js) | `neuro` (EEG) | Judge Simulation HUD controls, diagnostic readouts, presets, and locked-parameter-safe keyboard shortcuts |
| [js/neuro/live-eeg.js](js/neuro/live-eeg.js) | `neuro` (EEG) | Muse 2 HTTP polling client (same-origin or HTTPS tunnel URL), calibration gate, Continue-without-EEG fallback & 5s raw waveform canvas |
| [js/neuro/neurofeedback.js](js/neuro/neurofeedback.js) | `neuro` (Bridge) | Coordinator facade exposing unified directives (`step()`), `.jsonl` replay, live EEG lock/hold, `sourceMode` sync & stream hooks |
| [js/vendor/aframe-1.8.0.min.js](js/vendor/aframe-1.8.0.min.js) | `vendor` | Bundled A-Frame 1.8.0 runtime (plus `aframe-LICENSE.txt`) for offline loading |
| [eeg/live_game.py](eeg/live_game.py) | `eeg` (Python) | Loopback server (`127.0.0.1:8001`) serving the repo root, `/api/local-eeg`, raw CSV recording, and optional `--quest-tunnel` / `--allow-host` / `--allow-origin` CORS support |
| [eeg/extract_parameters.py](eeg/extract_parameters.py) | `eeg` (Python) | Shared Welch PSD scoring pipeline & CLI exporter (raw CSV → `*_features.jsonl`) |
| [eeg/preprocessing_v3.py](eeg/preprocessing_v3.py) | `eeg` (Python) | Causal notch + bandpass filtering, adaptive artifact screening & quality flags |
| [examples/synthetic_eeg.csv](examples/synthetic_eeg.csv) | `examples` | Synthetic 256 Hz Muse 2 test recording for hardware-free pipeline checks |
| [requirements.txt](requirements.txt) | `eeg` (Python) | Pinned Python 3.11 dependencies (`numpy`, `scipy`, `pylsl`, `muselsl`, `bleak`) |
| [js/vr/platform-detector.js](js/vr/platform-detector.js) | `vr` (3D/XR) | Runtime classification (`desktop`, `android-mobile`, `quest3`) and `enter-vr` / `exit-vr` tracking |
| [js/vr/xr-input.js](js/vr/xr-input.js) | `vr` (3D/XR) | Quest 3 Touch Plus controllers, haptics, raycaster menus, and WebXR `targetRaySpace`/joint-fallback hand gestures (`xr-hand-pointer-sync`) |
| [js/vr/vr-cockpit-hud.js](js/vr/vr-cockpit-hud.js) | `vr` (3D/XR) | Hi-DPI upper diegetic 3D VR HUD, EEG telemetry strip (`LIVE EEG STREAM` / `SIMULATOR`), setup menu, side Pause neuro panel & 360° mist sphere |
| [js/vr/corridor-rails.js](js/vr/corridor-rails.js) | `vr` (3D/XR) | Subtle depth rails framing the playable corridor (expands to 9.2×5.0 in Quest 3 VR) |
| [js/vr/ship.js](js/vr/ship.js) | `vr` (3D/XR) | Spaceship flight kinematics, analog/head-tilt steering, Android 360° sensor lock, 3 ship variants, 3D upgrades & autopilot cruise |
| [js/vr/cockpit-fx.js](js/vr/cockpit-fx.js) | `vr` (3D/XR) | 3D cockpit companion animations, thruster plasma flames, ship-specific 360° cabins, Safe Dock & Shield Wave 3D FX |
| [js/vr/asteroids.js](js/vr/asteroids.js) | `vr` (3D/XR) | Procedural 3D obstacle field, 24-level gentle ramp, aft persistence, full-corridor coverage, and anti-camping/idling targeting |
| [js/vr/distractors.js](js/vr/distractors.js) | `vr` (3D/XR) | 360° peripheral distractors (comets, buoys, shards, spacecraft, meteors) & corridor exclusion enforcement |
| [js/vr/environment.js](js/vr/environment.js) | `vr` (3D/XR) | True 360° spherical cosmos across 3 themes (`Deep Cosmos`, `Crimson Expanse`, `Amethyst Void`) |
| [js/vr/audio.js](js/vr/audio.js) | `vr` (3D/XR) | Procedural Web Audio API sound synthesis (pentatonic chimes, 432 Hz breathing chords) |
| [js/game/workflow-settings.js](js/game/workflow-settings.js) | `game` (Config) | Calm default pacing, hull integrity, cooldowns, cabin style, and Quest 3 XR input mode settings |
| [js/game/ui-hud.js](js/game/ui-hud.js) | `game` (UI) | 2D HUD metrics, Android compact layout/joystick, pre-flight cards, warmup/recovery/upgrade banners, and fog overlay |
| [js/game/game.js](js/game/game.js) | `game` (Core) | Thin A-Frame orchestrator connecting `neuro` directives, Muse 2 live/replay hooks & `vr` / `ui-hud` |
| [tools/test_improvements.js](tools/test_improvements.js) | Tests | Automated regression & integration test suite (**20 comprehensive test suites**) |

---

## Automated Verification

Run the automated test suite with Node.js:
```bash
node tools/test_improvements.js
```
Verifies all 20 suites: anti-camping defense, 3 ship variants, modular upgrades, celestial environments, 4-level gift spacing, judge shortcuts, mode overlap elimination, warmup mode, 0.4s hit freeze, anti-idling targeting, modular EEG/VR architecture contract, Android mobile analog joystick/360° lock/compact UI, Meta Quest 3 cockpit/controllers/HUD/360° cosmos/cabins/hand-tracking rays & pinch hysteresis, calm 24-level pacing, EEG baseline calibration, Muse 2 live/replay/URL-guard/VR-HUD integration, and top-of-page Muse 2 card + 60-window obstacle-free 360° VR calibration auto-launch.

---

## EEG Hardware Setup & Planning Guides

* [EEG_ARCHITECTURE_INTEGRATION.md](EEG_ARCHITECTURE_INTEGRATION.md) — Subsystem isolation, `SignalAcquisition` streaming API, Muse 2 HTTP/LSL polling pattern, and Quest 3 HTTPS tunnel architecture.
* [EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md](EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md) — Developer & Windows setup guides for **Muse 2.0** (`muselsl` + `eeg/live_game.py` / BlueMuse / `muse-js` / BrainFlow) and **Emotiv Insight 1.0** (Emotiv Launcher + Cortex API `wss://localhost:6868`).
* [plan.md](plan.md) — Multi-step Android → Meta Quest 3 → `quest3-muse2` roadmap & verification checklist.
* [eeg/README.md](eeg/README.md) — Muse 2 signal-processing, baseline calibration, quality gating, and offline feature extraction notes.
