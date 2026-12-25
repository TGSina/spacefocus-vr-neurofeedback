# Comprehensive Scenario Design & VR Neurofeedback Mechanics Document (ADHD Spacecraft System)

This document is compiled based on cognitive neuroscience protocols and gamification principles for a Virtual Reality Neurofeedback system (built with the A-Frame WebXR framework). The objective of this system is to improve sustained attention, impulse control, and fatigue management in individuals with Attention-Deficit/Hyperactivity Disorder (ADHD).

---

## 1. System Input Parameters

Our neurofeedback system operates on a combination of brainwave biomarkers (recorded by an EEG device or simulated via the Judge Panel) and in-game behavioral metrics. The five primary input parameters are:

1. **Attention Level (`0.00 - 1.00`):** The user's degree of focus on the primary task goal (navigating and dodging oncoming asteroids).
2. **Relaxation Level (`0.00 - 1.00`):** Psychological calmness and absence of excessive muscular tension (controlling anxiety and stress).
3. **Cognitive Workload (`0.00 - 1.00`):** The user's real-time mental strain relative to environmental complexity and task mastery.
4. **Mental Fatigue (`0.00 - 1.00`):** Progressive performance decline due to continuous task engagement and neural processing depletion.
5. **Distraction Level / Impulse Control (`0.00 - 1.00`):** Resistance against sudden peripheral visual and auditory distractors.

---

## 2. Signal Acquisition & Biomarker Extraction (EEG & Behavioral Sensors)

For each of the parameters above, a specific EEG biomarker mapping or behavioral metric is defined:

* **Attention Acquisition:**
  * **EEG Derivation:** Obtained by measuring EEG frequency band ratios over frontal/central sites. A decrease in Theta waves ($\theta$: 4–8 Hz) paired with an increase in Beta waves ($\beta$: 13–30 Hz) indicates elevated attention (Theta/Beta Ratio reduction).
  * **Demo / Simulation Mode (A-Frame):** Adjusted in real time via the Judge Simulation HUD slider or keyboard shortcuts (`1` / `Shift+1`).

* **Relaxation Acquisition:**
  * **EEG Derivation:** Measured via Sensorimotor Rhythm (SMR: 12–15 Hz) power elevation over central cortex areas accompanied by suppressed High-Beta activity (commonly linked to anxiety and muscle tension). Optionally cross-checked with jaw/forehead EMG electrodes to confirm physical relaxation.
  * **Demo / Simulation Mode:** Normalized percentage scalar (`0.00` to `1.00`) representing sustained calm state.

* **Cognitive Workload vs. Mental Fatigue Acquisition:**
  * **Cognitive Workload:** Assessed via frontal midline Theta (Fm$\theta$) dynamics, response-time variance, and obstacle encounter density per unit time.
  * **Mental Fatigue:** Tracked via a composite model combining **rolling behavioral error rate (over the recent 5-minute / sliding window)** with **progressive increase in the Theta-to-Alpha ratio ($\theta/\alpha$)**.

* **Distraction / Impulse Control Acquisition:**
  * Assessed by measuring steering trajectory deviation and attentional capture (ERP P300 attenuation) during sudden peripheral visual stimuli and spatialized audio cues.

---

## 3. Exact Parameter Effects on Gameplay (Closed-Loop Biocybernetic Adaptation)

To prevent frustration, anxiety, and burnout, each parameter exerts a direct, perceptible influence on gameplay dynamics:

* **Attention Effect (Steering Agility & Cockpit Visibility):**
  * **High Attention:** Lateral spacecraft agility scales up to **135%** (`0.35 + 1.00 * attention`) with instantaneous steering responsiveness, minimal rotational inertia, and harmonic cyan/variant-colored plasma thrust.
  * **Low Attention:** Steering becomes sluggish (down to **35%**) with delayed inertial acceleration, and a milky fog overlay obscures the cockpit windshield below `0.50` attention as a non-punitive visual cue to refocus.

* **Relaxation Effect (2.0x Progress Multiplier):**
  * When relaxation reaches $\ge 0.60$ alongside baseline attention ($\ge 0.50$), the performance progression multiplier elevates from `1x` to **`2.0x` (`×2.0 FLOW ACTIVE`)**. This discourages counterproductive strategies such as clenching muscles in order to concentrate.

