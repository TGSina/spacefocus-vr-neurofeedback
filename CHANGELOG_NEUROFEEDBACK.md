# Comprehensive Neurofeedback VR Upgrade & Changelog Report (Stage 3+)

This document records the technical changes, implemented biocybernetic logic, and modular architecture upgrades in the **Space Focus** project developed for the **DidAfza & Amirkabir University of Technology VR Neurofeedback Challenge**.

---

## 1. Judge Simulation HUD (`#neuro-panel`)

Because physical EEG headsets and VR hardware are not required for competition evaluation, an interactive 2D simulation panel exposing 5 cognitive parameters enables real-time verification of all neurofeedback loops:

1. **Attention ($\theta/\beta$ Ratio):**
   - Range: `0.00` to `1.00`
   - Directly controls lateral agility, steering acceleration/inertia, engine plasma hue, and cockpit visibility clarity.
2. **Relaxation (SMR Power):**
   - Range: `0.00` to `1.00`
   - Reaching $\ge 0.60$ (paired with Attention $\ge 0.50$) boosts the cumulative progression bar multiplier to **`2.0x`**.
3. **Cognitive Workload:**
   - Range: `0.00` to `1.00`
   - Dynamically scales obstacle density, cluster count, spawn intervals, and obstacle approach velocity.
4. **Mental Fatigue:**
   - Range: `0.00` to `1.00`
   - Driven by consecutive errors or manual slider adjustment; triggers non-punitive recovery upon crossing the critical threshold.
5. **Distraction Level:**
   - Range: `0.00` to `1.00`
   - Controls peripheral visual/audio distractor intensity and activates impulse-control Shield Wave tests.

### 1-Click Judge Quick Test Presets:
- **⚡ Deep Flow (2x):** Simulates high focus and high relaxation simultaneously with the 2x flow multiplier enabled.
- **💤 Low Attention:** Simulates strong inattention (sluggish ship + milky cockpit fog).
- **🛑 Trigger Safe Dock:** Simulates critical workload and fatigue, engaging the restorative Safe Dock autopilot.
- **💥 Distractor Storm:** Simulates intense peripheral distractions to test sustained-focus Shield Wave discharge.

---

## 2. Cognitive Logic Mapping to Gameplay

### A) Attention $\rightarrow$ Agility & Cockpit Fog
- **Speed & Responsiveness:** Lateral maneuvering agility scales from **35% to 135%** of base speed, while steering acceleration scales from sluggish inertia (`3.2/s`) to instantaneous response (`22.0/s`).
- **Cockpit Fog:** Below `0.50` attention, a translucent milky fog effect gradually obscures the cockpit windshield to reinforce refocusing.
- **Continuous Visual Reward:** High focus (`>= 0.60`) illuminates thruster flames in vibrant harmonic hues (cyan/emerald/hot-pink per ship variant).

### B) Relaxation $\rightarrow$ 2.0x Progress Multiplier
- Sustaining relaxation $\ge 0.60$ alongside attention $\ge 0.50$ lights up `×2.0 FLOW ACTIVE` and doubles progression rate (avoided progress & continuous progress trickle), discouraging muscular clenching during focus.

### C) Cognitive Workload vs. Mental Fatigue
- **Closed-Loop Adaptive Cognitive Workload Scaling:**
  - **High Workload / Overload (`load >= 0.70`):** Relieves cognitive strain by dropping obstacle density to `1`, widening spawn intervals (up to ~`2.25s`), and slowing obstacle speed (`speedScale` down to `0.75x`).
  - **Low Workload / Underload (`load <= 0.30`):** Utilizes surplus capacity by spawning multi-lane clusters (`density = 2–3`) at shorter intervals (~`0.50s`) and higher speed (`speedScale` up to `1.65x`).
- **Mental Fatigue & Safe Dock Autopilot:**
  - Triggered by `3` hits within `30s`, `10s` sustained fatigue ($\ge 0.78$, configurable in **Game Workflow Settings**), or live judge Safe Dock preset (`C` / `F3`).
  - Engages a **10-second default non-punitive autopilot recovery phase** (configurable in **Game Workflow Settings**):
    - Deploys a glowing emerald forcefield around the spacecraft.
    - Restores 1 hull integrity unit (`hits--` if damaged).
    - Displays a guided respiration pacer (`BREATHE IN... BREATHE OUT...`) paired with soothing 432 Hz chords.
    - Diverts incoming asteroids away from the ship corridor.

