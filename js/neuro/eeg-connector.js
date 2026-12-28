/* Unified Auto-Detect EEG Connector (Muse 2 + Emotiv Insight)
 * Single entry point for the top-of-page #eeg-preflight-card:
 *   1. Probes GET <base>/api/eeg/info (same-origin blank, or https:// Tailscale/Cloudflare URL)
 *   2. Auto-selects Muse 2 (60-window HTTP polling via LiveEEG) or Emotiv Insight (20s cal HTTP polling)
 *   3. Also accepts direct ws:// / wss:// URLs for local Emotiv WebSocket bridges (with HTTPS mixed-content guard)
 *
 * Strictly decoupled from 3D/VR scene code; surfaces plain calibration progress snapshots. */
class UnifiedEegConnector {
  constructor(neuro, wsBridge = null) {
    this.neuro = neuro;
    this.wsBridge = wsBridge;

    this.serverUrlInput = document.getElementById('eeg-server-url');
    this.preflightButton = document.getElementById('eeg-preflight-connect');
    this.preflightCalButton = document.getElementById('eeg-preflight-cal');
    this.preflightSkip = document.getElementById('eeg-preflight-skip');
    this.preflightBadge = document.getElementById('eeg-preflight-badge');
    this.preflightStatus = document.getElementById('eeg-live-preflight');
    this.recentLinksEl = document.getElementById('eeg-recent-links');
    this.recentLinksStorageKey = 'spacefocus.recentEegUrls.v1';
    this.recentLinks = this.loadRecentLinks();

    this.activeDevice = null; // null | 'muse2' | 'emotiv' | 'emotiv-ws'
    this.apiBase = '';
    this.session = null;
    this.pollTimer = null;
    this.requestToken = null;
    this.packetSeq = null;
    this.packetRateHz = 0;
    this.lastSamplePerfMs = 0;
    this.latestFrame = null;
    this.emotivCalRequested = false;
    this.emotivCalDone = false;
    this.emotivCalProgress = 0;
    this.emotivArtifact = 'CLEAN';
    this.emotivPzFrozen = false;
    this.emotivPzArtifact = 'CLEAN';
    this.emotivBaselineSource = 'NONE';
    this.emotivStatus = 'disconnected'; // disconnected | connecting | waiting | calibrating | ready | error | server_lost
    this.emotivMessage = '';

    this.onConnectClick = () => {
      if (this.isActive()) {
        this.stop('Live EEG disconnected. Simulator mode active.');
      } else {
        this.connect();
      }
    };
    this.onCalClick = () => this.requestCalibration();
    this.onSkipClick = () => this.stop('Continuing in Simulator mode without Live EEG.');
    this.onPageHide = () => this.stop();

    this.preflightButton?.addEventListener('click', this.onConnectClick);
    this.preflightCalButton?.addEventListener('click', this.onCalClick);
    this.preflightSkip?.addEventListener('click', this.onSkipClick);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', this.onPageHide);
    }

