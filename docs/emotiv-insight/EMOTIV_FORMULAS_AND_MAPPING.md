# Emotiv Insight `v2` Formulas, Artifact Gates & CSV Schemas

This document is the complete technical reference for **`Monitor/emotiv_insight_attention_cognitive_load_monitor.py`** — reflecting the **active `v2` formulas** committed in `10eaf1c` (`formula_version: "v2"`).

> **Disclaimer:** All EEG metrics here are experimental band-power (`pow`) proxies for gameplay adaptation, **not** clinical or diagnostic tools.

---

## 1. Cortex API Streams (`wss://localhost:6868`)

The Python worker performs the JSON-RPC 2.0 handshake:
1. `requestAccess` (`clientId`, `clientSecret`)
2. `authorize` (`clientId`, `clientSecret`, `debit`, optional `license`) → `cortexToken`
3. `getLicenseInfo`
4. `queryHeadsets` (prefers connected headset with `INSIGHT` in its name)
5. `createSession` (`status = EMOTIV_SESSION_STATUS`, default `open`)
6. `subscribe` to **exactly 2 streams:** `["pow", "fac"]`

*(Raw `eeg`, `mot`, `met`, and `eq`/`dev` streams are not subscribed in the current version.)*

### Stream 1 — `pow` (Spectral Band Power, ~`8 Hz`, 2-second FFT window)
- **5 channels:** `AF3`, `T7`, `Pz`, `T8`, `AF4`
- **5 frequency bands per channel (25 features total):** `theta`, `alpha`, `betaL`, `betaH`, `gamma`
- Keys: `AF3/theta` … `AF4/gamma` (packets with missing length or `NaN`/`Inf` are dropped).

### Stream 2 — `fac` (Cortex Facial / Blink / EMG Events)
- `eyeAct`: e.g. `blink`, `winkL`, `winkR`
- `uAct`, `uPow`: upper-face activity (e.g. `surprise`, `frown`) and intensity `0..1`
- `lAct`, `lPow`: lower-face activity (e.g. `clench`, `laugh`, `smirk`, `smile`) and intensity `0..1`

---

## 2. Active Preprocessing Constants & 3 Independent Artifact Gates

Exact constants from `Monitor/emotiv_insight_attention_cognitive_load_monitor.py`:

| Constant | Value | Purpose |
|---|---:|---|
| `CALIBRATION_DURATION_SEC` | `20.0 s` | Manual resting baseline (`CAL 20s`) duration |
| `EMA_ALPHA` | `0.25` | Main exponential moving average weight (`~8 Hz` packets) |
| `SLOW_FATIGUE_EMA_ALPHA` | `0.015` | Slow EMA weight for EEG fatigue drift |
| `BLINK_FREEZE_SEC` | `1.5 s` | Freeze duration for frontal channels (`AF3/AF4`) on blinks |
| `EMG_FREEZE_SEC` | `0.5 s` | Freeze duration on EMG spikes / `Pz` spikes |
| `FAC_EMG_POWER_THRESH` | `0.70` | Minimum `lPow`/`uPow` from `fac` to trigger EMG freeze |
| `FAC_FROWN_WARN_THRESH` | `0.75` | Soft warning (non-freezing) threshold for `frown` |
| `THETA_BLINK_MULTIPLIER` | `3.0` | Frontal theta spike multiplier for blink detection |
| `EMG_SPIKE_MULTIPLIER` | `3.5` | EMG spike multiplier (global and temporal) |
| `TEMPORAL_EMG_ABS_FLOOR` | `20.0` | Absolute floor for `T7`/`T8` high-beta+gamma EMG spike |
| `TEMPORAL_EMG_RATIO_THRESH` | `4.0` | Non-freezing `max(T7, T8)/gamma` to `Pz/gamma` warning threshold |
| `PZ_THETA_SPIKE_FLOOR` | `35.0` | Absolute floor for `Pz/theta` spike |
| `PZ_THETA_SPIKE_MULTIPLIER` | `3.5` | Multiplier for `Pz/theta` spike above baseline |
| `MIN_LOG_STD` | `0.05` | Std floor for log-transformed Z-scores |
| `MIN_REL_THETA_STD` | `0.03` | Std floor for `Pz/rel_theta` Z-score |
| `REST1_MAX_EMG_PCT` | `30.0 %` | `REST_1` quality warning threshold |
| `REST1_MIN_CLEAN_SAMPLES` | `15` | Minimum clean samples for `REST_1` `OK` status |

