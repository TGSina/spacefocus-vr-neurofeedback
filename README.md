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
| **Mental Fatigue** (`0.0 - 1.0`) | Error Accumulation | **Autopilot Safe Dock:** High fatigue ($\ge 0.80$) or consecutive hits trigger a **12-second non-punitive recovery phase** (autopilot, guided breathing pacer, 1 hull repair). |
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
> **Default is OFF:** Enable the **Judge Shortcuts Toggle** in the pre-flight menu (Section 4) or click the toggle inside the Judge HUD at any time.

#### Parameter Stepping ($\pm 0.10$ Step Size, Clamped 0.00 – 1.00):
- **Keys `1` to `5`:** Decrease parameter by `0.10`
- **`Shift` + Keys `1` to `5`:** Increase parameter by `0.10`
  - `1`: Attention | `2`: Relaxation | `3`: Workload | `4`: Fatigue | `5`: Distraction
- **`+` / `-` (or `[` / `]`):** Step the active/last modified parameter $\pm 0.10$

#### Quick Test Presets (1-Click Evaluation Scenarios):
- **`Z` (or `F1`):** **⚡ Deep Flow (2x)** — High attention (0.85) & relaxation (0.75) $\rightarrow$ Agile flight + 2x multiplier.
- **`X` (or `F2`):** **💤 Low Attention** — Low attention (0.25) $\rightarrow$ Sluggish controls + cockpit fog.
- **`C` (or `F3`):** **🛑 Trigger Safe Dock** — Critical fatigue (0.85) $\rightarrow$ 12s restorative autopilot cruise.
- **`V` (or `F4`):** **💥 Distractor Storm** — High distraction (0.85) $\rightarrow$ Peripheral storm + Shield Wave trigger.
- **`B` (or `F5`):** **RESET ALL SIGNALS** — Restores all 5 parameters to standard defaults.

---

## Meta Quest 3 WebXR Controls (Controllers & Automatic Hand Gestures)

### Input Source Priority (Safe Controllers-First Design)
* **Touch Plus Controllers (Default):** Controllers are always prioritized whenever connected (`Quest 3 Input Mode: Auto` in **Game Workflow Settings**).
* **Automatic Hand Gesture Fallback:** If you enter WebXR VR with **no controllers active/found** (e.g., controllers asleep on a desk) or select **Force Hand Gestures** in **Game Workflow Settings** on the setup screen, hand tracking (`hand-tracking-controls`) activates automatically. Waking up a controller switches back to controllers seamlessly.

### How to Use Hand Gestures
| Gesture | Active State | Action |
|---|---|---|
| **Point Hand Ray + Pinch (Index + Thumb Tap)** | Menu / Paused / Breach / Completed | Select Ships, Cosmic Themes, Companions, 1st/3rd View, Calibration Mode, Begin/Resume/Restart, or adjust Paused **Judge Neuro-Simulation** `±0.1` / Preset chips |
| **Right Hand: Hold Pinch + Move Hand** | Active Flight / Warmup | **Virtual Air-Joystick** steering (up/down/left/right around the initial pinch point relative to cockpit; release pinch to center) |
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
| [index.html](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/index.html) | Entry / Scene | A-Frame 3D WebXR scene, pre-flight selection modal, and Judge Simulation HUD |
| [style.css](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/style.css) | Styling | Sci-fi HUD styling, glassmorphism, banners, and peripheral overlays |
| [js/neuro/signal-acquisition.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/neuro/signal-acquisition.js) | `neuro` (EEG) | Raw cognitive signals store, simulator presets, fatigue tracking & external EEG stream API |
| [js/neuro/neuro-effects.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/neuro/neuro-effects.js) | `neuro` (EEG) | Closed-loop EEG-to-gameplay directives (agility, fog, 2x flow, workload scaling, impulse Shield Wave) |
| [js/neuro/neuro-panel.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/neuro/neuro-panel.js) | `neuro` (EEG) | Judge Simulation HUD controls, diagnostic readouts, presets, and keyboard shortcuts |
| [js/neuro/neurofeedback.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/neuro/neurofeedback.js) | `neuro` (Bridge) | Coordinator facade exposing unified directives (`step()`) and stream ingestion hooks |
| [js/vr/ship.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/ship.js) | `vr` (3D/XR) | Spaceship flight kinematics, 3 ship variants, 3D upgrades & autopilot cruise |
| [js/vr/cockpit-fx.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/cockpit-fx.js) | `vr` (3D/XR) | 3D cockpit companion animations, thruster plasma flames, Safe Dock & Shield Wave 3D FX |
| [js/vr/asteroids.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/asteroids.js) | `vr` (3D/XR) | Procedural 3D obstacle field, full-corridor distribution, and anti-camping/idling targeting |
| [js/vr/distractors.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/distractors.js) | `vr` (3D/XR) | Peripheral 3D distractors (comets, buoys, shards) & corridor exclusion enforcement |
| [js/vr/environment.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/environment.js) | `vr` (3D/XR) | 3 cosmic themes (Deep Cosmos, Crimson Expanse, Amethyst Void) & Solar-System planets |
| [js/vr/audio.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/vr/audio.js) | `vr` (3D/XR) | Procedural Web Audio API sound synthesis (pentatonic chimes, 432 Hz breathing chords) |
| [js/game/ui-hud.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/game/ui-hud.js) | `game` (UI) | 2D HUD metrics, pre-flight cards, warmup/recovery/upgrade banners, and fog overlay |
| [js/game/game.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/game/game.js) | `game` (Core) | Thin A-Frame orchestrator connecting `neuro` directives to `vr` & `ui-hud` |
| [tools/test_improvements.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/tools/test_improvements.js) | Tests | Automated regression & integration test suite (10 comprehensive test suites) |

---

## Automated Verification

Run the automated test suite with Node.js:
```bash
node tools/test_improvements.js
```
Verifies anti-camping defense, 3 ship variants, modular upgrades, celestial environments, 4-level gift spacing, judge shortcuts, mode overlap elimination, 8-second Getting Familiar warmup mode, 0.4s hit freeze, anti-idling stationary targeting, and the modular EEG/VR architecture contract.

---

## EEG Hardware Setup Guides

* [EEG_ARCHITECTURE_INTEGRATION.md](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/EEG_ARCHITECTURE_INTEGRATION.md) — Subsystem isolation overview & `SignalAcquisition` streaming API (`setSignalProvider` / `ingestExternalSignals`).
* [EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md) — Step-by-step developer guides for **Muse 2.0** (Web Bluetooth `muse-js` / BrainFlow) and **Emotiv Insight 1.0** (Cortex API WebSocket `wss://localhost:6868`).
