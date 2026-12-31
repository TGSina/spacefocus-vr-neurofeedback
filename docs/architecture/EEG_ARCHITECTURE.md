# EEG & Game Subsystem Architecture (`quest3-all-eeg`)

This document explains how Space Focus separates **EEG acquisition (`js/neuro/`)**, **3D/WebXR rendering (`js/vr/`)**, and **core game orchestration (`js/game/`)**, plus the shared port-`8001` HTTP contract used by both **Muse 2 (`eeg/`)** and **Emotiv Insight (`Monitor/`)**.

---

## 1. High-Level Data Flow

```text
  Muse 2 (eeg/live_game.py)     OR     Emotiv Insight (Monitor/run_eeg_bridge.py)
               │                                      │
               └───────────── http(s)://...:8001 ─────┘
                             GET  /api/eeg/info
                             POST /api/local-eeg/start
                             GET  /api/local-eeg?session=...
                             POST /api/local-eeg/calibrate?session=...  (Emotiv)
                             POST /api/local-eeg/event?session=...      (Emotiv)
                             POST /api/local-eeg/stop?session=...
                                    │
                                    ▼
                     js/neuro/eeg-connector.js (UnifiedEegConnector)
                      ├─ Auto-detects headset (HTTP 404 → Muse 2 fallback)
                      ├─ Blocks plain http:// & ws:// on https:// pages
                      ├─ Saves last 2 EEG URLs in localStorage
                      └─ Routes to LiveEEG (Muse 2) or Emotiv HTTP / WS
                                    │
                                    ▼
                     js/neuro/signal-acquisition.js + neurofeedback.js
                      └─ Normalized [0.00–1.00] signals:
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

### Strict Isolation Rules
- **`js/vr/`** never parses LSL/Cortex packets or runs FFT math — it receives plain numeric directives (`speedFactor`, `responsiveness`, `speedScale`, `density`, `isHighFocus`, `noiseOpacity`). Only `js/vr/vr-cockpit-hud.js` displays plain EEG telemetry/status strings and waveforms.
- **`js/neuro/`** contains zero A-Frame or Three.js dependencies.
- **`eeg/`** = **Muse 2** Python pipeline; **`Monitor/`** = **Emotiv Insight** Python pipeline. Code folder names are preserved to avoid breaking scripts, imports, and existing commands.

---

## 2. Device Integration Comparison

| Feature | **Muse 2** (`eeg/live_game.py`) | **Emotiv Insight** (`Monitor/run_eeg_bridge.py`) |
|---|---|---|
| **Driven Live by EEG** | `attention`, `cognitiveLoad` (2 direct) | `attention` (`v2`), `cognitiveLoad` (`v2`), `relaxation` (EEG+EMG), `fatigue` (EEG drift + hit offset) |
| **Game / Panel Driven** | `relaxation`, `fatigue`, `distractionLevel` (`null` from server) | `distractionLevel` (`GAME` 26s wave + level boost) |
| **Calibration** | `60` clean windows (~`52 s`, `AF7` + `AF8` `PASS`) | `20 s` resting baseline (`CAL 20s`; `T7` fallback to `Pz_fallback`) |
| **HTTP Polling Rate** | `450 ms` | `250 ms` (+ optional local WS `ws://127.0.0.1:8765`) |
| **Hardware-Free Mode** | `--replay-raw examples/synthetic_eeg.csv` | `--demo` |
| **Recording Output** | Raw CSV in `data/raw_eeg/` → `extract_parameters.py` `.jsonl` | Browser **80-col CSV** (`REC CSV`) + optional `--record-csv` (44-col Python CSV) |
| **Detailed Docs** | [../muse2/MUSE2_GUIDE.md](../muse2/MUSE2_GUIDE.md) | [../emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md](../emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md) |

---

## 3. Shared Port-`8001` Auto-Detect Contract (`--quest-tunnel`)

Both Python servers share identical `--quest-tunnel` defaults:
- **Allowed `Host` Headers:** `127.0.0.1:8001`, `localhost:8001`, `*.ts.net`, `*.trycloudflare.com`
- **Allowed CORS Origin:** `https://tgsina.github.io`
- **Required Header on `POST`:** `X-EEG-Local: 1`

