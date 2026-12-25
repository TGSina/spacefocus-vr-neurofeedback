# Comprehensive Scientific & Technical Design Report: Space Focus WebXR Neurofeedback
## DidAfza & Amirkabir University of Technology Virtual Reality Neurofeedback Challenge
### Interactive VR-BCI Cognitive Scenario Design

---

## 1. Challenge Overview & Problem Statement

Attention-Deficit/Hyperactivity Disorder (ADHD) is among the most pervasive neurodevelopmental conditions worldwide, characterized by persistent deficits in sustained attention, executive behavioral inhibition, and impulse control [1].

### Limitations of Conventional Neurofeedback Systems
Traditional Electroencephalographic (EEG) neurofeedback operates via operant conditioning to train self-regulation of target neural frequency bands, offering a non-pharmacological, evidence-based intervention [2]. However, conventional clinical neurofeedback protocols suffer from severe delivery limitations:
1. **Monotonous 2D Visual Paradigms:** Classic tasks (e.g., controlling a 2D moving dot, bar, or minimalist cursor) quickly become repetitive and boring, failing to sustain attention in children with ADHD who exhibit atypical dopamine reward pathways.
2. **Mental Fatigue & High Dropout Rates:** Effective neurofeedback typically requires 30 to 40 intensive sessions. Monotony leads to cognitive fatigue, waning motivation, frustration, and therapy drop-out [3].
3. **Poor Transfer of Training:** Skills mastered in dull 2D lab environments transfer poorly to complex, stimulus-rich daily environments like classrooms or social settings.

### The Paradigm Shift of Virtual Reality (VR / WebXR)
Integrating Virtual Reality (VR) into neurofeedback (VR-BCI) transforms passive monitoring into an immersive, ecologically valid experience [4]. By embedding cognitive tasks within compelling 3D spatial environments, VR boosts psychological presence, enhances intrinsic motivation, and enables naturalistic sensory-motor integration without causing sensory overstimulation [5].

### Focus of the Challenge: Zero-Hardware Experience Engineering
In alignment with the challenge guidelines, **physical EEG acquisition devices and expensive VR headsets are not required**. Evaluation is centered strictly on therapeutic scenario design, clinical validity of the biocybernetic feedback loop, game design quality, and interactive web implementation. **Space Focus** is engineered to execute directly within any standard desktop browser via **A-Frame / WebXR**, allowing judges and clinicians to evaluate all cognitive variables, adaptive loops, and non-punitive mechanics in real time.

---

## 2. Project Title & Target Audience

* **Project Title:** Space Focus: Adaptive WebXR Biocybernetic Neurofeedback System for ADHD Cognitive Rehabilitation
* **Target Demographic:** Children aged 6 to 12 diagnosed with ADHD (Inattentive, Hyperactive-Impulsive, or Combined presentations). The modular design scales gracefully to adolescents and adults requiring attention conditioning.
* **Clinical & Design Justification:**
  1. **Intrinsic Fascination of Space Exploration:** The space navigation archetype leverages children's innate curiosity, inducing an immediate positive attentional bias without requiring extrinsic coercion [6].
  2. **Recruitment of Frontoparietal Attention Networks:** 3D collision-avoidance navigation requires spatial working memory, selective attention, and motor inhibition, directly engaging the prefrontal cortex (PFC) and frontostriatal circuits impaired in ADHD [1].
  3. **Seamless Biological Metaphors:** Space flight provides an intuitive vehicle for neurofeedback (e.g., focused mental calm powering thrusters, clearing cockpit fog, triggering forcefields, or initiating automated space-docking).

---

## 3. Storytelling Narrative & Virtual Environment

### 3.1. Narrative Arc & Atmospheric Storytelling
The child assumes the role of a *Cosmic Explorer* piloting an exploratory reconnaissance craft through uncharted sectors of the Solar System. The spaceship's propulsion and navigation systems are powered directly by the pilot's "calm, focused neural energy." When the pilot sustains attentive composure, the ship glides with agile responsiveness and vibrant plasma thrust; when attention slips, the cockpit fogs and steering inertia increases, intuitively signaling the need to re-engage focus.

