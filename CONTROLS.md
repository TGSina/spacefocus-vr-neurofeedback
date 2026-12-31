# Controls, Buttons & Settings Guide

This document lists **every control, button, gesture, and game setting** in Space Focus across **Desktop**, **Meta Quest 3 VR**, and **Mobile (Android / iOS)**.

---

## 1. Pre-Flight Setup Screen (All Environments)

At the top of the setup page you will find:

### Live EEG Auto-Detect Card (`#eeg-preflight-card`)
| Control | What it does |
|---|---|
| **EEG Tunnel URL** input | Leave **blank** for same-origin `http://127.0.0.1:8001/` (desktop or wired Quest `adb reverse`). Paste `https://...ts.net` or `https://...trycloudflare.com` (or `wss://...`) for wireless GitHub Pages / Quest 3 / mobile. |
| **Connect EEG** / **Stop Muse 2** / **Stop Emotiv** | Auto-detects `Muse 2` or `Emotiv Insight` via `GET /api/eeg/info` and starts/stops live streaming. |
| **CAL 20s** *(Emotiv only)* | Appears after Emotiv connects. Starts the 20-second resting baseline calibration. |
| **Continue without EEG** | Appears while calibration is incomplete; switches cleanly back to Simulator mode. |
| **Recent:** pills | Remembers your **last 2** valid EEG URLs in `localStorage`. Click a pill to fill the input box, then click **Connect EEG**. |
| **Show Live Neuro & EEG Panel in VR Mode** | **Default: ON.** Shows the collapsible **Neuro & Live EEG** side tab in Quest 3 VR (starts collapsed during flight so your view stays clear). |

### Setup Cards (Sections 1–6)
| Section | Options | Default |
|---|---|---|
| **1. SELECT SPACESHIP** | `Aegis Interceptor` (blue agile scout), `Vanguard Cruiser` (green armored), `Solaris Phantom` (neon-pink stealth dart) | `Aegis Interceptor` |
| **2. SELECT COSMIC ENVIRONMENT** | `Deep Cosmos (Blue)`, `Crimson Expanse (Red)`, `Amethyst Void (Purple)` | `Deep Cosmos (Blue)` |
| **3. SELECT COCKPIT COMPANION** | `Solo Flight`, `Astro-Cat (Whiskers)`, `Cyber-Drone (Orby)` | `Astro-Cat (Whiskers)` |
| **4. SELECT VR CAMERA VIEW (QUEST 3 XR)** | **`1st-Person Pilot Cockpit`** (inside curved cabin + yoke + companion) or **`3rd-Person Chase View`** (behind outer ship & upgrades) | **`1st-Person`** (Desktop & Quest 3) / **`3rd-Person`** (Android phone) |
| **5. CALIBRATION MODE** (`K` / Quest `B` on ready) | `Standard Warmup (Timed)` or `EEG Baseline Calibration` (auto-selected when live EEG connects) | `Standard Warmup` |
| **6. JUDGE KEYBOARD SHORTKEYS** | Toggle live keyboard evaluation shortcuts (`1–5`, `Z/X/C/V/B`, `F1–F5`) | **OFF** |

### Main Action Buttons
- **BEGIN FLIGHT →** *(changes to **ENTER EEG CALIBRATION →** while live Muse 2 or Emotiv calibration is running in **EEG Baseline Calibration** mode; becomes **RESUME FLIGHT** when paused / **CONTINUE MISSION** after breach)*
- **↺ RESTART MISSION** *(shown when paused / breach / completed)*
- **⌂ GO TO MENU** *(shown when paused / breach / completed — returns to the setup screen while **keeping live EEG connected**!)*
- **🥽 ENTER VR** *(desktop / Quest 3; hidden on Android phones)*

---

## 2. Game Workflow Settings Drawer (Setup Screen Bottom)

Click **⚙ Game Workflow Settings** at the bottom of the setup page to choose a preset or fine-tune pacing and VR options. *(This drawer is only shown on the initial setup screen — click **`⌂ GO TO MENU`** / **`⌂ FIRST PAGE`** from Pause if you want to change it mid-session.)*

### Built-In Presets

