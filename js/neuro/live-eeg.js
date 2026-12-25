class LiveEEG {
  constructor(neuro) {
    this.neuro = neuro;
    this.button = document.getElementById('eeg-live-connect');
    this.toggle = document.getElementById('eeg-live-toggle');
    this.plot = document.getElementById('eeg-live-plot');
    this.status = document.getElementById('eeg-live-status');
    this.preflight = document.getElementById('eeg-live-preflight');
    this.canvas = document.getElementById('eeg-live-waveform');
    this.quality = document.getElementById('eeg-live-quality');
    this.active = false;
    this.ready = false;
    this.onConnect = () => this.active ? this.stop() : this.start();
    this.onToggle = () => {
      this.plot.hidden = !this.plot.hidden;
      this.toggle.textContent = this.plot.hidden ? 'Show EEG' : 'Hide EEG';
      this.toggle.setAttribute('aria-expanded', String(!this.plot.hidden));
    };
    this.onPageHide = () => this.stop();
    this.button.addEventListener('click', this.onConnect);
    this.toggle.addEventListener('click', this.onToggle);
    window.addEventListener('pagehide', this.onPageHide);
  }

  showStatus(message) {
    for (const element of [this.status, this.preflight]) {
      if (element.textContent !== message) element.textContent = message;
    }
    this.preflight.hidden = !this.active;
    this.neuro.onLiveStatus?.();
  }

  endCapture(session) {
    if (!session) return;
    fetch(`/api/local-eeg/stop?session=${session}`, {
      method: 'POST', headers: { 'X-EEG-Local': '1' }, keepalive: true
    }).catch(() => {});
  }

  async start() {
    this.neuro.clearReplay();
    this.manual = Object.fromEntries(EEG_REPLAY_KEYS.map(key => [key, this.neuro.values[key]]));
    this.neuro.setReplayScores(this.neuro.defaults, true);
    this.active = true;
    this.ready = false;
    this.lastReady = null;
    this.sequence = null;
    this.button.textContent = 'Stop Live EEG';
    const request = {};
    this.request = request;
    this.showStatus('Connecting to local EEG…');
    try {
      const response = await fetch('/api/local-eeg/start', {
        method: 'POST', headers: { 'X-EEG-Local': '1' }, signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error();
      const { session } = await response.json();
      if (this.request !== request) {
        this.endCapture(session);
        return;
      }
      this.session = session;
      this.poll(request);
    } catch {
      if (this.request === request) {
        this.stop('Live EEG server unavailable. Open the game at 127.0.0.1:8001 using the live server.');
      }
    }
  }

  stop(message = 'Live EEG disconnected.') {
    if (!this.active) return;
    this.active = false;
    this.ready = false;
    this.request = null;
    clearTimeout(this.timer);
    this.endCapture(this.session);
    this.session = null;
    this.neuro.setReplayScores(this.manual, false);
    this.button.textContent = 'Connect Live EEG';
    this.plot.hidden = true;
    this.toggle.textContent = 'Show EEG';
    this.toggle.setAttribute('aria-expanded', 'false');
    this.draw([], []);
    this.quality.textContent = '';
    this.showStatus(message);
  }

  async poll(request) {
    try {
      const waveform = this.plot.hidden ? 0 : 1;
      const response = await fetch(`/api/local-eeg?session=${this.session}&waveform=${waveform}`, {
        cache: 'no-store', signal: AbortSignal.timeout(2000)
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

    if (!this.plot.hidden) {
      this.draw(frame.waveform ?? [], frame.channels ?? []);
      this.quality.textContent = frame.quality
        ? Object.entries(frame.quality).map(([channel, flag]) => `${channel} ${flag === 'PASS' ? 'OK' : flag === 'CALIBRATING' ? 'calibrating' : 'check'}`).join(' · ')
        : 'No waveform available.';
    }

    const prefix = frame.source === 'recording' ? 'Test recording · ' : '';
    const progress = `${frame.baselineWindows ?? 0} of ${frame.baselineTarget ?? 60} clean windows collected`;
    const action = holding ? 'Holding the last valid scores.' : 'Using default scores if you are in flight.';
    let message;
    switch (frame.status) {
      case 'waiting':
        message = frame.message ?? 'Waiting for one Muse 2 EEG stream.';
        if (this.sequence !== null) message += ` ${action}`;
        break;
      case 'warmup':
      case 'artifact_calibration':
        message = 'Calibrating signal quality. Keep still and blink normally.';
        break;
      case 'baseline_calibration':
        message = `Calibrating your baseline. ${progress}.`;
        break;
      case 'ready':
        message = this.ready
          ? 'Calibration complete. Live EEG is ready. You can begin flight.'
          : `Waiting for fresh EEG. ${action}`;
        break;
      case 'signal_rejected':
      case 'invalid_spectrum': {
        const check = ['AF7', 'AF8'].filter(channel =>
          frame.quality?.[channel] && !['PASS', 'CALIBRATING', 'WARMUP'].includes(frame.quality[channel]));
        const hint = check.length ? ` Check forehead contact at ${check.join(' and ')} and keep still.` : '';
        message = frame.baselineWindows < frame.baselineTarget
          ? `Calibration waiting for clean EEG. ${progress}.${hint}`
          : `EEG window rejected.${hint} ${action}`;
        break;
      }
      case 'ended':
        message = 'The EEG session ended. Stop Live EEG and reconnect to start another session.';
        break;
      case 'error':
        message = frame.message ?? 'The EEG stream failed. Stop Live EEG and try again.';
        break;
      default:
        message = `Connection to the EEG server interrupted. ${action}`;
    }
    this.showStatus(prefix + message);
  }

  draw(rows, channels) {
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
    this.button.removeEventListener('click', this.onConnect);
    this.toggle.removeEventListener('click', this.onToggle);
    window.removeEventListener('pagehide', this.onPageHide);
  }
}

window.LiveEEG = LiveEEG;