### 3.2. Three Curated Solar-System Cosmic Environments
To avoid sensory overstimulation—a critical risk in ADHD therapy—the three virtual environments enforce strict sensory hygiene, featuring balanced starfield density and distinct color palettes:
1. **Deep Cosmos (Cobalt Blue):** Deep space void (`#020514`) with cool white and blue stars, subtle sapphire nebulae, an upper-left **Neptune Ice Giant** ($r=13.5$), bottom-left **Europa Ice Moon** ($r=4.2$), center-right **Single-Ringed Azure Planet** ($r=8.0$, ring $r=14.5$), and top-right distant white star.
2. **Crimson Expanse (Solar Red):** Warm Jovian atmosphere (`#0e0407`) featuring a dominant center-right **Banded Jupiter Giant** ($r=16.0$) with a wide equatorial dust ring ($r=24.5$), bottom-left **Mars Rust Planet** ($r=7.5$), top-center **Volcanic Moon Io** ($r=3.8$), and distant red dwarf.
3. **Amethyst Void (Black & Obsidian Purple):** Deep cosmic void (`#05010a`) with royal violet nebulas, a majestic **Saturn-Style Giant** ($r=11.0$) boasting **Double Concentric Rings** (inner purple ring $r=17.0$, outer magenta ring $r=22.2$), top-right **Dark Obsidian Eclipse Planet** ($r=9.2$), and lavender moonlets.

### 3.3. Three 3D Spaceship Models & Modular Upgrades
1. **Aegis Interceptor:** Sleek tactical scout with delta wings and cyan plasma thrusters (Agility/Scout Build).
2. **Vanguard Cruiser:** Heavy armored explorer with hexagonal bulkheads and emerald stabilizers (Armor Build).
3. **Solaris Phantom:** Futuristic needle-dart with radiant **Neon Hot Pink & Sakura Rose** quantum blades and tri-vector thrust, engineered specifically for high-contrast visibility against dark purple/black backgrounds.
* **3-Part Modular Visual Upgrades:** Aerodynamic Energy Wings (+agility), Multi-stage Overdrive Engine Nozzles (+thrust glow), and Nanocomposite Hull Armor (+structural resistance).

### 3.4. Cockpit AI Companion Assistants
Grounded in Self-Determination Theory's need for *Relatedness* [6], children can select a companion:
- **Astro-Cat (Whiskers):** A friendly floating holographic feline with an astronaut helmet, expressive ears, and gentle bobbing motion.
- **Cyber-Drone (Orby):** An aero-stabilized floating cyclops scan-eye with stabilizing wings and pulsing sensory rings.
- **Solo Flight:** A clean, minimalist cockpit for users requiring minimal visual stimuli.

### 3.5. Zero-Dependency Procedural Audio Engine
Synthesized entirely via the native **Web Audio API** without external audio assets:
- **Melodic Dodge Chimes:** Harmonic pentatonic synth notes triggered upon successful obstacle bypass.
- **Breathing Guide Chords:** Soothing 432 Hz sine waves pacing respiration during the restorative Safe Dock phase.
- **Non-Jarring Low-Frequency Tones:** Subtle tactile audio cues on obstacle proximity, replacing jarring buzzer sounds that provoke negative emotional reactions.

### 3.6. True 6DoF Immersive VR (Implemented on Meta Quest 3)
On `quest3-compatible-true-vr` and `quest3-muse2`, the experience transitions seamlessly into immersive WebXR on **Meta Quest 3**:
- The camera seats inside a **ship-specific enclosed 360° cockpit** (or toggleable minimal open-sky view), with a true 360° spherical cosmos and 360° surround distractors.
- A Hi-DPI upper diegetic 3D HUD displays telemetry, progress, and live EEG mode (`SIMULATOR` vs `LIVE EEG STREAM`), with raycaster-clickable Setup/Pause menus and a side-mounted Pause Judge Neuro panel.
- The companion pet sits inside the cockpit console for calming visual presence.
- Steering supports **Touch Plus thumbsticks** (default, with haptics), **WebXR hand-tracking pinch air-joystick** (automatic fallback via `targetRaySpace`/joint rays and live pinch hysteresis), and optional **head-tilt assist**.

