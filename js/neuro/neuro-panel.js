/* Stage 3+ Modular Neurofeedback: Judge Simulation HUD & Shortcuts UI
 * Owns ALL DOM controls, slider bindings, diagnostic readouts, 1-click presets,
 * and conflict-free Judge Keyboard Shortcuts for live cognitive simulation.
 *
 * Completely isolated from the 3D scene and gameplay physics so EEG UI extensions
 * (band meters, BLE/WebSocket status, calibration) never collide with 3D/VR code. */
class NeuroPanelUI {
  constructor(acquisition, effects, callbacks = {}) {
    this.acquisition = acquisition;
    this.effects = effects;
    this.callbacks = callbacks;

    this.inputIds = {
      attention: 'attention',
      relaxation: 'relaxation',
      cognitiveLoad: 'cognitive-load',
      fatigue: 'fatigue',
      distractionLevel: 'distraction-level'
    };

    this.inputs = {};
    this.changeHandlers = [];

    // Initialize all 5 sliders with live display outputs
    for (const [key, id] of Object.entries(this.inputIds)) {
      const input = document.getElementById(id);
      const output = document.getElementById(`${id}-value`);
      if (input) {
        this.inputs[key] = input;
        const handler = () => {
          if (typeof this.acquisition.getMode === 'function' && this.acquisition.getMode() === 'eeg') {
            this.acquisition.setMode('sim');
          }
          const val = this.acquisition.setValue(key, input.value);
          if (output && val !== null) output.textContent = val.toFixed(2);
          this.render();
        };
        input.addEventListener('input', handler);
        this.changeHandlers.push([input, handler]);
      }
    }

    // Reset button
    this.resetButton = document.getElementById('reset-signals');
    this.onResetClick = () => {
      if (typeof this.callbacks.onResetRequested === 'function') {
        this.callbacks.onResetRequested();
      }
    };
    if (this.resetButton) {
      this.resetButton.addEventListener('click', this.onResetClick);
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
      if (typeof this.callbacks.onPresetRequested === 'function') {
        this.callbacks.onPresetRequested(preset);
      }
    };
    this.presetButtons.forEach(btn => btn.addEventListener('click', this.onPresetClick));

    // Judge Shortcuts State & Synced Toggle Controls (Default: OFF)
    this.shortcutsEnabled = false;
    this.activeJudgeParam = 'attention';
    this.toggleJudgeShortcuts = document.getElementById('toggle-judge-shortcuts');
    this.judgeShortcutsActive = document.getElementById('judge-shortcuts-active');
    this.shortcutsStateTag = document.getElementById('shortcuts-state-tag');
    this.helpJudgeKeys = document.getElementById('help-judge-keys');

    this.onPreToggleChange = (e) => this.setShortcutsEnabled(e.target.checked);
    this.onHudToggleChange = (e) => this.setShortcutsEnabled(e.target.checked);

    if (this.toggleJudgeShortcuts) {
      this.toggleJudgeShortcuts.addEventListener('change', this.onPreToggleChange);
    }
    if (this.judgeShortcutsActive) {
      this.judgeShortcutsActive.addEventListener('change', this.onHudToggleChange);
    }

    // Initialize strictly OFF
    this.setShortcutsEnabled(false);
    this.render();
  }

  setShortcutsEnabled(enabled) {
    this.shortcutsEnabled = !!enabled;
    if (this.toggleJudgeShortcuts) this.toggleJudgeShortcuts.checked = !!enabled;
    if (this.judgeShortcutsActive) this.judgeShortcutsActive.checked = !!enabled;
    if (this.shortcutsStateTag) {
      this.shortcutsStateTag.textContent = enabled ? 'ACTIVE' : 'OFF';
    }
    if (this.helpJudgeKeys) {
      this.helpJudgeKeys.hidden = !enabled;
    }
    if (document.body && document.body.classList) {
      document.body.classList.toggle('judge-shortcuts-enabled', !!enabled);
    }
    if (typeof this.callbacks.onShortcutsToggled === 'function') {
      this.callbacks.onShortcutsToggled(this.shortcutsEnabled);
    }
  }

