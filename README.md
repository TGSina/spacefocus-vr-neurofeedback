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

## File Architecture

| File | Purpose |
|---|---|
| [index.html](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/index.html) | A-Frame 3D WebXR scene, pre-flight selection modal, and 2D Judge Simulation HUD |
| [style.css](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/style.css) | Sci-fi HUD styling, responsive glassmorphism, banners, and peripheral overlays |
| [js/game.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/game.js) | Main state machine, warmup manager, upgrade dispenser, and banner coordination |
| [js/ship.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/ship.js) | Spaceship flight kinematics, attention-scaled agility/inertia, 3 ship variants & 3D upgrades |
| [js/neurofeedback.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/neurofeedback.js) | 5-variable cognitive signal engine, adaptive workload modifiers, presets, and diagnostics |
| [js/asteroids.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/asteroids.js) | Procedural 3D obstacle field, full-corridor distribution, and anti-camping sector targeting |
| [js/distractors.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/distractors.js) | Peripheral 3D distractors (comets, buoys, shards) and 2D HUD interference management |
| [js/environment.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/environment.js) | 3 cosmic themes (Deep Cosmos, Crimson Expanse, Amethyst Void) and Solar-System planets |
| [js/audio.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/js/audio.js) | Procedural Web Audio API sound synthesis (pentatonic chimes, 432 Hz breathing chords) |
| [tools/test_improvements.js](file:///home/sina/ARVRContent/Projects/VRNeuroFeedback/SpaceShip/tools/test_improvements.js) | Automated regression & integration test suite (9 comprehensive test suites) |

---

## Automated Verification

Run the automated test suite with Node.js:
```bash
node tools/test_improvements.js
```
Verifies anti-camping defense, 3 ship variants, modular upgrades, celestial environments, 4-level gift spacing, judge shortcuts, mode overlap elimination, 8-second Getting Familiar warmup mode, 0.4s hit freeze, and anti-idling stationary targeting.
