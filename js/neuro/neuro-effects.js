/* Stage 3+ Modular Neurofeedback: Cognitive Effects & Mapping Engine
 * Owns ALL mathematical formulas and closed-loop rules mapping EEG biomarkers
 * onto game directives:
 * 1. Attention -> Steering Agility, Inertia, Cockpit Fog & Focus Flame State
 * 2. Relaxation + Attention -> 2.0x Flow Multiplier & Point/Progress Rewards
 * 3. Cognitive Workload -> Adaptive Obstacle Density, Spawn Interval & Speed
 * 4. Mental Fatigue -> Restorative Safe Dock Triggering
 * 5. Distraction Level + Attention -> Peripheral Distractor Cadence & Shield Wave Impulse Control
 *
 * Pure logic with zero DOM, Three.js, or A-Frame dependencies. */
class NeuroEffectEngine {
  constructor() {
    this.sustainedFocusTimer = 0;
    this.requiredFocusDuration = 3.5; // seconds of high attention needed for Shield Wave
    this.shieldCalmSuppression = 0;
  }

  // Attention -> Lateral Agility scalar (0.35 to 1.35)
  getSteeringFactor(signals) {
    return 0.35 + 1.00 * signals.attention;
  }

  // Attention -> Full flight kinematics directives for ShipController
  getFlightDirectives(signals) {
    const attention = signals.attention;
    return {
      attention,
      speedFactor: 0.35 + 1.00 * attention,
      responsiveness: 3.2 + 18.8 * attention,
      tiltSmoothingRate: 4.0 + 8.0 * attention,
      isSluggish: attention < 0.40
    };
  }

  // Attention -> Cockpit fog density & focus plasma flame state
  getVisualDirectives(signals) {
    const attention = signals.attention;
    const fogOpacity = attention < 0.50 ? (0.50 - attention) * 1.7 : 0;
    return {
      cockpitFogOpacity: attention < 0.50 ? fogOpacity.toFixed(3) : '0',
      cockpitFogValue: fogOpacity,
      isHighFocus: attention >= 0.60
    };
  }

  // Relaxation >= 0.60 paired with baseline Attention >= 0.50 -> 2.0x Flow Multiplier
  getRewardMultiplier(signals) {
    if (signals.relaxation >= 0.60 && signals.attention >= 0.50) {
      return 2.0;
    }
    return 1.0;
  }

  pointsForAvoidedAsteroid(signals) {
    const base = 10 + Math.round(10 * signals.attention);
    return Math.round(base * this.getRewardMultiplier(signals));
  }

  getProgressionDirectives(signals) {
    const multiplier = this.getRewardMultiplier(signals);
    return {
      multiplier,
      isFlowActive: multiplier >= 2.0,
      avoidedPoints: this.pointsForAvoidedAsteroid(signals),
      avoidedProgress: 4.0 * multiplier,
      continuousProgressRate: 0.75 * multiplier,
      shieldWaveProgressBoost: 15.0
    };
  }

  // Closed-loop Cognitive Workload adaptation:
  // High Load -> Relieve user (lower speed, wider interval, sparse density = 1)
  // Low Load -> Increase challenge (higher speed, tighter interval, cluster density = 2..3)
  getObstacleModifiers(signals, safeDockActive = false) {
    const load = signals.cognitiveLoad;
    const speedScale = 1.65 - 0.90 * load;
    const intervalScale = Math.min(1.85, Math.max(0.40, 0.40 + 1.40 * load));
    const density = load >= 0.70 ? 1 : load <= 0.30 ? 3 : 2;

    return {
      speedScale,
      intervalScale,
      density,
      safeDock: !!safeDockActive
    };
  }

  checkFatigueSignal(signals, safeDockActive = false) {
    if (signals.fatigue >= 0.85 && !safeDockActive) {
      return 'trigger_safe_dock';
    }
    return null;
  }

