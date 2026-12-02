/* Stage 3+: Ship Controller with Multi-Ship Variants, 3-Part Upgrades, Attention Agility, & Autopilot
 * Attention directly scales both maximum speed AND steering responsiveness/inertia:
 * - High attention: instantaneous, sharp banking, high agility (up to 135% speed).
 * - Low attention: sluggish steering inertia, delayed acceleration, sluggish dodge (down to 35% speed).
 * Layout-independent physical key codes (works seamlessly with Persian/other layouts). */
class ShipController {
  constructor(shipEl, cameraRigEl) {
    this.shipEl = shipEl;
    this.cameraRigEl = cameraRigEl;
    this.ship = shipEl.object3D;
    this.camera = cameraRigEl.object3D;
    this.keys = new Set();
    this.touchKeys = new Set();
    this.analogInput = { x: 0, y: 0 };
    this.inVRMode = false;
    this.vrViewMode = 'first-person';
    this.headTiltAssist = false;
    this.headTiltOrigin = { x: 0, z: 0 };
    this.baseSpeed = 6.8;
    this.lastPhysicalKey = null;

    // Ship Variants & Upgrades
    this.variant = '1';
    this.upgrades = { wings: false, engine: false, shield: false };

    // Inertial velocity for realistic responsiveness simulation
    this.vx = 0;
    this.vy = 0;
    this.inAutopilot = false;
    this.autopilotTimer = 0;

    this.movementCodes = {
      KeyW: 'up', ArrowUp: 'up',
      KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right'
    };
    this.onKeyDown = (event) => this.updateKey(event, true);
    this.onKeyUp = (event) => this.updateKey(event, false);
    this.onBlur = () => {
      this.keys.clear();
      this.touchKeys.clear();
      this.clearAnalogInput();
    };
    this.onResize = () => this.updateCameraFov();
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);