---

## 4. Biocybernetic Feedback Loop Logic (EEG Signal Mapping)

Space Focus implements a closed-loop biocybernetic model [7] translating five core neuro-cognitive proxy variables into real-time gameplay dynamics:

```
[Simulated EEG Biomarkers / Judge HUD]
        │
        ├── Theta/Beta Ratio (Attention) ────► Steering Agility, Inertia, Plasma Hue, Fog Removal
        ├── SMR Power (Relaxation) ──────────► 2.0x Cumulative Progress Multiplier (≥ 0.60)
        ├── Cognitive Workload (Theta) ──────► Dynamic Asteroid Speed & Cluster Belt Density
        ├── Mental Fatigue (Error History) ──► 12s Restorative Autopilot Safe Dock (Zero Penalty)
        └── Peripheral Distractor Resistance ─► Shield Wave Full-Screen Purge (+15% Level Boost)
```

### 4.1. Comprehensive Neuro-Cognitive Mapping Table

| Cognitive Variable | EEG Physiological Marker | Value Range | In-Game Visual Modulation | In-Game Auditory Modulation | In-Game Mechanics & Dynamics |
|---|---|---|---|---|---|
| **1. Sustained Attention** | Frontal (Cz/Fz) $\theta/\beta$ Ratio reduction (decreased 4–8 Hz, elevated 13–30 Hz) [8] | 0.00 – 1.00 (Default: 0.70) | Clears milky cockpit fog completely; shifts thruster flame from dull amber to vibrant cyan plasma | Shifts engine white noise into a crisp, harmonic frequency tone | Adjusts lateral steering agility between 35% and 135%; eliminates control inertia/delay |
| **2. Mental Relaxation** | Sensorimotor Rhythm (SMR: 12–15 Hz) power elevation over C3/C4; suppressed High-Beta [9] | 0.00 – 1.00 (Default: 0.60) | Activates glowing green `×2.0 FLOW ACTIVE` HUD badge | Gentle harmonic drone layered under engine sound | Accelerates cumulative level progression bar at **2.0x speed** when $\ge 0.60$ with baseline attention |
| **3. Cognitive Workload** | Elevation in Frontal Midline Theta (Fmθ) & working memory task demand [10] | 0.00 – 1.00 (Default: 0.40) | Asteroid density and spawn cluster frequency (2 to 3 simultaneous obstacles) | Increases obstacle approach audio tempo | Scales spawn interval from 2.4s down to 0.4s; dynamically accelerates asteroid forward velocity |
| **4. Mental Fatigue** | Cumulative error rate coupled with steady rise in $\theta/\alpha$ ratio over time [11] | 0.00 – 1.00 (Default: 0.15) | Deploys spherical emerald forcefield; displays guided breathing pacer; diverts oncoming obstacles | Silences engine noise; plays soothing 432 Hz respiratory pacing chords | Triggers **12-second non-punitive Autopilot Safe Dock** upon consecutive hits or fatigue $\ge 0.80$; restores 1 hull unit |
| **5. Distraction Level** | Attentional capture by peripheral distractors; reduction in P300/ERP amplitude [12] | 0.00 – 1.00 (Default: 0.30) | Activates peripheral neon comets, flashing signal buoys, wireframe shards, and corner HUD noise | Intermittent spatialized audio pings in left/right stereo channels | Maintaining attention $\ge 0.70$ during distraction releases the **Shield Wave**, destroying obstacles & boosting level by +15% |

