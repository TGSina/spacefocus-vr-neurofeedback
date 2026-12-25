# EEG Hardware Integration & Subsystem Separation Guide

This guide explains how to connect a physical EEG headset or signal stream to **Space Focus**, and clarifies the architectural boundary separating **EEG signal logic (`js/neuro/`)** from **3D/True-VR rendering (`js/vr/`)** and **Game UI/UX (`js/game/ui-hud.js`)**.

---

## 1. Architectural Separation (and Intentional Scenario Touchpoints)

To enable parallel development across **EEG Signal Acquisition** (Branch A) and **3D-to-True-VR Conversion** (Branch B) with minimal merge conflicts, responsibilities are split across three layers:

```
  [EEG Headset / Simulator]
             │
             ▼  (js/neuro/signal-acquisition.js)
    Normalized Scalars [0.00 - 1.00]
    { attention, relaxation, cognitiveLoad, fatigue, distractionLevel }
             │
             ▼  (js/neuro/neuro-effects.js)
    Renderer-Agnostic "NeuroDirectives"
    { flight, visuals, progression, obstacles, distractors, triggerSafeDock }
             │
             ├─────────────────────────────┬──────────────────────────────┐
             ▼                             ▼                              ▼
   [Game Orchestrator]             [3D / WebXR World]              [2D Game UI / UX]
   js/game/game.js                 js/vr/*.js                      js/game/ui-hud.js
   (Scenario state,                (Ship kinematics, asteroids,    (Stats HUD, fog overlay,
    warmup, fair play)              3D planets, companions, FX)     menus, banners)
```

### What Is Strictly Separated
* **`js/vr/` (3D Scene & True-VR Conversion):** `ShipController`, `CockpitEffects3D`, `AsteroidField`, `DistractorSystem`, `SpaceEnvironment`, and `SoundEffects` never read raw EEG packets, BLE/WebSocket streams, FFT frequency bands, or psychological threshold formulas. They consume plain physical/visual directives (`speedFactor`, `responsiveness`, `speedScale`, `density`, `isHighFocus`, `noiseOpacity`).
* **`js/game/ui-hud.js` (Game UI/UX):** Menus, pre-flight selection cards, progress bars, toast banners, and HUD telemetry have zero dependency on EEG acquisition. Converting the 2D HUD to a diegetic 3D WebXR cockpit panel does not require touching `js/neuro/`.
* **`js/neuro/` (EEG Acquisition, Biomarker Mapping & Signal UI):** `SignalAcquisition`, `NeuroEffectEngine`, `NeuroPanelUI`, and `NeurofeedbackSimulator` contain zero Three.js or A-Frame scene code. Any device driver, band-power extraction, smoothing filter, or adaptive curve can be developed here independently.

### Where Neurofeedback Connects to Game Scenarios (Biocybernetic Feedback Loop)
While rendering and hardware drivers are decoupled, EEG parameters are naturally coupled to **clinical game scenarios and state transitions** at a small set of explicit contract points in [js/game/game.js](js/game/game.js):

1. **Neuro $\rightarrow$ Scenario Directives (`neuro.step(dt, context)`):**
   * **Attention $\rightarrow$ Agility & Cockpit Fog:** High attention increases lateral steering responsiveness; attention `< 0.50` introduces milky cockpit fog (`cockpitFogOpacity`) without penalty.
   * **Relaxation $\ge 0.60$ + Attention $\ge 0.50$ $\rightarrow$ `2.0x` Flow Multiplier:** Doubles progression bar gain via `evaluateAvoidanceReward()` and `continuousProgressRate`.
   * **Cognitive Workload $\rightarrow$ Closed-Loop Obstacle Relief:** High load (`>= 0.70`) reduces asteroid density (`density = 1`) and velocity; low load (`<= 0.30`) increases cluster challenge (`density = 3`).
   * **Mental Fatigue $\ge 0.78$ (sustained `10s`) $\rightarrow$ Safe Dock Scenario:** Requests entry into the default `10`-second non-punitive Autopilot Safe Dock recovery cruise (configurable in **Game Workflow Settings**).
   * **Distraction + Sustained Focus $\rightarrow$ Shield Wave:** Holding attention `>= 0.70` for `15s` (default in **Game Workflow Settings**) while peripheral distractors are active triggers `stepImpulseControl()` and discharges a full-field Shield Wave (`+15%` progress).