### Helper Artifact Signals
$$\text{frontal\_theta} = \frac{\text{AF3/theta} + \text{AF4/theta}}{2}$$
$$\text{emg\_proxy} = \frac{1}{4}\sum_{ch \in \{\text{AF3},\text{AF4},\text{T7},\text{T8}\}}\left(ch/\text{betaH} + ch/\text{gamma}\right)$$
$$\text{temporal\_emg\_max} = \max(\text{T7/betaH}+\text{T7/gamma},\ \text{T8/betaH}+\text{T8/gamma})$$
$$\text{temporal\_emg\_ratio} = \frac{\max(\text{T7/gamma},\ \text{T8/gamma})}{\max(\text{Pz/gamma},\ 0.15)}$$

Dynamic thresholds:
- `theta_thresh = max(45.0, base_frontal_theta * 3.0)`
- `pz_theta_thresh = max(35.0, base_pz_theta * 3.5)`
- `emg_thresh = max(25.0, base_emg_power * 3.5)`
- `temporal_emg_thresh = max(20.0, base_temporal_emg * 3.5)`

### Why 3 Independent Gates (`is_frozen`, `pz_is_frozen`, `t7_is_frozen`)?
Normal **eye blinks** strongly corrupt frontal channels (`AF3`/`AF4`) but leave `Pz` and `T7` clean:
1. **Global / Frontal Gate (`is_frozen`):** Freezes `1.5 s` on `blink`/`wink` or frontal theta spikes; freezes `0.5 s` on `clench`/`laugh`/`smirk`/`smile`/`surprise` (`>= 0.70`), `emg_proxy > emg_thresh`, or `temporal_emg_max > temporal_emg_thresh`. Soft non-freezing warning for `frown >= 0.75` and `temporal_emg_ratio > 4.0`.
2. **Independent `Pz` Gate (`pz_is_frozen`):** **Does NOT freeze on eye blinks.** Freezes `0.5 s` only on acute EMG (`EMG (`/`EMG /`), `emg_proxy > emg_thresh`, `temporal_emg_max > temporal_emg_thresh`, or `Pz/theta > pz_theta_thresh`.
3. **Independent `T7` Gate (`t7_is_frozen` + `t7_usable`):** **Does NOT freeze on eye blinks.** Freezes `0.5 s` on acute EMG, `emg_proxy > emg_thresh`, or `T7` temporal EMG spikes. Marked `t7_usable = True` only when `!t7_is_frozen`, `T7/gamma / max(Pz/gamma, 0.15) <= 4.0`, `T7/total > 1e-4`, and `log1p(T7/att_betaH)` is finite.

---

## 3. Baseline Calibration (`CALIBRATED_20S`, `REST_1_AUTO`, `REST_1_GAMMA_ONLY`)

- **Manual `CAL 20s` (`CALIBRATED_20S`):** Applied after 20 seconds when at least `5` samples exist for attention / `Pz` alpha. `t7_baseline_ready` turns `True` only if at least `5` usable `T7` samples were collected during calibration.
- **Auto `REST_1` (`REST_1_AUTO` / `REST_1_GAMMA_ONLY`):** Used inside protocol recordings (`SART`, etc.). Falls back to `Pz`-only or frontal-gamma-only if fewer than 5 global clean samples exist.
- **Uncalibrated defaults (`baseline_source == "NONE"`):**
  - `pz_log_alpha: μ=1.05, σ=0.30`
  - `pz_rel_theta: μ=0.25, σ=0.08`
  - `pz_log_load: μ=0.65, σ=0.28`
  - `t7_log_att_betaH: μ=0.45, σ=0.25` (`t7_baseline_ready = False`)
  - `lg_af3/lg_af4: μ=0.60, σ=0.15`
  - `base_frontal_theta=20.0`, `base_pz_theta=4.0`, `base_emg_power=10.0`, `base_temporal_emg=10.0`

When a gate is not frozen, each feature is smoothed by EMA:
$$\text{EMA}_t = 0.25 \cdot x_t + 0.75 \cdot \text{EMA}_{t-1}$$

---

## 4. Active `v2` Formulas Sent to the Game (`game_params`)

These are the exact formulas **currently live in the code** (`formula_version: "v2"`).

