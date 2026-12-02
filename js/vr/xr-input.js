/* Stage 4 / Quest 3 Initialization: WebXR Touch Plus Controller Driver
 * Connects Meta Quest 3 Left/Right controllers (`oculus-touch-controls`) to:
 * - Both Left & Right Thumbsticks -> Analog 2D ship steering (WASD / Arrows)
 * - Right Controller (Flight & Session Lifecycle):
 *     A / Right Trigger           -> Start / Resume / Skip Getting Familiar
 *     B                           -> Pause / Continue Toggle
 *     Right Grip / Stick Click    -> Refresh / Restart Mission Fresh
 * - Left Controller (Judge Quick Test Presets — 5 dedicated buttons):
 *     X                           -> Preset: Deep Flow (2x) [Z]
 *     Y                           -> Preset: Low Attention [X]
 *     Left Trigger                -> Preset: Trigger Safe Dock [C]
 *     Left Grip                   -> Preset: Distractor Storm [V]
 *     Left Stick Click            -> Reset All Neuro Signals to Default [B]
 * - WebXR Gamepad haptic actuators for impact, Shield Wave, & preset taps */
class XRInputController {
  constructor(sceneEl, shipController, callbacks = {}) {
    this.sceneEl = sceneEl;
    this.ship = shipController;
    this.callbacks = callbacks;
    this.deadzone = 0.15;

    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };

    this.leftHandEl = document.getElementById('left-hand');
    this.rightHandEl = document.getElementById('right-hand');
    this.boundListeners = [];

    this.bindHand(this.leftHandEl, 'left');
    this.bindHand(this.rightHandEl, 'right');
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
    let ax = this.leftStick.x + this.rightStick.x;
    let ay = this.leftStick.y + this.rightStick.y;
    const mag = Math.hypot(ax, ay);
    if (mag > 1.0) {
      ax /= mag;
      ay /= mag;
    }
    this.ship.setAnalogInput(ax, ay);
  }

  bindHand(handEl, side) {
    if (!handEl) return;

    this.addListener(handEl, 'thumbstickmoved', (evt) => {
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

    if (side === 'left') {
      // Left Touch Controller: 5 dedicated Judge Quick Test Preset buttons
      this.addListener(handEl, 'xbuttondown', () => onPreset('flow'));
      this.addListener(handEl, 'ybuttondown', () => onPreset('adhd_inattention'));
      this.addListener(handEl, 'triggerdown', () => onPreset('high_fatigue'));
      this.addListener(handEl, 'gripdown', () => onPreset('distractor_storm'));
      this.addListener(handEl, 'thumbstickdown', () => onPreset('reset'));
    } else {
      // Right Touch Controller: Flight & Lifecycle buttons
      this.addListener(handEl, 'abuttondown', onPrimary);
      this.addListener(handEl, 'triggerdown', onPrimary);
      this.addListener(handEl, 'bbuttondown', onPauseToggle);
      this.addListener(handEl, 'gripdown', onSecondaryRestart);
      this.addListener(handEl, 'thumbstickdown', onSecondaryRestart);
    }
  }

  resetAxes() {
    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };
    this.syncAnalogToShip();
  }

  pulseHaptics(intensity = 0.5, durationMs = 90) {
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