* **Key Distinction: Cognitive Workload vs. Mental Fatigue:**
  * **Cognitive Workload (Adaptive Biocybernetic Scaling):** Relates to real-time cognitive demand. When cognitive load is **high** ($\ge 0.70$, user over-taxed), the system relieves the user by lowering obstacle density to `1`, widening spawn intervals (up to ~`2.25s`), and slowing obstacle velocity (`speedScale` down to `0.75x`). Conversely, when cognitive load is **low** ($\le 0.30$, surplus capacity), the challenge gradually scales up (`density = 2–3` multi-lane clusters, tighter intervals down to ~`0.50s`, and higher velocity up to `1.65x`) to maintain optimal engagement.
  * **Mental Fatigue (Restorative Care Without Punishment):** Relates to cumulative neural resource depletion over time. Upon sustained fatigue (`10s` default at $\ge 0.78$) or `3` collisions within `30s` (configurable in **Game Workflow Settings**), the game does **not** terminate with a "Game Over" penalty; instead, it engages a **10-second default Autopilot / Safe Dock** recovery phase where an emerald shield envelops the ship, oncoming obstacles are diverted, 1 hull unit is repaired, and a guided respiration banner (`BREATHE IN... BREATHE OUT...`) with soothing 432 Hz tones plays.

* **Impulse Control / Distraction Effect:**
  * Peripheral visual distractors and audio chimes appear in outer viewport margins outside the protected central corridor. Sustaining high focus ($\ge 0.70$ attention) while resisting distractors charges and discharges a full-field **Shield Wave**, vaporizing oncoming asteroids, dissolving peripheral noise, and granting an instant `+15%` progress milestone boost.

---

## 4. Three-Layered Reward, Upgrade & Integrity Mechanics

To maintain intrinsic motivation and avoid habituation or overstimulation in ADHD users, a multi-layered reinforcement system, pre-flight customization panel, and fair-play safeguards are integrated:

### 4.1. Pre-Flight Configuration & Selection Panel
Before launching a session, the user or therapist can customize visual and sensory preferences:
* **Spaceship Selection (3 Distinct 3D Models):**
  1. **Aegis Interceptor:** Sleek tactical scout with angled delta wings and cyan plasma thrusters (Agility build).
  2. **Vanguard Cruiser:** Heavy armored explorer with reinforced hexagonal bulkheads and emerald outriggers (Armor build).
  3. **Solaris Phantom:** Futuristic needle-dart fighter with **Neon Hot Pink & Sakura Rose** quantum blades and tri-vector thrusters, specifically contrasted against the black/purple Amethyst Void background.
* **Cosmic Environment Selection (3 Solar-System Themes in Blue, Red & Black/Purple Palettes with Distinct Celestial Bodies):**
  1. **Deep Cosmos (Blue Theme):** Cobalt void (`#020514`) with upper-left Neptune ice giant ($r=13.5$), lower-left Europa ice moon ($r=4.2$), center-right azure single-ringed planet ($r=8.0$, ring $r=14.5$), and distant blue-white star.
  2. **Crimson Expanse (Red Theme):** Warm Martian/Jovian space (`#0e0407`) with massive banded Jupiter giant and wide dust ring ($r=16.0$, ring $r=24.5$), lower-left Mars rust planet ($r=7.5$), volcanic moon Io ($r=3.8$), and red dwarf star.
  3. **Amethyst Void (Black & Purple Theme):** Deep cosmic obsidian void (`#05010a`) with bottom-left Saturn-style planet ($r=11.0$) featuring **double concentric neon rings** ($r=17.0$ inner violet, $r=22.2$ outer magenta), dark obsidian eclipse planet ($r=9.2$), lavender moonlet, and charcoal shadow satellite.
* **Cockpit Companion Selection:**
  1. **Solo Flight:** Minimalist clutter-free cockpit for sensory-sensitive users.
  2. **Astro-Cat (Whiskers):** Floating holographic astronaut feline with expressive ears and visor.
  3. **Cyber-Drone (Orby):** Floating aero-stabilized cyclops navigation drone with scanning ring.

### 4.2. Modular 3-Part Ship Upgrades & Mid-Session Gifts
Each spaceship features three dedicated modular 3D upgrades:
1. **Wings Upgrade:** Aerodynamic energy aerofoils enhancing lateral agility (`+10%` speed bonus, `+15%` responsiveness boost).
2. **Engine Thruster Upgrade:** Multi-stage overdrive afterburner nozzles boosting plasma exhaust scale and thrust aesthetics.
3. **Shield / Hull Armor Upgrade:** Nanocomposite bow crest and reactive hull plates.

* **Mid-Session Gift Spacing Rule (Every 4 Level Upgrades):** To prevent reward saturation and build meaningful long-term milestones, random gifts (Wings, Engine, Shield, or Companion Awakening/Aura) are not granted on every single level. Instead, a random uncollected gift is awarded strictly **every 4 level upgrades (at Levels 5, 9, 13, and 17)**, accompanied by an instant 3D upgrade reveal, congratulatory toast banner, audio fanfare, and unlocked HUD status chips.

