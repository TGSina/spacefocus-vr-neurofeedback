/* Stage 3+: Space Focus Orchestrator
 * Thin scene and game-state coordinator connecting three decoupled subsystems:
 * 1. Neurofeedback Subsystem (`js/neuro/*`): EEG/Signal acquisition, parameter effects, & Judge UI
 * 2. 3D/VR World Subsystem (`js/vr/*`): Ship physics, 3D asteroids, distractors, environments, & audio
 * 3. Presentation UI Subsystem (`js/game/ui-hud.js`): 2D overlays, HUD stats, banners, & menus
 *
 * Preserves all closed-loop neurofeedback rules while allowing independent parallel
 * development of Live EEG Acquisition and 3D-to-True-VR conversion in separate branches. */
AFRAME.registerComponent('space-game', {
  init: function () {
    // 1. Audio & 3D/VR Subsystems
    const sceneEl = document.getElementById('scene');
    this.sound = new window.SoundEffects();
    this.ship = new window.ShipController(
      document.getElementById('ship'),
      document.getElementById('camera-rig')
    );
    this.platform = window.PlatformProfile ? new window.PlatformProfile(sceneEl, {
      onEnterVR: () => this.onEnterVR(),
      onExitVR: () => this.onExitVR()
    }) : null;
    this.xrInput = window.XRInputController ? new window.XRInputController(sceneEl, this.ship, {
      onPrimaryAction: () => {
        this.sound.init();
        this.sound.resume();
        if (this.state !== 'playing') {
          this.startOrResume();
        } else if (this.familiarActive) {
          this.skipGettingFamiliar();
        }
      },
      onTogglePause: () => this.togglePause(),
      onRestartAction: () => {
        this.sound.init();
        this.sound.resume();
        this.startFresh();
      },
      onNeuroPreset: (presetName) => this.applyControllerNeuroPreset(presetName),
      onMenuAction: (actionStr) => this.handleVrMenuAction(actionStr)
    }) : null;
    this.cockpitFx = new window.CockpitEffects3D();
    this.vrHud = window.VRCockpitHUD ? new window.VRCockpitHUD() : null;
    this.asteroids = new window.AsteroidField(document.getElementById('asteroid-field'));
    this.corridorRails = window.CorridorRails3D
      ? new window.CorridorRails3D(document.getElementById('corridor-rails'))
      : null;
    this.environment = new window.SpaceEnvironment(document.getElementById('starfield'));
    this.distractors = new window.DistractorSystem(
      document.getElementById('distractor-field'),
      this.sound
    );
    this.androidSensor360 = false;
    this.mobileGyroLookEnabled = false;

    // 2. EEG / Neurofeedback Subsystem (Signal Acquisition + Mapping Effects + Judge Panel)
    this.neuro = new window.NeurofeedbackSimulator();
    this.judgeShortcutsEnabled = this.neuro.isShortcutsEnabled();
    this.toggleJudgeShortcuts = this.neuro.panel.toggleJudgeShortcuts;

    this.neuro.onShortcutsToggled = (enabled) => {
      this.judgeShortcutsEnabled = !!enabled;
    };
    this.neuro.onPresetApplied = (presetName) => this.handlePresetApplied(presetName);
    this.neuro.onResetApplied = () => this.handleResetApplied();

    // 3. Pre-Flight & Gameplay Configuration
    this.selectedShip = '1';
    this.selectedSpace = 'deep-cosmos';
    this.selectedPet = 'cat';
    this.selectedVrView = 'first-person';
    this.shipUpgrades = { wings: false, engine: false, shield: false, pet: false };

    // 4. 2D HUD & UI Overlay Controller
    this.ui = new window.GameHudUI({
      onStart: () => {
        this.sound.init();
        this.sound.resume();
        this.startOrResume();
      },
      onToggleAudio: () => {
        this.sound.init();
        return this.sound.toggleMute();
      },
      onToggleVR: (fromPreflight = false) => {
        this.sound.init();
        this.sound.resume();
        const scene = document.getElementById('scene');
        const currentlyXR = (this.platform && this.platform.isXRActive) ||
                            (scene && typeof scene.is === 'function' && scene.is('vr-mode'));
        if (currentlyXR) {
          if (scene && typeof scene.exitVR === 'function') scene.exitVR();
          return;
        }
        if (fromPreflight && this.state === 'ready') {
          this.startOrResume();
        }
        if (scene && typeof scene.enterVR === 'function') {
          scene.enterVR();
        }
      },
      onSkipFamiliar: () => this.skipGettingFamiliar(),
      onSelectShip: (shipId) => {
        this.selectedShip = shipId;
        this.ship.setVariant(this.selectedShip);
        if (this.cockpitFx && this.cockpitFx.applyCockpitShipTheme) {
          this.cockpitFx.applyCockpitShipTheme(this.selectedShip);
          this.cockpitFx.syncPilotBoxState(this.ship.inVRMode, this.selectedShip);
        }
        this.updateHud();
      },
      onSelectSpace: (spaceId) => {
        this.selectedSpace = spaceId;
        this.environment.setTheme(this.selectedSpace);
        if (this.corridorRails) this.corridorRails.setTheme(this.selectedSpace);
        this.updateHud();
      },
      onSelectPet: (petId) => {
        this.selectedPet = petId;
        this.updatePetVisibility();
        this.updateHud();
      },
      onSelectVrView: (vrView) => {
        this.applyVrViewSelection(vrView);
        this.updateHud();
      },
      onTouchJoystick: (ax, ay) => {
        if (Math.hypot(ax, ay) > 0.05) {
          this.sound.init();
          this.sound.resume();
        }
        if (this.state === 'playing') {
          this.ship.setAnalogInput(ax, ay);
        } else {
          this.ship.clearAnalogInput();
        }
      },
      onTogglePause: () => {
        this.sound.init();
        this.sound.resume();
        this.togglePause();
      },
      onToggleAndroidSensor: () => {
        this.sound.init();
        this.sound.resume();
        return this.toggleAndroidSensor360();
      },
      onToggleMobileGyro: () => this.toggleAndroidSensor360(),
      onRecenterAndroidSensor: () => {
        this.sound.init();
        this.sound.resume();
        if (this.ship && this.ship.recenterSensorView) {
          this.ship.recenterSensorView();
        }
      },
      onToggleAndroidVR: () => {
        this.sound.init();
        this.sound.resume();
        this.toggleAndroidVR();
      }
    });

    // Core Gameplay State
    this.state = 'ready';
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveAnimTime = 0;
    this.shieldWaveActive = false;

    // Cumulative Progression & Gift Milestone Spacing (Every 4 level upgrades up to Level 24)
    this.level = 1;
    this.maxLevel = 24;
    this.progress = 0;
    this.levelProgressScale = 0.72;
    this.levelsPerGift = 4;
    this.levelUpgradesCount = 0;

    // Fair Play: 0.4s Hit Freeze & Anti-Idling Stationary Tracking
    this.hitFreezeDuration = 0.4;
    this.stationaryDuration = 0;
    this.isStationary = false;
    this.lastShipX = 0;
    this.lastShipY = 0;

    // Getting Familiar Warmup Phase (5 to 10 seconds calibration at session start)
    this.familiarDuration = 8.0;
    this.familiarTimeRemaining = 0;
    this.familiarActive = false;

    // Global Keyboard Router (Flight Lifecycle Keys + Delegated Judge Shortcuts)
    this.onKeys = (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const code = event.code || this.fallbackCode(event.key);
      const labels = {
        KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D',
        ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
        KeyP: 'P', KeyR: 'R'
      };
      if (labels[code]) this.ui.setLastKey(labels[code]);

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
      } else if (this.judgeShortcutsEnabled || this.neuro.isShortcutsEnabled()) {
        const feedback = this.neuro.handleKeyboardEvent(event, code);
        if (feedback) {
          this.ui.setLastKey(feedback);
        }
      }
    };

    window.addEventListener('keydown', this.onKeys, true);

    // Default Android mobile phones cleanly to 3rd-person 360° sensor VR mode (Quest 3 & Desktop remain 1st-person default)
    const isAndroidPhone = !!(this.ui && this.ui.isAndroid);
    this.ship.setAndroidPhoneMode(isAndroidPhone);
    this.androidSensor360 = isAndroidPhone;
    this.mobileGyroLookEnabled = isAndroidPhone;
    if (isAndroidPhone) {
      this.selectedVrView = 'third-person';
      if (this.ui.syncPreFlightCards) {
        this.ui.syncPreFlightCards({
          ship: this.selectedShip,
          space: this.selectedSpace,
          pet: this.selectedPet,
          vrView: this.selectedVrView
        });
      }
    }

    // Apply initial selection to 3D preview & initialize session
    this.ship.setVariant(this.selectedShip);
    this.environment.setTheme(this.selectedSpace);
    this.updatePetVisibility();
    this.applyVrViewSelection(this.selectedVrView);
    this.reset();
  },

  syncAndroid360State: function () {
    const sensorActive = !!this.androidSensor360;
    this.mobileGyroLookEnabled = sensorActive;
    if (this.ship && this.ship.setAndroidSensor360) {
      this.ship.setAndroidSensor360(sensorActive);
    }
    const bounds = this.ship.getPlayableBounds();
    if (this.distractors && this.distractors.setSurround360) {
      this.distractors.setSurround360(sensorActive || this.ship.inVRMode, bounds);
    }
    if (this.ui && this.ui.setAndroidSensorState) {
      this.ui.setAndroidSensorState(sensorActive);
    }
  },

  toggleAndroidSensor360: function () {
    this.androidSensor360 = !this.androidSensor360;
    this.syncAndroid360State();
    return this.androidSensor360;
  },

  toggleAndroidVR: function () {
    const sceneEl = document.getElementById('scene');
    const xrActive = this.ship.inVRMode || (this.platform && this.platform.isXRActive);
    if (xrActive) {
      if (sceneEl && typeof sceneEl.exitVR === 'function') {
        Promise.resolve(sceneEl.exitVR()).catch(() => this.onExitVR());
      } else {
        this.onExitVR();
      }
    } else if (sceneEl && typeof sceneEl.enterVR === 'function') {
      Promise.resolve(sceneEl.enterVR()).catch(() => this.onEnterVR());
    } else {
      this.onEnterVR();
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

  updatePetVisibility: function () {
    this.cockpitFx.updatePetVisuals(this.selectedPet, !!this.shipUpgrades.pet);
    this.ui.updatePetBadge(this.selectedPet, !!this.shipUpgrades.pet);
  },

  setState: function (state) {
    this.state = state;
    this.ui.setStatePresentation(state, {
      safeDockActive: this.safeDockActive,
      familiarActive: this.familiarActive
    });
    if (state !== 'playing') {
      this.ship.keys.clear();
      if (this.ship.clearTouchKeys) this.ship.clearTouchKeys();
      if (this.ship.clearAnalogInput) this.ship.clearAnalogInput();
    }
    if (this.xrInput && typeof this.xrInput.setMenuPointerActive === 'function') {
      const xrOn = !!(this.platform && this.platform.isXRActive);
      this.xrInput.setMenuPointerActive(xrOn && state !== 'playing');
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

    this.cockpitFx.setSafeDockShieldVisible(false);
    this.cockpitFx.setShieldWaveVisible(false);
    if (this.vrHud) {
      this.vrHud.clearTransientAlert();
      this.vrHud.setWindshieldFog(0);
      this.vrHud.setPeripheralGlow(0);
    }
    this.ui.resetAllBanners();

    this.setState('ready');
    this.ship.reset();
    this.ship.setVariant(this.selectedShip);
    if (this.cockpitFx && this.cockpitFx.syncPilotBoxState) {
      this.cockpitFx.syncPilotBoxState(this.ship.inVRMode, this.selectedShip);
    }
    this.environment.setTheme(this.selectedSpace);
    if (this.corridorRails) {
      this.corridorRails.setTheme(this.selectedSpace);
      this.corridorRails.setSafeDock(false);
      this.corridorRails.setBounds(this.ship.getPlayableBounds());
    }
    this.asteroids.reset();
    this.distractors.reset();
    this.syncAndroid360State();
    this.neuro.resetTracking();
    this.updateHud();

    this.ui.showOverlay({
      title: 'Mission Setup & Calibration',
      description: 'Configure your spaceship model, cosmic atmosphere, and cockpit companion before launch. Real-time cognitive parameters alter agility and rewards dynamically.',
      buttonText: 'BEGIN FLIGHT'
    });
  },

  startFresh: function () {
    this.reset();
    this.setState('playing');
    this.ui.hideOverlay();
    this.startGettingFamiliar();
  },

  startGettingFamiliar: function () {
    this.familiarActive = true;
    this.familiarTimeRemaining = this.familiarDuration;

    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }

    this.ui.showFamiliarBanner(this.familiarTimeRemaining);
    this.sound.playAvoid(1.0);
    this.setState('playing');
    this.updateHud();
  },

  skipGettingFamiliar: function () {
    if (this.familiarActive) {
      this.endGettingFamiliar(true);
    }
  },

  endGettingFamiliar: function () {
    if (!this.familiarActive) return;
    this.familiarActive = false;
    this.familiarTimeRemaining = 0;
    this.ui.hideFamiliarBanner();

    // Dispatch first wave of obstacles from deep distance
    this.asteroids.spawnClock = 1.0;
    this.asteroids.spawn(-65, (Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 4.0);

    this.sound.playLevelUp();
    this.showUpgradeToast('CORRIDOR ENGAGED', 'Getting familiar complete! Asteroid obstacles now incoming.');

    this.setState('playing');
    this.updateHud();
  },

  startOrResume: function () {
    if (this.state === 'paused') {
      this.setState('playing');
      this.ui.hideOverlay();
      this.updateHud();
    } else {
      this.startFresh();
    }
  },

  togglePause: function () {
    if (this.state === 'playing') {
      this.setState('paused');
      this.ui.showOverlay({
        title: 'Flight Paused',
        description: 'Neurofeedback signals holding state. Press P or click Resume to continue.',
        buttonText: 'RESUME FLIGHT'
      });
      this.updateHud();
    } else if (this.state === 'paused') {
      this.startOrResume();
    }
  },

  applyVrViewSelection: function (vrView) {
    this.selectedVrView = (vrView === 'third-person') ? 'third-person' : 'first-person';
    const isFirstPerson = this.selectedVrView === 'first-person';
    this.ship.setVRViewMode(this.selectedVrView);
    if (this.cockpitFx && this.cockpitFx.setVRViewMode) {
      this.cockpitFx.setVRViewMode(this.selectedVrView, this.selectedShip);
    }
    if (this.vrHud) {
      if (this.vrHud.setPeripheralBarsAllowed) {
        this.vrHud.setPeripheralBarsAllowed(!isFirstPerson);
      }
      if (this.vrHud.setWindshieldFogAllowed) {
        this.vrHud.setWindshieldFogAllowed(isFirstPerson);
      }
    }
  },

  handleVrMenuAction: function (actionStr) {
    if (!actionStr) return;
    this.sound.init();
    this.sound.resume();

    if (actionStr.startsWith('ship:')) {
      const shipId = actionStr.split(':')[1] || '1';
      this.selectedShip = shipId;
      this.ship.setVariant(this.selectedShip);
      if (this.cockpitFx && this.cockpitFx.applyCockpitShipTheme) {
        this.cockpitFx.applyCockpitShipTheme(this.selectedShip);
        this.cockpitFx.syncPilotBoxState(this.ship.inVRMode, this.selectedShip);
      }
    } else if (actionStr.startsWith('space:')) {
      const spaceId = actionStr.split(':')[1] || 'deep-cosmos';
      this.selectedSpace = spaceId;
      this.environment.setTheme(this.selectedSpace);
      if (this.corridorRails) this.corridorRails.setTheme(this.selectedSpace);
    } else if (actionStr === 'pet:toggle') {
      const order = ['cat', 'drone', 'none'];
      const nextIdx = (order.indexOf(this.selectedPet) + 1) % order.length;
      this.selectedPet = order[nextIdx];
      this.updatePetVisibility();
    } else if (actionStr === 'vrview:toggle') {
      const nextView = (this.selectedVrView === 'first-person') ? 'third-person' : 'first-person';
      this.applyVrViewSelection(nextView);
    } else if (actionStr === 'tilt:toggle') {
      if (this.ship && typeof this.ship.setHeadTiltAssist === 'function') {
        this.ship.setHeadTiltAssist(!this.ship.headTiltAssist);
      }
    } else if (actionStr === 'primary') {
      this.startOrResume();
      return;
    } else if (actionStr === 'restart') {
      this.startFresh();
      return;
    }

    if (this.ui && typeof this.ui.syncPreFlightCards === 'function') {
      this.ui.syncPreFlightCards({
        ship: this.selectedShip,
        space: this.selectedSpace,
        pet: this.selectedPet,
        vrView: this.selectedVrView
      });
    }
    this.updateHud();
  },

  applyControllerNeuroPreset: function (presetName) {
    this.sound.init();
    this.sound.resume();
    if (!this.neuro) return;

    if (presetName === 'reset') {
      this.neuro.resetValues();
      if (this.ui) this.ui.setLastKey('XR RESET [B]');
      if (this.vrHud && this.vrHud.visible) {
        this.vrHud.showTransientAlert('ALL SIGNALS RESET TO DEFAULT', '#7fe4ff', 2200);
      }
    } else {
      this.neuro.applyPreset(presetName);
      const labels = {
        flow: 'DEEP FLOW (2x)',
        adhd_inattention: 'LOW ATTENTION',
        high_fatigue: 'SAFE DOCK PRESET',
        distractor_storm: 'DISTRACTOR STORM'
      };
      const tag = labels[presetName] || presetName;
      if (this.ui) this.ui.setLastKey(`XR: ${tag}`);
      if (this.vrHud && this.vrHud.visible && !(presetName === 'high_fatigue' && this.safeDockActive)) {
        const alertColor = presetName === 'flow' ? '#4df8be'
          : (presetName === 'distractor_storm' ? '#ff78a8' : '#ffd166');
        this.vrHud.showTransientAlert(`PRESET: ${tag}`, alertColor, 2200);
      }
    }

    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.22, 45);
    }
    this.updateHud();
  },

  handlePresetApplied: function (presetName) {
    if (presetName === 'high_fatigue') {
      if (this.state === 'playing' && !this.safeDockActive) {
        this.triggerSafeDock('Judge Fatigue Preset');
      }
    } else {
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
      this.cockpitFx.setShieldWaveVisible(false);
      this.ui.hideShieldWaveBanner();
    }
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }
  },

  // Restorative Recovery Mechanic: Autopilot / Safe Dock
  triggerSafeDock: function () {
    if (this.safeDockActive || this.state !== 'playing') return;

    this.safeDockActive = true;
    this.safeDockTimeRemaining = 12.0;

    // Mode Overlap Protection
    if (this.familiarActive) {
      this.familiarActive = false;
      this.familiarTimeRemaining = 0;
      this.ui.hideFamiliarBanner();
    }
    if (this.shieldWaveActive) {
      this.shieldWaveActive = false;
      this.cockpitFx.setShieldWaveVisible(false);
      this.ui.hideShieldWaveBanner();
    }
    this.ui.hideUpgradeToast();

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

    this.ui.showSafeDockBanner();
    this.cockpitFx.setSafeDockShieldVisible(true);
    if (this.corridorRails) this.corridorRails.setSafeDock(true);
    if (this.vrHud) {
      this.vrHud.clearTransientAlert();
      this.vrHud.setPeripheralGlow(0);
    }
    this.sound.playSafeDock();
    this.updateHud();
  },

  endSafeDock: function () {
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.ship.setAutopilot(false);
    this.neuro.recoverFromSafeDock();

    this.ui.hideSafeDockBanner();
    this.cockpitFx.setSafeDockShieldVisible(false);
    if (this.corridorRails) this.corridorRails.setSafeDock(false);

    if (this.distractors) {
      this.distractors.suppressSafeDock(false);
    }

    this.setState('playing');
    this.updateHud();
  },

  // Impulse Control Reward Mechanic: Shield Wave
  triggerShieldWave: function () {
    if (this.safeDockActive || this.state !== 'playing' || this.shieldWaveActive) return;

    this.shieldWaveActive = true;
    this.shieldWaveAnimTime = 0;

    this.asteroids.clearAllInFront();

    if (this.distractors && this.distractors.triggerShieldWaveClear) {
      this.distractors.triggerShieldWaveClear();
    }
    this.neuro.onShieldWaveDischarged();

    this.addProgress(this.neuro.getShieldWaveProgressBoost());
    this.sound.playShieldWave();
    this.ui.showShieldWaveBanner();
    this.cockpitFx.setShieldWaveVisible(true);
    if (this.vrHud && this.vrHud.visible) {
      this.vrHud.showTransientAlert('SHIELD WAVE DISCHARGED! +15% PROGRESS', '#4ef2ff', 2600);
    }
    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.45, 95);
    }
  },

  onEnterVR: function () {
    const isAndroidPhone = !!(this.ui && this.ui.isAndroid);
    const effectiveView = isAndroidPhone ? 'third-person' : this.selectedVrView;
    this.ship.setVRViewMode(effectiveView);
    this.ship.setVRMode(true);
    const bounds = this.ship.getPlayableBounds();
    if (this.corridorRails) this.corridorRails.setBounds(bounds);
    if (this.distractors && this.distractors.setSurround360) {
      this.distractors.setSurround360(true, bounds);
    }
    if (this.cockpitFx && this.cockpitFx.setVRViewMode) {
      this.cockpitFx.setVRViewMode(effectiveView, this.selectedShip);
      this.cockpitFx.setVRMode(true, this.selectedShip);
    }
    if (this.ui && this.ui.setVREnterState) {
      this.ui.setVREnterState(true);
    }
    if (this.ui && this.ui.setAndroidVRState) {
      this.ui.setAndroidVRState(true);
    }
    if (this.xrInput && typeof this.xrInput.setMenuPointerActive === 'function') {
      this.xrInput.setMenuPointerActive(this.state !== 'playing' && !isAndroidPhone);
    }
    if (this.vrHud) {
      if (this.vrHud.setPeripheralBarsAllowed) {
        this.vrHud.setPeripheralBarsAllowed(effectiveView !== 'first-person');
      }
      if (this.vrHud.setWindshieldFogAllowed) {
        this.vrHud.setWindshieldFogAllowed(effectiveView === 'first-person');
      }
      this.vrHud.setVisible(true);
      this.updateHud();
    }
  },

  onExitVR: function () {
    this.ship.setVRMode(false);
    this.ship.setVariant(this.selectedShip);
    const bounds = this.ship.getPlayableBounds();
    if (this.corridorRails) this.corridorRails.setBounds(bounds);
    if (this.cockpitFx && this.cockpitFx.setVRMode) {
      this.cockpitFx.setVRMode(false, this.selectedShip);
    }
    if (this.ui && this.ui.setVREnterState) {
      this.ui.setVREnterState(false);
    }
    if (this.ui && this.ui.setAndroidVRState) {
      this.ui.setAndroidVRState(false);
    }
    this.syncAndroid360State();
    if (this.vrHud) {
      this.vrHud.setVisible(false);
    }
    if (this.xrInput) {
      if (typeof this.xrInput.setMenuPointerActive === 'function') {
        this.xrInput.setMenuPointerActive(false);
      }
      this.xrInput.resetAxes();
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

  // Mid-Session Gift Selection (awarded every 4 level upgrades)
  awardMidSessionGift: function () {
    const unearned = [];
    if (!this.shipUpgrades.wings) unearned.push('wings');
    if (!this.shipUpgrades.engine) unearned.push('engine');
    if (!this.shipUpgrades.shield) unearned.push('shield');
    if (!this.shipUpgrades.pet) unearned.push('pet');

    if (unearned.length === 0) {
      this.points += 250;
      this.showUpgradeToast('MAX UPGRADES ACTIVE', '+250 Bonus Neuro Points Surge Awarded!');
      return;
    }

    const chosen = unearned[Math.floor(Math.random() * unearned.length)];
    this.shipUpgrades[chosen] = true;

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

    this.sound.playUpgrade();
    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.35, 75);
    }
    this.updateHud();
  },

  showUpgradeToast: function (titleText, descText) {
    this.ui.showUpgradeToast(titleText, descText, this.safeDockActive);
    if (!this.safeDockActive && this.vrHud && this.vrHud.visible) {
      this.vrHud.showTransientAlert(`UPGRADE: ${titleText}`, '#4df8be', 2800);
    }
  },

  levelUp: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    if (this.level >= this.maxLevel) {
      this.progress = 100;
      return;
    }
    this.level++;
    this.levelUpgradesCount++;
    this.progress = Math.max(0, this.progress - 100);
    this.sound.playLevelUp();

    if (this.levelUpgradesCount % this.levelsPerGift === 0) {
      this.awardMidSessionGift();
    } else if (this.level === 20) {
      this.points += 300;
      this.showUpgradeToast('NEURAL VANGUARD TIER (LVL 20)', '+300 Neuro Focus Surge Awarded!');
    } else if (this.level === this.maxLevel) {
      this.points += 500;
      this.showUpgradeToast('COSMIC MASTER REACHED (LVL 24)', '+500 Peak Mastery Bonus Awarded!');
    }
  },

  onHit: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    if (this.elapsed - this.lastImpact < 0.65) return;

    this.lastImpact = this.elapsed;
    this.hits++;
    this.sound.playImpact();
    this.ui.triggerImpactFlash();
    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.70, 120);
    }

    // Check if fatigue or consecutive hits trigger Safe Dock
    const shouldSafeDock = this.neuro.registerCollision(this.elapsed);
    if (shouldSafeDock && this.hits < 3) {
      this.triggerSafeDock('Fatigue overload / consecutive impacts');
      return;
    }

    if (this.hits >= 3) {
      this.setState('gameover');
      this.ui.showOverlay({
        title: 'Mission Complete',
        description: `Completed flight with ${this.passed} asteroids avoided, reaching Level ${this.level} and earning ${this.points.toLocaleString()} neuro points. Select a configuration or press R to launch again.`,
        buttonText: 'LAUNCH NEW MISSION'
      });
    }
    this.updateHud();
  },

  onAvoided: function () {
    if (this.state !== 'playing' || this.safeDockActive || this.isHitFrozen() || this.isStationary) return;
    this.passed++;

    const reward = this.neuro.evaluateAvoidanceReward();
    this.points += reward.points;
    this.addProgress(reward.progressAmount * this.levelProgressScale);
    this.sound.playAvoid(reward.multiplier);
  },

  updateHud: function () {
    const hudData = {
      state: this.state,
      passed: this.passed,
      hits: this.hits,
      elapsed: this.elapsed,
      points: this.points,
      level: this.level,
      maxLevel: this.maxLevel,
      progress: this.progress,
      is2xMultiplier: this.neuro.getRewardMultiplier() >= 2.0,
      safeDockActive: this.safeDockActive,
      familiarActive: this.familiarActive,
      familiarTimeRemaining: this.familiarTimeRemaining,
      safeDockTimeRemaining: this.safeDockTimeRemaining,
      shipUpgrades: this.shipUpgrades,
      selectedShip: this.selectedShip,
      selectedSpace: this.selectedSpace,
      selectedPet: this.selectedPet,
      selectedVrView: this.selectedVrView,
      headTiltAssist: !!(this.ship && this.ship.headTiltAssist),
      eegSourceMode: this.neuro && this.neuro.acquisition ? this.neuro.acquisition.sourceMode : 'simulator',
      neuroValues: this.neuro ? this.neuro.values : null
    };
    this.ui.syncHudState(hudData);
    if (this.vrHud && this.vrHud.visible) {
      this.vrHud.syncHudState(hudData);
    }
  },

  tick: function (time, deltaMs) {
    if (this.state !== 'playing' || !deltaMs) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;

    // 1. Acquire Signals & Compute All Neurofeedback Directives
    const directives = this.neuro.step(dt, {
      safeDockActive: this.safeDockActive,
      gettingFamiliar: this.familiarActive
    });

    // Continuous progress trickling (inactive in warmup, safe dock, 0.4s hit freeze, or stationary idle)
    if (!this.safeDockActive && !this.familiarActive && !this.isHitFrozen() && !this.isStationary) {
      this.addProgress(dt * directives.progression.continuousProgressRate * this.levelProgressScale);
    }

    // Check if fatigue crossed critical threshold
    if (directives.triggerSafeDock && !this.safeDockActive) {
      this.triggerSafeDock('Judge Fatigue Override');
    }

    // 2. Apply Flight Kinematics Directives to 3D Ship
    this.ship.update(dt, directives.flight);

    // 3. Anti-Idling & Stationary Detection
    const shipPos = this.ship.ship.position;
    const distMoved = Math.hypot(shipPos.x - this.lastShipX, shipPos.y - this.lastShipY);
    const hasMoveInput = this.ship.isMovingInputActive();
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

    // 4. Apply Visual Directives (Cockpit Fog, Peripheral VR Visor Glow & Engine Plasma Focus State)
    this.ui.setCockpitFog(directives.visuals.cockpitFogOpacity);
    if (this.vrHud && this.vrHud.visible) {
      this.vrHud.setWindshieldFog(directives.visuals.cockpitFogOpacity);
      const visorNoise = (!this.safeDockActive && !this.familiarActive)
        ? directives.distractors.noiseOpacity
        : 0;
      this.vrHud.setPeripheralGlow(visorNoise);
    }
    this.cockpitFx.updateEnginePlasma(
      this.elapsed,
      this.selectedShip,
      directives.visuals.isHighFocus,
      this.shipUpgrades.engine
    );

    // 5. Getting Familiar Warmup Timer & Countdown
    if (this.familiarActive) {
      this.familiarTimeRemaining -= dt;
      this.ui.updateFamiliarCountdown(this.familiarTimeRemaining);
      if (this.familiarTimeRemaining <= 0) {
        this.endGettingFamiliar();
      }
    }

    // 6. Safe Dock Timer & 3D Shield Animation
    if (this.safeDockActive) {
      this.safeDockTimeRemaining -= dt;
      this.ui.updateSafeDockTimer(this.safeDockTimeRemaining);
      if (this.safeDockTimeRemaining <= 0) {
        this.endSafeDock();
      }
      this.cockpitFx.updateSafeDockShieldRotation(dt);
    }

    // 7. Environmental Distractors & Impulse Control Evaluation
    if (!this.safeDockActive && !this.familiarActive) {
      this.distractors.updateWithDirectives(dt, directives.distractors);
      const hasActiveDistractors = this.distractors.distractors.length > 0;
      if (this.neuro.stepImpulseControl(dt, hasActiveDistractors, {
        safeDockActive: this.safeDockActive,
        gettingFamiliar: this.familiarActive
      })) {
        this.triggerShieldWave();
      }
    }

    // 8. Shield Wave 3D Ripple Animation
    if (this.shieldWaveActive) {
      this.shieldWaveAnimTime += dt;
      this.shieldWaveActive = this.cockpitFx.updateShieldWaveRipple(
        this.shieldWaveAnimTime,
        this.ship.ship.position
      );
    }

    // 9. Asteroid Field with Workload-Mapped Modifiers, Level Severity Ramp & Active Bounds
    const activeBounds = this.ship.getPlayableBounds();
    const obstacleMods = {
      ...directives.obstacles,
      level: this.level,
      bounds: activeBounds,
      safeDock: this.safeDockActive,
      gettingFamiliar: this.familiarActive,
      isStationary: this.isStationary,
      stationaryDuration: this.stationaryDuration
    };
    if (!this.familiarActive) {
      this.asteroids.update(
        dt,
        this.ship.ship.position,
        () => this.onHit(),
        () => this.onAvoided(),
        obstacleMods
      );
    }

    // 10. 3D Cosmic Environment, Guided Corridor Rails & Companion Animations
    this.environment.update(dt);
    if (this.corridorRails) {
      const lvlProfile = this.asteroids.getLevelSeverityProfile
        ? this.asteroids.getLevelSeverityProfile(this.level)
        : { speedMult: 1.0 };
      this.corridorRails.update(
        dt,
        this.asteroids.baseTravelSpeed * ((directives.obstacles && directives.obstacles.speedScale) || 1.0) * lvlProfile.speedMult
      );
    }
    this.cockpitFx.updateCompanions(dt, this.elapsed);
    if (this.cockpitFx.updatePilotYoke) {
      this.cockpitFx.updatePilotYoke(this.ship.ship.rotation.z, this.ship.ship.rotation.x);
    }

    this.updateHud();
  },

  remove: function () {
    window.removeEventListener('keydown', this.onKeys, true);
    if (this.vrHud) this.vrHud.destroy();
    if (this.xrInput) this.xrInput.destroy();
    if (this.platform) this.platform.destroy();
    this.ui.destroy();
    this.ship.destroy();
    if (this.corridorRails) this.corridorRails.destroy();
    this.asteroids.destroy();
    this.environment.destroy();
    this.distractors.destroy();
    this.neuro.destroy();
  }
});