---

## 3. Visual Hierarchy & Peripheral Distractor System

Strict spatial separation prevents users from misinterpreting distractors as target rings or checkpoints:

### Spatial Zones & Exclusion Corridor:
1. **Central Playable Corridor (Strict Exclusion Zone):**
   - Bounds: $|X| \le 9.5$ and $|Y| \le 4.8$
   - **100% protected** from all distractors; strictly reserved for solid, opaque rocky asteroids.
2. **Outer Peripheral Zones:**
   - Left ($X \in [-18.5, -11.0]$), Right ($X \in [11.0, 18.5]$), Top ($Y \in [5.4, 9.5]$), Bottom ($Y \in [-9.5, -5.4]$).
   - Lateral velocity always pushes distractors outward or parallel so they never intrude into the central flight corridor.

### Three Peripheral 3D Distractor Types:
- **Type A – Passing Neon Comets:** Semi-transparent glowing cyan/magenta/lime streaks (`vz = 28 - 44`) sweeping past outer margins.
- **Type B – Flashing Signal Buoys:** Dark metallic buoys with rotating holographic rings and blinking red/amber beacons.
- **Type C – Holographic Noise Shards:** Wireframe polygon clusters drifting along outer edges with micro-jitter rotation.

### 2D Screen-Edge Interference Layer:
- Subtle HUD corner brackets, radar pings, and scanlines scale opacity (`0.20–0.85`) with Distraction Level while leaving the **central 70% viewport completely unobstructed**.

### Shield Wave Dissolution:
- Sustaining attention $\ge 0.70$ for `3.5s` amid distractions discharges `triggerShieldWave()`, vaporizing forward asteroids, sweeping away distractors smoothly, adding `+15%` progression, and granting 3 seconds of visual calm.

---

## 4. Three-Layered Gamification & Reward System

1. **Continuous Reward:** Harmonic thruster plasma color transitions and pentatonic dodge chimes on clean bypasses.
2. **Cumulative Reward:** Level progression bar and **4-level spaced mid-session upgrades/companions**.
3. **Impulse Control Reward:** Full-field Shield Wave purge and `+15%` instant level jump.

---

## 5. Pre-Flight Setup, Ships, Environments, Companions & Modular Upgrades

### A) Multi-Choice Pre-Flight Selection Panel
* **3 Distinct 3D Spaceship Models:**
  1. **Aegis Interceptor:** Sleek delta-wing tactical scout with cyan plasma thrust.
  2. **Vanguard Cruiser:** Heavy armored explorer with reinforced hex bulkheads and emerald outriggers.
  3. **Solaris Phantom:** Futuristic stealth dart in bright **Neon Hot Pink & Sakura Rose** with forward-swept wings and tri-vector thrusters, maximizing visual contrast against dark purple/black space.
* **3 Solar-System Cosmic Themes (Blue, Red & Black/Purple Palettes with Distinct Planets):**
  1. **Deep Cosmos (Blue):** Cobalt space (`#020514`) with Neptune ice giant ($r=13.5$, upper-left), Europa ice moon ($r=4.2$, lower-left), single-ringed azure planet ($r=8.0$, ring $r=14.5$), and distant blue-white star.
  2. **Crimson Expanse (Red):** Warm Jovian space (`#0e0407`) with massive banded Jupiter giant and wide dust ring ($r=16.0$, ring $r=24.5$, center-right), Mars rust planet ($r=7.5$, bottom-left), volcanic moon Io ($r=3.8$), and distant red dwarf.
  3. **Amethyst Void (Black & Purple):** Deep obsidian void (`#05010a`) with Saturn-style planet ($r=11.0$, bottom-left) featuring **double concentric neon rings** ($r=17.0$ inner violet, $r=22.2$ outer magenta), dark obsidian eclipse planet ($r=9.2$, high-right), lavender moonlet, and charcoal satellite.
* **Cockpit Companion Modes:**
  1. **Solo Flight (None):** Clutter-free minimal view.
  2. **Astro-Cat (Whiskers):** Floating holographic feline with visor and hover motion.
  3. **Cyber-Drone (Orby):** Floating cyclops navigation drone with stabilizing wings.
* **Live 3D Preview:** Selecting any card immediately updates the 3D scene behind the menu overlay.

