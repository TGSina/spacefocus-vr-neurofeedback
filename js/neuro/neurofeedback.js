/* Stage 3+ Modular Neurofeedback: Coordinator Bridge (NeurofeedbackSimulator)
 * Facade linking:
 * - SignalAcquisition (EEG stream / Judge simulator state)
 * - NeuroEffectEngine (Cognitive biomarker -> gameplay directives mapping)
 * - NeuroPanelUI (Judge HUD sliders, diagnostics, presets, and shortcuts)
 *
 * Exposes a clean decoupled contract (`step`, `evaluateAvoidanceReward`, `stepImpulseControl`)
 * alongside full backwards compatibility for existing tests and components. */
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

    this.onPresetApplied = null;
    this.onResetApplied = null;
    this.onShortcutsToggled = null;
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
    const streamUpdated = this.acquisition.sample(dt);
    if (streamUpdated) {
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

    const newVal = this.acquisition.adjustValue(resolved, delta);
    this.panel.updateSliderUI(resolved, true);
    this.panel.pulseSlider(resolved);
    this.panel.render();
    return newVal;
  }

  applyPreset(name) {
    const applied = this.acquisition.applyPreset(name);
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
    return this.effects.checkFatigueSignal(
      this.acquisition.values,
      this.acquisition.safeDockActive
    );
  }

  resetTracking() {
    this.acquisition.resetTracking();
    this.effects.resetImpulseState();
    this.panel.render();
  }

  resetValues() {
    this.acquisition.resetValues();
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
    this.panel.destroy();
    this.acquisition.destroy();
  }
}

window.NeurofeedbackSimulator = NeurofeedbackSimulator;
