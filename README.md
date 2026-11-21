# Space Focus — Stage 3+ (Gamified WebXR Neurofeedback for ADHD)

Third-person WebXR/A-Frame browser simulation developed for the **DidAfza & Amirkabir University of Technology Virtual Reality Neurofeedback Challenge**.

Designed specifically for ADHD cognitive rehabilitation, this prototype maps 5 core simulated neuro-cognitive parameters in real-time to flight dynamics, adaptive obstacle density, restorative recovery modes, and a multi-layered gamified reward system. **No physical VR headset or EEG hardware is required** — all neurofeedback loops are fully interactive and evaluable in standard desktop browsers via the integrated 2D Judge Simulation HUD.

---

## What's New in Stage 3+

1. **Pre-Flight Configuration & Selection Panel:**
   - **3 Distinct Spaceship Models:**
     - 🚀 **Aegis Interceptor:** Sleek tactical scout with agile delta wings and dual canards (high agility build).
     - 🛸 **Vanguard Cruiser:** Heavy armored explorer with hexagonal bulkhead and reinforced stabilizers (armor build).
     - ⚡ **Solaris Phantom:** Futuristic radiant neon-pink stealth dart with quantum rose blades and tri-vector thrust (high-contrast precision build).
   - **3 Solar-System Style Cosmic Environments (Blue, Red, and Black/Purple — Distinct Shapes, Sizes & Positions):**
     - 🌌 **Deep Cosmos (Blue):** Cobalt void (`#020514`), cool white & blue stars, faint sapphire/indigo nebulae. Features an upper-left **Neptune Ice Giant** ($r=13.5$), bottom-left **Europa Ice Moon** ($r=4.2$), center-right **Ringed Azure Planet** ($r=8.0$, ring $r=14.5$), and top-right **Blue-White Star** ($r=3.2$).
     - 🪐 **Crimson Expanse (Red):** Warm deep mahogany void (`#0e0407`), golden amber & crimson stars, subtle rose/copper nebulae. Features a dominant center-right **Massive Banded Jupiter Giant** ($r=16.0$ with wide equatorial dust ring $r=24.5$), bottom-left **Mars Rust Planet** ($r=7.5$), top-mid **Volcanic Moon Io** ($r=3.8$), and far top-left **Solar Red Dwarf** ($r=2.8$).
     - ✨ **Amethyst Void (Black & Purple):** Pitch black void (`#05010a`) with royal violet nebulae and electric purple stars. Features a majestic low-left **Saturn-style Giant** ($r=11.0$) with **Double Concentric Rings** ($r=17.0$ & $r=22.2$), high-right **Dark Obsidian Eclipse Planet** ($r=9.2$), top-mid **Lavender Moonlet** ($r=3.0$), and far bottom-right **Charcoal Shadow Satellite** ($r=4.6$).
   - **Cockpit Companion System:**
     - 🚫 **Solo Flight:** Clean minimalist cockpit with zero distractions.
     - 🐱 **Astro-Cat (Whiskers):** Floating robotic feline companion with visor, collar, and bobbing animation.
     - 🤖 **Cyber-Drone (Orby):** Aero-stabilized floating cyclops scan eye with gyro wings and pulse ring.
   - **Live 3D Preview:** Selecting any ship, space, or pet in the panel updates the 3D scene in real-time before launch.

2. **Modular 3-Part Ship Upgrades & Random Mid-Session Gifts:**
   - Each spaceship features 3 dedicated 3D visual upgrades:
     - **Wings:** High-Agility Swept Aerofoils / Kinetic Stabilizers / Quantum Blade Rails (+agility & steering responsiveness).
     - **Engine:** Overdrive Afterburner Nozzles / Fusion Manifold / Dark-Matter Ion Plumes (+thrust flare & acceleration).
     - **Shield / Hull:** Nano Deflector Armor / Reactive Hex Bulkheads / Prismatic Refraction Crest (+hull reinforcement).
   - **Random Mid-Session Gifts:** On level-up milestones, the system randomly awards 1 of 4 mid-session gifts:
     1. Wing Upgrade
     2. Engine Upgrade
     3. Shield/Hull Armor Upgrade
     4. Cockpit Companion (unlocks pet if flying solo, or energizes active pet with a glowing harmonic aura).
   - Supported by an animated celebratory toast banner, audio fanfare, and real-time HUD status chips (`WINGS`, `ENGINE`, `HULL`, `COMPANION`).