| Setting | **`Relaxed Default`** *(Default)* | `Classic Tempo` | `Gentle Practice` | `Fast QA / Demo` |
|---|---:|---:|---:|---:|
| **Warmup Duration (sec)** | `8` | `8` | `10` | `5` |
| **Hull Integrity (Hits Allowed)** | `5` | `3` | `8` | `5` |
| **Level Pace Multiplier** | `0.40x` | `1.00x` | `0.35x` | `1.40x` |
| **Asteroid Speed Scale** | `0.82x` | `1.00x` | `0.65x` | `1.05x` |
| **Asteroid Wave Gap Scale** | `1.30x` | `1.00x` | `1.65x` | `0.90x` |
| **Distractor Rate Scale** | `0.55x` | `1.00x` | `0.35x` | `1.15x` |
| **Shield Wave Focus Hold (sec)** | `15` | `3.5` | `18` | `5` |
| **Shield Wave Cooldown (sec)** | `24` | `3` | `28` | `8` |
| **Shield Wave Dodge Streak** | `10` | `8` | `12` | `5` |
| **Safe Dock Fatigue Hold (sec)** | `10` | `2` | `12` | `3` |
| **Safe Dock Hit Overload** | `3` | `2` | `4` | `2` |
| **Safe Dock Hit Window (sec)** | `30` | `10` | `35` | `15` |
| **Safe Dock Duration (sec)** | `10` | `12` | `12` | `8` |
| **Safe Dock Cooldown (sec)** | `35` | `10` | `40` | `12` |
| **Anti-Overlap Event Gap (sec)** | `8` | `0` | `10` | `2` |

### VR-Specific Dropdowns Inside Workflow Settings
- **1st-Person VR Cabin Design:**
  - `Enclosed` *(default)* — 360° curved spacecraft cabin with ship-specific interior modules for Aegis, Vanguard, and Solaris.
  - `Minimal` — Open panoramic front glass oval and compact yoke only.
- **Quest 3 Input Mode (Dev):**
  - `Controllers Default (Auto)` *(default)* — Always uses Touch Plus controllers when detected; switches to **Hand Gestures** automatically only when no controllers are active.
  - `Force Touch Plus Controllers Only` — Disables automatic hand tracking.
  - `Force Hand Gestures` — Always uses bare-hand tracking even if controllers are nearby.
- **↺ Reset Defaults** — Restores `Relaxed Default`. *(Note: clicking **any** preset pill also resets `1st-Person VR Cabin Design` to `Enclosed` and `Quest 3 Input Mode` to `Auto`.)*

---

## 3. Desktop Controls (Browser on Windows / macOS / Linux)

### Flight & Menu Keys
*(Physical keycodes — works on English, Persian, and other keyboard layouts.)*

| Key | Action |
|---|---|
| **`W` `A` `S` `D`** or **Arrow Keys** | Steer spaceship (Up / Left / Down / Right) |
| **`Space`** | Skip warmup or finish EEG calibration immediately during the obstacle-free start |
| **`P`** | Pause / Resume flight |
| **`R`** | Restart mission fresh from Level 1 |
| **`K`** *(on setup screen)* | Toggle Calibration Mode (`Standard Warmup` ↔ `EEG Baseline Calibration`) |
| **`Enter`** *(when not flying)* | Start or resume flight |
| **`Escape`** *(during Load Benchmark)* | Cancel Cognitive Load Benchmark safely |
| **`1` – `9`** *(during Load Benchmark rating)* | Submit mental effort rating (`1` = Very Easy … `9` = Extreme) |

### Desktop Top HUD & Floating Buttons
| Button | Location | What it does |
|---|---|---|
| **🥽 VR MODE** / **EXIT VR** | Top bar | Enter / exit WebXR VR |
| **🔊 AUDIO: ON / OFF** | Top bar | Mute / unmute procedural Web Audio sound |
| **SKIP [SPACE] ▶** | Warmup/calibration banner | Launch asteroids immediately |
| **EEG: ...** pill | Bottom-right | Always-visible live EEG/artifact status pill *(hidden on Android phones)* |
| **⏺ REC CSV** | Bottom-left | Start / stop downloading the self-contained **80-column CSV** (`spacefocus_game_*.csv`) *(hidden on Android phones)* |

