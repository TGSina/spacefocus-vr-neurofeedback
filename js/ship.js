/* Stage 3+: Ship Controller with Attention-Mapped Agility & Autopilot
 * Attention directly scales both maximum speed AND steering responsiveness/inertia:
 * - High attention: instantaneous, sharp banking, high agility (up to 135% speed).
 * - Low attention: sluggish steering inertia, delayed acceleration, sluggish dodge (down to 35% speed).
 * Layout-independent physical key codes (works seamlessly with Persian/other layouts). */
class ShipController {
  constructor(shipEl, cameraRigEl) {
    this.ship = shipEl.object3D;
    this.camera = cameraRigEl.object3D;
    this.keys = new Set();
    this.baseSpeed = 6.8;
    this.lastPhysicalKey = null;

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
    this.onBlur = () => this.keys.clear();
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onBlur);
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

    if (event.ctrlKey || event.altKey || event.metaKey) return;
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

  setAutopilot(enabled) {
    this.inAutopilot = enabled;
    if (enabled) {
      this.keys.clear();
      this.vx = 0;
      this.vy = 0;
    }
  }

  reset() {
    this.keys.clear();
    this.vx = 0;
    this.vy = 0;
    this.inAutopilot = false;
    this.autopilotTimer = 0;
    this.ship.position.set(0, 0, 0);
    this.ship.rotation.set(0, 0, 0);
    this.camera.position.set(0, 0, 14);
  }

  update(dt, attentionValue = 0.7) {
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
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, 0, Math.min(1, dt * 2));
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 0, Math.min(1, dt * 2));
      return;
    }

    // Normal flight steering
    let inputX = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) -
                 Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    let inputY = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) -
                 Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const magnitude = Math.hypot(inputX, inputY);
    if (magnitude > 0) { inputX /= magnitude; inputY /= magnitude; }

    // Attention directly maps to max speed factor: 35% (low attention) to 135% (peak attention)
    const speedFactor = 0.35 + 1.00 * attentionValue;
    const targetSpeed = this.baseSpeed * speedFactor;

    // Attention also maps to steering responsiveness (delay/inertia):
    // High attention (1.0) = instant reaction (acceleration rate 22/s)
    // Low attention (0.1) = sluggish inertia (acceleration rate 3.2/s -> noticeable delayed dodge)
    const responsiveness = 3.2 + 18.8 * attentionValue;
    const targetVx = inputX * targetSpeed;
    const targetVy = inputY * targetSpeed;

    this.vx = THREE.MathUtils.lerp(this.vx, targetVx, Math.min(1, dt * responsiveness));
    this.vy = THREE.MathUtils.lerp(this.vy, targetVy, Math.min(1, dt * responsiveness));

    this.ship.position.x = THREE.MathUtils.clamp(this.ship.position.x + this.vx * dt, -6.5, 6.5);
    this.ship.position.y = THREE.MathUtils.clamp(this.ship.position.y + this.vy * dt, -3.5, 3.5);

    // Dynamic banking based on actual velocity & attention responsiveness
    const tiltSmoothing = Math.min(1, dt * (4.0 + 8.0 * attentionValue));
    this.ship.rotation.z = THREE.MathUtils.lerp(this.ship.rotation.z, -(this.vx / this.baseSpeed) * 0.28, tiltSmoothing);
    this.ship.rotation.x = THREE.MathUtils.lerp(this.ship.rotation.x, (this.vy / this.baseSpeed) * 0.16, tiltSmoothing);

    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.ship.position.x * 0.25, Math.min(1, dt * 2.2));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.ship.position.y * 0.18, Math.min(1, dt * 2.2));
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.onBlur);
  }
}

window.ShipController = ShipController;
