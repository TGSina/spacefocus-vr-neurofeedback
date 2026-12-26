# How to Run — Complete From-Zero Guide (`quest3-all-eeg`)

One game link works for **Desktop**, **Meta Quest 3**, **Muse 2**, **Emotiv Insight**, or **Simulator**:

- **GitHub Pages (HTTPS):** `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
- **Local EEG port (both headsets):** `http://127.0.0.1:8001`
- **Auto-detect endpoint:** `GET /api/eeg/info`

When you click **Connect EEG**, the browser automatically detects whether **Muse 2** or **Emotiv Insight** is running on port `8001`.

---

## 0. Fast Path: Open the Game Right Now (No Hardware)

- **Desktop browser:** Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/` in Chrome/Edge → pick ship/theme/view → click **BEGIN FLIGHT →**.
- **Meta Quest 3 browser:** Open the same URL in **Meta Quest Browser** → click **ENTER VR** (or **BEGIN FLIGHT →**). Works immediately in **Simulator mode** with Touch Plus controllers or automatic Hand Gestures.

*(Optional local static run without EEG: `python -m http.server 8000` and open `http://localhost:8000`.)*

---

## 1. Install Prerequisites (From Zero)

> **Windows vs. WSL2:** If you are connecting a real **Muse 2** or **Emotiv Insight** over Bluetooth, run the Bluetooth tools and Python EEG server on **Windows** (WSL2 does not pass through laptop Bluetooth reliably). Hardware-free replay/demo works on either Windows or Linux/WSL2.

### Windows (PowerShell)
```powershell
# 1. Python 3.11 + Node.js (optional, only for automated tests)
winget install -e --id Python.Python.3.11
winget install -e --id OpenJS.NodeJS.LTS

# 2. HTTPS tunnel tool (pick Tailscale — recommended; Cloudflare optional)
winget install -e --id Tailscale.Tailscale
winget install -e --id Cloudflare.cloudflared   # optional

# 3. Android Platform Tools (ONLY if connecting Quest 3 by USB-C cable)
winget install -e --id Google.PlatformTools

# 4. Clone / enter repo & create Python virtual environment
cd G:\WebXR\Projects\spacefocus-vr-neurofeedback
py -3.11 -m venv .venv-win
.\.venv-win\Scripts\python.exe -m pip install --upgrade pip

# 5. Install Muse 2 dependencies (numpy, scipy, pylsl, muselsl, bleak)
.\.venv-win\Scripts\python.exe -m pip install -r requirements.txt

# 6. Install Emotiv Insight dependency (websocket-client)
.\.venv-win\Scripts\python.exe -m pip install -r requirements-emotiv.txt
```

### WSL2 / Linux (for replay/demo or native Linux Bluetooth)
```bash
conda create -n spacefocus-eeg python=3.11 -y
conda activate spacefocus-eeg
pip install -r requirements.txt -r requirements-emotiv.txt
```

---

## 2. Connect & Run Your EEG Headset

### Option A — Muse 2 (Bluetooth + CLI or GUI)