2. **Scenario State $\rightarrow$ Neuro Adjustments (Upstream Feedback):**
   * **Collisions raise fatigue:** On asteroid impact, `onHit()` calls `neuro.registerCollision(elapsed)`, incrementing `fatigue` by `+0.25` and triggering Safe Dock after `3` hits within `30s` or `10s` sustained fatigue (configurable in **Game Workflow Settings**).
   * **Safe Dock reduces fatigue:** Exiting recovery (`endSafeDock()`) calls `neuro.recoverFromSafeDock()`, lowering `fatigue` by `0.50` (floor `0.10`) and resetting consecutive hits.
   * **Therapeutic Phase Gating:** During the 8-second `Getting Familiar` warmup (`familiarActive`) and `Safe Dock` (`safeDockActive`), peripheral distractors, Shield Wave charging, and continuous progress trickling are paused.
   * **Fair-Play Guards:** The `0.4s` Impact Progress Freeze (`isHitFrozen()`) and `1.0s` Anti-Idling stationary check (`isStationary`) gate scoring and progression regardless of elevated EEG Focus/Flow readings.

---

## 2. How to Connect Any EEG Device into `js/neuro/`

The [SignalAcquisition](js/neuro/signal-acquisition.js) and [NeurofeedbackSimulator](js/neuro/neurofeedback.js) classes provide **three plug-in patterns** depending on whether your EEG driver pulls samples per frame, pushes async events, or polls a local/tunneled Python HTTP server (`quest3-muse2`):

### Target Normalized Schema (`[0.00, 1.00]`)
Every external adapter should output an object containing any subset of the 5 parameters (values are automatically clamped to `[0, 1]`):

| Key | Cognitive Construct | Expected Baseline / Default | Typical EEG Spectral / Metric Source |
|---|---|---|---|
| `attention` | Sustained Attention | `0.70` | Inverse Frontal/Central $\theta/\beta$ ratio or Engagement index |
| `relaxation` | Calmness / Low Tension | `0.60` | Central SMR (12–15 Hz) / Alpha power with suppressed High-Beta |
| `cognitiveLoad` | Working-Memory Demand | `0.40` | Frontal Midline Theta (Fm$\theta$, 4–7 Hz) elevation |
| `fatigue` | Mental Fatigue | `0.15` | Progressive $\theta/\alpha$ rise combined with session error rate |
| `distractionLevel` | Peripheral Interference | `0.30` | Gamma/Beta variance bursts, blink rate spikes, or EOG variance |

---

### Pattern A: Synchronous Per-Frame Pull (`setSignalProvider`)
Best when your device fills a rolling sample buffer (e.g., for FFT windowing or Exponential Moving Average smoothing) and computes updated parameters every frame tick:

```javascript
// Example adapter inside js/neuro/my-eeg-adapter.js
class CustomEegProvider {
  constructor() {
    this.latestSmoothed = { attention: 0.7, relaxation: 0.6 };
    this.alpha = 0.15; // EMA smoothing factor to avoid jittery gameplay
  }

  // Call this from your BLE / WebSocket packet handler
  onRawMetrics(raw) {
    for (const [k, v] of Object.entries(raw)) {
      const prev = this.latestSmoothed[k] ?? v;
      this.latestSmoothed[k] = prev + this.alpha * (v - prev);
    }
  }

  // Invoked automatically every frame inside NeurofeedbackSimulator.step(dt)
  sample(dt, currentValues) {
    return { ...this.latestSmoothed };
  }

  destroy() {
    // Close WebSocket / BLE connection cleanly
  }
}

// Wire up to the active A-Frame game instance (no VR/UI edits needed):
const gameComp = document.querySelector('#scene').components['space-game'];
const provider = new CustomEegProvider();
gameComp.neuro.setSignalProvider(provider);
```

> **Note:** Calling `setSignalProvider(null)` cleanly switches back to the manual `#neuro-panel` Judge Simulation sliders.

---

