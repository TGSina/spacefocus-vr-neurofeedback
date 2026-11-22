/* Stage 3+: Judge Neurofeedback Simulator
 * Manages 5 core cognitive parameters for real-time judge simulation:
 * 1. Attention: Maps to lateral agility, steering responsiveness & cockpit clarity
 * 2. Relaxation: Triggers a 2.0x cumulative reward progress multiplier
 * 3. Cognitive Workload: Dynamically scales obstacle density and spawn frequency
 * 4. Mental Fatigue: Tracks consecutive errors; triggers Autopilot/Safe Dock recovery
 * 5. Distraction Level: Controls intensity of environmental distractors & impulse test
 */
class NeurofeedbackSimulator {
  constructor() {
    this.defaults = {
      attention: 0.70,
      relaxation: 0.60,
      cognitiveLoad: 0.40,
      fatigue: 0.15,
      distractionLevel: 0.30
    };

    this.inputIds = {
      attention: 'attention',
      relaxation: 'relaxation',
      cognitiveLoad: 'cognitive-load',
      fatigue: 'fatigue',
      distractionLevel: 'distraction-level'
    };

    this.values = { ...this.defaults };
    this.inputs = {};
    this.changeHandlers = [];

    // Initialize all 5 sliders with live display outputs
    for (const [key, id] of Object.entries(this.inputIds)) {
      const input = document.getElementById(id);
      const output = document.getElementById(`${id}-value`);
      if (input) {
        this.inputs[key] = input;
        const handler = () => {
          this.values[key] = Math.max(0, Math.min(1, Number(input.value) || 0));
          if (output) output.textContent = this.values[key].toFixed(2);
          this.render();
        };
        input.addEventListener('input', handler);
        this.changeHandlers.push([input, handler]);
      }
    }

    // Reset button
    this.resetButton = document.getElementById('reset-signals');
    this.onReset = () => this.resetValues();
    if (this.resetButton) {
      this.resetButton.addEventListener('click', this.onReset);
    }

    // Diagnostic HUD readouts
    this.steeringEl = document.getElementById('steering-output');
    this.bonusEl = document.getElementById('bonus-output');
    this.difficultyEl = document.getElementById('difficulty-output');
    this.fatigueStatusEl = document.getElementById('fatigue-status-output');
    this.shieldStatusEl = document.getElementById('shield-status-output');

    // Preset buttons for judges
    this.presetButtons = document.querySelectorAll('.judge-preset-btn');
    this.onPresetClick = (e) => {
      const preset = e.currentTarget.dataset.preset;
      this.applyPreset(preset);
    };
    this.presetButtons.forEach(btn => btn.addEventListener('click', this.onPresetClick));

    // Internal state tracking
    this.consecutiveHits = 0;
    this.lastHitTime = -100;
    this.safeDockActive = false;

    this.render();
  }