  updateSliderUI(key, dispatchEvents = false) {
    const resolved = this.acquisition.resolveKey(key);
    if (!resolved) return;

    const val = this.acquisition.values[resolved];
    const input = this.inputs[resolved];
    const output = document.getElementById(`${this.inputIds[resolved]}-value`);

    if (input) {
      input.value = val.toFixed(2);
      if (dispatchEvents) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (output) {
      output.textContent = val.toFixed(2);
    }
  }

  syncAllSliders() {
    for (const key of Object.keys(this.inputIds)) {
      this.updateSliderUI(key, false);
    }
  }

  pulseSlider(key) {
    const resolved = this.acquisition.resolveKey(key);
    const input = resolved ? this.inputs[resolved] : null;
    if (input && input.parentElement) {
      input.parentElement.classList.add('shortcut-active-pulse');
      setTimeout(() => input.parentElement.classList.remove('shortcut-active-pulse'), 250);
    }
  }

  pulsePresetButton(presetName) {
    const presetBtn = document.querySelector(`.judge-preset-btn[data-preset="${presetName}"]`);
    if (presetBtn && presetBtn.classList) {
      presetBtn.classList.add('shortcut-active-pulse');
      setTimeout(() => presetBtn.classList.remove('shortcut-active-pulse'), 250);
    }
  }

  pulseResetButton() {
    const resetBtn = document.getElementById('reset-signals');
    if (resetBtn && resetBtn.classList) {
      resetBtn.classList.add('shortcut-active-pulse');
      setTimeout(() => resetBtn.classList.remove('shortcut-active-pulse'), 250);
    }
  }

  // Processes Judge Keyboard Shortcuts when shortcuts toggle is ON
  handleShortcutKey(event, code) {
    if (!this.shortcutsEnabled) return null;

    // 1. Parameter Adjustments (Digit1 - Digit5, Numpad1 - Numpad5)
    // Step: 0.10. Shift = increase (+0.10), normal = decrease (-0.10)
    const shiftedChars = ['!', '@', '#', '$', '%'];
    const isShift = !!event.shiftKey || (typeof event.key === 'string' && shiftedChars.includes(event.key));

    const paramKeyMap = {
      Digit1: 'attention',
      Numpad1: 'attention',
      Digit2: 'relaxation',
      Numpad2: 'relaxation',
      Digit3: 'cognitiveLoad',
      Numpad3: 'cognitiveLoad',
      Digit4: 'fatigue',
      Numpad4: 'fatigue',
      Digit5: 'distractionLevel',
      Numpad5: 'distractionLevel'
    };

    const paramLabels = {
      attention: 'ATTENTION',
      relaxation: 'RELAXATION',
      cognitiveLoad: 'COGNITIVE LOAD',
      fatigue: 'FATIGUE',
      distractionLevel: 'DISTRACTION'
    };

    if (paramKeyMap[code]) {
      if (event.preventDefault) event.preventDefault();
      const param = paramKeyMap[code];
      this.activeJudgeParam = param;
      const delta = isShift ? 0.10 : -0.10;
      const newVal = typeof this.callbacks.onAdjustRequested === 'function'
        ? this.callbacks.onAdjustRequested(param, delta)
        : this.acquisition.adjustValue(param, delta);
      if (newVal === undefined) return null;
      const sign = delta > 0 ? '+' : '';
      return `${paramLabels[param]} ${sign}${delta.toFixed(1)} (${newVal.toFixed(2)})`;
    }

    // Step active/last parameter with + / = or - / _ or [ / ]
    if (code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') {
      if (event.preventDefault) event.preventDefault();
      const param = this.activeJudgeParam || 'attention';
      const newVal = typeof this.callbacks.onAdjustRequested === 'function'
        ? this.callbacks.onAdjustRequested(param, 0.10)
        : this.acquisition.adjustValue(param, 0.10);
      if (newVal === undefined) return null;
      return `${paramLabels[param]} +0.1 (${newVal.toFixed(2)})`;
    }
    if (code === 'Minus' || code === 'NumpadSubtract' || code === 'BracketLeft') {
      if (event.preventDefault) event.preventDefault();
      const param = this.activeJudgeParam || 'attention';
      const newVal = typeof this.callbacks.onAdjustRequested === 'function'
        ? this.callbacks.onAdjustRequested(param, -0.10)
        : this.acquisition.adjustValue(param, -0.10);
      if (newVal === undefined) return null;
      return `${paramLabels[param]} -0.1 (${newVal.toFixed(2)})`;
    }

    // 2. Quick Test Presets (Z, X, C, V or F1 - F4)
    const presetMap = {
      KeyZ: 'flow',
      F1: 'flow',
      KeyX: 'adhd_inattention',
      F2: 'adhd_inattention',
      KeyC: 'high_fatigue',
      F3: 'high_fatigue',
      KeyV: 'distractor_storm',
      F4: 'distractor_storm'
    };

    if (presetMap[code]) {
      if (event.preventDefault) event.preventDefault();
      const presetName = presetMap[code];
      if (typeof this.callbacks.onPresetRequested === 'function') {
        this.callbacks.onPresetRequested(presetName);
      }
      this.pulsePresetButton(presetName);
      const readable = {
        flow: 'PRESET: DEEP FLOW [Z]',
        adhd_inattention: 'PRESET: LOW ATTENTION [X]',
        high_fatigue: 'PRESET: SAFE DOCK [C]',
        distractor_storm: 'PRESET: DISTRACTOR STORM [V]'
      };
      return readable[presetName] || presetName;
    }

    // 3. Reset All Signals (B, F5, Backquote `)
    if (code === 'KeyB' || code === 'F5' || code === 'Backquote') {
      if (event.preventDefault) event.preventDefault();
      if (typeof this.callbacks.onResetRequested === 'function') {
        this.callbacks.onResetRequested();
      }
      this.pulseResetButton();
      return 'RESET SIGNALS [B]';
    }

    return null;
  }

  render() {
    const diag = this.effects.getDiagnostics(this.acquisition.values, this.acquisition.safeDockActive);

    if (this.steeringEl) {
      this.steeringEl.textContent = diag.steeringText;
      this.steeringEl.classList.toggle('sluggish', diag.isSluggish);
    }

    if (this.bonusEl) {
      this.bonusEl.textContent = diag.bonusText;
      this.bonusEl.classList.toggle('multiplier-2x', diag.isMultiplier2x);
    }

    if (this.difficultyEl) {
      this.difficultyEl.textContent = diag.difficultyText;
      this.difficultyEl.classList.toggle('easing', diag.isEasing);
    }

    if (this.fatigueStatusEl) {
      this.fatigueStatusEl.textContent = diag.fatigueText;
      this.fatigueStatusEl.classList.toggle('critical', diag.isCriticalFatigue);
    }

    if (this.shieldStatusEl) {
      this.shieldStatusEl.textContent = diag.shieldText;
    }
  }

  destroy() {
    for (const [element, handler] of this.changeHandlers) {
      element.removeEventListener('input', handler);
    }
    if (this.resetButton) {
      this.resetButton.removeEventListener('click', this.onResetClick);
    }
    this.presetButtons.forEach(btn => btn.removeEventListener('click', this.onPresetClick));
    if (this.toggleJudgeShortcuts) {
      this.toggleJudgeShortcuts.removeEventListener('change', this.onPreToggleChange);
    }
    if (this.judgeShortcutsActive) {
      this.judgeShortcutsActive.removeEventListener('change', this.onHudToggleChange);
    }
  }
}

window.NeuroPanelUI = NeuroPanelUI;