  // Pre-render step: calculates distractor spawn rate & 2D interference overlay opacity
  getDistractorDirectives(dt, signals, context = {}) {
    const safeDockActive = !!context.safeDockActive;
    const gettingFamiliar = !!context.gettingFamiliar;
    const distractionLevel = signals.distractionLevel;

    if (safeDockActive || gettingFamiliar) {
      this.sustainedFocusTimer = 0;
      return {
        suppressed: true,
        safeDockSuppressed: safeDockActive,
        gettingFamiliar,
        noiseOpacity: '0',
        spawnEnabled: false,
        spawnInterval: 4.0,
        level: distractionLevel,
        shieldCalmSuppression: this.shieldCalmSuppression
      };
    }

    if (this.shieldCalmSuppression > 0) {
      this.shieldCalmSuppression -= dt;
    }

    const noiseOpacity = (this.shieldCalmSuppression > 0 || distractionLevel <= 0.15)
      ? '0'
      : String((0.20 + (distractionLevel - 0.15) * 0.75).toFixed(2));

    const spawnEnabled = distractionLevel > 0.15 && this.shieldCalmSuppression <= 0;
    const spawnInterval = 4.0 + (1.1 - 4.0) * distractionLevel;

    if (!spawnEnabled) {
      this.sustainedFocusTimer = 0;
    }

    return {
      suppressed: false,
      safeDockSuppressed: false,
      gettingFamiliar: false,
      noiseOpacity,
      spawnEnabled,
      spawnInterval,
      level: distractionLevel,
      shieldCalmSuppression: this.shieldCalmSuppression
    };
  }

  // Post-render step: evaluates sustained attention resistance against active distractors -> Shield Wave
  stepImpulseControl(dt, signals, hasActiveDistractors, context = {}) {
    if (context.safeDockActive || context.gettingFamiliar) {
      this.sustainedFocusTimer = 0;
      return false;
    }

    const distractionLevel = signals.distractionLevel;
    const attention = signals.attention;
    const isChallenging = !!hasActiveDistractors || distractionLevel >= 0.35;

    if (isChallenging && attention >= 0.70 && this.shieldCalmSuppression <= 0) {
      this.sustainedFocusTimer += dt;
      if (this.sustainedFocusTimer >= this.requiredFocusDuration) {
        this.sustainedFocusTimer = 0;
        return true;
      }
    } else if (attention < 0.60) {
      this.sustainedFocusTimer = Math.max(0, this.sustainedFocusTimer - dt * 2.0);
    }

    return false;
  }

  onShieldWaveDischarged() {
    this.shieldCalmSuppression = 3.0; // 3 seconds of calm post-wave
    this.sustainedFocusTimer = 0;
  }

  resetImpulseState() {
    this.sustainedFocusTimer = 0;
    this.shieldCalmSuppression = 0;
  }

  getShieldChargePercent() {
    return Math.min(100, Math.round((this.sustainedFocusTimer / this.requiredFocusDuration) * 100));
  }

  getDiagnostics(signals, safeDockActive = false) {
    const pct = Math.round(this.getSteeringFactor(signals) * 100);
    const isSluggish = signals.attention < 0.40;
    const mult = this.getRewardMultiplier(signals);
    const load = signals.cognitiveLoad;
    const fatigue = signals.fatigue;
    const dist = signals.distractionLevel;

    return {
      steeringText: `${pct}% ${isSluggish ? '(Sluggish)' : '(Agile)'}`,
      isSluggish,
      bonusText: mult >= 2.0 ? '×2.00 (FLOW ACTIVE)' : '×1.00 (Standard)',
      isMultiplier2x: mult >= 2.0,
      difficultyText: load >= 0.70 ? 'SPARSE (RELIEF)' :
        load <= 0.30 ? 'HIGH DENSITY (CHALLENGE)' : 'MODERATE',
      isEasing: load >= 0.70,
      fatigueText: safeDockActive ? 'SAFE DOCK RECOVERY' :
        fatigue >= 0.80 ? 'CRITICAL (OVERLOAD)' :
        fatigue >= 0.50 ? 'ELEVATED' : 'NOMINAL',
      isCriticalFatigue: fatigue >= 0.80 || !!safeDockActive,
      shieldText: dist >= 0.50 ? 'DISTRACTOR WAVE' :
        dist > 0.15 ? 'MONITORING' : 'CALM'
    };
  }

  computeDirectives(dt, signals, safeDockActive = false, context = {}) {
    return {
      signals,
      triggerSafeDock: this.checkFatigueSignal(signals, safeDockActive) === 'trigger_safe_dock',
      flight: this.getFlightDirectives(signals),
      visuals: this.getVisualDirectives(signals),
      progression: this.getProgressionDirectives(signals),
      obstacles: this.getObstacleModifiers(signals, safeDockActive),
      distractors: this.getDistractorDirectives(dt, signals, { ...context, safeDockActive })
    };
  }
}

window.NeuroEffectEngine = NeuroEffectEngine;
