/* Stage 3+ Modular Neurofeedback: Signal Acquisition Layer
 * Owns raw EEG/cognitive biomarker acquisition, normalization [0.00 - 1.00],
 * simulation presets, stepping, collision-driven fatigue tracking, and pluggable
 * live EEG hardware stream adapters (e.g., WebSocket / LSL / WebBluetooth).
 *
 * Strictly decoupled from 3D A-Frame / Three.js rendering and gameplay UI. */
class SignalAcquisition {
  constructor() {
    this.defaults = {
      attention: 0.70,
      relaxation: 0.60,
      cognitiveLoad: 0.40,
      fatigue: 0.15,
      distractionLevel: 0.30
    };

    this.paramKeys = ['attention', 'relaxation', 'cognitiveLoad', 'fatigue', 'distractionLevel'];

    this.aliases = {
      '1': 'attention',
      '2': 'relaxation',
      '3': 'cognitiveLoad',
      '4': 'fatigue',
      '5': 'distractionLevel'
    };

    this.presets = {
      flow: {
        attention: 0.85,
        relaxation: 0.75,
        cognitiveLoad: 0.40,
        fatigue: 0.10,
        distractionLevel: 0.20
      },
      adhd_inattention: {
        attention: 0.25,
        relaxation: 0.35,
        cognitiveLoad: 0.50,
        fatigue: 0.40,
        distractionLevel: 0.65
      },
      high_fatigue: {
        attention: 0.45,
        relaxation: 0.30,
        cognitiveLoad: 0.80,
        fatigue: 0.85,
        distractionLevel: 0.35
      },
      distractor_storm: {
        attention: 0.80,
        relaxation: 0.60,
        cognitiveLoad: 0.60,
        fatigue: 0.20,
        distractionLevel: 0.85
      }
    };

    this.values = { ...this.defaults };

    // Internal behavioral/fatigue acquisition state
    this.mode = 'sim'; // 'sim' (manual/judge or Muse 2) | 'eeg' (EMOTIV Insight live)
    this.latestEeg = null;
    this.hitFatigueOffset = 0.0;
    this.distractionBurstActive = false;
    this.consecutiveHits = 0;
    this.lastHitTime = -100;
    this.safeDockActive = false;
    this.onModeChanged = null;

    // External EEG stream adapter support for parallel EEG acquisition branch
    this.sourceMode = 'simulator'; // 'simulator' | 'stream'
    this.externalProvider = null;
  }

  setMode(mode) {
    const next = mode === 'eeg' ? 'eeg' : 'sim';
    if (this.mode === next) return false;
    this.mode = next;
    this.sourceMode = (next === 'eeg' || this.externalProvider) ? 'stream' : 'simulator';
    if (next === 'sim') {
      this.distractionBurstActive = false;
    }
    if (typeof this.onModeChanged === 'function') {
      this.onModeChanged(next);
    }
    return true;
  }

  getMode() {
    return this.mode;
  }

  getLatestEeg() {
    return this.latestEeg;
  }

  applyEegSample(sample) {
    if (!sample || typeof sample !== 'object') return false;
    this.latestEeg = sample;
    if (this.mode !== 'eeg') return false;
    const p = sample.game_params;
    if (!p) return false;

    if (typeof p.attention === 'number') this.values.attention = this.clamp01(p.attention);
    if (typeof p.relaxation === 'number') this.values.relaxation = this.clamp01(p.relaxation);
    if (typeof p.cognitiveLoad === 'number') this.values.cognitiveLoad = this.clamp01(p.cognitiveLoad);
    if (typeof p.fatigue_eeg === 'number') {
      this.values.fatigue = this.clamp01(p.fatigue_eeg + this.hitFatigueOffset);
    }
    return true;
  }

  updateGameDistraction(elapsed, level = 1, isSafeDock = false, isFamiliar = false) {
    if (this.mode !== 'eeg') return false;
    let nextVal = 0.0;
    if (!isSafeDock && !isFamiliar) {
      const wave = 0.5 - 0.5 * Math.cos((elapsed * 2 * Math.PI) / 26.0);
      const levelBoost = Math.min(0.22, Math.max(0, (level - 1) * 0.025));
      nextVal = this.clamp01(0.18 + levelBoost + 0.52 * wave);
    }
    this.values.distractionLevel = Math.round(nextVal * 100) / 100;
    const isBurst = this.values.distractionLevel >= 0.55;
    const enteredBurst = isBurst && !this.distractionBurstActive;
    this.distractionBurstActive = isBurst;
    return enteredBurst;
  }

  decayHitFatigue(dt) {
    if (this.mode !== 'eeg' || this.safeDockActive || this.hitFatigueOffset <= 0 || dt <= 0) {
      return false;
    }
    const decayPerSec = 0.008;
    this.hitFatigueOffset = Math.max(0.0, this.hitFatigueOffset - decayPerSec * dt);
    const eegFat = this.latestEeg && this.latestEeg.game_params && typeof this.latestEeg.game_params.fatigue_eeg === 'number'
      ? this.latestEeg.game_params.fatigue_eeg
      : 0.10;
    this.values.fatigue = this.clamp01(eegFat + this.hitFatigueOffset);
    return true;
  }

