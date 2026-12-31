# Muse 2 Pipeline Guide (`eeg/`)

This guide explains how the **Muse 2** Python pipeline inside **`eeg/`** works: setup, CLI flags, preprocessing, exact formulas for the **2 direct EEG parameters**, why the other **3 parameters** are `null` from Muse 2, and offline `.jsonl` replay.

*(For step-by-step Windows 11 installation and Quest 3 / mobile tunnels, start with [../../SETUP_AND_RUN.md](../../SETUP_AND_RUN.md).)*

---

## 1. Quick Setup & Windows 11 Compatibility Note

1. **Install dependencies inside `.venv-win`:**
   ```powershell
   .\.venv-win\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv-win\Scripts\python.exe -m pip install "bitstring<5"
   ```
   > **Why `bitstring<5`?** During Windows testing, `muselsl 2.5.3` crashed with `bitstring 5.0.0` (`ValueError: The 'bytes' keyword has been removed. Use 'Bits.from_bytes(...)' instead.`). Installing `bitstring<5` resolves it cleanly.
2. **Close the Muse phone app** (Muse 2 supports only one Bluetooth connection at a time) and turn on Muse 2.
3. **Stream LSL (Terminal 1):**
   ```powershell
   .\.venv-win\Scripts\python.exe -m muselsl list
   .\.venv-win\Scripts\python.exe -m muselsl stream
   ```
   Wait for `Streaming...` (`TP9, AF7, AF8, TP10` at **256 Hz**). Or use [BlueMuse](https://github.com/kowalej/BlueMuse/releases) on Windows.
4. **Run Space Focus Muse 2 server (Terminal 2):**
   ```powershell
   .\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel
   ```
   Hardware-free check:
   ```powershell
   .\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel
   ```

---

## 2. `eeg/live_game.py` CLI Flags

| Flag | Default | Purpose |
|---|---|---|
| `--port` | `8001` | Local HTTP server port (shared auto-detect port) |
| `--replay-raw <csv>` | *(none)* | Replay a raw 256 Hz Muse 2 CSV instead of live LSL (creates no new recording) |
| `--replay-speed` | `1.0` | Playback speed multiplier for `--replay-raw` (must be positive) |
| `--output <dir>` | `data/raw_eeg` | Folder where live raw CSV recordings are saved as samples arrive |
| `--quest-tunnel` | off | Allows `*.trycloudflare.com` and `*.ts.net` `Host` headers + `https://tgsina.github.io` CORS origin |
| `--allow-host <host>` | `[]` | Add extra allowed `Host` header (repeatable; e.g. `.ts.net`) |
| `--allow-origin <origin>` | `[]` | Add extra allowed CORS `Origin` (repeatable; e.g. `https://your-fork.github.io`) |

---

## 3. Which Parameters Come Directly From Muse 2?

Muse 2 has **4 channels**: `TP9`, `AF7`, `AF8`, `TP10` (no central `Cz`/`C3`/`C4` electrodes and no dedicated EMG channel). Because of this, **exactly 2 of the 5 game parameters come directly from Muse 2 EEG**, while the other **3 output `null`**:

| Game Key | Muse 2 Output | Reason / How the Game Uses It |
|---|---|---|
| **`attention`** | **Direct EEG (`0.00–1.00`)** | Frontal `AF7`/`AF8` `θ/β` ratio relative to the 60-window baseline (lower `θ/β` = higher attention). |
| **`cognitiveLoad`** | **Direct EEG (`0.00–1.00`)** | Frontal `AF7`/`AF8` `θ` power relative to the 60-window baseline (higher `θ` = higher load). |
| **`relaxation`** | **`null`** | Ideal SMR (`12–15 Hz`) requires central sensors and dedicated EMG control, which Muse 2 lacks. Stays on game default (`0.60`) or Judge HUD slider. |
| **`fatigue`** | **`null`** | `eeg/extract_parameters.py` exports `thetaAlphaBaselineFold` as an offline diagnostic, but live Muse 2 leaves `fatigue` as `null` so it stays on game default (`0.15`) + collision hits (`+0.25` per hit in sim mode). |
| **`distractionLevel`** | **`null`** | Planned as timestamped distractor events + steering deviations (behavioral). Stays on game default (`0.30`) or Judge HUD slider. |

> **Important:** In Muse 2 mode, `attention` and `cognitiveLoad` sliders are **locked** in the Judge HUD while live streaming or `.jsonl` replay is active.

---

## 4. Exact Preprocessing & Scoring Formulas (`preprocessing_v3.py` & `extract_parameters.py`)

### Step 1: Causal Filtering (`EEGProcessor`, `fs = 256 Hz`)
- **50 Hz Notch filter:** `iirnotch(50, Q=30, fs=256)`
- **Bandpass filter:** 4th-order Butterworth `[1, 45] Hz` (`sosfilt` causal streaming filter)
- **Window length:** `2 s` (`512` samples) rolling buffer; evaluated every **`HOP = 128` samples (`0.5 s`, ~2 Hz)**.
- **Timestamp gap check:** If sample spacing fails `0 < dt < 1.5 / 256`, the filter and adaptive calibration reset cleanly.

### Step 2: Quality Checks & Adaptive Artifact Screening (`AdaptiveProcessor`)
Every channel (`TP9, AF7, AF8, TP10`) is checked per 2-second window:
- **Hard / raw & post-filter flags:** `CLIPPING_RISK` (`|x| >= 990 µV`), `FLATLINE` (`std < 0.5 µV`), `AMPLITUDE` (`ptp > 300 µV`), `JUMP` (`max |diff| > 100 µV`), `LINE_NOISE` (49–51 Hz power ratio `> 0.20` raw or `> 0.10` post-filter), `HF_NOISE` (45–100 Hz ratio `> 0.35`), `RAW_NOISE_SEVERE` (line `> 0.50` or HF `> 0.70`).
- **Adaptive calibration phase:** After collecting `>= 30` passing windows and `>= 20 s` elapsed, computes per-channel median and scaled MAD (`1.4826 × MAD`) on `[peak-to-peak, 1–4 Hz low power, 30–45 Hz high power]`. Thresholds are:
  `max(med + 6 × MAD, med × [2, 3, 3], [35, 8, 8])`
- **Adaptive suspect tags:** `EMG_SUSPECT`, `OCULAR_OR_MOTION_SUSPECT`, `TRANSIENT_SUSPECT`.
- **Gate requirement:** Both frontal channels **`AF7` and `AF8` must report `PASS`** to enter baseline calibration or emit `ready` scores.

### Step 3: Welch PSD Band Powers (`frontal_powers`)
- Compute Welch PSD separately on `AF7` and `AF8` (`nperseg = 256`, 1-second Hann segments, 50% overlap — default SciPy `welch`).
- **Average the two PSDs** (so phase differences cannot cancel EEG power).
- Integrate half-open bands (µV²):
  - **Theta ($\theta$):** `[4, 8) Hz`
  - **Alpha ($\alpha$):** `[8, 13) Hz`
  - **Beta ($\beta$):** `[13, 30) Hz`

### Step 4: Baseline Calibration (`60` Clean Windows, ~`52 s` Total)
- With clean continuous EEG: `2 s` warmup + `20 s` adaptive artifact calibration + `30 s` spectral baseline (`60` windows at `0.5 s`) = **`~52 seconds`**.
- During calibration, keep eyes open, sit still, relax your jaw, and blink normally.
- On each passing window, compute 3 log features:
  $$f_0 = \ln(\theta / \beta), \qquad f_1 = \ln(\theta), \qquad f_2 = \ln(\theta / \alpha)$$
- Once **`60`** clean windows are stored:
  $$\text{center}_k = \text{median}(f_k), \qquad \text{scale}_k = \max\big(1.4826 \cdot \text{MAD}(f_k),\ 0.1\big)$$

### Step 5: Live Normalized Scores (`status == "ready"`)
For each new clean window:
$$s_k = \text{clip}\!\left(0.5 + \frac{f_k - \text{center}_k}{6 \cdot \text{scale}_k},\ 0.0,\ 1.0\right)$$

- **Attention:** `attention = 1.0 - s_0` *(so lower $\theta/\beta$ maps to higher attention; `±3 × scale` hits `0` or `1`)*
- **Cognitive Workload:** `cognitiveLoad = s_1` *(higher frontal $\theta$ maps to higher workload)*
- **Diagnostic only (not sent to game fatigue):** `thetaAlphaBaselineFold = exp(f_2 - center_2)`

### Missing / Rejected Windows Behavior
- **During active flight:** Holds the last valid scores for up to **`2.0 seconds`**, then falls back to Simulator defaults until fresh `ready` windows arrive.
- **Stream silence `> 3 seconds`:** Waits for the Muse LSL stream to return and starts a fresh calibration.
- **Non-`ready` frames:** Always emit `null` for `parameters`.

---

## 5. Offline Feature Export & Replay (`.jsonl`)

Export a raw Muse 2 CSV to JSON Lines (`data/features/<stem>_features.jsonl`):

```powershell
.\.venv-win\Scripts\python.exe eeg/extract_parameters.py examples/synthetic_eeg.csv
# Or choose a custom path:
.\.venv-win\Scripts\python.exe eeg/extract_parameters.py path\to\raw.csv --output path\to\out.jsonl
```

To replay in the game:
1. Open the right-hand **`JUDGE NEURO-SIMULATION`** drawer.
2. Click **Load EEG recording (.jsonl)** and select the `*_features.jsonl` file.
3. Replay starts at the first `ready` window in sync with flight time (Pause pauses replay; Restart rewinds it).
4. Click **Return to simulation** to unlock manual sliders.

*(Note: `eeg/acquisition.py` and the standalone GUI `main()` inside `eeg/preprocessing_v3.py` require optional `PyQt6` and `pyqtgraph`, which are **not** listed in `requirements.txt`. Running `eeg/live_game.py` and `eeg/extract_parameters.py` works with `requirements.txt` alone.)*

---

## 6. Research References

- These scores are within-recording gameplay proxies (frontal theta has meta-analytic support for workload, while theta/beta varies with alertness and individual factors).
  - Workload meta-analysis: [PubMed 35128686](https://pubmed.ncbi.nlm.nih.gov/35128686/)
  - Theta/beta practice advisory: [PubMed 27760867](https://pubmed.ncbi.nlm.nih.gov/27760867/)
  - Muse electrode positions (`AF7, AF8, TP9, TP10`): [Muse FAQ](https://musehealth.ai/pages/faq)
