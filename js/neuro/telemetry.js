/* Space Focus CSV Telemetry Recorder (Self-Contained Game + EMOTIV Insight EEG)
 * Logs ~8 Hz gameplay state + instant discrete events (HIT, AVOIDED, KEY_PRESS, SAFE_DOCK, etc.)
 * with LOCAL naive ISO timestamps matching Monitor/emotiv_insight_attention_cognitive_load_monitor.py.
 * Preserves all 33 original columns in order and appends 47 EEG/debug/band-power/Pz-gate columns (80 total).
 */
class GameTelemetryRecorder {
  constructor(buttonEl = null, sampleIntervalSec = 0.125) {
    this.buttonEl = buttonEl;
    this.sampleIntervalSec = sampleIntervalSec;
    this.isRecording = false;
    this.startPerfMs = 0;
    this.lastSampleElapsed = -1;
    this.rows = [];

    this.bandCols = [];
    const channels = ['AF3', 'T7', 'Pz', 'T8', 'AF4'];
    const bands = ['theta', 'alpha', 'betaL', 'betaH', 'gamma'];
    for (const ch of channels) {
      for (const b of bands) {
        this.bandCols.push(`${ch}/${b}`);
      }
    }

    this.header = [
      // Original 33 gameplay columns (backward-compatible order)
      'timestamp_iso',
      'elapsed_sec',
      'flight_time_sec',
      'game_state',
      'phase_label',
      'event_type',
      'event_detail',
      'keys_held',
      'is_moving',
      'is_stationary',
      'ship_x',
      'ship_y',
      'ship_vx',
      'ship_vy',
      'hits',
      'passed',
      'points',
      'level',
      'progress_pct',
      'asteroids_active',
      'distractors_active',
      'density',
      'speed_scale',
      'interval_scale',
      'param_attention',
      'param_relaxation',
      'param_cognitive_load',
      'param_fatigue',
      'param_distraction',
      'reward_multiplier',
      'safe_dock_active',
      'familiar_active',
      'shield_wave_active',
      // 12 EEG link, artifact & raw mapped param columns
      'input_mode',
      'eeg_connected',
      'eeg_timestamp_iso',
      'eeg_age_ms',
      'eeg_artifact_status',
      'eeg_is_frozen',
      'eeg_baseline_source',
      'eeg_cal_progress',
      'eeg_attention_raw',
      'eeg_relaxation_raw',
      'eeg_load_raw',
      'eeg_fatigue_raw',
      // 8 validated feature & gameplay debug columns
      'pz_alpha_log_z',
      'pz_rel_theta_z',
      'pz_focus_combo_z',
      'pz_load_log_z',
      'stillness_z',
      'betaH_gamma_af34',
      'hit_freeze_active',
      'consecutive_hits',
      // 25 raw EMOTIV Insight band powers (exact Monitor CSV naming)
      ...this.bandCols,
      // Independent Pz artifact gate status (appended for 0..77 backward compatibility)
      'pz_is_frozen',
      'pz_artifact_status'
    ];

    this.updateButton();
  }

