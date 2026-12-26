/* Space Focus Browser WebSocket Client for EMOTIV Insight Bridge
 * Connects to Monitor/spacefocus_ws_bridge.py (default ws://127.0.0.1:8765),
 * tracks packet freshness, relays live EEG packets + mapped parameters,
 * and sends lightweight commands (start_calibration, game_event).
 */
class EmotivBridgeClient {
  constructor(options = {}) {
    this.url = options.url || 'ws://127.0.0.1:8765';
    this.staleAfterMs = options.staleAfterMs || 2000;
    this.reconnectDelayMs = options.reconnectDelayMs || 3000;
    this.autoReconnect = options.autoReconnect !== undefined ? !!options.autoReconnect : false;

    this.onSample = typeof options.onSample === 'function' ? options.onSample : null;
    this.onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : null;

    this.ws = null;
    this.status = 'disconnected'; // disconnected | connecting | connected | stale | error
    this.manualDisconnect = false;
    this.reconnectTimer = null;
    this.staleTimer = null;
    this.lastError = '';

    this.latestSample = null;
    this.lastPacketPerfMs = 0;
    this.packetCount = 0;
    this.rateWindowStartMs = 0;
    this.rateWindowCount = 0;
    this.packetRateHz = 0;
  }

  static nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  setUrl(url) {
    const clean = String(url || '').trim();
    if (clean.startsWith('ws://') || clean.startsWith('wss://')) {
      this.url = clean;
    }
  }

  setStatus(status, detail = '') {
    if (status === 'error') this.lastError = detail;
    const changed = this.status !== status || detail !== '';
    this.status = status;
    if (changed && this.onStatusChange) {
      this.onStatusChange(status, detail);
    }
  }

  isConnected() {
    return this.status === 'connected' || this.status === 'stale';
  }

  isFresh() {
    if (!this.latestSample || this.lastPacketPerfMs <= 0) return false;
    return (EmotivBridgeClient.nowMs() - this.lastPacketPerfMs) <= this.staleAfterMs;
  }

  getAgeMs() {
    if (this.lastPacketPerfMs <= 0) return null;
    return Math.max(0, Math.round(EmotivBridgeClient.nowMs() - this.lastPacketPerfMs));
  }

  connect(url = null) {
    if (url) this.setUrl(url);
    if (typeof WebSocket === 'undefined') {
      this.setStatus('error', 'WebSocket unavailable');
      return false;
    }
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) {
      return true;
    }

    this.manualDisconnect = false;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.setStatus('connecting', this.url);

    let sock;
    try {
      sock = new WebSocket(this.url);
    } catch (err) {
      this.setStatus('error', err ? String(err.message || err) : 'Connect error');
      this.scheduleReconnect();
      return false;
    }

    this.ws = sock;
    sock.onopen = () => {
      if (this.ws !== sock) return;
      this.lastError = '';
      this.rateWindowStartMs = EmotivBridgeClient.nowMs();
      this.rateWindowCount = 0;
      this.startStaleWatch();
      this.setStatus('connected', 'Bridge open — awaiting packets');
    };

    sock.onmessage = (event) => {
      if (this.ws !== sock) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (_err) {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'eeg_sample') {
        const now = EmotivBridgeClient.nowMs();
        this.latestSample = msg;
        this.lastPacketPerfMs = now;
        this.packetCount++;
        this.rateWindowCount++;
        if (now - this.rateWindowStartMs >= 2000) {
          this.packetRateHz = this.rateWindowCount / ((now - this.rateWindowStartMs) / 1000);
          this.rateWindowStartMs = now;
          this.rateWindowCount = 0;
        }
        if (this.status !== 'connected') {
          this.setStatus('connected', 'Streaming');
        }
        if (this.onSample) {
          this.onSample(msg);
        }
      }
    };

    sock.onerror = () => {
      if (this.ws !== sock) return;
      this.setStatus('error', `Cannot reach ${this.url}`);
    };

    sock.onclose = () => {
      if (this.ws !== sock) return;
      this.ws = null;
      this.stopStaleWatch();
      if (!this.manualDisconnect) {
        this.setStatus('disconnected', 'Bridge closed');
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected', 'Disconnected');
      }
    };
    return true;
  }

  disconnect() {
    this.manualDisconnect = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.stopStaleWatch();
    const sock = this.ws;
    this.ws = null;
    if (sock) {
      try {
        sock.close();
      } catch (_err) {
        // ignore
      }
    }
    this.setStatus('disconnected', 'Disconnected');
  }

  startStaleWatch() {
    this.stopStaleWatch();
    this.staleTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== 1) return;
      if (this.lastPacketPerfMs > 0 && (EmotivBridgeClient.nowMs() - this.lastPacketPerfMs) > this.staleAfterMs) {
        if (this.status !== 'stale') {
          this.setStatus('stale', 'No EEG packets > 2s');
        }
      }
    }, 500);
  }

  stopStaleWatch() {
    if (this.staleTimer) {
      clearInterval(this.staleTimer);
      this.staleTimer = null;
    }
  }

  scheduleReconnect() {
    if (!this.autoReconnect || this.manualDisconnect || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect) {
        this.connect();
      }
    }, this.reconnectDelayMs);
  }

  sendCommand(payload) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (_err) {
      return false;
    }
  }

  requestCalibration() {
    return this.sendCommand({ type: 'start_calibration' });
  }

  sendGameEvent(eventType, detail = '') {
    return this.sendCommand({ type: 'game_event', event_type: eventType, detail: String(detail || '') });
  }
}

window.EmotivBridgeClient = EmotivBridgeClient;
