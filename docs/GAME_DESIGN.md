# Game Design & ADHD Neurofeedback Protocol

Summary of the cognitive neuroscience rationale and gameplay mechanics behind **Space Focus** (DidAfza & Amirkabir University of Technology VR Neurofeedback Challenge).

---

## 1. Therapeutic Objective & Core Loop

Space Focus trains **sustained attention**, **calm regulation (low tension)**, **adaptive workload tolerance**, **fatigue recovery**, and **impulse control** in a non-punitive 3D WebXR flight corridor (Levels `1–24`).

All 5 parameters are normalized to `[0.00, 1.00]` and driven live by EEG (**Muse 2** / **Emotiv Insight**) or simulated via the **Judge Neuro-Simulation** panel:

| Parameter | Neuro Proxy | Gameplay Effect |
|---|---|---|
| **Attention** | Frontal $\theta/\beta$ ratio | Lateral steering agility (`35%–135%`), responsiveness, engine plasma color, and cockpit mist below `0.50` (gentle visual refocus cue) |
| **Relaxation** | SMR (`12–15 Hz`) / `Pz` Alpha | Reaching $\ge 0.60$ with Attention $\ge 0.50$ activates **`×2.0 FLOW ACTIVE`**, doubling progress gain without rewarding muscle tension |
| **Cognitive Workload** | Frontal $\theta$ / `T7/att_betaH` + `Pz` rel $\theta$ | **Closed-loop relief:** high load (`>= 0.70`) reduces density to `1` and slows asteroids (`0.75×`); low load (`<= 0.30`) ramps to multi-lane clusters (`density = 2–3`, up to `1.65×`) |
| **Mental Fatigue** | Rolling errors + $\theta/\alpha$ drift | **Non-punitive care:** sustained fatigue (`10s` at $\ge 0.78$) or `3` hits in `30s` engages **Safe Dock** autopilot (`10s`, emerald shield, +1 hull repair, breathing pacer, 432 Hz chords) |
| **Distraction / Impulse** | Peripheral capture / burst | Spawns peripheral comets/buoys/meteors outside the central corridor; holding focus (`>= 0.70` for `15s`) discharges a **Shield Wave** (clears obstacles + `+15%` progress) |

---

## 2. Pacing, Fairness & Reward Design

* **Obstacle-Free Start:** Standard mode opens with an `8s` free-flight warmup (`Getting Familiar`). EEG mode keeps 360° VR completely obstacle-free until baseline calibration finishes (`60` clean windows for Muse 2 or `20s` resting calibration for Emotiv Insight).
* **0.4s Hit Freeze:** Impacts freeze progress for `0.4s` so nearby cluster asteroids never award accidental dodge points.
* **Anti-Idling:** Sitting still for `> 1.0s` pauses continuous progress and steers incoming asteroids toward the ship's coordinates to encourage active dodging.
* **Mid-Session Gifts (Every 4 Upgrades):** Levels `5, 9, 13, 17` unlock 3D upgrades (`Wings`, `Engine`, `Hull Armor`, `Companion Aura`) to sustain motivation.
* **Recovery vs. Failure:** Depleting hull before Level `24` opens **Hull Shield Depleted** (`CONTINUE MISSION` keeping level/score/upgrades vs. `RESTART FROM LEVEL 1`). **Mission Accomplished** fires only after clearing Level `24`.
* **Load Benchmark (Emotiv):** Open-loop `REST (20s)` → `EASY/HARD (45s each)` → `1–9` effort ratings → `REST (20s)` with fixed steering (`0.75`) and automatic 80-column CSV download.

Defaults for warmup duration, hull hits, Safe Dock thresholds, Shield Wave focus hold, cabin style, and Quest 3 input mode are configurable from **Game Workflow Settings** on the setup screen.