    this.syncUI('SIMULATOR', '');
    this.renderRecentLinks();
  }

  loadRecentLinks() {
    const out = [];
    try {
      const store = typeof window !== 'undefined' ? window.localStorage : null;
      if (store && typeof store.getItem === 'function') {
        const raw = store.getItem(this.recentLinksStorageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && /^https?:\/\/[^/\s]+|^wss?:\/\/[^/\s]+/i.test(item.trim())) {
              const cleaned = item.trim().replace(/\/+$/, '');
              if (!out.some((u) => u.toLowerCase() === cleaned.toLowerCase())) {
                out.push(cleaned);
              }
            }
            if (out.length >= 2) break;
          }
        }
      }
    } catch {}
    return out;
  }

  getRecentLinks() {
    return this.recentLinks.slice(0, 2);
  }

  recordRecentLink(rawUrl) {
    if (typeof rawUrl !== 'string') return;
    const cleaned = rawUrl.trim().replace(/\/+$/, '');
    if (!cleaned || !/^(https?|wss?):\/\/[^/\s]+/i.test(cleaned)) return;
    const next = [cleaned, ...this.recentLinks.filter((u) => u.toLowerCase() !== cleaned.toLowerCase())].slice(0, 2);
    this.recentLinks = next;
    try {
      const store = typeof window !== 'undefined' ? window.localStorage : null;
      if (store && typeof store.setItem === 'function') {
        store.setItem(this.recentLinksStorageKey, JSON.stringify(next));
      }
    } catch {}
    this.renderRecentLinks();
  }

  renderRecentLinks() {
    const container = this.recentLinksEl;
    if (!container) return;
    const links = this.getRecentLinks();
    container.hidden = links.length === 0;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    if (typeof container.replaceChildren === 'function') {
      container.replaceChildren();
    } else if ('innerHTML' in container) {
      container.innerHTML = '';
    }
    if (links.length === 0) return;

    if (typeof container.appendChild === 'function') {
      const label = document.createElement('span');
      if (label) {
        label.className = 'eeg-recent-label';
        label.textContent = 'Recent:';
        container.appendChild(label);
      }
      for (const url of links) {
        const pill = document.createElement('button');
        if (!pill) continue;
        pill.type = 'button';
        pill.className = 'eeg-recent-pill';
        const display = url.replace(/^https?:\/\//i, '');
        pill.textContent = display.length > 42 ? `${display.slice(0, 39)}…` : display;
        pill.title = `Use ${url}`;
        if (pill.dataset) pill.dataset.eegRecentUrl = url;
        if (typeof pill.setAttribute === 'function') pill.setAttribute('data-eeg-recent-url', url);
        pill.addEventListener?.('click', () => {
          if (this.serverUrlInput) {
            this.serverUrlInput.value = url;
            if (typeof this.serverUrlInput.focus === 'function') this.serverUrlInput.focus();
          }
          if (this.preflightStatus) {
            this.preflightStatus.textContent = `Selected recent EEG link (${url}). Click Connect EEG to connect.`;
            this.preflightStatus.hidden = false;
          }
        });
        container.appendChild(pill);
      }
    }
  }

  setWsBridge(wsBridge) {
    this.wsBridge = wsBridge;
  }

  isActive() {
    if (this.activeDevice === 'emotiv') return true;
    if (this.activeDevice === 'emotiv-ws' && this.wsBridge && this.wsBridge.isConnected()) return true;
    if (this.neuro && this.neuro.live && this.neuro.live.active) return true;
    return false;
  }

  resolveEndpoint(rawInput) {
    const raw = (typeof rawInput === 'string'
      ? rawInput
      : (this.serverUrlInput && typeof this.serverUrlInput.value === 'string' ? this.serverUrlInput.value : '')
    ).trim();
    if (!raw) return { ok: true, kind: 'http', base: '' };
    const cleaned = raw.replace(/\/+$/, '');
    const pageProto = (typeof window !== 'undefined' && window.location && window.location.protocol) || '';

    if (/^wss?:\/\//i.test(cleaned)) {
      if (pageProto === 'https:' && /^ws:\/\//i.test(cleaned)) {
        return { ok: false, error: 'HTTPS pages require https:// (Tailscale/Cloudflare) or wss:// — plain ws:// is blocked.' };
      }
      return { ok: true, kind: 'ws', url: cleaned };
    }
    if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) {
      return { ok: false, error: 'Enter a valid https:// EEG tunnel URL (or wss:// for WS), or leave blank for same-origin.' };
    }
    if (pageProto === 'https:' && /^http:\/\//i.test(cleaned)) {
      return { ok: false, error: 'HTTPS pages require an https:// EEG server URL (use Tailscale Funnel or Cloudflare Tunnel).' };
    }
    return { ok: true, kind: 'http', base: cleaned };
  }

  syncUI(badgeLabel, stateClass, message) {
    if (this.preflightBadge) {
      this.preflightBadge.textContent = badgeLabel;
      if (this.preflightBadge.classList && typeof this.preflightBadge.classList.remove === 'function') {
        this.preflightBadge.classList.remove('is-live', 'is-calibrating');
        if (stateClass) this.preflightBadge.classList.add(stateClass);
      }
    }
    if (this.preflightButton) {
      const active = this.isActive();
      if (active && this.activeDevice === 'emotiv') this.preflightButton.textContent = 'Stop Emotiv';
      else if (active && this.activeDevice === 'emotiv-ws') this.preflightButton.textContent = 'Stop Emotiv';
      else if (active && this.neuro?.live?.active) this.preflightButton.textContent = 'Stop Muse 2';
      else this.preflightButton.textContent = 'Connect EEG';
    }
    const isEmotiv = this.activeDevice === 'emotiv' || this.activeDevice === 'emotiv-ws';
    if (this.preflightCalButton) {
      this.preflightCalButton.hidden = !isEmotiv;
      this.preflightCalButton.disabled = !this.isActive() || !isEmotiv;
    }
    const calState = this.getCalibrationProgress();
    if (this.preflightSkip) {
      this.preflightSkip.hidden = !(calState && calState.active && !calState.ready);
    }
    if (message !== undefined && this.preflightStatus) {
      this.preflightStatus.textContent = message;
      this.preflightStatus.hidden = false;
    }
    this.neuro.onLiveStatus?.();
  }

  apiUrl(path) {
    return `${this.apiBase}${path}`;
  }

  async connect(overrideUrl) {
    const resolved = this.resolveEndpoint(overrideUrl);
    if (!resolved.ok) {
      this.syncUI('SIMULATOR', '', resolved.error);
      return { ok: false, error: resolved.error };
    }

    this.stop();
    const token = {};
    this.requestToken = token;

    if (resolved.kind === 'ws') {
      if (!this.wsBridge) {
        const err = 'Emotiv WebSocket bridge client is unavailable.';
        this.syncUI('SIMULATOR', '', err);
        return { ok: false, error: err };
      }
      this.activeDevice = 'emotiv-ws';
      this.emotivStatus = 'connecting';
      this.neuro.setMode('eeg');
      this.wsBridge.connect(resolved.url);
      this.recordRecentLink(resolved.url);
      this.syncUI('CONNECTING', 'is-calibrating', `Connecting to Emotiv WebSocket (${resolved.url})…`);
      this.neuro.onLiveConnected?.('emotiv');
      return { ok: true, device: 'emotiv', transport: 'ws' };
    }

    const base = resolved.base;
    this.apiBase = base;
    this.syncUI('DETECTING', 'is-calibrating', base ? `Detecting EEG headset at ${base}…` : 'Detecting local EEG server…');

    let info = null;
    try {
      const resp = await fetch(`${base}/api/eeg/info`, {
        cache: 'no-store',
        mode: base ? 'cors' : 'same-origin',
        signal: AbortSignal.timeout(5000)
      });
      if (this.requestToken !== token) return { ok: false, cancelled: true };
      if (resp.status === 404) {
        // Backward-compatibility: older Muse 2 eeg/live_game.py without /api/eeg/info
        info = { device: 'muse2', transport: 'http-poll' };
      } else if (resp.ok) {
        info = await resp.json();
      } else {
        throw new Error(`HTTP ${resp.status}`);
      }
    } catch {
      if (this.requestToken !== token) return { ok: false, cancelled: true };
      this.requestToken = null;
      const hint = base
        ? `No EEG server reachable at ${base}. Confirm Tailscale/Cloudflare tunnel is running, or continue in Simulator mode.`
        : 'No local EEG server found on port 8001. Start eeg/live_game.py (Muse 2) or Monitor/run_eeg_bridge.py (Emotiv), or enter an https:// tunnel URL.';
      this.syncUI('SIMULATOR', '', hint);
      return { ok: false, error: hint };
    }

    if (this.requestToken !== token) return { ok: false, cancelled: true };

    if (base) {
      this.recordRecentLink(base);
    }

    if (info && info.device === 'emotiv') {
      return this.startEmotivHttp(base, token, info);
    }

    this.activeDevice = 'muse2';
    if (this.neuro.live) {
      await this.neuro.live.start(base);
      if (!this.neuro.live.active) {
        this.activeDevice = null;
      }
      return { ok: !!this.neuro.live.active, device: 'muse2', transport: 'http-poll' };
    }
    return { ok: false, error: 'Muse 2 client unavailable.' };
  }

  async startEmotivHttp(base, token, info = {}) {
    this.apiBase = base;
    this.activeDevice = 'emotiv';
    this.emotivStatus = 'waiting';
    this.emotivCalRequested = false;
    this.emotivCalDone = false;
    this.emotivCalProgress = 0;
    this.emotivArtifact = 'CLEAN';
    this.emotivPzFrozen = false;
    this.emotivPzArtifact = 'CLEAN';
    this.emotivBaselineSource = 'NONE';
    this.packetSeq = null;
    this.packetRateHz = 0;
    this.lastSamplePerfMs = 0;
    this.latestFrame = null;

    this.neuro.clearReplay();
    this.neuro.setMode('eeg');
    const modeTag = info.mode === 'demo' ? 'DEMO Emotiv Insight' : 'Emotiv Insight';
    this.syncUI('CONNECTING', 'is-calibrating', `Connecting to ${modeTag}…`);

    try {
      const resp = await fetch(this.apiUrl('/api/local-eeg/start'), {
        method: 'POST',
        headers: { 'X-EEG-Local': '1' },
        mode: base ? 'cors' : 'same-origin',
        signal: AbortSignal.timeout(8000)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (this.requestToken !== token) {
        this.endEmotivSession(data.session);
        return { ok: false, cancelled: true };
      }
      this.session = data.session;
      this.emotivMessage = `${modeTag} connected. Click CAL 20s to calibrate resting baseline, or begin flight.`;
      this.syncUI('EMOTIV WAIT', 'is-calibrating', this.emotivMessage);
      this.neuro.onLiveConnected?.('emotiv');
      this.pollEmotiv(token);
      return { ok: true, device: 'emotiv', transport: 'http-poll' };
    } catch {
      if (this.requestToken === token) {
        this.stop(`Could not start Emotiv session at ${base || 'same origin'}. Check the server/tunnel.`);
      }
      return { ok: false, error: 'Failed to start Emotiv session.' };
    }
  }

  async pollEmotiv(token) {
    try {
      const resp = await fetch(this.apiUrl(`/api/local-eeg?session=${this.session}`), {
        cache: 'no-store',
        mode: this.apiBase ? 'cors' : 'same-origin',
        signal: AbortSignal.timeout(2500)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const frame = await resp.json();
      if (this.requestToken !== token) return;
      this.handleEmotivFrame(frame);
    } catch {
      if (this.requestToken !== token) return;
      this.emotivStatus = 'server_lost';
      this.emotivMessage = 'Connection to Emotiv bridge interrupted. Reconnecting…';
      this.syncUI('RECONNECTING', 'is-calibrating', this.emotivMessage);
    }
    if (this.requestToken === token) {
      this.pollTimer = setTimeout(() => this.pollEmotiv(token), 250);
    }
  }

  handleEmotivFrame(frame) {
    this.latestFrame = frame;
    if (typeof frame.packetRateHz === 'number') this.packetRateHz = frame.packetRateHz;
    if (frame.sample && frame.packetSeq !== this.packetSeq) {
      this.packetSeq = frame.packetSeq;
      this.handleEmotivSample(frame.sample, frame.source === 'demo');
      this.neuro.onEegSample?.(frame.sample);
      return;
    }
    if (frame.status === 'error') {
      this.emotivStatus = 'error';
      this.emotivMessage = frame.message || 'Emotiv bridge reported an error.';
      this.syncUI('ERROR', '', this.emotivMessage);
    } else if (!frame.sample) {
      this.emotivStatus = 'waiting';
      this.emotivMessage = frame.message || 'Waiting for Emotiv Insight headset stream…';
      this.syncUI('EMOTIV WAIT', 'is-calibrating', this.emotivMessage);
    }
  }

  getAgeMs() {
    if (this.lastSamplePerfMs <= 0) return null;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    return Math.max(0, Math.round(now - this.lastSamplePerfMs));
  }

  handleEmotivSample(sample, isDemo = false) {
    const wasCal = this.emotivStatus === 'calibrating';
    this.lastSamplePerfMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    this.neuro.applyEegSample(sample);
    this.emotivArtifact = sample.artifact_status || 'CLEAN';
    this.emotivPzFrozen = !!sample.pz_is_frozen;
    this.emotivPzArtifact = sample.pz_artifact_status || 'CLEAN';
    this.emotivBaselineSource = sample.baseline_source || 'NONE';
    this.emotivCalProgress = Math.max(0, Math.min(100, Number(sample.cal_progress) || 0));

    const prefix = isDemo ? 'Demo Emotiv · ' : 'Emotiv Insight · ';
    if (sample.is_calibrating) {
      this.emotivStatus = 'calibrating';
      this.emotivCalDone = false;
      this.emotivMessage = `${prefix}Resting calibration ${Math.round(this.emotivCalProgress)}% — Keep still, jaw loose, eyes open.`;
      this.syncUI(`CAL ${Math.round(this.emotivCalProgress)}%`, 'is-calibrating', this.emotivMessage);
    } else {
      if (wasCal && sample.calibrated) {
        this.emotivCalDone = true;
      } else if (sample.calibrated && this.emotivCalRequested) {
        this.emotivCalDone = true;
      }
      this.emotivStatus = 'ready';
      const baseTag = this.emotivBaselineSource === 'NONE' ? 'UNCAL · click CAL 20s' : this.emotivBaselineSource;
      const artTag = this.emotivPzFrozen ? this.emotivPzArtifact : (this.emotivArtifact !== 'CLEAN' ? `Pz OK (${this.emotivArtifact})` : 'CLEAN');
      this.emotivMessage = `${prefix}LIVE (${baseTag}) · ${artTag}`;
      this.syncUI('EMOTIV LIVE', 'is-live', this.emotivMessage);
    }
  }

  endEmotivSession(sessionId) {
    if (!sessionId) return;
    fetch(this.apiUrl(`/api/local-eeg/stop?session=${sessionId}`), {
      method: 'POST',
      headers: { 'X-EEG-Local': '1' },
      mode: this.apiBase ? 'cors' : 'same-origin',
      keepalive: true
    }).catch(() => {});
  }

  async requestCalibration() {
    if (this.activeDevice === 'emotiv-ws' && this.wsBridge) {
      const ok = this.wsBridge.requestCalibration();
      if (ok) {
        this.emotivCalRequested = true;
        this.emotivCalDone = false;
        this.emotivStatus = 'calibrating';
        this.emotivCalProgress = 0;
        this.syncUI('CAL 0%', 'is-calibrating', 'Emotiv 20s resting calibration started — keep still, jaw loose.');
      }
      return ok;
    }
    if (this.activeDevice === 'emotiv' && this.session) {
      try {
        const resp = await fetch(this.apiUrl(`/api/local-eeg/calibrate?session=${this.session}`), {
          method: 'POST',
          headers: { 'X-EEG-Local': '1' },
          mode: this.apiBase ? 'cors' : 'same-origin',
          signal: AbortSignal.timeout(4000)
        });
        if (!resp.ok) throw new Error();
        this.emotivCalRequested = true;
        this.emotivCalDone = false;
        this.emotivStatus = 'calibrating';
        this.emotivCalProgress = 0;
        this.syncUI('CAL 0%', 'is-calibrating', 'Emotiv 20s resting calibration started — keep still, jaw loose.');
        return true;
      } catch {
        this.syncUI('EMOTIV LIVE', 'is-calibrating', 'Failed to start Emotiv calibration. Check connection.');
      }
    }
    return false;
  }

  sendGameEvent(eventType, detail = '') {
    if (this.activeDevice === 'emotiv-ws' && this.wsBridge) {
      return this.wsBridge.sendGameEvent(eventType, detail);
    }
    if (this.activeDevice === 'emotiv' && this.session) {
      fetch(this.apiUrl(`/api/local-eeg/event?session=${this.session}`), {
        method: 'POST',
        headers: { 'X-EEG-Local': '1', 'Content-Type': 'application/json' },
        mode: this.apiBase ? 'cors' : 'same-origin',
        body: JSON.stringify({ event_type: eventType, detail: String(detail || '') }),
        keepalive: true
      }).catch(() => {});
      return true;
    }
    return false;
  }

  stop(message) {
    this.requestToken = null;
    clearTimeout(this.pollTimer);
    this.pollTimer = null;

    if (this.activeDevice === 'emotiv') {
      const oldSession = this.session;
      this.session = null;
      this.endEmotivSession(oldSession);
      if (this.neuro.getMode() === 'eeg') this.neuro.setMode('sim');
    } else if (this.activeDevice === 'emotiv-ws') {
      if (this.wsBridge) this.wsBridge.disconnect();
      if (this.neuro.getMode() === 'eeg') this.neuro.setMode('sim');
    }

    if (this.neuro && this.neuro.live && this.neuro.live.active) {
      this.neuro.live.stop(message || 'Live EEG disconnected.');
    }

    this.activeDevice = null;
    this.emotivStatus = 'disconnected';
    this.emotivCalRequested = false;
    this.emotivCalDone = false;
    this.emotivCalProgress = 0;
    this.latestFrame = null;
    this.packetSeq = null;
    this.packetRateHz = 0;
    this.lastSamplePerfMs = 0;

    if (message !== undefined) {
      this.syncUI('SIMULATOR', '', message);
    } else {
      this.syncUI('SIMULATOR', '');
    }
  }

  getTelemetrySnapshot() {
    if (this.activeDevice === 'emotiv' || this.activeDevice === 'emotiv-ws') {
      const sample = this.latestFrame?.sample || this.neuro?.getLatestEeg?.() || null;
      return {
        device: 'emotiv',
        active: this.isActive(),
        status: this.emotivStatus,
        baselineSource: this.emotivBaselineSource,
        calProgress: Math.round(this.emotivCalProgress),
        artifact: this.emotivArtifact,
        pzFrozen: this.emotivPzFrozen,
        pzArtifact: this.emotivPzArtifact,
        packetRateHz: this.packetRateHz,
        pzAlpha: sample?.metrics && typeof sample.metrics.pz_alpha === 'number' ? sample.metrics.pz_alpha : null,
        message: this.emotivMessage
      };
    }
    if (this.neuro && this.neuro.live && this.neuro.live.active &&
        typeof this.neuro.live.getTelemetrySnapshot === 'function') {
      return this.neuro.live.getTelemetrySnapshot();
    }
    return {
      device: 'simulator',
      active: false,
      status: 'simulator',
      message: 'Simulator mode active'
    };
  }

  getCalibrationProgress() {
    if (this.activeDevice === 'emotiv' || this.activeDevice === 'emotiv-ws') {
      const isCal = this.emotivStatus === 'calibrating';
      const isReady = this.emotivStatus === 'ready' && (this.emotivCalDone || this.emotivBaselineSource !== 'NONE');
      const pct = Math.round(this.emotivCalProgress);
      const contactHint = this.emotivPzFrozen
        ? `Check Pz contact / jaw EMG (${this.emotivPzArtifact})`
        : '';
      return {
        device: 'emotiv',
        active: this.isActive(),
        ready: isReady,
        status: isCal ? 'baseline_calibration' : this.emotivStatus,
        windows: pct,
        target: 100,
        progressPct: pct,
        calibrated: this.emotivCalDone || this.emotivBaselineSource !== 'NONE',
        baselineSource: this.emotivBaselineSource,
        contactHint,
        message: this.emotivMessage
      };
    }
    if (this.neuro && this.neuro.live && typeof this.neuro.live.getCalibrationProgress === 'function') {
      const muse = this.neuro.live.getCalibrationProgress();
      return { device: 'muse2', ...muse };
    }
    return null;
  }

  destroy() {
    this.stop();
    this.preflightButton?.removeEventListener('click', this.onConnectClick);
    this.preflightCalButton?.removeEventListener('click', this.onCalClick);
    this.preflightSkip?.removeEventListener('click', this.onSkipClick);
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pagehide', this.onPageHide);
    }
  }
}

window.UnifiedEegConnector = UnifiedEegConnector;
