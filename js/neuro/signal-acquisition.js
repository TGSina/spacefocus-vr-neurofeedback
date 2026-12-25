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
    this.consecutiveHits = 0;
    this.lastHitTime = -100;
    this.safeDockActive = false;

    // External EEG stream adapter support for parallel EEG acquisition branch
    this.sourceMode = 'simulator'; // 'simulator' | 'stream'
    this.externalProvider = null;
  }

  clamp01(value) {
    return Math.max(0, Math.min(1, Number(value) || 0));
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
    const resolved = this.resolveKey(key);
    if (!resolved) return undefined;

    const currentVal = this.values[resolved];
    const newVal = Math.max(0, Math.min(1, Math.round((currentVal + delta) * 100) / 100));
    this.values[resolved] = newVal;
    return newVal;
  }

  applyPreset(name, skipKeys = []) {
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

    // Collisions increase fatigue
    this.values.fatigue = Math.min(1.0, this.values.fatigue + 0.25);

    // Trigger Autopilot / Safe Dock upon 2 consecutive errors or critical fatigue (>= 0.80)
    return (this.consecutiveHits >= 2 || this.values.fatigue >= 0.80);
  }

  recoverFromSafeDock() {
    this.consecutiveHits = 0;
    this.values.fatigue = Math.max(0.10, this.values.fatigue - 0.50);
    this.safeDockActive = false;
  }

  setSafeDockActive(active) {
    this.safeDockActive = !!active;
  }

  resetTracking() {
    this.consecutiveHits = 0;
    this.lastHitTime = -100;
    this.safeDockActive = false;
  }

  resetValues(skipKeys = []) {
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
    this.sourceMode = this.externalProvider ? 'stream' : 'simulator';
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