### Base Features & Z-Scores (Clamped to `[-4, +4]`)
$$\text{Pz\_rel\_theta} = \frac{\text{Pz/theta}}{\sum_b \text{Pz}/b + 10^{-6}}, \qquad
\text{T7/att\_betaH} = \frac{\text{T7/betaH}}{\text{T7/theta} + \text{T7/alpha} + 10^{-6}}$$
$$z_\alpha = \text{clip}\!\left(\frac{\text{EMA}(\ln(1+\text{Pz/alpha})) - \mu_{\text{pz\_log\_alpha}}}{\max(\sigma_{\text{pz\_log\_alpha}}, 0.05)},\ -4,\ 4\right)$$
$$z_{\text{rel}\theta} = \text{clip}\!\left(\frac{\text{EMA}(\text{Pz\_rel\_theta}) - \mu_{\text{pz\_rel\_theta}}}{\max(\sigma_{\text{pz\_rel\_theta}}, 0.03)},\ -4,\ 4\right)$$
$$z_{T7} = \text{clip}\!\left(\frac{\text{EMA}(\ln(1+\text{T7/att\_betaH})) - \mu_{T7}}{\max(\sigma_{T7}, 0.05)},\ -4,\ 4\right)$$
$$\text{stillness\_z} = \text{clip}\!\left(-0.5\left(\frac{\text{EMA}(\ln(1+\text{AF3/gamma})) - \mu_{\text{af3}}}{\max(\sigma_{\text{af3}}, 0.05)} + \frac{\text{EMA}(\ln(1+\text{AF4/gamma})) - \mu_{\text{af4}}}{\max(\sigma_{\text{af4}}, 0.05)}\right),\ -4,\ 4\right)$$

### 1. `game_attention` (`v2` — Direct EEG)
- **Calibrated (`CALIBRATED_20S` or `REST_1_AUTO`):**
  $$z_{\text{att,v2}} = \text{clip}(-z_\alpha,\ -4,\ 4)$$
  $$\text{game\_attention} = \text{clip}(0.52 + 0.22 \cdot z_{\text{att,v2}},\ 0.05,\ 0.98)$$
  *(Pure `-z(log1p(Pz/alpha))` — cleaner pre-hit lapse detection and decoupled from Cognitive Load. The legacy `v1` `pz_focus_combo_z` is still logged in telemetry for comparison.)*
- **Uncalibrated:** `clip(0.82 - 0.20 * sm_log_pz_alpha, 0.20, 0.88)`.

### 2. `game_cognitive_load` (`v2` — Direct EEG with `T7` Safety Fallback)
- **Calibrated:**
  - If `t7_baseline_ready && t7_usable` (`load_v2_source = "T7+Pz"`):
    $$z_{\text{load,v2}} = \text{clip}\!\big(0.5 \cdot (-z_{T7}) + 0.5 \cdot z_{\text{rel}\theta},\ -4,\ 4\big)$$
  - Otherwise — missing `T7` baseline, poor contact, or `T7` EMG (`load_v2_source = "Pz_fallback"`):
    $$z_{\text{load,v2}} = z_{\text{rel}\theta}$$
  $$\text{game\_cognitive\_load} = \text{clip}(0.38 + 0.20 \cdot z_{\text{load,v2}},\ 0.05,\ 0.95)$$
- **Uncalibrated (`load_v2_source = "uncalibrated"`):** `clip(0.20 + 0.80 * sm_pz_rel_theta, 0.15, 0.85)`.

### 3. `game_relaxation` (EEG + EMG Stillness Proxy)
- During a normal blink (without hard EMG), holds the last value (`_last_game_relaxation`, default `0.65`).
- Otherwise:
  - `base_relax = clip(0.68 + 0.12 * stillness_z, 0.20, 0.95)` when calibrated, else `0.65`.
  - Hard EMG (`EMG / ...` or `EMG (...)`): `max(0.10, base_relax - 0.35)`.
  - Temporal EMG ratio warning (`> 4.0`): `min(0.55, max(0.15, base_relax - 0.20))`.

### 4. `game_fatigue_eeg` + Collision Offset (Hybrid)
Two slow EMAs (`α = 0.015`, updated only when `!pz_is_frozen`) track `pz_load_log_z` (`z_load,v2`) and `att_v2_z`:
$$\text{fatigue\_eeg} = \text{clip}\!\big(0.10 + 0.15 \cdot \max(0,\ \text{slow\_load\_z}) + 0.12 \cdot \max(0,\ -\text{slow\_focus\_z}),\ 0.0,\ 0.55\big)$$
On the browser side (`js/neuro/signal-acquisition.js`):
$$\text{fatigue} = \text{clip}(\text{fatigue\_eeg} + \text{hitFatigueOffset},\ 0.0,\ 1.0)$$
- Each hit in Emotiv live mode adds **`+0.30`** to `hitFatigueOffset` (capped at `0.85`).
- Clean flight decays `hitFatigueOffset` by **`0.008 / s`** (~`37.5 s` per hit).
- Safe Dock recovery resets `hitFatigueOffset = 0.0`.
*(Capping EEG fatigue at `0.55` ensures Safe Dock fires only from sustained drift combined with real gameplay hits.)*

