/* Stage 3+ Modular Neurofeedback: Coordinator Bridge (NeurofeedbackSimulator)
 * Facade linking:
 * - SignalAcquisition (EEG stream / Judge simulator state)
 * - NeuroEffectEngine (Cognitive biomarker -> gameplay directives mapping)
 * - NeuroPanelUI (Judge HUD sliders, diagnostics, presets, and shortcuts)
 *
 * Exposes a clean decoupled contract (`step`, `evaluateAvoidanceReward`, `stepImpulseControl`)
 * alongside full backwards compatibility for existing tests and components. */
const EEG_REPLAY_KEYS = ['attention', 'cognitiveLoad'];
const EEG_REPLAY_HOLD_SECONDS = 2;
window.EEG_REPLAY_KEYS = EEG_REPLAY_KEYS;
window.EEG_REPLAY_HOLD_SECONDS = EEG_REPLAY_HOLD_SECONDS;

class NeurofeedbackSimulator {
  constructor() {
    this.acquisition = new window.SignalAcquisition();
    this.effects = new window.NeuroEffectEngine();
    this.panel = new window.NeuroPanelUI(this.acquisition, this.effects, {
      onAdjustRequested: (key, delta) => this.adjustParameter(key, delta),
      onPresetRequested: (name) => this.applyPreset(name),
      onResetRequested: () => this.resetValues(),
      onShortcutsToggled: (enabled) => {
        if (typeof this.onShortcutsToggled === 'function') {
          this.onShortcutsToggled(enabled);
        }
      }
    });

    this.replay = null;
    this.replayRequest = null;
    this.replayInput = document.getElementById('eeg-replay-file');
    this.replayClear = document.getElementById('eeg-replay-clear');
    this.replayStatus = document.getElementById('eeg-replay-status');
    this.onReplaySelected = () => {
      const file = this.replayInput.files[0];
      this.replayInput.value = '';
      if (file) this.loadReplay(file);
    };
    this.onReplayClear = () => this.clearReplay();
    this.replayInput?.addEventListener('change', this.onReplaySelected);
    this.replayClear?.addEventListener('click', this.onReplayClear);

    this.onPresetApplied = null;
    this.onResetApplied = null;
    this.onShortcutsToggled = null;
    this.onLiveStatus = null;
    this.onLiveConnected = null;
    this.onModeChanged = null;
    this.acquisition.onModeChanged = (mode) => {
      this.panel.render();
      if (typeof this.onModeChanged === 'function') {
        this.onModeChanged(mode);
      }
    };

    this.live = window.LiveEEG ? new window.LiveEEG(this) : null;
    this.eegConnector = null;
  }

  getLiveCalibrationProgress() {
    if (this.eegConnector && (this.eegConnector.activeDevice === 'emotiv' || this.eegConnector.activeDevice === 'emotiv-ws')) {
      return this.eegConnector.getCalibrationProgress();
    }
    return this.live && typeof this.live.getCalibrationProgress === 'function'
      ? { device: 'muse2', ...this.live.getCalibrationProgress() }
      : null;
  }

  setMode(mode) {
    return this.acquisition.setMode(mode);
  }

  getMode() {
    return this.acquisition.getMode();
  }

  getLatestEeg() {
    return this.acquisition.getLatestEeg();
  }

  applyEegSample(sample) {
    const applied = this.acquisition.applyEegSample(sample);
    if (applied) {
      this.panel.syncAllSliders();
      this.panel.render();
    }
    return applied;
  }

  updateGameDistraction(elapsed, level = 1, isSafeDock = false, isFamiliar = false) {
    const enteredBurst = this.acquisition.updateGameDistraction(elapsed, level, isSafeDock, isFamiliar);
    if (this.acquisition.getMode() === 'eeg') {
      this.panel.updateSliderUI('distractionLevel', false);
      this.panel.render();
    }
    return enteredBurst;
  }

