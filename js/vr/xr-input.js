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
 * - Dedicated `#left-hand-ray` / `#right-hand-ray` entities follow WebXR `targetRaySpace`
 *   (Meta Quest Horizon OS stabilized pinch ray) with a `thumb-tip`/`index-finger-tip`
 *   joint-based fallback, because A-Frame 1.8.0 resets `hand-tracking-controls` object3D to (0,0,0).
 * - Either Hand Ray + Pinch Tap  -> Click any VR menu or paused Judge Neuro UI card
 * - Right Hand Hold Pinch + Move -> Smoothed Virtual Air-Joystick (WebXR refSpace, no rig double-subtraction)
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

    // Ergonomic Hand Air-Joystick tuning (in WebXR rig-local meters)
    this.handDeadzoneMeters = 0.012;
    this.handMaxThrowX = 0.075;
    this.handMaxThrowY = 0.065;
    this.handSmoothingAlpha = 0.38;
    this.handPinchStartMeters = 0.020;
    this.handPinchReleaseMeters = 0.036;

    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };
    this.handStick = { x: 0, y: 0 };
    this.menuPointerActive = false;
    this.hudPanelPointerActive = false;
    this.hoveredByHand = { left: null, right: null };
    this.hoveredByHandTracking = { left: null, right: null };
    this.hoveredIntersectionPoint = { left: null, right: null };
    this.handPinchState = {
      left: { active: false, anchor: null },
      right: { active: false, anchor: null }
    };
    this.latestPinchMid = { left: null, right: null };
    this.latestPinchDist = { left: null, right: null };
    this.smoothedRayPose = { left: null, right: null };
    this.lastLeftPinchActionAt = 0;
    this.lastMenuClickAt = { left: 0, right: 0 };

    this.leftHandEl = document.getElementById('left-hand');
    this.rightHandEl = document.getElementById('right-hand');
    this.leftHandTrackingEl = document.getElementById('left-hand-tracking');
    this.rightHandTrackingEl = document.getElementById('right-hand-tracking');
    this.leftHandRayEl = document.getElementById('left-hand-ray');
    this.rightHandRayEl = document.getElementById('right-hand-ray');
    this.handCursorEls = {
      left: document.getElementById('left-hand-cursor'),
      right: document.getElementById('right-hand-cursor')
    };
    this.handPinchDotEls = {
      left: document.getElementById('left-hand-pinch-dot'),
      right: document.getElementById('right-hand-pinch-dot')
    };
    this.handJoystickVisualEl = document.getElementById('hand-joystick-visual');
    this.handJoystickKnobEl = document.getElementById('hand-joystick-knob');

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
    this.bindHandTracking(this.leftHandTrackingEl, this.leftHandRayEl, 'left');
    this.bindHandTracking(this.rightHandTrackingEl, this.rightHandRayEl, 'right');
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
        const isTrackedPointer = !src.targetRayMode || src.targetRayMode === 'tracked-pointer';
        // Ignore gaze/transient/profileless non-controller sources so hands can still activate cleanly
        if (isTrackedPointer && (src.gamepad || hasControllerProfile)) {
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
      this.hoveredIntersectionPoint.left = null;
      this.hoveredIntersectionPoint.right = null;
      this.smoothedRayPose.left = null;
      this.smoothedRayPose.right = null;
      this.latestPinchMid.left = null;
      this.latestPinchMid.right = null;
      this.latestPinchDist.left = null;
      this.latestPinchDist.right = null;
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
      this.hideAllHandVisuals();
      this.evaluateInputSources();
    });
    this.addListener(this.sceneEl, 'controllerconnected', () => this.evaluateInputSources());
    this.addListener(this.sceneEl, 'controllerdisconnected', () => this.evaluateInputSources());
  }

  _setEntityVisible(el, visible) {
    if (!el) return;
    if (typeof el.setAttribute === 'function') {
      el.setAttribute('visible', visible);
    }
    if (el.object3D) {
      el.object3D.visible = visible;
    }
  }

  hideAllHandVisuals() {
    this._setEntityVisible(this.leftHandRayEl, false);
    this._setEntityVisible(this.rightHandRayEl, false);
    this._setEntityVisible(this.handCursorEls.left, false);
    this._setEntityVisible(this.handCursorEls.right, false);
    this._setEntityVisible(this.handPinchDotEls.left, false);
    this._setEntityVisible(this.handPinchDotEls.right, false);
    this._setEntityVisible(this.handJoystickVisualEl, false);
  }

  _isElementVisible(el) {
    let cur = el;
    let guard = 0;
    while (cur && guard < 12) {
      if (cur.object3D && cur.object3D.visible === false) return false;
      if (typeof cur.getAttribute === 'function') {
        const v = cur.getAttribute('visible');
        if (v === false || v === 'false') return false;
      }
      cur = cur.parentNode || null;
      guard++;
    }
    return true;
  }

  _isNeuroHudElement(el) {
    if (!el) return false;
    const action = (el.dataset && el.dataset.vrAction) ||
                   (typeof el.getAttribute === 'function' && el.getAttribute('data-vr-action'));
    return typeof action === 'string' && action.startsWith('neuro:');
  }

  _updateRayHoverStyle(rayEl, side) {
    if (!rayEl || typeof rayEl.setAttribute !== 'function') return;
    const baseColor = side === 'left' ? '#55ecff' : '#4df8be';
    const hovered = this.hoveredByHandTracking[side];
    const isHovered = !!(hovered && this._isElementVisible(hovered) &&
      (this.menuPointerActive || (this.hudPanelPointerActive && this._isNeuroHudElement(hovered))));
    const showLine = this.activeInputSource === 'hands' &&
      (this.menuPointerActive || (this.hudPanelPointerActive && isHovered));
    const color = isHovered ? '#ffffff' : baseColor;
    rayEl.setAttribute('line', `color: ${color}; opacity: ${isHovered ? '0.98' : '0.88'}; visible: ${showLine}`);
    this._setEntityVisible(rayEl, showLine);
  }

  applyRaycasterConfig(handEl, side, isHandEntity = false) {
    if (!handEl || typeof handEl.setAttribute !== 'function') return;
    const entityEnabled = isHandEntity
      ? (this.activeInputSource === 'hands')
      : (this.activeInputSource === 'controllers');
    const hoveredTarget = isHandEntity ? this.hoveredByHandTracking[side] : this.hoveredByHand[side];
    const hoveringVisibleNeuro = !!(hoveredTarget && this._isElementVisible(hoveredTarget) && this._isNeuroHudElement(hoveredTarget));
    const raycastEnabled = entityEnabled && (this.menuPointerActive || (this.hudPanelPointerActive && (isHandEntity || side === 'right')));
    const showRay = raycastEnabled && (this.menuPointerActive || hoveringVisibleNeuro);

    if (!isHandEntity) {
      const cfg = this.rayOrigins[side] || this.rayOrigins.right;
      const orig = cfg.origin;
      const dir = cfg.direction;
      const targetSel = this.menuPointerActive ? '.vr-clickable' : '.vr-neuro-clickable';
      const rcStr = `objects: ${targetSel}; origin: ${orig.x} ${orig.y} ${orig.z}; direction: ${dir.x} ${dir.y} ${dir.z}; near: 0.04; far: 12; showLine: ${showRay}; lineColor: #55ecff; lineOpacity: 0.85`;
      handEl.setAttribute('raycaster', rcStr);
      this._setEntityVisible(handEl, entityEnabled);
      handEl.setAttribute('line', `visible: ${showRay}`);
    } else {
      const baseColor = side === 'left' ? '#55ecff' : '#4df8be';
      const targetSel = this.menuPointerActive ? '.vr-clickable' : '.vr-neuro-clickable';
      const lineColor = (showRay && hoveringVisibleNeuro) ? '#ffffff' : baseColor;
      const rcStr = `objects: ${targetSel}; origin: 0 0 0; direction: 0 0 -1; interval: 0; near: 0.02; far: 12; showLine: ${showRay}; lineColor: ${lineColor}; lineOpacity: ${hoveringVisibleNeuro ? '0.98' : '0.88'}`;
      handEl.setAttribute('raycaster', rcStr);
      this._setEntityVisible(handEl, showRay);
      if (!showRay) {
        this._setEntityVisible(this.handCursorEls[side], false);
      }
    }
  }

  applyAllPointerConfigs() {
    const handsActive = this.activeInputSource === 'hands';
    this.applyRaycasterConfig(this.leftHandEl, 'left', false);
    this.applyRaycasterConfig(this.rightHandEl, 'right', false);
    this._setEntityVisible(this.leftHandTrackingEl, handsActive);
    this._setEntityVisible(this.rightHandTrackingEl, handsActive);
    this.applyRaycasterConfig(this.leftHandRayEl, 'left', true);
    this.applyRaycasterConfig(this.rightHandRayEl, 'right', true);
    if (!handsActive) {
      this.hideAllHandVisuals();
    } else if (this.menuPointerActive) {
      this._setEntityVisible(this.handJoystickVisualEl, false);
    }
  }

  setHudPanelPointerActive(active) {
    this.hudPanelPointerActive = !!active;
    this.applyAllPointerConfigs();
  }

  setMenuPointerActive(active) {
    this.menuPointerActive = !!active;
    if (this.menuPointerActive) {
      // Switching into menu/pause mode cancels any active air-joystick steering cleanly
      this.handPinchState.right = { active: false, anchor: null };
      if (this.handStick.x !== 0 || this.handStick.y !== 0) {
        this.handStick = { x: 0, y: 0 };
        this.syncAnalogToShip();
      }
      this._setEntityVisible(this.handJoystickVisualEl, false);
    } else {
      this.hoveredByHand.left = null;
      this.hoveredByHand.right = null;
      this.hoveredByHandTracking.left = null;
      this.hoveredByHandTracking.right = null;
      this.hoveredIntersectionPoint.left = null;
      this.hoveredIntersectionPoint.right = null;
      this._setEntityVisible(this.handCursorEls.left, false);
      this._setEntityVisible(this.handCursorEls.right, false);
    }
    this.applyAllPointerConfigs();
  }

  getActiveHoveredTarget(handEl, side, isHandEntity = false) {
    if (isHandEntity) {
      const rayEl = side === 'left' ? this.leftHandRayEl : this.rightHandRayEl;
      if (rayEl && rayEl.components && rayEl.components.raycaster &&
          Array.isArray(rayEl.components.raycaster.intersectedEls) &&
          rayEl.components.raycaster.intersectedEls.length > 0) {
        return rayEl.components.raycaster.intersectedEls[0];
      }
      if (this.hoveredByHandTracking[side]) {
        return this.hoveredByHandTracking[side];
      }
    }
    if (handEl && handEl.components && handEl.components.raycaster &&
        Array.isArray(handEl.components.raycaster.intersectedEls) &&
        handEl.components.raycaster.intersectedEls.length > 0) {
      return handEl.components.raycaster.intersectedEls[0];
    }
    return (isHandEntity ? this.hoveredByHandTracking[side] : this.hoveredByHand[side]) || null;
  }

  dispatchRayClick(targetEl) {
    if (!targetEl || !this._isElementVisible(targetEl)) return false;
    const action = (targetEl.dataset && targetEl.dataset.vrAction) ||
                   (typeof targetEl.getAttribute === 'function' && targetEl.getAttribute('data-vr-action'));
    if (!action) return false;
    if (!this.menuPointerActive && !this._isNeuroHudElement(targetEl)) return false;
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

  // WebXR `referenceSpace` (used by A-Frame 1.8.0 `hand-tracking-controls` for `jointPoses`
  // and `pinchEventDetail.position`) is ALREADY in `#camera-rig` local coordinates.
  // Always clone so A-Frame's reused `pinchEventDetail.position` Vector3 never mutates `anchor`.
  _copyVec3(p) {
    if (!p || typeof p !== 'object') return null;
    const x = Number(p.x);
    const y = Number(p.y);
    const z = Number(p.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return { x, y, z };
  }

  _getPinchPointRigLocal(side, evt) {
    if (this.latestPinchMid[side]) {
      return this._copyVec3(this.latestPinchMid[side]);
    }
    const detailPos = evt && evt.detail && evt.detail.position;
    return this._copyVec3(detailPos);
  }

  _getViewerPoseLocal() {
    const camEl = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('main-camera')
      : null;
    const obj = camEl && camEl.object3D;
    const pos = (obj && obj.position) ? this._copyVec3(obj.position) : { x: 0, y: 0, z: 0 };
    const yaw = (obj && obj.rotation && Number.isFinite(Number(obj.rotation.y))) ? Number(obj.rotation.y) : 0;
    return { position: pos || { x: 0, y: 0, z: 0 }, yaw };
  }

  _normalizeVec3(v) {
    const len = Math.hypot(v.x, v.y, v.z);
    if (len < 1e-6) return { x: 0, y: 0, z: -1 };
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  }

  // Quaternion rotating forward (0, 0, -1) onto unit vector `dir`
  _quatFromNegZToDir(dir) {
    const d = this._normalizeVec3(dir);
    const dot = -d.z;
    if (dot < -0.999999) {
      return { x: 0, y: 1, z: 0, w: 0 };
    }
    const qx = d.y;
    const qy = -d.x;
    const qz = 0;
    const qw = 1 + dot;
    const qLen = Math.hypot(qx, qy, qz, qw);
    if (qLen < 1e-6) return { x: 0, y: 0, z: 0, w: 1 };
    return { x: qx / qLen, y: qy / qLen, z: qz / qLen, w: qw / qLen };
  }

  _lerpVec3(a, b, alpha) {
    return {
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha
    };
  }

  _nlerpQuat(a, b, alpha) {
    let bx = b.x, by = b.y, bz = b.z, bw = b.w;
    if (a.x * bx + a.y * by + a.z * bz + a.w * bw < 0) {
      bx = -bx; by = -by; bz = -bz; bw = -bw;
    }
    const qx = a.x + (bx - a.x) * alpha;
    const qy = a.y + (by - a.y) * alpha;
    const qz = a.z + (bz - a.z) * alpha;
    const qw = a.w + (bw - a.w) * alpha;
    const len = Math.hypot(qx, qy, qz, qw);
    if (len < 1e-6) return { x: 0, y: 0, z: 0, w: 1 };
    return { x: qx / len, y: qy / len, z: qz / len, w: qw / len };
  }

  // Fallback ray pose when WebXR `targetRaySpace` pose is unavailable:
  // Origin sits at the thumb-tip / index-finger-tip pinch midpoint; direction blends
  // Meta Quest-style shoulder-pivot aim (65%) with anatomical wrist/knuckle->index aim (35%).
  computeHandRayPoseFromJoints(joints, side, viewerPos = { x: 0, y: 0, z: 0 }, viewerYaw = 0) {
    if (!joints) return null;
    const thumb = this._copyVec3(joints.thumbTip);
    const index = this._copyVec3(joints.indexTip);
    const meta = this._copyVec3(joints.indexMeta);
    const wrist = this._copyVec3(joints.wrist);

    let origin = null;
    if (thumb && index) {
      origin = {
        x: (thumb.x + index.x) * 0.5,
        y: (thumb.y + index.y) * 0.5,
        z: (thumb.z + index.z) * 0.5
      };
    } else if (index) {
      origin = index;
    } else if (thumb) {
      origin = thumb;
    } else {
      return null;
    }

    const dirSources = [];
    const handBase = wrist || meta;
    if (handBase && index) {
      dirSources.push({
        weight: 0.35,
        vec: this._normalizeVec3({
          x: index.x - handBase.x,
          y: index.y - handBase.y,
          z: index.z - handBase.z
        })
      });
    } else if (handBase) {
      dirSources.push({
        weight: 0.35,
        vec: this._normalizeVec3({
          x: origin.x - handBase.x,
          y: origin.y - handBase.y,
          z: origin.z - handBase.z
        })
      });
    }

    // Ergonomic shoulder anchor rotated by camera yaw so pointing feels natural while looking around
    const sideSign = side === 'left' ? -1 : 1;
    const shoulder = {
      x: viewerPos.x + Math.cos(viewerYaw) * (sideSign * 0.18),
      y: viewerPos.y - 0.14,
      z: viewerPos.z - Math.sin(viewerYaw) * (sideSign * 0.18)
    };
    const shoulderVec = {
      x: origin.x - shoulder.x,
      y: origin.y - shoulder.y,
      z: origin.z - shoulder.z
    };
    if (Math.hypot(shoulderVec.x, shoulderVec.y, shoulderVec.z) > 0.05) {
      dirSources.push({
        weight: dirSources.length > 0 ? 0.65 : 1.0,
        vec: this._normalizeVec3(shoulderVec)
      });
    }

    let dx = 0, dy = 0, dz = 0;
    for (const s of dirSources) {
      dx += s.vec.x * s.weight;
      dy += s.vec.y * s.weight;
      dz += s.vec.z * s.weight;
    }
    const direction = dirSources.length > 0
      ? this._normalizeVec3({ x: dx, y: dy, z: dz })
      : { x: 0, y: 0, z: -1 };

    return {
      position: origin,
      direction,
      quaternion: this._quatFromNegZToDir(direction),
      source: 'joints'
    };
  }

  _updateAirJoystickFromPoint(cur) {
    const state = this.handPinchState.right;
    if (!state.active || !state.anchor || !cur) return;

    const viewer = this._getViewerPoseLocal();
    const dxWorld = cur.x - state.anchor.x;
    const dyWorld = cur.y - state.anchor.y;
    const dzWorld = cur.z - state.anchor.z;

    // Project lateral throw onto camera horizontal right axis so steering stays intuitive if pilot turns head
    const rightX = Math.cos(viewer.yaw);
    const rightZ = -Math.sin(viewer.yaw);
    const lateral = dxWorld * rightX + dzWorld * rightZ;
    const vertical = dyWorld;

    const normX = lateral / this.handMaxThrowX;
    const normY = vertical / this.handMaxThrowY;
    const mag = Math.hypot(normX, normY);
    const deadNorm = this.handDeadzoneMeters / Math.min(this.handMaxThrowX, this.handMaxThrowY);

    let targetX = 0;
    let targetY = 0;
    if (mag > deadNorm) {
      const scaled = Math.min(1.0, (mag - deadNorm) / (1.0 - deadNorm));
      targetX = (normX / mag) * scaled;
      targetY = (normY / mag) * scaled;
    }

    const a = this.handSmoothingAlpha;
    this.handStick = {
      x: this.handStick.x + (targetX - this.handStick.x) * a,
      y: this.handStick.y + (targetY - this.handStick.y) * a
    };
    if (targetX === 0 && targetY === 0 && Math.hypot(this.handStick.x, this.handStick.y) < 0.015) {
      this.handStick = { x: 0, y: 0 };
    }
    this.syncAnalogToShip();

    // Update 3D virtual air-joystick ring & knob visual anchored at initial pinch point
    if (this.handJoystickVisualEl && this.handJoystickVisualEl.object3D) {
      this.handJoystickVisualEl.object3D.position.set(state.anchor.x, state.anchor.y, state.anchor.z);
      if (this.handJoystickVisualEl.object3D.rotation && typeof this.handJoystickVisualEl.object3D.rotation.set === 'function') {
        this.handJoystickVisualEl.object3D.rotation.set(0, viewer.yaw, 0);
      }
      this._setEntityVisible(this.handJoystickVisualEl, true);
    }
    if (this.handJoystickKnobEl && this.handJoystickKnobEl.object3D) {
      const clampedMag = Math.hypot(targetX, targetY);
      const kx = clampedMag > 0 ? targetX * this.handMaxThrowX : 0;
      const ky = clampedMag > 0 ? targetY * this.handMaxThrowY : 0;
      this.handJoystickKnobEl.object3D.position.set(kx, ky, 0.008);
    }
  }

  _startRightPinchSteering(anchor) {
    if (!anchor || this.menuPointerActive) return;
    this.handPinchState.right = { active: true, anchor: this._copyVec3(anchor) };
    this.handStick = { x: 0, y: 0 };
    this.syncAnalogToShip();
    if (this.handJoystickVisualEl && this.handJoystickVisualEl.object3D) {
      const viewer = this._getViewerPoseLocal();
      this.handJoystickVisualEl.object3D.position.set(anchor.x, anchor.y, anchor.z);
      if (this.handJoystickVisualEl.object3D.rotation && typeof this.handJoystickVisualEl.object3D.rotation.set === 'function') {
        this.handJoystickVisualEl.object3D.rotation.set(0, viewer.yaw, 0);
      }
      this._setEntityVisible(this.handJoystickVisualEl, true);
    }
    if (this.handJoystickKnobEl && this.handJoystickKnobEl.object3D) {
      this.handJoystickKnobEl.object3D.position.set(0, 0, 0.008);
    }
  }

  _endRightPinchSteering() {
    this.handPinchState.right = { active: false, anchor: null };
    this.handStick = { x: 0, y: 0 };
    this._setEntityVisible(this.handJoystickVisualEl, false);
    this.syncAnalogToShip();
  }

  _getJointPosition(frame, refSpace, hand, jointName) {
    if (!hand || typeof hand.get !== 'function' || typeof frame.getJointPose !== 'function') return null;
    const space = hand.get(jointName);
    if (!space) return null;
    try {
      const pose = frame.getJointPose(space, refSpace);
      return (pose && pose.transform && pose.transform.position)
        ? this._copyVec3(pose.transform.position)
        : null;
    } catch (_) {
      return null;
    }
  }

  _updateCursorVisual(side) {
    const cursorEl = this.handCursorEls[side];
    if (!cursorEl || !cursorEl.object3D) return;
    const hitWorld = this.hoveredIntersectionPoint[side];
    const hovered = this.hoveredByHandTracking[side];
    const allowCursor = this.menuPointerActive ||
      (this.hudPanelPointerActive && this._isNeuroHudElement(hovered));
    if (!allowCursor || !hovered || !this._isElementVisible(hovered) || !hitWorld) {
      this._setEntityVisible(cursorEl, false);
      return;
    }

    const rigObj = this.ship && this.ship.camera;
    let localPt = this._copyVec3(hitWorld);
    if (rigObj && typeof rigObj.worldToLocal === 'function' && typeof THREE !== 'undefined' && THREE.Vector3) {
      const v = new THREE.Vector3(hitWorld.x, hitWorld.y, hitWorld.z);
      rigObj.worldToLocal(v);
      localPt = { x: v.x, y: v.y, z: v.z };
    }
    const viewer = this._getViewerPoseLocal();
    // Pull cursor 8mm toward viewer so it never z-fights with UI card plane
    const toViewer = this._normalizeVec3({
      x: viewer.position.x - localPt.x,
      y: viewer.position.y - localPt.y,
      z: viewer.position.z - localPt.z
    });
    cursorEl.object3D.position.set(
      localPt.x + toViewer.x * 0.008,
      localPt.y + toViewer.y * 0.008,
      localPt.z + toViewer.z * 0.008
    );
    if (typeof cursorEl.object3D.lookAt === 'function' && typeof THREE !== 'undefined' && THREE.Vector3) {
      cursorEl.object3D.lookAt(new THREE.Vector3(viewer.position.x, viewer.position.y, viewer.position.z));
    }
    this._setEntityVisible(cursorEl, true);
  }

  // Called every XR frame from `xr-hand-pointer-sync` (runs during menus, pause, AND active flight!)
  updateHandFrame() {
    if (this.activeInputSource !== 'hands') {
      return;
    }
    const session = this.sceneEl && this.sceneEl.xrSession;
    const renderer = this.sceneEl && this.sceneEl.renderer;
    const frame = renderer && renderer.xr && typeof renderer.xr.getFrame === 'function'
      ? renderer.xr.getFrame()
      : null;
    const refSpace = (this.sceneEl && this.sceneEl.systems &&
                      this.sceneEl.systems['tracked-controls'] &&
                      this.sceneEl.systems['tracked-controls'].referenceSpace) ||
                     (renderer && renderer.xr && typeof renderer.xr.getReferenceSpace === 'function'
                       ? renderer.xr.getReferenceSpace()
                       : null);

    if (!session || !session.inputSources || !frame || !refSpace) {
      return;
    }

    const viewer = this._getViewerPoseLocal();
    const seen = { left: false, right: false };

    for (const src of session.inputSources) {
      if (!src || !src.hand) continue;
      const side = src.handedness === 'left' ? 'left' : (src.handedness === 'right' ? 'right' : null);
      if (!side) continue;
      seen[side] = true;

      const thumbTip = this._getJointPosition(frame, refSpace, src.hand, 'thumb-tip');
      const indexTip = this._getJointPosition(frame, refSpace, src.hand, 'index-finger-tip');
      const indexMeta = this._getJointPosition(frame, refSpace, src.hand, 'index-finger-metacarpal');
      const wrist = this._getJointPosition(frame, refSpace, src.hand, 'wrist');

      const pinchMid = (thumbTip && indexTip)
        ? {
          x: (thumbTip.x + indexTip.x) * 0.5,
          y: (thumbTip.y + indexTip.y) * 0.5,
          z: (thumbTip.z + indexTip.z) * 0.5
        }
        : (indexTip || thumbTip || null);
      const pinchDist = (thumbTip && indexTip)
        ? Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y, thumbTip.z - indexTip.z)
        : null;

      this.latestPinchMid[side] = pinchMid;
      this.latestPinchDist[side] = pinchDist;

      // Subtle glowing pinch-point bead right between thumb & index fingertips
      const dotEl = this.handPinchDotEls[side];
      if (dotEl && dotEl.object3D && pinchMid) {
        dotEl.object3D.position.set(pinchMid.x, pinchMid.y, pinchMid.z);
        const s = this.handPinchState[side].active ? 1.35 : 0.85;
        if (dotEl.object3D.scale && typeof dotEl.object3D.scale.setScalar === 'function') {
          dotEl.object3D.scale.setScalar(s);
        }
        this._setEntityVisible(dotEl, true);
      } else {
        this._setEntityVisible(dotEl, false);
      }

      // Compute hand ray pose: native WebXR `targetRaySpace` (exact Quest 3 OS ray) -> joint fallback
      let rawPose = null;
      if (src.targetRaySpace && typeof frame.getPose === 'function') {
        try {
          const xrPose = frame.getPose(src.targetRaySpace, refSpace);
          if (xrPose && xrPose.transform && xrPose.transform.position && xrPose.transform.orientation) {
            rawPose = {
              position: this._copyVec3(xrPose.transform.position),
              quaternion: {
                x: Number(xrPose.transform.orientation.x) || 0,
                y: Number(xrPose.transform.orientation.y) || 0,
                z: Number(xrPose.transform.orientation.z) || 0,
                w: Number(xrPose.transform.orientation.w) || 1
              },
              source: 'targetRaySpace'
            };
          }
        } catch (_) {}
      }
      if (!rawPose) {
        rawPose = this.computeHandRayPoseFromJoints(
          { thumbTip, indexTip, indexMeta, wrist },
          side,
          viewer.position,
          viewer.yaw
        );
      }

      const rayEl = side === 'left' ? this.leftHandRayEl : this.rightHandRayEl;
      if (rayEl && rayEl.object3D && rawPose && rawPose.position && rawPose.quaternion) {
        const prev = this.smoothedRayPose[side];
        const nextPose = prev
          ? {
            position: this._lerpVec3(prev.position, rawPose.position, 0.55),
            quaternion: this._nlerpQuat(prev.quaternion, rawPose.quaternion, 0.45)
          }
          : { position: rawPose.position, quaternion: rawPose.quaternion };
        this.smoothedRayPose[side] = nextPose;
        rayEl.object3D.position.set(nextPose.position.x, nextPose.position.y, nextPose.position.z);
        if (rayEl.object3D.quaternion && typeof rayEl.object3D.quaternion.set === 'function') {
          rayEl.object3D.quaternion.set(
            nextPose.quaternion.x,
            nextPose.quaternion.y,
            nextPose.quaternion.z,
            nextPose.quaternion.w
          );
        }
        const hoveredHud = this.hoveredByHandTracking[side];
        const showHoverRay = !!(hoveredHud && this._isElementVisible(hoveredHud) && this._isNeuroHudElement(hoveredHud));
        this._setEntityVisible(rayEl, this.menuPointerActive || (this.hudPanelPointerActive && showHoverRay));
      } else if (rayEl) {
        this._setEntityVisible(rayEl, false);
      }

      this._updateCursorVisual(side);

      // Robust live pinch hysteresis & steering for right hand during flight
      if (side === 'right' && !this.menuPointerActive && pinchMid) {
        if (this.handPinchState.right.active) {
          if (pinchDist !== null && pinchDist > this.handPinchReleaseMeters) {
            this._endRightPinchSteering();
          } else {
            this._updateAirJoystickFromPoint(pinchMid);
          }
        } else if (pinchDist !== null && pinchDist < this.handPinchStartMeters) {
          this._startRightPinchSteering(pinchMid);
        }
      }
    }

    for (const side of ['left', 'right']) {
      if (!seen[side]) {
        const rayEl = side === 'left' ? this.leftHandRayEl : this.rightHandRayEl;
        this._setEntityVisible(rayEl, false);
        this._setEntityVisible(this.handCursorEls[side], false);
        this._setEntityVisible(this.handPinchDotEls[side], false);
        this.latestPinchMid[side] = null;
        this.latestPinchDist[side] = null;
        this.smoothedRayPose[side] = null;
        if (side === 'right' && this.handPinchState.right.active) {
          this._endRightPinchSteering();
        }
      }
    }
  }

  bindHandTracking(handEl, rayEl, side) {
    if (!handEl) return;

    this.addListener(handEl, 'hand-tracking-extras-ready', () => {
      this.handsDetectedInSession = true;
      this.evaluateInputSources();
    });

    const rayTarget = rayEl || handEl;
    this.addListener(rayTarget, 'raycaster-intersection', (evt) => {
      const els = evt && evt.detail && evt.detail.els;
      const intersections = evt && evt.detail && evt.detail.intersections;
      this.hoveredByHandTracking[side] = (els && els.length > 0) ? els[0] : null;
      this.hoveredIntersectionPoint[side] = (intersections && intersections[0] && intersections[0].point)
        ? this._copyVec3(intersections[0].point)
        : null;
      this._updateRayHoverStyle(rayTarget, side);
      this._updateCursorVisual(side);
    });

    this.addListener(rayTarget, 'raycaster-intersection-cleared', () => {
      this.hoveredByHandTracking[side] = null;
      this.hoveredIntersectionPoint[side] = null;
      this._updateRayHoverStyle(rayTarget, side);
      this._updateCursorVisual(side);
    });

    this.addListener(handEl, 'pinchstarted', (evt) => {
      this.handsDetectedInSession = true;
      this.evaluateInputSources();
      if (this.activeInputSource !== 'hands') return;

      // Menu / Paused Neuro UI interaction: Pinch clicks any hovered card (debounced)
      if (this.menuPointerActive) {
        const hovered = this.getActiveHoveredTarget(handEl, side, true);
        if (hovered) {
          const now = Date.now();
          if (now - this.lastMenuClickAt[side] < 300) return;
          this.lastMenuClickAt[side] = now;
          this.dispatchRayClick(hovered);
        }
        return;
      }

      // During active flight, allow pinching the visible Neuro/EEG tab or expanded panel
      if (this.hudPanelPointerActive) {
        const hoveredHud = this.getActiveHoveredTarget(handEl, side, true);
        if (hoveredHud && this._isNeuroHudElement(hoveredHud) && this._isElementVisible(hoveredHud)) {
          const now = Date.now();
          if (now - this.lastMenuClickAt[side] < 300) return;
          this.lastMenuClickAt[side] = now;
          this.dispatchRayClick(hoveredHud);
          return;
        }
      }

      if (side === 'right') {
        const anchor = this._getPinchPointRigLocal(side, evt);
        if (anchor && !this.handPinchState.right.active) {
          this._startRightPinchSteering(anchor);
        }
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
      if (this.activeInputSource !== 'hands' || side !== 'right' || this.menuPointerActive) return;
      if (!this.handPinchState.right.active || !this.handPinchState.right.anchor) return;
      const cur = this._getPinchPointRigLocal(side, evt);
      if (cur) {
        this._updateAirJoystickFromPoint(cur);
      }
    });

    this.addListener(handEl, 'pinchended', () => {
      if (side === 'right') {
        // When live XR joint tracking sees the pinch is still held within release hysteresis (3.6 cm),
        // ignore A-Frame's tight 2.0 cm transient drop to prevent jittery steering cutouts during fast dodges.
        const dist = this.latestPinchDist.right;
        if (this.handPinchState.right.active && dist !== null && dist <= this.handPinchReleaseMeters) {
          return;
        }
        this._endRightPinchSteering();
      } else {
        this.handPinchState.left = { active: false, anchor: null };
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
      if (!this.menuPointerActive && this.hudPanelPointerActive && side === 'right') {
        const showHover = !!(this.hoveredByHand[side] &&
          this._isElementVisible(this.hoveredByHand[side]) &&
          this._isNeuroHudElement(this.hoveredByHand[side]));
        handEl.setAttribute('line', `visible: ${showHover}`);
      }
    });
    this.addListener(handEl, 'raycaster-intersection-cleared', () => {
      this.hoveredByHand[side] = null;
      if (!this.menuPointerActive && this.hudPanelPointerActive && side === 'right') {
        handEl.setAttribute('line', 'visible: false');
      }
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
      // Right Touch Controller: Ray menu or visible Neuro/EEG tab click; otherwise Flight & Lifecycle buttons
      this.addListener(handEl, 'abuttondown', onPrimary);
      this.addListener(handEl, 'triggerdown', () => {
        const target = this.getActiveHoveredTarget(handEl, side, false);
        if (target && (this.menuPointerActive || (this.hudPanelPointerActive && this._isNeuroHudElement(target)))) {
          if (this.dispatchRayClick(target)) return;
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
    this._setEntityVisible(this.handJoystickVisualEl, false);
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
    this.hideAllHandVisuals();
  }
}

window.XRInputController = XRInputController;

// Register per-XR-frame hand pointer updater ONLY inside real A-Frame (guards Node mock harnesses)
if (typeof AFRAME !== 'undefined' && AFRAME.components && typeof AFRAME.registerComponent === 'function' &&
    !AFRAME.components['xr-hand-pointer-sync']) {
  AFRAME.registerComponent('xr-hand-pointer-sync', {
    tick: function () {
      const game = this.el && this.el.components && this.el.components['space-game'];
      if (game && game.xrInput && typeof game.xrInput.updateHandFrame === 'function') {
        game.xrInput.updateHandFrame();
      }
    }
  });
}