### Pattern B: Asynchronous Event Push (`ingestExternalSignals`)
Best when an external service (such as Emotiv Cortex `met` updates at ~2 Hz or a Python/BrainFlow WebSocket relay) already pushes smooth metrics intermittently:

```javascript
const gameComp = document.querySelector('#scene').components['space-game'];

// Inside your WebSocket / BLE data callback:
socket.onmessage = (event) => {
  const pkt = JSON.parse(event.data);
  gameComp.neuro.ingestExternalSignals({
    attention: pkt.attention,
    relaxation: pkt.relaxation,
    cognitiveLoad: pkt.cognitiveLoad,
    fatigue: pkt.fatigue,
    distractionLevel: pkt.distractionLevel
  });
};
```

Calling `ingestExternalSignals(...)` automatically clamps values to `[0.00, 1.00]`, updates [SignalAcquisition](js/neuro/signal-acquisition.js), mirrors values onto the `#neuro-panel` sliders, and recalculates HUD diagnostics without interrupting gameplay.

---

### Pattern C: Implemented Muse 2 HTTP/LSL Polling Client (`js/neuro/live-eeg.js` + `eeg/live_game.py`)
Used on branch **`quest3-muse2`** (merged from `eeg-muse2`):
* Python (`eeg/live_game.py`) ingests LSL (`muselsl stream`), applies causal filtering and adaptive artifact checks (`eeg/preprocessing_v3.py`), extracts Welch PSD scores relative to a 60-window median/MAD baseline (`eeg/extract_parameters.py`), saves raw CSVs under `data/raw_eeg/`, and exposes `/api/local-eeg/start`, `/api/local-eeg`, and `/api/local-eeg/stop`.
* Browser (`js/neuro/live-eeg.js`) polls every `450 ms`, drives **only** `attention` and `cognitiveLoad` (leaving `relaxation`, `fatigue`, and `distractionLevel` interactive), flips `acquisition.sourceMode` to `'stream'` so Quest 3's [js/vr/vr-cockpit-hud.js](js/vr/vr-cockpit-hud.js) displays **`● LIVE EEG STREAM`** (or **`● CALIB x/60 (y%)`** during baseline), exposes a renderer-agnostic `getCalibrationProgress()` snapshot (`active`, `ready`, `status`, `windows`, `target`, `contactHint`), invokes `onLiveConnected()` so `game.js` auto-selects **EEG Baseline Calibration** (allowing immediate entry into obstacle-free 360° VR while collecting 60 clean windows, auto-launching asteroids once `isEegCalibrationFinished()` turns `true`), enforces a 2-second hold/default fallback on rejected windows, and supports **Continue without EEG** instant Simulator fallback.
* **Quest 3 HTTPS Tunnel Support (Why not `localhost`?):** On Quest 3, `localhost` points to the headset rather than the laptop, WebXR requires `https://`, and GitHub Pages blocks plain `http://` mixed content. Expose port `8001` via either:
  * **Tailscale Funnel (recommended on restricted networks, port `443`, permanent URL):** `python eeg/live_game.py --allow-host .ts.net --allow-origin https://tgsina.github.io` + `tailscale funnel 8001`.
  * **Cloudflare Quick Tunnel (`--protocol http2`, port `7844`):** `python eeg/live_game.py --quest-tunnel` + `cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001`.
  Plain `http://` endpoints are rejected on HTTPS pages to prevent mixed-content blocks.

---

### Where to Place New EEG Code (Merge-Safe Convention)
1. Place new adapter or DSP/FFT scripts inside `js/neuro/` (for example, `js/neuro/muse2-adapter.js` or `js/neuro/emotiv-adapter.js`).
2. Add their `<script>` tag strictly inside **`MODULE GROUP 1: NEUROFEEDBACK & EEG SUBSYSTEM`** in [index.html](index.html).
3. Keep all connection controls/status indicators inside `#eeg-preflight-card`, `#neuro-panel`, or [js/neuro/neuro-panel.js](js/neuro/neuro-panel.js) so `js/vr/` remains untouched.

---

### Device-Specific Quick-Start Guides
For concrete sensor layouts, SDK/protocol setup, signal-to-parameter formulas, Windows software links, and ready-to-adapt code templates for **Muse 2.0** and **Emotiv Insight 1.0**, see:
* [EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md](EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md)