### 4.2. Spatial Zone Architecture & Visual Contrast Hygiene
To prevent visual ambiguity and eliminate false affordances (e.g., players confusing distractors with collectible rings):
- **Central Flight Corridor (Strict Exclusion Zone: $|X| \le 9.5$, $|Y| \le 4.8$):**
  100% reserved for solid, matte-textured rocky asteroids (the primary collision-avoidance task). **Distractors are strictly barred from entering this zone.**
- **Outer Peripheral Zones ($|X| \ge 11.0$ or $|Y| \ge 5.4$):**
  Reserved exclusively for non-collidable neon visual distractors testing peripheral gaze resistance.
- **Center 70% Screen Clarity:** 2D HUD clutter (brackets, scanlines, radar pings) strictly hugs the outer 15% screen border, ensuring the central 70% viewport remains crystal clear.

### 4.3. Judge HUD & Conflict-Free Keyboard Shortcuts System
The embedded simulation overlay features complete keyboard controls for rapid, objective evaluation:
- **Pre-Flight Toggle (Default: OFF):** Mission Setup Section 4 provides a safety switch (default OFF) to prevent unintended key triggers during normal play.
- **Live HUD Switch:** Mirrored in `#neuro-panel` with a live indicator (`OFF` / glowing cyan `ACTIVE`), allowing judges to toggle shortcuts during flight without pausing.
- **$\pm 0.10$ Parameter Stepping (Clamped $[0.00, 1.00]$):**
  - Keys <kbd>1</kbd> to <kbd>5</kbd>: Decrease parameter by $-0.10$.
  - <kbd>Shift</kbd> + Keys <kbd>1</kbd> to <kbd>5</kbd>: Increase parameter by $+0.10$.
  - Keys <kbd>+</kbd> / <kbd>=</kbd> or <kbd>]</kbd>: Step last active parameter $+0.10$.
  - Keys <kbd>-</kbd> / <kbd>_</kbd> or <kbd>[</kbd>: Step last active parameter $-0.10$.
- **Judge 1-Click Test Presets:**
  - <kbd>Z</kbd> (or <kbd>F1</kbd>): **⚡ Deep Flow (2x)** $\rightarrow$ Sets Attention 0.85 & Relaxation 0.75 (Agile steering + 2x progress).
  - <kbd>X</kbd> (or <kbd>F2</kbd>): **💤 Low Attention** $\rightarrow$ Sets Attention 0.25 (Sluggish steering + milky cockpit fog).
  - <kbd>C</kbd> (or <kbd>F3</kbd>): **🛑 Trigger Safe Dock** $\rightarrow$ Sets Fatigue 0.85 (Instantly engages 12s Autopilot recovery).
  - <kbd>V</kbd> (or <kbd>F4</kbd>): **💥 Distractor Storm** $\rightarrow$ Sets Distraction 0.85 & Attention 0.80 (Demonstrates Shield Wave purge).
  - <kbd>B</kbd> (or <kbd>F5</kbd>, <kbd>`</kbd>): **RESET ALL SIGNALS** $\rightarrow$ Restores all parameters to baseline.
- **Zero Conflict Guarantee:** Does not overlap with flight steering (<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, Arrow keys), Pause (<kbd>P</kbd>), Restart (<kbd>R</kbd>), or Launch (<kbd>Enter</kbd>).

---

## 5. Gamification Mechanics & Non-Punitive Design

### 5.1. Core Philosophy: Strictly Non-Punitive Rehabilitation
Traditional video games rely heavily on punitive mechanics (loss of lives, resetting progress, abrasive "Game Over" screens). In children with ADHD, punitive feedback triggers intense secondary anxiety, emotional dysregulation, and task abandonment [13].
**Space Focus enforces a strictly non-punitive paradigm:**
1. **No Failure State:** Collision with obstacles never terminates the session or deducts earned levels.
2. **Supportive Pacing over Punishment:** When attention falters, steering becomes gently sluggish and cockpit fog introduces a natural visual cue to refocus—guiding the child without penalties.
3. **Restorative Care over Eviction (Autopilot Safe Dock):** When fatigue reaches critical levels, the game does not penalize the child; instead, an automated forcefield deploys, obstacles are safely bypassed, and a soothing breathing pacer restores energy and hull integrity.

### 5.2. Three-Layered Reward Hierarchy

```
┌────────────────────────────────────────────────────────────────────────┐
│                   Multi-Layered Neuro-Reward Architecture               │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Continuous In-Game Feedback                                         │
│    - Harmonic cyan plasma engine flame flare                           │
│    - Melodic pentatonic dodge chimes on clean bypasses                  │
│    - Complete elimination of cockpit fog                               │
├────────────────────────────────────────────────────────────────────────┤
│ 2. Cumulative Progress & Milestones                                    │
│    - Level progression bar accelerated by the 2x SMR Flow Multiplier   │
│    - Random mid-session gifts spaced every 4 levels (Levels 5, 9, 13)  │
│    - Modular 3D ship upgrades (Delta Wings, Overdrive Engine, Hull)    │
│    - Energetic glowing companion pet aura rings                         │
├────────────────────────────────────────────────────────────────────────┤
│ 3. Impulse Control Breakthroughs                                       │
│    - Full-field Shield Wave energy blast                               │
│    - Disintegration of obstacles & dissolution of peripheral noise     │
│    - Instant +15% progress milestone boost                             │
└────────────────────────────────────────────────────────────────────────┘
```

### 5.3. Mid-Session Gift Spacing & Mode Overlap Elimination
To align with clinical neurofeedback and gamification best practices:
1. **4-Level Upgrade Spacing Rule:**
   - Rather than awarding gifts after every single level (which risks habituation and dopamine desensitization), the 4 random mid-session gifts (aerodynamic wings, overdrive engines, hull armor, companion aura) are strictly awarded **every 4 level upgrades (at Level 5, Level 9, Level 13, and Level 17)**. This provides meaningful, long-term milestone reinforcement.
2. **Mode Overlap Elimination & Safe Dock Isolation:**
   - **Absolute Safe Dock Isolation:** During the 12-second restorative Safe Dock cruise, point acquisition (`onAvoided`), progress accumulation (`addProgress`), and level ups (`levelUp`) are completely frozen. Manual keyboard steering inputs are locked out to prevent vector fighting with the cruise autopilot, and peripheral distractors are immediately suppressed and cleared.
   - **Mutual Exclusivity:** Shield Wave cannot trigger during Safe Dock, and triggering Safe Dock immediately terminates any in-progress Shield Wave and clears toast banners.
   - **Clean Preset Transitions:** Activating any other judge test preset (such as `distractor_storm` or `flow`) or issuing a signal reset cleanly exits Safe Dock without residual timers or visual clutter.
   - **Banner Coordinate Separation:** Upgrade toast notifications are positioned at `top: 195px`, eliminating all visual overlap with warning or recovery banners (`top: 120px` and `top: 130px`).

### 5.4. Workload vs. Fatigue: Preventing Cognitive Burnout
Drawing from Cognitive Load Theory [14]:
- **Cognitive Workload:** Reflects momentary task complexity. The system adapts dynamically, lowering asteroid velocity and spawn density if workload spikes, preventing cognitive overload.
- **Mental Fatigue:** Reflects cumulative neurological resource depletion over time. Monitored through rolling error frequency, fatigue triggers the 12-second restorative Safe Dock, preventing burnout and simulator fatigue.

### 5.5. Full-Corridor Spawning & Anti-Camping Sector Defense
To guarantee continuous attentional recruitment and eliminate passive avoidance behaviors (such as lingering or idling in peripheral corners), the obstacle spawning architecture is founded on two core principles:
1. **Full-Span Corridor Coverage:** Asteroids spawn uniformly across the entire playable corridor ($X \in [-6.8, +6.8]$ and $Y \in [-3.6, +3.6]$), ensuring zero safe havens or blind spots for evasion.
2. **Anti-Camping Sector Targeting:** If the spacecraft remains stationary in any outer sector or corner, the engine dynamically targets that exact coordinate for the next obstacle wave, compelling active spatial reorientation and immediate cognitive re-engagement.

### 5.6. Getting Familiar Mode (Initial Warmup & Free Movement)
To minimize anticipatory clinical anxiety and foster immediate self-efficacy and perceived competence:
* **8-Second Warmup Window (5 to 10s default):** Every new flight mission initiates in a dedicated "Getting Familiar" calibration mode.
* **Completely Free Maneuvering Without Obstacles:** Spawning of asteroids and peripheral distractors is entirely inhibited. The player can freely test movement keys (`WASD` / `Arrow Keys`), experience lateral steering responsiveness, feel viewport boundary clamps, and observe plasma flame color modulation without any collision hazard or score penalties.
* **Active Countdown & Instant Skip Option:** A glowing cyan banner displays the real-time countdown (`ASTEROID CORRIDOR IN: 8s`) with an optional `[Space] Skip` shortcut. When concluded, obstacles smoothly arrive from deep space and active flight commences.

---

## 6. Visual Concepts & In-Game Screenshot Views

This section provides dedicated image placeholders, visual compositions, and clinical rationales for each key interactive view. In Google Docs, simply insert each corresponding screenshot into its respective block:

---

### [IMAGE PLACEHOLDER 1: Mission Setup & Pre-Flight Calibration Panel]
> **Figure 1:** Pre-Flight Configuration Panel (Mission Setup & Calibration)  
> **Visual Composition:** High-tech glassmorphism modal with neon cyan borders featuring 3 spaceship selection cards (Aegis Interceptor, Vanguard Cruiser, Solaris Phantom), 3 Solar-System cosmic space cards (Deep Cosmos, Crimson Expanse, Amethyst Void), 3 companion cards (Solo, Astro-Cat, Cyber-Drone), and Section 4 Judge Shortcuts Toggle switch. The chosen spacecraft and celestial planets render live in 3D in the background.  
> **Clinical & Design Rationale:** Grounded in Self-Determination Theory (Autonomy), pre-flight agency reduces baseline clinical anxiety and fosters active engagement before treatment initiation.

---

### [IMAGE PLACEHOLDER 2: Peak Attention & Deep Flow State (2.0x Multiplier)]
> **Figure 2:** Continuous Reinforcement during Optimal Attention and Relaxation (Attention: 0.85, Relaxation: 0.75)  
> **Visual Composition:** Spacecraft centered in the flight corridor with elongated dual cyan plasma plumes. Cockpit glass is 100% crystal clear. Top HUD highlights `×2.0 FLOW ACTIVE` in neon mint-green alongside `STEERING AGILITY: 105% (Agile)`.  
> **Clinical & Design Rationale:** Provides immediate continuous reinforcement, conditioning the patient to sustain focused attention without muscular hypertension or anxiety.

---

### [IMAGE PLACEHOLDER 3: Non-Punitive Negative Visual Feedback (Cockpit Fog)]
> **Figure 3:** Perceptual Feedback during Attention Slips (Attention: 0.25)  
> **Visual Composition:** Cockpit windshield is obscured by a dense milky-white fog overlay. Thruster flames dim to dull amber. The Judge HUD displays `STEERING AGILITY: 56% (Sluggish)` in warning amber text.  
> **Clinical & Design Rationale:** Non-punitive guidance: no lives or points are deducted, and no sudden failure screen occurs. Perceptual fog serves as a natural biological cue prompting the child to refocus.

---

### [IMAGE PLACEHOLDER 4: Restorative Autopilot Safe Dock & Respiration Guide]
> **Figure 4:** Neurological Recovery and Respiratory Pacing during Severe Fatigue (Fatigue: 0.85)  
> **Visual Composition:** A protective spherical emerald forcefield envelops the craft, smoothly deflecting oncoming asteroids. Top HUD displays `AUTOPILOT: SAFE DOCK ACTIVE` with a countdown timer and animated breathing pacer (`BREATHE IN... BREATHE OUT...`).  
> **Clinical & Design Rationale:** Prevents cognitive burnout and simulator fatigue; provides a 12-second restorative respite and restores hull health while preserving continuous engagement.

---

### [IMAGE PLACEHOLDER 5: Impulse Control Challenge & Full-Field Shield Wave Blast]
> **Figure 5:** Reward for Resisting Peripheral Distractors (Distraction: 0.85, Attention: 0.80)  
> **Visual Composition:** Rapid neon magenta/cyan comets and flashing signal buoys streak through peripheral margins with 2D HUD scanlines. An expanding 3D spherical ripple (Shield Wave) blasts forward from the ship, vaporizing obstacles and clearing distractors with a +15% progress bonus.  
> **Clinical & Design Rationale:** Trains behavioral response inhibition (Barkley's model) by rewarding gaze maintenance on the primary flight path despite intense peripheral distractions.

---

### [IMAGE PLACEHOLDER 6: Mid-Session Upgrade Toast & Active AI Companion]
> **Figure 6:** Variable Reinforcement Schedule & Spacecraft Progression  
> **Visual Composition:** An animated green-gold toast banner announces `PLASMA WINGS INSTALLED - Focus & flow milestone rewarded`. Aerodynamic energy wings glow on the 3D ship, while the floating companion pet (Astro-Cat or Cyber-Drone) illuminates with an energized harmonic aura ring.  
> **Clinical & Design Rationale:** Leverages a variable ratio reinforcement schedule to stimulate sustained dopamine transmission, ensuring adherence across multi-week protocols.

---

## 7. Technical Compliance & Architecture (WebXR / A-Frame)

Built entirely using the Entity-Component-System (ECS) architecture in **A-Frame 1.8.0** (bundled locally under `js/vendor/` for offline reliability):
1. **Desktop, Android & Meta Quest 3 Readiness:** Runs in Chrome, Edge, Firefox, Android Chrome/Firefox (analog joystick + 360° single-stream sensor lock), and Meta Quest 3 Browser (Touch Plus controllers + automatic WebXR hand gestures).
2. **Modular Codebase (`quest3-muse2`):**
   - **Neurofeedback & EEG (`js/neuro/`):** [signal-acquisition.js](js/neuro/signal-acquisition.js), [neuro-effects.js](js/neuro/neuro-effects.js), [neuro-panel.js](js/neuro/neuro-panel.js), [live-eeg.js](js/neuro/live-eeg.js) (Muse 2 live HTTP client, 60-window calibration state snapshot & HTTPS tunnel URL guard), and [neurofeedback.js](js/neuro/neurofeedback.js) (`.jsonl` replay, live locks, `sourceMode` sync, stream hooks).
   - **Muse 2 Python Backend (`eeg/`):** [live_game.py](eeg/live_game.py) (loopback server + `--quest-tunnel` / `--allow-host` / `--allow-origin` CORS/Host support for **Tailscale Funnel** and **Cloudflare Tunnel**), [extract_parameters.py](eeg/extract_parameters.py) (Welch PSD + 60-window median/MAD baseline), [preprocessing_v3.py](eeg/preprocessing_v3.py) (causal notch/bandpass + adaptive artifact checks), plus [examples/synthetic_eeg.csv](examples/synthetic_eeg.csv) and [requirements.txt](requirements.txt).
   - **3D WebXR & VR World (`js/vr/`):** [platform-detector.js](js/vr/platform-detector.js), [xr-input.js](js/vr/xr-input.js), [vr-cockpit-hud.js](js/vr/vr-cockpit-hud.js), [corridor-rails.js](js/vr/corridor-rails.js), [ship.js](js/vr/ship.js), [cockpit-fx.js](js/vr/cockpit-fx.js), [environment.js](js/vr/environment.js), [asteroids.js](js/vr/asteroids.js), [distractors.js](js/vr/distractors.js), and [audio.js](js/vr/audio.js).
   - **Game Orchestration & UI (`js/game/`):** [workflow-settings.js](js/game/workflow-settings.js), [ui-hud.js](js/game/ui-hud.js), and [game.js](js/game/game.js).
3. **Automated Verification:** Verified via [tools/test_improvements.js](tools/test_improvements.js), passing **20 automated test suites** covering anti-camping, ship variants/upgrades, celestial planets, 4-level gift spacing, judge shortcuts, mode overlap elimination, warmup mode, 0.4s hit freeze, anti-idling, modular EEG/VR contracts, Android mobile/360° lock, Meta Quest 3 cockpit/controllers/menus/360° cosmos/cabins/hand-tracking rays, calm 24-level pacing, EEG baseline calibration, Muse 2 live/replay/URL-guard/VR-HUD integration, and top-of-page Muse 2 card + 60-window obstacle-free 360° VR calibration auto-launch.

---

## 8. Scientific & Clinical References

1. **Barkley, R. A. (1997).** *Behavioral inhibition, sustained attention, and executive functions: Constructing a unifying theory of ADHD.* Psychological Bulletin, 121(1), 65–94.
2. **Lubar, J. F., & Shouse, M. N. (1976).** *EEG and behavioral changes in a hyperkinetic child concurrent with training of the sensorimotor rhythm (SMR): A preliminary report.* Biofeedback and Self-Regulation, 1(3), 293–306.
3. **Arns, M., de Ridder, S., Strehl, U., Breteler, M., & Coenen, A. (2009).** *Efficacy of neurofeedback treatment in ADHD: The effects on inattention, impulsivity and hyperactivity: A meta-analysis.* Clinical EEG and Neuroscience, 40(3), 180–189.
4. **Bioulac, S., Micoulaud-Franchi, J. A., Maire, J., Bouvard, M. P., Rizzo, A. A., & Philip, P. (2020).** *Virtual reality continuum of care in attention deficit hyperactivity disorder (ADHD).* Journal of Clinical Medicine, 9(10), 3240.
5. **Rizzo, A. A., Klimchuk, D., Mitura, R., Bowerly, T., Buckwalter, J. G., et al. (2006).** *A virtual reality scenario for all seasons: The Virtual Classroom.* CNS Spectrums, 11(1), 35–44.
6. **Ryan, R. M., & Deci, E. L. (2000).** *Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being.* American Psychologist, 55(1), 68–78.
7. **Pope, A. T., Bogart, E. H., & Bartolome, D. S. (1995).** *Biocybernetic system evaluates indices of operator engagement in automated task.* Biological Psychology, 40(1-2), 187–195.
8. **Monastra, V. J., Lubar, J. F., & Linden, M. (2001).** *The development of a quantitative electroencephalographic scanning process for attention deficit-hyperactivity disorder: Reliability and validity studies.* Neuropsychology, 15(1), 136–144.
9. **Sterman, M. B. (1996).** *Physiological origins and functional correlates of EEG rhythmic activities: Implications for self-regulation.* Biofeedback and Self-Regulation, 21(1), 3–33.
10. **Gevins, A., & Smith, M. E. (2003).** *Neurophysiological measures of cognitive workload during human-computer interaction.* Theoretical Issues in Ergonomics Science, 4(1-2), 113–131.
11. **Fairclough, S. H. (2009).** *Fundamentals of physiological computing.* Interacting with Computers, 21(1-2), 133–145.
12. **Polich, J. (2007).** *Updating P300: An integrative theory of P3a and P3b.* Clinical Neurophysiology, 118(10), 2128–2148.
13. **Luman, M., Oosterlaan, J., & Sergeant, J. A. (2005).** *The impact of reinforcement contingencies on AD/HD: A review and theoretical synthesis.* Clinical Psychology Review, 25(2), 183–213.
14. **Sweller, J. (2011).** *Cognitive load theory.* In J. P. Mestre & B. H. Ross (Eds.), *The psychology of learning and motivation: Cognition in education* (Vol. 55, pp. 37–76). Academic Press.