    this.setVariant('1');
    this.updateCameraFov();
  }

  isFirstPersonVR() {
    return this.inVRMode && this.vrViewMode === 'first-person';
  }

  setVariant(variantId) {
    this.variant = String(variantId || '1');
    const variants = ['1', '2', '3'];
    const hideOuterHull = this.isFirstPersonVR();

    variants.forEach(id => {
      const el = document.getElementById(`ship-variant-${id}`);
      if (el) {
        const show = !hideOuterHull && id === this.variant;
        el.setAttribute('visible', show);
        if (el.object3D) el.object3D.visible = show;
      }
    });

    // Re-apply upgrades for the newly active variant
    ['wings', 'engine', 'shield'].forEach(part => {
      const isUnlocked = !!this.upgrades[part];
      const upgradeEl = document.getElementById(`ship-${this.variant}-upgrade-${part}`);
      if (upgradeEl) {
        upgradeEl.setAttribute('visible', isUnlocked);
      }
    });

    this.updateEnginePositions();
    if (hideOuterHull) {
      ['engine-left', 'engine-right', 'engine-center'].forEach(eid => {
        const engineEl = document.getElementById(eid);
        if (engineEl) {
          engineEl.setAttribute('visible', false);
          if (engineEl.object3D) engineEl.object3D.visible = false;
        }
      });
    }
  }

  updateEnginePositions() {
    const leftFlame = document.getElementById('engine-left');
    const rightFlame = document.getElementById('engine-right');
    const centerFlame = document.getElementById('engine-center');

    if (this.variant === '1') {
      // Aegis Interceptor
      if (leftFlame) leftFlame.setAttribute('position', '-0.36 -0.12 1.5');
      if (rightFlame) rightFlame.setAttribute('position', '0.36 -0.12 1.5');
      if (centerFlame) centerFlame.setAttribute('visible', 'false');
    } else if (this.variant === '2') {
      // Vanguard Cruiser
      if (leftFlame) leftFlame.setAttribute('position', '-0.45 -0.05 1.62');
      if (rightFlame) rightFlame.setAttribute('position', '0.45 -0.05 1.62');
      if (centerFlame) centerFlame.setAttribute('visible', 'false');
    } else if (this.variant === '3') {
      // Solaris Phantom (tri-thruster configuration)
      if (leftFlame) leftFlame.setAttribute('position', '-0.38 -0.08 1.48');
      if (rightFlame) rightFlame.setAttribute('position', '0.38 -0.08 1.48');
      if (centerFlame) {
        centerFlame.setAttribute('position', '0 0.15 1.48');
        centerFlame.setAttribute('visible', 'true');
      }
    }
  }

  applyUpgrade(type) {
    if (!['wings', 'engine', 'shield'].includes(type)) return;
    this.upgrades[type] = true;
    const upgradeEl = document.getElementById(`ship-${this.variant}-upgrade-${type}`);
    if (upgradeEl) {
      upgradeEl.setAttribute('visible', true);
    }
  }

  resetUpgrades() {
    this.upgrades = { wings: false, engine: false, shield: false };
    ['1', '2', '3'].forEach(vid => {
      ['wings', 'engine', 'shield'].forEach(part => {
        const el = document.getElementById(`ship-${vid}-upgrade-${part}`);
        if (el) el.setAttribute('visible', false);
      });
    });
  }

  getCode(event) {
    if (event.code) return event.code;
    const legacy = {
      w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
      arrowup: 'ArrowUp', arrowdown: 'ArrowDown',
      arrowleft: 'ArrowLeft', arrowright: 'ArrowRight'
    };
    return legacy[(event.key || '').toLowerCase()] || '';
  }

  updateKey(event, pressed) {
    const code = this.getCode(event);
    const action = this.movementCodes[code];
    if (!action) return;

    if (!pressed) {
      this.keys.delete(code);
      return;
    }

    if (event.ctrlKey || event.altKey || event.metaKey || this.inAutopilot) return;
    const target = event.target;
    const isEditable = target && target.closest &&
      target.closest('textarea, select, [contenteditable="true"], input:not([type="range"])');
    if (isEditable) return;
    const isSlider = target && target.closest && target.closest('input[type="range"]');
    if (isSlider && code.startsWith('Arrow')) return;

    event.preventDefault();
    this.keys.add(code);
    this.lastPhysicalKey = code;
  }

  setTouchKey(code, pressed) {
    if (!this.movementCodes[code]) return;
    if (!pressed || this.inAutopilot) {
      this.touchKeys.delete(code);
      return;
    }
    this.touchKeys.add(code);
    this.lastPhysicalKey = code;
  }

  clearTouchKeys() {
    if (this.touchKeys && typeof this.touchKeys.clear === 'function') {
      this.touchKeys.clear();
    }
  }

  updateCameraFov() {
    const camEl = document.getElementById('main-camera');
    if (!camEl || typeof camEl.setAttribute !== 'function') return;

    const w = window.innerWidth || 1366;
    const h = window.innerHeight || 768;
    const aspect = w / Math.max(1, h);

    // Keep desktop/landscape at 70deg; widen FOV in narrow portrait so full [-6.5, +6.5] corridor stays visible
    let fov = 70;
    if (aspect < 1.0) {
      const desiredHorizTan = 0.54;
      fov = Math.min(102, Math.max(70, (2 * Math.atan(desiredHorizTan / Math.max(0.35, aspect)) * 180) / Math.PI));
    }
    camEl.setAttribute('fov', fov.toFixed(1));
  }

  setAnalogInput(ax, ay) {
    if (this.inAutopilot) {
      this.analogInput.x = 0;
      this.analogInput.y = 0;
      return;
    }
    let x = THREE.MathUtils.clamp(Number(ax) || 0, -1, 1);
    let y = THREE.MathUtils.clamp(Number(ay) || 0, -1, 1);
    const mag = Math.hypot(x, y);
    if (mag > 1.0) {
      x /= mag;
      y /= mag;
    }
    this.analogInput.x = x;
    this.analogInput.y = y;
  }

  clearAnalogInput() {
    this.analogInput.x = 0;
    this.analogInput.y = 0;
  }

  getPlayableBounds() {
    return this.inVRMode
      ? { maxX: 9.2, maxY: 5.0 }
      : { maxX: 6.5, maxY: 3.5 };
  }

  setVRViewMode(mode) {
    this.vrViewMode = (mode === 'third-person') ? 'third-person' : 'first-person';
    if (this.inVRMode) {
      this.setVRMode(true);
    }
  }

  // Transition cleanly between Desktop Chase Cam, VR 1st-Person Pilot Box, and VR 3rd-Person Chase Cam
  setVRMode(enabled) {
    this.inVRMode = !!enabled;
    const camEl = document.getElementById('main-camera');

    if (this.inVRMode) {
      const isThirdPerson = this.vrViewMode === 'third-person';
      if (camEl && typeof camEl.setAttribute === 'function') {
        camEl.setAttribute('position', isThirdPerson ? '0 1.4 0' : '0 0 0');
        camEl.setAttribute('rotation', isThirdPerson ? '-5 0 0' : '0 0 0');
        camEl.setAttribute('look-controls', 'enabled: true');
        camEl.setAttribute('fov', '80.0');
      }
      if (isThirdPerson) {
        this.camera.position.set(
          this.ship.position.x * 0.35,
          this.ship.position.y * 0.25 + 0.5,
          11.5
        );
      } else {
        this.camera.position.set(
          this.ship.position.x,
          this.ship.position.y + 0.52,
          this.ship.position.z - 0.15
        );
      }
    } else {
      if (camEl && typeof camEl.setAttribute === 'function') {
        camEl.setAttribute('position', '0 2 0');
        camEl.setAttribute('rotation', '-7 0 0');
        camEl.setAttribute('look-controls', 'enabled: false');
      }
      // Re-clamp inside standard 2D desktop bounds if ship was near Quest 3 outer corridor
      this.ship.position.x = THREE.MathUtils.clamp(this.ship.position.x, -6.5, 6.5);
      this.ship.position.y = THREE.MathUtils.clamp(this.ship.position.y, -3.5, 3.5);
      this.camera.position.set(0, 0, 14);
      this.updateCameraFov();
    }
  }

  syncCameraRig(dt, isAutopilot = false) {
    if (this.inVRMode) {
      if (this.vrViewMode === 'third-person') {
        // Legacy 3rd-person chase view inside Meta Quest 3 VR
        const targetX = isAutopilot ? 0 : this.ship.position.x * 0.35;
        const targetY = isAutopilot ? 0.5 : this.ship.position.y * 0.25 + 0.5;
        this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, Math.min(1, dt * 2.5));
        this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, Math.min(1, dt * 2.5));
        this.camera.position.z = 11.5;
        return;
      }
      // Lock camera rig smoothly inside spacecraft Pilot Cockpit seat
      this.camera.position.set(
        this.ship.position.x,
        this.ship.position.y + 0.52,
        this.ship.position.z - 0.15
      );
      return;
    }

    if (isAutopilot) {
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, 0, Math.min(1, dt * 2));
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 0, Math.min(1, dt * 2));
    } else {
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.ship.position.x * 0.25, Math.min(1, dt * 2.2));
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.ship.position.y * 0.18, Math.min(1, dt * 2.2));
    }
  }

  setAutopilot(enabled) {
    this.inAutopilot = enabled;
    if (enabled) {
      if (this.keys && typeof this.keys.clear === 'function') {
        this.keys.clear();
      }
      this.clearTouchKeys();
      this.clearAnalogInput();
      this.vx = 0;
      this.vy = 0;
    }
  }

  reset() {
    this.keys.clear();
    this.clearTouchKeys();
    this.clearAnalogInput();
    this.vx = 0;
    this.vy = 0;
    this.inAutopilot = false;
    this.autopilotTimer = 0;
    this.ship.position.set(0, 0, 0);
    this.ship.rotation.set(0, 0, 0);
    if (this.inVRMode) {
      if (this.vrViewMode === 'third-person') {
        this.camera.position.set(0, 0.5, 11.5);
      } else {
        this.camera.position.set(0, 0.52, -0.15);
      }
    } else {
      this.camera.position.set(0, 0, 14);
    }
  }

  setHeadTiltAssist(enabled) {
    this.headTiltAssist = !!enabled;
    if (this.headTiltAssist) {
      this.recenterHorizon();
    }
    return this.headTiltAssist;
  }

  recenterHorizon() {
    const camEl = document.getElementById('main-camera');
    const rot = camEl && camEl.object3D && camEl.object3D.rotation;
    this.headTiltOrigin = {
      x: (rot && Number(rot.x)) || 0,
      z: (rot && Number(rot.z)) || 0
    };
  }

  getHeadTiltInput() {
    if (!this.inVRMode || !this.headTiltAssist) return { x: 0, y: 0 };
    const camEl = document.getElementById('main-camera');
    const rot = camEl && camEl.object3D && camEl.object3D.rotation;
    if (!rot) return { x: 0, y: 0 };
    const dead = 0.05;
    const span = 0.28;
    const roll = -(rot.z - (this.headTiltOrigin.z || 0));
    const pitch = rot.x - (this.headTiltOrigin.x || 0);
    const tx = Math.abs(roll) > dead ? THREE.MathUtils.clamp((roll - Math.sign(roll) * dead) / span, -1, 1) : 0;
    const ty = Math.abs(pitch) > dead ? THREE.MathUtils.clamp((pitch - Math.sign(pitch) * dead) / span, -1, 1) : 0;
    return { x: tx, y: ty };
  }

  isMovingInputActive() {
    if (Math.hypot(this.analogInput.x, this.analogInput.y) > 0.01) return true;
    const tilt = this.getHeadTiltInput();
    if (Math.hypot(tilt.x, tilt.y) > 0.01) return true;
    if (this.touchKeys && this.touchKeys.size > 0) return true;
    if (!this.keys) return false;
    if (this.keys.size > 0) return true;
    return typeof this.keys.has === 'function' && (
      this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD') ||
      this.keys.has('ArrowUp') || this.keys.has('ArrowLeft') || this.keys.has('ArrowDown') || this.keys.has('ArrowRight')
    );
  }

  update(dt, flightInput = 0.7) {
    // Autopilot / Safe Dock recovery cruise
    if (this.inAutopilot) {
      this.autopilotTimer += dt;
      // Gently guide ship to center with gentle soothing hover
      const targetX = Math.sin(this.autopilotTimer * 1.5) * 0.4;
      const targetY = Math.cos(this.autopilotTimer * 1.2) * 0.3;
      this.ship.position.x = THREE.MathUtils.lerp(this.ship.position.x, targetX, Math.min(1, dt * 3.5));
      this.ship.position.y = THREE.MathUtils.lerp(this.ship.position.y, targetY, Math.min(1, dt * 3.5));
      this.ship.rotation.z = THREE.MathUtils.lerp(this.ship.rotation.z, Math.sin(this.autopilotTimer * 1.5) * 0.05, Math.min(1, dt * 4));
      this.ship.rotation.x = THREE.MathUtils.lerp(this.ship.rotation.x, 0, Math.min(1, dt * 4));
      this.syncCameraRig(dt, true);
      return;
    }

    // Consume precomputed flight directives from NeuroEffectEngine (or numeric attention fallback)
    const isDirectives = flightInput && typeof flightInput === 'object';
    const attentionValue = isDirectives
      ? (flightInput.attention ?? 0.7)
      : (typeof flightInput === 'number' && !Number.isNaN(flightInput) ? flightInput : 0.7);
    const baseSpeedFactor = isDirectives && flightInput.speedFactor !== undefined
      ? flightInput.speedFactor
      : (0.35 + 1.00 * attentionValue);
    const baseResponsiveness = isDirectives && flightInput.responsiveness !== undefined
      ? flightInput.responsiveness
      : (3.2 + 18.8 * attentionValue);
    const tiltRate = isDirectives && flightInput.tiltSmoothingRate !== undefined
      ? flightInput.tiltSmoothingRate
      : (4.0 + 8.0 * attentionValue);

    // Normal flight steering (physical keyboard, Android touch, OR Meta Quest 3 analog thumbsticks)
    const rightHeld = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchKeys.has('KeyD') || this.touchKeys.has('ArrowRight');
    const leftHeld = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchKeys.has('KeyA') || this.touchKeys.has('ArrowLeft');
    const upHeld = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchKeys.has('KeyW') || this.touchKeys.has('ArrowUp');
    const downHeld = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchKeys.has('KeyS') || this.touchKeys.has('ArrowDown');

    let inputX = (Number(rightHeld) - Number(leftHeld)) + this.analogInput.x;
    let inputY = (Number(upHeld) - Number(downHeld)) + this.analogInput.y;
    if (Math.hypot(inputX, inputY) < 0.05) {
      const tilt = this.getHeadTiltInput();
      inputX += tilt.x;
      inputY += tilt.y;
    }
    const magnitude = Math.hypot(inputX, inputY);
    if (magnitude > 1.0 || (magnitude > 0 && Math.hypot(this.analogInput.x, this.analogInput.y) <= 0.01)) {
      inputX /= magnitude;
      inputY /= magnitude;
    }

    // Wing upgrade grants +10% agility boost
    const wingBonus = this.upgrades.wings ? 1.10 : 1.0;

    // Max speed factor modulated by cognitive directives and wing upgrades
    const speedFactor = baseSpeedFactor * wingBonus;
    const targetSpeed = this.baseSpeed * speedFactor;

    // Steering responsiveness (acceleration / inertial delay) modulated by directives
    const responsiveness = baseResponsiveness * (this.upgrades.wings ? 1.15 : 1.0);
    const targetVx = inputX * targetSpeed;
    const targetVy = inputY * targetSpeed;

    this.vx = THREE.MathUtils.lerp(this.vx, targetVx, Math.min(1, dt * responsiveness));
    this.vy = THREE.MathUtils.lerp(this.vy, targetVy, Math.min(1, dt * responsiveness));

    const bounds = this.getPlayableBounds();
    this.ship.position.x = THREE.MathUtils.clamp(this.ship.position.x + this.vx * dt, -bounds.maxX, bounds.maxX);
    this.ship.position.y = THREE.MathUtils.clamp(this.ship.position.y + this.vy * dt, -bounds.maxY, bounds.maxY);

    // Dynamic banking based on actual velocity & tilt smoothing directive
    const tiltSmoothing = Math.min(1, dt * tiltRate);
    this.ship.rotation.z = THREE.MathUtils.lerp(this.ship.rotation.z, -(this.vx / this.baseSpeed) * 0.28, tiltSmoothing);
    this.ship.rotation.x = THREE.MathUtils.lerp(this.ship.rotation.x, (this.vy / this.baseSpeed) * 0.16, tiltSmoothing);

    this.syncCameraRig(dt, false);
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
  }
}

window.ShipController = ShipController;
