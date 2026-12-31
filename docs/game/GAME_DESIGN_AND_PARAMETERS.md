# Game Design & Exact 5-Parameter Mapping

This document explains how **Space Focus** turns the 5 normalized neurofeedback parameters (`0.00 – 1.00`) into real-time 3D WebXR gameplay, plus how the **2 direct EEG parameters** differ from the **other 3 parameters** on **Muse 2** vs **Emotiv Insight `v2`**.

---

## 1. Where Each of the 5 Parameters Comes From

*(Simulator defaults: `attention = 0.70`, `relaxation = 0.60`, `cognitiveLoad = 0.40`, `fatigue = 0.15`, `distractionLevel = 0.30`.)*

| # | Parameter | **Muse 2** (`eeg/`) | **Emotiv Insight `v2`** (`Monitor/`) | Connection to EEG & Gameplay |
|---|---|---|---|---|
| **1** | **`attention`** | **Direct EEG** — frontal `AF7`/`AF8` `θ/β` ratio (60-window median/MAD) | **Direct EEG (`v2`)** — `-z(log1p(Pz/alpha))` | Directly driven by EEG brain-wave power. |
| **2** | **`cognitiveLoad`** | **Direct EEG** — frontal `AF7`/`AF8` `θ` power (60-window median/MAD) | **Direct EEG (`v2`)** — `0.5(-z(log1p(T7/att_betaH))) + 0.5(z(Pz/rel_theta))` (fallback `z(Pz/rel_theta)`) | Directly driven by EEG brain-wave power. |
| **3** | **`relaxation`** | **`null` (not from Muse 2)** — stays at default / Judge slider | **Indirect EEG + EMG proxy** — `-z(log1p(AF3/AF4 gamma))` stillness minus EMG penalties | Muse 2 has no central SMR or EMG channel; Emotiv uses frontal gamma muscle-tension stillness as a calm/non-tension proxy. |
| **4** | **`fatigue`** | **`null` (not from Muse 2)** — default + collision hits (`+0.25`/hit in sim mode); `thetaAlphaBaselineFold` saved offline only | **Hybrid (EEG drift + gameplay errors)** — slow `Pz/T7` EMA (capped at `0.55`) `+ hitFatigueOffset` (`+0.30`/hit, decays `0.008/s`) | Combines long-term EEG fatigue drift (Emotiv) with real in-game collision mistakes so Safe Dock rewards recovery without false alarms. |
| **5** | **`distractionLevel`** | **`null` (not from Muse 2)** — stays at default / Judge slider | **100% Game-Driven (`GAME`)** — 26s cosine wave + gentle level boost (`0.00` during warmup/Safe Dock) | Represents the external distraction environment inside the game. Resisting it with high EEG `attention` unlocks **Shield Wave**! |

*(Full EEG formulas: [../muse2/MUSE2_GUIDE.md](../muse2/MUSE2_GUIDE.md) and [../emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md](../emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md). Note: in **Muse 2** live mode, `attention` and `cognitiveLoad` are locked while the other 3 sliders remain editable; in **Emotiv** live mode, moving any manual slider or triggering a Judge preset switches back to `SIM` mode.)*

---

## 2. Exact Mathematical Gameplay Mapping (`js/neuro/neuro-effects.js` & `js/game/`)

### 2.1. Attention (`attention ∈ [0, 1]`) — Agility, Clarity & Focus Rewards
- **Max steering speed** (`baseSpeed = 6.8 units/s`, `wingBonus = 1.10` with Wings upgrade):
  $$\text{speedFactor} = (0.35 + 1.00 \cdot \text{attention}) \times \text{wingBonus}$$
  *(Range without upgrade: `35%` to `135%`.)*
- **Control responsiveness / inertia** (`wingRespBonus = 1.15` with Wings upgrade):
  $$\text{responsiveness} = (3.2 + 18.8 \cdot \text{attention}) \times \text{wingRespBonus}$$
- **Ship banking tilt smoothing:** `min(1, dt * (4.0 + 8.0 * attention))` (`rot.z = -(vx/baseSpeed)*0.28`, `rot.x = (vy/baseSpeed)*0.16`).
- **Cockpit mist (`#cockpit-fog` / 360° VR mist sphere `#vr-windshield-fog`):**
  - If `attention < 0.50`: `opacity = (0.50 - attention) * 1.7` (up to `0.85` at `0.00`).
  - If `attention >= 0.50`: `opacity = 0`.
