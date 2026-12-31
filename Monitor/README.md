# `Monitor/` — Emotiv Insight Python EEG Pipeline

> **Important:** This folder (`Monitor/`) is for the **Emotiv Insight** headset (**NOT** Muse 2).  
> For Muse 2, see **[../eeg/README.md](../eeg/README.md)**.

## Files in This Folder

| File | Purpose |
|---|---|
| `run_eeg_bridge.py` | Unified headless HTTP (`127.0.0.1:8001`) + WebSocket (`ws://127.0.0.1:8765`) bridge with `/api/eeg/info`, `--demo`, `--record-csv`, and `--quest-tunnel` |
| `emotiv_insight_attention_cognitive_load_monitor.py` | Cortex API worker, `v2` signal processor (`Pz/alpha` Attention, `T7/att_betaH` + `Pz/rel_theta` Load with `Pz_fallback`), artifact gates, optional Tkinter GUI, and 44-col CSV recorder |
| `spacefocus_ws_bridge.py` | Pure-Python RFC-6455 WebSocket server (`ws://127.0.0.1:8765`, no extra WS library needed) |
| `.env.example` | Template for your local `Monitor/.env` Cortex API credentials (**never commit `Monitor/.env`**) |

## Quick Commands (Windows 11 PowerShell)

```powershell
# Hardware-free demo test (no Emotiv account or headset needed)
.\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --demo --quest-tunnel

# Real Emotiv Insight (requires Emotiv Launcher Connected + Monitor/.env)
.\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --quest-tunnel

# Optional desktop GUI monitor (Tkinter + WS bridge)
.\.venv-win\Scripts\python.exe Monitor/emotiv_insight_attention_cognitive_load_monitor.py
```

## Full Documentation

- **Emotiv `v2` formulas, gates & CSV schemas:** **[../docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md](../docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md)**
- **Emotiv setup, `.env`, HTTP/WS contract & Load Benchmark:** **[../docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md](../docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md)**
- **From-zero Windows 11 setup & tunnels:** **[../SETUP_AND_RUN.md](../SETUP_AND_RUN.md)**
- **EEG analysis & statistical results:** **[../docs/analysis/EEG_ANALYSIS_RESULTS.md](../docs/analysis/EEG_ANALYSIS_RESULTS.md)**
