# Muse 2 EEG features for Space Focus

## Live EEG on the PC

Start one Muse EEG stream using your usual LSL streamer. In a separate
PowerShell window, use the Python environment that has NumPy, SciPy and pylsl.
On the current Windows setup:

```powershell
& "$env:USERPROFILE\anaconda3\python.exe" eeg/live_game.py
```

Open [the live game](http://127.0.0.1:8001/) and choose **Connect Live EEG**
at the top of the right-hand panel. Wait for the calibration progress to
complete, then use **Begin Flight**. The first valid windows control attention
and cognitive workload. Use **Show EEG** to inspect the last five seconds of
raw waveform, or **Hide EEG** to hide the chart while scoring and recording
continue. **Stop Live EEG** ends the recording and restores simulator controls.
Connect again for a new participant and baseline. Press Ctrl+C in the server
terminal to shut it down.

The local server saves each live session to `data/raw_eeg/` as samples arrive.
If the Muse stream is lost for three seconds, the game waits for it to return
and starts a fresh calibration. During an active flight, a rejected or missing
window holds the most recent valid scores for up to two seconds, then uses the
game defaults until fresh scores arrive.

For a hardware-free check of the live interface, run the same server with
`--replay-raw data/raw_eeg/eeg_20261205_100438_991800Z.csv`. The interface labels
this as a test recording. It runs the same calibration and scoring pipeline
and creates no new EEG recording. Use `--port 8002` to run a test server
alongside the normal server.

## Extract features from a saved recording

Run the extractor from the project root using the Python environment for
`preprocessing_v3.py`. The offline extractor needs NumPy and SciPy.

```powershell
python eeg/extract_parameters.py data/raw_eeg/eeg_20261201_141545_404017Z.csv
```

By default the command creates a new file under `data/features/` with the
recording's stem and a `_features.jsonl` suffix. Use `--output` to choose another
path. Each line is a JSON object with the end timestamp from the EEG stream,
the window status, per-channel quality flags, spectral features, and a
`parameters` object named to match the A-Frame game.

| Game key | Output from this stage |
|---|---|
| `attention` | Experimental 0–1 score. A lower frontal theta/beta power ratio gives a higher score. |
| `cognitiveLoad` | Experimental 0–1 score. Higher frontal theta power gives a higher score. This follows the game README's EEG proxy. The game design document also describes response timing and obstacle exposure. |
| `fatigue` | `null`. The feature fields include frontal theta/alpha and its fold change from the baseline. The design combines its trend with the previous five minutes of gameplay errors. |
| `relaxation` | `null`. The design calls for central 12–15 Hz SMR and muscle activity. The recording contains AF7, AF8, TP9 and TP10 and has no dedicated EMG channel. [Muse electrode locations](https://musehealth.ai/pages/faq) |
| `distractionLevel` | `null`. The design calls for timestamped distractor events and steering deviations. |

These are within-recording gameplay proxies. Frontal theta has research support
as a workload feature, and theta/beta varies with several factors including
alertness. [Workload meta-analysis](https://pubmed.ncbi.nlm.nih.gov/35128686/)
[Theta/beta practice advisory](https://pubmed.ncbi.nlm.nih.gov/27760867/)

## Window and baseline

- Replay the raw, nominal 256 Hz EEG through the causal filters and adaptive
  artifact checks in `preprocessing_v3.py`. Report at 128-sample intervals
  (about twice per second) and require both AF7 and AF8 to pass over the
  2-second window. A timestamp discontinuity restarts the v3 filter and quality
  calibration. The game's own warmup is independent.
- Estimate a Welch power spectrum for each frontal channel with 1-second Hann
  segments and 50% overlap. Average the two spectra and integrate the
  half-open bands theta 4–8 Hz, alpha 8–13 Hz and beta 13–30 Hz. Band powers are
  in µV². Diagnostic features appear during baseline collection as soon as
  both frontal channels pass.
- Use the first 60 passing windows as the session reference. For a new
  recording, keep the initial baseline period eyes-open, still and task-free
  while the quality and score baselines complete. With continuous clean EEG
  the two stages take about 52 seconds in total. Time with rejected windows can
  extend calibration. Conditions during calibration determine what a score
  of 0.5 represents.
- Center each log feature on its baseline median. For attention and workload,
  scale deviations using the baseline median absolute deviation (scaled by
  1.4826 and floored at 0.1 log units). Map ±3 of those scale units to the
  ends of the game range, clip to 0–1 and reverse the direction for attention.
  `thetaAlphaBaselineFold` is the current ratio divided by the exponentiated
  median of the baseline log ratios.
- Only `ready` frames carry game scores. During warmup, calibration or
  rejected windows, game values are `null`. A consumer should treat each
  `null` as unavailable. The exported file can be used to develop playback
  or a live bridge to the A-Frame game.

## Quest 3 WebXR & HTTPS Tunnels (`quest3-muse2`)

### Why HTTPS instead of `localhost`?
* Inside Meta Quest 3 Browser, `http://127.0.0.1:8001` refers to **the Quest 3 itself**, not the laptop connected to Muse 2.
* WebXR requires **`https://`** (plain `http://` LAN IPs disable immersive VR).
* When opening the game on GitHub Pages (`https://tgsina.github.io/...`), browsers block plain `http://` EEG requests (mixed content).

### 1. Start Muse 2 Bluetooth → LSL (Windows Laptop)
Power on Muse 2 (disconnect any phone app first), then in Windows PowerShell (Python 3.11 env):
```powershell
.\.venv-win\Scripts\python.exe -m muselsl list
.\.venv-win\Scripts\python.exe -m muselsl stream
```
*(Or use [BlueMuse](https://github.com/kowalej/BlueMuse/releases). For hardware-free testing, skip this step and pass `--replay-raw examples/synthetic_eeg.csv` to `eeg/live_game.py`.)*

### 2A. Share over HTTPS with Tailscale Funnel *(Recommended — permanent URL, port `443`)*
```powershell
# Terminal 2: live EEG server allowing *.ts.net + https://tgsina.github.io CORS
.\.venv-win\Scripts\python.exe eeg/live_game.py --allow-host .ts.net --allow-origin https://tgsina.github.io

# Terminal 3: expose port 8001 over HTTPS (requires Tailscale Funnel enabled in admin dashboard)
tailscale funnel 8001
```

### 2B. Share over HTTPS with Cloudflare Quick Tunnel (`cloudflared`)
```powershell
# Terminal 2: live EEG server allowing *.trycloudflare.com + https://tgsina.github.io CORS
.\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel

# Terminal 3: free trusted HTTPS URL (requires outbound TCP 7844 & normal SRV DNS)
cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001
```
Wait for `INF Registered tunnel connection ... protocol=http2`. If your Wi-Fi ISP blocks port `7844` or a VPN breaks SRV DNS, use **Tailscale Funnel** above.

### 3. Connect & Calibrate Inside 360° VR
* **GitHub Pages (cross-origin):** Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/` on Quest 3, paste the `https://...ts.net` or `https://...trycloudflare.com` URL into the **top** **MUSE 2 LIVE EEG** card, and click **Connect Muse 2**. For custom forks, pass `--allow-origin https://<your-origin>` and `--allow-host <suffix>`.
* **Same-Origin:** Open the printed `https://...` tunnel URL directly on Quest 3 and leave **EEG Server URL** blank.
* **60-Window VR Calibration:** Connecting a live session automatically selects **EEG Baseline Calibration** mode. Click **ENTER EEG CALIBRATION →** (or **ENTER VR**) to look around obstacle-free 360° space while the **60 clean windows** progress bar and `AF7`/`AF8` contact hints update live in both the 2D banner and the VR HUD; obstacles begin automatically once locked. Click **Continue without EEG** anytime to run in Simulator mode.
