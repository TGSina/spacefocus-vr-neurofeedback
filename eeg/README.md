# `eeg/` — Muse 2 Python EEG Pipeline

> **Important:** This folder (`eeg/`) is for the **Muse 2** headset (**NOT** Emotiv Insight).  
> For Emotiv Insight, see **[../Monitor/README.md](../Monitor/README.md)**.

## Files in This Folder

| File | Purpose |
|---|---|
| `live_game.py` | Local HTTP server (`127.0.0.1:8001`) with `/api/eeg/info`, `/api/local-eeg/*`, raw CSV saving (`data/raw_eeg/`), `--replay-raw`, and `--quest-tunnel` CORS/Host support |
| `extract_parameters.py` | Shared Welch PSD scoring engine (`ParameterExtractor`) and CLI tool converting raw Muse 2 CSV → `*_features.jsonl` (`data/features/`) |
| `preprocessing_v3.py` | Active causal filtering (50 Hz notch + 1–45 Hz bandpass) and adaptive artifact quality checks *(standalone GUI `main()` requires optional `PyQt6` + `pyqtgraph`)* |
| `preprocessing.py` / `preprocessing_v2.py` | Earlier preprocessing iterations kept for reference |
| `acquisition.py` | Standalone Stage 3 raw Muse 2 CSV recorder & live PyQt6/pyqtgraph viewer *(requires optional `PyQt6` + `pyqtgraph`, not in `requirements.txt`)* |

## Quick Commands (Windows 11 PowerShell)

```powershell
# Hardware-free test (synthetic 256 Hz CSV)
.\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel

# Real Muse 2 (Terminal 1: stream LSL; Terminal 2: Space Focus server)
.\.venv-win\Scripts\python.exe -m muselsl stream
.\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel

# Offline feature extraction (CSV -> JSONL)
.\.venv-win\Scripts\python.exe eeg/extract_parameters.py examples/synthetic_eeg.csv
```

## Full Documentation

- **Muse 2 complete guide & formulas:** **[../docs/muse2/MUSE2_GUIDE.md](../docs/muse2/MUSE2_GUIDE.md)**
- **From-zero Windows 11 setup & tunnels:** **[../SETUP_AND_RUN.md](../SETUP_AND_RUN.md)**
- **EEG analysis & statistical results:** **[../docs/analysis/EEG_ANALYSIS_RESULTS.md](../docs/analysis/EEG_ANALYSIS_RESULTS.md)**