  clamp01(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  resolveKey(key) {
    if (this.values[key] !== undefined) return key;
    return this.aliases[key] || null;
  }

  setValue(key, rawValue) {
    const resolved = this.resolveKey(key);
    if (!resolved) return null;
    this.values[resolved] = this.clamp01(rawValue);
    return this.values[resolved];
  }

  adjustValue(key, delta = 0.1) {
    if (this.mode === 'eeg') this.setMode('sim');
    const resolved = this.resolveKey(key);
    if (!resolved) return undefined;

    const currentVal = this.values[resolved];
    const newVal = Math.max(0, Math.min(1, Math.round((currentVal + delta) * 100) / 100));
    this.values[resolved] = newVal;
    return newVal;
  }

  applyPreset(name, skipKeys = []) {
    if (this.mode === 'eeg') this.setMode('sim');
    const target = this.presets[name];
    if (!target) return null;

    for (const [key, val] of Object.entries(target)) {
      if (skipKeys.includes(key)) continue;
      this.values[key] = this.clamp01(val);
    }
    return target;
  }

  // Track impacts to infer acute mental fatigue & trigger restorative recovery
  recordCollision(elapsed) {
    if (elapsed - this.lastHitTime < 10.0) {
      this.consecutiveHits++;
    } else {
      this.consecutiveHits = 1;
    }
    this.lastHitTime = elapsed;

    // Collisions increase fatigue (offset-based in Emotiv LIVE mode)
    if (this.mode === 'eeg') {
      this.hitFatigueOffset = Math.min(0.85, this.hitFatigueOffset + 0.30);
      const eegFat = this.latestEeg && this.latestEeg.game_params && typeof this.latestEeg.game_params.fatigue_eeg === 'number'
        ? this.latestEeg.game_params.fatigue_eeg
        : 0.10;
      this.values.fatigue = this.clamp01(eegFat + this.hitFatigueOffset);
    } else {
      this.values.fatigue = Math.min(1.0, this.values.fatigue + 0.25);
    }

    // Trigger Autopilot / Safe Dock upon 2 consecutive errors or critical fatigue (>= 0.80)
    return (this.consecutiveHits >= 2 || this.values.fatigue >= 0.80);
  }

  recoverFromSafeDock() {
    this.consecutiveHits = 0;
    this.hitFatigueOffset = 0.0;
    this.values.fatigue = Math.max(0.10, this.values.fatigue - 0.50);
    this.safeDockActive = false;
  }

  setSafeDockActive(active) {
    this.safeDockActive = !!active;
  }

  resetTracking() {
    this.consecutiveHits = 0;
    this.hitFatigueOffset = 0.0;
    this.distractionBurstActive = false;
    this.lastHitTime = -100;
    this.safeDockActive = false;
    if (this.mode === 'eeg') {
      const eegFat = this.latestEeg && this.latestEeg.game_params && typeof this.latestEeg.game_params.fatigue_eeg === 'number'
        ? this.latestEeg.game_params.fatigue_eeg
        : this.defaults.fatigue;
      this.values.fatigue = this.clamp01(eegFat);
    }
  }

  resetValues(skipKeys = []) {
    if (this.mode === 'eeg') this.setMode('sim');
    for (const key of this.paramKeys) {
      if (skipKeys.includes(key)) continue;
      this.values[key] = this.defaults[key];
    }
    this.resetTracking();
  }

  /* -------------------------------------------------------------
   * EXTERNAL EEG HARDWARE / STREAM ACQUISITION EXTENSION API
   * ----------------------------------------------------------- */

  // Attach an EEG acquisition adapter implementing { sample(dt, currentValues), destroy?() }
  setExternalProvider(provider) {
    if (this.externalProvider && typeof this.externalProvider.destroy === 'function') {
      this.externalProvider.destroy();
    }
    this.externalProvider = provider || null;
    this.sourceMode = (this.externalProvider || this.mode === 'eeg') ? 'stream' : 'simulator';
  }

  // Push preprocessed EEG biomarker scalars from WebSocket / BLE / LSL receiver
  ingestExternalSample(sample) {
    if (!sample || typeof sample !== 'object') return false;
    let updated = false;
    for (const key of this.paramKeys) {
      if (sample[key] !== undefined) {
        this.values[key] = this.clamp01(sample[key]);
        updated = true;
      }
    }
    return updated;
  }

  // Called once per frame prior to effect computation
  sample(dt) {
    if (this.sourceMode === 'stream' && this.externalProvider && typeof this.externalProvider.sample === 'function') {
      const incoming = this.externalProvider.sample(dt, { ...this.values });
      if (incoming) {
        return this.ingestExternalSample(incoming);
      }
    }
    return false;
  }

  getSignals() {
    return this.values;
  }

  destroy() {
    if (this.externalProvider && typeof this.externalProvider.destroy === 'function') {
      this.externalProvider.destroy();
    }
    this.externalProvider = null;
  }
}

window.SignalAcquisition = SignalAcquisition;
