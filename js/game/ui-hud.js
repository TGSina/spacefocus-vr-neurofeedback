/* Stage 3+ Modular Game Subsystem: 2D HUD, Pre-Flight Menus & Overlays
 * Owns ALL 2D HTML/DOM presentation elements (banners, stats, progress bar,
 * pre-flight customization selectors, overlay screens, and cockpit fog).
 *
 * Kept strictly independent from EEG signal computation so desktop DOM overlays
 * can be mirrored or replaced cleanly by 3D WebXR diegetic UI in the True-VR branch. */
class GameHudUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    // Overlay & menu DOM
    this.screen = document.getElementById('screen');
    this.panelIcon = document.getElementById('panel-icon');
    this.title = document.getElementById('screen-title');
    this.description = document.getElementById('screen-description');
    this.button = document.getElementById('start-button');
    this.restartButton = document.getElementById('restart-button');
    this.menuButton = document.getElementById('menu-button');
    this.preflightSelection = document.getElementById('preflight-selection');
    this.workflowEntry = document.getElementById('workflow-settings-entry');
    this.workflowToggleBtn = document.getElementById('workflow-settings-toggle');
    this.workflowForm = document.getElementById('workflow-settings-form');
    this.workflowResetBtn = document.getElementById('workflow-reset-btn');
    this.workflowPresetBadge = document.getElementById('workflow-active-preset-label');
    this.workflowFieldMap = [
      ['wf-familiar-sec',       'familiarDurationSec',   0],
      ['wf-max-hull',           'maxHullHits',           0],
      ['wf-progress-pace',      'progressPaceScale',     2],
      ['wf-obstacle-speed',     'obstacleSpeedScale',    2],
      ['wf-obstacle-gap',       'obstacleIntervalScale', 2],
      ['wf-distractor-rate',    'distractorRateScale',   2],
      ['wf-shield-focus',       'shieldFocusSec',        1],
      ['wf-shield-cooldown',    'shieldCooldownSec',     0],
      ['wf-shield-dodge-streak','shieldDodgeStreak',     0],
      ['wf-safedock-sustained', 'safeDockSustainedSec',  0],
      ['wf-safedock-hits',      'safeDockHitThreshold',  0],
      ['wf-safedock-window',    'safeDockHitWindowSec',  0],
      ['wf-safedock-cooldown',  'safeDockCooldownSec',   0],
      ['wf-safedock-duration',  'safeDockDurationSec',   0],
      ['wf-event-gap',          'eventGapSec',           0],
      ['wf-cabin-style',        'firstPersonCabinStyle', -1],
      ['wf-xr-input-mode',      'xrInputMode',           -1]
    ];

    // Top telemetry stats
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

    // Overlays, Banners & Actions
    this.cockpitFog = document.getElementById('cockpit-fog');
    this.safeDockBanner = document.getElementById('safe-dock-banner');
    this.safeDockTimerEl = document.getElementById('safe-dock-timer');
    this.shieldWaveBanner = document.getElementById('shield-wave-banner');
    this.upgradeToastBanner = document.getElementById('upgrade-toast-banner');
    this.upgradeToastName = document.getElementById('upgrade-toast-name');
    this.upgradeToastDesc = document.getElementById('upgrade-toast-desc');
    this.audioToggleBtn = document.getElementById('audio-toggle');
    this.vrEnterBtn = document.getElementById('vr-enter-btn');
    this.preflightVrBtn = document.getElementById('preflight-vr-btn');
    this.vrNeuroPanelToggle = document.getElementById('toggle-vr-neuro-panel');
    this.familiarBanner = document.getElementById('familiar-banner');
    this.familiarTitle = document.getElementById('familiar-title');
    this.familiarSub = document.getElementById('familiar-sub');
    this.familiarCountdownLabel = document.getElementById('familiar-countdown-label');
    this.familiarCountdownSec = document.getElementById('familiar-countdown-sec');
    this.familiarProgressTrack = document.getElementById('familiar-progress-track');
    this.familiarProgressFill = document.getElementById('familiar-progress-fill');
    this.skipFamiliarBtn = document.getElementById('skip-familiar-btn');

    // Android-Only Mobile Touch & Sensor VR Controls (UI-only; no neuro/EEG changes)
    this.androidControls = document.getElementById('android-controls');
    this.touchJoystick = document.getElementById('touch-joystick');
    this.touchJoystickKnob = document.getElementById('touch-joystick-knob');
    this.androidVrBtn = document.getElementById('android-vr-btn');
    this.androidLookBtn = document.getElementById('android-look-btn');
    this.androidRecenterBtn = document.getElementById('android-recenter-btn');
    this.androidPauseBtn = document.getElementById('android-pause-btn');
    this.joystickPointerId = null;
    this.joystickActive = false;
    this.isAndroid = false;

    // Banner / flash timers
    this.flashTimeout = null;
    this.upgradeBannerTimeout = null;
    this.shieldBannerTimeout = null;

    this.boundListeners = [];
    this.refreshPlatformState();
    this.bindEvents();
  }

  detectAndroidDevice() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (/OculusBrowser|Quest/i.test(ua)) return false;
    const uaDataPlatform = navigator.userAgentData && navigator.userAgentData.platform;
    return /Android/i.test(ua) || uaDataPlatform === 'Android';
  }

  refreshPlatformState() {
    this.isAndroid = this.detectAndroidDevice();
    if (document.body && document.body.classList) {
      document.body.classList.toggle('android-device', this.isAndroid);
    }
    // Collapse #neuro-panel accordion initially across all platforms (minimized by default)
    if (typeof document.querySelector === 'function') {
      const neuroDetails = document.querySelector('#neuro-panel details');
      if (neuroDetails && typeof neuroDetails.removeAttribute === 'function') {
        neuroDetails.removeAttribute('open');
        neuroDetails.open = false;
      }
    }
  }

  addDomListener(el, type, handler) {
    if (!el) return;
    el.addEventListener(type, handler);
    this.boundListeners.push([el, type, handler]);
  }

  bindEvents() {
    this.addDomListener(this.button, 'click', () => {
      if (this.isAndroid) {
        this.requestSensorPermissionIfNeeded();
      }
      if (typeof this.callbacks.onStart === 'function') this.callbacks.onStart();
    });

    this.addDomListener(this.restartButton, 'click', () => {
      if (typeof this.callbacks.onRestart === 'function') this.callbacks.onRestart();
    });

    this.addDomListener(this.menuButton, 'click', () => {
      if (typeof this.callbacks.onGoToMenu === 'function') this.callbacks.onGoToMenu();
    });

    this.bindWorkflowSettingsForm();

    this.addDomListener(this.audioToggleBtn, 'click', () => {
      if (typeof this.callbacks.onToggleAudio === 'function') {
        const isMuted = this.callbacks.onToggleAudio();
        this.audioToggleBtn.textContent = isMuted ? '🔇 AUDIO: OFF' : '🔊 AUDIO: ON';
        this.audioToggleBtn.classList.toggle('muted', isMuted);
      }
    });

    const handleVrToggle = (e, fromPreflight = false) => {
      if (e && e.stopPropagation) e.stopPropagation();
      if (typeof this.callbacks.onToggleVR === 'function') {
        this.callbacks.onToggleVR(fromPreflight);
      }
    };
    this.addDomListener(this.vrEnterBtn, 'click', (e) => handleVrToggle(e, false));
    this.addDomListener(this.preflightVrBtn, 'click', (e) => handleVrToggle(e, true));

    if (this.vrNeuroPanelToggle) {
      if (this.vrNeuroPanelToggle.checked === undefined) {
        this.vrNeuroPanelToggle.checked = true;
      }
      this.addDomListener(this.vrNeuroPanelToggle, 'change', (e) => {
        const checked = !!(e && e.target && e.target.checked !== undefined
          ? e.target.checked
          : this.vrNeuroPanelToggle.checked);
        if (typeof this.callbacks.onToggleVrNeuroPanel === 'function') {
          this.callbacks.onToggleVrNeuroPanel(checked);
        }
      });
    }

    this.addDomListener(this.skipFamiliarBtn, 'click', (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      if (typeof this.callbacks.onSkipFamiliar === 'function') this.callbacks.onSkipFamiliar();
    });

    this.bindCardGroup('#ship-selector .selection-card', 'ship', (val) => {
      if (typeof this.callbacks.onSelectShip === 'function') this.callbacks.onSelectShip(val);
    });
    this.bindCardGroup('#space-selector .selection-card', 'space', (val) => {
      if (typeof this.callbacks.onSelectSpace === 'function') this.callbacks.onSelectSpace(val);
    });
    this.bindCardGroup('#pet-selector .selection-card', 'pet', (val) => {
      if (typeof this.callbacks.onSelectPet === 'function') this.callbacks.onSelectPet(val);
    });

    this.bindCardGroup('#vr-view-selector .selection-card', 'vrview', (val) => {
      if (typeof this.callbacks.onSelectVrView === 'function') this.callbacks.onSelectVrView(val);
    });
    this.bindCardGroup('#calibration-selector .selection-card', 'calibration', (val) => {
      if (typeof this.callbacks.onSelectCalibration === 'function') this.callbacks.onSelectCalibration(val);
    });

    this.bindAndroidTouchControls();
  }

  syncPreFlightCards({ ship, space, pet, vrView, calibration } = {}) {
    const syncGroup = (selector, attr, target) => {
      if (!target || typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const cards = document.querySelectorAll(selector);
      cards.forEach((c) => {
        const match = c.dataset && c.dataset[attr] === String(target);
        if (c.classList) c.classList.toggle('selected', !!match);
        if (typeof c.setAttribute === 'function') c.setAttribute('aria-checked', match ? 'true' : 'false');
      });
    };
    syncGroup('#ship-selector .selection-card', 'ship', ship);
    syncGroup('#space-selector .selection-card', 'space', space);
    syncGroup('#pet-selector .selection-card', 'pet', pet);
    syncGroup('#vr-view-selector .selection-card', 'vrview', vrView);
    syncGroup('#calibration-selector .selection-card', 'calibration', calibration);
  }

  bindWorkflowSettingsForm() {
    if (this.workflowToggleBtn && this.workflowForm) {
      if (this.workflowForm.hidden === undefined) {
        this.workflowForm.hidden = true;
      }
      this.addDomListener(this.workflowToggleBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        const openNow = !!this.workflowForm.hidden;
        this.workflowForm.hidden = !openNow;
        if (typeof this.workflowToggleBtn.setAttribute === 'function') {
          this.workflowToggleBtn.setAttribute('aria-expanded', openNow ? 'true' : 'false');
        }
        if (openNow && typeof this.workflowForm.scrollIntoView === 'function') {
          this.workflowForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }

    if (this.workflowForm) {
      this.addDomListener(this.workflowForm, 'submit', (e) => {
        if (e && e.preventDefault) e.preventDefault();
      });
    }

    for (const [elId, key, decimals] of this.workflowFieldMap) {
      const inputEl = document.getElementById(elId);
      if (!inputEl) continue;
      const isEnum = decimals < 0;
      const handleChange = () => {
        if (typeof this.callbacks.onUpdateWorkflowSettings === 'function') {
          const val = isEnum ? String(inputEl.value) : Number(inputEl.value);
          this.callbacks.onUpdateWorkflowSettings({ [key]: val });
        }
      };
      this.addDomListener(inputEl, 'input', handleChange);
      this.addDomListener(inputEl, 'change', handleChange);
    }

    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      const profileBtns = document.querySelectorAll('.workflow-profile-btn');
      profileBtns.forEach((btn) => {
        this.addDomListener(btn, 'click', (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          const preset = btn.dataset && btn.dataset.wfPreset;
          if (preset && typeof this.callbacks.onApplyWorkflowPreset === 'function') {
            this.callbacks.onApplyWorkflowPreset(preset);
          }
        });
      });
    }

    if (this.workflowResetBtn) {
      this.addDomListener(this.workflowResetBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (typeof this.callbacks.onResetWorkflowSettings === 'function') {
          this.callbacks.onResetWorkflowSettings();
        }
      });
    }
  }

  syncWorkflowSettingsUI(settings, activePreset = 'relaxed', presetLabel = 'Relaxed Default') {
    if (!settings) return;
    for (const [elId, key, decimals] of this.workflowFieldMap) {
      const val = settings[key];
      if (val === undefined) continue;
      const isEnum = decimals < 0;
      const formatted = isEnum
        ? String(val)
        : (decimals > 0 ? Number(val).toFixed(decimals) : String(Math.round(Number(val))));
      const inputEl = document.getElementById(elId);
      if (inputEl) inputEl.value = formatted;
      const outEl = document.getElementById(`${elId}-val`);
      if (outEl) {
        const enumLabels = {
          enclosed: 'Enclosed',
          minimal: 'Minimal',
          auto: 'Controllers Default (Auto)',
          controllers: 'Controllers Only',
          hands: 'Hand Gestures'
        };
        outEl.textContent = isEnum
          ? (enumLabels[formatted] || formatted)
          : (decimals === 2 ? `${formatted}x` : formatted);
      }
    }

    if (this.workflowPresetBadge) {
      this.workflowPresetBadge.textContent = presetLabel || 'Custom';
    }
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      const profileBtns = document.querySelectorAll('.workflow-profile-btn');
      profileBtns.forEach((btn) => {
        const match = btn.dataset && btn.dataset.wfPreset === activePreset;
        if (btn.classList) btn.classList.toggle('active', !!match);
      });
    }
  }

  syncVrNeuroPanelToggle(enabled) {
    if (this.vrNeuroPanelToggle) {
      this.vrNeuroPanelToggle.checked = !!enabled;
    }
  }

  setVREnterState(isXRActive) {
    if (this.vrEnterBtn) {
      this.vrEnterBtn.textContent = isXRActive ? '🥽 EXIT VR' : '🥽 VR MODE';
      this.vrEnterBtn.classList.toggle('active', !!isXRActive);
    }
  }

  setMobileGyroLookState(enabled) {
    this.setAndroidSensorState(enabled);
  }

  setAndroidSensorState(enabled) {
    if (this.androidLookBtn) {
      this.androidLookBtn.textContent = enabled ? '🧭 360°: ON' : '🧭 360°: OFF';
      if (this.androidLookBtn.classList) {
        this.androidLookBtn.classList.toggle('active', !!enabled);
      }
    }
    if (this.androidRecenterBtn) {
      this.androidRecenterBtn.hidden = !enabled;
    }
  }

  setAndroidVRState(inVR) {
    if (this.androidVrBtn) {
      this.androidVrBtn.textContent = inVR ? '↩ EXIT VR' : '🥽 VR 360°';
      if (this.androidVrBtn.classList) {
        this.androidVrBtn.classList.toggle('active', !!inVR);
      }
    }
  }

  requestSensorPermissionIfNeeded() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().catch(() => {});
      }
      if (typeof DeviceMotionEvent !== 'undefined' &&
          typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission().catch(() => {});
      }
    } catch (_) {}
  }

  bindAndroidTouchControls() {
    if (this.androidPauseBtn) {
      this.addDomListener(this.androidPauseBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (typeof this.callbacks.onTogglePause === 'function') {
          this.callbacks.onTogglePause();
        }
      });
    }
    if (this.androidLookBtn) {
      this.addDomListener(this.androidLookBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        this.requestSensorPermissionIfNeeded();
        if (typeof this.callbacks.onToggleAndroidSensor === 'function') {
          this.callbacks.onToggleAndroidSensor();
        } else if (typeof this.callbacks.onToggleMobileGyro === 'function') {
          this.callbacks.onToggleMobileGyro();
        }
      });
    }
    if (this.androidRecenterBtn) {
      this.addDomListener(this.androidRecenterBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        this.requestSensorPermissionIfNeeded();
        if (typeof this.callbacks.onRecenterAndroidSensor === 'function') {
          this.callbacks.onRecenterAndroidSensor();
        }
      });
    }
    if (this.androidVrBtn) {
      this.addDomListener(this.androidVrBtn, 'click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        this.requestSensorPermissionIfNeeded();
        if (typeof this.callbacks.onToggleAndroidVR === 'function') {
          this.callbacks.onToggleAndroidVR();
        }
      });
    }

    const stick = this.touchJoystick;
    if (!stick) return;

    const updateFromPointer = (clientX, clientY) => {
      const rect = typeof stick.getBoundingClientRect === 'function'
        ? stick.getBoundingClientRect()
        : { left: 0, top: 0, width: 112, height: 112 };
      const width = rect.width || 112;
      const height = rect.height || 112;
      const cx = rect.left + width * 0.5;
      const cy = rect.top + height * 0.5;
      const maxRadius = Math.max(24, width * 0.36);

      let dx = Number(clientX) - cx;
      let dy = Number(clientY) - cy;
      if (!Number.isFinite(dx)) dx = 0;
      if (!Number.isFinite(dy)) dy = 0;

      const rawDist = Math.hypot(dx, dy);
      if (rawDist > maxRadius) {
        const scale = maxRadius / rawDist;
        dx *= scale;
        dy *= scale;
      }

      if (this.touchJoystickKnob && this.touchJoystickKnob.style) {
        this.touchJoystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }

      const rawNorm = Math.min(1, rawDist / maxRadius);
      const deadzone = 0.08;
      let outX = 0;
      let outY = 0;
      if (rawNorm > deadzone && rawDist > 0.0001) {
        const scaledMag = (rawNorm - deadzone) / (1 - deadzone);
        outX = (dx / Math.hypot(dx, dy)) * scaledMag;
        outY = (-dy / Math.hypot(dx, dy)) * scaledMag;
      }

      if (Math.hypot(outX, outY) > 0.05) {
        this.setLastKey('STICK');
      }
      if (typeof this.callbacks.onTouchJoystick === 'function') {
        this.callbacks.onTouchJoystick(outX, outY);
      }
    };

    const onDown = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (this.joystickActive && this.joystickPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== this.joystickPointerId) {
        return;
      }
      this.joystickActive = true;
      this.joystickPointerId = (e && e.pointerId !== undefined) ? e.pointerId : 'mouse';
      if (stick.setPointerCapture && e && e.pointerId !== undefined) {
        try { stick.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (stick.classList) stick.classList.add('active');
      updateFromPointer(e ? e.clientX : 56, e ? e.clientY : 56);
    };

    const onMove = (e) => {
      if (!this.joystickActive) return;
      if (this.joystickPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== this.joystickPointerId) {
        return;
      }
      if (e && e.preventDefault) e.preventDefault();
      updateFromPointer(e ? e.clientX : 56, e ? e.clientY : 56);
    };

    const onEnd = (e) => {
      if (!this.joystickActive) return;
      if (this.joystickPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== this.joystickPointerId) {
        return;
      }
      if (e && e.preventDefault) e.preventDefault();
      this.clearTouchButtonStates();
    };

    this.addDomListener(stick, 'pointerdown', onDown);
    this.addDomListener(stick, 'pointermove', onMove);
    this.addDomListener(stick, 'pointerup', onEnd);
    this.addDomListener(stick, 'pointercancel', onEnd);
    this.addDomListener(stick, 'lostpointercapture', onEnd);
    this.addDomListener(stick, 'contextmenu', (e) => {
      if (e && e.preventDefault) e.preventDefault();
    });
  }

  clearTouchButtonStates() {
    this.joystickActive = false;
    this.joystickPointerId = null;
    if (this.touchJoystick && this.touchJoystick.classList) {
      this.touchJoystick.classList.remove('active');
    }
    if (this.touchJoystickKnob && this.touchJoystickKnob.style) {
      this.touchJoystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (typeof this.callbacks.onTouchJoystick === 'function') {
      this.callbacks.onTouchJoystick(0, 0);
    }
  }

  bindCardGroup(selector, dataAttr, onSelect) {
    const cards = document.querySelectorAll(selector);
    cards.forEach(card => {
      const selectCard = () => {
        cards.forEach(c => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        onSelect(card.dataset[dataAttr]);
      };
      this.addDomListener(card, 'click', selectCard);
      this.addDomListener(card, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectCard();
        }
      });
    });
  }

  setLastKey(label) {
    if (this.lastKeyEl) {
      this.lastKeyEl.textContent = label;
    }
  }

  setCockpitFog(opacityStr) {
    if (this.cockpitFog) {
      this.cockpitFog.style.opacity = String(opacityStr);
    }
  }

  updatePetBadge(selectedPet, petUpgraded) {
    const isNone = selectedPet === 'none';
    const isDrone = selectedPet === 'drone';
    if (this.petIndicator) {
      if (isNone && !petUpgraded) {
        this.petIndicator.hidden = true;
      } else {
        this.petIndicator.hidden = false;
        this.petIndicator.textContent = isDrone ? '🤖 DRONE COMPANION' : '🐱 ASTRO-CAT COMPANION';
      }
    }
  }

  setStatePresentation(state, { safeDockActive, familiarActive }) {
    document.body.classList.toggle('playing', state === 'playing');
    document.body.classList.toggle('paused', state === 'paused');
    document.body.classList.toggle('breach', state === 'breach');
    document.body.classList.toggle('completed', state === 'completed');
    document.body.classList.toggle('gameover', state === 'breach' || state === 'completed' || state === 'gameover');
    document.body.classList.toggle('safedock', safeDockActive);

    const labels = {
      ready: 'STANDBY',
      playing: safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : (familiarActive ? 'GETTING FAMILIAR' : 'IN FLIGHT'),
      paused: 'PAUSED',
      breach: 'HULL RECOVERY',
      completed: 'MISSION ACCOMPLISHED',
      gameover: 'FLIGHT COMPLETED'
    };
    if (this.statusEl) {
      this.statusEl.textContent = labels[state] || state.toUpperCase();
    }
    const hideSelectors = (state === 'paused' || state === 'breach' || state === 'completed' || state === 'gameover');
    if (this.preflightSelection) {
      this.preflightSelection.hidden = hideSelectors;
    }
    if (this.workflowEntry) {
      this.workflowEntry.hidden = (state !== 'ready');
    }

    // Android-only controls visibility & Pause/Continue state
    const showAndroidControls = this.isAndroid && (state === 'playing' || state === 'paused');
    if (this.androidControls) {
      this.androidControls.hidden = !showAndroidControls;
    }
    if (this.touchJoystick) {
      this.touchJoystick.hidden = (state !== 'playing');
    }
    if (this.androidVrBtn) {
      this.androidVrBtn.hidden = (state !== 'playing');
    }
    if (this.androidLookBtn) {
      this.androidLookBtn.hidden = (state !== 'playing');
    }
    if (this.androidRecenterBtn) {
      const lookActive = !!(
        this.androidLookBtn &&
        this.androidLookBtn.classList &&
        (typeof this.androidLookBtn.classList.contains === 'function'
          ? this.androidLookBtn.classList.contains('active')
          : this.androidLookBtn.classList.has('active'))
      );
      this.androidRecenterBtn.hidden = (state !== 'playing') || !lookActive;
    }
    if (this.androidPauseBtn) {
      this.androidPauseBtn.hidden = !showAndroidControls;
      this.androidPauseBtn.textContent = state === 'paused' ? '▶ CONTINUE' : '⏸ PAUSE';
    }
    if (state !== 'playing' || safeDockActive) {
      this.clearTouchButtonStates();
    }
  }

  showOverlay({ title, description, buttonText, showRestart = false, restartText = '↺ RESTART MISSION', showMenu = false, menuText = '⌂ GO TO MENU', icon = '✦' }) {
    if (this.panelIcon && icon !== undefined) this.panelIcon.textContent = icon;
    if (this.title && title !== undefined) this.title.textContent = title;
    if (this.description && description !== undefined) this.description.textContent = description;
    if (this.button && buttonText !== undefined) this.button.textContent = buttonText;
    if (this.restartButton) {
      this.restartButton.hidden = !showRestart;
      this.restartButton.textContent = restartText;
    }
    if (this.menuButton) {
      this.menuButton.hidden = !showMenu;
      this.menuButton.textContent = menuText;
    }
    if (this.screen) this.screen.hidden = false;
  }

  hideOverlay() {
    if (this.screen) this.screen.hidden = true;
    if (this.button && this.button.blur) this.button.blur();
  }

  showFamiliarBanner(secondsRemaining, options = {}) {
    if (this.familiarBanner) this.familiarBanner.hidden = false;
    this.updateFamiliarCountdown(secondsRemaining, options);
  }

  updateFamiliarCountdown(secondsRemaining, options = {}) {
    const isEeg = options && options.calibrationMode === 'eeg';
    const elapsedSec = options && options.elapsedSec ? options.elapsedSec : 0;
    const eegCalib = options && options.eegCalibration ? options.eegCalibration : null;
    const liveCalibActive = Boolean(isEeg && eegCalib && eegCalib.active);

    if (this.familiarTitle) {
      this.familiarTitle.textContent = isEeg
        ? '✦ EEG BASELINE CALIBRATION · 60 CLEAN WINDOWS ✦'
        : '✦ PRE-FLIGHT CALIBRATION · OBSTACLE-FREE WARMUP ✦';
    }

    if (liveCalibActive) {
      const isEmotiv = eegCalib.device === 'emotiv';
      const target = Number.isFinite(eegCalib.target) && eegCalib.target > 0 ? eegCalib.target : (isEmotiv ? 100 : 60);
      const windows = Number.isFinite(eegCalib.windows) ? Math.max(0, Math.min(target, eegCalib.windows)) : 0;
      const pct = isEmotiv
        ? Math.round(Math.max(0, Math.min(100, eegCalib.progressPct ?? windows)))
        : Math.round((windows / target) * 100);
      const st = eegCalib.status;
      const needsFit = st === 'signal_rejected' || st === 'invalid_spectrum' || !!eegCalib.contactHint;

      if (isEmotiv) {
        if (this.familiarTitle) {
          this.familiarTitle.textContent = '✦ EMOTIV INSIGHT · 20s RESTING CALIBRATION ✦';
        }
        let subText = `Look around 360° freely with zero obstacles — Emotiv resting calibration (${pct}%)`;
        if (st === 'waiting') subText = 'Waiting for Emotiv Insight headset stream — zero obstacles yet.';
        else if (st === 'ready' && !eegCalib.calibrated) subText = 'Emotiv live! Click CAL 20s to calibrate baseline, or press Space to launch.';
        else if (st === 'ready' && eegCalib.calibrated) subText = 'Emotiv baseline locked! Launching asteroid corridor…';
        else if (needsFit) subText = `${eegCalib.contactHint} — keep still, jaw loose (${pct}%).`;
        else if (st === 'server_lost' || st === 'error') subText = eegCalib.message || 'Emotiv stream interrupted — press Space to launch.';
        if (this.familiarSub) this.familiarSub.textContent = subText;
        if (this.familiarCountdownLabel) this.familiarCountdownLabel.textContent = 'EMOTIV CALIBRATION:';
        if (this.familiarCountdownSec) {
          this.familiarCountdownSec.textContent = `${pct}% · ${Math.floor(Math.max(0, elapsedSec))}s`;
        }
      } else {
        let subText = `Look around 360° freely with zero obstacles — Collecting clean windows (${windows}/${target})`;
        if (st === 'waiting') {
          subText = 'Waiting for Muse 2 EEG stream — No obstacles will spawn until calibration finishes';
        } else if (st === 'warmup' || st === 'artifact_calibration') {
          subText = 'Checking signal quality — Keep still and blink normally while exploring 360° space';
        } else if (needsFit) {
          subText = `${eegCalib.contactHint || 'Keep still for clean EEG'} — Waiting for clean windows (${windows}/${target})`;
        } else if (st === 'server_lost' || st === 'error' || st === 'ended') {
          subText = eegCalib.message || 'EEG stream interrupted — Still obstacle-free; reconnect or press Space to launch';
        } else if (st === 'ready') {
          subText = 'Baseline locked! Entering asteroid corridor…';
        }
        if (this.familiarSub) this.familiarSub.textContent = subText;
        if (this.familiarCountdownLabel) this.familiarCountdownLabel.textContent = 'CLEAN WINDOWS:';
        if (this.familiarCountdownSec) {
          this.familiarCountdownSec.textContent = `${windows} / ${target} (${pct}%) · ${Math.floor(Math.max(0, elapsedSec))}s`;
        }
      }
      if (this.familiarProgressTrack) this.familiarProgressTrack.hidden = false;
      if (this.familiarProgressFill) {
        if (this.familiarProgressFill.style) this.familiarProgressFill.style.width = `${pct}%`;
        if (this.familiarProgressFill.classList) {
          this.familiarProgressFill.classList.toggle('is-check-fit', needsFit);
        }
      }
      if (this.skipFamiliarBtn) {
        this.skipFamiliarBtn.textContent = 'SKIP & LAUNCH [SPACE] ▶';
      }
      return;
    }

    if (this.familiarProgressTrack) this.familiarProgressTrack.hidden = true;
    if (this.familiarProgressFill && this.familiarProgressFill.classList) {
      this.familiarProgressFill.classList.remove('is-check-fit');
    }
    if (this.familiarSub) {
      this.familiarSub.textContent = isEeg
        ? 'Look around 360° freely with zero obstacles — Connect Muse 2 for 60-window baseline, or press Space / Finish anytime'
        : 'Move freely with WASD / Stick / Head-Tilt to get used to your spacecraft before asteroids arrive';
    }
    if (this.familiarCountdownLabel) {
      this.familiarCountdownLabel.textContent = isEeg ? 'CALIBRATION ELAPSED:' : 'LAUNCHING IN:';
    }
    if (this.familiarCountdownSec) {
      if (isEeg) {
        this.familiarCountdownSec.textContent = `${Math.floor(Math.max(0, elapsedSec))}s · UNLIMITED`;
      } else {
        this.familiarCountdownSec.textContent = `${Math.ceil(Math.max(0, secondsRemaining))}s`;
      }
    }
    if (this.skipFamiliarBtn) {
      this.skipFamiliarBtn.textContent = isEeg
        ? 'FINISH EEG CALIBRATION [SPACE] ▶'
        : 'START IMMEDIATELY [SPACE] ▶';
    }
  }

  hideFamiliarBanner() {
    if (this.familiarBanner) this.familiarBanner.hidden = true;
  }

  showSafeDockBanner() {
    if (this.safeDockBanner) this.safeDockBanner.hidden = false;
  }

  updateSafeDockTimer(secondsRemaining) {
    if (this.safeDockTimerEl) {
      this.safeDockTimerEl.textContent = `${Math.ceil(secondsRemaining)}s`;
    }
  }

  hideSafeDockBanner() {
    if (this.safeDockBanner) this.safeDockBanner.hidden = true;
  }

  showShieldWaveBanner() {
    if (!this.shieldWaveBanner) return;
    this.shieldWaveBanner.hidden = false;
    clearTimeout(this.shieldBannerTimeout);
    this.shieldBannerTimeout = setTimeout(() => {
      if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
    }, 2600);
  }

  hideShieldWaveBanner() {
    clearTimeout(this.shieldBannerTimeout);
    if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
  }

  showUpgradeToast(titleText, descText, blocked = false) {
    if (!this.upgradeToastBanner || blocked) return;
    if (this.upgradeToastName) this.upgradeToastName.textContent = titleText;
    if (this.upgradeToastDesc) this.upgradeToastDesc.textContent = descText;

    this.upgradeToastBanner.hidden = false;
    clearTimeout(this.upgradeBannerTimeout);
    this.upgradeBannerTimeout = setTimeout(() => {
      if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;
    }, 2800);
  }

  hideUpgradeToast() {
    clearTimeout(this.upgradeBannerTimeout);
    if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;
  }

  triggerImpactFlash() {
    document.body.classList.add('impact');
    clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => document.body.classList.remove('impact'), 200);
  }

  resetAllBanners() {
    this.hideFamiliarBanner();
    this.hideSafeDockBanner();
    this.hideShieldWaveBanner();
    this.hideUpgradeToast();
    document.body.classList.remove('impact', 'safedock', 'breach', 'completed');
    clearTimeout(this.flashTimeout);
  }

  syncHudState({
    state = 'ready',
    passed = 0,
    hits = 0,
    maxHullHits = 5,
    elapsed = 0,
    points = 0,
    level = 1,
    progress = 0,
    maxLevel = 24,
    is2xMultiplier = false,
    safeDockActive = false,
    familiarActive = false,
    calibrationMode = 'standard',
    shipUpgrades = {},
    selectedPet = 'cat'
  }) {
    if (this.passedEl) this.passedEl.textContent = passed.toLocaleString('en-US');
    if (this.hitsEl) {
      this.hitsEl.textContent = safeDockActive ? 'SAFE DOCK' : (familiarActive ? 'CALIBRATING' : `${hits} / ${maxHullHits}`);
    }
    if (this.statusEl && state === 'playing') {
      this.statusEl.textContent = safeDockActive
        ? 'AUTOPILOT (SAFE DOCK)'
        : (familiarActive ? (calibrationMode === 'eeg' ? 'EEG CALIBRATION' : 'GETTING FAMILIAR') : 'IN FLIGHT');
    }
    if (this.pointsEl) this.pointsEl.textContent = points.toLocaleString('en-US');

    const seconds = Math.floor(elapsed);
    if (this.timerEl) {
      this.timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    if (this.progressBar) {
      this.progressBar.style.width = `${Math.min(100, progress)}%`;
    }
    if (this.progressPctEl) {
      this.progressPctEl.textContent = `${Math.round(progress)}%`;
    }
    if (this.levelEl) {
      this.levelEl.textContent = `LVL ${level}/${maxLevel}`;
    }

    if (this.multiplierBadge) {
      this.multiplierBadge.classList.toggle('active', !!is2xMultiplier);
      this.multiplierBadge.textContent = is2xMultiplier ? '×2.0 FLOW ACTIVE' : '×1.0 STANDARD';
    }

    if (this.chipWings) this.chipWings.classList.toggle('unlocked', !!shipUpgrades.wings);
    if (this.chipEngine) this.chipEngine.classList.toggle('unlocked', !!shipUpgrades.engine);
    if (this.chipShield) this.chipShield.classList.toggle('unlocked', !!shipUpgrades.shield);
    if (this.chipPet) this.chipPet.classList.toggle('unlocked', !!shipUpgrades.pet || selectedPet !== 'none');
  }

  destroy() {
    clearTimeout(this.flashTimeout);
    clearTimeout(this.upgradeBannerTimeout);
    clearTimeout(this.shieldBannerTimeout);
    for (const [el, type, handler] of this.boundListeners) {
      el.removeEventListener(type, handler);
    }
    this.boundListeners = [];
  }
}

window.GameHudUI = GameHudUI;
