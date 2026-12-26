class LiveEEG {
  constructor(neuro) {
    this.neuro = neuro;
    this.button = document.getElementById('eeg-live-connect');
    this.preflightButton = document.getElementById('eeg-preflight-connect');
    this.preflightSkip = document.getElementById('eeg-preflight-skip');
    this.preflightBadge = document.getElementById('eeg-preflight-badge');
    this.serverUrlInput = document.getElementById('eeg-server-url');
    this.toggle = document.getElementById('eeg-live-toggle');
    this.plot = document.getElementById('eeg-live-plot');
    this.status = document.getElementById('eeg-live-status');
    this.preflight = document.getElementById('eeg-live-preflight');
    this.canvas = document.getElementById('eeg-live-waveform');
    this.quality = document.getElementById('eeg-live-quality');
    this.active = false;
    this.ready = false;
    this.lastReady = null;
    this.sequence = null;
    this.apiBase = '';
    this.baselineWindows = 0;
    this.baselineTarget = 60;
    this.streamStatus = 'disconnected';
    this.source = null;
    this.qualityFlags = null;
    this.contactHint = '';
    this.statusMessage = '';
    this.vrWaveformWanted = false;
    this.lastWaveform = [];
    this.lastChannels = [];
    this.onConnect = () => this.active ? this.stop() : this.start();
    this.onSkip = () => this.stop('Continuing in Simulator mode without Live EEG.');
    this.onToggle = () => {
      this.plot.hidden = !this.plot.hidden;
      this.toggle.textContent = this.plot.hidden ? 'Show EEG' : 'Hide EEG';
      this.toggle.setAttribute('aria-expanded', String(!this.plot.hidden));
    };
    this.onPageHide = () => this.stop();
    this.button?.addEventListener('click', this.onConnect);
    this.managedByConnector = typeof window !== 'undefined' && Boolean(window.UnifiedEegConnector);
    if (!this.managedByConnector) {
      this.preflightButton?.addEventListener('click', this.onConnect);
      this.preflightSkip?.addEventListener('click', this.onSkip);
      this.syncBadge('SIMULATOR', '');
    }
    this.toggle?.addEventListener('click', this.onToggle);
    window.addEventListener('pagehide', this.onPageHide);
  }

  setVrWaveformEnabled(enabled) {
    this.vrWaveformWanted = !!enabled;
  }

  getTelemetrySnapshot() {
    return {
      device: 'muse2',
      active: this.active,
      ready: this.ready,
      status: this.streamStatus,
      source: this.source,
      baselineWindows: this.baselineWindows,
      baselineTarget: this.baselineTarget,
      channels: this.lastChannels,
      waveform: this.lastWaveform,
      quality: this.qualityFlags,
      contactHint: this.contactHint,
      message: this.statusMessage
    };
  }

  getCalibrationProgress() {
    return {
      active: this.active,
      ready: this.ready,
      status: this.streamStatus,
      windows: this.baselineWindows,
      target: this.baselineTarget,
      source: this.source,
      quality: this.qualityFlags,
      contactHint: this.contactHint,
      message: this.statusMessage
    };
  }

  resolveApiBase() {
    const raw = (this.serverUrlInput && typeof this.serverUrlInput.value === 'string')
      ? this.serverUrlInput.value.trim()
      : '';
    if (!raw) return { ok: true, base: '' };
    const cleaned = raw.replace(/\/+$/, '');
    if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) {
      return { ok: false, error: 'Enter a valid https:// EEG server URL, or leave blank for same-origin.' };
    }
    const pageProto = (typeof window !== 'undefined' && window.location && window.location.protocol) || '';
    if (pageProto === 'https:' && /^http:\/\//i.test(cleaned)) {
      return { ok: false, error: 'HTTPS pages require an https:// EEG server URL (use Tailscale Funnel or Cloudflare Tunnel).' };
    }
    return { ok: true, base: cleaned };
  }

  apiUrl(path) {
    return `${this.apiBase}${path}`;
  }

  syncBadge(label, stateClass) {
    if (!this.preflightBadge) return;
    this.preflightBadge.textContent = label;
    if (this.preflightBadge.classList && typeof this.preflightBadge.classList.remove === 'function') {
      this.preflightBadge.classList.remove('is-live', 'is-calibrating');
      if (stateClass) this.preflightBadge.classList.add(stateClass);
    }
  }

  syncButtons() {
    const label = this.active ? 'Stop Live EEG' : 'Connect Live EEG';
    const preLabel = this.active ? 'Stop Muse 2' : (this.managedByConnector ? 'Connect EEG' : 'Connect Muse 2');
    if (this.button) this.button.textContent = label;
    if (this.preflightButton && (!this.managedByConnector || !this.neuro.eegConnector || this.neuro.eegConnector.activeDevice !== 'emotiv')) {
      this.preflightButton.textContent = preLabel;
    }
    if (this.preflightSkip && (!this.managedByConnector || !this.neuro.eegConnector || this.neuro.eegConnector.activeDevice !== 'emotiv')) {
      this.preflightSkip.hidden = !(this.active && !this.ready);
    }
  }

  showStatus(message) {
    for (const element of [this.status, this.preflight]) {
      if (element && element.textContent !== message) element.textContent = message;
    }
    if (this.preflight && !this.preflightBadge) {
      this.preflight.hidden = !this.active;
    } else if (this.preflight) {
      this.preflight.hidden = false;
    }
    this.syncButtons();
    this.neuro.onLiveStatus?.();
  }

  endCapture(session) {
    if (!session) return;
    fetch(this.apiUrl(`/api/local-eeg/stop?session=${session}`), {
      method: 'POST',
      headers: { 'X-EEG-Local': '1' },
      mode: this.apiBase ? 'cors' : 'same-origin',
      keepalive: true
    }).catch(() => {});
  }

  async start(apiBaseOverride) {
    const resolved = apiBaseOverride !== undefined
      ? { ok: true, base: String(apiBaseOverride || '').replace(/\/+$/, '') }
      : this.resolveApiBase();
    if (!resolved.ok) {
      this.syncBadge('SIMULATOR', '');
      this.showStatus(resolved.error);
      return;
    }
    if (this.neuro.getMode && this.neuro.getMode() === 'eeg') {
      this.neuro.setMode('sim');
    }
    this.apiBase = resolved.base;
    this.neuro.clearReplay();
    this.manual = Object.fromEntries(EEG_REPLAY_KEYS.map(key => [key, this.neuro.values[key]]));
    this.neuro.setReplayScores(this.neuro.defaults, true);
    this.active = true;
    this.ready = false;
    this.lastReady = null;
    this.sequence = null;
    this.baselineWindows = 0;
    this.baselineTarget = 60;
    this.streamStatus = 'connecting';
    this.source = null;
    this.qualityFlags = null;
    this.contactHint = '';
    const request = {};
    this.request = request;
    if (this.neuro.eegConnector && this.active && this.neuro.eegConnector.activeDevice === null) {
      this.neuro.eegConnector.activeDevice = 'muse2';
    }
    this.syncBadge('CONNECTING', 'is-calibrating');
    this.showStatus(this.apiBase ? `Connecting to EEG server (${this.apiBase})…` : 'Connecting to local EEG…');
    try {
      const response = await fetch(this.apiUrl('/api/local-eeg/start'), {
        method: 'POST',
        headers: { 'X-EEG-Local': '1' },
        mode: this.apiBase ? 'cors' : 'same-origin',
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error();
      const { session } = await response.json();
      if (this.request !== request) {
        this.endCapture(session);
        return;
      }
      this.session = session;
      this.streamStatus = 'waiting';
      this.neuro.onLiveConnected?.('muse2');
      this.poll(request);
    } catch {
      if (this.request === request) {
        const hint = this.apiBase
          ? `EEG server unreachable at ${this.apiBase}. Check the tunnel or continue without EEG.`
          : 'Live EEG server unavailable. Start eeg/live_game.py, enter an HTTPS tunnel URL, or continue in Simulator mode.';
        this.stop(hint);
      }
    }
  }

  stop(message = 'Live EEG disconnected.') {
    if (!this.active) return;
    this.active = false;
    this.ready = false;
    this.streamStatus = 'disconnected';
    this.baselineWindows = 0;
    this.baselineTarget = 60;
    this.source = null;
    this.qualityFlags = null;
    this.contactHint = '';
    this.lastWaveform = [];
    this.lastChannels = [];
    this.statusMessage = message;
    this.request = null;
    clearTimeout(this.timer);
    this.endCapture(this.session);
    this.session = null;
    if (this.manual) {
      this.neuro.setReplayScores(this.manual, false);
    }
    if (this.plot) this.plot.hidden = true;
    if (this.toggle) {
      this.toggle.textContent = 'Show EEG';
      this.toggle.setAttribute('aria-expanded', 'false');
    }
    this.draw([], []);
    if (this.quality) this.quality.textContent = '';
    this.syncBadge('SIMULATOR', '');
    this.showStatus(message);
    if (this.neuro.eegConnector && this.neuro.eegConnector.activeDevice === 'muse2') {
      this.neuro.eegConnector.activeDevice = null;
    }
  }

  async poll(request) {
    try {
      const waveform = ((this.plot && !this.plot.hidden) || this.vrWaveformWanted) ? 1 : 0;
      const response = await fetch(this.apiUrl(`/api/local-eeg?session=${this.session}&waveform=${waveform}`), {
        cache: 'no-store',
        mode: this.apiBase ? 'cors' : 'same-origin',
        signal: AbortSignal.timeout(2000)
      });
      if (!response.ok) throw new Error();
      const frame = await response.json();
      if (this.request !== request) return;
      this.update(frame);
    } catch {
      if (this.request !== request) return;
      this.update({ status: 'server_lost' });
    }
    if (this.request === request) this.timer = setTimeout(() => this.poll(request), 450);
  }

  update(frame) {
    const now = performance.now();
    const scores = frame.parameters;
    const valid = frame.status === 'ready' && EEG_REPLAY_KEYS.every(key =>
      Number.isFinite(scores?.[key]) && scores[key] >= 0 && scores[key] <= 1);
    if (valid && frame.sequence !== this.sequence) {
      this.lastReady = now;
      this.sequence = frame.sequence;
      this.neuro.setReplayScores(scores, true);
    }
    const holding = this.lastReady !== null && now - this.lastReady < EEG_REPLAY_HOLD_SECONDS * 1000;
    if (!holding && this.lastReady !== null) {
      this.lastReady = null;
      this.neuro.setReplayScores(this.neuro.defaults, true);
    }
    this.ready = valid && holding;

    if (Array.isArray(frame.waveform)) {
      this.lastWaveform = frame.waveform;
      this.lastChannels = Array.isArray(frame.channels) ? frame.channels : this.lastChannels;
    }

    if (this.plot && !this.plot.hidden) {
      this.draw(frame.waveform ?? [], frame.channels ?? []);
      if (this.quality) {
        this.quality.textContent = frame.quality
          ? Object.entries(frame.quality).map(([channel, flag]) => `${channel} ${flag === 'PASS' ? 'OK' : flag === 'CALIBRATING' ? 'calibrating' : 'check'}`).join(' · ')
          : 'No waveform available.';
      }
    }

    const prefix = frame.source === 'recording' ? 'Test recording · ' : '';
    const target = Number.isFinite(frame.baselineTarget) && frame.baselineTarget > 0 ? frame.baselineTarget : 60;
    const windows = Number.isFinite(frame.baselineWindows) ? Math.max(0, Math.min(target, frame.baselineWindows)) : 0;
    const progress = `${windows} of ${target} clean windows collected`;
    const action = holding ? 'Holding the last valid scores.' : 'Using default scores if you are in flight.';
    this.streamStatus = frame.status || 'server_lost';
    this.baselineWindows = windows;
    this.baselineTarget = target;
    this.source = frame.source ?? this.source;
    this.qualityFlags = frame.quality ?? null;
    this.contactHint = '';
    let message;
    switch (frame.status) {
      case 'waiting':
        this.syncBadge('WAITING', 'is-calibrating');
        message = frame.message ?? 'Waiting for one Muse 2 EEG stream.';
        if (this.sequence !== null) message += ` ${action}`;
        break;
      case 'warmup':
      case 'artifact_calibration':
        this.syncBadge('CALIBRATING', 'is-calibrating');
        message = 'Calibrating signal quality. Keep still and blink normally.';
        break;
      case 'baseline_calibration':
        this.syncBadge('CALIBRATING', 'is-calibrating');
        message = `Calibrating your baseline. ${progress}.`;
        break;
      case 'ready':
        this.syncBadge(this.ready ? 'LIVE' : 'WAITING', this.ready ? 'is-live' : 'is-calibrating');
        message = this.ready
          ? 'Calibration complete. Live EEG is ready. You can begin flight.'
          : `Waiting for fresh EEG. ${action}`;
        break;
      case 'signal_rejected':
      case 'invalid_spectrum': {
        this.syncBadge('CHECK FIT', 'is-calibrating');
        const check = ['AF7', 'AF8'].filter(channel =>
          frame.quality?.[channel] && !['PASS', 'CALIBRATING', 'WARMUP'].includes(frame.quality[channel]));
        this.contactHint = check.length ? `Check forehead contact at ${check.join(' and ')} and keep still` : 'Keep still for clean EEG';
        const hint = check.length ? ` Check forehead contact at ${check.join(' and ')} and keep still.` : '';
        message = windows < target
          ? `Calibration waiting for clean EEG. ${progress}.${hint}`
          : `EEG window rejected.${hint} ${action}`;
        break;
      }
      case 'ended':
        this.syncBadge('ENDED', '');
        message = 'The EEG session ended. Stop Live EEG and reconnect to start another session.';
        break;
      case 'error':
        this.syncBadge('ERROR', '');
        message = frame.message ?? 'The EEG stream failed. Stop Live EEG and try again.';
        break;
      default:
        this.syncBadge('RECONNECTING', 'is-calibrating');
        message = `Connection to the EEG server interrupted. ${action}`;
    }
    this.statusMessage = prefix + message;
    this.showStatus(this.statusMessage);
  }

  draw(rows, channels) {
    if (!this.canvas || typeof this.canvas.getContext !== 'function') return;
    const ctx = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    if (rows.length < 2) return;
    const colors = ['#7bd8ff', '#64ecc4', '#ffcf70', '#e3a9ff'];
    const latest = rows[rows.length - 1][0];
    const band = height / channels.length;
    channels.forEach((channel, index) => {
      const values = rows.map(row => row[index + 1]).filter(Number.isFinite);
      if (!values.length) return;
      const low = Math.min(...values);
      const high = Math.max(...values);
      const top = band * index;
      ctx.strokeStyle = '#24445e';
      ctx.beginPath();
      ctx.moveTo(0, top + band / 2);
      ctx.lineTo(width, top + band / 2);
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = colors[index];
      ctx.beginPath();
      let connected = false;
      let previousTime = null;
      for (const row of rows) {
        const [stamp] = row;
        const value = row[index + 1];
        const x = width * (1 - (latest - stamp) / 5);
        if (!Number.isFinite(value) || x < 0) {
          connected = false;
          continue;
        }
        const y = top + band - 4 - (value - low) / Math.max(high - low, 1) * (band - 18);
        if (connected && stamp > previousTime && stamp - previousTime < 0.1) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        previousTime = stamp;
        connected = true;
      }
      ctx.stroke();
      ctx.font = '12px system-ui';
      ctx.fillText(`${channel}  ${Math.round(low)} to ${Math.round(high)} µV`, 5, top + 12);
    });
  }

  destroy() {
    this.stop();
    this.button?.removeEventListener('click', this.onConnect);
    if (!this.managedByConnector) {
      this.preflightButton?.removeEventListener('click', this.onConnect);
      this.preflightSkip?.removeEventListener('click', this.onSkip);
    }
    this.toggle?.removeEventListener('click', this.onToggle);
    window.removeEventListener('pagehide', this.onPageHide);
  }
}

window.LiveEEG = LiveEEG;