  /* -------------------------------------------------------------
   * MUSE 2 LIVE EEG & RECORDED JSONL REPLAY
   * ----------------------------------------------------------- */

  async loadReplay(file) {
    this.live?.stop();
    this.clearReplay();
    const request = {};
    this.replayRequest = request;
    this.setReplayStatus('Reading EEG features…');

    try {
      const text = await file.text();
      if (this.replayRequest !== request) return;
      const frames = text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
      const firstReady = frames.findIndex(frame => frame?.status === 'ready');
      if (firstReady < 0) throw new Error('No ready scores. Complete EEG calibration and export again.');

      const start = frames[firstReady].windowEndLsl;
      let previousTime = -Infinity;
      const timeline = frames.slice(firstReady).map(frame => {
        if (!Number.isFinite(frame?.windowEndLsl) || frame.windowEndLsl <= previousTime) {
          throw new Error('Replay requires increasing EEG timestamps.');
        }
        previousTime = frame.windowEndLsl;
        const scores = frame.status === 'ready' ? frame.parameters : null;
        if (frame.status === 'ready' && !EEG_REPLAY_KEYS.every(key =>
          Number.isFinite(scores?.[key]) && scores[key] >= 0 && scores[key] <= 1)) {
          throw new Error('A ready window has missing or invalid scores.');
        }
        return { time: frame.windowEndLsl - start, scores };
      });

      this.replay = {
        timeline,
        manual: Object.fromEntries(EEG_REPLAY_KEYS.map(key => [key, this.values[key]])),
      };
      this.rewindReplay();
      if (this.replayClear) this.replayClear.hidden = false;
    } catch (error) {
      if (this.replayRequest === request) {
        this.setReplayStatus(error instanceof SyntaxError ? 'Choose a valid EEG features JSONL file.' : error.message);
      }
    } finally {
      if (this.replayRequest === request) this.replayRequest = null;
    }
  }

  setReplayStatus(message) {
    if (this.replayStatus && this.replayStatus.textContent !== message) {
      this.replayStatus.textContent = message;
    }
  }

  setReplayScores(scores, locked) {
    for (const key of EEG_REPLAY_KEYS) {
      this.acquisition.setValue(key, scores[key]);
      if (this.panel.inputs[key]) this.panel.inputs[key].disabled = locked;
      this.panel.updateSliderUI(key, false);
    }
    this.acquisition.sourceMode = (locked || this.acquisition.externalProvider) ? 'stream' : 'simulator';
    this.panel.render();
  }

  rewindReplay() {
    if (!this.replay) return;
    if (this.replay.finished) {
      for (const key of EEG_REPLAY_KEYS) this.replay.manual[key] = this.values[key];
    }
    Object.assign(this.replay, { index: 0, elapsed: 0, lastReady: null, finished: false });
    this.setReplayScores(this.replay.manual, true);
    this.setReplayStatus('EEG replay ready. Start or resume flight to play.');
  }

  clearReplay() {
    this.replayRequest = null;
    if (this.replay && !this.replay.finished) this.setReplayScores(this.replay.manual, false);
    this.replay = null;
    if (this.replayClear) this.replayClear.hidden = true;
    this.setReplayStatus('Simulation mode. Load an EEG features file to replay attention and workload.');
  }