  // Adjust parameter value by delta (+0.10 or -0.10), clamped between 0 and 1
  adjustParameter(key, delta = 0.1) {
    if (this.values[key] === undefined) {
      const aliases = {
        '1': 'attention',
        '2': 'relaxation',
        '3': 'cognitiveLoad',
        '4': 'fatigue',
        '5': 'distractionLevel'
      };
      key = aliases[key] || key;
    }
    if (this.values[key] === undefined) return;

    const currentVal = this.values[key];
    const newVal = Math.max(0, Math.min(1, Math.round((currentVal + delta) * 100) / 100));
    this.values[key] = newVal;

    const input = this.inputs[key];
    const output = document.getElementById(`${this.inputIds[key]}-value`);
    if (input) {
      input.value = newVal.toFixed(2);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (output) {
      output.textContent = newVal.toFixed(2);
    }

    // Pulse animation on the control container
    if (input && input.parentElement) {
      input.parentElement.classList.add('shortcut-active-pulse');
      setTimeout(() => input.parentElement.classList.remove('shortcut-active-pulse'), 250);
    }

    this.render();
    return newVal;
  }

  // Preset scenarios to give judges instant 1-click testing
  applyPreset(name) {
    const presets = {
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

    const target = presets[name];
    if (!target) return;

    for (const [key, val] of Object.entries(target)) {
      this.values[key] = val;
      const input = this.inputs[key];
      const output = document.getElementById(`${this.inputIds[key]}-value`);
      if (input) input.value = val.toFixed(2);
      if (output) output.textContent = val.toFixed(2);
    }
    this.render();
    if (typeof this.onPresetApplied === 'function') {
      this.onPresetApplied(name);
    }
  }

  // Attention -> Lateral Agility factor (0.35 to 1.35)
  getSteeringFactor() {
    return 0.35 + 1.00 * this.values.attention;
  }

  getAttention() {
    return this.values.attention;
  }

  getRelaxation() {
    return this.values.relaxation;
  }

  getCognitiveLoad() {
    return this.values.cognitiveLoad;
  }

  getFatigue() {
    return this.values.fatigue;
  }

  getDistractionLevel() {
    return this.values.distractionLevel;
  }

  // Relaxation -> 2x Reward Multiplier
  // When relaxation threshold (>= 0.60) is met alongside baseline attention (>= 0.50), grant 2.0x
  getRewardMultiplier() {
    if (this.values.relaxation >= 0.60 && this.values.attention >= 0.50) {
      return 2.0;
    }
    return 1.0;
  }

  pointsForAvoidedAsteroid() {
    const base = 10 + Math.round(10 * this.values.attention);
    return Math.round(base * this.getRewardMultiplier());
  }

  // Cognitive Workload -> dynamic obstacle density & speed
  // Closed-loop adaptive neurofeedback (Biocybernetic Loop):
  // When Cognitive Load is HIGH (user over-taxed / high mental strain):
  //   Relieve the user -> reduce speed (down to 0.75x), widen spawn interval (up to 1.80x, ~2.25s), sparse density (1 asteroid)
  // When Cognitive Load is LOW (user under-loaded / surplus cognitive capacity):
  //   Gradually increase challenge -> increase speed (up to 1.65x), tighten spawn interval (down to 0.40x, ~0.50s), cluster density (2 to 3 asteroids)
  getObstacleModifiers() {
    const load = this.values.cognitiveLoad;
    const speedScale = 1.65 - 0.90 * load;
    const intervalScale = Math.min(1.85, Math.max(0.40, 0.40 + 1.40 * load));
    const density = load >= 0.70 ? 1 : load <= 0.30 ? 3 : 2;

    return {
      speedScale,
      intervalScale,
      density,
      safeDock: this.safeDockActive
    };
  }

  // Track collisions for Fatigue; consecutive errors or high fatigue trigger Safe Dock
  registerCollision(elapsed) {
    if (elapsed - this.lastHitTime < 10.0) {
      this.consecutiveHits++;
    } else {
      this.consecutiveHits = 1;
    }
    this.lastHitTime = elapsed;

    // Collisions increase fatigue
    this.values.fatigue = Math.min(1.0, this.values.fatigue + 0.25);
    this.updateSliderUI('fatigue');

    // Trigger Autopilot / Safe Dock upon 2 consecutive errors or critical fatigue (>= 0.80)
    if (this.consecutiveHits >= 2 || this.values.fatigue >= 0.80) {
      return true; // Indicates Safe Dock should be triggered
    }
    return false;
  }

  recoverFromSafeDock() {
    // Reduce fatigue and reset consecutive hits after safe dock recovery
    this.consecutiveHits = 0;
    this.values.fatigue = Math.max(0.10, this.values.fatigue - 0.50);
    this.updateSliderUI('fatigue');
    this.safeDockActive = false;
    this.render();
  }

  setSafeDock(active) {
    this.safeDockActive = active;
    this.render();
  }

  updateSliderUI(key) {
    const input = this.inputs[key];
    const output = document.getElementById(`${this.inputIds[key]}-value`);
    if (input) input.value = this.values[key].toFixed(2);
    if (output) output.textContent = this.values[key].toFixed(2);
  }

  update(dt) {
    // Check if judge pushed fatigue slider to critical threshold during flight
    if (this.values.fatigue >= 0.85 && !this.safeDockActive) {
      return 'trigger_safe_dock';
    }
    return null;
  }

  resetTracking() {
    this.consecutiveHits = 0;
    this.lastHitTime = -100;
    this.safeDockActive = false;
    this.render();
  }

  resetValues() {
    this.values = { ...this.defaults };
    for (const [key, id] of Object.entries(this.inputIds)) {
      if (this.inputs[key]) {
        this.inputs[key].value = this.values[key].toFixed(2);
        const output = document.getElementById(`${id}-value`);
        if (output) output.textContent = this.values[key].toFixed(2);
      }
    }
    this.resetTracking();
    if (typeof this.onResetApplied === 'function') {
      this.onResetApplied();
    }
  }

  render() {
    if (this.steeringEl) {
      const pct = Math.round(this.getSteeringFactor() * 100);
      const isSluggish = this.values.attention < 0.40;
      this.steeringEl.textContent = `${pct}% ${isSluggish ? '(Sluggish)' : '(Agile)'}`;
      this.steeringEl.classList.toggle('sluggish', isSluggish);
    }

    if (this.bonusEl) {
      const mult = this.getRewardMultiplier();
      this.bonusEl.textContent = mult >= 2.0 ? '×2.00 (FLOW ACTIVE)' : '×1.00 (Standard)';
      this.bonusEl.classList.toggle('multiplier-2x', mult >= 2.0);
    }

    if (this.difficultyEl) {
      const load = this.values.cognitiveLoad;
      this.difficultyEl.textContent = load >= 0.70 ? 'SPARSE (RELIEF)' :
        load <= 0.30 ? 'HIGH DENSITY (CHALLENGE)' : 'MODERATE';
      this.difficultyEl.classList.toggle('easing', load >= 0.70);
    }

    if (this.fatigueStatusEl) {
      const f = this.values.fatigue;
      this.fatigueStatusEl.textContent = this.safeDockActive ? 'SAFE DOCK RECOVERY' :
        f >= 0.80 ? 'CRITICAL (OVERLOAD)' :
        f >= 0.50 ? 'ELEVATED' : 'NOMINAL';
      this.fatigueStatusEl.classList.toggle('critical', f >= 0.80 || this.safeDockActive);
    }

    if (this.shieldStatusEl) {
      const dist = this.values.distractionLevel;
      this.shieldStatusEl.textContent = dist >= 0.50 ? 'DISTRACTOR WAVE' :
        dist > 0.15 ? 'MONITORING' : 'CALM';
    }
  }

  destroy() {
    for (const [element, handler] of this.changeHandlers) {
      element.removeEventListener('input', handler);
    }
    if (this.resetButton) {
      this.resetButton.removeEventListener('click', this.onReset);
    }
    this.presetButtons.forEach(btn => btn.removeEventListener('click', this.onPresetClick));
  }
}

window.NeurofeedbackSimulator = NeurofeedbackSimulator;