### 4.3. Cognitive Reward Layers, Anti-Camping & Anti-Overlap Architecture
1. **Continuous In-Game Reward:** Sustaining focus illuminates engine plasma flames in bright harmonic hues and triggers melodic pentatonic dodge chimes on clean bypasses.
2. **Cumulative Progression Reward:** Bypassing obstacles fills the level progress bar (`4.0% * multiplier`), amplified by the 2x Relaxation multiplier; Shield Wave releases add an immediate `+15%` surge.
3. **Full-Corridor Coverage & Anti-Camping Defense:** Obstacles span the entire maneuverable flight corridor ($X \in [-6.5, +6.5]$, $Y \in [-3.5, +3.5]$) and actively target outer sectors/corners (specifically top-left and corner hiding zones) if the pilot lingers there.
4. **Mode Overlap Elimination & Safe Dock Isolation:**
   * **Safe Dock Isolation:** During the Autopilot recovery cruise (`10s` default), scoring (`onAvoided`), progress accumulation (`addProgress`), and level-ups (`levelUp`) are blocked. Manual keyboard steering is locked to avoid vector fighting, and all peripheral distractors are suppressed and cleared.
   * **Shield Wave / Safe Dock Mutual Exclusivity:** Shield Wave cannot fire during Safe Dock, and activating Safe Dock immediately halts any active Shield Wave animation and clears conflicting banners.
   * **Clean Preset Transitions:** Selecting another preset (`distractor_storm`, `flow`, etc.) or resetting signals cleanly exits Safe Dock without lingering timers or state leakage.
   * **Banner Coordinate Separation:** Upgrade toast banners render at `top: 195px` so they never visually collide with Safe Dock (`top: 120px`) or Shield Wave (`top: 130px`) banners.

### 4.4. Judge Keyboard Shortcuts (Live Evaluation Controls)
To accelerate clinical/judge evaluation during testing:
* **Pre-Flight Toggle (Default: OFF):** Located in Mission Setup Section 6 (`#toggle-judge-shortcuts`) with a live synced switch inside `#neuro-panel` (`#judge-shortcuts-active`). Displays `OFF` / glowing `ACTIVE` status and highlights shortcut key pills.
* **Parameter Stepping ($\pm 0.10$, Clamped `[0.00, 1.00]`):**
  * `Digit1` / `Numpad1` (+ `Shift` to increase, plain to decrease): **Attention**
  * `Digit2` / `Numpad2` (+ `Shift` / plain): **Relaxation**
  * `Digit3` / `Numpad3` (+ `Shift` / plain): **Cognitive Workload**
  * `Digit4` / `Numpad4` (+ `Shift` / plain): **Mental Fatigue**
  * `Digit5` / `Numpad5` (+ `Shift` / plain): **Distraction Level**
  * `+` / `=` / `]` and `-` / `_` / `[`: Step the most recently modified parameter $\pm 0.10$.