  static formatLocalIsoMs(date = new Date()) {
    const pad2 = (n) => String(n).padStart(2, '0');
    const pad3 = (n) => String(n).padStart(3, '0');
    return (
      `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
      `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.${pad3(date.getMilliseconds())}`
    );
  }

  static formatFileTimestamp(date = new Date()) {
    const pad2 = (n) => String(n).padStart(2, '0');
    return (
      `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}_` +
      `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
    );
  }

  static escapeCsvCell(val) {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  static nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  start(snapshot = null) {
    if (this.isRecording) return;
    this.isRecording = true;
    this.startPerfMs = GameTelemetryRecorder.nowMs();
    this.lastSampleElapsed = -1;
    this.rows = [];
    if (snapshot) {
      this.recordEvent(snapshot, 'REC_START', '');
    }
    this.updateButton();
  }

  stop(snapshot = null, download = true, prefix = 'spacefocus_game') {
    if (!this.isRecording) return null;
    if (snapshot) {
      this.recordEvent(snapshot, 'REC_STOP', '');
    }
    this.isRecording = false;
    const csvText = this.buildCsvString();
    const rowCount = this.rows.length;
    const safePrefix = prefix || 'spacefocus_game';
    const filename = `${safePrefix}_${GameTelemetryRecorder.formatFileTimestamp()}.csv`;

    if (download && typeof document !== 'undefined' && typeof Blob !== 'undefined' &&
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const link = document.createElement('a');
      if (link && typeof link.click === 'function' && document.body &&
          typeof document.body.appendChild === 'function') {
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    }

    this.updateButton();
    return { filename, rowCount, csvText };
  }

  toggle(snapshot = null) {
    if (this.isRecording) {
      return this.stop(snapshot, true);
    }
    this.start(snapshot);
    return null;
  }

  recordTick(snapshot) {
    if (!this.isRecording || !snapshot) return;
    const elapsed = (GameTelemetryRecorder.nowMs() - this.startPerfMs) / 1000;
    if (this.lastSampleElapsed < 0 || (elapsed - this.lastSampleElapsed) >= this.sampleIntervalSec) {
      this.lastSampleElapsed = elapsed;
      this.pushRow(snapshot, elapsed, '', '');
    }
  }

  recordEvent(snapshot, eventType, eventDetail = '') {
    if (!this.isRecording || !snapshot) return;
    const elapsed = (GameTelemetryRecorder.nowMs() - this.startPerfMs) / 1000;
    this.lastSampleElapsed = elapsed;
    this.pushRow(snapshot, elapsed, eventType, eventDetail);
  }

  pushRow(s, elapsedSec, eventType, eventDetail) {
    const f2 = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2) : '');
    const f3 = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(3) : '');
    const f4 = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(4) : '');
    const intOrEmpty = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : '');

    const eeg = s.eeg || null;
    const eegParams = eeg && eeg.game_params ? eeg.game_params : null;
    const eegMetrics = eeg && eeg.metrics ? eeg.metrics : null;
    const eegBands = eeg && eeg.bands ? eeg.bands : null;

    const row = [
      GameTelemetryRecorder.formatLocalIsoMs(),
      f3(elapsedSec),
      f3(s.flightTimeSec),
      s.gameState || '',
      s.phaseLabel || '',
      eventType || '',
      eventDetail || '',
      s.keysHeld || '',
      s.isMoving ? 1 : 0,
      s.isStationary ? 1 : 0,
      f3(s.shipX),
      f3(s.shipY),
      f3(s.shipVx),
      f3(s.shipVy),
      s.hits ?? 0,
      s.passed ?? 0,
      s.points ?? 0,
      s.level ?? 1,
      f2(s.progressPct),
      s.asteroidsActive ?? 0,
      s.distractorsActive ?? 0,
      s.density ?? '',
      f2(s.speedScale),
      f2(s.intervalScale),
      f2(s.attention),
      f2(s.relaxation),
      f2(s.cognitiveLoad),
      f2(s.fatigue),
      f2(s.distractionLevel),
      f2(s.rewardMultiplier),
      s.safeDockActive ? 1 : 0,
      s.familiarActive ? 1 : 0,
      s.shieldWaveActive ? 1 : 0,
      // Link & artifact metadata
      s.inputMode || 'SIM',
      s.eegConnected ? 1 : 0,
      eeg && eeg.timestamp_iso ? eeg.timestamp_iso : '',
      intOrEmpty(s.eegAgeMs),
      eeg && eeg.artifact_status ? eeg.artifact_status : '',
      eeg ? (eeg.is_frozen ? 1 : 0) : '',
      eeg && eeg.baseline_source ? eeg.baseline_source : '',
      eeg ? f2(eeg.cal_progress) : '',
      eegParams ? f4(eegParams.attention) : '',
      eegParams ? f4(eegParams.relaxation) : '',
      eegParams ? f4(eegParams.cognitiveLoad) : '',
      eegParams ? f4(eegParams.fatigue_eeg) : '',
      // Core features & debug
      eegMetrics ? f4(eegMetrics.pz_alpha_log_z) : '',
      eegMetrics ? f4(eegMetrics.pz_rel_theta_z) : '',
      eegMetrics ? f4(eegMetrics.pz_focus_combo_z) : '',
      eegMetrics ? f4(eegMetrics.pz_load_log_z) : '',
      eegMetrics ? f4(eegMetrics.stillness_z) : '',
      eegMetrics ? f4(eegMetrics.betaH_gamma_af34) : '',
      s.hitFreezeActive ? 1 : 0,
      s.consecutiveHits ?? 0
    ];

    for (const col of this.bandCols) {
      row.push(eegBands && typeof eegBands[col] === 'number' ? f4(eegBands[col]) : '');
    }
    row.push(eeg && eeg.pz_is_frozen !== undefined ? (eeg.pz_is_frozen ? 1 : 0) : '');
    row.push(eeg && eeg.pz_artifact_status ? eeg.pz_artifact_status : '');

    this.rows.push(row);

    if (this.rows.length % 8 === 0) {
      this.updateButton();
    }
  }

  buildCsvString() {
    const lines = [this.header.join(',')];
    for (const row of this.rows) {
      lines.push(row.map(GameTelemetryRecorder.escapeCsvCell).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  updateButton() {
    if (!this.buttonEl) return;
    if (this.isRecording) {
      this.buttonEl.textContent = `⏹ STOP CSV (${this.rows.length})`;
      this.buttonEl.classList.add('recording');
    } else {
      this.buttonEl.textContent = '⏺ REC CSV';
      this.buttonEl.classList.remove('recording');
    }
  }
}

window.GameTelemetryRecorder = GameTelemetryRecorder;