`GET /api/eeg/info` returns:
```json
{
  "device": "muse2",
  "name": "Muse 2",
  "transport": "http-poll",
  "calibration": "60-windows",
  "baselineTarget": 60,
  "drivenParams": ["attention", "cognitiveLoad"],
  "mode": "live"
}
```
or for Emotiv Insight:
```json
{
  "device": "emotiv",
  "name": "Emotiv Insight",
  "transport": "http-poll",
  "calibration": "20s",
  "calibrationSeconds": 20.0,
  "drivenParams": ["attention", "relaxation", "cognitiveLoad", "fatigue"],
  "mode": "live",
  "wsUrl": "ws://127.0.0.1:8765"
}
```
*(Optional `wsUrl` is omitted when running with `--no-ws`.)*

---

## 4. Extending With a New EEG Headset

1. Serve `/api/eeg/info` and `/api/local-eeg/*` on port `8001` with `--quest-tunnel` Host/CORS checks, **or** add a new JS adapter under `js/neuro/` and load its `<script>` inside **`MODULE GROUP 1`** in `index.html`.
2. Feed normalized `[0, 1]` scalars via `game.neuro.ingestExternalSignals(...)` or `game.neuro.setSignalProvider(provider)`.
3. Keep any new controls inside `#eeg-preflight-card` or `#neuro-panel`.

---

## 5. Known Minor Non-Blocking Notes

- **`tools/test_stage3_offline.py`:** Legacy offline test script targeting older Stage 3 values; use **`node tools/test_improvements.js`** (**24 / 24** suites) for current verification.
- **`requirements.txt` + `muselsl 2.5.3`:** Does not currently pin `bitstring<5`. On Windows 11 with `muselsl 2.5.3`, run `pip install "bitstring<5"` (documented in [../../SETUP_AND_RUN.md](../../SETUP_AND_RUN.md)).
- **`js/neuro/neuro-effects.js` vs `js/game/workflow-settings.js`:** `neuro-effects.js` contains base fallback values (e.g. `requiredFocusDuration = 3.5`, raw `fatigue >= 0.85`), while `game.js` applies active `WorkflowSettings` (`Relaxed Default` default: `shieldFocusSec = 15`, `safeDockSustainedSec = 10`, etc.).
- **`js/game/game.js` Load Benchmark `steeringFactor` vs `speedFactor`:** `getLoadBenchModifiers()` intends fixed steering (`0.75`), and `game.js` attaches `steeringFactor: 0.75` onto `flightDirectives`, whereas `js/vr/ship.js` reads `flightInput.speedFactor` — so ship speed currently still tracks `attention`.
- **`docs/analysis/eeg_master_comprehensive_analysis.ipynb` `resolve_data_dir()`:** Checks `.`, `Monitor`, and `../Monitor` relative to Jupyter's working directory (not `../../Monitor`), so when opened from `docs/analysis/`, CSVs must be in `docs/analysis/` or Jupyter must use the repo root as its working directory.
- **Mobile UI caveats (`style.css` & `js/game/ui-hud.js`):** On Android (`body.android-device`), `#neuro-panel .neuro-note` is hidden (`display: none`), hiding Muse 2/Emotiv live status/waveform boxes inside the flight drawer (use Pause → `#eeg-preflight-card` instead). On iOS Safari, `detectAndroidDevice()` returns `false`, so iOS renders the desktop layout with no on-screen touch joystick.
- **`Monitor/run_eeg_bridge.py` `--record-csv` in `--demo` mode:** Silently ignored when `--demo` is enabled (live mode only).
- **`eeg/acquisition.py` & `eeg/preprocessing_v3.py` standalone GUIs:** Require optional `PyQt6` and `pyqtgraph` (not included in `requirements.txt`); `eeg/live_game.py` and `eeg/extract_parameters.py` work with `requirements.txt` alone.
- **`js/vr/distractors.js` top comment:** Mentions legacy ship bounds; actual bounds are `[-6.5, +6.5] × [-3.5, +3.5]` on desktop/Android and `[-9.2, +9.2] × [-5.0, +5.0]` on Quest 3 VR (`js/vr/ship.js`).
