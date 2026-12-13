/* Stage 4 / Quest 3 Initialization: WebXR Touch Plus Controller + Hand Gesture Driver
 * Connects Meta Quest 3 Left/Right controllers (`oculus-touch-controls`) AND optional WebXR
 * Hand Tracking (`hand-tracking-controls`), strictly keeping Controllers as the primary default
 * and activating Hand Gestures automatically ONLY when controllers are absent (or via Dev setting):
 *
 * Touch Plus Controllers (Default):
 * - Left & Right Thumbsticks     -> Analog 2D ship steering
 * - Right A / Trigger / B / Grip -> Launch/Resume, Calibration/Pause, Restart
 * - Left X / Y / Trig / Grip / L3-> 5 Judge Quick Test Presets + Signal Reset
 *
 * Hand Gestures (Automatic Fallback when no controllers detected, or Dev override):
 * - Either Hand Ray + Pinch Tap  -> Click any VR menu or paused Judge Neuro UI card
 * - Right Hand Hold Pinch + Move -> Virtual Air-Joystick ship steering (rig-relative)
 * - Left Hand Quick Pinch        -> Skip Warmup / Finish EEG Calibration / Toggle Pause */
class XRInputController {
  constructor(sceneEl, shipController, callbacks = {}) {
    this.sceneEl = sceneEl;
    this.ship = shipController;
    this.callbacks = callbacks;
    this.deadzone = 0.15;

    this.xrInputModePreference = 'auto'; // 'auto' | 'controllers' | 'hands'
    this.activeInputSource = 'controllers'; // 'controllers' | 'hands'
    this.handsDetectedInSession = false;

    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };
    this.handStick = { x: 0, y: 0 };
    this.menuPointerActive = false;
    this.hoveredByHand = { left: null, right: null };
    this.hoveredByHandTracking = { left: null, right: null };
    this.handPinchState = {
      left: { active: false, anchor: null },
      right: { active: false, anchor: null }
    };
    this.lastLeftPinchActionAt = 0;

    this.leftHandEl = document.getElementById('left-hand');
    this.rightHandEl = document.getElementById('right-hand');
    this.leftHandTrackingEl = document.getElementById('left-hand-tracking');
    this.rightHandTrackingEl = document.getElementById('right-hand-tracking');
    this.boundListeners = [];
    this._boundXrSession = null;
    this._onInputSourcesChange = () => this.evaluateInputSources();
    this._handDetectTimer = null;

    this.rayOrigins = {
      left:  { origin: { x: 0.0065,  y: -0.0186, z: -0.05 }, direction: { x: 0.1239,  y: -0.5944, z: -0.7946 } },
      right: { origin: { x: -0.0065, y: -0.0186, z: -0.05 }, direction: { x: -0.1239, y: -0.5944, z: -0.7946 } }
    };