* **Judge Quick Test Presets:**
  * `Z` (`F1`): **Deep Flow (2x)**
  * `X` (`F2`): **Low Attention**
  * `C` (`F3`): **Trigger Safe Dock**
  * `V` (`F4`): **Distractor Storm**
  * `B` (`F5` / `` ` ``): **Reset All Signals**
* **Conflict-Free Key Mapping:** Zero collision with flight controls (`WASD`, Arrow Keys), Pause (`P`), Restart (`R`), Warmup Skip (`Space`), or Launch (`Enter`).

### 4.5. Getting Familiar Mode (Initial Warmup & Free Movement Calibration)
To align with anxiety-free ADHD rehabilitation protocols:
* **8-Second Calibration Phase (5–10s default range):** Every fresh mission launch (`BEGIN FLIGHT` or `R`) begins in **Getting Familiar** mode.
* **Obstacle-Free & Distractor-Free Corridor:** Obstacle and distractor spawning is inhibited so the player can freely test movement keys, lateral steering, and viewport boundaries without collision anxiety.
* **Countdown Banner & Quick Skip:** Displays an active top banner (`LAUNCHING IN: 8s`) with a `START IMMEDIATELY [SPACE]` trigger to enter the active asteroid corridor immediately.
* **EEG Baseline Calibration Option (60 Clean Windows):** Selecting **EEG Baseline Calibration** (auto-selected when connecting Muse 2) keeps the corridor obstacle-free and distractor-free with no time limit while pilots explore 360° VR and collect 60 clean EEG windows; the flight corridor launches automatically on lock (or manually via `Space` / Left Pinch).

### 4.6. Fair Play Mechanics: Impact Progress Freeze & Anti-Idling Defense
To guarantee objective cognitive assessment and prevent exploit behaviors:
* **Impact Progress Freeze (`0.4s` Window):**
  * Upon obstacle collision (`onHit`), the progress bar freezes immediately at its current value without advancing.
  * A strict `0.4`-second freeze window (`hitFreezeDuration = 0.4`) immediately begins, blocking both continuous progress trickling (`tick`) and `onAvoided` neuro point/progress rewards from nearby cluster obstacles passing close to the collision moment.
* **Anti-Idling & Stationary Targeting (Prohibiting Lazy Play):**
  * **Stationary Detection:** If the ship remains idle in any corridor position (center or elsewhere) without movement input or meaningful displacement for $\ge 1.0$ second, `isStationary` engages and blocks all passive point accumulation and progress trickling.
  * **Direct Coordinate Targeting:** While stationary, asteroid spawn cooldowns are accelerated ($\le 0.65$s initial clamp, $\le 0.75$s subsequent cap) and oncoming obstacles are spawned directly on the ship's $(X_{ship}, Y_{ship})$ coordinates to compel active spatial dodging. Movement input immediately clears the stationary state and resumes normal play.

### 4.7. Meta Quest 3 True-VR, Calm 24-Level Pacing & Hand-Tracking Architecture (`quest3-compatible-true-vr`)
* **Immersive 360° Scene & Cabins:** True 360° spherical cosmos (all 8 octants), 360° surround distractors (including spacecraft and meteors) outside the expanded `9.2 × 5.0` VR corridor, ship-specific enclosed 360° cabins (`#vr-cabin-spec-1/2/3`, toggleable to minimal), aft persistence for passed asteroids/distractors, and a 360° low-attention mist sphere.
* **Calm Workflow Settings (`js/game/workflow-settings.js`):** 24 gentle levels, 5 default hull hits (non-punitive Continue vs. Restart on hull depletion), configurable pacing/cooldowns/anti-overlap event gap, and **EEG Baseline Calibration** mode (60 clean windows / manual finish, `isEegCalibrationFinished()` hook).
* **Controllers-First + Accurate Hand Gestures (`js/vr/xr-input.js`):** Touch Plus controllers remain default (thumbsticks, haptics, raycaster menus, left-hand judge presets, right-hand session controls). When controllers are absent (ignoring gaze/profileless sources) or forced, dedicated `#left-hand-ray` / `#right-hand-ray` entities track WebXR `targetRaySpace` (with `thumb-tip`/`index-finger-tip` joint-midpoint fallback), paired with pinch beads, cursor rings, and a smoothed rig-local virtual air-joystick with `2.0–3.6 cm` pinch hysteresis and a 3D ring+knob visual.

### 4.8. Muse 2 Live EEG & Recorded Replay Workflow (`quest3-muse2`)
* **Live Acquisition Scope:** `muselsl` (Windows Bluetooth/LSL, 256 Hz: `TP9`, `AF7`, `AF8`, `TP10`) → `eeg/live_game.py` → `eeg/preprocessing_v3.py` (causal 50 Hz notch + 1–45 Hz bandpass + adaptive median/MAD artifact screening) → `eeg/extract_parameters.py` (Welch PSD over `AF7`/`AF8`, 60-window median/MAD baseline) → `attention` and `cognitiveLoad` (`[0, 1]`). `relaxation`, `fatigue`, and `distractionLevel` remain game-controlled.
* **HTTPS Sharing for Meta Quest 3:** Because `localhost` on Quest 3 points to the headset itself, WebXR requires `https://`, and GitHub Pages blocks plain `http://` mixed content, port `8001` is shared over HTTPS using **Tailscale Funnel** (`--allow-host .ts.net --allow-origin https://tgsina.github.io`, permanent URL on port `443`) or **Cloudflare Quick Tunnel** (`--quest-tunnel` + `cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001`, port `7844`).
* **Top-of-Page UI, 60-Window VR Calibration & Fallback:** The **MUSE 2 LIVE EEG** card sits at the top of the setup page above ship/environment selection. Connecting a live stream auto-selects **EEG Baseline Calibration**, allowing the player to enter obstacle-free 360° Space VR while the **60 clean windows** progress bar and `AF7`/`AF8` contact hints update live in both 2D and VR HUDs; the asteroid corridor begins automatically on baseline lock. Includes **Continue without EEG** instant simulator fallback, 2 s dropout hold, and offline `.jsonl` replay.