### 5. `distractionLevel` (Game-Driven — `distraction_source: "GAME"`)
Not read from Emotiv Insight. In `EEG_LIVE` mode, `updateGameDistraction()` outputs `0.00` during warmup/Safe Dock, and otherwise a 26-second cosine wave:
$$\text{wave} = 0.5 - 0.5\cos\!\left(\frac{2\pi \cdot \text{elapsed}}{26.0}\right), \qquad
\text{levelBoost} = \min\!\big(0.22,\ \max(0, (\text{level}-1)\cdot 0.025)\big)$$
$$\text{distractionLevel} = \text{round}_2\!\big(\text{clip}(0.18 + \text{levelBoost} + 0.52 \cdot \text{wave},\ 0,\ 1)\big)$$
Crossing upward past `0.55` logs `DISTRACTOR_BURST`.

---

## 5. Legacy `v1` vs Active `v2` (Why We Upgraded)

Based on **[../analysis/eeg_master_comprehensive_analysis.ipynb](../analysis/eeg_master_comprehensive_analysis.ipynb)** (summary in [../analysis/EEG_ANALYSIS_RESULTS.md](../analysis/EEG_ANALYSIS_RESULTS.md)):

| Metric | Old `v1` | Active `v2` (`10eaf1c`) | Improvement |
|---|---|---|---|
| **Attention** | `0.5(-z(log Pz/alpha)) + 0.5(z(Pz/rel_theta))` | `-z(log1p(Pz/alpha))` | Stronger pre-hit lapse test (`14/20`, `p=0.0169` vs `13/20`, `p=0.0362`) and much lower overlap with Load |
| **Cognitive Load** | `z(log1p(Pz: theta/alpha))` | `0.5(-z(log1p(T7/att_betaH))) + 0.5(z(Pz/rel_theta))` (fallback `z(Pz/rel_theta)`) | `EASY vs HARD` pooled AUC jumped from **`0.510` (`p=0.8708`, failed)** to **`0.671` (`p=0.0043`)**; correlation with Attention dropped from **`r = +0.70`** to **`r = +0.16`** |

---

## 6. Legacy Tkinter Monitor Display Formulas (Not Sent to the Game)

The desktop GUI monitor (`Monitor/emotiv_insight_attention_cognitive_load_monitor.py`) still computes and logs legacy display indices for offline comparison:
- `raw_attention = mean_ch(betaL / (theta + alpha + 1e-6))`
- `raw_cog_load = mean_ch(theta / (alpha + 1e-6))`
- `betaH_gamma_af34 = 0.5 * (AF3/betaH / (AF3/gamma + 1e-6) + AF4/betaH / (AF4/gamma + 1e-6))`
- Percentage mapping: `pct(z) = clip(100 / (1 + exp(-0.95 * z)), 0, 100)` (`<35 LOW`, `35–67.9 MEDIUM`, `>=68 HIGH`).

---

## 7. CSV Export Schemas

1. **Python Monitor CSV (`ExperimentRecorder`, 44 columns, `eeg_benchmark_*.csv` / `eeg_spacefocus_bridge_*.csv`):**
   - `14` base columns (`timestamp_iso`, `elapsed_sec`, `phase_label`, `phase_elapsed_sec`, `is_task_active`, `sart_digit`, `sart_event`, `sart_rt_ms`, `artifact_status`, `is_frozen`, `att_raw`, `att_pct`, `load_raw`, `load_pct`)
   - `25` raw band columns (`AF3/theta` … `AF4/gamma`)
   - `5` extra columns (`stillness_z`, `stillness_pct`, `att_log_z`, `load_log_z`, `betaH_gamma_af34`)
2. **Browser Self-Contained CSV (`js/neuro/telemetry.js`, 80 columns, `spacefocus_game_*.csv` / `spacefocus_loadbench_*.csv`):**
   - `0..32` (`33` cols): core gameplay state & events
   - `33..44` (`12` cols): EEG link status, artifact flags & raw game params
   - `45..52` (`8` cols): processed `Pz` / `stillness` / debug columns
   - `53..77` (`25` cols): raw `pow` band powers (`AF3/theta` … `AF4/gamma`)
   - `78..79` (`2` cols): independent `Pz` gate (`pz_is_frozen`, `pz_artifact_status`)
   - Uses local naive ISO timestamps (`YYYY-MM-DDTHH:mm:ss.SSS`) aligned to the Python Monitor.