    this.bindHand(this.leftHandEl, 'left');
    this.bindHand(this.rightHandEl, 'right');
    this.bindHandTracking(this.leftHandTrackingEl, 'left');
    this.bindHandTracking(this.rightHandTrackingEl, 'right');
    this.bindSceneXrLifecycle();
    this.bindClickableCards();
    this.applyAllPointerConfigs();
  }

  inspectSessionInputSources() {
    const session = this.sceneEl && this.sceneEl.xrSession;
    const sources = (session && session.inputSources) ? Array.from(session.inputSources) : [];
    let controllerCount = 0;
    let handCount = 0;

    for (const src of sources) {
      if (!src) continue;
      if (src.hand) {
        handCount++;
      } else {
        const hasControllerProfile = Array.isArray(src.profiles) &&
          src.profiles.some((p) => !String(p).toLowerCase().includes('hand'));
        if (src.gamepad || hasControllerProfile || sources.length > 0) {
          controllerCount++;
        }
      }
    }
    return { controllerCount, handCount };
  }

  resolveActiveInputMode() {
    if (this.xrInputModePreference === 'hands') return 'hands';
    if (this.xrInputModePreference === 'controllers') return 'controllers';

    // 'auto' mode: Touch controllers ALWAYS win when present; hands turn on ONLY when absent
    const { controllerCount, handCount } = this.inspectSessionInputSources();
    if (controllerCount > 0) return 'controllers';
    if (handCount > 0 || this.handsDetectedInSession) return 'hands';
    return 'controllers';
  }

  setInputModePreference(pref) {
    const valid = ['auto', 'controllers', 'hands'];
    this.xrInputModePreference = valid.includes(pref) ? pref : 'auto';
    if (this.xrInputModePreference === 'controllers') {
      this.handsDetectedInSession = false;
    }
    this.evaluateInputSources(true);
    return this.activeInputSource;
  }

  syncSessionSourceListener() {
    const session = this.sceneEl && this.sceneEl.xrSession;
    if (session && session !== this._boundXrSession) {
      if (this._boundXrSession && typeof this._boundXrSession.removeEventListener === 'function') {
        this._boundXrSession.removeEventListener('inputsourceschange', this._onInputSourcesChange);
      }
      this._boundXrSession = session;
      if (typeof session.addEventListener === 'function') {
        session.addEventListener('inputsourceschange', this._onInputSourcesChange);
      }
    } else if (!session && this._boundXrSession) {
      if (typeof this._boundXrSession.removeEventListener === 'function') {
        this._boundXrSession.removeEventListener('inputsourceschange', this._onInputSourcesChange);
      }
      this._boundXrSession = null;
    }
  }

  evaluateInputSources(forceNotify = false) {
    this.syncSessionSourceListener();
    const prev = this.activeInputSource;
    const next = this.resolveActiveInputMode();
    this.activeInputSource = next;

    if (prev !== next) {
      this.resetAxes();
      this.hoveredByHand.left = null;
      this.hoveredByHand.right = null;
      this.hoveredByHandTracking.left = null;
      this.hoveredByHandTracking.right = null;
    }

    this.applyAllPointerConfigs();

    if ((prev !== next || forceNotify) && typeof this.callbacks.onInputModeChanged === 'function') {
      this.callbacks.onInputModeChanged(next, this.xrInputModePreference);
    }
  }

  bindSceneXrLifecycle() {
    if (!this.sceneEl) return;
    this.addListener(this.sceneEl, 'enter-vr', () => {
      this.handsDetectedInSession = false;
      this.evaluateInputSources();
      clearTimeout(this._handDetectTimer);
      this._handDetectTimer = setTimeout(() => this.evaluateInputSources(), 600);
    });
    this.addListener(this.sceneEl, 'exit-vr', () => {
      clearTimeout(this._handDetectTimer);
      this.handsDetectedInSession = false;
      this.resetAxes();
      this.evaluateInputSources();
    });
    this.addListener(this.sceneEl, 'controllerconnected', () => this.evaluateInputSources());
    this.addListener(this.sceneEl, 'controllerdisconnected', () => this.evaluateInputSources());
  }

  applyRaycasterConfig(handEl, side, isHandEntity = false) {
    if (!handEl || typeof handEl.setAttribute !== 'function') return;
    const entityEnabled = isHandEntity
      ? (this.activeInputSource === 'hands')
      : (this.activeInputSource === 'controllers');
    const showRay = this.menuPointerActive && entityEnabled;

    if (!isHandEntity) {
      const cfg = this.rayOrigins[side] || this.rayOrigins.right;
      const orig = cfg.origin;
      const dir = cfg.direction;
      const rcStr = `objects: .vr-clickable; origin: ${orig.x} ${orig.y} ${orig.z}; direction: ${dir.x} ${dir.y} ${dir.z}; near: 0.04; far: 12; showLine: ${showRay}; lineColor: #55ecff; lineOpacity: 0.85`;
      handEl.setAttribute('raycaster', rcStr);
    } else {
      const rcStr = `objects: .vr-clickable; interval: 0; far: 12; showLine: ${showRay}; lineColor: #4df8be; lineOpacity: 0.85`;
      handEl.setAttribute('raycaster', rcStr);
    }
    handEl.setAttribute('visible', entityEnabled);
    if (handEl.object3D) {
      handEl.object3D.visible = entityEnabled;
    }
    handEl.setAttribute('line', `visible: ${showRay}`);
  }

  applyAllPointerConfigs() {
    this.applyRaycasterConfig(this.leftHandEl, 'left', false);
    this.applyRaycasterConfig(this.rightHandEl, 'right', false);
    this.applyRaycasterConfig(this.leftHandTrackingEl, 'left', true);
    this.applyRaycasterConfig(this.rightHandTrackingEl, 'right', true);
  }

  setMenuPointerActive(active) {
    this.menuPointerActive = !!active;
    this.applyAllPointerConfigs();
    if (!this.menuPointerActive) {
      this.hoveredByHand.left = null;
      this.hoveredByHand.right = null;
      this.hoveredByHandTracking.left = null;
      this.hoveredByHandTracking.right = null;
    }
  }

  getActiveHoveredTarget(handEl, side, isHandEntity = false) {
    if (handEl && handEl.components && handEl.components.raycaster &&
        Array.isArray(handEl.components.raycaster.intersectedEls) &&
        handEl.components.raycaster.intersectedEls.length > 0) {
      return handEl.components.raycaster.intersectedEls[0];
    }
    return (isHandEntity ? this.hoveredByHandTracking[side] : this.hoveredByHand[side]) || null;
  }

  dispatchRayClick(targetEl) {
    if (!targetEl) return false;
    const action = (targetEl.dataset && targetEl.dataset.vrAction) ||
                   (typeof targetEl.getAttribute === 'function' && targetEl.getAttribute('data-vr-action'));
    if (!action) return false;
    if (typeof this.callbacks.onMenuAction === 'function') {
      this.callbacks.onMenuAction(action);
      this.pulseHaptics(0.20, 35);
      return true;
    }
    return false;
  }

  bindClickableCards() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    const cards = Array.from(document.querySelectorAll('.vr-clickable') || []);
    for (const card of cards) {
      this.addListener(card, 'click', () => {
        this.dispatchRayClick(card);
      });
    }
  }

  addListener(el, type, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(type, fn);
    this.boundListeners.push([el, type, fn]);
  }

  applyDeadzone(x, y) {
    const mag = Math.hypot(x, y);
    if (mag < this.deadzone) return { x: 0, y: 0 };
    const scaled = Math.min(1.0, (mag - this.deadzone) / (1.0 - this.deadzone));
    return {
      x: (x / mag) * scaled,
      y: (y / mag) * scaled
    };
  }

  syncAnalogToShip() {
    if (!this.ship || typeof this.ship.setAnalogInput !== 'function') return;
    let ax = this.leftStick.x + this.rightStick.x + this.handStick.x;
    let ay = this.leftStick.y + this.rightStick.y + this.handStick.y;
    const mag = Math.hypot(ax, ay);
    if (mag > 1.0) {
      ax /= mag;
      ay /= mag;
    }
    this.ship.setAnalogInput(ax, ay);
  }

  _getRigLocalHandPoint(handEl, evt) {
    const detailPos = evt && evt.detail && evt.detail.position;
    const objPos = handEl && handEl.object3D && handEl.object3D.position;
    const raw = (detailPos && detailPos.x !== undefined) ? detailPos : (objPos || { x: 0, y: 0, z: 0 });
    const rigPos = (this.ship && this.ship.camera && this.ship.camera.position) || { x: 0, y: 0, z: 0 };
    return {
      x: (Number(raw.x) || 0) - (Number(rigPos.x) || 0),
      y: (Number(raw.y) || 0) - (Number(rigPos.y) || 0),
      z: (Number(raw.z) || 0) - (Number(rigPos.z) || 0)
    };
  }

  bindHandTracking(handEl, side) {
    if (!handEl) return;

    this.addListener(handEl, 'hand-tracking-extras-ready', () => {
      this.handsDetectedInSession = true;
      this.evaluateInputSources();
    });

    this.addListener(handEl, 'raycaster-intersection', (evt) => {
      const els = evt && evt.detail && evt.detail.els;
      this.hoveredByHandTracking[side] = (els && els.length > 0) ? els[0] : null;
    });

    this.addListener(handEl, 'raycaster-intersection-cleared', () => {
      this.hoveredByHandTracking[side] = null;
    });

    this.addListener(handEl, 'pinchstarted', (evt) => {
      this.handsDetectedInSession = true;
      this.evaluateInputSources();
      if (this.activeInputSource !== 'hands') return;

      // Menu / Paused Neuro UI interaction: Pinch clicks any hovered card
      if (this.menuPointerActive) {
        const hovered = this.getActiveHoveredTarget(handEl, side, true);
        if (hovered && this.dispatchRayClick(hovered)) {
          return;
        }
      }

      if (side === 'right') {
        this.handPinchState.right = {
          active: true,
          anchor: this._getRigLocalHandPoint(handEl, evt)
        };
      } else {
        const now = Date.now();
        if (now - this.lastLeftPinchActionAt < 450) return;
        this.lastLeftPinchActionAt = now;
        this.handPinchState.left.active = true;
        if (typeof this.callbacks.onHandLeftQuickPinch === 'function') {
          this.callbacks.onHandLeftQuickPinch();
        }
      }
    });

    this.addListener(handEl, 'pinchmoved', (evt) => {
      if (this.activeInputSource !== 'hands' || side !== 'right') return;
      const state = this.handPinchState.right;
      if (!state.active || !state.anchor) return;

      const cur = this._getRigLocalHandPoint(handEl, evt);
      const dx = cur.x - state.anchor.x;
      const dy = cur.y - state.anchor.y;
      const maxThrow = 0.12;
      const deadzoneMeters = 0.018;
      const dist = Math.hypot(dx, dy);

      if (dist <= deadzoneMeters) {
        this.handStick = { x: 0, y: 0 };
      } else {
        const norm = Math.min(1.0, (dist - deadzoneMeters) / (maxThrow - deadzoneMeters));
        this.handStick = {
          x: (dx / dist) * norm,
          y: (dy / dist) * norm
        };
      }
      this.syncAnalogToShip();
    });

    this.addListener(handEl, 'pinchended', () => {
      this.handPinchState[side] = { active: false, anchor: null };
      if (side === 'right') {
        this.handStick = { x: 0, y: 0 };
        this.syncAnalogToShip();
      }
    });
  }

  bindHand(handEl, side) {
    if (!handEl) return;

    this.addListener(handEl, 'thumbstickmoved', (evt) => {
      if (this.activeInputSource !== 'controllers') return;
      const detail = (evt && evt.detail) || {};
      const rawX = Number(detail.x) || 0;
      // Oculus/WebXR thumbstick Y is +1 down, -1 up -> invert so pushing up (+Y) climbs up
      const rawY = -(Number(detail.y) || 0);
      const filtered = this.applyDeadzone(rawX, rawY);

      if (side === 'left') {
        this.leftStick = filtered;
      } else {
        this.rightStick = filtered;
      }
      this.syncAnalogToShip();
    });

    const onPrimary = () => {
      if (typeof this.callbacks.onPrimaryAction === 'function') {
        this.callbacks.onPrimaryAction();
      }
    };
    const onPauseToggle = () => {
      if (typeof this.callbacks.onTogglePause === 'function') {
        this.callbacks.onTogglePause();
      }
    };
    const onBButton = () => {
      if (typeof this.callbacks.onBButtonAction === 'function') {
        this.callbacks.onBButtonAction();
      } else {
        onPauseToggle();
      }
    };
    const onSecondaryRestart = () => {
      if (typeof this.callbacks.onRestartAction === 'function') {
        this.callbacks.onRestartAction();
      }
    };
    const onPreset = (presetName) => {
      if (typeof this.callbacks.onNeuroPreset === 'function') {
        this.callbacks.onNeuroPreset(presetName);
      }
    };

    // Dynamically adopt hardware-calibrated WebXR controller pointer ray on connect (Meta Quest 3 Touch Plus, Quest 2, etc.)
    this.addListener(handEl, 'controllermodelready', (evt) => {
      const rayOrigin = evt && evt.detail && evt.detail.rayOrigin;
      if (rayOrigin && rayOrigin.origin && rayOrigin.direction) {
        this.rayOrigins[side] = {
          origin: { ...rayOrigin.origin },
          direction: { ...rayOrigin.direction }
        };
      }
      this.evaluateInputSources();
    });

    this.addListener(handEl, 'raycaster-intersection', (evt) => {
      const els = evt && evt.detail && evt.detail.els;
      this.hoveredByHand[side] = (els && els.length > 0) ? els[0] : null;
    });
    this.addListener(handEl, 'raycaster-intersection-cleared', () => {
      this.hoveredByHand[side] = null;
    });

    if (side === 'left') {
      // Left Touch Controller: Ray menu click when hovering in VR menu; otherwise 5 Judge Quick Test Presets
      this.addListener(handEl, 'xbuttondown', () => onPreset('flow'));
      this.addListener(handEl, 'ybuttondown', () => onPreset('adhd_inattention'));
      this.addListener(handEl, 'triggerdown', () => {
        if (this.menuPointerActive && this.dispatchRayClick(this.getActiveHoveredTarget(handEl, side, false))) {
          return;
        }
        onPreset('high_fatigue');
      });
      this.addListener(handEl, 'gripdown', () => onPreset('distractor_storm'));
      this.addListener(handEl, 'thumbstickdown', () => onPreset('reset'));
    } else {
      // Right Touch Controller: Ray menu click when hovering in VR menu; otherwise Flight & Lifecycle buttons
      this.addListener(handEl, 'abuttondown', onPrimary);
      this.addListener(handEl, 'triggerdown', () => {
        if (this.menuPointerActive && this.dispatchRayClick(this.getActiveHoveredTarget(handEl, side, false))) {
          return;
        }
        onPrimary();
      });
      this.addListener(handEl, 'bbuttondown', onBButton);
      this.addListener(handEl, 'gripdown', onSecondaryRestart);
      this.addListener(handEl, 'thumbstickdown', onSecondaryRestart);
    }
  }

  resetAxes() {
    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };
    this.handStick = { x: 0, y: 0 };
    this.handPinchState.left = { active: false, anchor: null };
    this.handPinchState.right = { active: false, anchor: null };
    this.syncAnalogToShip();
  }

  pulseHaptics(intensity = 0.5, durationMs = 90) {
    if (this.activeInputSource === 'hands') return false;
    const session = this.sceneEl && this.sceneEl.xrSession;
    if (!session || !session.inputSources) return false;

    let pulsed = false;
    for (const source of session.inputSources) {
      const gp = source && source.gamepad;
      const actuators = gp && gp.hapticActuators;
      if (actuators && actuators.length > 0 && typeof actuators[0].pulse === 'function') {
        try {
          actuators[0].pulse(Math.max(0, Math.min(1, intensity)), durationMs);
          pulsed = true;
        } catch (_) {}
      }
    }
    return pulsed;
  }

  destroy() {
    clearTimeout(this._handDetectTimer);
    if (this._boundXrSession && typeof this._boundXrSession.removeEventListener === 'function') {
      this._boundXrSession.removeEventListener('inputsourceschange', this._onInputSourcesChange);
    }
    this._boundXrSession = null;
    for (const [el, type, fn] of this.boundListeners) {
      if (el && typeof el.removeEventListener === 'function') {
        el.removeEventListener(type, fn);
      }
    }
    this.boundListeners = [];
    this.resetAxes();
  }
}

window.XRInputController = XRInputController;