### Right-Hand Drawer: `JUDGE NEURO-SIMULATION` (Collapsed by Default)
Inside the expandable right-hand drawer you can:
- Connect **Muse 2** locally (`Connect Live EEG`) and toggle **`Show EEG` / `Hide EEG`** for the live 5-second raw waveform chart.
- Connect a local **Emotiv WebSocket bridge** (`EMOTIV LIVE (WS)`, default `ws://127.0.0.1:8765`, `CONNECT`, `CAL 20s`).
- Replay a recorded Muse 2 features file (**`Load EEG recording (.jsonl)`** / **`Return to simulation`**).
- Adjust the 5 cognitive sliders (`0.00–1.00`), click presets, or reset signals.
  - **Muse 2 live mode:** `attention` and `cognitiveLoad` are locked while `relaxation`, `fatigue`, and `distractionLevel` remain adjustable without disconnecting Muse 2.
  - **Emotiv live mode:** touching **any** manual slider, Judge shortcut, or preset switches the game back to **`SIM` mode** (the EEG link stays open; re-toggle **`EMOTIV LIVE (WS)`** inside the drawer to hand control back to live EEG).
- Start the **Cognitive Load Benchmark (2.5m)** (`Order: EASY → HARD` or `HARD → EASY` + **`START`**; auto-records `spacefocus_loadbench_*.csv`).

### Judge Keyboard Shortkeys (Only When Toggle Is ON — Default is OFF)

| Key | Action |
|---|---|
| **`1` / `2` / `3` / `4` / `5`** | Decrease parameter by `0.10` (`1` Attention, `2` Relaxation, `3` Workload, `4` Fatigue, `5` Distraction) |
| **`Shift` + `1`–`5`** | Increase parameter by `0.10` |
| **`+` (`=` / `]`)** or **`-` (`[`)** | Step the last-modified parameter by `+0.10` or `-0.10` |
| **`Z`** or **`F1`** | **Deep Flow (2x)** — Attention `0.85`, Relaxation `0.75`, Load `0.40`, Fatigue `0.10`, Distraction `0.20` |
| **`X`** or **`F2`** | **Low Attention** — Attention `0.25`, Relaxation `0.35`, Load `0.50`, Fatigue `0.40`, Distraction `0.65` |
| **`C`** or **`F3`** | **Trigger Safe Dock** — Attention `0.45`, Relaxation `0.30`, Load `0.80`, Fatigue `0.85`, Distraction `0.35` |
| **`V`** or **`F4`** | **Distractor Storm** — Attention `0.80`, Relaxation `0.60`, Load `0.60`, Fatigue `0.20`, Distraction `0.85` |
| **`B`**, **`F5`**, or **`` ` ``** | **Reset All Signals** to Simulator defaults (`0.70 / 0.60 / 0.40 / 0.15 / 0.30`) |

---

## 4. Meta Quest 3 WebXR Controls

### A. Touch Plus Controllers (Default Priority)

| Control | Hand | Context | Action |
|---|---|---|---|
| **Thumbstick** | Left or Right | Active flight / warmup | Analog 2D spaceship steering |
| **`A` button** | Right | Menu / Pause / Calibration / Flight | Launch/Resume, or skip warmup / finish calibration |
| **Right Trigger** | Right | Menu or Neuro panel hover / Flight | Click hovered VR card (or **Neuro & Live EEG** tab/buttons); otherwise primary launch/skip action |
| **`B` button** | Right | Setup (`ready`) / Flight or Pause | Toggle Calibration Mode (`Standard` ↔ `EEG`) on setup; **Pause / Resume** during flight |
| **Right Grip** or **Right Stick Click** | Right | Any | Restart mission fresh |
| **`X` button** | Left | Any | Preset: **Deep Flow (2x)** |
| **`Y` button** | Left | Any | Preset: **Low Attention** |
| **Left Trigger** | Left | Menu hover / Flight | Click hovered VR menu card (does **not** click the side Neuro tab during flight — use Right Trigger or hand pinch); otherwise Preset: **Trigger Safe Dock** |
| **Left Grip** | Left | Any | Preset: **Distractor Storm** |
| **Left Stick Click** | Left | Any | **Reset All Signals** to defaults |

### B. Hand Gestures (Automatic Fallback When No Controllers Active, or Forced in Settings)

| Gesture | Context | Action |
|---|---|---|
| **Point hand ray + Pinch tap (index + thumb)** | Menu / Pause / Breach / Completed / Side Neuro panel | Click any card: Ship, Theme, Companion, 1st/3rd View, Head-Tilt Assist, Calibration Mode, Resume/Restart/`FIRST PAGE`, or **Neuro & Live EEG** tab/±0.1/preset chips |
| **Right Hand: Hold pinch + move hand** | Active flight / warmup | Smoothed **virtual air-joystick** steering (anchored ring + knob, `1.2 cm` deadzone, `2.0–3.6 cm` release hysteresis; release to center) |
| **Left Hand: Quick pinch tap** (`450 ms` debounce) | Calibration / Flight / Pause | Skip warmup / finish EEG calibration, or **Pause / Resume** *(does not launch from Ready/Breach/Completed unless pointing at a menu card)* |

*(Limitations vs controllers: no 5 single-button instant Judge presets during active flight, no direct Restart button during active flight, and no haptic vibration rumble.)*

### C. Head-Tilt Steering Assist (Optional in VR)
- Turn it on or off inside the in-VR setup/pause menu using the **Head-Tilt** card (`tilt:toggle`).
- Gently tilting your head rolls/pitches the ship when thumbstick/hand-joystick input is near zero (`0.05 rad` deadzone, `0.28 rad` full throw), and recentering resets the neutral horizon.
- You can use Head-Tilt on its own or alongside Touch Plus / Hand Gestures.

### D. In-VR Menu & Side `Neuro & Live EEG` Panel
- **Center VR Menu (`#vr-menu-panel`):** Visible on Ready / Pause / Breach / Completed. Includes rows for **Ship (1–3)**, **Cosmic Theme (3)**, **Companion cycle**, **1st/3rd-Person VR View toggle**, **Head-Tilt toggle**, **Calibration Mode toggle**, **Primary Launch/Resume**, **Restart**, and **`⌂ FIRST PAGE`** (keeps your live EEG connection active!).
- **Expandable Side Panel (`#vr-neuro-tab` / `#vr-neuro-panel`):** Controlled by the first-page toggle (default ON). Starts collapsed as a compact tab on the right side during flight (auto-expands on Pause); click/pinch to view live Muse 2 waveforms or Emotiv traces, **`-0.1 / +0.1`** buttons for all 5 parameters, and **4** compact preset chips: **`FLOW 2X`**, **`LOW ATT`**, **`STORM`**, and **`RESET`** *(no Safe Dock chip here)*.

