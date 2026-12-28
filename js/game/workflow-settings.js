/* Game Workflow Settings & Pacing Profiles
 * Centralizes all difficulty, progression pace, Safe Dock, Shield Wave,
 * distractor cadence, and anti-overlap cooldown parameters.
 *
 * Defaults ("Relaxed Default") are tuned for a calm, therapeutic,
 * unhurried player experience without spamming back-to-back events. */
class WorkflowSettings {
  static get DEFINITIONS() {
    return {
      familiarDurationSec:   { min: 3,    max: 25,   step: 1,    default: 8 },
      maxHullHits:           { min: 3,    max: 12,   step: 1,    default: 5 },
      progressPaceScale:     { min: 0.15, max: 2.00, step: 0.05, default: 0.40 },
      obstacleSpeedScale:    { min: 0.40, max: 1.80, step: 0.05, default: 0.82 },
      obstacleIntervalScale: { min: 0.50, max: 2.50, step: 0.05, default: 1.30 },
      distractorRateScale:   { min: 0.20, max: 2.00, step: 0.05, default: 0.55 },
      shieldFocusSec:        { min: 2,    max: 35,   step: 0.5,  default: 3.5 },
      shieldCooldownSec:     { min: 0,    max: 60,   step: 1,    default: 3 },
      shieldDodgeStreak:     { min: 3,    max: 20,   step: 1,    default: 8 },
      safeDockSustainedSec:  { min: 2,    max: 30,   step: 1,    default: 2 },
      safeDockHitThreshold:  { min: 2,    max: 8,    step: 1,    default: 2 },
      safeDockHitWindowSec:  { min: 10,   max: 90,   step: 5,    default: 10 },
      safeDockDurationSec:   { min: 5,    max: 20,   step: 1,    default: 12 },
      safeDockCooldownSec:   { min: 0,    max: 90,   step: 5,    default: 10 },
      eventGapSec:           { min: 0,    max: 25,   step: 1,    default: 0 },
      firstPersonCabinStyle: { enumValues: ['enclosed', 'minimal'], default: 'enclosed' },
      xrInputMode:           { enumValues: ['auto', 'controllers', 'hands'], default: 'auto' }
    };
  }

  static get PRESETS() {
    return {
      classic_emotiv: {
        label: 'Classic Emotiv Tempo',
        values: {
          familiarDurationSec: 8,
          maxHullHits: 3,
          progressPaceScale: 1.00,
          obstacleSpeedScale: 1.00,
          obstacleIntervalScale: 1.00,
          distractorRateScale: 1.00,
          shieldFocusSec: 3.5,
          shieldCooldownSec: 3,
          shieldDodgeStreak: 8,
          safeDockSustainedSec: 2,
          safeDockHitThreshold: 2,
          safeDockHitWindowSec: 10,
          safeDockDurationSec: 12,
          safeDockCooldownSec: 10,
          eventGapSec: 0,
          firstPersonCabinStyle: 'enclosed',
          xrInputMode: 'auto'
        }
      },
      relaxed: {
        label: 'Relaxed Default',
        values: {
          familiarDurationSec: 8,
          maxHullHits: 5,
          progressPaceScale: 0.40,
          obstacleSpeedScale: 0.82,
          obstacleIntervalScale: 1.30,
          distractorRateScale: 0.55,
          shieldFocusSec: 15,
          shieldCooldownSec: 24,
          shieldDodgeStreak: 10,
          safeDockSustainedSec: 10,
          safeDockHitThreshold: 3,
          safeDockHitWindowSec: 30,
          safeDockDurationSec: 10,
          safeDockCooldownSec: 35,
          eventGapSec: 8,
          firstPersonCabinStyle: 'enclosed',
          xrInputMode: 'auto'
        }
      },
      gentle: {
        label: 'Gentle Practice',
        values: {
          familiarDurationSec: 10,
          maxHullHits: 8,
          progressPaceScale: 0.35,
          obstacleSpeedScale: 0.65,
          obstacleIntervalScale: 1.65,
          distractorRateScale: 0.35,
          shieldFocusSec: 18,
          shieldCooldownSec: 28,
          shieldDodgeStreak: 12,
          safeDockSustainedSec: 12,
          safeDockHitThreshold: 4,
          safeDockHitWindowSec: 35,
          safeDockDurationSec: 12,
          safeDockCooldownSec: 40,
          eventGapSec: 10,
          firstPersonCabinStyle: 'enclosed',
          xrInputMode: 'auto'
        }
      },
      testing: {
        label: 'Fast QA / Demo',
        values: {
          familiarDurationSec: 5,
          maxHullHits: 5,
          progressPaceScale: 1.40,
          obstacleSpeedScale: 1.05,
          obstacleIntervalScale: 0.90,
          distractorRateScale: 1.15,
          shieldFocusSec: 5,
          shieldCooldownSec: 8,
          shieldDodgeStreak: 5,
          safeDockSustainedSec: 3,
          safeDockHitThreshold: 2,
          safeDockHitWindowSec: 15,
          safeDockDurationSec: 8,
          safeDockCooldownSec: 12,
          eventGapSec: 2,
          firstPersonCabinStyle: 'enclosed',
          xrInputMode: 'auto'
        }
      }
    };
  }

  constructor() {
    this.activePreset = 'classic_emotiv';
    this.values = { ...WorkflowSettings.PRESETS.classic_emotiv.values };
  }

  clampValue(key, rawValue) {
    const def = WorkflowSettings.DEFINITIONS[key];
    if (!def) return undefined;
    if (Array.isArray(def.enumValues)) {
      const s = String(rawValue || '').trim();
      return def.enumValues.includes(s) ? s : def.default;
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return def.default;
    const clamped = Math.min(def.max, Math.max(def.min, num));
    // Round cleanly to avoid float drift like 0.30000000000000004
    const invStep = Math.round(1 / def.step);
    return Math.round(clamped * invStep) / invStep;
  }

  get() {
    return { ...this.values };
  }

  detectMatchingPreset() {
    const presets = WorkflowSettings.PRESETS;
    const defs = WorkflowSettings.DEFINITIONS;
    const keys = Object.keys(defs);
    for (const [id, entry] of Object.entries(presets)) {
      const matchesAll = keys.every((k) => {
        if (Array.isArray(defs[k].enumValues)) {
          return this.values[k] === entry.values[k];
        }
        return Math.abs((this.values[k] || 0) - (entry.values[k] || 0)) < 0.001;
      });
      if (matchesAll) return id;
    }
    return 'custom';
  }

  getActivePresetLabel() {
    const preset = WorkflowSettings.PRESETS[this.activePreset];
    return preset ? preset.label : 'Custom';
  }

  update(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.get();
    for (const [key, val] of Object.entries(patch)) {
      if (WorkflowSettings.DEFINITIONS[key]) {
        this.values[key] = this.clampValue(key, val);
      }
    }
    this.activePreset = this.detectMatchingPreset();
    return this.get();
  }

  applyPreset(presetId) {
    const entry = WorkflowSettings.PRESETS[presetId];
    if (!entry) return null;
    this.values = { ...entry.values };
    this.activePreset = presetId;
    return {
      preset: presetId,
      label: entry.label,
      values: this.get()
    };
  }

  resetDefaults() {
    return this.applyPreset('classic_emotiv');
  }
}

window.WorkflowSettings = WorkflowSettings;