  updateReplay(dt) {
    const replay = this.replay;
    if (!replay || replay.finished) return;
    const { timeline } = replay;
    const currentTime = replay.elapsed;
    replay.elapsed += dt;

    if (currentTime >= timeline[timeline.length - 1].time + 0.5) {
      replay.finished = true;
      this.setReplayScores(replay.manual, false);
      this.setReplayStatus('EEG replay finished. Restart flight to play it again.');
      return;
    }

    let frame;
    while (replay.index < timeline.length && timeline[replay.index].time <= currentTime) {
      frame = timeline[replay.index++];
      if (frame.scores) {
        replay.lastReady = frame.time;
        this.setReplayScores(frame.scores, true);
      }
    }
    if (replay.lastReady !== null && currentTime - replay.lastReady >= EEG_REPLAY_HOLD_SECONDS) {
      replay.lastReady = null;
      this.setReplayScores(this.defaults, true);
      this.setReplayStatus('EEG signal unavailable. Using default attention and workload.');
    } else if (frame) {
      this.setReplayStatus(frame.scores
        ? 'Replaying recorded attention and workload.'
        : replay.lastReady === null ? 'EEG signal unavailable. Using default attention and workload.'
          : 'EEG window rejected. Holding the last valid scores.');
    }
  }

  /* -------------------------------------------------------------
   * BACKWARDS-COMPATIBLE STATE PROXIES
   * ----------------------------------------------------------- */

  get defaults() { return this.acquisition.defaults; }
  get inputIds() { return this.panel.inputIds; }
  get inputs() { return this.panel.inputs; }
  get values() { return this.acquisition.values; }
  set values(v) { this.acquisition.values = v; }

  get consecutiveHits() { return this.acquisition.consecutiveHits; }
  set consecutiveHits(v) { this.acquisition.consecutiveHits = v; }

  get lastHitTime() { return this.acquisition.lastHitTime; }
  set lastHitTime(v) { this.acquisition.lastHitTime = v; }

  get safeDockActive() { return this.acquisition.safeDockActive; }
  set safeDockActive(v) { this.acquisition.safeDockActive = !!v; }

  /* -------------------------------------------------------------
   * CLEAN MODULAR API FOR GAME & VR ENGINE
   * ----------------------------------------------------------- */

  // Samples acquisition sources (live EEG or simulator) and computes all gameplay directives
  step(dt, context = {}) {
    const decayed = this.acquisition.decayHitFatigue(dt);
    const streamUpdated = this.acquisition.sample(dt);
    if (decayed || streamUpdated) {
      this.panel.syncAllSliders();
      this.panel.render();
    }
    return this.effects.computeDirectives(
      dt,
      this.acquisition.values,
      this.acquisition.safeDockActive,
      context
    );
  }

  stepImpulseControl(dt, hasActiveDistractors, context = {}) {
    return this.effects.stepImpulseControl(
      dt,
      this.acquisition.values,
      hasActiveDistractors,
      context
    );
  }

  onShieldWaveDischarged() {
    this.effects.onShieldWaveDischarged();
  }

  getShieldChargePercent() {
    return this.effects.getShieldChargePercent();
  }

  evaluateAvoidanceReward() {
    const prog = this.effects.getProgressionDirectives(this.acquisition.values);
    return {
      points: prog.avoidedPoints,
      progressAmount: prog.avoidedProgress,
      multiplier: prog.multiplier
    };
  }

  getContinuousProgressRate() {
    return this.effects.getProgressionDirectives(this.acquisition.values).continuousProgressRate;
  }

  getShieldWaveProgressBoost() {
    return this.effects.getProgressionDirectives(this.acquisition.values).shieldWaveProgressBoost;
  }

  handleKeyboardEvent(event, code) {
    return this.panel.handleShortcutKey(event, code);
  }

  isShortcutsEnabled() {
    return this.panel ? this.panel.shortcutsEnabled : false;
  }

  setShortcutsEnabled(enabled) {
    if (this.panel) this.panel.setShortcutsEnabled(enabled);
  }

  // Extension points for the parallel EEG Acquisition branch
  setSignalProvider(provider) {
    this.acquisition.setExternalProvider(provider);
  }

  ingestExternalSignals(partialSignals) {
    const updated = this.acquisition.ingestExternalSample(partialSignals);
    if (updated) {
      this.panel.syncAllSliders();
      this.panel.render();
    }
    return updated;
  }

  /* -------------------------------------------------------------
   * PARAMETER CONTROL & BIOCYBERNETIC ACCESSORS
   * ----------------------------------------------------------- */