### B) 3-Part Modular Upgrades & Mid-Session Gifts
* Each ship has custom 3D **Wings**, **Engine**, and **Shield/Hull** upgrade geometry plus Companion Aura activation.
* Upgrades trigger instant 3D visibility, celebratory audio fanfare (`playUpgrade`), floating toast banner, and HUD upgrade chips.

### C) Top-Left Safe Haven Bug Fix & Anti-Camping Defense
* **Root Cause:** Early spawn ranges ($|X| \le 1.5$) left extreme corners (such as top-left $X=-6.5, Y=3.5$) completely unchallenged.
* **Fix:** Expanded full-corridor coverage to $X \in [-6.5, +6.5]$, $Y \in [-3.6, +3.6]$ with balanced multi-lane clusters plus active **Anti-Camping Sector Targeting** aimed directly at corner/top-left campers.

---

## 6. Judge Keyboard Shortcuts & Toggle Controls

### A) Default-OFF Safety Toggle & Synced HUD Control
- Pre-flight Mission Setup Section 6 (`#toggle-judge-shortcuts`) defaults to **OFF** to prevent accidental triggers during play.
- Mirrored by a live compact switch inside `#neuro-panel` (`#judge-shortcuts-active`), displaying glowing `ACTIVE` badges and key pills (`[1 / ⇧1]`–`[5 / ⇧5]`, `[Z]`–`[B]`) when enabled.

### B) 5-Parameter Stepping (`±0.10`, Clamped `[0.00, 1.00]`)
- **Keys `1` to `5` (`Shift` + `1`–`5`):** Decrease (`-0.10`) or Increase (`+0.10`) Attention (`1`), Relaxation (`2`), Cognitive Load (`3`), Fatigue (`4`), and Distraction (`5`).
- **`+` / `=` / `]` and `-` / `_` / `[`:** Adjust the most recently modified parameter by `±0.10`.

