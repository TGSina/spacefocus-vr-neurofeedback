# EEG Architecture & Integration (`quest3-all-eeg`)

This document describes the modular boundary between **EEG acquisition (`js/neuro/`)**, **3D/WebXR rendering (`js/vr/`)**, and **game orchestration/UI (`js/game/`)**, plus the unified port-`8001` contract shared by **Muse 2** and **Emotiv Insight**.

---

## 1. Subsystem Separation

```text
  [Muse 2 (eeg/live_game.py)]   OR   [Emotiv Insight (Monitor/run_eeg_bridge.py)]
             │                                    │
             └──────────── http(s)://...:8001 ────┘
                           GET /api/eeg/info
                           POST /api/local-eeg/start
                           GET  /api/local-eeg?session=...
                           POST /api/local-eeg/calibrate?session=...  (Emotiv)
                           POST /api/local-eeg/event?session=...      (Emotiv)
                           POST /api/local-eeg/stop?session=...
                                  │
                                  ▼
                   js/neuro/eeg-connector.js (UnifiedEegConnector)
                    ├─ Auto-detects device (404 → Muse 2 fallback)
                    ├─ Blocks http:// & ws:// on https:// pages
                    └─ Routes to LiveEEG (Muse 2) or Emotiv HTTP/WS
                                  │
                                  ▼
                   js/neuro/signal-acquisition.js + neurofeedback.js
                    └─ Normalized [0.00–1.00] scalars:
                       { attention, relaxation, cognitiveLoad, fatigue, distractionLevel }
                                  │
                                  ▼
                   js/neuro/neuro-effects.js
                    └─ Renderer-agnostic NeuroDirectives
                       { flight, visuals, progression, obstacles, distractors }
                       ┌──────────┴──────────┬──────────────┐
                       ▼                     ▼              ▼
                 js/game/game.js         js/vr/*.js    js/game/ui-hud.js
```

* **`js/vr/`** never reads raw EEG packets, LSL/Cortex streams, or FFT math — it consumes plain directives (`speedFactor`, `responsiveness`, `speedScale`, `density`, `isHighFocus`, `noiseOpacity`). Only `js/vr/vr-cockpit-hud.js` displays plain EEG calibration status text.
* **`js/neuro/`** has zero A-Frame / Three.js code.
* **Quest 3 `js/vr/` hand-tracking fixes** remain completely intact (`git diff quest3-compatible-true-vr -- js/vr/xr-input.js ...` is empty).

---

## 2. Device Mapping Comparison

| Game Parameter | Muse 2 (`eeg/live_game.py`) | Emotiv Insight (`Monitor/run_eeg_bridge.py`) |
|---|---|---|
| **Driven Live** | `attention`, `cognitiveLoad` | `attention`, `relaxation`, `cognitiveLoad`, `fatigue` (`+ hitFatigueOffset`) |
| **Game / Panel Driven** | `relaxation`, `fatigue`, `distractionLevel` | `distractionLevel` (26s wave + level boost) |
| **Calibration** | `60` clean windows (~52 s, frontal AF7/AF8 pass) | `20 s` resting baseline (`CAL 20s`, `v2`: pure `Pz/α` att + `T7/att_βH` + `Pz` rel-θ load w/ `Pz` fallback) |
| **Transport** | HTTP polling (`450 ms`) | HTTP polling (`250 ms`) + optional local WS (`ws://127.0.0.1:8765`) |
| **Hardware-Free Test** | `--replay-raw examples/synthetic_eeg.csv` | `--demo` |
| **Raw CSV / Logs** | `data/raw_eeg/` (`eeg/extract_parameters.py` → `.jsonl`) | Browser 80-col CSV (`REC CSV` button) + optional `--record-csv` |
| **Detailed Notes** | [../eeg/README.md](../eeg/README.md) | [../Monitor/EMOTIV_FORMULAS_AND_MAPPING.md](../Monitor/EMOTIV_FORMULAS_AND_MAPPING.md) |

---

## 3. Shared HTTP Auto-Detect Contract (`:8001`)

Both Python servers enable `--quest-tunnel` with identical defaults:
* **Allowed Hosts:** `127.0.0.1:8001`, `localhost:8001`, `*.ts.net`, `*.trycloudflare.com`
* **Allowed CORS Origins:** `https://tgsina.github.io`
* **Custom header on `POST`:** `X-EEG-Local: 1`

`GET /api/eeg/info` returns:
```json
{ "device": "muse2",  "transport": "http-poll", "calibration": "60-windows", "baselineTarget": 60, "drivenParams": ["attention", "cognitiveLoad"], "mode": "live" }
```
or
```json
{ "device": "emotiv", "transport": "http-poll", "calibration": "20s", "mode": "live" }
```

---

## 4. Extending With Another EEG Device

1. Serve `/api/eeg/info` + `/api/local-eeg/*` on port `8001` (with `--quest-tunnel` CORS/Host checks), **or** place a new JS adapter inside `js/neuro/` and register its `<script>` tag strictly in **`MODULE GROUP 1`** of `index.html`.
2. Push normalized `[0, 1]` scalars via `game.neuro.ingestExternalSignals(...)` or `game.neuro.setSignalProvider(provider)`.
3. Keep all UI controls inside `#eeg-preflight-card` or `#neuro-panel`.
