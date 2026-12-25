# Developer Quick-Start Guides: Connecting Muse 2.0 & Emotiv Insight 1.0

This document provides **two independent developer quick-start guides** for streaming live EEG parameters into **Space Focus** via the modular [js/neuro/](js/neuro) subsystem—without altering any 3D WebXR rendering ([js/vr/](js/vr)) or UI/HUD code ([js/game/ui-hud.js](js/game/ui-hud.js)).

For architectural details on subsystem isolation and how EEG values drive closed-loop gameplay scenarios, read [EEG_ARCHITECTURE_INTEGRATION.md](EEG_ARCHITECTURE_INTEGRATION.md) first.

> [!NOTE]
> **Live Implemented Pipeline (`quest3-muse2` branch):** Muse 2 LSL streaming (`muselsl` → `eeg/live_game.py` → `js/neuro/live-eeg.js`) and `.jsonl` recorded replay are already integrated on this branch with the **top-of-page** Muse 2 connection card, **60-window obstacle-free 360° VR calibration**, `Continue without EEG` simulator fallback, Quest 3 VR HUD live status, and **Tailscale Funnel / Cloudflare Tunnel** HTTPS support. See [eeg/README.md](eeg/README.md) for full signal-processing details.

---

# Guide 1: Connecting InteraXon Muse 2 (Muse 2.0)

