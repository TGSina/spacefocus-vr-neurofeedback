# Space Focus — Stage 3+ (Gamified WebXR Neurofeedback for ADHD)

Third-person WebXR/A-Frame browser simulation developed for the **DidAfza & Amirkabir University of Technology Virtual Reality Neurofeedback Challenge**.

Designed specifically for ADHD cognitive rehabilitation, this prototype maps 5 core simulated neuro-cognitive parameters in real-time to flight dynamics, adaptive obstacle density, restorative recovery modes, and a multi-layered gamified reward system. **No physical VR headset or EEG hardware is required** — all neurofeedback loops are fully interactive and evaluable in standard desktop browsers via the integrated 2D Judge Simulation HUD.

---

## Quick Start (Run on Windows)

1. Open a terminal in this project directory (`SpaceNeurofeedback_Stage3`).
2. Start a local HTTP server:
   ```powershell
   python -m http.server 8000
   ```
   *(or `py -m http.server 8000`)*
3. Navigate to **http://localhost:8000** in Chrome, Edge, or Firefox.
4. Click **BEGIN FLIGHT** to engage the simulation.
5. Use the **Judge Neuro-Simulation Panel** on the right to manipulate cognitive variables in real-time.

---

## International Keyboard Controls

Layout-independent controls using `KeyboardEvent.code` (supports English, Persian, and all standard layouts):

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
   - Harmonic blue plasma engine flames and melodic dodge chimes generated procedurally via the Web Audio API.
2. **Cumulative Progression (Leveling & Companion Pet):**
   - Level progression bar fills with each avoided obstacle and survival milestone (accelerated by the 2x Relaxation multiplier).
   - **Level 5 Milestone:** Unlocks the **3D Astronaut Companion Pet** in the ship's cockpit, fostering emotional engagement and continuity across therapy sessions.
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

- `index.html` — A-Frame 3D WebXR scene, 2D Judge Simulation HUD, progression bar, and 2D peripheral noise overlay.
- `style.css` — Sci-fi HUD aesthetics, dynamic cockpit fog, corner radar/scanlines, breathing pacer, and slider accents.
- `js/ship.js` — Physical keyboard mapping, attention-mapped agility/inertia, and autopilot smooth cruise.
- `js/asteroids.js` — 3D procedural obstacle field, cluster spawns, workload scaling, and shield wave disintegration.
- `js/distractors.js` — Peripheral 3D distractors (Comets, Buoys, Shards), corridor exclusion enforcement, and 2D noise management.
- `js/audio.js` — Zero-dependency Web Audio API procedural sound engine (chimes, sweeps, breathing chords, alerts).
- `js/environment.js` — Multi-layered parallax starfields and procedural celestial nebulas.
- `js/neurofeedback.js` — 5-variable cognitive signal engine, high-contrast modifiers, presets, and diagnostic outputs.
- `js/game.js` — Central state machine, Level progression, Safe Dock sequence, and unified Shield Wave execution.