- **Plasma thruster flame color (`attention >= 0.60`):**
  - `Aegis` (Ship 1): `#55ecff` (focused) / `#ff9e42` (unfocused)
  - `Vanguard` (Ship 2): `#22ff88` / `#e08833`
  - `Solaris` (Ship 3): `#ff2a85` / `#ff80aa`
- **Avoided-asteroid points:** `round((10 + round(10 * attention)) * rewardMultiplier)`.
- **Shield Wave charging:** Also depends on `attention` (see §2.5).

### 2.2. Relaxation (`relaxation ∈ [0, 1]`) — `2.0×` Flow Multiplier
- **Flow Multiplier:**
  $$\text{rewardMultiplier} = \begin{cases} 2.0 & \text{if } \text{relaxation} \ge 0.60 \text{ AND } \text{attention} \ge 0.50 \\ 1.0 & \text{otherwise} \end{cases}$$
- **Progress gain:**
  - Avoided asteroid: `+4.0 × rewardMultiplier` % (scaled by `progressPaceScale`, default `0.40x` in `Relaxed Default`).
  - Continuous flight progress (when not in Safe Dock, warmup, hit freeze, or stationary): `+0.75 × rewardMultiplier × progressPaceScale` %/s (`0.30%/s` at `1×`, `0.60%/s` at `2×` in `Relaxed Default`).
- **Audio pitch:** Dodge chime rises from `440 Hz` (`1×`) to `587.33 Hz` (`2×`).

### 2.3. Cognitive Workload (`cognitiveLoad ∈ [0, 1]`) — Closed-Loop Adaptive Relief
High cognitive workload **eases** the corridor so the player is not overwhelmed; low workload ramps up the challenge:
- **Asteroid speed scale** (multiplied by `obstacleSpeedScale` from Workflow Settings):
  $$\text{speedScale} = 1.65 - 0.90 \cdot \text{load} \quad (\text{low } 0.0 \rightarrow 1.65\times,\ \text{high } 1.0 \rightarrow 0.75\times)$$
- **Spawn interval scale** (multiplied by `obstacleIntervalScale` from Workflow Settings):
  $$\text{intervalScale} = \text{clip}(0.40 + 1.40 \cdot \text{load},\ 0.40,\ 1.85)$$
- **Cluster density:**
  - `load >= 0.70` → `1` asteroid (**Sparse / Relief**)
  - `0.30 < load < 0.70` → `2` asteroids (**Moderate**)
  - `load <= 0.30` → `3` asteroids (**High Density / Challenge**)

### 2.4. Mental Fatigue (`fatigue ∈ [0, 1]`) — Restorative Safe Dock Autopilot
Safe Dock is a **non-punitive recovery pause** (smooth autopilot to center, emerald shield, `+1` hull repair, breathing pacer, 432 Hz chords, distractors cleared, asteroids swept aside, score/progress frozen).
- **Sustained fatigue check (`js/game/game.js`):** Accumulates while `fatigue >= 0.78` **or** `(attention < 0.35 && fatigue >= 0.65)`; decays at `0.6 × dt` otherwise. Triggers Safe Dock when reaching `safeDockSustainedSec`.
- **Hit overload check:** Triggers Safe Dock when `recentHitTimes.length >= safeDockHitThreshold` inside `safeDockHitWindowSec` (as long as hull hits `< maxHullHits`, `safeDockCooldownSec` has passed, and `eventGapSec` / no visible upgrade or shield banner allows a major event).
- **On recovery (`recoverFromSafeDock`):** Resets `consecutiveHits = 0` and `hitFatigueOffset = 0.0`, and subtracts `0.50` from `fatigue` (min `0.10`; in Emotiv live mode, the next incoming EEG packet sets `fatigue = fatigue_eeg + 0.0`).
- **Default values (`Relaxed Default` vs `Classic Tempo`):**
  - `Relaxed Default`: `10s` fatigue hold, `3` hits in `30s`, `10s` duration, `35s` cooldown, `8s` anti-overlap event gap.
  - `Classic Tempo`: `2s` fatigue hold, `2` hits in `10s`, `12s` duration, `10s` cooldown, `0s` event gap.
