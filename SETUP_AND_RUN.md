# Setup & Run Guide — From Zero on Windows 11

This guide is written for a **brand-new Windows 11 user** who has:
- A **Windows 11 laptop** (with Bluetooth)
- A **Meta Quest 3** headset
- A **Muse 2** and/or **Emotiv Insight** EEG headset
- The GitHub link: `https://github.com/TGSina/spacefocus-vr-neurofeedback`

And **nothing installed yet**.

> **Quick terms:**
> - **GitHub Pages link (the game):** `https://tgsina.github.io/spacefocus-vr-neurofeedback/`
> - **Local EEG server port (both headsets):** `http://127.0.0.1:8001`
> - **Code folders:** `eeg/` = **Muse 2**, `Monitor/` = **Emotiv Insight**

---

## Step 1 — Play Right Now Without Any Setup (Optional Check)

Before installing anything, you can test the game in **Simulator mode**:
- **Laptop:** Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/` in Chrome or Edge → click **BEGIN FLIGHT →**.
- **Meta Quest 3:** Open the same link in **Meta Quest Browser** → click **ENTER VR**.
- **Phone (Android):** Open the same link in Chrome → click **BEGIN FLIGHT →**.

No EEG headset or laptop server is needed for Simulator mode.

---

## Step 2 — Get the Project on Windows 11 (Clone or `.zip`)

### Option A: Download `.zip` (Easiest, No Git Needed)
1. Open `https://github.com/TGSina/spacefocus-vr-neurofeedback`.
2. Make sure the branch dropdown shows **`quest3-all-eeg`**.
3. Click the green **`<> Code`** button → **Download ZIP**.
4. Right-click the downloaded file → **Extract All…** → extract to a simple path with no spaces, for example:
   `C:\spacefocus-vr-neurofeedback`

### Option B: Clone with Git (Best for Updates)
1. Open **PowerShell** (`Win` key → type `PowerShell` → Enter) and install Git:
   ```powershell
   winget install -e --id Git.Git
   ```
2. **Close and reopen PowerShell**, then clone:
   ```powershell
   cd C:\
   git clone -b quest3-all-eeg https://github.com/TGSina/spacefocus-vr-neurofeedback.git
   cd C:\spacefocus-vr-neurofeedback
   ```

---

## Step 3 — Install Python 3.11 & Project Libraries on Windows 11

> **Why Windows (not WSL2)?** Real Bluetooth headsets (Muse 2 and Emotiv Insight) must run directly on **Windows**, because WSL2 does not pass laptop Bluetooth through reliably.

1. In PowerShell, install **Python 3.11** (and optional **Node.js LTS** only if you want to run the automated tests):
   ```powershell
   winget install -e --id Python.Python.3.11
   winget install -e --id OpenJS.NodeJS.LTS
   ```
2. **Close and reopen PowerShell**, move into your project folder, and create a virtual environment named `.venv-win`:
   ```powershell
   cd C:\spacefocus-vr-neurofeedback
   py -3.11 -m venv .venv-win
   .\.venv-win\Scripts\python.exe -m pip install --upgrade pip
   ```
3. Install all Python libraries for **both Muse 2 and Emotiv Insight**:
   ```powershell
   .\.venv-win\Scripts\python.exe -m pip install -r requirements.txt
   ```
   *(This installs `numpy`, `scipy`, `pylsl`, `muselsl`, `websocket-client`, and `bleak`.)*
4. **CRITICAL Muse 2 fix (`bitstring<5`):**
   `muselsl 2.5.3` fails with `bitstring 5.0.0` (`ValueError: The 'bytes' keyword has been removed. Use 'Bits.from_bytes(...)' instead.`). Fix it right away by installing `bitstring<5`:
   ```powershell
   .\.venv-win\Scripts\python.exe -m pip install "bitstring<5"
   ```
   *(Skip this step only if you never use Muse 2.)*