## 0. Windows Software & Tunnel Setup Links
* **Python 3.11:** `winget install -e --id Python.Python.3.11`
* **muselsl (BLE → LSL streamer):** `pip install -r requirements.txt` — [PyPI](https://pypi.org/project/muselsl/) · [GitHub](https://github.com/alexandrebarachant/muse-lsl)
* **BlueMuse (optional Windows GUI LSL streamer for Muse):** [GitHub Releases](https://github.com/kowalej/BlueMuse/releases)
* **Official Muse Developer Portal:** [developer.choosemuse.com](http://developer.choosemuse.com)
* **Tailscale Funnel (Recommended HTTPS tunnel for Quest 3 — permanent URL, port `443`):** `winget install Tailscale.Tailscale` — [tailscale.com/kb/1223/funnel](https://tailscale.com/kb/1223/funnel)
* **Cloudflare Tunnel (`cloudflared`, optional free quick HTTPS tunnel, port `7844`):** `winget install --id Cloudflare.cloudflared -e`

### 0b. Muse 2 Bluetooth Streaming & Quest 3 HTTPS Sharing (`localhost` vs Tunnels)
1. **Why Windows (not WSL2) for Bluetooth?** WSL2 lacks native Bluetooth/BLE passthrough and NAT complicates LSL discovery. Run `muselsl` on the **Windows laptop** with Python 3.11 (`.venv-win`):
   * Charge & power on Muse 2 (make sure no phone app is holding the BLE connection).
   * Run `.\.venv-win\Scripts\python.exe -m muselsl list`, then `.\.venv-win\Scripts\python.exe -m muselsl stream` (verify `TP9, AF7, AF8, TP10` at **256 Hz**; or use **BlueMuse** GUI).
2. **Why HTTPS instead of `localhost`?** On Meta Quest 3, `http://127.0.0.1:8001` points to the headset itself (not your PC), WebXR requires `https://`, and GitHub Pages blocks plain `http://` mixed-content requests.
3. **Share port `8001` over HTTPS (choose one):**
   * **Tailscale Funnel (permanent `.ts.net` URL, port `443`):**
     ```powershell
     .\.venv-win\Scripts\python.exe eeg/live_game.py --allow-host .ts.net --allow-origin https://tgsina.github.io
     # Second PowerShell window:
     tailscale funnel 8001
     ```
   * **Cloudflare Tunnel (`.trycloudflare.com` URL, requires port `7844`):**
     ```powershell
     .\.venv-win\Scripts\python.exe eeg/live_game.py --quest-tunnel
     # Second PowerShell window:
     cloudflared tunnel --protocol http2 --url http://127.0.0.1:8001
     ```
   Paste the printed `https://` URL into the top **MUSE 2 LIVE EEG** card on GitHub Pages (or open that URL directly in Quest 3 Browser with the box blank), tap **Connect Muse 2**, and enter obstacle-free **360° VR Calibration** (`60 clean windows`).

## 1. Hardware Profile & Sensor Layout
* **Primary EEG Channels (10–20 system):** `TP9` (left temporal), `AF7` (left frontal), `AF8` (right frontal), `TP10` (right temporal) sampled at **256 Hz**.
* **Auxiliary Sensors:** 3-axis Accelerometer / Gyroscope (head motion/blink artifact cues) and PPG optical pulse sensor.
* **Best channels for ADHD Neurofeedback parameters:**
  * `AF7` & `AF8`: Frontal **Theta (4–8 Hz)**, **Beta (13–30 Hz)**, and ocular blink artifacts.
  * `TP9` & `TP10`: Temporoparietal **Alpha (8–12 Hz)** / **SMR (12–15 Hz)** relaxation state.

## 2. Choose Your Connection Path

| Option | Transport | Requirements | Best For |
|---|---|---|---|
| **Option A (Browser-Native)** | **Web Bluetooth** (`muse-js`) | Chrome, Edge, or Android Chrome over `localhost` or HTTPS | Zero-backend testing directly in browser / mobile WebXR |
| **Option B (Desktop Bridge)** | **BrainFlow / Python $\rightarrow$ WebSocket** | BLED112 BLE dongle (or native BLE) + Python `brainflow` + local `ws://localhost:8765` | Multi-device pipelines or offline Welch/FFT DSP via SciPy/MNE |

> **Important for Web Bluetooth (Option A):** Browsers only allow `navigator.bluetooth` on **HTTPS** (e.g., GitHub Pages) or `http://localhost` (secure contexts), and `client.connect()` must be triggered inside a **user click handler** (such as a "Connect Muse 2" button inside `#neuro-panel`).

## 3. Mapping Muse 2 Signals to Space Focus Parameters

Accumulate a **1–2 second sliding window** (256–512 samples per channel), apply a Hann window + FFT (or Butterworth bandpass filter) to extract mean band power ($P_\theta$ = 4–8 Hz, $P_\alpha$ = 8–12 Hz, $P_{\text{SMR}}$ = 12–15 Hz, $P_\beta$ = 13–30 Hz), smooth with an Exponential Moving Average (`ema = 0.2`), and normalize around a resting baseline:

1. **`attention`** (Inverse Frontal $\theta/\beta$ Ratio):
   * Compute ratio over `AF7` & `AF8`: $R_{\text{attn}} = P_\beta / (P_\theta + P_\beta + \epsilon)$.
   * Map linearly against a 15s eyes-open resting baseline into `[0.00, 1.00]`.
2. **`relaxation`** (Posterior Alpha + SMR Power):
   * Compute ratio over `TP9` & `TP10`: $R_{\text{relax}} = (P_\alpha + P_{\text{SMR}}) / (P_{\text{total}} + \epsilon)$.
   * Higher sustained calm crosses the `0.60` threshold cleanly to unlock the `2.0x` Flow multiplier.
3. **`cognitiveLoad`** (Frontal Midline Theta Rise):
   * Track relative frontal Theta change over `AF7`/`AF8` relative to baseline ($\Delta P_\theta / P_{\text{base},\theta}$).
   * High load (`>= 0.70`) automatically eases obstacle speed and cluster density.
4. **`fatigue`** (Rolling $\theta/\alpha$ Trend + Session Errors):
   * Monitor slow upward drift in $(P_\theta / (P_\alpha + \epsilon))$ combined cleanly with Game `onHit()` collision increments handled by `SignalAcquisition.recordCollision()`.
5. **`distractionLevel`** (Frontal Blink / EMG High-Frequency Burst Index):
   * Detect peak microvolt spikes (`|AF7| > 150 µV` or rapid `20–40 Hz` EMG/artifact variance spikes) inside the window as transient distraction impulses.

## 4. Drop-In JS Adapter Template (`js/neuro/muse2-adapter.js`)

Add a script inside **`MODULE GROUP 1`** in [index.html](index.html) (or bundle/import `muse-js` as ESM):

```javascript
/* Example adapter linking a Muse 2 EEG stream (WebSocket bridge or muse-js)
 * cleanly into js/neuro/neurofeedback.js without modifying any VR or UI code. */
class Muse2NeuroAdapter {
  constructor(gameNeuro) {
    this.neuro = gameNeuro;
    this.emaAlpha = 0.18; // Smooth noisy raw band ratios across frames
    this.smoothed = {
      attention: 0.70,
      relaxation: 0.60,
      cognitiveLoad: 0.40,
      fatigue: 0.15,
      distractionLevel: 0.30
    };
  }

  // Feed computed band powers { theta, alpha, smr, beta, maxArtifactUv } (e.g. from FFT every 250ms)
  updateFromBandPowers({ theta, alpha, smr, beta, maxArtifactUv = 0 }) {
    const eps = 1e-6;
    const total = theta + alpha + smr + beta + eps;

    // Normalize spectral ratios cleanly into [0.00, 1.00] (calibrate gains per subject!)
    const rawAttention = Math.min(1, Math.max(0, (beta / (theta + beta + eps)) * 1.6));
    const rawRelaxation = Math.min(1, Math.max(0, ((alpha + smr) / total) * 1.5));
    const rawLoad = Math.min(1, Math.max(0, (theta / total) * 1.8));
    const rawFatigue = Math.min(1, Math.max(0, (theta / (alpha + theta + eps)) * 0.9));
    const rawDistraction = Math.min(1, Math.max(0, maxArtifactUv > 140 ? 0.85 : 0.25));

    const next = {
      attention: rawAttention,
      relaxation: rawRelaxation,
      cognitiveLoad: rawLoad,
      fatigue: rawFatigue,
      distractionLevel: rawDistraction
    };

    for (const [k, v] of Object.entries(next)) {
      this.smoothed[k] = this.smoothed[k] + this.emaAlpha * (v - this.smoothed[k]);
    }
  }

  // Pull interface called per frame by NeurofeedbackSimulator.step(dt)
  sample(dt, currentValues) {
    return { ...this.smoothed };
  }

  // Option A helper: attach muse-js client directly via a button in #neuro-panel
  async connectWebBluetooth(MuseClientClass) {
    const client = new MuseClientClass();
    await client.connect();
    await client.start();
    // Pipe client.eegReadings (TP9=0, AF7=1, AF8=2, TP10=3) into an FFT buffer,
    // then call this.updateFromBandPowers(...) on each computed window.
    this.neuro.setSignalProvider(this);
    return client;
  }

  // Option B helper: connect to local BrainFlow/Python WebSocket sending JSON band powers
  connectWebSocketBridge(url = 'ws://localhost:8765') {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => this.neuro.setSignalProvider(this);
    this.ws.onmessage = (evt) => {
      const bands = JSON.parse(evt.data);
      this.updateFromBandPowers(bands);
    };
  }

  destroy() {
    if (this.ws) this.ws.close();
  }
}

window.Muse2NeuroAdapter = Muse2NeuroAdapter;
```

## 5. Testing Checklist for Muse 2.0
1. Add a **"Connect Muse 2"** button inside `#neuro-panel` ([index.html](index.html)) that invokes `connectWebBluetooth` or `connectWebSocketBridge` (already wired on `quest3-muse2` for the `eeg/live_game.py` LSL pipeline).
2. Confirm `#neuro-panel` sliders move smoothly in real time and diagnostic outputs (`STEERING AGILITY`, `REWARD MULTIPLIER`, `OBSTACLE DENSITY`) react immediately.
3. Verify visual isolation: close eyes for 5s (`relaxation` should cross `0.60` and light `×2.0 FLOW ACTIVE`); intentionally squint/blink rapidly (`attention` drops below `0.50`, triggering milky cockpit fog cleanly).

---

# Guide 2: Connecting Emotiv Insight 1.0 (Emotiv Inc.)

## 0. Windows Software & Developer Links
* **Emotiv Launcher (required local Cortex service):** [emotiv.com](https://www.emotiv.com) · [emotiv.dev](https://www.emotiv.dev)
* **Emotiv Developer Program:** [emotiv.com/developer](https://www.emotiv.com/developer/)
* **Cortex API Manual (WebSocket JSON-RPC 2.0):** [emotiv.gitbook.io/cortex-api](https://emotiv.gitbook.io/cortex-api)

## 1. Hardware Profile & Sensor Layout
* **5 EEG Channels (10–20 system):** `AF3` (left frontal), `AF4` (right frontal), `T7` (left temporal), `T8` (right temporal), `Pz` (parietal midline), typically sampled at **128 Hz**.
* **Software Interface:** Emotiv headsets communicate through the **Emotiv Launcher** running locally, which hosts the **Cortex API v2+** Secure WebSocket server at `wss://localhost:6868` (JSON-RPC 2.0).

## 2. Cortex API Stream Options (`met`, `pow`, `eeg`)
Depending on your Emotiv App credentials / license tier:
* **`met` (Performance Metrics stream, ~2 Hz):** Emotiv's built-in cognitive classifiers normalized between `0.0` and `1.0` per user profile—including **Focus / Attention**, **Relaxation**, **Stress**, **Engagement**, **Excitement**, and **Interest**. *(Fastest zero-DSP integration path!)*
* **`pow` (Band Power stream, ~8 Hz):** Pre-computed FFT band powers (**Theta, Alpha, Low-Beta, High-Beta, Gamma**) across `[AF3, T7, Pz, T8, AF4]`.
* **`eeg` (Raw EEG, 128 Hz — requires research license) / BrainFlow:** Use if performing custom Python DSP and relaying via `ws://localhost:8765`.

> **TLS / Local Certificate Note:** Because Cortex API uses `wss://localhost:6868` with a local Emotiv self-signed/local cert on some setups, make sure Emotiv Launcher is running and trusted by the browser (visit `https://localhost:6868` once in Chrome/Edge if needed to allow local WebSocket handshake, or use a local Python Cortex client bridging over `ws://localhost:8765` to avoid mobile/phone mixed-content cert issues).

## 3. Mapping Emotiv `met` & `pow` Streams to Space Focus

Always read the dynamic `"cols"` header array returned in the Cortex `subscribe` result so column indices stay safe across Cortex API revisions!

| Space Focus Parameter | Source from Cortex **`met`** Stream | Fallback / Refinement from **`pow`** Stream (`AF3`, `AF4`, `Pz`) |
|---|---|---|
| **`attention`** | `met` **Focus (`foc`)** / **Attention (`att`)** scalar (`0..1`) | $(P_{\text{lowBeta}} / (P_\theta + P_{\text{lowBeta}}))$ on `AF3`/`AF4` |
| **`relaxation`** | `met` **Relaxation (`rel`)** (or `1 - stress`) | Normalized $(P_\alpha / P_{\text{total}})$ over `Pz` + suppressed `High-Beta` |
| **`cognitiveLoad`** | Weighted blend of `met` **Engagement (`eng`)** + **Stress (`str`)** | Relative Theta elevation on frontal `AF3`/`AF4` |
| **`fatigue`** | Long-window drop in `eng` / `foc` or `theta / alpha` drift | Combined cleanly with `SignalAcquisition.recordCollision()` impacts |
| **`distractionLevel`** | Spikes in **Excitement (`exc`)** or rapid `highBeta` variance bursts | High-Beta burst ratio on temporal `T7`/`T8` |

## 4. Drop-In JS Adapter Template (`js/neuro/emotiv-insight-adapter.js`)

This asynchronous push adapter connects directly to Emotiv Cortex WebSocket (`wss://localhost:6868`) and updates **Space Focus** via `gameComp.neuro.ingestExternalSignals(...)`:

```javascript
/* Example Emotiv Insight 1.0 adapter using Cortex API JSON-RPC 2.0 over WebSocket.
 * Drop into js/neuro/ and load under MODULE GROUP 1 in index.html. */
class EmotivInsightAdapter {
  constructor(gameNeuro, { clientId, clientSecret }) {
    this.neuro = gameNeuro;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.ws = null;
    this.reqId = 1;
    this.cortexToken = null;
    this.sessionId = null;
    this.metCols = [];
    this.powCols = [];
    this.pending = new Map();
  }

  connect(url = 'wss://localhost:6868') {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => this.initializeSession();
    this.ws.onmessage = (evt) => this.handleMessage(JSON.parse(evt.data));
  }

  rpc(method, params = {}) {
    const id = this.reqId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, jsonrpc: '2.0', method, params }));
    });
  }

  async initializeSession() {
    // 1. Request approval in Emotiv Launcher & authorize
    await this.rpc('requestAccess', { clientId: this.clientId, clientSecret: this.clientSecret });
    const auth = await this.rpc('authorize', { clientId: this.clientId, clientSecret: this.clientSecret });
    this.cortexToken = auth.cortexToken;

    // 2. Refresh device scan & locate connected Emotiv Insight headset
    await this.rpc('controlDevice', { command: 'refresh' });
    const headsets = await this.rpc('queryHeadsets', {});
    const insight = headsets.find(h => /insight/i.test(h.id)) || headsets[0];
    if (!insight) throw new Error('No Emotiv Insight headset detected by Emotiv Launcher.');

    if (insight.status !== 'connected') {
      await this.rpc('controlDevice', { command: 'connect', headset: insight.id });
    }

    // 3. Open session and subscribe to Performance Metrics ('met') & Band Power ('pow')
    const session = await this.rpc('createSession', {
      cortexToken: this.cortexToken,
      headset: insight.id,
      status: 'open'
    });
    this.sessionId = session.id;

    const sub = await this.rpc('subscribe', {
      cortexToken: this.cortexToken,
      session: this.sessionId,
      streams: ['met', 'pow']
    });

    // Save dynamic column names from Cortex subscribe response
    for (const s of (sub.success || [])) {
      if (s.streamName === 'met') this.metCols = s.cols || [];
      if (s.streamName === 'pow') this.powCols = s.cols || [];
    }
  }

  handleMessage(msg) {
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      return msg.error ? reject(msg.error) : resolve(msg.result);
    }

    // Stream event: Performance Metrics ('met')
    if (Array.isArray(msg.met)) {
      const metrics = {};
      this.metCols.forEach((col, idx) => { metrics[col] = msg.met[idx]; });

      // Column names vary slightly across Cortex API versions (e.g. 'foc' vs 'att')
      const focus = metrics.foc ?? metrics.att;
      const relax = metrics.rel ?? (metrics.str !== undefined ? 1 - metrics.str : undefined);
      const stress = metrics.str;
      const engage = metrics.eng;
      const excite = metrics.exc;

      const mapped = {};
      if (typeof focus === 'number') mapped.attention = focus;
      if (typeof relax === 'number') mapped.relaxation = relax;
      if (typeof stress === 'number' && typeof engage === 'number') {
        mapped.cognitiveLoad = 0.55 * stress + 0.45 * engage;
      }
      if (typeof excite === 'number') {
        mapped.distractionLevel = Math.min(1, excite * 0.85);
      }

      // Push directly into decoupled js/neuro/ signal acquisition engine
      this.neuro.ingestExternalSignals(mapped);
    }
  }

  destroy() {
    if (this.ws) this.ws.close();
  }
}

window.EmotivInsightAdapter = EmotivInsightAdapter;
```

## 5. Testing Checklist for Emotiv Insight 1.0
1. Open **Emotiv Launcher**, power on **Emotiv Insight 1.0**, and confirm good contact quality across `AF3`, `AF4`, `T7`, `T8`, and `Pz` sensors.
2. Register your desktop App ID / Client Secret inside Emotiv Account / Cortex portal, and approve the `requestAccess` popup in Emotiv Launcher on first connection.
3. Start **Space Focus**, instantiate `new EmotivInsightAdapter(gameComp.neuro, { clientId, clientSecret }).connect()`, and verify `#neuro-panel` sliders mirror incoming `met` updates cleanly.
4. For mobile testing on GitHub Pages (which cannot reach a desktop `wss://localhost:6868` directly from a phone), run a small WebSocket relay (`wss://<LAN-IP>:8765`) on the PC connected to Emotiv Launcher and point the browser adapter URL to that relay.