  adjustParameter(key, delta = 0.1) {
    const resolved = this.acquisition.resolveKey(key);
    if (!resolved) return undefined;
    if ((this.live?.active || (this.replay && !this.replay.finished)) && EEG_REPLAY_KEYS.includes(resolved)) return undefined;

    const newVal = this.acquisition.adjustValue(resolved, delta);
    this.panel.updateSliderUI(resolved, true);
    this.panel.pulseSlider(resolved);
    this.panel.render();
    return newVal;
  }

  applyPreset(name) {
    if (!this.acquisition.presets[name]) return;
    if (this.replay || this.replayRequest) this.clearReplay();
    const skipKeys = this.live?.active ? EEG_REPLAY_KEYS : [];
    const applied = this.acquisition.applyPreset(name, skipKeys);
    if (!applied) return;

    this.panel.syncAllSliders();
    this.panel.render();

    if (typeof this.onPresetApplied === 'function') {
      this.onPresetApplied(name);
    }
  }

  getSteeringFactor() {
    return this.effects.getSteeringFactor(this.acquisition.values);
  }

  getAttention() {
    return this.acquisition.values.attention;
  }

  getRelaxation() {
    return this.acquisition.values.relaxation;
  }

  getCognitiveLoad() {
    return this.acquisition.values.cognitiveLoad;
  }

  getFatigue() {
    return this.acquisition.values.fatigue;
  }

  getDistractionLevel() {
    return this.acquisition.values.distractionLevel;
  }

  getRewardMultiplier() {
    return this.effects.getRewardMultiplier(this.acquisition.values);
  }

  pointsForAvoidedAsteroid() {
    return this.effects.pointsForAvoidedAsteroid(this.acquisition.values);
  }

  getObstacleModifiers() {
    return this.effects.getObstacleModifiers(
      this.acquisition.values,
      this.acquisition.safeDockActive
    );
  }

  registerCollision(elapsed) {
    const shouldSafeDock = this.acquisition.recordCollision(elapsed);
    this.panel.updateSliderUI('fatigue', false);
    this.panel.render();
    return shouldSafeDock;
  }

  recoverFromSafeDock() {
    this.acquisition.recoverFromSafeDock();
    this.panel.updateSliderUI('fatigue', false);
    this.panel.render();
  }

  setSafeDock(active) {
    this.acquisition.setSafeDockActive(active);
    this.panel.render();
  }

  updateSliderUI(key) {
    this.panel.updateSliderUI(key, false);
  }

  update(dt) {
    if (this.acquisition.decayHitFatigue(dt)) {
      this.panel.updateSliderUI('fatigue', false);
      this.panel.render();
    }
    return this.effects.checkFatigueSignal(
      this.acquisition.values,
      this.acquisition.safeDockActive
    );
  }

  resetTracking() {
    this.acquisition.resetTracking();
    this.effects.resetImpulseState();
    this.rewindReplay();
    this.panel.updateSliderUI('fatigue', false);
    this.panel.render();
  }

  resetValues() {
    if (this.replay || this.replayRequest) this.clearReplay();
    const skipKeys = this.live?.active ? EEG_REPLAY_KEYS : [];
    this.acquisition.resetValues(skipKeys);
    this.effects.resetImpulseState();
    this.panel.syncAllSliders();
    this.panel.render();

    if (typeof this.onResetApplied === 'function') {
      this.onResetApplied();
    }
  }

  render() {
    this.panel.render();
  }

  destroy() {
    this.eegConnector?.destroy();
    this.live?.destroy();
    this.replayRequest = null;
    this.replayInput?.removeEventListener('change', this.onReplaySelected);
    this.replayClear?.removeEventListener('click', this.onReplayClear);
    this.panel.destroy();
    this.acquisition.destroy();
  }
}

window.NeurofeedbackSimulator = NeurofeedbackSimulator;