5. Install your connection tool for **Meta Quest 3 / Phone** (pick what you plan to use):
   ```powershell
   # Recommended wireless HTTPS tunnel (works even on restricted Wi-Fi / VPNs)
   winget install -e --id Tailscale.Tailscale

   # Optional alternative HTTPS tunnel (no account, needs outbound port 7844)
   winget install -e --id Cloudflare.cloudflared

   # ONLY if you want a wired USB-C data cable to Quest 3 (no tunnel needed)
   winget install -e --id Google.PlatformTools
   ```
   *(Close and reopen PowerShell after installing new tools.)*

---

## Step 4 — Set Up & Test Your EEG Headset

Pick **Muse 2** OR **Emotiv Insight** below. Only run **one** EEG server on port `8001` at a time.

---

### Option A — Muse 2 (`eeg/` Folder)

#### A1. Hardware-Free Pipeline Test (Optional First Check)
Confirm Python and the Muse 2 server work **before** turning on the headset:
```powershell
.\.venv-win\Scripts\python.exe eeg/live_game.py --replay-raw examples/synthetic_eeg.csv --quest-tunnel
```
Open `http://127.0.0.1:8001/api/eeg/info` in a browser. You should see JSON with `"device": "muse2"` and `"mode": "recording"`. Press **`Ctrl+C`** in PowerShell to stop it.

