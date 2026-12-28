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
      onBButtonAction: () => {
        if (this.state === 'ready') {
          const nextCalib = this.calibrationMode === 'eeg' ? 'standard' : 'eeg';
          this.applyCalibrationModeSelection(nextCalib);
          return;
        }
        this.togglePause();
      },
      onRestartAction: () => {
        this.sound.init();
        this.sound.resume();
        this.startFresh();
      },
      onNeuroPreset: (presetName) => this.applyControllerNeuroPreset(presetName),
      onMenuAction: (actionStr) => this.handleVrMenuAction(actionStr),
      onHandLeftQuickPinch: () => {
        this.sound.init();
        this.sound.resume();
        if (this.familiarActive) {
          this.skipGettingFamiliar();
        } else if (this.state === 'playing' || this.state === 'paused') {
          this.togglePause();
        }
      },
      onInputModeChanged: (activeMode) => {
        if (this.vrHud && this.vrHud.visible) {
          const msg = activeMode === 'hands'
            ? 'HAND GESTURES ACTIVE · R-PINCH+MOVE STEER · PINCH MENU · L-PINCH PAUSE'
            : 'TOUCH PLUS CONTROLLERS ACTIVE';
          this.vrHud.showTransientAlert(msg, activeMode === 'hands' ? '#4df8be' : '#55ecff', 2800);
        }
        if (this.state && this.passed !== undefined) {
          this.updateHud();
        }
      }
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

    // 1.5. Game Workflow & Pacing Settings (Default: Relaxed Default; includes Classic Tempo preset)
    this.workflow = window.WorkflowSettings ? new window.WorkflowSettings() : null;
    this.workflowSettings = this.workflow ? this.workflow.get() : {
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
    };

    // 2. EEG / Neurofeedback Subsystem (Signal Acquisition + Mapping Effects + Judge Panel)
    this.neuro = new window.NeurofeedbackSimulator();
    this.judgeShortcutsEnabled = this.neuro.isShortcutsEnabled();
    this.toggleJudgeShortcuts = this.neuro.panel.toggleJudgeShortcuts;

    this.neuro.onShortcutsToggled = (enabled) => {
      this.judgeShortcutsEnabled = !!enabled;
    };
    this.neuro.onPresetApplied = (presetName) => this.handlePresetApplied(presetName);
    this.neuro.onResetApplied = () => this.handleResetApplied();
    this.neuro.onLiveStatus = () => {
      this.updateFlightButton();
      this.updateEegUi();
      if (this.state && this.passed !== undefined) {
        this.updateHud();
      }
    };
    this.neuro.onLiveConnected = () => {
      if (this.state === 'ready' && this.calibrationMode !== 'eeg') {
        this.applyCalibrationModeSelection('eeg');
      }
      this.updateEegUi();
    };
    this.neuro.onModeChanged = (mode) => this.handleNeuroModeChanged(mode);
    this.neuro.onEegSample = (sample) => this.handleEmotivSampleMeta(sample);

    // 2.5. Unified Auto-Detect EEG Connector (Muse 2 + Emotiv), Emotiv WS Bridge, 80-col CSV Telemetry & Load Benchmark
    this.csvRecToggleBtn = document.getElementById('csv-rec-toggle');
    this.telemetry = window.GameTelemetryRecorder
      ? new window.GameTelemetryRecorder(this.csvRecToggleBtn, 0.125)
      : null;

    this.eegFloatingBadge = document.getElementById('eeg-floating-badge');
    this.eegLiveToggle = document.getElementById('eeg-live-panel-toggle');
    this.eegWsUrlInput = document.getElementById('eeg-ws-url');
    this.eegConnectBtn = document.getElementById('eeg-connect-btn');
    this.eegCalBtn = document.getElementById('eeg-cal-btn');
    this.eegConnState = document.getElementById('eeg-conn-state');
    this.eegMetaLine = document.getElementById('eeg-meta-line');
    this._wasEegCalibrating = false;
    this.eegBridge = window.EmotivBridgeClient
      ? new window.EmotivBridgeClient({
          url: (this.eegWsUrlInput && this.eegWsUrlInput.value) ? this.eegWsUrlInput.value : 'ws://127.0.0.1:8765',
          onSample: (sample) => this.handleEegSample(sample),
          onStatusChange: (status, detail) => this.handleEegStatus(status, detail)
        })
      : null;
    this.eegConnector = window.UnifiedEegConnector
      ? new window.UnifiedEegConnector(this.neuro, this.eegBridge)
      : null;
    this.neuro.eegConnector = this.eegConnector;

    this.loadBench = {
      active: false,
      order: 'E->H',
      queue: [],
      phase: '',
      timeRemaining: 0,
      intervalId: null,
      lastTickMs: 0,
      stats: { easyHits: 0, hardHits: 0, easyPassed: 0, hardPassed: 0, rateEasy: '', rateHard: '' },
      startedAutoRec: false
    };
    this.loadBenchBanner = document.getElementById('load-bench-banner');
    this.loadBenchPhaseEl = document.getElementById('load-bench-phase');
    this.loadBenchTimerEl = document.getElementById('load-bench-timer');
    this.loadBenchSubEl = document.getElementById('load-bench-sub');
    this.loadBenchCrosshair = document.getElementById('load-bench-crosshair');
    this.loadBenchRating = document.getElementById('load-bench-rating');
    this.loadBenchCancelBtn = document.getElementById('load-bench-cancel');
    this.loadBenchOrderPanel = document.getElementById('load-bench-order-panel');
    this.loadBenchStartPanel = document.getElementById('load-bench-start-panel');

    // 3. Pre-Flight & Gameplay Configuration
    this.selectedShip = '1';
    this.selectedSpace = 'deep-cosmos';
    this.selectedPet = 'cat';
    this.selectedVrView = 'first-person';
    this.calibrationMode = 'standard';
    this.calibrationElapsed = 0;
    this.eegCalibrationComplete = false;
    this.showVrNeuroPanel = true;
    this.vrNeuroPanelExpanded = false;
    this.shipUpgrades = { wings: false, engine: false, shield: false, pet: false };

    // 4. 2D HUD & UI Overlay Controller
    this.ui = new window.GameHudUI({
      onStart: () => {
        this.sound.init();
        this.sound.resume();
        this.startOrResume();
      },
      onRestart: () => {
        this.sound.init();
        this.sound.resume();
        this.startFresh();
      },
      onGoToMenu: () => {
        this.sound.init();
        this.sound.resume();
        this.goToMainMenu();
      },
      onApplyWorkflowPreset: (presetId) => this.applyWorkflowPreset(presetId),
      onUpdateWorkflowSettings: (patch) => this.updateWorkflowSettings(patch),
      onResetWorkflowSettings: () => this.resetWorkflowSettings(),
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
      onSelectCalibration: (mode) => {
        this.applyCalibrationModeSelection(mode);
      },
      onToggleVrNeuroPanel: (enabled) => {
        this.setShowVrNeuroPanel(enabled);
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
    this.pendingAutoShieldWave = false;
    this.focusedDodgeStreak = 0;
    this.shieldDodgeStreakTarget = Number(this.workflowSettings.shieldDodgeStreak ?? 10);
    this.recoveryGraceRemaining = 0;
    this.sustainedFatigueTimer = 0;
    this.recentHitTimes = [];
    this.lastSafeDockTime = -1000;
    this.lastShieldWaveTime = -1000;
    this.lastMajorEventTime = -1000;

    // Cumulative Progression & Gift Milestone Spacing (Every 4 level upgrades up to Level 24)
    this.level = 1;
    this.maxLevel = 24;
    this.missionCompleted = false;
    this.maxHullHits = Number(this.workflowSettings.maxHullHits ?? 5);
    this.progress = 0;
    this.levelProgressScale = Number(this.workflowSettings.progressPaceScale ?? 0.40);
    this.levelsPerGift = 4;
    this.levelUpgradesCount = 0;

    // Fair Play: 0.4s Hit Freeze & Anti-Idling Stationary Tracking
    this.hitFreezeDuration = 0.4;
    this.stationaryDuration = 0;
    this.isStationary = false;
    this.lastShipX = 0;
    this.lastShipY = 0;

    // Getting Familiar Warmup Phase
    this.familiarDuration = Number(this.workflowSettings.familiarDurationSec ?? 8.0);
    this.familiarTimeRemaining = 0;
    this.familiarActive = false;

    // Global Keyboard Router (Flight Lifecycle Keys + Delegated Judge Shortcuts)
    this.onKeys = (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const code = event.code || this.fallbackCode(event.key);
      const labels = {
        KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D',
        ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
        KeyP: 'P', KeyR: 'R', KeyK: 'K'
      };
      if (labels[code]) {
        this.ui.setLastKey(labels[code]);
        if (this.telemetry && this.state === 'playing') {
          this.telemetry.recordEvent(this.getTelemetrySnapshot(), 'KEY_PRESS', labels[code]);
        }
      }

      if (code === 'Escape' && this.loadBench && this.loadBench.active) {
        if (event.preventDefault) event.preventDefault();
        this.cancelLoadBenchmark('Cancelled by Escape');
        return;
      }
      if (this.loadBench && this.loadBench.active &&
          (this.loadBench.phase === 'LOAD_RATE_EASY' || this.loadBench.phase === 'LOAD_RATE_HARD')) {
        const digitMatch = /^Digit([1-9])$/.exec(code || '');
        if (digitMatch) {
          if (event.preventDefault) event.preventDefault();
          this.submitLoadRating(Number(digitMatch[1]));
          return;
        }
      }

      if (code === 'KeyR') {
        if (event.preventDefault) event.preventDefault();
        this.startFresh();
      } else if (code === 'KeyP') {
        if (event.preventDefault) event.preventDefault();
        this.togglePause();
      } else if (code === 'KeyK' && this.state === 'ready') {
        if (event.preventDefault) event.preventDefault();
        const nextMode = this.calibrationMode === 'eeg' ? 'standard' : 'eeg';
        this.applyCalibrationModeSelection(nextMode);
        return;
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
          vrView: this.selectedVrView,
          calibration: this.calibrationMode
        });
      }
    }

    // Apply initial selection to 3D preview & initialize session
    this.ship.setVariant(this.selectedShip);
    this.environment.setTheme(this.selectedSpace);
    this.updatePetVisibility();
    this.applyVrViewSelection(this.selectedVrView);
    this.reset();
    this.applyWorkflowSettings();
    if (this.ui && typeof this.ui.syncVrNeuroPanelToggle === 'function') {
      this.ui.syncVrNeuroPanelToggle(this.showVrNeuroPanel);
    }

    this.onCsvRecClick = () => {
      this.sound.init();
      this.sound.resume();
      if (this.telemetry) {
        this.telemetry.toggle(this.getTelemetrySnapshot());
      }
      if (this.csvRecToggleBtn && this.csvRecToggleBtn.blur) {
        this.csvRecToggleBtn.blur();
      }
    };
    if (this.csvRecToggleBtn) {
      this.csvRecToggleBtn.addEventListener('click', this.onCsvRecClick);
    }
    this.setupEmotivPanelControls();
    this.setupLoadBenchControls();
  },

  setupEmotivPanelControls: function () {
    if (this.eegLiveToggle) {
      this.eegLiveToggle.addEventListener('change', (e) => {
        const enable = !!(e && e.target ? e.target.checked : this.eegLiveToggle.checked);
        if (enable) {
          this.neuro.setMode('eeg');
          if (this.eegBridge && !this.eegBridge.isConnected()) {
            const url = this.eegWsUrlInput && this.eegWsUrlInput.value ? this.eegWsUrlInput.value.trim() : 'ws://127.0.0.1:8765';
            if (this.eegConnector) {
              this.eegConnector.connect(url);
            } else {
              this.eegBridge.connect(url);
            }
          }
        } else {
          this.neuro.setMode('sim');
        }
        this.updateEegUi();
      });
    }
    if (this.eegConnectBtn) {
      this.eegConnectBtn.addEventListener('click', () => {
        if (!this.eegBridge) return;
        const wsActive = this.eegBridge.isConnected() || this.eegBridge.status === 'connecting';
        if (wsActive) {
          if (this.eegConnector && this.eegConnector.activeDevice === 'emotiv-ws') {
            this.eegConnector.stop('Emotiv WebSocket disconnected.');
          } else {
            this.eegBridge.disconnect();
          }
        } else {
          const url = this.eegWsUrlInput && this.eegWsUrlInput.value ? this.eegWsUrlInput.value.trim() : 'ws://127.0.0.1:8765';
          if (this.eegConnector) {
            this.eegConnector.connect(url);
          } else {
            this.eegBridge.connect(url);
          }
        }
        if (this.eegConnectBtn.blur) this.eegConnectBtn.blur();
      });
    }
    if (this.eegCalBtn) {
      this.eegCalBtn.addEventListener('click', () => {
        let started = false;
        if (this.eegConnector && (this.eegConnector.activeDevice === 'emotiv' || this.eegConnector.activeDevice === 'emotiv-ws')) {
          this.eegConnector.requestCalibration();
          started = true;
        } else if (this.eegBridge && this.eegBridge.requestCalibration()) {
          started = true;
        }
        if (started) {
          this.logTelemetryEvent('EEG_CAL_START', '20s resting calibration');
          this.sendActiveEegEvent('EEG_CAL_START', '20s');
        }
        if (this.eegCalBtn.blur) this.eegCalBtn.blur();
      });
    }
    this.updateEegUi();
  },

  sendActiveEegEvent: function (eventType, detail = '') {
    if (this.eegConnector && (this.eegConnector.activeDevice === 'emotiv' || this.eegConnector.activeDevice === 'emotiv-ws')) {
      return this.eegConnector.sendGameEvent(eventType, detail);
    }
    if (this.eegBridge) {
      return this.eegBridge.sendGameEvent(eventType, detail);
    }
    return false;
  },

  handleNeuroModeChanged: function (mode) {
    const isLive = mode === 'eeg';
    if (this.eegLiveToggle) this.eegLiveToggle.checked = isLive;
    this.logTelemetryEvent('EEG_MODE', isLive ? 'EEG_LIVE' : 'SIM');
    this.updateEegUi();
  },

  handleEegStatus: function (status, detail) {
    if (this.eegConnector && this.eegConnector.activeDevice === 'emotiv-ws') {
      if (status === 'connected') this.eegConnector.emotivStatus = 'waiting';
      else if (status === 'connecting') this.eegConnector.emotivStatus = 'connecting';
      else if (status === 'stale') this.eegConnector.emotivStatus = 'server_lost';
      else if (status === 'error') this.eegConnector.emotivStatus = 'error';
      else if (status === 'disconnected') this.eegConnector.emotivStatus = 'disconnected';
    }
    if (status === 'connected') this.logTelemetryEvent('EEG_CONNECTED', detail || '');
    else if (status === 'disconnected') this.logTelemetryEvent('EEG_DISCONNECTED', detail || '');
    else if (status === 'stale') this.logTelemetryEvent('EEG_STALE', detail || '');
    else if (status === 'error') this.logTelemetryEvent('EEG_ERROR', detail || '');
    this.updateEegUi();
  },

  handleEmotivSampleMeta: function (sample) {
    if (!sample) return;
    if (this._wasEegCalibrating && !sample.is_calibrating && sample.calibrated) {
      this.logTelemetryEvent('EEG_CAL_DONE', `base=${sample.baseline_source || ''}`);
    }
    this._wasEegCalibrating = !!sample.is_calibrating;
    if (this.telemetry && this.telemetry.isRecording && this.state !== 'playing') {
      this.telemetry.recordTick(this.getTelemetrySnapshot());
    }
  },

  handleEegSample: function (sample) {
    if (this.eegConnector && this.eegConnector.activeDevice === 'emotiv-ws') {
      this.eegConnector.handleEmotivSample(sample, false);
    } else {
      this.neuro.applyEegSample(sample);
    }
    this.handleEmotivSampleMeta(sample);
    this.updateEegUi(sample);
  },

  updateEegUi: function (sample = null) {
    const conn = this.eegConnector;
    const isEmotivHttp = !!(conn && conn.activeDevice === 'emotiv');
    const isMuse = !!(this.neuro && this.neuro.live && this.neuro.live.active);
    const s = sample || (this.neuro ? this.neuro.getLatestEeg() : null);
    const mode = this.neuro ? this.neuro.getMode() : 'sim';
    const wsStatus = this.eegBridge ? this.eegBridge.status : 'disconnected';
    const wsConnected = this.eegBridge ? this.eegBridge.isConnected() : false;
    const anyEmotivConnected = isEmotivHttp || wsConnected;

    if (this.eegConnectBtn) {
      this.eegConnectBtn.textContent = wsConnected || wsStatus === 'connecting' ? 'DISCONNECT' : 'CONNECT';
    }
    if (this.eegCalBtn) {
      this.eegCalBtn.disabled = !anyEmotivConnected;
    }

    if (this.eegConnState && this.eegConnState.classList) {
      this.eegConnState.classList.remove('connected', 'warn', 'error');
      if (isEmotivHttp) {
        this.eegConnState.textContent = conn.emotivStatus === 'ready' ? 'EMOTIV HTTP' : (conn.emotivStatus || 'WAITING').toUpperCase();
        this.eegConnState.classList.add(conn.emotivStatus === 'ready' ? 'connected' : 'warn');
      } else if (wsStatus === 'connected') {
        this.eegConnState.textContent = mode === 'eeg' ? 'EEG LIVE' : 'EEG READY (SIM)';
        this.eegConnState.classList.add('connected');
      } else if (wsStatus === 'stale') {
        this.eegConnState.textContent = 'STALE >2s';
        this.eegConnState.classList.add('warn');
      } else if (wsStatus === 'connecting') {
        this.eegConnState.textContent = 'CONNECTING…';
        this.eegConnState.classList.add('warn');
      } else if (wsStatus === 'error') {
        this.eegConnState.textContent = 'WS ERROR';
        this.eegConnState.classList.add('error');
      } else {
        this.eegConnState.textContent = mode === 'eeg' ? 'WAIT BRIDGE' : 'SIMULATOR';
        if (mode === 'eeg') this.eegConnState.classList.add('warn');
      }
    }

    if (this.eegMetaLine) {
      if (s && anyEmotivConnected) {
        const hz = isEmotivHttp
          ? (conn.packetRateHz || 0).toFixed(1)
          : (this.eegBridge ? this.eegBridge.packetRateHz.toFixed(1) : '0.0');
        const art = s.is_calibrating ? `CAL ${Math.round(s.cal_progress || 0)}%` : (s.artifact_status || 'CLEAN');
        const base = s.baseline_source || 'NONE';
        const pzA = s.metrics && typeof s.metrics.pz_alpha === 'number' ? s.metrics.pz_alpha.toFixed(2) : '—';
        this.eegMetaLine.textContent = `${art} | Base: ${base} | ${hz} Hz | Pz α:${pzA}`;
      } else if (wsStatus === 'error' && this.eegBridge && this.eegBridge.lastError) {
        this.eegMetaLine.textContent = `Error: ${this.eegBridge.lastError}`;
      } else {
        this.eegMetaLine.textContent = 'Signal: — | Base: NONE | 0.0 Hz';
      }
    }

    if (this.eegFloatingBadge && this.eegFloatingBadge.classList) {
      this.eegFloatingBadge.classList.remove('live-clean', 'live-warn', 'live-err');
      if (isMuse) {
        const live = this.neuro.live;
        if (live.ready) {
          this.eegFloatingBadge.textContent = 'MUSE 2: LIVE';
          this.eegFloatingBadge.classList.add('live-clean');
        } else {
          this.eegFloatingBadge.textContent = `MUSE 2: ${live.baselineWindows || 0}/${live.baselineTarget || 60}`;
          this.eegFloatingBadge.classList.add('live-warn');
        }
      } else if (mode === 'eeg' && anyEmotivConnected && s) {
        if (s.is_calibrating) {
          this.eegFloatingBadge.textContent = `EEG: CAL ${Math.round(s.cal_progress || 0)}%`;
          this.eegFloatingBadge.classList.add('live-warn');
        } else if (s.pz_is_frozen) {
          this.eegFloatingBadge.textContent = `EEG: ${s.pz_artifact_status || 'PZ FROZEN'}`;
          this.eegFloatingBadge.classList.add('live-warn');
        } else if (s.artifact_status && s.artifact_status !== 'CLEAN') {
          const shortAf = s.artifact_status.includes('BLINK') ? 'AF BLINK' : s.artifact_status;
          this.eegFloatingBadge.textContent = `EEG: Pz OK (${shortAf})`;
          this.eegFloatingBadge.classList.add('live-clean');
        } else {
          this.eegFloatingBadge.textContent = `EEG: CLEAN (${s.baseline_source === 'NONE' ? 'UNCAL' : 'CAL'})`;
          this.eegFloatingBadge.classList.add('live-clean');
        }
      } else if (isEmotivHttp) {
        this.eegFloatingBadge.textContent = conn.emotivStatus === 'error' ? 'EEG: ERROR' : 'EEG: WAIT EMOTIV';
        this.eegFloatingBadge.classList.add(conn.emotivStatus === 'error' ? 'live-err' : 'live-warn');
      } else if (wsStatus === 'stale' || (mode === 'eeg' && !anyEmotivConnected)) {
        this.eegFloatingBadge.textContent = wsStatus === 'stale' ? 'EEG: STALE' : 'EEG: WAIT WS';
        this.eegFloatingBadge.classList.add('live-warn');
      } else if (wsStatus === 'error') {
        this.eegFloatingBadge.textContent = 'EEG: ERROR';
        this.eegFloatingBadge.classList.add('live-err');
      } else if (wsConnected) {
        this.eegFloatingBadge.textContent = 'EEG: READY (SIM)';
        this.eegFloatingBadge.classList.add('live-clean');
      } else {
        this.eegFloatingBadge.textContent = 'EEG: SIM';
      }
    }
  },

  setupLoadBenchControls: function () {
    if (this.loadBenchOrderPanel) {
      this.loadBenchOrderPanel.addEventListener('change', (e) => {
        const val = e && e.target ? e.target.value : this.loadBenchOrderPanel.value;
        this.loadBench.order = val === 'H->E' ? 'H->E' : 'E->H';
      });
    }
    if (this.loadBenchStartPanel) {
      this.loadBenchStartPanel.addEventListener('click', () => {
        this.sound.init();
        this.sound.resume();
        this.startLoadBenchmark(this.loadBench.order);
      });
    }
    if (this.loadBenchCancelBtn) {
      this.loadBenchCancelBtn.addEventListener('click', () => this.cancelLoadBenchmark('Cancelled by button'));
    }
    const rateBtns = document.querySelectorAll ? document.querySelectorAll('.load-rate-btn') : [];
    rateBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = Number(btn.dataset ? btn.dataset.score : 0);
        if (sc >= 1 && sc <= 9) this.submitLoadRating(sc);
      });
    });
  },

  startLoadBenchmark: function (order = 'E->H') {
    this.stopLoadBenchTimer();
    const ord = order === 'H->E' ? 'H->E' : 'E->H';
    const first = ord === 'E->H'
      ? { phase: 'LOAD_EASY', dur: 45, kind: 'play' }
      : { phase: 'LOAD_HARD', dur: 45, kind: 'play' };
    const firstRate = ord === 'E->H'
      ? { phase: 'LOAD_RATE_EASY', dur: 10, kind: 'rate' }
      : { phase: 'LOAD_RATE_HARD', dur: 10, kind: 'rate' };
    const second = ord === 'E->H'
      ? { phase: 'LOAD_HARD', dur: 45, kind: 'play' }
      : { phase: 'LOAD_EASY', dur: 45, kind: 'play' };
    const secondRate = ord === 'E->H'
      ? { phase: 'LOAD_RATE_HARD', dur: 10, kind: 'rate' }
      : { phase: 'LOAD_RATE_EASY', dur: 10, kind: 'rate' };

    this.reset();
    this.familiarActive = false;
    this.ui.hideFamiliarBanner();
    this.ui.hideOverlay();
    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }

    this.loadBench.active = true;
    this.loadBench.order = ord;
    this.loadBench.queue = [
      { phase: 'LOAD_REST_1', dur: 20, kind: 'rest' },
      first,
      firstRate,
      second,
      secondRate,
      { phase: 'LOAD_REST_2', dur: 20, kind: 'rest' }
    ];
    this.loadBench.stats = { easyHits: 0, hardHits: 0, easyPassed: 0, hardPassed: 0, rateEasy: '', rateHard: '' };
    this.loadBench.startedAutoRec = false;

    if (this.telemetry && !this.telemetry.isRecording) {
      this.telemetry.start(this.getTelemetrySnapshot());
      this.loadBench.startedAutoRec = true;
    }

    const startDetail = `order=${ord}|mode=${this.neuro.getMode() === 'eeg' ? 'EEG_LIVE' : 'SIM'}`;
    this.logTelemetryEvent('LOAD_BENCH_START', startDetail);
    this.sendActiveEegEvent('LOAD_BENCH_START', startDetail);

    this.loadBench.lastTickMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    this.loadBench.intervalId = setInterval(() => this.tickLoadBenchTimer(), 100);
    this.advanceLoadBenchPhase();
  },

  stopLoadBenchTimer: function () {
    if (this.loadBench && this.loadBench.intervalId) {
      clearInterval(this.loadBench.intervalId);
      this.loadBench.intervalId = null;
    }
  },

  advanceLoadBenchPhase: function () {
    if (!this.loadBench.active) return;
    if (this.loadBench.queue.length === 0) {
      this.finishLoadBenchmark(false);
      return;
    }
    const step = this.loadBench.queue.shift();
    this.loadBench.phase = step.phase;
    this.loadBench.timeRemaining = step.dur;
    this.loadBench.lastTickMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }
    this.safeDockActive = false;
    this.familiarActive = false;
    this.isStationary = false;
    this.stationaryDuration = 0;

    if (step.kind === 'play') {
      this.setState('playing');
      if (this.sound) this.sound.playLevelUp();
      this.asteroids.spawnClock = 0.6;
    } else {
      this.setState('paused');
      if (this.sound) this.sound.playAvoid(1.0);
      if (step.phase === 'LOAD_REST_1') {
        if (this.eegConnector && (this.eegConnector.activeDevice === 'emotiv' || this.eegConnector.activeDevice === 'emotiv-ws')) {
          this.eegConnector.requestCalibration();
          this.logTelemetryEvent('EEG_CAL_START', 'load_bench LOAD_REST_1');
        } else if (this.eegBridge && this.eegBridge.isConnected()) {
          this.eegBridge.requestCalibration();
          this.logTelemetryEvent('EEG_CAL_START', 'load_bench LOAD_REST_1');
        }
      }
    }

    this.logTelemetryEvent('LOAD_PHASE', `${step.phase}|dur=${step.dur}s`);
    this.sendActiveEegEvent('LOAD_PHASE', step.phase);
    this.renderLoadBenchBanner();
    this.updateHud();
  },

  tickLoadBenchTimer: function () {
    if (!this.loadBench || !this.loadBench.active) return;
    const nowMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const dt = Math.min(0.25, Math.max(0, (nowMs - this.loadBench.lastTickMs) / 1000));
    this.loadBench.lastTickMs = nowMs;
    this.loadBench.timeRemaining -= dt;

    if (this.loadBenchTimerEl) {
      this.loadBenchTimerEl.textContent = `${Math.ceil(Math.max(0, this.loadBench.timeRemaining))}s`;
    }
    if (this.telemetry && this.telemetry.isRecording && this.state !== 'playing') {
      this.telemetry.recordTick(this.getTelemetrySnapshot());
    }
    if (this.loadBench.timeRemaining <= 0) {
      this.advanceLoadBenchPhase();
    }
  },

  submitLoadRating: function (score) {
    if (!this.loadBench.active) return;
    const ph = this.loadBench.phase;
    if (ph !== 'LOAD_RATE_EASY' && ph !== 'LOAD_RATE_HARD') return;
    const which = ph === 'LOAD_RATE_EASY' ? 'EASY' : 'HARD';
    if (which === 'EASY') this.loadBench.stats.rateEasy = String(score);
    else this.loadBench.stats.rateHard = String(score);
    this.logTelemetryEvent('LOAD_RATING', `phase=${which}|score=${score}`);
    this.sendActiveEegEvent('LOAD_RATING', `${which}=${score}`);
    this.advanceLoadBenchPhase();
  },

  getLoadBenchModifiers: function () {
    if (!this.loadBench || !this.loadBench.active) return null;
    if (this.loadBench.phase === 'LOAD_EASY') {
      return { density: 1, speedScale: 0.75, intervalScale: 1.65, distraction: 0.0, steering: 0.75 };
    }
    if (this.loadBench.phase === 'LOAD_HARD') {
      return { density: 3, speedScale: 1.55, intervalScale: 0.48, distraction: 0.80, steering: 0.75 };
    }
    return null;
  },

  renderLoadBenchBanner: function () {
    if (!this.loadBenchBanner) return;
    if (!this.loadBench.active) {
      this.loadBenchBanner.hidden = true;
      return;
    }
    this.loadBenchBanner.hidden = false;
    const ph = this.loadBench.phase;
    if (this.loadBenchPhaseEl) this.loadBenchPhaseEl.textContent = ph.replace(/_/g, ' ');
    if (this.loadBenchTimerEl) this.loadBenchTimerEl.textContent = `${Math.ceil(Math.max(0, this.loadBench.timeRemaining))}s`;
    const isRest = ph === 'LOAD_REST_1' || ph === 'LOAD_REST_2';
    const isRate = ph === 'LOAD_RATE_EASY' || ph === 'LOAD_RATE_HARD';
    if (this.loadBenchCrosshair) this.loadBenchCrosshair.hidden = !isRest;
    if (this.loadBenchRating) this.loadBenchRating.hidden = !isRate;
    if (this.loadBenchSubEl) {
      if (ph === 'LOAD_REST_1') this.loadBenchSubEl.textContent = 'Relax, jaw loose, eyes on "+". Auto-calibrating baseline…';
      else if (ph === 'LOAD_REST_2') this.loadBenchSubEl.textContent = 'Recovery rest. Relax and look at "+" until download.';
      else if (ph === 'LOAD_EASY') this.loadBenchSubEl.textContent = 'EASY block (fixed low load: 1 sparse slow asteroid, zero distractors).';
      else if (ph === 'LOAD_HARD') this.loadBenchSubEl.textContent = 'HARD block (fixed high load: dense fast clusters + distractors). No Game Over!';
      else if (ph === 'LOAD_RATE_EASY') this.loadBenchSubEl.textContent = 'Rate the EASY block (click or press keys 1–9).';
      else if (ph === 'LOAD_RATE_HARD') this.loadBenchSubEl.textContent = 'Rate the HARD block (click or press keys 1–9).';
    }
  },

  cancelLoadBenchmark: function (reason = 'Cancelled') {
    if (!this.loadBench.active) return;
    this.logTelemetryEvent('LOAD_BENCH_CANCEL', reason);
    this.finishLoadBenchmark(true);
  },

  finishLoadBenchmark: function (cancelled = false) {
    this.stopLoadBenchTimer();
    const st = this.loadBench.stats;
    const summary = `order=${this.loadBench.order}|easy_hits=${st.easyHits}|hard_hits=${st.hardHits}|easy_pass=${st.easyPassed}|hard_pass=${st.hardPassed}|rate_easy=${st.rateEasy}|rate_hard=${st.rateHard}|cancelled=${cancelled ? 1 : 0}`;
    this.loadBench.active = false;
    this.loadBench.phase = '';
    if (this.loadBenchBanner) this.loadBenchBanner.hidden = true;
    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }
    this.logTelemetryEvent('LOAD_BENCH_END', summary);
    this.sendActiveEegEvent('LOAD_BENCH_END', summary);
    if (this.telemetry && this.telemetry.isRecording && this.loadBench.startedAutoRec) {
      this.telemetry.stop(this.getTelemetrySnapshot(), true, 'spacefocus_loadbench');
    }
    this.setState('ready');
    this.ui.showOverlay({
      icon: '★',
      title: cancelled ? 'Load Benchmark Cancelled' : 'Load Benchmark Complete!',
      description: `EASY: ${st.easyHits} hits, ${st.easyPassed} dodged (effort ${st.rateEasy || '—'}/9) · HARD: ${st.hardHits} hits, ${st.hardPassed} dodged (effort ${st.rateHard || '—'}/9). Self-contained 80-col CSV downloaded.`,
      buttonText: 'BEGIN FLIGHT →'
    });
  },

  logTelemetryEvent: function (eventType, detail = '') {
    if (this.telemetry) {
      this.telemetry.recordEvent(this.getTelemetrySnapshot(), eventType, detail);
    }
  },

  getTelemetrySnapshot: function () {
    const pos = this.ship && this.ship.ship ? this.ship.ship.position : { x: 0, y: 0 };
    const keysHeld = this.ship && this.ship.keys ? Array.from(this.ship.keys).sort().join('|') : '';
    const benchMods = this.getLoadBenchModifiers ? this.getLoadBenchModifiers() : null;
    const mods = benchMods
      ? { density: benchMods.density, speedScale: benchMods.speedScale, intervalScale: benchMods.intervalScale }
      : (this.neuro ? this.neuro.getObstacleModifiers() : { density: '', speedScale: 1, intervalScale: 1 });
    const isMoving = !this.isStationary && (
      keysHeld.length > 0 ||
      Math.hypot(this.ship ? (this.ship.vx || 0) : 0, this.ship ? (this.ship.vy || 0) : 0) > 0.20
    );
    const latestEeg = this.neuro ? this.neuro.getLatestEeg() : null;
    const isEmotivHttp = !!(this.eegConnector && this.eegConnector.activeDevice === 'emotiv');
    const isMuseLive = !!(this.neuro && this.neuro.live && this.neuro.live.active);
    const eegConnected = isEmotivHttp
      ? (this.eegConnector.emotivStatus !== 'disconnected' && this.eegConnector.emotivStatus !== 'error')
      : ((this.eegBridge && this.eegBridge.isConnected()) || isMuseLive);
    let phaseLabel = 'STANDBY';
    if (this.loadBench && this.loadBench.active && this.loadBench.phase) {
      phaseLabel = this.loadBench.phase;
    } else if (this.state === 'playing') {
      phaseLabel = this.safeDockActive ? 'SAFE_DOCK' : (this.familiarActive ? 'GETTING_FAMILIAR' : 'CORRIDOR_ACTIVE');
    } else if (latestEeg && latestEeg.is_calibrating) {
      phaseLabel = 'CALIBRATING';
    } else if (this.state === 'paused') {
      phaseLabel = 'PAUSED';
    } else if (this.state === 'breach') {
      phaseLabel = 'HULL_BREACH';
    } else if (this.state === 'completed' || this.state === 'gameover') {
      phaseLabel = 'GAME_OVER';
    }
    const inputMode = (this.neuro && this.neuro.getMode() === 'eeg')
      ? 'EEG_LIVE'
      : (isMuseLive ? 'MUSE2_LIVE' : 'SIM');
    return {
      flightTimeSec: this.elapsed || 0,
      gameState: this.state,
      phaseLabel,
      keysHeld,
      isMoving,
      isStationary: !!this.isStationary,
      shipX: pos.x || 0,
      shipY: pos.y || 0,
      shipVx: this.ship ? (this.ship.vx || 0) : 0,
      shipVy: this.ship ? (this.ship.vy || 0) : 0,
      hits: this.hits || 0,
      passed: this.passed || 0,
      points: this.points || 0,
      level: this.level || 1,
      progressPct: this.progress || 0,
      asteroidsActive: this.asteroids && this.asteroids.asteroids ? this.asteroids.asteroids.length : 0,
      distractorsActive: this.distractors && this.distractors.distractors ? this.distractors.distractors.length : 0,
      density: mods.density,
      speedScale: mods.speedScale,
      intervalScale: mods.intervalScale,
      attention: this.neuro ? this.neuro.getAttention() : 0,
      relaxation: this.neuro ? this.neuro.getRelaxation() : 0,
      cognitiveLoad: this.neuro ? this.neuro.getCognitiveLoad() : 0,
      fatigue: this.neuro ? this.neuro.getFatigue() : 0,
      distractionLevel: benchMods ? benchMods.distraction : (this.neuro ? this.neuro.getDistractionLevel() : 0),
      rewardMultiplier: this.neuro ? this.neuro.getRewardMultiplier() : 1.0,
      safeDockActive: !!this.safeDockActive,
      familiarActive: !!this.familiarActive,
      shieldWaveActive: !!this.shieldWaveActive,
      inputMode,
      eegConnected,
      eegAgeMs: isEmotivHttp
        ? (typeof this.eegConnector.getAgeMs === 'function' ? this.eegConnector.getAgeMs() : null)
        : (this.eegBridge && this.eegBridge.isConnected() ? this.eegBridge.getAgeMs() : null),
      eeg: latestEeg,
      hitFreezeActive: this.isHitFrozen ? this.isHitFrozen() : false,
      consecutiveHits: this.neuro ? (this.neuro.consecutiveHits || 0) : 0
    };
  },

  applyWorkflowSettings: function () {
    const wf = this.workflow ? this.workflow.get() : this.workflowSettings;
    this.workflowSettings = { ...wf };
    this.familiarDuration = Number(wf.familiarDurationSec ?? 8);
    this.maxHullHits = Number(wf.maxHullHits ?? 5);
    this.levelProgressScale = Number(wf.progressPaceScale ?? 0.40);
    this.shieldDodgeStreakTarget = Math.max(1, Number(wf.shieldDodgeStreak ?? 10));
    if (this.neuro && this.neuro.effects) {
      this.neuro.effects.requiredFocusDuration = Number(wf.shieldFocusSec ?? 15);
    }
    if (this.cockpitFx && typeof this.cockpitFx.setFirstPersonCabinStyle === 'function') {
      this.cockpitFx.setFirstPersonCabinStyle(wf.firstPersonCabinStyle || 'enclosed');
    }
    if (this.xrInput && typeof this.xrInput.setInputModePreference === 'function') {
      this.xrInput.setInputModePreference(wf.xrInputMode || 'auto');
    }
    if (this.ui && typeof this.ui.syncWorkflowSettingsUI === 'function') {
      this.ui.syncWorkflowSettingsUI(
        wf,
        this.workflow ? this.workflow.activePreset : 'relaxed',
        this.workflow ? this.workflow.getActivePresetLabel() : 'Custom'
      );
    }
    if (this.state && this.passed !== undefined) {
      this.updateHud();
    }
  },

  updateWorkflowSettings: function (patch) {
    if (this.workflow) {
      this.workflow.update(patch);
    } else {
      this.workflowSettings = { ...this.workflowSettings, ...patch };
    }
    this.applyWorkflowSettings();
    return this.workflowSettings;
  },

  applyWorkflowPreset: function (presetId) {
    if (this.workflow) {
      this.workflow.applyPreset(presetId);
    }
    this.applyWorkflowSettings();
    return this.workflowSettings;
  },

  resetWorkflowSettings: function () {
    if (this.workflow) {
      this.workflow.resetDefaults();
    }
    this.applyWorkflowSettings();
    return this.workflowSettings;
  },

  canAutoTriggerMajorEvent: function () {
    const gapSec = Number(this.workflowSettings.eventGapSec ?? 8);
    if ((this.elapsed - this.lastMajorEventTime) < gapSec) {
      return false;
    }
    const upgradeVisible = this.ui && this.ui.upgradeToastBanner && !this.ui.upgradeToastBanner.hidden;
    const waveVisible = this.ui && this.ui.shieldWaveBanner && !this.ui.shieldWaveBanner.hidden;
    return !upgradeVisible && !waveVisible;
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

  setShowVrNeuroPanel: function (enabled) {
    this.showVrNeuroPanel = !!enabled;
    if (!this.showVrNeuroPanel) {
      this.vrNeuroPanelExpanded = false;
    } else if (this.state === 'paused') {
      this.vrNeuroPanelExpanded = true;
    }
    if (this.ui && typeof this.ui.syncVrNeuroPanelToggle === 'function') {
      this.ui.syncVrNeuroPanelToggle(this.showVrNeuroPanel);
    }
    this.syncVrNeuroRuntimeState();
    this.updateHud();
  },

  toggleVrNeuroPanelExpanded: function () {
    if (!this.showVrNeuroPanel) return false;
    this.vrNeuroPanelExpanded = !this.vrNeuroPanelExpanded;
    this.syncVrNeuroRuntimeState();
    this.updateHud();
    return this.vrNeuroPanelExpanded;
  },

  syncVrNeuroRuntimeState: function () {
    const xrOn = !!(this.platform && this.platform.isXRActive);
    const isAndroidPhone = !!(this.ui && this.ui.isAndroid);
    if (this.xrInput && typeof this.xrInput.setHudPanelPointerActive === 'function') {
      this.xrInput.setHudPanelPointerActive(xrOn && this.showVrNeuroPanel && !isAndroidPhone);
    }
    const wantWave = !!(this.vrHud && this.vrHud.visible && this.showVrNeuroPanel && this.vrNeuroPanelExpanded);
    if (this.neuro && this.neuro.live && typeof this.neuro.live.setVrWaveformEnabled === 'function') {
      this.neuro.live.setVrWaveformEnabled(wantWave);
    }
  },

  getEegTelemetrySnapshot: function () {
    if (this.eegConnector && typeof this.eegConnector.getTelemetrySnapshot === 'function') {
      return this.eegConnector.getTelemetrySnapshot();
    }
    if (this.neuro && this.neuro.live && this.neuro.live.active &&
        typeof this.neuro.live.getTelemetrySnapshot === 'function') {
      return this.neuro.live.getTelemetrySnapshot();
    }
    return { device: 'simulator', active: false, status: 'simulator' };
  },

  setState: function (state) {
    const prevState = this.state;
    this.state = state;
    if (state === 'paused' && this.showVrNeuroPanel) {
      this.vrNeuroPanelExpanded = true;
    } else if (state !== prevState && (state === 'playing' || state === 'ready')) {
      this.vrNeuroPanelExpanded = false;
    }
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
    this.syncVrNeuroRuntimeState();
    this.updateFlightButton();
  },

  getEegCalibrationState: function () {
    return (this.neuro && typeof this.neuro.getLiveCalibrationProgress === 'function')
      ? this.neuro.getLiveCalibrationProgress()
      : null;
  },

  updateFlightButton: function () {
    const calState = this.getEegCalibrationState();
    if (this.ui && this.ui.button) {
      const blockingCal = Boolean(
        calState && calState.active && !calState.ready &&
        (calState.device !== 'emotiv' || calState.status === 'baseline_calibration')
      );
      const calibratingLive = Boolean(calState && calState.active && !calState.ready);
      const allowCalibrationInVr = this.calibrationMode === 'eeg';
      this.ui.button.disabled = this.state !== 'paused' && blockingCal && !allowCalibrationInVr;
      if (this.state === 'ready') {
        this.ui.button.textContent = (calibratingLive && allowCalibrationInVr)
          ? 'ENTER EEG CALIBRATION →'
          : 'BEGIN FLIGHT →';
      }
    }
  },

  reset: function () {
    this.passed = 0;
    this.hits = 0;
    this.points = 0;
    this.elapsed = 0;
    this.lastImpact = -100;
    this.level = 1;
    this.missionCompleted = false;
    this.progress = 0;
    this.levelUpgradesCount = 0;
    this.familiarActive = false;
    this.familiarTimeRemaining = 0;
    this.calibrationElapsed = 0;
    this.eegCalibrationComplete = false;
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveActive = false;
    this.pendingAutoShieldWave = false;
    this.focusedDodgeStreak = 0;
    this.recoveryGraceRemaining = 0;
    this.sustainedFatigueTimer = 0;
    this.recentHitTimes = [];
    this.lastSafeDockTime = -1000;
    this.lastShieldWaveTime = -1000;
    this.lastMajorEventTime = -1000;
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
      icon: '✦',
      title: 'Mission Setup & Calibration',
      description: 'Configure your spaceship model, cosmic atmosphere, cockpit companion, and calm pacing before launch. Cognitive parameters dynamically adapt flight & rewards.',
      buttonText: 'BEGIN FLIGHT →',
      showRestart: false,
      showMenu: false
    });
    this.updateFlightButton();
  },

  // Returns cleanly to the full First-Page Setup Menu across Desktop, Android & Quest 3 VR
  // without disconnecting the active Muse 2 / Emotiv EEG session.
  goToMainMenu: function () {
    if (this.loadBench && this.loadBench.active && typeof this.cancelLoadBenchmark === 'function') {
      this.cancelLoadBenchmark('Returned to setup menu');
    }
    this.reset();
    this.updateEegUi();
    if (this.vrHud && this.vrHud.visible) {
      const eegKept = this.eegConnector && typeof this.eegConnector.isActive === 'function' && this.eegConnector.isActive();
      const msg = eegKept
        ? 'SETUP MENU · LIVE EEG CONNECTION KEPT'
        : 'SETUP MENU · CONFIGURE SETTINGS TO LAUNCH';
      this.vrHud.showTransientAlert(msg, eegKept ? '#4df8be' : '#7fe4ff', 2400);
    }
    this.updateHud();
  },

  startFresh: function () {
    const calState = this.getEegCalibrationState();
    const blockingCal = Boolean(
      calState && calState.active && !calState.ready &&
      (calState.device !== 'emotiv' || calState.status === 'baseline_calibration')
    );
    if (blockingCal && this.calibrationMode !== 'eeg') return;
    this.reset();
    this.setState('playing');
    this.ui.hideOverlay();
    this.startGettingFamiliar();
  },

  startGettingFamiliar: function () {
    this.familiarActive = true;
    this.calibrationElapsed = 0;
    this.eegCalibrationComplete = false;
    this.familiarTimeRemaining = (this.calibrationMode === 'eeg') ? 0 : this.familiarDuration;

    this.asteroids.resetEmpty();
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }

    this.ui.showFamiliarBanner(this.familiarTimeRemaining, {
      calibrationMode: this.calibrationMode,
      elapsedSec: 0,
      eegCalibration: this.getEegCalibrationState()
    });
    this.sound.playAvoid(1.0);
    this.setState('playing');
    this.updateHud();
  },

  skipGettingFamiliar: function () {
    if (this.familiarActive) {
      this.endGettingFamiliar(true);
    }
  },

  applyCalibrationModeSelection: function (mode) {
    this.calibrationMode = (mode === 'eeg') ? 'eeg' : 'standard';
    if (this.ui && typeof this.ui.syncPreFlightCards === 'function') {
      this.ui.syncPreFlightCards({
        ship: this.selectedShip,
        space: this.selectedSpace,
        pet: this.selectedPet,
        vrView: this.selectedVrView,
        calibration: this.calibrationMode
      });
    }
    if (this.vrHud && this.vrHud.visible && this.state === 'ready') {
      const calState = this.getEegCalibrationState();
      const isEmotiv = Boolean(calState && calState.device === 'emotiv' && calState.active);
      const msg = this.calibrationMode === 'eeg'
        ? (isEmotiv
          ? 'CALIBRATION: EMOTIV BASELINE (20s · NO OBSTACLES)'
          : 'CALIBRATION: EEG BASELINE (60 CLEAN WINDOWS · NO OBSTACLES)')
        : `CALIBRATION: STANDARD WARMUP (${Math.round(this.familiarDuration)}s)`;
      this.vrHud.showTransientAlert(msg, this.calibrationMode === 'eeg' ? '#9b8aff' : '#55ecff', 2200);
    }
    this.updateFlightButton();
    this.updateHud();
  },

  // EEG hardware acquisition hook: true when external live stream reports baseline ready
  isEegCalibrationFinished: function () {
    const calState = this.getEegCalibrationState();
    return !!(
      this.eegCalibrationComplete ||
      (calState && calState.active && calState.ready) ||
      (this.neuro && typeof this.neuro.isEegCalibrationFinished === 'function' && this.neuro.isEegCalibrationFinished())
    );
  },

  markEegCalibrationComplete: function (done = true) {
    this.eegCalibrationComplete = !!done;
    if (this.eegCalibrationComplete && this.familiarActive && this.calibrationMode === 'eeg') {
      this.endGettingFamiliar();
    }
  },

  endGettingFamiliar: function () {
    if (!this.familiarActive) return;
    const calState = this.getEegCalibrationState();
    const lockedByLiveEeg = this.calibrationMode === 'eeg' &&
      Boolean(calState && calState.active && calState.ready);
    const lockedByEmotiv = lockedByLiveEeg && calState.device === 'emotiv';
    this.familiarActive = false;
    this.familiarTimeRemaining = 0;
    this.calibrationElapsed = 0;
    this.eegCalibrationComplete = false;
    this.ui.hideFamiliarBanner();

    // Gentle transition into flight corridor: dispatch first distant asteroid with ZERO fake upgrade toast
    const intervalScale = (this.workflowSettings && this.workflowSettings.obstacleIntervalScale) || 1.3;
    this.asteroids.spawnClock = 1.8 * intervalScale;
    this.asteroids.spawn(-78, (Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 4.0);
    this.lastMajorEventTime = this.elapsed;

    if (this.vrHud && this.vrHud.visible) {
      const msg = lockedByEmotiv
        ? 'EMOTIV BASELINE LOCKED · FLIGHT CORRIDOR ENGAGED'
        : (lockedByLiveEeg
          ? 'EEG BASELINE LOCKED (60/60) · FLIGHT CORRIDOR ENGAGED'
          : 'FLIGHT CORRIDOR ENGAGED · STEER CALMLY');
      this.vrHud.showTransientAlert(msg, lockedByLiveEeg ? '#4df8be' : '#7fe4ff', 2200);
    }

    this.setState('playing');
    this.updateHud();
  },

  startOrResume: function () {
    if (this.state === 'paused') {
      this.setState('playing');
      this.ui.hideOverlay();
      this.updateHud();
    } else if (this.state === 'breach') {
      this.continueAfterBreach();
    } else if (this.state === 'completed' || this.state === 'gameover') {
      this.continueAfterCompletion();
    } else {
      this.startFresh();
    }
  },

  continueAfterBreach: function () {
    this.hits = 0;
    this.sustainedFatigueTimer = 0;
    this.recentHitTimes = [];
    this.recoveryGraceRemaining = 3.5;
    this.lastImpact = this.elapsed;
    if (this.neuro) {
      this.neuro.consecutiveHits = 0;
      if (this.neuro.values) {
        this.neuro.values.fatigue = Math.max(0.15, (this.neuro.values.fatigue || 0.3) * 0.5);
      }
      if (this.neuro.panel) {
        this.neuro.panel.updateSliderUI('fatigue', false);
        this.neuro.panel.render();
      }
    }
    if (this.asteroids) {
      this.asteroids.clearAllInFront();
      const intervalScale = (this.workflowSettings && this.workflowSettings.obstacleIntervalScale) || 1.3;
      this.asteroids.spawnClock = 2.0 * intervalScale;
    }
    this.setState('playing');
    this.ui.hideOverlay();
    this.sound.playAvoid(1.2);
    if (this.vrHud && this.vrHud.visible) {
      this.vrHud.showTransientAlert(`HULL REPAIRED · CONTINUING LEVEL ${this.level}`, '#7fe4ff', 2200);
    }
    this.updateHud();
  },

  continueAfterCompletion: function () {
    this.hits = 0;
    this.sustainedFatigueTimer = 0;
    this.recentHitTimes = [];
    this.recoveryGraceRemaining = 3.5;
    this.lastImpact = this.elapsed;
    this.missionCompleted = true;
    if (this.asteroids) {
      this.asteroids.clearAllInFront();
      const intervalScale = (this.workflowSettings && this.workflowSettings.obstacleIntervalScale) || 1.3;
      this.asteroids.spawnClock = 2.0 * intervalScale;
    }
    this.setState('playing');
    this.ui.hideOverlay();
    this.updateHud();
  },

  triggerHullBreach: function () {
    this.setState('breach');
    if (this.distractors) this.distractors.clearAll();
    this.ui.showOverlay({
      icon: '🛡',
      title: 'Hull Shield Depleted',
      description: `Paused for shield repair at Level ${this.level} / ${this.maxLevel} (${this.passed} asteroids avoided · ${this.points.toLocaleString()} neuro points). Continue your current mission with full shields or restart fresh from Level 1.`,
      buttonText: '▶ CONTINUE MISSION (REPAIR HULL)',
      showRestart: true,
      restartText: '↺ RESTART FROM LEVEL 1',
      showMenu: true,
      menuText: '⌂ GO TO MENU'
    });
    this.updateHud();
  },

  completeMission: function () {
    if (this.missionCompleted) return;
    this.missionCompleted = true;
    this.progress = 100;
    this.points += 500;
    this.sound.playLevelUp();
    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.65, 160);
    }
    this.setState('completed');
    this.ui.showOverlay({
      icon: '★',
      title: 'Mission Accomplished!',
      description: `All ${this.maxLevel} cosmic sectors cleared! Avoided ${this.passed} asteroids and earned ${this.points.toLocaleString()} neuro points (+500 sector mastery bonus). Continue in Endless Flight or launch a new mission.`,
      buttonText: '▶ CONTINUE ENDLESS FLIGHT',
      showRestart: true,
      restartText: '↺ LAUNCH NEW MISSION',
      showMenu: true,
      menuText: '⌂ GO TO MENU'
    });
    this.updateHud();
  },

  togglePause: function () {
    if (this.state === 'playing') {
      this.setState('paused');
      this.ui.showOverlay({
        icon: '⏸',
        title: 'Flight Paused',
        description: `Paused at Level ${this.level} / ${this.maxLevel} (${Math.round(this.progress)}% · Hull ${this.hits} / ${this.maxHullHits}). Resume to keep your progress, restart from Level 1, or return to the setup menu (keeps live EEG connected).`,
        buttonText: '▶ RESUME FLIGHT',
        showRestart: true,
        restartText: '↺ RESTART MISSION',
        showMenu: true,
        menuText: '⌂ GO TO MENU'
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
        this.vrHud.setPeripheralBarsAllowed(false);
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
    } else if (actionStr === 'calib:toggle') {
      const nextCalib = (this.calibrationMode === 'eeg') ? 'standard' : 'eeg';
      this.applyCalibrationModeSelection(nextCalib);
      return;
    } else if (actionStr === 'neuro:panel:toggle') {
      this.toggleVrNeuroPanelExpanded();
      return;
    } else if (actionStr.startsWith('neuro:inc:') || actionStr.startsWith('neuro:dec:')) {
      const parts = actionStr.split(':');
      const dir = parts[1] === 'inc' ? 0.1 : -0.1;
      const param = parts[2];
      if (this.neuro && param) {
        this.neuro.adjustParameter(param, dir);
        if (this.xrInput && this.platform && this.platform.isXRActive) {
          this.xrInput.pulseHaptics(0.18, 35);
        }
      }
    } else if (actionStr.startsWith('neuro:preset:') || actionStr === 'neuro:reset') {
      const presetName = actionStr === 'neuro:reset' ? 'reset' : actionStr.split(':')[2];
      this.applyControllerNeuroPreset(presetName);
      return;
    } else if (actionStr === 'primary') {
      this.startOrResume();
      return;
    } else if (actionStr === 'restart') {
      this.startFresh();
      return;
    } else if (actionStr === 'menu') {
      this.goToMainMenu();
      return;
    }

    if (this.ui && typeof this.ui.syncPreFlightCards === 'function') {
      this.ui.syncPreFlightCards({
        ship: this.selectedShip,
        space: this.selectedSpace,
        pet: this.selectedPet,
        vrView: this.selectedVrView,
        calibration: this.calibrationMode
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
    this.pendingAutoShieldWave = false;
    this.focusedDodgeStreak = 0;
    if (this.distractors) {
      this.distractors.clearAll();
      if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
    }
  },

  // Restorative Recovery Mechanic: Autopilot / Safe Dock
  triggerSafeDock: function () {
    if (this.safeDockActive || this.state !== 'playing') return;

    this.safeDockActive = true;
    this.safeDockTimeRemaining = Number(this.workflowSettings?.safeDockDurationSec ?? 10.0);
    this.lastSafeDockTime = this.elapsed;
    this.lastMajorEventTime = this.elapsed;
    this.sustainedFatigueTimer = 0;
    this.recentHitTimes = [];
    this.pendingAutoShieldWave = false;
    this.focusedDodgeStreak = 0;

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

  // Impulse Control & Focused Dodge Streak Reward Mechanic: Shield Wave
  triggerShieldWave: function (reason = 'Sustained Focus') {
    if (this.safeDockActive || this.state !== 'playing' || this.shieldWaveActive) return;

    this.shieldWaveActive = true;
    this.shieldWaveAnimTime = 0;
    this.pendingAutoShieldWave = false;
    this.focusedDodgeStreak = 0;
    this.lastShieldWaveTime = this.elapsed;
    this.lastMajorEventTime = this.elapsed;

    const cleared = this.asteroids.clearAllInFront() || 0;
    this.logTelemetryEvent('SHIELD_WAVE', `reason=${reason}|cleared=${cleared}`);
    this.sendActiveEegEvent('SHIELD_WAVE', `cleared=${cleared}`);

    if (this.distractors && this.distractors.triggerShieldWaveClear) {
      this.distractors.triggerShieldWaveClear();
    }
    this.neuro.onShieldWaveDischarged();

    this.addProgress(this.neuro.getShieldWaveProgressBoost() * Number(this.levelProgressScale ?? 0.40));
    this.sound.playShieldWave();
    this.ui.showShieldWaveBanner();
    this.cockpitFx.setShieldWaveVisible(true);
    if (this.vrHud && this.vrHud.visible) {
      const msg = cleared > 0
        ? `SHIELD WAVE! ${cleared} OBSTACLES CLEARED`
        : 'SHIELD WAVE DISCHARGED! CORRIDOR CLEARED';
      this.vrHud.showTransientAlert(msg, '#4ef2ff', 2600);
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
        this.vrHud.setPeripheralBarsAllowed(false);
      }
      if (this.vrHud.setWindshieldFogAllowed) {
        this.vrHud.setWindshieldFogAllowed(effectiveView === 'first-person');
      }
      this.vrHud.setVisible(true);
      this.syncVrNeuroRuntimeState();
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
    this.syncVrNeuroRuntimeState();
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
    this.lastMajorEventTime = this.elapsed;
    this.ui.showUpgradeToast(titleText, descText, this.safeDockActive);
    if (!this.safeDockActive && this.vrHud && this.vrHud.visible) {
      this.vrHud.showTransientAlert(`UPGRADE: ${titleText}`, '#4df8be', 2800);
    }
  },

  levelUp: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    if (this.level >= this.maxLevel) {
      if (!this.missionCompleted) {
        this.completeMission();
      } else {
        this.progress = 100;
      }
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
      this.points += 350;
      this.showUpgradeToast('FINAL SECTOR REACHED (LVL 24)', 'Clear this final sector to complete your mission!');
    }
  },

  onHit: function () {
    if (this.state !== 'playing' || this.safeDockActive || this.recoveryGraceRemaining > 0) return;
    if (this.elapsed - this.lastImpact < 0.65) return;

    this.lastImpact = this.elapsed;
    this.hits++;
    this.focusedDodgeStreak = 0;
    this.sound.playImpact();
    this.ui.triggerImpactFlash();
    if (this.xrInput && this.platform && this.platform.isXRActive) {
      this.xrInput.pulseHaptics(0.70, 120);
    }

    // Track collision fatigue & longer impact history window
    this.neuro.registerCollision(this.elapsed);

    if (this.loadBench && this.loadBench.active) {
      if (this.loadBench.phase === 'LOAD_EASY') this.loadBench.stats.easyHits++;
      else if (this.loadBench.phase === 'LOAD_HARD') this.loadBench.stats.hardHits++;
      this.logTelemetryEvent('HIT', `bench=${this.loadBench.phase}|hits=${this.hits}`);
      this.sendActiveEegEvent('HIT', `bench=${this.loadBench.phase}`);
      this.updateHud();
      return;
    }

    this.logTelemetryEvent('HIT', `hits=${this.hits}`);
    this.sendActiveEegEvent('HIT', `hits=${this.hits}`);

    const windowSec = Number(this.workflowSettings?.safeDockHitWindowSec ?? 30);
    this.recentHitTimes = this.recentHitTimes.filter((t) => (this.elapsed - t) <= windowSec);
    this.recentHitTimes.push(this.elapsed);

    const maxHits = Number(this.maxHullHits ?? 5);
    if (this.hits >= maxHits) {
      this.triggerHullBreach();
      return;
    }

    // Only auto-engage Safe Dock after sustained fatigue OR enough impacts within the tracking window
    const hitThreshold = Number(this.workflowSettings?.safeDockHitThreshold ?? 3);
    const fatigueThreshold = Number(this.workflowSettings?.safeDockSustainedSec ?? 10);
    const safeDockCooldown = Number(this.workflowSettings?.safeDockCooldownSec ?? 35);
    const cooldownOk = (this.elapsed - this.lastSafeDockTime) >= safeDockCooldown;

    if ((this.recentHitTimes.length >= hitThreshold || this.sustainedFatigueTimer >= fatigueThreshold) &&
        cooldownOk &&
        this.canAutoTriggerMajorEvent()) {
      this.triggerSafeDock('Sustained impact & fatigue recovery');
      return;
    }
    this.updateHud();
  },

  onAvoided: function () {
    if (this.state !== 'playing' || this.safeDockActive || this.isHitFrozen() || this.isStationary) return;
    this.passed++;
    const benchMods = this.getLoadBenchModifiers ? this.getLoadBenchModifiers() : null;
    if (benchMods) {
      if (this.loadBench.phase === 'LOAD_EASY') this.loadBench.stats.easyPassed++;
      else if (this.loadBench.phase === 'LOAD_HARD') this.loadBench.stats.hardPassed++;
      this.logTelemetryEvent('AVOIDED', `bench=${this.loadBench.phase}|passed=${this.passed}`);
    }

    const reward = this.neuro.evaluateAvoidanceReward();
    this.points += reward.points;
    this.addProgress(reward.progressAmount * this.levelProgressScale);
    this.sound.playAvoid(reward.multiplier);

    // Accumulative good-attention reward: cleanly dodging a streak of asteroids triggers Shield Wave on ANY level
    if (!benchMods && !this.familiarActive && !this.shieldWaveActive && this.neuro.getAttention() >= 0.55) {
      this.focusedDodgeStreak++;
      const wf = this.workflowSettings || {};
      const streakTarget = Math.max(1, Number(this.shieldDodgeStreakTarget ?? wf.shieldDodgeStreak ?? 10));
      const shieldCooldownOk = (this.elapsed - this.lastShieldWaveTime) >= Number(wf.shieldCooldownSec ?? 24);
      if (this.focusedDodgeStreak >= streakTarget && shieldCooldownOk && !this.pendingAutoShieldWave) {
        this.pendingAutoShieldWave = true;
        if (this.canAutoTriggerMajorEvent()) {
          this.triggerShieldWave('Focused Dodge Streak');
        }
      }
    }
  },

  updateHud: function () {
    const hudData = {
      state: this.state,
      passed: this.passed,
      hits: this.hits,
      maxHullHits: this.maxHullHits || 5,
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
      calibrationMode: this.calibrationMode,
      calibrationElapsed: this.calibrationElapsed,
      firstPersonCabinStyle: this.workflowSettings ? this.workflowSettings.firstPersonCabinStyle : 'enclosed',
      xrInputActiveMode: this.xrInput ? this.xrInput.activeInputSource : 'controllers',
      shipUpgrades: this.shipUpgrades,
      selectedShip: this.selectedShip,
      selectedSpace: this.selectedSpace,
      selectedPet: this.selectedPet,
      selectedVrView: this.selectedVrView,
      headTiltAssist: !!(this.ship && this.ship.headTiltAssist),
      eegSourceMode: this.neuro && this.neuro.acquisition ? this.neuro.acquisition.sourceMode : 'simulator',
      eegCalibration: this.getEegCalibrationState(),
      eegTelemetry: this.getEegTelemetrySnapshot(),
      showVrNeuroPanel: this.showVrNeuroPanel,
      vrNeuroPanelExpanded: this.vrNeuroPanelExpanded,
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
    if (this.recoveryGraceRemaining > 0) {
      this.recoveryGraceRemaining = Math.max(0, this.recoveryGraceRemaining - dt);
    }
    const wf = this.workflowSettings;
    const benchMods = this.getLoadBenchModifiers ? this.getLoadBenchModifiers() : null;
    this.neuro.updateReplay(dt);

    // 1. Acquire Signals & Compute All Neurofeedback Directives
    const directives = this.neuro.step(dt, {
      safeDockActive: this.safeDockActive,
      gettingFamiliar: this.familiarActive
    });

    // Game-driven distraction burst cycle for Emotiv LIVE mode (suppressed during Load Benchmark)
    if (!benchMods && !this.safeDockActive && !this.familiarActive && this.neuro.getMode && this.neuro.getMode() === 'eeg') {
      const enteredBurst = this.neuro.updateGameDistraction(this.elapsed, this.level, this.safeDockActive, this.familiarActive);
      if (enteredBurst) {
        this.logTelemetryEvent('DISTRACTOR_BURST', `lvl=${this.level}|dist=${this.neuro.getDistractionLevel().toFixed(2)}`);
        this.sendActiveEegEvent('DISTRACTOR_BURST', `lvl=${this.level}`);
      }
    }

    // Continuous progress trickling (inactive in warmup, safe dock, 0.4s hit freeze, or stationary idle)
    if (!this.safeDockActive && !this.familiarActive && !this.isHitFrozen() && !this.isStationary && !benchMods) {
      this.addProgress(dt * directives.progression.continuousProgressRate * this.levelProgressScale);
    }

    // Track sustained fatigue/low-attention over time (no instant ambush on brief dips)
    const sig = directives.signals || this.neuro.values || {};
    const fatigueStrain = !benchMods && !this.safeDockActive && !this.familiarActive &&
      (sig.fatigue >= 0.78 || (sig.attention < 0.35 && sig.fatigue >= 0.65));
    if (fatigueStrain) {
      this.sustainedFatigueTimer += dt;
    } else if (!this.safeDockActive) {
      this.sustainedFatigueTimer = Math.max(0, this.sustainedFatigueTimer - dt * 0.6);
    }
    const safeDockCooldownOk = (this.elapsed - this.lastSafeDockTime) >= Number(wf.safeDockCooldownSec ?? 35);
    if (!benchMods &&
        !this.safeDockActive &&
        !this.familiarActive &&
        safeDockCooldownOk &&
        this.sustainedFatigueTimer >= Number(wf.safeDockSustainedSec ?? 10) &&
        this.canAutoTriggerMajorEvent()) {
      this.triggerSafeDock('Sustained Cognitive Fatigue Recovery');
    }

    // 2. Apply Flight Kinematics Directives to 3D Ship
    const flightDirectives = benchMods
      ? { ...directives.flight, steeringFactor: benchMods.steering }
      : directives.flight;
    this.ship.update(dt, flightDirectives);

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

    // 5. Getting Familiar Warmup / EEG Baseline Calibration Timer
    if (this.familiarActive) {
      this.calibrationElapsed += dt;
      if (this.calibrationMode === 'eeg') {
        this.ui.updateFamiliarCountdown(0, {
          calibrationMode: 'eeg',
          elapsedSec: this.calibrationElapsed,
          eegCalibration: this.getEegCalibrationState()
        });
        if (this.isEegCalibrationFinished()) {
          this.endGettingFamiliar();
        }
      } else {
        this.familiarTimeRemaining -= dt;
        this.ui.updateFamiliarCountdown(this.familiarTimeRemaining, {
          calibrationMode: 'standard',
          elapsedSec: this.calibrationElapsed
        });
        if (this.familiarTimeRemaining <= 0) {
          this.endGettingFamiliar();
        }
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

    // 7. Environmental Distractors & Impulse Control Evaluation (Cooldown + Anti-Overlap Gated)
    if (benchMods) {
      const benchDistractors = {
        ...directives.distractors,
        level: benchMods.distraction,
        noiseOpacity: benchMods.distraction > 0.5 ? 0.55 : 0,
        spawnInterval: benchMods.distraction > 0.5 ? 1.8 : 999
      };
      if (benchMods.distraction <= 0) {
        if (this.distractors) {
          this.distractors.clearAll();
          if (this.distractors.overlayEl) this.distractors.overlayEl.style.opacity = '0';
        }
      } else {
        this.distractors.updateWithDirectives(dt, benchDistractors);
      }
    } else if (!this.safeDockActive && !this.familiarActive) {
      const distRate = Math.max(0.2, Number(wf.distractorRateScale ?? 0.55));
      const scaledDistractors = {
        ...directives.distractors,
        spawnInterval: (directives.distractors.spawnInterval || 4.0) / distRate
      };
      this.distractors.updateWithDirectives(dt, scaledDistractors);

      const shieldCooldownOk = (this.elapsed - this.lastShieldWaveTime) >= Number(wf.shieldCooldownSec ?? 24);
      const canAccumulateImpulse = shieldCooldownOk && !this.shieldWaveActive && !this.pendingAutoShieldWave;
      const hasActiveDistractors = this.distractors.distractors.length > 0;
      const impulseReady = this.neuro.stepImpulseControl(dt, hasActiveDistractors, {
        safeDockActive: this.safeDockActive,
        gettingFamiliar: this.familiarActive,
        paused: !canAccumulateImpulse
      });
      if (impulseReady) {
        this.pendingAutoShieldWave = true;
      }
      if (this.pendingAutoShieldWave && this.canAutoTriggerMajorEvent()) {
        this.triggerShieldWave('Sustained Focus');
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

    // 9. Asteroid Field with Workload-Mapped Modifiers, Workflow Pace Scaling & Active Bounds
    const activeBounds = this.ship.getPlayableBounds();
    const obsSpeedScale = benchMods
      ? benchMods.speedScale
      : (((directives.obstacles && directives.obstacles.speedScale) || 1.0) * Number(wf.obstacleSpeedScale ?? 0.82));
    const obsIntervalScale = benchMods
      ? benchMods.intervalScale
      : (((directives.obstacles && directives.obstacles.intervalScale) || 1.0) * Number(wf.obstacleIntervalScale ?? 1.30));
    const obstacleMods = {
      ...directives.obstacles,
      ...(benchMods ? { density: benchMods.density } : {}),
      speedScale: obsSpeedScale,
      intervalScale: obsIntervalScale,
      level: this.level,
      bounds: activeBounds,
      safeDock: this.safeDockActive,
      gettingFamiliar: this.familiarActive,
      vr360: !!(this.ship.inVRMode || this.androidSensor360),
      isStationary: benchMods ? false : this.isStationary,
      stationaryDuration: benchMods ? 0 : this.stationaryDuration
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
        this.asteroids.baseTravelSpeed * obsSpeedScale * lvlProfile.speedMult
      );
    }
    this.cockpitFx.updateCompanions(dt, this.elapsed);
    if (this.cockpitFx.updatePilotYoke) {
      this.cockpitFx.updatePilotYoke(this.ship.ship.rotation.z, this.ship.ship.rotation.x);
    }

    this.updateHud();
    if (this.telemetry && this.telemetry.isRecording) {
      this.telemetry.recordTick(this.getTelemetrySnapshot());
    }
  },

  remove: function () {
    this.stopLoadBenchTimer();
    window.removeEventListener('keydown', this.onKeys, true);
    if (this.csvRecToggleBtn && this.onCsvRecClick) {
      this.csvRecToggleBtn.removeEventListener('click', this.onCsvRecClick);
    }
    if (this.eegBridge) this.eegBridge.disconnect();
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