### C) Quick Test Preset Shortcuts
- **`Z` (`F1`):** Deep Flow (2x)
- **`X` (`F2`):** Low Attention
- **`C` (`F3`):** Trigger Safe Dock
- **`V` (`F4`):** Distractor Storm
- **`B` (`F5` / `` ` ``):** Reset All Signals

### D) Zero Gameplay Key Conflict
- Flight steering (`WASD`, Arrow Keys), Pause (`P`), Restart (`R`), Warmup Skip (`Space`), and Launch (`Enter`) operate independently without conflict.

---

## 7. Modified & Verified Files Inventory

| File | Status | Description |
|---|---|---|
| [index.html](index.html) | Modified | Pre-flight selection modal, `#neuro-panel` simulation controls, shortcut pills, and A-Frame 3D WebXR scene |
| [style.css](style.css) | Modified | Toggle switches, shortcut key pills, `.shortcut-active-pulse` feedback, banners, and responsive styles |
| [js/neuro/signal-acquisition.js](js/neuro/signal-acquisition.js) | Created | Raw cognitive/EEG signal store, presets, fatigue collision tracking & live stream provider API |
| [js/neuro/neuro-effects.js](js/neuro/neuro-effects.js) | Created | Closed-loop cognitive biomarker -> gameplay directives mapping engine (zero 3D/DOM dependencies) |
| [js/neuro/neuro-panel.js](js/neuro/neuro-panel.js) | Created | Judge HUD slider/preset DOM controls, diagnostics output, and conflict-free shortcuts |
| [js/neuro/neurofeedback.js](js/neuro/neurofeedback.js) | Refactored | Modular coordinator facade bridging acquisition, effect directives, and panel UI |
| [js/game/ui-hud.js](js/game/ui-hud.js) | Created | 2D HUD metrics, pre-flight selection UI, overlays, banners, and cockpit fog presentation |
| [js/game/game.js](js/game/game.js) | Refactored | Thin scene/state orchestrator connecting `neuro` directives with `vr` & `ui-hud` |
| [js/vr/cockpit-fx.js](js/vr/cockpit-fx.js) | Created | 3D cockpit companion animations, thruster plasma colors, Safe Dock & Shield Wave 3D FX |
| [js/vr/ship.js](js/vr/ship.js) | Refactored | Ship variants, modular 3D upgrades, autopilot cruise & directive-driven kinematics |
| [js/vr/distractors.js](js/vr/distractors.js) | Refactored | Peripheral 3D distractors consuming precomputed directives without embedded EEG thresholds |
| [js/vr/environment.js](js/vr/environment.js) | Moved | 3 Solar-System cosmic themes (`deep-cosmos`, `crimson-nebula`, `amethyst-void`) |
| [js/vr/asteroids.js](js/vr/asteroids.js) | Moved | Full-corridor spawning, anti-camping defense, and stationary ship targeting |
| [js/vr/audio.js](js/vr/audio.js) | Moved | Procedural Web Audio chimes, Safe Dock chords, and `playUpgrade()` fanfare |
| [tools/test_improvements.js](tools/test_improvements.js) | Modified | Automated integration test suite covering all 20 test suites |
| [README.md](README.md) | Modified | Minimal quick-start guide, mechanics reference, and keyboard controls |
| [project_documentation_game_design.md](project_documentation_game_design.md) | Modified | Full English game design and biocybernetic specification document |
| [CHANGELOG_NEUROFEEDBACK.md](CHANGELOG_NEUROFEEDBACK.md) | Modified | English Stage 3+ upgrade and bug-fix changelog |

---

## 8. 4-Level Gift Spacing & Mode Overlap Elimination

### A) 4-Level Mid-Session Gift Spacing Rule
- **Problem:** Awarding a random upgrade/pet after every single level caused rapid reward saturation.
- **Solution:** Random mid-session gifts are strictly gated to **every 4 level upgrades** (Level 5, Level 9, Level 13, Level 17) via `levelUpgradesCount % levelsPerGift === 0`.

### B) Mode Overlap Elimination
1. **Absolute Safe Dock Isolation:** During Safe Dock, `onAvoided`, `addProgress`, and `levelUp` return early without modifying points, progress, or levels. Manual ship steering inputs are locked out, and peripheral distractors are suppressed and cleared.
2. **Shield Wave / Safe Dock Mutual Exclusivity:** `triggerShieldWave()` exits immediately during Safe Dock, and `triggerSafeDock()` aborts any running Shield Wave and hides competing banners.
3. **Clean Preset Transitions:** `onPresetApplied` and `onResetApplied` exit Safe Dock cleanly when switching scenarios or resetting signals.
4. **Banner Coordinate Separation:** Upgrade toast banner renders at `top: 195px`, clearing warning/recovery banners at `top: 120px` and `top: 130px`.

---

## 9. Default Initial Calibration Phase (`Getting Familiar` Mode)

- **Warmup Duration:** At every fresh flight launch (`BEGIN FLIGHT` or `R`), the session starts in an 8-second `Getting Familiar` phase (`familiarDuration = 8.0`).
- **Obstacle-Free Free Movement:** Asteroid and distractor spawning is disabled so players can freely practice `WASD` / Arrow Key controls, inertia feel, and viewport bounds.
- **Countdown Banner & Quick Skip:** Displays an active countdown (`ASTEROID CORRIDOR IN: 8s`) with instant skip via `Space` or clicking `SKIP`, smoothly dispatching incoming asteroids and showing `CORRIDOR ENGAGED` upon completion.
- **Verification:** Validated in TEST 7 of [tools/test_improvements.js](tools/test_improvements.js).

---

## 10. Impact Progress Freeze (0.4s) & Anti-Idling Fixes

### A) Impact Progress Freeze & 0.4s Neuro Point Lockout
- **Bug:** Upon obstacle impact, continuous time-based progress continued trickling, and adjacent cluster asteroids passing near the moment of collision triggered `onAvoided()` to award points and progress.
- **Fix:**
  1. Added `hitFreezeDuration = 0.4` and `isHitFrozen()` (`(elapsed - lastImpact) < 0.4`).
  2. Guarded `addProgress()`, `onAvoided()`, and continuous trickle in `tick()` with `!isHitFrozen()`, freezing the progress bar cleanly at its exact value upon impact and blocking erroneous post-hit cluster points for 0.4s.

### B) Anti-Idling & Stationary Ship Targeting
- **Bug:** A player sitting motionless in non-corner areas (such as screen center) faced no targeted pressure and still collected passive trickle points and bypassed-asteroid rewards.
- **Fix:**
  1. Added continuous movement/input tracking (`hasMoveInput`, `isGliding`, `distMoved > 0.10 * dt`). Idling for $\ge 1.0$s activates `isStationary = true`.
  2. Blocked both `onAvoided()` and continuous progress trickling while `isStationary` is active.
  3. Propagated `isStationary` to [js/vr/asteroids.js](js/vr/asteroids.js), clamping next spawn cooldown to $\le 0.65$s and aiming oncoming asteroids directly at $(X_{ship} \pm 0.2, Y_{ship} \pm 0.175)$ with capped repeat intervals ($\le 0.75$s) to force active dodging.
  4. Steering input immediately clears `isStationary` and restores normal play.
- **Verification:** Validated in TEST 8 and TEST 9 of [tools/test_improvements.js](tools/test_improvements.js).

---

## 11. Branch-Ready Modular Architecture (EEG Acquisition vs. 3D-to-True-VR)

To enable parallel development and conflict-free merging between two future workstreams (**EEG Signal Acquisition & Effects** vs. **3D Environment-to-True-VR**), all logic and presentation layers were decoupled without modifying any gameplay rules:

1. **Neurofeedback & EEG Domain (`js/neuro/`):**
   - [signal-acquisition.js](js/neuro/signal-acquisition.js): Manages normalized cognitive biomarker states `[0.00, 1.00]`, presets, impact fatigue inference, and a pluggable `setExternalProvider(provider)` / `ingestExternalSample(sample)` stream interface for live EEG hardware adapters.
   - [neuro-effects.js](js/neuro/neuro-effects.js): Pure effect-mapping engine (zero DOM/3D dependencies) translating raw cognitive signals into high-level gameplay directives (`flight`, `visuals`, `progression`, `obstacles`, `distractors`, and `triggerSafeDock` / `stepImpulseControl`).
   - [neuro-panel.js](js/neuro/neuro-panel.js): Owns Judge HUD DOM bindings, diagnostic readouts, presets, and keyboard shortcut controls.
   - [neurofeedback.js](js/neuro/neurofeedback.js): Coordinator facade (`NeurofeedbackSimulator`) exposing `step()` and maintaining full backwards compatibility.

2. **3D WebXR & True-VR World Domain (`js/vr/`):**
   - [ship.js](js/vr/ship.js): Consumes `flight` directives directly without embedded EEG formulas.
   - [distractors.js](js/vr/distractors.js): Consumes `distractors` visual directives cleanly without embedded attention thresholds.
   - [cockpit-fx.js](js/vr/cockpit-fx.js): Dedicated 3D FX controller for companion animations, engine plasma, Safe Dock sphere, and Shield Wave ripple.
   - [environment.js](js/vr/environment.js), [asteroids.js](js/vr/asteroids.js), and [audio.js](js/vr/audio.js): Pure 3D scene and Web Audio synthesis modules.

3. **Game Loop & 2D Presentation UI (`js/game/`):**
   - [ui-hud.js](js/game/ui-hud.js): Encapsulates all 2D HUD DOM updates, menus, banners, and cockpit fog opacity.
   - [game.js](js/game/game.js): Thin orchestrator wiring `neuro` directives into `vr` and `ui-hud`.
- **Verification:** Architecture contract and external EEG stream injection verified in TEST 10 of [tools/test_improvements.js](tools/test_improvements.js).

---

## 12. Meta Quest 3 True-VR, 360° Cabins, Calm Pacing & Hand-Tracking Fixes (`quest3-compatible-true-vr`)

- **Platform & WebXR Core:** Added `js/vr/platform-detector.js` (`quest3` checked before `android-mobile`), `js/vr/xr-input.js` (Touch Plus controllers, haptics, raycaster menus, automatic hand-gesture fallback), `js/vr/vr-cockpit-hud.js` (Hi-DPI upper diegetic console, EEG telemetry strip, setup/pause menus, side Pause neuro panel, 360° low-attention mist sphere), `js/vr/corridor-rails.js` (expanding to 9.2×5.0 in VR), and `js/game/workflow-settings.js` (24 gentler levels, 5 default hull hits, Continue vs Restart on hull depletion, enclosed vs minimal ship-specific 360° cabins, and EEG Baseline manual calibration mode).
- **Android Mobile Compatibility:** Analog virtual joystick, single-stream orientation latching to prevent Chrome 360° spin loops, and compact portrait/landscape panels under `body.android-device`.
- **Hand-Tracking Root-Cause Fixes (`eeb7904`):**
  - Replaced `raycaster` on `#left-hand-tracking` / `#right-hand-tracking` (which A-Frame 1.8.0 resets to `(0,0,0)` every frame) with dedicated `#left-hand-ray` / `#right-hand-ray` entities driven per XR frame (`xr-hand-pointer-sync`) by WebXR `targetRaySpace` (and `thumb-tip`/`index-finger-tip` joint-midpoint fallback).
  - Fixed right-hand virtual air-joystick steering by using WebXR `refSpace` coordinates directly (removing rig-position double-subtraction), cloning A-Frame's reused `pinchEventDetail.position`, projecting onto camera yaw-right/up, adding EMA smoothing (`0.38`), `0.012 m` deadzone, `0.075 m × 0.065 m` throw, and live joint pinch hysteresis (`2.0 cm` start / `3.6 cm` release).
  - Added glowing pinch beads, hover cursor rings, and a 3D virtual air-joystick ring+knob; fixed gaze/profileless source exclusion and hover line color updates without rewriting `raycaster`.

---

## 13. Muse 2 Live EEG + Quest 3 Integration (`quest3-muse2`)

- **Clean Merge:** Branched `quest3-muse2` from `quest3-compatible-true-vr` (`eeb7904`) and merged `eeg-muse2` (`afe1d5e`) — preserving all 18 Quest 3 / Android / Desktop suites, `js/vr/` hand-tracking fixes, and `eeg/` preprocessing/extraction/server files.
- **First-Page Muse 2 Connection Card (`#eeg-preflight-card`):** Exposes optional **EEG Server URL** (blank for same-origin, or `https://*.trycloudflare.com` for GitHub Pages), **Connect Muse 2** / **Stop Muse 2** button, live status badge (`SIMULATOR` / `CONNECTING` / `CALIBRATING` / `LIVE`), and **Continue without EEG** instant simulator fallback.
- **Cross-Origin HTTPS Tunnel Support (`eeg/live_game.py`):** Added `--allow-host`, `--allow-origin`, `--quest-tunnel` (`*.trycloudflare.com` + `https://tgsina.github.io`), `OPTIONS` preflight, Private Network Access header, and strict non-wildcard origin matching while remaining bound to `127.0.0.1:8001`.
- **Mixed-Content Protection & Calibration Hooks (`js/neuro/live-eeg.js`, `js/game/game.js`):** Blocks plain `http://` server URLs on `https://` pages; flips `acquisition.sourceMode` to `'stream'` so Quest 3's upper VR HUD shows `● LIVE EEG STREAM`; satisfies `isEegCalibrationFinished()` once live baseline completes; guards locked `attention`/`cognitiveLoad` shortcuts and presets.
- **Offline Bundled A-Frame & Replay:** Serves `js/vendor/aframe-1.8.0.min.js` offline and supports `.jsonl` recorded replay with 2-second hold/fallback.
- **Verification:** Initial merge verified across 19 suites in [tools/test_improvements.js](tools/test_improvements.js) (**TEST 19** covers URL validation, mixed-content guard, pre-flight skip, VR HUD live status, calibration hook, locked shortcuts, and `.jsonl` replay); see below for **TEST 20**.

### Muse 2 Top-of-Page UI, 60-Window VR Baseline Calibration & Tailscale/Cloudflare Docs (`quest3-muse2`)
- **Top-of-Page Connection Priority (`index.html`, `style.css`):** Moved `#eeg-preflight-card` above `#preflight-selection` so **MUSE 2 LIVE EEG** is the primary action on the setup screen; updated URL placeholder for both `.ts.net` and `.trycloudflare.com`.
- **Connected 60-Window EEG Baseline Calibration (`js/neuro/live-eeg.js`, `js/neuro/neurofeedback.js`, `js/game/game.js`, `js/game/ui-hud.js`, `js/vr/vr-cockpit-hud.js`):**
  - Added renderer-agnostic `LiveEEG.getCalibrationProgress()` snapshot and `onLiveConnected` callback (auto-selects `EEG Baseline Calibration` mode on live connect in `ready` state).
  - Allowed launching into obstacle-free 360° Space VR while collecting the **60 clean baseline windows** in `eeg` mode (`BEGIN FLIGHT` stays disabled only in `standard` timed warmup mode).
  - Rendered live `windows / 60 (%)` progress bar, `AF7`/`AF8` forehead contact hints, and automatic flight-corridor start on baseline lock across both the 2D `#familiar-banner` and 3D Quest 3 VR cockpit HUD (`CALIB x/60`).
- **Documentation & Testing:** Updated repo docs with plain-English **Why HTTPS instead of `localhost`**, Windows **Muse 2 Bluetooth (`muselsl`/BlueMuse)** steps, and **Tailscale Funnel** + **Cloudflare Tunnel (`--protocol http2`)** guides; added **TEST 20** (20/20 suites pass).