#### A2. Connect Your Real Muse 2
1. **Disconnect the Muse phone app** (Muse 2 only allows **one** Bluetooth connection at a time).
2. **Power on Muse 2** (LED blinking). You usually do **not** need to pair it in Windows Settings — if Windows has a stale pairing, remove it first.
3. **Terminal 1 — Start the LSL EEG stream (keep this window open):**
   ```powershell
   cd C:\spacefocus-vr-neurofeedback
   .\.venv-win\Scripts\python.exe -m muselsl list
   .\.venv-win\Scripts\python.exe -m muselsl stream
   ```
   *(If `list` shows a name or address you want to pick explicitly: `.\.venv-win\Scripts\python.exe -m muselsl stream --name Muse-XXXX` or `--address AA:BB:CC:DD:EE:FF`.)*
   Wait until you see `Streaming...` (`TP9, AF7, AF8, TP10` at **256 Hz**).
   - **GUI alternative:** Install [BlueMuse](https://github.com/kowalej/BlueMuse/releases) and click **Start Streaming** on your Muse 2.
4. **Terminal 2 — Start the Space Focus Muse 2 server (keep this window open):**
   ```powershell
   cd C:\spacefocus-vr-neurofeedback
   .\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel
   ```

More details: **[docs/muse2/MUSE2_GUIDE.md](docs/muse2/MUSE2_GUIDE.md)**.

---

### Option B — Emotiv Insight (`Monitor/` Folder)

#### B1. Hardware-Free Demo Test (Optional First Check)
Confirm Python and the Emotiv server work **with no Emotiv account or headset**:
```powershell
.\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --demo --quest-tunnel
```
Open `http://127.0.0.1:8001/api/eeg/info`. You should see JSON with `"device": "emotiv"` and `"mode": "demo"`. Press **`Ctrl+C`** to stop it.

#### B2. Connect Your Real Emotiv Insight
1. **Install Emotiv Launcher** from [emotiv.com](https://www.emotiv.com/) and sign in.
2. **Power on Emotiv Insight** and connect it via Bluetooth or the Emotiv USB dongle.
3. In **Emotiv Launcher**, confirm the headset shows **Connected**. Lightly moisten the felt sensor pads if needed (**`Pz`** is critical for Attention and Load; **`T7`** improves Cognitive Load `v2`).
4. **Create Cortex API credentials (one time):**
   - Go to the Emotiv Developer / Cortex portal and create an App to get a `Client ID` and `Client Secret`.
   - Copy `Monitor\.env.example` to `Monitor\.env`:
     ```powershell
     Copy-Item Monitor\.env.example Monitor\.env
     notepad Monitor\.env
     ```
   - Fill in your real credentials:
     ```env
     EMOTIV_CLIENT_ID=your_real_client_id
     EMOTIV_CLIENT_SECRET=your_real_client_secret
     EMOTIV_SESSION_STATUS=open
     ```
   - **Never share or commit `Monitor\.env`.** It is already ignored by `.gitignore`.
5. **Terminal 1 — Start the Space Focus Emotiv server (keep this window open):**
   ```powershell
   cd C:\spacefocus-vr-neurofeedback
   .\.venv-win\Scripts\python.exe Monitor/run_eeg_bridge.py --quest-tunnel
   ```
   On the very first run, open **Emotiv Launcher** and click **Approve** on the access popup.

More details: **[docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md](docs/emotiv-insight/EMOTIV_SETUP_AND_BRIDGE.md)** and **[docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md](docs/emotiv-insight/EMOTIV_FORMULAS_AND_MAPPING.md)**.

---

## Step 5 — Test Port `8001` Locally First

Before adding any tunnel or USB cable, open a **new** PowerShell window (or a browser tab on your laptop) and check:

```powershell
Invoke-RestMethod http://127.0.0.1:8001/api/eeg/info
```
*(Or open `http://127.0.0.1:8001/api/eeg/info` in Chrome/Edge.)*

Expected response:
- **Muse 2:** `device: "muse2"`, `baselineTarget: 60`, `mode: "live"` (or `"recording"` for CSV replay)
- **Emotiv Insight:** `device: "emotiv"`, `calibration: "20s"`, `mode: "live"` (or `"demo"`)

If you get **Connection refused**:
- Check the terminal running `eeg/live_game.py` or `Monitor/run_eeg_bridge.py` for errors.
- Make sure `muselsl stream` (Muse 2) or **Emotiv Launcher** (Emotiv) is running.
- Make sure another program is not already using port `8001`.

---

## Step 6 — Connect the Laptop (`127.0.0.1:8001`) to GitHub Pages, Quest 3, or Mobile

Why can't Quest 3 or a phone just use `http://127.0.0.1:8001` over Wi-Fi?
1. Inside Quest 3 or a phone, `127.0.0.1` means **the headset/phone itself**, not your laptop.
2. WebXR VR requires **`https://`** (or `http://127.0.0.1` over USB ADB).
3. GitHub Pages (`https://...`) blocks plain `http://` links (browser mixed-content security).

Pick **one** of these 3 methods:

### Method 1 — Tailscale Funnel *(Recommended Wireless HTTPS for GitHub Pages, Quest 3 & Mobile)*
- Gives a **permanent `https://` URL** on port `443`.
- Works on restricted Wi-Fi networks / VPNs where Cloudflare Tunnel times out.
1. Open the **Tailscale** app on Windows 11 and sign in.
2. One time only: in the **Tailscale Admin Console**, open the **DNS** tab and enable **MagicDNS** and **HTTPS Certificates**, then enable **Funnel** in **Access Controls** if prompted.
3. In a **new** PowerShell window (keep running):
   ```powershell
   tailscale funnel 8001
   ```
   *(If Tailscale prints an approval link to enable Funnel, open it in your browser, click **Enable**, and run `tailscale funnel 8001` again.)*
4. Copy the printed URL, e.g. `https://your-laptop.your-tailnet.ts.net`.
5. **Verify it:** Open `https://your-laptop.your-tailnet.ts.net/api/eeg/info` in a browser on your laptop, phone, or Quest 3. You should see the same JSON from Step 5.

### Method 2 — Cloudflare Quick Tunnel *(No Account Needed)*
- Requires outbound TCP port **`7844`** and working SRV DNS. If it times out or disconnects on your Wi-Fi/VPN, use **Method 1 (Tailscale Funnel)** instead.
1. In a **new** PowerShell window (keep running):
   ```powershell
   cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001
   ```
2. Wait until you see **`INF Registered tunnel connection ... protocol=http2`**.
3. Copy the printed `https://<random-words>.trycloudflare.com` URL.
4. **Verify it:** Open `https://<random-words>.trycloudflare.com/api/eeg/info` in a browser.

### Method 3 — Wired USB-C Cable + `adb reverse` *(Quest 3 Only, No Internet/Tunnel Needed)*
- Needs a **USB-C data cable** (or USB-A to USB-C **data** adapter). Charge-only cables will **not** show up in `adb devices`.
1. Turn on **Developer Mode** on Meta Quest 3 (Meta Horizon phone app → Headset Settings → Developer Mode).
2. Plug Quest 3 into your laptop. Put on the headset and tap **Allow** on **USB Debugging** (check *Always allow*).
3. In PowerShell, verify the headset is connected:
   ```powershell
   adb devices
   ```
   It must show `<serial>   device` (not `unauthorized` or empty).
4. Forward laptop port `8001` into the Quest 3:
   ```powershell
   adb reverse tcp:8001 tcp:8001
   ```
5. **Important!** Inside **Meta Quest Browser**, do **NOT** open GitHub Pages for wired mode — open **`http://127.0.0.1:8001/`** directly!
   - Leave the **EEG Tunnel URL** box **blank**, then click **Connect EEG**.
   - *(Why? Quest Browser treats `http://127.0.0.1` as a secure context, so WebXR VR and EEG polling both work with zero HTTPS tunnel. GitHub Pages `https://...` blocks `http://127.0.0.1:8001` as mixed content.)*

*(Tip for wireless Methods 1 & 2: you can open **GitHub Pages** and paste the `https://` URL, OR open the `https://` tunnel URL directly in the browser with the URL box left blank.)*

---

## Step 7 — Connect Inside the Game & Calibrate

### On Laptop (Same Machine)
Open `http://127.0.0.1:8001/`, leave the **EEG Tunnel URL** box **blank**, and click **Connect EEG**.

### On Meta Quest 3 or Desktop via GitHub Pages (Methods 1 & 2)
1. Open `https://tgsina.github.io/spacefocus-vr-neurofeedback/`.
2. Paste your `https://...ts.net` (or `https://...trycloudflare.com`) URL into the top **LIVE EEG** box.
   *(Next time, click your saved pill under **Recent:** — the game remembers the **last 2** EEG URLs.)*
3. Click **Connect EEG** and watch the badge:
   - **Muse 2:** `SIMULATOR` → `DETECTING` → `CONNECTING` → `CALIBRATING` (`x / 60`). On the setup screen (`ready`), Section 5 automatically switches to **EEG Baseline Calibration** *(if you reconnect while paused, Section 5 is not changed automatically)*.
   - **Emotiv Insight:** `SIMULATOR` → `DETECTING` → `EMOTIV WAIT` → `EMOTIV LIVE`. On the setup screen (`ready`), Section 5 automatically switches to **EEG Baseline Calibration**, and the **`CAL 20s`** button appears.

### Run Calibration → Launch Flight
- **Muse 2 (`60` clean windows, ~52 s with clean EEG):**
  1. Click **`ENTER EEG CALIBRATION →`** (or **`BEGIN FLIGHT →`** before calibration starts, or **`ENTER VR`** on Quest 3 first and then trigger/pinch start).
  2. You enter **360° obstacle-free space**. Keep still, jaw relaxed, eyes open, blink normally.
  3. Watch `0 / 60 → 60 / 60` progress in the banner or VR HUD. If a forehead sensor is noisy, it highlights `AF7` or `AF8`.
  4. Once **`60 / 60`** locks, asteroids start automatically. *(Skip anytime with `Space`, Quest `A`, or Left-hand pinch.)*
- **Emotiv Insight (`CAL 20s` resting baseline):**
  1. Click **`CAL 20s`** next to **Connect EEG** (the 20s timer starts immediately), then click **`ENTER EEG CALIBRATION →`** (or **`ENTER VR`** on Quest 3).
  2. Stay still with eyes open and jaw loose while `0% → 100%` completes over **20 seconds** in obstacle-free space.
  3. Once locked, asteroids start automatically. *(Skipping `CAL 20s` still streams live uncalibrated scores.)*

### Switching Between Muse 2 and Emotiv Insight
1. Press **`Ctrl+C`** in the running Python EEG terminal.
2. Start the other headset's server on port **`8001`** (`eeg/live_game.py --quest-tunnel` OR `Monitor/run_eeg_bridge.py --quest-tunnel`).
3. Leave `tailscale funnel 8001` running — **no URL change is needed**!
4. Click **Connect EEG** again in the game.

---

## Step 8 — Can You Connect Live EEG on a Mobile Phone via HTTPS?

**Yes!** The game supports connecting a **mobile phone browser** to your laptop's live EEG server using an **HTTPS tunnel URL** (Method 1 Tailscale Funnel or Method 2 Cloudflare Tunnel):

1. Keep the EEG headset paired to your **Windows 11 laptop** (NOT directly to your phone's Bluetooth).
2. Run `eeg/live_game.py --quest-tunnel` or `Monitor/run_eeg_bridge.py --quest-tunnel` + `tailscale funnel 8001` on your laptop.
3. On your phone, open **`https://tgsina.github.io/spacefocus-vr-neurofeedback/`**.
4. Paste your `https://...ts.net` (or `.trycloudflare.com`) link into the top **LIVE EEG** box and tap **Connect EEG**.
5. Wait for auto-detection (`Muse 2` or `Emotiv Insight`), calibrate, and tap **BEGIN FLIGHT →**.

**Honest mobile limitations to know:**
- The EEG headset itself **does not** pair directly to your phone's Bluetooth — it stays connected to your **Windows 11 laptop**, and your phone reads live scores over the HTTPS tunnel URL.
- On **Android** phones, `style.css` (`body.android-device`) hides the bottom-corner **`EEG:` floating badge**, the **`REC CSV`** button, and the `.neuro-note` connection/waveform boxes inside **`JUDGE NEURO-SIMULATION`** during flight to save screen space. During flight you still see the 5 moving slider numbers and readouts inside that drawer; to check full live EEG status or reconnect, tap **`⏸ PAUSE`** to view the setup card (`#eeg-preflight-card`).
- On **iPhone / iPad (iOS Safari)**, `js/game/ui-hud.js` does not classify iOS as Android, so it renders the **desktop layout** — there is **no on-screen touch joystick** on iOS (you need a physical keyboard or external controller to steer), though HTTPS EEG polling still uses the same browser `fetch()` code path.
- Physically tested end-to-end verification in this repo focused on Windows + Quest 3; mobile + HTTPS tunnel uses the exact same `UnifiedEegConnector` code path.

---

## Step 9 — Optional: Run the Automated Test Suite

If you installed Node.js LTS in Step 3:
```powershell
cd C:\spacefocus-vr-neurofeedback
node tools/test_improvements.js
```
Expected result: **24 / 24** test suites pass (`ALL TESTS PASSED SUCCESSFULLY!`).

---

## Quick Troubleshooting

| Problem | Fix |
|---|---|
| `ValueError: The 'bytes' keyword has been removed` when running `muselsl` | Run `.\.venv-win\Scripts\python.exe -m pip install "bitstring<5"` |
| `muselsl list` finds no Muse 2 | Turn off Bluetooth / close the Muse app on your phone; remove stale Muse pairing in Windows Bluetooth settings |
| Cloudflare Tunnel times out / fails SRV DNS | Your Wi-Fi or VPN blocks TCP `7844`. Use **Tailscale Funnel** (Method 1, port `443`) |
| `adb devices` shows nothing or `unauthorized` | Use a **data** USB-C cable (not charge-only), enable Developer Mode, put on Quest 3 and tap **Allow** on USB Debugging |
| GitHub Pages says `HTTPS pages require an https:// EEG server URL` | You entered `http://...`. Use Tailscale Funnel / Cloudflare Tunnel for GitHub Pages, OR open `http://127.0.0.1:8001/` directly via `adb reverse` |
| `No EEG server reachable` | Confirm `http://127.0.0.1:8001/api/eeg/info` works on the laptop AND `https://<tunnel>/api/eeg/info` works on your phone/Quest |
| Emotiv error `-32001` | Open **Emotiv Launcher** and click **Approve** for your app |
| Emotiv error `-32021` | Check `EMOTIV_CLIENT_ID` and `EMOTIV_CLIENT_SECRET` inside `Monitor\.env` |
| Port `8001` already in use | Press `Ctrl+C` in the old Python server terminal, or pass `--port 8002` (`--http-port 8002` for Emotiv) |