---

## 5. Mobile Controls (Android & iOS Notes)

### Android Phone Layout (Auto-Detected via `/Android/i`)
Android automatically defaults to **`3rd-Person Chase View`**, enables **`360° Phone Sensor Look`**, and uses an adaptive wider camera FOV in portrait mode (`up to 102°`, landscape `70°`).

| Control | Action |
|---|---|
| **Left Analog Touch Joystick** (`#touch-joystick`) | Smooth 360° ship steering (drag thumb; release to center) |
| **`🥽 VR 360°` / `↩ EXIT VR`** | Toggle mobile 360° stereo VR view |
| **`🧭 360°: ON` / `OFF`** | Toggle phone gyroscope/orientation look-around (locked to a single orientation stream to prevent compass drift loops) |
| **`⌖`** *(shown when 360° is ON)* | Recenter the 360° sensor view to your current facing direction |
| **`⏸ PAUSE` / `▶ CONTINUE`** | Pause or resume flight |

### Mobile + Live EEG via HTTPS
- **Yes**, pasting your laptop's **`https://...ts.net`** or **`https://...trycloudflare.com`** tunnel URL into the top **LIVE EEG** card on your phone works over HTTPS (the EEG headset stays paired to your **Windows 11 laptop**, not the phone).
- **Android UI note:** On Android (`body.android-device`), the bottom-corner `EEG:` floating badge, `REC CSV` button, **and** the `.neuro-note` live EEG status/waveform/WS/replay boxes inside `JUDGE NEURO-SIMULATION` are hidden to save space. During flight you only see the 5 moving slider numbers and readouts/presets inside that drawer; tap **`⏸ PAUSE`** to view full `#eeg-preflight-card` connection/calibration status.
- **iOS note:** iPhone/iPad browsers are classified as **`desktop`** layout by both `js/vr/platform-detector.js` and `js/game/ui-hud.js` (not `android-mobile`), so there is **no on-screen touch joystick** on iOS (a keyboard or external controller is needed to steer) and the Android sensor toggle buttons are not shown. HTTPS EEG polling works the same way as on desktop.
