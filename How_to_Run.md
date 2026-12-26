# How to Run — Space Focus (`quest3-all-eeg`)

One game link works for **Desktop**, **Meta Quest 3**, **Muse 2**, **Emotiv Insight**, or **Simulator**:

- **Game URL (GitHub Pages):** `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
- **Local EEG port:** `8001` (both Muse 2 and Emotiv use port `8001`)
- **Tunnel (HTTPS for Quest 3 / remote browser):** `tailscale funnel 8001`

The browser auto-detects which headset server is running when you click **Connect EEG**.

---

## 1. One-Time HTTPS Tunnel (for GitHub Pages / Quest 3)

Meta Quest 3 requires `https://` for both the game and the EEG server (`http://localhost:8001` does not work from Quest 3).

Keep this running in a terminal on the laptop connected to the EEG headset (Windows PowerShell or WSL2):

```bash
tailscale funnel 8001
```

Copy the printed `https://<machine>.<tailnet>.ts.net` URL (you only need to copy it once — Tailscale URLs stay the same).

> **Alternative (if your Wi-Fi allows port `7844`):** `cloudflared tunnel --url http://127.0.0.1:8001` and copy the `https://...trycloudflare.com` URL.

*(If you are testing **Desktop only** on the same laptop without GitHub Pages, skip the tunnel and open `http://127.0.0.1:8001/` directly in Chrome/Edge.)*

---

## 2. Option A — No Headset (Hardware-Free Test)

### Simulator Only
1. Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/` (Desktop or Quest 3).
2. Click **BEGIN FLIGHT →** (or **ENTER VR** on Quest 3).

### Muse 2 CSV Replay
```bash
# WSL2 / Linux (with conda env)
conda activate spacefocus-eeg
python eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel
```
```powershell
# Windows PowerShell
.\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel
```

### Emotiv Insight Demo Stream
```bash
# Works with standard Python 3 (no Emotiv hardware or credentials needed)
python3 Monitor/run_eeg_bridge.py --demo --quest-tunnel
```

---

## 3. Option B — Real Muse 2 Headset

Pair/turn on Muse 2 near the laptop (run Bluetooth commands on **Windows** if WSL2 cannot see your Bluetooth adapter).

1. **Terminal 1 — Start Muse 2 LSL stream:**
   ```bash
   muselsl list
   muselsl stream
   ```
   *(If `muselsl list` fails, pass the name/MAC shown by Bluetooth, e.g. `muselsl stream --name Muse-XXXX`.)*

2. **Terminal 2 — Start Space Focus Muse 2 server (port `8001`):**
   ```bash
   python eeg/live_game.py --quest-tunnel
   ```
   *(Windows: `.\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel`)*

3. **Terminal 3 — Expose HTTPS (if using GitHub Pages / Quest 3):**
   ```bash
   tailscale funnel 8001
   ```

4. **In Browser (Desktop or Quest 3):**
   - Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
   - Paste your `https://<machine>.<tailnet>.ts.net` URL into the top **LIVE EEG** box (or leave blank if viewing `http://127.0.0.1:8001/`)
   - Click **Connect EEG** → badge shows `MUSE 2` and selects **EEG Baseline Calibration**
   - Click **ENTER EEG CALIBRATION →** (obstacle-free 360° space while collecting **60 clean windows**, then launches automatically)

---

## 4. Option C — Real Emotiv Insight Headset

1. **One-time setup:**
   ```bash
   pip install -r requirements-emotiv.txt
   ```
   Copy `Monitor/.env.example` to `Monitor/.env` and fill in your `EMOTIV_CLIENT_ID` and `EMOTIV_CLIENT_SECRET` (never commit `Monitor/.env`).

2. **Connect headset in Emotiv Launcher** (Bluetooth or USB dongle, verify all 5 sensors have contact, especially **Pz**).

3. **Terminal 1 — Start Space Focus Emotiv server (port `8001` + local WS `8765`):**
   ```bash
   python Monitor/run_eeg_bridge.py --quest-tunnel
   ```

4. **Terminal 2 — Expose HTTPS (if using GitHub Pages / Quest 3):**
   ```bash
   tailscale funnel 8001
   ```

5. **In Browser (Desktop or Quest 3):**
   - Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
   - Paste your `https://<machine>.<tailnet>.ts.net` URL into the top **LIVE EEG** box (same URL as Muse 2!)
   - Click **Connect EEG** → badge shows `EMOTIV LIVE` (auto-detected)
   - Click **CAL 20s** then **ENTER EEG CALIBRATION →** (obstacle-free 360° VR while running the **20s resting calibration**, then launches automatically)

> **Optional (Desktop local-only):** inside the Judge Neuro-Simulation panel, **EMOTIV LIVE (WS)** can also connect directly to `ws://127.0.0.1:8765`. Note: browsers block `ws://` on `https://` pages — use the `https://` tunnel URL above on GitHub Pages / Quest 3.

---

## 5. Switching Headsets

Stop the running Python server (`Ctrl+C`), start the other headset's server on port `8001`, keep `tailscale funnel 8001` running, and click **Connect EEG** again. No URL or code change needed.

---

## 6. Automated Code Verification

```bash
node tools/test_improvements.js
```