3. **Full-Corridor Spawning & Top-Left Corner Bug Fix:**
   - Fixed the issue where parking in the top-left corner avoided all obstacles.
   - Obstacles now fully span the entire flight corridor: $X \in [-6.8, +6.8]$ and $Y \in [-3.6, +3.6]$.
   - Integrated **Anti-Camping Sector Defense:** If a player lingers in extreme corners or outer edges (such as top-left), obstacles actively target and traverse that sector to maintain continuous focus engagement.

---

## Quick Start (Run on Windows)

1. Open a terminal in this project directory (`SpaceNeurofeedback_Stage3`).
2. Start a local HTTP server:
   ```powershell
   python -m http.server 8000
   ```
   *(or `py -m http.server 8000`)*
3. Navigate to **http://localhost:8000** in Chrome, Edge, or Firefox.
4. Select your **Spaceship**, **Cosmic Environment**, and **Cockpit Companion** in the Mission Setup panel.
5. Click **BEGIN FLIGHT** to engage the simulation.
6. Use the **Judge Neuro-Simulation Panel** on the right to manipulate cognitive variables in real-time.

---

## International Keyboard Controls

Layout-independent controls using `KeyboardEvent.code` (supports English, Persian, and all standard layouts):

### 1. Main Flight Gameplay Controls

| Physical Keys | Action |
|---|---|
| **W / A / S / D** | Steer Up / Left / Down / Right |
| **Arrow Keys (↑ ← ↓ →)** | Steer Up / Left / Down / Right |
| **P** | Pause / Resume simulation |
| **R** | Restart simulation immediately |
| **Enter** | Start / Resume flight from overlay |
| **Audio Toggle (HUD)** | Toggle sound synthesizer (Mute / Unmute) |

*Note: The **LAST KEY** HUD indicator at the bottom confirms real-time key capture.*

---

### 2. Judge & Evaluator Keyboard Shortkeys (Live Tuning & Presets)

To streamline live evaluation, demonstrations, and test repeatability during competition review, the simulation includes dedicated keyboard shortcuts for cognitive parameter adjustments and preset triggers.

> [!IMPORTANT]
> **Safety Default is OFF:** In the Mission Setup panel (Section 4), a dedicated toggle controls whether these shortcuts are active. It is set to **OFF by default** to avoid accidental modifications during standard player flight. When enabled, a glowing `ACTIVE` indicator and shortcut hints appear in the bottom HUD bar and throughout the Judge Simulation panel. It can also be toggled live inside the `#neuro-panel` at any time without pausing flight.

#### Parameter Adjustment Keys (±0.10 Step Size, Clamped [0.00 – 1.00]):
Hold `Shift` to increase (+0.10) or press key normally without Shift to decrease (-0.10):

