# Emotiv Insight Setup, Bridge & Protocol (`Monitor/`)

This guide covers installing **Emotiv Insight**, creating `Monitor/.env`, running **`Monitor/run_eeg_bridge.py`** (or the GUI monitor), the unified **HTTP `:8001` + WebSocket `:8765`** protocol, and the **2.5-minute Cognitive Load Benchmark**.

*(For the exact `v2` EEG formulas and CSV column definitions, see [EMOTIV_FORMULAS_AND_MAPPING.md](EMOTIV_FORMULAS_AND_MAPPING.md). For step-by-step Windows 11 beginner setup and Quest 3 tunnels, start with [../../SETUP_AND_RUN.md](../../SETUP_AND_RUN.md).)*

---

## 1. Cortex API Credentials (`Monitor/.env`)

1. Download and install **EMOTIV Launcher** from [emotiv.com](https://www.emotiv.com/) and sign in.
2. Power on **Emotiv Insight** and confirm it shows **Connected** in EMOTIV Launcher (via Bluetooth or Emotiv USB dongle). Moisten the felt sensor pads lightly — **`Pz`** is essential for Attention and Load, and **`T7`** improves Cognitive Load `v2`.
3. In the Emotiv Developer / Cortex portal, create an App to obtain your `Client ID` and `Client Secret`.
4. Copy `Monitor/.env.example` to `Monitor/.env`:
   ```powershell
   Copy-Item Monitor\.env.example Monitor\.env
   notepad Monitor\.env
   ```
   ```env
   EMOTIV_CLIENT_ID=your_emotiv_client_id
   EMOTIV_CLIENT_SECRET=your_emotiv_client_secret
   EMOTIV_SESSION_STATUS=open
   EMOTIV_SESSION_DEBIT=1
   SPACEFOCUS_WS_HOST=127.0.0.1
   SPACEFOCUS_WS_PORT=8765
   ```
5. **Security:** Never commit `Monitor/.env` or share your `EMOTIV_CLIENT_SECRET`. It is already listed in `.gitignore`. On first run, open **EMOTIV Launcher** and click **Approve** on the access popup.

---

## 2. Running the Emotiv Insight Server

### Option A — Unified Headless Bridge *(Recommended for GitHub Pages, Quest 3 & Mobile)*
Runs **both** the unified HTTP auto-detect server (`127.0.0.1:8001`) and the legacy WebSocket bridge (`ws://127.0.0.1:8765`):

```powershell
# Real Emotiv Insight
.\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --quest-tunnel

# Hardware-free Demo stream (no Emotiv account or headset needed)
.\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --demo --quest-tunnel
```

### Option B — Full Desktop Tkinter GUI Monitor (with WS Bridge)
```powershell
.\.venv-win\Scripts\python.exe Monitor/emotiv_insight_attention_cognitive_load_monitor.py
```

### `Monitor/run_eeg_bridge.py` CLI Flags

| Flag | Default | Purpose |
|---|---|---|
| `--http-port` | `8001` | Unified HTTP / auto-detect server port |
| `--no-http` | off | Disable HTTP server (run WebSocket only) |
| `--host` | `127.0.0.1` | WebSocket bind host (use `0.0.0.0` for LAN WS clients) |
| `--port` | `8765` | WebSocket bind port |
| `--no-ws` | off | Disable legacy WebSocket server |
| `--record-csv` | off | Also write the Python Monitor's 44-column CSV (`eeg_spacefocus_bridge_*.csv`; live mode only — ignored with `--demo`) |
| `--demo` | off | Emit synthetic Emotiv Insight packets without hardware |
| `--demo-cal-sec` | `20` | Calibration duration (seconds) in `--demo` mode |
| `--quest-tunnel` | off | Allow `*.ts.net` / `*.trycloudflare.com` hosts + `https://tgsina.github.io` CORS |
| `--allow-host` | `[]` | Add extra allowed `Host` header (repeatable) |
| `--allow-origin` | `[]` | Add extra allowed CORS `Origin` (repeatable) |

---

## 3. Unified HTTP (`:8001`) & WebSocket (`:8765`) Protocol Contract

### HTTP Endpoints (Used by `js/neuro/eeg-connector.js`)
- `GET /api/eeg/info` → `{"device": "emotiv", "name": "Emotiv Insight", "transport": "http-poll", "calibration": "20s", "calibrationSeconds": 20.0, "drivenParams": ["attention", "relaxation", "cognitiveLoad", "fatigue"], "mode": "live" | "demo", "wsUrl": "..."}` *(optional `wsUrl` omitted with `--no-ws`)*
- `POST /api/local-eeg/start` (header `X-EEG-Local: 1`) → starts session, returns `{"session": "<id>"}`
- `GET /api/local-eeg?session=<id>` → polled every `250 ms`, returns latest `eeg_sample`, `packetSeq`, `packetRateHz`, `status`
- `POST /api/local-eeg/calibrate?session=<id>` (`X-EEG-Local: 1`) → starts `20s` resting calibration
- `POST /api/local-eeg/event?session=<id>` (`X-EEG-Local: 1`, JSON body `{"event_type", "detail"}`) → logs gameplay event
- `POST /api/local-eeg/stop?session=<id>` (`X-EEG-Local: 1`) → stops session

### WebSocket Messages (`ws://127.0.0.1:8765`, Used by `js/neuro/eeg-bridge.js`)
- **Server → Game:**
  - Welcome: `{"type": "hello", "server": "spacefocus_eeg_bridge", "url": "ws://127.0.0.1:8765"}`
  - Keep-alive reply: `{"type": "pong"}`
  - Live packet (~`8 Hz`):
    ```json
    {
      "type": "eeg_sample",
      "timestamp_iso": "2026-12-22T16:48:01.123",
      "phase_label": "LIVE",
      "artifact_status": "CLEAN",
      "is_frozen": false,
      "pz_artifact_status": "CLEAN",
      "pz_is_frozen": false,
      "calibrated": true,
      "is_calibrating": false,
      "cal_progress": 100.0,
      "baseline_source": "CALIBRATED_20S",
      "game_params": {
        "attention": 0.7421,
        "relaxation": 0.6812,
        "cognitiveLoad": 0.5104,
        "fatigue_eeg": 0.1450,
        "distraction_source": "GAME"
      },
      "metrics": {
        "pz_alpha": 3.1240,
        "pz_theta": 4.2100,
        "pz_rel_theta": 0.2810,
        "pz_load_ta": 1.3476,
        "pz_alpha_log_z": -0.8200,
        "pz_rel_theta_z": 0.9400,
        "pz_focus_combo_z": 0.8800,
        "pz_load_log_z": 0.6520,
        "t7_att_betaH": 0.5120,
        "t7_att_betaH_log_z": -0.4400,
        "t7_is_frozen": false,
        "load_v2_source": "T7+Pz",
        "formula_version": "v2",
        "stillness_z": 0.0100,
        "betaH_gamma_af34": 1.1200,
        "att_log_z": 0.3400,
        "load_log_z": 0.4200
      },
      "bands": { "AF3/theta": 0.0, "...": 0.0, "AF4/gamma": 0.0 }
    }
    ```
- **Game → Server:**
  - `{"type": "start_calibration"}`
  - `{"type": "game_event", "event_type": "HIT", "detail": "..."}`
  - `{"type": "ping"}`
- Events sent by `js/game/game.js`: `EEG_CAL_START`, `HIT`, `SHIELD_WAVE`, `DISTRACTOR_BURST`, `LOAD_BENCH_START`, `LOAD_PHASE`, `LOAD_RATING`, `LOAD_BENCH_END`.
- **Stale check:** `EmotivBridgeClient` polls every `500 ms` and marks the link `stale` if no `eeg_sample` arrives for **`2000 ms`**.

---

## 4. Cognitive Load Benchmark (2.5 Minutes)

Built into the right-hand **`JUDGE NEURO-SIMULATION`** drawer (**`COGNITIVE LOAD BENCHMARK (2.5m)`**):
- Choose order **`EASY → HARD`** or **`HARD → EASY`** and click **`START`**.
- Runs an open-loop protocol (no Game Over, no Safe Dock, no Shield Wave) intended to keep **steering fixed at `0.75`** *(minor known code note: `game.js` currently passes `steeringFactor: 0.75` while `ship.js` reads `speedFactor`, so ship speed still tracks `attention` — see [../architecture/EEG_ARCHITECTURE.md](../architecture/EEG_ARCHITECTURE.md))*:
  1. `LOAD_REST_1` (`20s` crosshair `+`, auto-triggers `20s` EEG calibration if connected)
  2. First play block (`45s`): `LOAD_EASY` (`density=1, speedScale=0.75, intervalScale=1.65, distraction=0.0`) or `LOAD_HARD` (`density=3, speedScale=1.55, intervalScale=0.48, distraction=0.80`)
  3. Effort rating (`10s` or click/`1–9` keys: `1` = Very Easy … `9` = Extreme)
  4. Second play block (`45s`) + second effort rating (`10s`)
  5. `LOAD_REST_2` (`20s` crosshair `+`)
- Automatically records and downloads an **80-column CSV** prefixed `spacefocus_loadbench_*.csv`.
- Cancel anytime with **`CANCEL`** or **`Escape`**.

---

## 5. Notes for AR / External Game Clients

If adapting this bridge to a separate AR or Unity/Godot/Unreal client:
- Do **not** point a headset/phone at `ws://127.0.0.1:8765` wirelessly — use Tailscale Funnel (`https://...`), Cloudflare Tunnel (`https://...`), LAN `--host 0.0.0.0`, or USB `adb reverse tcp:8765 tcp:8765` (`tcp:8001` for HTTP).
- On `https://` pages, browsers block plain `http://` and `ws://` (mixed content).
- Avoid full-screen blurred fog (`backdrop-filter: blur`) over camera passthrough in AR; use vignette rings or reduced hologram clarity instead.
- Scale corridor bounds proportionally if the AR play area differs from `X ∈ [-6.5, 6.5], Y ∈ [-3.5, 3.5]`.

---

## 6. Cortex Error Codes (Quick Reference)

| Code | Meaning / Fix |
|---|---|
| `-32000` | Cortex internal / cloud connection error (check internet/VPN, restart Launcher) |
| `-32001` | App not approved — open **EMOTIV Launcher** and click **Approve** |
| `-32004` | Headset turned off or disconnected |
| `-32005` | Previous session still open |
| `-32006` / `-32019` | License or `localQuota` issue (use `EMOTIV_SESSION_STATUS=open`) |
| `-32014` / `-32015` | Invalid or expired token |
| `-32016` | Requested stream outside license scope |
| `-32021` | Wrong `EMOTIV_CLIENT_ID` or `EMOTIV_CLIENT_SECRET` in `Monitor/.env` |
| `-32024` | License expired |