1. **Power on Muse 2** (LED blinking). Disconnect the Muse phone app — Muse 2 only allows **one** Bluetooth connection at a time.
2. **Start the LSL stream (Terminal 1 — keep running):**
   - **CLI (PowerShell):**
     ```powershell
     .\.venv-win\Scripts\python.exe -m muselsl list
     .\.venv-win\Scripts\python.exe -m muselsl stream
     ```
     *(If `list` returns multiple or needs a target: `.\.venv-win\Scripts\python.exe -m muselsl stream --name Muse-XXXX` or `--address AA:BB:CC:DD:EE:FF`.)*
     Wait until you see `Streaming EEG...` (`TP9, AF7, AF8, TP10` at **256 Hz**).
   - **GUI alternative (Windows):** Install [BlueMuse](https://github.com/kowalej/BlueMuse/releases), click **Start Streaming** on your Muse 2 headset.
   - *(Tip: Muse 2 also connects directly through `muselsl` BLE — you usually do NOT need to manually pair it in Windows Settings; if Windows holds a stale pairing, remove it there first.)*
3. **Start the Space Focus Muse 2 runner (Terminal 2 — keep running):**
   - **Real Muse 2:**
     ```powershell
     .\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel
     ```
   - **Hardware-free test (CSV replay):**
     ```powershell
     .\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel
     ```
   *(Linux/WSL2: replace `.\.venv-win\Scripts\python.exe` with `python` inside `conda activate spacefocus-eeg`.)*

---

### Option B — Emotiv Insight (Emotiv Launcher GUI + Cortex API)

1. **Install Emotiv Launcher GUI:** Download and install from [emotiv.com](https://www.emotiv.com/) (EMOTIV Launcher / App). Sign in.
2. **Connect Emotiv Insight:**
   - Power on the headset and connect via **Bluetooth** or the **Emotiv USB dongle**.
   - In **Emotiv Launcher**, confirm the headset shows **Connected** and check sensor contact quality (lightly moisten felt pads if needed — **Pz** is the key parietal sensor for focus/load).
3. **One-time Cortex API credentials:**
   - Create an App in the Emotiv Developer / Cortex portal to get a `Client ID` and `Client Secret`.
   - Copy `Monitor/.env.example` → `Monitor/.env` and fill in:
     ```env
     EMOTIV_CLIENT_ID=your_emotiv_client_id
     EMOTIV_CLIENT_SECRET=your_emotiv_client_secret
     EMOTIV_SESSION_STATUS=open
     ```
     *(Never commit `Monitor/.env` — it is already in `.gitignore`.)*
4. **Start the Space Focus Emotiv runner (Terminal 1 — keep running):**
   - **Real Emotiv Insight:**
     ```powershell
     .\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --quest-tunnel
     ```
     *(On first run, open **Emotiv Launcher** and click **Approve** on the access popup.)*
   - **Hardware-free test (Demo stream — no Emotiv account or headset needed):**
     ```powershell
     python3 Monitor/run_eeg_bridge.py --demo --quest-tunnel
     ```
   This starts both the unified HTTP server (`127.0.0.1:8001`) and a local WebSocket bridge (`ws://127.0.0.1:8765`).

---

## 3. Verify the Python EEG Runner Is Running

Before touching the headset/tunnel, check port `8001` from another terminal or desktop browser:

- **Browser:** Open `http://127.0.0.1:8001/api/eeg/info`
- **PowerShell:**
  ```powershell
  Invoke-RestMethod http://127.0.0.1:8001/api/eeg/info
  ```
- **Bash / WSL2:**
  ```bash
  curl http://127.0.0.1:8001/api/eeg/info
  ```

Expected JSON:
- **Muse 2:** `{"device": "muse2", ..., "baselineTarget": 60, "mode": "live" | "recording"}`
- **Emotiv Insight:** `{"device": "emotiv", ..., "calibration": "20s", "mode": "live" | "demo"}`

If you get `Connection refused`, the Python runner is not running or exited — check Terminal 2 (Muse 2) or Terminal 1 (Emotiv) for errors (common causes: `muselsl stream` not started yet, Emotiv Launcher closed, or another server already holding port `8001`).

---

## 4. Connect Laptop (`127.0.0.1:8001`) to Meta Quest 3 or GitHub Pages

Why not just type `http://127.0.0.1:8001` in Quest 3 wirelessly?
1. Inside Quest 3 Browser, `127.0.0.1` means **the Quest 3 itself**, not your laptop.
2. WebXR requires **`https://`** (or `localhost` via ADB USB).
3. GitHub Pages (`https://...`) blocks plain `http://` requests (mixed content).

Pick **one** of the 3 connection paths below:

### Path 1 — Tailscale Funnel *(Recommended for Wireless Quest 3 — Permanent HTTPS URL)*
Uses port `443`, survives restarts with the **same permanent URL**, and works on networks that block Cloudflare's port `7844`.
1. Open Tailscale and sign in (first time only: enable **HTTPS Certificates** and **Funnel** in the Tailscale Admin Console → DNS / Access Controls).
2. In a new terminal (keep running):
   ```powershell
   tailscale funnel 8001
   ```
3. Copy the printed URL: `https://<your-pc>.<your-tailnet>.ts.net`
4. *(Check from phone/desktop browser: open `https://<your-pc>.<your-tailnet>.ts.net/api/eeg/info` — you should see the JSON from Step 3.)*

### Path 2 — Cloudflare Quick Tunnel *(Alternative — No Account Needed)*
Requires outbound port **`7844`** and working SRV DNS (if your Wi-Fi or VPN blocks `7844`, use Path 1 Tailscale Funnel instead).
```powershell
cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001
```
Wait until you see **`INF Registered tunnel connection ... protocol=http2`**, then copy the printed `https://<random>.trycloudflare.com` URL.

### Path 3 — USB-C Cable (Wired Quest 3 + `adb reverse`, No Internet/Tunnel Needed)
Works with a **USB-C data cable** OR a **USB-C to USB-A (USB 2.0/3.0) data adapter** plugged into your laptop (charge-only cables will NOT work).
1. Enable **Developer Mode** on your Meta Quest 3 (via the Meta Horizon phone app → Headset Settings → Developer Mode).
2. Plug Quest 3 into the laptop and put on the headset → tap **Allow** on the **USB Debugging** prompt (check *Always allow*).
3. In PowerShell / Terminal, verify the headset is visible:
   ```powershell
   adb devices
   ```
   *(Must show `<serial>   device` — not `unauthorized` or empty.)*
4. Forward laptop port `8001` into the Quest 3's `localhost:8001`:
   ```powershell
   adb reverse tcp:8001 tcp:8001
   ```
5. Inside **Meta Quest Browser**, do **NOT** use GitHub Pages for wired mode — open **`http://127.0.0.1:8001/`** directly! Leave the **EEG Tunnel URL** box **blank**, and click **Connect EEG**.
   *(Chromium/Quest Browser treats `http://127.0.0.1` as a secure context, so WebXR VR and same-origin EEG polling both work with zero HTTPS tunnel and zero CORS. If you instead open GitHub Pages `https://tgsina.github.io/...`, it will block `http://127.0.0.1:8001` as mixed content — use Path 1 or Path 2 for GitHub Pages.)*

*(Tip for wireless **Path 1 / Path 2**: you can either open GitHub Pages and paste the `https://` tunnel URL, OR open the `https://` tunnel URL directly in Quest 3 Browser with the URL box left **blank**.)*

---

## 5. Verify Connection, Calibrate & Start Playing

### Desktop (same laptop, no tunnel)
Open `http://127.0.0.1:8001/`, leave the **EEG Tunnel URL** box **blank**, click **Connect EEG**.

### Desktop or Quest 3 via GitHub Pages (Paths 1 & 2)
1. Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/`.
2. Paste your `https://...ts.net` (or `https://...trycloudflare.com`) URL into the top **LIVE EEG** box.
3. Click **Connect EEG** and verify the badge:
   - **Muse 2:** Badge changes from `SIMULATOR` → `CONNECTING` → `CALIBRATING` / `MUSE 2: x/60`. Section 5 automatically switches to **EEG Baseline Calibration**.
   - **Emotiv Insight:** Badge changes from `SIMULATOR` → `EMOTIV WAIT` → `EMOTIV LIVE` (and the floating badge shows `EEG: CLEAN (...)` or `EEG: Pz OK (...)`). Section 5 automatically switches to **EEG Baseline Calibration**, and the **`CAL 20s`** button appears.

### Calibration → Active Gameplay
- **Muse 2 (`60 clean windows`, ~52 s with clean signal):**
  1. Click **ENTER EEG CALIBRATION →** (or click **ENTER VR** on Quest 3 first, then pinch/trigger **ENTER EEG CALIBRATION →**).
  2. You enter **360° obstacle-free space** while clean windows count up (`0/60` → `60/60`). Keep still, jaw relaxed, eyes open. If a sensor is noisy, the banner and VR HUD show which channel to adjust (e.g. `AF7`).
  3. Once **`60/60`** locks, the asteroid flight corridor **starts automatically** (`EEG BASELINE LOCKED (60/60)`).
  4. *(Need to jump ahead? Press **`Space`**, Quest **`[A]`**, Left-hand **pinch**, or click **SKIP & LAUNCH**.)*

- **Emotiv Insight (`CAL 20s` resting baseline):**
  1. Click **`CAL 20s`** next to **Connect EEG** (inside the top box), then click **ENTER EEG CALIBRATION →** (or **ENTER VR** on Quest 3).
  2. You enter **360° obstacle-free space** while the `0% → 100%` bar runs over **20 seconds**. Keep still, jaw loose, eyes open.
  3. Once calibration completes, the asteroid flight corridor **starts automatically** (`EMOTIV BASELINE LOCKED`).
  4. *(Skipping `CAL 20s` still streams live `UNCAL` scores; you can also run the 2.5-minute **Load Benchmark** or toggle **`REC CSV`** from the HUD / Judge panel.)*

### Quick Controls
- **Desktop:** `W A S D` / Arrows steer · `Space` skip warmup/calibration · `P` pause · `R` restart.
- **Quest 3 Controllers:** Left thumbstick steer · `A` / Trigger start/confirm/skip · `B` pause · `R-Grip` restart.
- **Quest 3 Hand Gestures** (auto-enabled if no controllers found): Point ray + pinch menus · Right pinch+move air-joystick steer · Left quick pinch pause/skip.
- **Switch Headsets:** Press `Ctrl+C` in the running Python server, start the other headset's server on port `8001`, keep `tailscale funnel 8001` running, and click **Connect EEG** again. No URL change needed.

---

## 6. Automated Test Suite

```bash
node tools/test_improvements.js
```
Verifies all **21 / 21** suites (gameplay, Quest 3 VR & hand gestures, Android 360°, Muse 2, Emotiv Insight, unified auto-detect, 80-col CSV, and Load Benchmark).