- *(Note: `neuro-effects.js` also exposes a raw threshold check `fatigue >= 0.85` and `recordCollision` returns `true` at `consecutiveHits >= 2 || fatigue >= 0.80`, which `game.js` gates through the active Workflow Settings above.)*

### 2.5. Distraction Level (`distractionLevel ∈ [0, 1]`) — Distractors & Dual-Path Shield Wave
- **2D peripheral clutter (`#peripheral-noise-overlay`, outer margins only — center 70% always clear):**
  - `0` when `shieldCalmSuppression > 0` or `distractionLevel <= 0.15`
  - Else `0.20 + (distractionLevel - 0.15) * 0.75` (`0.20 – 0.84`).
- **3D peripheral distractors (`js/vr/distractors.js`):** Strictly excluded from the central corridor (`|X| <= 9.5, |Y| <= 4.8`). Types include neon comets, signal buoys, noise shards, and (during high distraction storms) spacecraft and meteors. Spawn interval lerps from `4.0 s` down to `1.1 s` (scaled by `distractorRateScale`).
- **Dual-Path Shield Wave (Impulse Control Reward):** Fires via **either** path (respecting `shieldCooldownSec` and `eventGapSec`):
  1. **Focus Hold path:** Hold `attention >= 0.70` while `hasActiveDistractors || distractionLevel >= 0.35` for **`shieldFocusSec`** (`15s` in `Relaxed Default`, `3.5s` in `Classic Tempo`). Drops at `2 × dt` if `attention < 0.60`.
  2. **Focused Dodge Streak path:** Dodge **`shieldDodgeStreak`** asteroids while `attention >= 0.55` (`10` in `Relaxed Default`, `8` in `Classic Tempo`; resets on hit).
- **Shield Wave effect:** Clears all asteroids ahead (`z < 2.0`), clears distractors for `3.0s`, grants **`+15.0 × progressPaceScale %`** progress boost (`+6.0%` in `Relaxed Default`, `+15.0%` in `Classic Tempo`; blocked during the `0.4s` hit freeze), and expands a 3D energy ring.

---

## 3. Pacing, Fairness & Progression Mechanics

- **Obstacle-Free Start:** `8s` timed warmup (`Standard Warmup`), OR unlimited obstacle-free 360° VR until baseline lock (`60` clean windows for Muse 2 / `20s` for Emotiv Insight).
- **0.4s Hit Progress Freeze:** After any collision, progress and nearby dodge points freeze for `0.4s` so cluster neighbors never award unearned rewards.
- **Anti-Idling:** Sitting still without input or velocity (`hypot(vx, vy) <= 0.20`) for `> 1.0s` pauses continuous progress and speeds up/aims incoming asteroids (`spawnClock <= 0.65s`).
- **Anti-Camping:** Proportional to active corridor bounds (`6.5×3.5` desktop/Android, `9.2×5.0` Quest 3 VR): hiding in the top-left corner (`x <= -0.55*boundX`, `y >= 0.42*boundY`) targets the ship on **100%** of spawns; other outer corners (`|x| >= 0.58*boundX`, `|y| >= 0.45*boundY`) target the ship **75%** of the time.
- **24-Level Gentle Ramp & Mid-Session Gifts:** Smooth climb across Levels `1–24`. Every **4 level upgrades** (Levels `5, 9, 13, 17`) unlocks a random 3D upgrade (**Wings**, **Engine**, **Hull Armor**, **Companion Aura**). After all 4 upgrades, extra milestones grant `+250` points.
- **Recovery vs Completion:** Hitting `maxHullHits` before Level `24` opens **Hull Shield Depleted** (**Continue Mission** keeps level/score/upgrades; **Restart** resets to Level 1). **Mission Accomplished** fires only after clearing Level `24`.
- **Cognitive Load Benchmark (Emotiv):** Open-loop `REST (20s)` → `EASY/HARD (45s each)` → `1–9` effort ratings → `REST (20s)` with automatic 80-col CSV download *(intended fixed steering `0.75` currently passes `steeringFactor` instead of `speedFactor` — see [../architecture/EEG_ARCHITECTURE.md](../architecture/EEG_ARCHITECTURE.md))*.
