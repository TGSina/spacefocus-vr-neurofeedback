/* Stage 3+: Space Focus Neurofeedback Integration
 * Orchestrates WebXR A-Frame components, 5-scalar judge simulation,
 * Multi-Ship Selection (Aegis, Vanguard, Solaris), Cosmic Environments,
 * Cockpit Companions (Astro-Cat, Cyber-Drone, Solo), Mid-Session Upgrades (Wings, Engine, Shield, Pet),
 * Attention agility/fog, 2x Relaxation progression, Workload/Fatigue Safe Dock,
 * and Impulse Control distractor shield waves. */
AFRAME.registerComponent('space-game', {
  init: function () {
    // Sound & Synthesizer
    this.sound = new window.SoundEffects();

    // Controllers
    this.ship = new window.ShipController(
      document.getElementById('ship'),
      document.getElementById('camera-rig')
    );
    this.asteroids = new window.AsteroidField(document.getElementById('asteroid-field'));
    this.environment = new window.SpaceEnvironment(document.getElementById('starfield'));
    this.distractors = new window.DistractorSystem(
      document.getElementById('distractor-field'),
      this.sound
    );
    this.neuro = new window.NeurofeedbackSimulator();

    // DOM Elements - HUD
    this.screen = document.getElementById('screen');
    this.title = document.getElementById('screen-title');
    this.description = document.getElementById('screen-description');
    this.button = document.getElementById('start-button');
    this.passedEl = document.getElementById('passed');
    this.hitsEl = document.getElementById('hits');
    this.timerEl = document.getElementById('timer');
    this.pointsEl = document.getElementById('points');
    this.statusEl = document.getElementById('flight-status');
    this.lastKeyEl = document.getElementById('last-key');

    // Progression HUD & Upgrade Chips
    this.progressBar = document.getElementById('progress-bar-fill');
    this.progressPctEl = document.getElementById('progress-percent');
    this.levelEl = document.getElementById('player-level');
    this.multiplierBadge = document.getElementById('multiplier-badge');
    this.petIndicator = document.getElementById('pet-indicator');
    this.chipWings = document.getElementById('chip-wings');
    this.chipEngine = document.getElementById('chip-engine');
    this.chipShield = document.getElementById('chip-shield');
    this.chipPet = document.getElementById('chip-pet');

    // Selection Panel Elements
    this.preflightSelection = document.getElementById('preflight-selection');
    this.selectedShip = '1';
    this.selectedSpace = 'deep-cosmos';
    this.selectedPet = 'cat';
    this.shipUpgrades = { wings: false, engine: false, shield: false, pet: false };

    // Overlays & Dynamic Feedback
    this.cockpitFog = document.getElementById('cockpit-fog');
    this.safeDockBanner = document.getElementById('safe-dock-banner');
    this.safeDockTimerEl = document.getElementById('safe-dock-timer');
    this.shieldWaveBanner = document.getElementById('shield-wave-banner');
    this.upgradeToastBanner = document.getElementById('upgrade-toast-banner');
    this.upgradeToastName = document.getElementById('upgrade-toast-name');
    this.upgradeToastDesc = document.getElementById('upgrade-toast-desc');
    this.audioToggleBtn = document.getElementById('audio-toggle');

    // 3D Scene Entities
    this.shieldWave3D = document.getElementById('shield-wave');
    this.safeDockShield3D = document.getElementById('safe-dock-shield');
    this.cockpitPetCat = document.getElementById('cockpit-pet-cat');
    this.cockpitPetDrone = document.getElementById('cockpit-pet-drone');
    this.petCatAura = document.getElementById('pet-cat-aura');
    this.petDroneAura = document.getElementById('pet-drone-aura');
    this.engineLeft = document.getElementById('engine-left');
    this.engineRight = document.getElementById('engine-right');
    this.engineCenter = document.getElementById('engine-center');

    // State
    this.state = 'ready';
    this.flashTimeout = null;
    this.upgradeBannerTimeout = null;
    this.shieldBannerTimeout = null;
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveAnimTime = 0;
    this.shieldWaveActive = false;

    // Cumulative Progression & Gift Milestone Spacing (Every 4 level upgrades)
    this.level = 1;
    this.progress = 0;
    this.levelsPerGift = 4;
    this.levelUpgradesCount = 0;

    // Hit freeze & Anti-idling state
    this.hitFreezeDuration = 0.4; // 0.4s freeze window after any impact to prevent points/progress
    this.stationaryDuration = 0;
    this.isStationary = false;
    this.lastShipX = 0;
    this.lastShipY = 0;

    // Getting Familiar Warmup Phase (5 to 10 seconds calibration at start of session)
    this.familiarDuration = 8.0;
    this.familiarTimeRemaining = 0;
    this.familiarActive = false;
    this.familiarBanner = document.getElementById('familiar-banner');
    this.familiarCountdownSec = document.getElementById('familiar-countdown-sec');
    this.skipFamiliarBtn = document.getElementById('skip-familiar-btn');

    if (this.skipFamiliarBtn) {
      this.skipFamiliarBtn.addEventListener('click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        this.skipGettingFamiliar();
      });
    }

    // Judge Shortcuts State & Controls (Default: OFF)
    this.judgeShortcutsEnabled = false;
    this.activeJudgeParam = 'attention';
    this.toggleJudgeShortcuts = document.getElementById('toggle-judge-shortcuts');
    this.judgeShortcutsActive = document.getElementById('judge-shortcuts-active');
    this.shortcutsStateTag = document.getElementById('shortcuts-state-tag');
    this.helpJudgeKeys = document.getElementById('help-judge-keys');

    // Neuro Preset & Reset handlers for clean mode switching
    this.neuro.onPresetApplied = (presetName) => this.handlePresetApplied(presetName);
    this.neuro.onResetApplied = () => this.handleResetApplied();

    // Initialize Selection Listeners
    this.setupSelectionListeners();

    // Event Listeners
    this.onStart = () => {
      this.sound.init();
      this.sound.resume();
      this.startOrResume();
    };

    if (this.audioToggleBtn) {
      this.audioToggleBtn.addEventListener('click', () => {
        this.sound.init();
        const isMuted = this.sound.toggleMute();
        this.audioToggleBtn.textContent = isMuted ? '🔇 AUDIO: OFF' : '🔊 AUDIO: ON';
        this.audioToggleBtn.classList.toggle('muted', isMuted);
      });
    }

    this.onKeys = (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const code = event.code || this.fallbackCode(event.key);
      const labels = {
        KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D',
        ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
        KeyP: 'P', KeyR: 'R'
      };
      if (labels[code]) this.lastKeyEl.textContent = labels[code];

      if (code === 'KeyR') {
        if (event.preventDefault) event.preventDefault();
        this.startFresh();
      } else if (code === 'KeyP') {
        if (event.preventDefault) event.preventDefault();
        this.togglePause();
      } else if (code === 'Space' && this.state === 'playing' && this.familiarActive) {
        if (event.preventDefault) event.preventDefault();
        this.skipGettingFamiliar();
        return;
      } else if (code === 'Enter' && this.state !== 'playing' &&
                 !(event.target && event.target.matches && event.target.matches('button, input'))) {
        if (event.preventDefault) event.preventDefault();
        this.startOrResume();
      } else if (this.judgeShortcutsEnabled) {
        this.handleJudgeShortcut(event, code);
      }
    };

    this.button.addEventListener('click', this.onStart);
    window.addEventListener('keydown', this.onKeys, true);

    // Apply default selection to 3D scene preview
    this.ship.setVariant(this.selectedShip);
    this.environment.setTheme(this.selectedSpace);
    this.updatePetVisibility();

    this.reset();
  },

  setupSelectionListeners: function () {
    // 1. Spaceship Selector
    const shipCards = document.querySelectorAll('#ship-selector .selection-card');
    shipCards.forEach(card => {
      const selectShip = () => {
        shipCards.forEach(c => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        this.selectedShip = card.dataset.ship;
        this.ship.setVariant(this.selectedShip);
      };
      card.addEventListener('click', selectShip);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectShip();
        }
      });
    });

    // 2. Cosmic Space Environment Selector
    const spaceCards = document.querySelectorAll('#space-selector .selection-card');
    spaceCards.forEach(card => {
      const selectSpace = () => {
        spaceCards.forEach(c => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        this.selectedSpace = card.dataset.space;
        this.environment.setTheme(this.selectedSpace);
      };
      card.addEventListener('click', selectSpace);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectSpace();
        }
      });
    });

    // 3. Cockpit Companion Selector
    const petCards = document.querySelectorAll('#pet-selector .selection-card');
    petCards.forEach(card => {
      const selectPet = () => {
        petCards.forEach(c => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        this.selectedPet = card.dataset.pet;
        this.updatePetVisibility();
      };
      card.addEventListener('click', selectPet);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectPet();
        }
      });
    });

    // 4. Judge Keyboard Shortcuts Toggle (Default: OFF)
    const updateShortcutsState = (enabled) => {
      this.judgeShortcutsEnabled = !!enabled;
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
    };

    if (this.toggleJudgeShortcuts) {
      this.toggleJudgeShortcuts.addEventListener('change', (e) => {
        updateShortcutsState(e.target.checked);
      });
    }
    if (this.judgeShortcutsActive) {
      this.judgeShortcutsActive.addEventListener('change', (e) => {
        updateShortcutsState(e.target.checked);
      });
    }

    // Initialize Default State: strictly OFF
    updateShortcutsState(false);
  },

  updatePetVisibility: function () {
    const isCat = this.selectedPet === 'cat';
    const isDrone = this.selectedPet === 'drone';
    const isNone = this.selectedPet === 'none';

    if (this.cockpitPetCat) {
      this.cockpitPetCat.setAttribute('visible', isCat);
    }
    if (this.cockpitPetDrone) {
      this.cockpitPetDrone.setAttribute('visible', isDrone);
    }

    if (this.petIndicator) {
      if (isNone && !this.shipUpgrades.pet) {
        this.petIndicator.hidden = true;
      } else {
        this.petIndicator.hidden = false;
        this.petIndicator.textContent = isDrone ? '🤖 DRONE COMPANION' : '🐱 ASTRO-CAT COMPANION';
      }
    }

    // Aura rings
    if (this.petCatAura) {
      this.petCatAura.setAttribute('visible', isCat && !!this.shipUpgrades.pet);
      if (isCat && this.shipUpgrades.pet) this.petCatAura.setAttribute('material', 'opacity', 0.85);
    }
    if (this.petDroneAura) {
      this.petDroneAura.setAttribute('visible', isDrone && !!this.shipUpgrades.pet);
      if (isDrone && this.shipUpgrades.pet) this.petDroneAura.setAttribute('material', 'opacity', 0.85);
    }
  },

  fallbackCode: function (key) {
    const mapping = {
      r: 'KeyR', p: 'KeyP', w: 'KeyW', a: 'KeyA',
      s: 'KeyS', d: 'KeyD', enter: 'Enter',
      z: 'KeyZ', x: 'KeyX', c: 'KeyC', v: 'KeyV', b: 'KeyB',
      '1': 'Digit1', '!': 'Digit1',
      '2': 'Digit2', '@': 'Digit2',
      '3': 'Digit3', '#': 'Digit3',
      '4': 'Digit4', '$': 'Digit4',
      '5': 'Digit5', '%': 'Digit5',
      '+': 'Equal', '=': 'Equal',
      '-': 'Minus', '_': 'Minus',
      '[': 'BracketLeft', '{': 'BracketLeft',
      ']': 'BracketRight', '}': 'BracketRight',
      '`': 'Backquote', '~': 'Backquote'
    };
    return mapping[(key || '').toLowerCase()] || mapping[key] || key || '';
  },

  handleJudgeShortcut: function (event, code) {
    if (!this.judgeShortcutsEnabled || !this.neuro) return;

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
      const newVal = this.neuro.adjustParameter(param, delta);
      const sign = delta > 0 ? '+' : '';
      if (this.lastKeyEl) {
        this.lastKeyEl.textContent = `${paramLabels[param]} ${sign}${delta.toFixed(1)} (${newVal.toFixed(2)})`;
      }
      return;
    }

    // Step active/last parameter with + / = or - / _ or [ / ]
    if (code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') {
      if (event.preventDefault) event.preventDefault();
      const param = this.activeJudgeParam || 'attention';
      const newVal = this.neuro.adjustParameter(param, 0.10);
      if (this.lastKeyEl) {
        this.lastKeyEl.textContent = `${paramLabels[param]} +0.1 (${newVal.toFixed(2)})`;
      }
      return;
    }
    if (code === 'Minus' || code === 'NumpadSubtract' || code === 'BracketLeft') {
      if (event.preventDefault) event.preventDefault();
      const param = this.activeJudgeParam || 'attention';
      const newVal = this.neuro.adjustParameter(param, -0.10);
      if (this.lastKeyEl) {
        this.lastKeyEl.textContent = `${paramLabels[param]} -0.1 (${newVal.toFixed(2)})`;
      }
      return;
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
      this.neuro.applyPreset(presetName);
      const presetBtn = document.querySelector(`.judge-preset-btn[data-preset="${presetName}"]`);
      if (presetBtn && presetBtn.classList) {
        presetBtn.classList.add('shortcut-active-pulse');
        setTimeout(() => presetBtn.classList.remove('shortcut-active-pulse'), 250);
      }
      if (this.lastKeyEl) {
        const readable = {
          flow: 'PRESET: DEEP FLOW [Z]',
          adhd_inattention: 'PRESET: LOW ATTENTION [X]',
          high_fatigue: 'PRESET: SAFE DOCK [C]',
          distractor_storm: 'PRESET: DISTRACTOR STORM [V]'
        };
        this.lastKeyEl.textContent = readable[presetName] || presetName;
      }
      return;
    }

    // Reset All Signals (B, F5, Backquote `)
    if (code === 'KeyB' || code === 'F5' || code === 'Backquote') {
      if (event.preventDefault) event.preventDefault();
      if (typeof this.neuro.resetValues === 'function') {
        this.neuro.resetValues();
      }
      const resetBtn = document.getElementById('reset-signals');
      if (resetBtn && resetBtn.classList) {
        resetBtn.classList.add('shortcut-active-pulse');
        setTimeout(() => resetBtn.classList.remove('shortcut-active-pulse'), 250);
      }
      if (this.lastKeyEl) {
        this.lastKeyEl.textContent = 'RESET SIGNALS [B]';
      }
      return;
    }
  },

  setState: function (state) {
    this.state = state;
    document.body.classList.toggle('playing', state === 'playing');
    document.body.classList.toggle('gameover', state === 'gameover');
    document.body.classList.toggle('safedock', this.safeDockActive);

    const labels = {
      ready: 'STANDBY',
      playing: this.safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : (this.familiarActive ? 'GETTING FAMILIAR' : 'IN FLIGHT'),
      paused: 'PAUSED',
      gameover: 'FLIGHT COMPLETED'
    };
    this.statusEl.textContent = labels[state] || state.toUpperCase();
    if (state !== 'playing') this.ship.keys.clear();

    if (this.preflightSelection) {
      this.preflightSelection.hidden = (state === 'paused');
    }
  },

  reset: function () {
    this.passed = 0;
    this.hits = 0;
    this.points = 0;
    this.elapsed = 0;
    this.lastImpact = -100;
    this.level = 1;
    this.progress = 0;
    this.levelUpgradesCount = 0;
    this.familiarActive = false;
    this.familiarTimeRemaining = 0;
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveActive = false;
    this.stationaryDuration = 0;
    this.isStationary = false;
    this.lastShipX = 0;
    this.lastShipY = 0;

    // Reset upgrades
    this.shipUpgrades = { wings: false, engine: false, shield: false, pet: false };
    this.ship.resetUpgrades();
    this.updatePetVisibility();

    if (this.familiarBanner) this.familiarBanner.hidden = true;
    if (this.safeDockShield3D) this.safeDockShield3D.setAttribute('visible', false);
    if (this.shieldWave3D) this.shieldWave3D.setAttribute('visible', false);
    if (this.safeDockBanner) this.safeDockBanner.hidden = true;
    if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
    if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;

    document.body.classList.remove('impact', 'safedock');
    clearTimeout(this.flashTimeout);
    clearTimeout(this.upgradeBannerTimeout);
    clearTimeout(this.shieldBannerTimeout);

    this.setState('ready');
    this.ship.reset();
    this.ship.setVariant(this.selectedShip);
    this.environment.setTheme(this.selectedSpace);
    this.asteroids.reset();
    this.distractors.reset();
    this.neuro.resetTracking();
    this.updateHud();

    this.title.textContent = 'Mission Setup & Calibration';
    this.description.textContent = 'Configure your spaceship model, cosmic atmosphere, and cockpit companion before launch. Real-time cognitive parameters alter agility and rewards dynamically.';
    this.button.textContent = 'BEGIN FLIGHT';
    this.screen.hidden = false;
  },

  startFresh: function () {
    this.reset();
    this.setState('playing');
    this.screen.hidden = true;
    this.button.blur();
    this.startGettingFamiliar();
  },

  // Getting Familiar Warmup Mechanic (5 to 10 seconds at session start)
  startGettingFamiliar: function () {
    this.familiarActive = true;
    this.familiarTimeRemaining = this.familiarDuration;

    // Clear any existing obstacles and distractors so the corridor is completely free
    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }

    if (this.familiarBanner) {
      this.familiarBanner.hidden = false;
    }
    if (this.familiarCountdownSec) {
      this.familiarCountdownSec.textContent = `${Math.ceil(this.familiarTimeRemaining)}s`;
    }

    this.sound.playAvoid(1.0);
    this.setState('playing');
    this.updateHud();
  },

  skipGettingFamiliar: function () {
    if (this.familiarActive) {
      this.endGettingFamiliar(true);
    }
  },

  endGettingFamiliar: function (skipped = false) {
    if (!this.familiarActive) return;
    this.familiarActive = false;
    this.familiarTimeRemaining = 0;

    if (this.familiarBanner) {
      this.familiarBanner.hidden = true;
    }

    // Spawn first wave of obstacles smoothly in distance
    this.asteroids.spawnClock = 1.0;
    this.asteroids.spawn(-65, (Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 4.0);

    // Audio cue and visual notification
    this.sound.playLevelUp();
    this.showUpgradeToast('CORRIDOR ENGAGED', 'Getting familiar complete! Asteroid obstacles now incoming.');

    this.setState('playing');
    this.updateHud();
  },

  startOrResume: function () {
    if (this.state === 'paused') {
      this.setState('playing');
      this.screen.hidden = true;
      this.button.blur();
    } else {
      this.startFresh();
    }
  },

  togglePause: function () {
    if (this.state === 'playing') {
      this.setState('paused');
      this.title.textContent = 'Flight Paused';
      this.description.textContent = 'Neurofeedback signals holding state. Press P or click Resume to continue.';
      this.button.textContent = 'RESUME FLIGHT';
      this.screen.hidden = false;
    } else if (this.state === 'paused') {
      this.startOrResume();
    }
  },

  handlePresetApplied: function (presetName) {
    if (presetName === 'high_fatigue') {
      if (this.state === 'playing' && !this.safeDockActive) {
        this.triggerSafeDock('Judge Fatigue Preset');
      }
    } else {
      // Switching to any other preset cleanly terminates Safe Dock so modes never overlap
      if (this.safeDockActive) {
        this.endSafeDock();
      }
      if (presetName !== 'distractor_storm' && this.distractors) {
        this.distractors.clearAll();
      }
    }
  },

  handleResetApplied: function () {
    if (this.safeDockActive) {
      this.endSafeDock();
    }
    if (this.shieldWaveActive) {
      this.shieldWaveActive = false;
      if (this.shieldWave3D) this.shieldWave3D.setAttribute('visible', false);
      if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
      clearTimeout(this.shieldBannerTimeout);
    }
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }
  },

  // Workload & Fatigue Recovery Mechanic: Autopilot / Safe Dock
  triggerSafeDock: function (reason = 'Consecutive collisions detected') {
    if (this.safeDockActive || this.state !== 'playing') return;

    this.safeDockActive = true;
    this.safeDockTimeRemaining = 12.0; // 12 seconds recovery period

    // Mode Overlap Protection: Immediately abort any active Shield Wave or Upgrade banner
    if (this.familiarActive) {
      this.familiarActive = false;
      this.familiarTimeRemaining = 0;
      if (this.familiarBanner) this.familiarBanner.hidden = true;
    }
    if (this.shieldWaveActive) {
      this.shieldWaveActive = false;
      if (this.shieldWave3D) this.shieldWave3D.setAttribute('visible', false);
      if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
      clearTimeout(this.shieldBannerTimeout);
    }
    if (this.upgradeToastBanner) {
      this.upgradeToastBanner.hidden = true;
      clearTimeout(this.upgradeBannerTimeout);
    }

    // Suppress distractors and impulse control accumulation during Safe Dock
    if (this.distractors) {
      this.distractors.suppressSafeDock(true);
    }

    this.setState('playing');
    this.ship.setAutopilot(true);
    this.neuro.setSafeDock(true);

    // Non-punitive restorative care: repair 1 hit point
    if (this.hits > 0) {
      this.hits--;
    }

    if (this.safeDockBanner) {
      this.safeDockBanner.hidden = false;
    }
    if (this.safeDockShield3D) {
      this.safeDockShield3D.setAttribute('visible', true);
      this.safeDockShield3D.setAttribute('material', 'opacity', 0.65);
    }

    this.sound.playSafeDock();
    this.updateHud();
  },

  endSafeDock: function () {
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.ship.setAutopilot(false);
    this.neuro.recoverFromSafeDock();

    if (this.safeDockBanner) {
      this.safeDockBanner.hidden = true;
    }
    if (this.safeDockShield3D) {
      this.safeDockShield3D.setAttribute('visible', false);
    }

    // Unsuppress distractors
    if (this.distractors) {
      this.distractors.suppressSafeDock(false);
    }

    this.setState('playing');
    this.updateHud();
  },

  // Impulse Control Reward Mechanic: Shield Wave
  triggerShieldWave: function () {
    // Mode overlap protection: cannot trigger during Safe Dock or if already animating
    if (this.safeDockActive || this.state !== 'playing' || this.shieldWaveActive) return;

    this.shieldWaveActive = true;
    this.shieldWaveAnimTime = 0;

    // 1. Vaporize all incoming obstacles in front of ship
    const cleared = this.asteroids.clearAllInFront();

    // 2. Smoothly dissolve peripheral distractors and clear 2D interference
    if (this.distractors && this.distractors.triggerShieldWaveClear) {
      this.distractors.triggerShieldWaveClear();
    }

    // 3. Grant special +15% cumulative progress boost as defined in game design doc
    this.addProgress(15.0);

    // Audio & Visual Banner
    this.sound.playShieldWave();

    if (this.shieldWaveBanner) {
      this.shieldWaveBanner.hidden = false;
      clearTimeout(this.shieldBannerTimeout);
      this.shieldBannerTimeout = setTimeout(() => {
        if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
      }, 2600);
    }

    if (this.shieldWave3D) {
      this.shieldWave3D.setAttribute('visible', true);
      this.shieldWave3D.setAttribute('scale', '1 1 1');
      this.shieldWave3D.setAttribute('material', 'opacity', 0.95);
    }
  },

  isHitFrozen: function () {
    return (this.elapsed - this.lastImpact) < this.hitFreezeDuration;
  },

  addProgress: function (amount) {
    if (this.state !== 'playing' || this.safeDockActive || this.isHitFrozen()) return;
    this.progress += amount;
    if (this.progress >= 100) {
      this.levelUp();
    }
    this.updateHud();
  },

  // Mid-Session Gift Selection: Randomly picks 1 of 4 gifts (wings, engine, shield, pet)
  awardMidSessionGift: function () {
    const unearned = [];
    if (!this.shipUpgrades.wings) unearned.push('wings');
    if (!this.shipUpgrades.engine) unearned.push('engine');
    if (!this.shipUpgrades.shield) unearned.push('shield');
    if (!this.shipUpgrades.pet) unearned.push('pet');

    if (unearned.length === 0) {
      // All 4 gifts already active: grant bonus score surge
      this.points += 250;
      this.showUpgradeToast('MAX UPGRADES ACTIVE', '+250 Bonus Neuro Points Surge Awarded!');
      return;
    }

    // Random choice among remaining gifts
    const chosen = unearned[Math.floor(Math.random() * unearned.length)];
    this.shipUpgrades[chosen] = true;

    // Specific upgrade details based on ship variant
    const variantNames = {
      '1': {
        wings: 'HIGH-AGILITY DELTA AEROFOILS',
        engine: 'OVERDRIVE AFTERBURNER NOZZLES',
        shield: 'NANO-COMPOSITE DEFLECTOR BOW'
      },
      '2': {
        wings: 'HEAVY KINETIC WING STABILIZERS',
        engine: 'FUSION CORE THRUSTER MANIFOLD',
        shield: 'REACTIVE HEX-ARMOR BULKHEAD'
      },
      '3': {
        wings: 'RADIANT PINK QUANTUM WING RAILS',
        engine: 'HOT-PINK ION OVERDRIVE AFTERBURNERS',
        shield: 'CRYSTALLINE PINK REFRACTION CREST'
      }
    };

    const currentShipNames = variantNames[this.selectedShip] || variantNames['1'];

    if (chosen === 'wings') {
      this.ship.applyUpgrade('wings');
      this.showUpgradeToast(
        currentShipNames.wings,
        'Aerofoil upgrades installed! Lateral agility & steering responsiveness boosted.'
      );
    } else if (chosen === 'engine') {
      this.ship.applyUpgrade('engine');
      this.showUpgradeToast(
        currentShipNames.engine,
        'Overdrive engine booster installed! Flight acceleration & plasma output enhanced.'
      );
    } else if (chosen === 'shield') {
      this.ship.applyUpgrade('shield');
      this.showUpgradeToast(
        currentShipNames.shield,
        'Reinforced core hull armor installed! Deflective barrier resistance active.'
      );
    } else if (chosen === 'pet') {
      if (this.selectedPet === 'none') {
        this.selectedPet = 'cat';
        this.updatePetVisibility();
        this.showUpgradeToast(
          'ASTRO-CAT COMPANION AWAKENED',
          'Holographic AI assistant deployed into cockpit to support focus!'
        );
      } else {
        this.updatePetVisibility();
        this.showUpgradeToast(
          'SUPERCHARGED COMPANION AURA',
          'Cockpit companion synchronized! Energy aura active in harmony with pilot flow.'
        );
      }
    }

    // Audio fanfare
    this.sound.playUpgrade();
    this.updateHud();
  },

  showUpgradeToast: function (titleText, descText) {
    if (!this.upgradeToastBanner || this.safeDockActive) return;
    if (this.upgradeToastName) this.upgradeToastName.textContent = titleText;
    if (this.upgradeToastDesc) this.upgradeToastDesc.textContent = descText;

    this.upgradeToastBanner.hidden = false;
    clearTimeout(this.upgradeBannerTimeout);
    this.upgradeBannerTimeout = setTimeout(() => {
      if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;
    }, 2800);
  },

  levelUp: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    this.level++;
    this.levelUpgradesCount++;
    this.progress = Math.max(0, this.progress - 100);
    this.sound.playLevelUp();

    // Reward player with a mid-session gift every 4 level upgrades
    if (this.levelUpgradesCount % this.levelsPerGift === 0) {
      this.awardMidSessionGift();
    }
  },

  onHit: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    if (this.elapsed - this.lastImpact < 0.65) return;

    this.lastImpact = this.elapsed;
    this.hits++;
    this.sound.playImpact();

    document.body.classList.add('impact');
    clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => document.body.classList.remove('impact'), 200);

    // Check if fatigue or consecutive hits trigger Safe Dock
    const shouldSafeDock = this.neuro.registerCollision(this.elapsed);
    if (shouldSafeDock && this.hits < 3) {
      this.triggerSafeDock('Fatigue overload / consecutive impacts');
      return;
    }

    if (this.hits >= 3) {
      this.setState('gameover');
      this.title.textContent = 'Mission Complete';
      this.description.textContent = `Completed flight with ${this.passed} asteroids avoided, reaching Level ${this.level} and earning ${this.points.toLocaleString()} neuro points. Select a configuration or press R to launch again.`;
      this.button.textContent = 'LAUNCH NEW MISSION';
      this.screen.hidden = false;
    }
    this.updateHud();
  },

  onAvoided: function () {
    if (this.state !== 'playing' || this.safeDockActive || this.isHitFrozen() || this.isStationary) return;
    this.passed++;
    
    // Neuro points
    const earnedPoints = this.neuro.pointsForAvoidedAsteroid();
    this.points += earnedPoints;

    // Cumulative progress: 4% base, multiplied by Relaxation 2x modifier!
    const multiplier = this.neuro.getRewardMultiplier();
    this.addProgress(4.0 * multiplier);

    this.sound.playAvoid(multiplier);
  },

  updateHud: function () {
    if (this.passedEl) this.passedEl.textContent = this.passed.toLocaleString('en-US');
    if (this.hitsEl) {
      this.hitsEl.textContent = this.safeDockActive ? 'SAFE DOCK' : (this.familiarActive ? 'CALIBRATING' : `${this.hits} / 3`);
    }
    if (this.statusEl && this.state === 'playing') {
      this.statusEl.textContent = this.safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : (this.familiarActive ? 'GETTING FAMILIAR' : 'IN FLIGHT');
    }
    if (this.pointsEl) this.pointsEl.textContent = this.points.toLocaleString('en-US');
    
    const seconds = Math.floor(this.elapsed);
    if (this.timerEl) {
      this.timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    // Progression bar & level
    if (this.progressBar) {
      this.progressBar.style.width = `${Math.min(100, this.progress)}%`;
    }
    if (this.progressPctEl) {
      this.progressPctEl.textContent = `${Math.round(this.progress)}%`;
    }
    if (this.levelEl) {
      this.levelEl.textContent = `LVL ${this.level}`;
    }

    // 2x Multiplier Badge
    const is2x = this.neuro.getRewardMultiplier() >= 2.0;
    if (this.multiplierBadge) {
      this.multiplierBadge.classList.toggle('active', is2x);
      this.multiplierBadge.textContent = is2x ? '×2.0 FLOW ACTIVE' : '×1.0 STANDARD';
    }

    // HUD Upgrade Chips
    if (this.chipWings) this.chipWings.classList.toggle('unlocked', !!this.shipUpgrades.wings);
    if (this.chipEngine) this.chipEngine.classList.toggle('unlocked', !!this.shipUpgrades.engine);
    if (this.chipShield) this.chipShield.classList.toggle('unlocked', !!this.shipUpgrades.shield);
    if (this.chipPet) this.chipPet.classList.toggle('unlocked', !!this.shipUpgrades.pet || this.selectedPet !== 'none');
  },

  tick: function (time, deltaMs) {
    if (this.state !== 'playing' || !deltaMs) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;

    // Continuous progress trickling during flight (boosted by Relaxation 2x, inactive in warmup, during hit freeze, or when stationary)
    const multiplier = this.neuro.getRewardMultiplier();
    if (!this.safeDockActive && !this.familiarActive && !this.isHitFrozen() && !this.isStationary) {
      this.addProgress(dt * 0.75 * multiplier);
    }

    // Neuro update: check for judge pushing fatigue to critical
    const neuroSignal = this.neuro.update(dt);
    if (neuroSignal === 'trigger_safe_dock' && !this.safeDockActive) {
      this.triggerSafeDock('Judge Fatigue Override');
    }

    const attention = this.neuro.getAttention();

    // 1. Attention -> Steering Agility & Sluggishness
    this.ship.update(dt, attention);

    // 1.5. Anti-Idling & Stationary Detection:
    // Prohibit users from staying frozen in a single position and collecting passive points
    const shipPos = this.ship.ship.position;
    const distMoved = Math.hypot(shipPos.x - this.lastShipX, shipPos.y - this.lastShipY);
    const hasMoveInput = this.ship.keys && (this.ship.keys.size > 0 || (typeof this.ship.keys.has === 'function' && (
      this.ship.keys.has('KeyW') || this.ship.keys.has('KeyA') || this.ship.keys.has('KeyS') || this.ship.keys.has('KeyD') ||
      this.ship.keys.has('ArrowUp') || this.ship.keys.has('ArrowLeft') || this.ship.keys.has('ArrowDown') || this.ship.keys.has('ArrowRight')
    )));
    const isGliding = Math.hypot(this.ship.vx || 0, this.ship.vy || 0) > 0.20;
    const isMoving = hasMoveInput || isGliding || (distMoved > 0.10 * dt);

    if (!isMoving && !this.safeDockActive && !this.familiarActive) {
      this.stationaryDuration += dt;
      if (this.stationaryDuration >= 1.0) {
        this.isStationary = true;
      }
    } else {
      this.stationaryDuration = 0;
      this.isStationary = false;
    }
    this.lastShipX = shipPos.x;
    this.lastShipY = shipPos.y;

    // 2. Attention -> Cockpit Clarity / Fog Effect
    if (this.cockpitFog) {
      if (attention < 0.50) {
        const fogOpacity = (0.50 - attention) * 1.7; // up to 0.85 opacity
        this.cockpitFog.style.opacity = fogOpacity.toFixed(3);
      } else {
        this.cockpitFog.style.opacity = '0';
      }
    }

    // 3. Attention -> Harmonic Blue Thruster Plasma Flame
    const isFocused = attention >= 0.60;
    let flameColor = isFocused ? '#55ecff' : '#ff9e42';
    if (this.selectedShip === '2') {
      flameColor = isFocused ? '#22ff88' : '#e08833';
    } else if (this.selectedShip === '3') {
      flameColor = isFocused ? '#ff2a85' : '#ff80aa';
    }

    if (this.engineLeft) this.engineLeft.setAttribute('material', 'color', flameColor);
    if (this.engineRight) this.engineRight.setAttribute('material', 'color', flameColor);
    if (this.engineCenter) this.engineCenter.setAttribute('material', 'color', flameColor);

    // 3.5. Getting Familiar Warmup Timer & Countdown
    if (this.familiarActive) {
      this.familiarTimeRemaining -= dt;
      if (this.familiarCountdownSec) {
        this.familiarCountdownSec.textContent = `${Math.ceil(Math.max(0, this.familiarTimeRemaining))}s`;
      }
      if (this.familiarTimeRemaining <= 0) {
        this.endGettingFamiliar();
      }
    }

    // 4. Safe Dock Timer & Recovery Mechanics
    if (this.safeDockActive) {
      this.safeDockTimeRemaining -= dt;
      if (this.safeDockTimerEl) {
        this.safeDockTimerEl.textContent = `${Math.ceil(this.safeDockTimeRemaining)}s`;
      }
      if (this.safeDockTimeRemaining <= 0) {
        this.endSafeDock();
      }
      // Pulsing safe dock forcefield
      if (this.safeDockShield3D) {
        this.safeDockShield3D.object3D.rotation.y += dt * 0.8;
      }
    }

    // 5. Environmental Distractors & Impulse Control (suppressed during Safe Dock & Getting Familiar)
    if (!this.safeDockActive && !this.familiarActive) {
      this.distractors.update(
        dt,
        this.neuro.getDistractionLevel(),
        attention,
        () => this.triggerShieldWave()
      );
    }

    // 6. Shield Wave Animation in 3D
    if (this.shieldWaveActive && this.shieldWave3D) {
      this.shieldWaveAnimTime += dt;
      const progress = this.shieldWaveAnimTime / 0.85; // 0.85s wave duration
      if (progress >= 1.0) {
        this.shieldWaveActive = false;
        this.shieldWave3D.setAttribute('visible', false);
      } else {
        const scale = 1.0 + progress * 24.0;
        this.shieldWave3D.object3D.scale.set(scale, scale, scale);
        this.shieldWave3D.object3D.position.copy(this.ship.ship.position);
        this.shieldWave3D.setAttribute('material', 'opacity', (1.0 - progress) * 0.9);
      }
    }

    // 7. Asteroid Field with Workload-Mapped Modifiers, Anti-Idling & Anti-Camping Protection (inactive during Getting Familiar)
    const obstacleMods = this.neuro.getObstacleModifiers();
    obstacleMods.safeDock = this.safeDockActive;
    obstacleMods.gettingFamiliar = this.familiarActive;
    obstacleMods.isStationary = this.isStationary;
    obstacleMods.stationaryDuration = this.stationaryDuration;
    if (!this.familiarActive) {
      this.asteroids.update(
        dt,
        this.ship.ship.position,
        () => this.onHit(),
        () => this.onAvoided(),
        obstacleMods
      );
    }

    // 8. Dynamic Environment & Cockpit Companion Idle Animations
    this.environment.update(dt);

    // Astro-Cat animation
    if (this.cockpitPetCat && this.cockpitPetCat.getAttribute('visible') === 'true') {
      const hover = Math.sin(this.elapsed * 3.0) * 0.08;
      this.cockpitPetCat.object3D.position.y = 0.55 + hover;
      this.cockpitPetCat.object3D.rotation.y = Math.sin(this.elapsed * 1.5) * 0.2;
      if (this.petCatAura && this.petCatAura.getAttribute('visible') === 'true') {
        this.petCatAura.object3D.rotation.z += dt * 1.6;
      }
    }

    // Cyber-Drone animation
    if (this.cockpitPetDrone && this.cockpitPetDrone.getAttribute('visible') === 'true') {
      const hover = Math.sin(this.elapsed * 3.4) * 0.07;
      this.cockpitPetDrone.object3D.position.y = 0.55 + hover;
      this.cockpitPetDrone.object3D.rotation.y = Math.sin(this.elapsed * 2.0) * 0.25;
      this.cockpitPetDrone.object3D.rotation.x = Math.sin(this.elapsed * 1.2) * 0.08;
      if (this.petDroneAura && this.petDroneAura.getAttribute('visible') === 'true') {
        this.petDroneAura.object3D.rotation.z += dt * 1.8;
      }
    }

    // Engine flame pulsing (enhanced when engine upgrade is installed)
    const basePulse = this.shipUpgrades.engine ? 1.35 : 1.0;
    const pulseRange = this.shipUpgrades.engine ? 0.35 : 0.20;
    const pulse = basePulse + pulseRange * Math.sin(this.elapsed * 18);

    if (this.engineLeft && this.engineLeft.object3D) {
      this.engineLeft.object3D.scale.setScalar(pulse);
    }
    if (this.engineRight && this.engineRight.object3D) {
      this.engineRight.object3D.scale.setScalar(pulse);
    }
    if (this.engineCenter && this.engineCenter.object3D) {
      this.engineCenter.object3D.scale.setScalar(pulse * 0.9);
    }

    this.updateHud();
  },

  remove: function () {
    this.button.removeEventListener('click', this.onStart);
    window.removeEventListener('keydown', this.onKeys, true);
    clearTimeout(this.flashTimeout);
    clearTimeout(this.shieldBannerTimeout);
    clearTimeout(this.upgradeBannerTimeout);
    this.ship.destroy();
    this.asteroids.destroy();
    this.environment.destroy();
    this.distractors.destroy();
    this.neuro.destroy();
  }
});