| Key Binding | Parameter | Effect on Simulation |
|---|---|---|
| **1** / **Shift + 1** (or Numpad 1) | **1. Attention** (θ/β Ratio) | Adjusts steering agility (35%–135%), control inertia & cockpit fog |
| **2** / **Shift + 2** (or Numpad 2) | **2. Relaxation** (SMR Power) | Steps towards or away from the `≥ 0.60` 2.0x Flow Multiplier |
| **3** / **Shift + 3** (or Numpad 3) | **3. Cognitive Workload** | Scales obstacle velocity, density and cluster belts |
| **4** / **Shift + 4** (or Numpad 4) | **4. Mental Fatigue** | Simulates cognitive strain; `≥ 0.80` triggers Autopilot Safe Dock |
| **5** / **Shift + 5** (or Numpad 5) | **5. Distraction Level** | Scales peripheral comets, buoys & shards; tests Shield Wave unlock |
| **+** / **=** or **]** (Numpad +) | **Step Active Param (+0.10)** | Increments the currently focused / last modified parameter |
| **-** / **_** or **[** (Numpad -) | **Step Active Param (-0.10)** | Decrements the currently focused / last modified parameter |

#### Judge Quick Test Presets & Reset Keys:

| Key Binding | Preset Scenario | Evaluation Purpose |
|---|---|---|
| **Z** (or **F1**) | **⚡ Deep Flow (2x)** | Sets Attention 0.85 & Relaxation 0.75 $\rightarrow$ Agile steering + 2x progress speed |
| **X** (or **F2**) | **💤 Low Attention** | Sets Attention 0.25 $\rightarrow$ Sluggish steering inertia + milky cockpit fog |
| **C** (or **F3**) | **🛑 Trigger Safe Dock** | Sets Fatigue 0.85 $\rightarrow$ Instant 12-second restorative Autopilot recovery |
| **V** (or **F4**) | **💥 Distractor Storm** | Sets Distraction 0.85 & Attention 0.80 $\rightarrow$ Peripheral storm + Shield Wave (+15%) |
| **B** (or **F5** / **`**) | **RESET ALL SIGNALS** | Restores all 5 neuro-cognitive variables to default baseline values |

**Zero Conflict Guarantee:** None of keys `1-5`, `+`, `-`, `[`, `]`, `Z`, `X`, `C`, `V`, `B` conflict with the primary flight steering (`WASD`, Arrow keys), Pause (`P`), Restart (`R`), or Launch (`Enter`). Visual pulse highlights confirm triggered shortcuts in real-time.

---

## Strict Spatial Hierarchy & Visual Contrast (ADHD Protocol)

To eliminate visual ambiguity and prevent false affordances (e.g., players mistaking distractors for collectible rings), the environment enforces a strict spatial and visual separation:

1. **Center Flight Corridor (Strict Exclusion Zone: $|X| \le 9.5$, $|Y| \le 4.8$):**
   - Strictly reserved for solid, physical, matte-textured rocky **Asteroids** (the active dodging task).
   - Distractors are mathematically barred from spawning or traveling through this zone.
2. **Peripheral Visual Field (Outer Margins: $|X| \ge 11.0$ or $|Y| \ge 5.4$):**
   - Reserved exclusively for non-collidable, eye-catching, semi-transparent neon **Visual Distractors** designed to test peripheral gaze resistance.
   - Screen-edge 2D HUD clutter (brackets, scanlines, radar pings) strictly hugs the outer 12–15% borders, leaving the **center 70% of the screen 100% crystal clear**.

---

## Judge Simulation HUD (5 Cognitive Parameters)

The 2D overlay panel enables judges and clinicians to test every neurofeedback loop dynamically:

1. **Attention ($\theta/\beta$ Ratio Proxy) [0.00 – 1.00]:**
   - **Agility & Responsiveness:** Direct mapping to lateral steering speed (35% to 135%) and control inertia. At low attention, steering becomes sluggish and delayed, making obstacle dodges difficult.
   - **Cockpit Fog:** Attention below 0.50 produces dynamic cockpit fog/blur, which clears instantly into crystal clarity as focus is restored.
   - **Thruster Color:** Continuous visual feedback turns the engine plasma flame from dull amber (distracted) to vibrant harmonic cyan blue (focused).

2. **Relaxation (SMR Power / Low-Beta Proxy) [0.00 – 1.00]:**
   - **2.0x Flow Multiplier:** When Relaxation threshold is met ($\ge 0.60$ with baseline attention), the cumulative reward bar receives a **2.0x progress progression multiplier**, rewarding calm focus without muscular hyper-tension.

3. **Cognitive Workload [0.00 – 1.00]:**
   - **High-Contrast Dynamic Density:** Scales asteroid velocity and spawn intervals (from a spacious 2.4s cruise down to a rapid-fire 0.4s).
   - **Cluster Spawns:** At workload $\ge 0.50$, asteroids spawn in multi-lane clusters (2 to 3 simultaneous obstacles), forming a dense asteroid belt requiring active spatial navigation.

4. **Mental Fatigue (Error Rate Tracking) [0.00 – 1.00]:**
   - **Autopilot / Safe Dock:** Tracks consecutive collisions and prolonged cognitive strain. When fatigue reaches critical levels ($\ge 0.80$) or upon consecutive impacts, the system triggers a **12-second non-punitive Safe Dock phase**:
     - Ship enters automated cruise with a protective spherical forcefield.
     - Restores 1 hull point (restorative care).
     - HUD displays a guided breathing pacer (`BREATHE IN... BREATHE OUT...`).
     - Soothing harmonic audio plays while obstacles are safely bypassed.

5. **Distraction Level (Impulse Control Challenge) [0.00 – 1.00]:**
   - **3 Distinct Peripheral Distractor Types:**
     - *Type A – Passing Neon Comets:* Semi-transparent glowing streaks (cyan, magenta, lime) racing past outer margins ($v_z = 28 - 44$).
     - *Type B – Flashing Signal Buoys:* Metallic beacons with rotating holographic halo rings and blinking warning lights bobbing in far margins.
     - *Type C – Holographic Noise Shards:* Drifting, spinning wireframe polygons with subtle position micro-jitter.
   - **Screen-Edge 2D Noise:** Subtle corner scanlines and radar ping arcs scale in intensity with distraction level.
   - **Shield Wave Reward:** Sustaining high attention ($\ge 0.70$) during distraction fires an expanding 3D **Shield Wave** that:
     1. Vaporizes all incoming obstacles in front of the ship.
     2. Disperses and dissolves all active 3D peripheral distractors outwards.
     3. Instantly clears the 2D screen-edge interference overlay (restoring calm).
     4. Grants an instant **+15% progress boost** to the level bar.

---

## Multi-Layered Gamified Reward System

1. **Continuous Reward (In-Game Visuals):**
   - Harmonic plasma engine flames and melodic dodge chimes generated procedurally via the Web Audio API.
2. **Cumulative Progression (Leveling & Companion Pet):**
   - Level progression bar fills with each avoided obstacle and survival milestone (accelerated by the 2x Relaxation multiplier).
   - **Random Mid-Session Upgrades:** Leveling up awards unearned ship upgrades (Wings, Engine, Shield) or Companion activation/energization.
3. **End-of-Session Customization:**
   - Summary statistics (asteroids avoided, neuro points, levels achieved) without disruptive mid-run popups.

---

## Judge 1-Click Test Presets

For rapid evaluation, the panel includes 4 one-click scenario presets:
- **⚡ Deep Flow (2x):** Sets Attention 0.85 & Relaxation 0.75 $\rightarrow$ Demonstrates agile steering & 2x reward bar progression.
- **💤 Low Attention:** Sets Attention 0.25 $\rightarrow$ Demonstrates sluggish steering inertia and milky cockpit fog.
- **🛑 Trigger Safe Dock:** Sets Fatigue 0.85 $\rightarrow$ Instantly demonstrates the restorative Autopilot / Safe Dock recovery sequence.
- **💥 Distractor Storm:** Sets Distraction 0.85 & Attention 0.80 $\rightarrow$ Triggers peripheral distractors & 2D noise, followed by the field-clearing **Shield Wave (+15% boost)** upon maintaining focus.

---

## File Architecture

- `index.html` — A-Frame 3D WebXR scene, Pre-flight Selection Panel (Ships, Cosmic Spaces, Companions, Judge Shortkeys toggle), 2D Judge Simulation HUD, progression bar, upgrade chips, and 2D peripheral noise overlay.
- `style.css` — Sci-fi HUD aesthetics, dynamic cockpit fog, corner radar/scanlines, breathing pacer, selection card grids, switch sliders, shortcut pills, upgrade toast banner, and slider accents.
- `js/ship.js` — Physical keyboard mapping, 3 ship variants, 3-part modular upgrades, attention-mapped agility/inertia, and autopilot smooth cruise.
- `js/asteroids.js` — 3D procedural obstacle field, full-corridor distribution, cluster spawns, anti-camping sector targeting, and shield wave disintegration.
- `js/distractors.js` — Peripheral 3D distractors (Comets, Buoys, Shards), corridor exclusion enforcement, and 2D noise management.
- `js/audio.js` — Zero-dependency Web Audio API procedural sound engine (chimes, sweeps, breathing chords, level up, upgrade fanfares).
- `js/environment.js` — 3 ADHD-optimized cosmic environments (Deep Cosmos, Crimson Expanse, Amethyst Void), multi-layered parallax starfields, and procedural Solar-System style planets.
- `js/neurofeedback.js` — 5-variable cognitive signal engine, high-contrast modifiers, parameter adjustment method (`adjustParameter`), presets, and diagnostic outputs.
- `js/game.js` — Central state machine, Pre-flight selection manager, Judge shortkeys coordinator (`handleJudgeShortcut`), random mid-session gift dispenser, Level progression, Safe Dock sequence, and unified Shield Wave execution.
- `tools/test_improvements.js` — Automated regression and integration test suite covering anti-camping, ship variants & upgrades, celestial environments, mid-session gifts, and judge keyboard shortkeys.
