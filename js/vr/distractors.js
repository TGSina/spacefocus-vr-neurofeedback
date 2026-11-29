/* Stage 3+: Redesigned Peripheral Environmental Distractor Engine
 * STRICT SPATIAL HIERARCHY:
 * - Center Flight Corridor (|X| <= 9.5, |Y| <= 4.8): 100% EXCLUSION ZONE.
 *   Strictly reserved for solid physical asteroids to avoid visual ambiguity.
 * - Peripheral Zones (|X| >= 10.5 or |Y| >= 5.2): Reserved for 3 non-collidable
 *   eye-catching distractors (Neon Comets, Signal Buoys, Holographic Noise Shards)
 *   and a 2D screen-edge HUD interference overlay.
 */

// Playable flight corridor exclusion boundary (ship reachable bounds are [-8.25, +8.25] & [-3.8, +3.8])
const PLAYABLE_EXCLUSION_ZONE = {
  minX: -9.5,
  maxX: 9.5,
  minY: -4.8,
  maxY: 4.8
};

// 4 Outer Peripheral Spawn Zones
const PERIPHERAL_ZONES = [
  { name: 'left',   xMin: -18.5, xMax: -11.0, yMin: -7.0, yMax: 7.0 },
  { name: 'right',  xMin: 11.0,  xMax: 18.5,  yMin: -7.0, yMax: 7.0 },
  { name: 'top',    xMin: -15.0, xMax: 15.0,  yMin: 5.4,  yMax: 9.5 },
  { name: 'bottom', xMin: -15.0, xMax: 15.0,  yMin: -9.5, yMax: -5.4 }
];

class DistractorSystem {
  constructor(containerEl, soundEffects) {
    this.container = containerEl;
    this.audio = soundEffects;
    this.overlayEl = document.getElementById('peripheral-noise-overlay');
    this.distractors = [];
    this.spawnTimer = 2.5;
    this.sustainedFocusTimer = 0;
    this.requiredFocusDuration = 3.5; // seconds of high attention needed
    this.distractorActive = false;
    this.activeWarningDuration = 0;
    this.shieldCalmSuppression = 0;
    this.safeDockSuppressed = false;
  }

  reset() {
    this.clearAll();
    this.spawnTimer = 3.0;
    this.sustainedFocusTimer = 0;
    this.distractorActive = false;
    this.activeWarningDuration = 0;
    this.shieldCalmSuppression = 0;
    this.safeDockSuppressed = false;
    if (this.overlayEl) {
      this.overlayEl.style.opacity = '0';
    }
  }

  suppressSafeDock(active) {
    this.safeDockSuppressed = !!active;
    if (active) {
      this.clearAll();
      this.sustainedFocusTimer = 0;
      this.activeWarningDuration = 0;
      if (this.overlayEl) {
        this.overlayEl.style.opacity = '0';
      }
    }
  }

  clearAll() {
    for (const d of this.distractors) {
      if (d.el && d.el.parentNode) {
        d.el.parentNode.removeChild(d.el);
      }
    }
    this.distractors = [];
    this.distractorActive = false;
  }

  // Smoothly dissolve / sweep away all active peripheral distractors and reset 2D interference
  triggerShieldWaveClear() {
    this.shieldCalmSuppression = 3.0; // 3 seconds of calm post-wave
    this.sustainedFocusTimer = 0;
    this.distractorActive = false;
    this.activeWarningDuration = 0;

    // Immediately clear 2D interference overlay
    if (this.overlayEl) {
      this.overlayEl.style.opacity = '0';
      this.overlayEl.style.transition = 'opacity 200ms ease-out';
    }

    // Mark all active 3D distractors for rapid dissolution outwards
    for (const d of this.distractors) {
      d.dissolving = true;
      d.dissolveSpeed = 2.5;
    }
  }

  /* -------------------------------------------------------------
   * 3 DISTINCT PERIPHERAL 3D DISTRACTOR TYPES
   * ----------------------------------------------------------- */

  // Type A – Passing Neon Comets / Light Streaks
  createNeonComet(zone, level) {
    const el = document.createElement('a-entity');
    const colors = ['#00f0ff', '#ff0088', '#39ff14'];
    const chosenColor = colors[Math.floor(Math.random() * colors.length)];

    // Elongated glowing sleek cone/cylinder (semi-transparent opacity: 0.55)
    const streak = document.createElement('a-cylinder');
    streak.setAttribute('radius', '0.08');
    streak.setAttribute('height', '4.2');
    streak.setAttribute('rotation', '90 0 0');
    streak.setAttribute('material', {
      color: chosenColor,
      shader: 'flat',
      transparent: true,
      opacity: 0.55
    });
    el.appendChild(streak);

    // Tip glow
    const tip = document.createElement('a-cone');
    tip.setAttribute('radius-bottom', '0.14');
    tip.setAttribute('radius-top', '0.01');
    tip.setAttribute('height', '1.1');
    tip.setAttribute('rotation', '90 0 0');
    tip.setAttribute('position', '0 0 2.4');
    tip.setAttribute('material', {
      color: '#ffffff',
      shader: 'flat',
      transparent: true,
      opacity: 0.8
    });
    el.appendChild(tip);

    // Trailing sparks / faint energy tail
    const spark1 = document.createElement('a-sphere');
    spark1.setAttribute('radius', '0.12');
    spark1.setAttribute('position', '0 0 -2.3');
    spark1.setAttribute('material', {
      color: chosenColor,
      shader: 'flat',
      transparent: true,
      opacity: 0.35
    });
    el.appendChild(spark1);

    const spark2 = document.createElement('a-sphere');
    spark2.setAttribute('radius', '0.07');
    spark2.setAttribute('position', '0 0 -3.4');
    spark2.setAttribute('material', {
      color: chosenColor,
      shader: 'flat',
      transparent: true,
      opacity: 0.2
    });
    el.appendChild(spark2);

    // High velocity streaking along Z
    const vz = 28 + level * 16;
    // Lateral velocity STRICTLY directed away from the center corridor
    let vx = 0;
    if (zone.name === 'left') vx = -(0.5 + Math.random() * 2.5);
    else if (zone.name === 'right') vx = (0.5 + Math.random() * 2.5);
    else vx = (Math.random() - 0.5) * 1.5;

    let vy = 0;
    if (zone.name === 'top') vy = (0.4 + Math.random() * 2.0);
    else if (zone.name === 'bottom') vy = -(0.4 + Math.random() * 2.0);
    else vy = (Math.random() - 0.5) * 1.5;

    return {
      el,
      type: 'comet',
      vx, vy, vz,
      spin: 0
    };
  }

  // Type B – Flashing Peripheral Signal Buoys
  createSignalBuoy(zone, level) {
    const el = document.createElement('a-entity');

    // 1. Dark metallic core cylinder
    const core = document.createElement('a-cylinder');
    core.setAttribute('radius', '0.30');
    core.setAttribute('height', '1.35');
    core.setAttribute('material', {
      color: '#111b27',
      metalness: 0.85,
      roughness: 0.25
    });
    el.appendChild(core);

    // 2. Rotating holographic halo rings
    const haloRing = document.createElement('a-ring');
    haloRing.setAttribute('radius-inner', '0.55');
    haloRing.setAttribute('radius-outer', '0.75');
    haloRing.setAttribute('rotation', '75 0 0');
    haloRing.setAttribute('material', {
      color: Math.random() > 0.5 ? '#00e5ff' : '#ff2d78',
      shader: 'flat',
      side: 'double',
      transparent: true,
      opacity: 0.6
    });
    el.appendChild(haloRing);

    // 3. Blinking beacon warning lights (top red, bottom amber)
    const beaconTop = document.createElement('a-sphere');
    beaconTop.setAttribute('radius', '0.18');
    beaconTop.setAttribute('position', '0 0.8 0');
    beaconTop.setAttribute('material', {
      color: '#ff2244',
      shader: 'flat',
      transparent: true,
      opacity: 0.95
    });
    el.appendChild(beaconTop);

    const beaconBottom = document.createElement('a-sphere');
    beaconBottom.setAttribute('radius', '0.14');
    beaconBottom.setAttribute('position', '0 -0.8 0');
    beaconBottom.setAttribute('material', {
      color: '#ffaa00',
      shader: 'flat',
      transparent: true,
      opacity: 0.95
    });
    el.appendChild(beaconBottom);

    const vz = 8 + level * 5;
    let vx = (zone.name === 'left' ? -0.2 : zone.name === 'right' ? 0.2 : 0);
    let vy = (zone.name === 'top' ? 0.2 : zone.name === 'bottom' ? -0.2 : 0);

    return {
      el,
      type: 'buoy',
      haloRing,
      beaconTop,
      vx, vy, vz,
      spin: 1.8,
      bobTime: Math.random() * 10,
      baseY: 0
    };
  }

  // Type C – Drifting Holographic Noise Shards
  createNoiseShards(zone, level) {
    const el = document.createElement('a-entity');
    const colors = ['#a855f7', '#06b6d4', '#8b5cf6', '#3b82f6'];

    // Cluster of 3-4 small flat wireframe polygons (triangles / hexagons)
    const shardCount = 3 + Math.floor(Math.random() * 2);
    for (let s = 0; s < shardCount; s++) {
      const shard = document.createElement('a-circle');
      const isHex = Math.random() > 0.5;
      shard.setAttribute('radius', (0.25 + Math.random() * 0.25).toFixed(2));
      shard.setAttribute('segments', isHex ? '6' : '3');
      shard.setAttribute('position', {
        x: (Math.random() - 0.5) * 1.4,
        y: (Math.random() - 0.5) * 1.4,
        z: (Math.random() - 0.5) * 1.4
      });
      shard.setAttribute('rotation', {
        x: Math.random() * 360,
        y: Math.random() * 360,
        z: Math.random() * 360
      });
      shard.setAttribute('material', {
        color: colors[Math.floor(Math.random() * colors.length)],
        wireframe: true,
        transparent: true,
        opacity: 0.40,
        side: 'double'
      });
      el.appendChild(shard);
    }

    const vz = 13 + level * 6;
    let vx = zone.name === 'left' ? -(0.3 + Math.random() * 0.8) : zone.name === 'right' ? (0.3 + Math.random() * 0.8) : 0;
    let vy = zone.name === 'top' ? (0.3 + Math.random() * 0.8) : zone.name === 'bottom' ? -(0.3 + Math.random() * 0.8) : 0;

    return {
      el,
      type: 'shards',
      vx, vy, vz,
      spin: (Math.random() - 0.5) * 3.5,
      jitterTimer: 0
    };
  }

  /* -------------------------------------------------------------
   * SPATIAL EXCLUSION & SPAWN PIPELINE
   * ----------------------------------------------------------- */

  spawnPeripheralDistractor(level) {
    if (!this.container || this.shieldCalmSuppression > 0) return;

    // 1. Pick one of the 4 strictly peripheral zones
    const zone = PERIPHERAL_ZONES[Math.floor(Math.random() * PERIPHERAL_ZONES.length)];

    // 2. Compute spawn coordinate strictly inside peripheral bounds
    const startX = zone.xMin + Math.random() * (zone.xMax - zone.xMin);
    const startY = zone.yMin + Math.random() * (zone.yMax - zone.yMin);
    const startZ = -70 - Math.random() * 25;

    // Safety assert: verify it is outside playable exclusion zone
    if (Math.abs(startX) < PLAYABLE_EXCLUSION_ZONE.maxX && Math.abs(startY) < PLAYABLE_EXCLUSION_ZONE.maxY) {
      return; // Absolute safety safeguard
    }

    // 3. Pick from the 3 new distinct types (Comet, Buoy, Shards)
    const roll = Math.random();
    let distractorData = null;

    if (roll < 0.40) {
      distractorData = this.createNeonComet(zone, level);
    } else if (roll < 0.72) {
      distractorData = this.createSignalBuoy(zone, level);
      distractorData.baseY = startY;
    } else {
      distractorData = this.createNoiseShards(zone, level);
    }

    distractorData.el.setAttribute('position', { x: startX, y: startY, z: startZ });
    this.container.appendChild(distractorData.el);
    this.distractors.push(distractorData);

    this.distractorActive = true;
    this.activeWarningDuration = 2.0;
    if (this.audio) this.audio.playDistractor();
  }

  // Animate, move, enforce exclusion corridor, and cull active 3D distractors
  animateDistractors(dt) {
    for (let i = this.distractors.length - 1; i >= 0; i--) {
      const d = this.distractors[i];
      const pos = d.el.object3D.position;

      // Handling dissolution (Shield Wave sweep)
      if (d.dissolving) {
        const curScale = d.el.object3D.scale.x;
        const newScale = Math.max(0.001, curScale - dt * 3.5);
        d.el.object3D.scale.set(newScale, newScale, newScale);
        pos.x += Math.sign(pos.x || 1) * 20.0 * dt; // Rapid outwards dispersal
        if (newScale <= 0.05) {
          if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
          this.distractors.splice(i, 1);
          continue;
        }
      }

      // Movement
      pos.x += d.vx * dt;
      pos.y += d.vy * dt;
      pos.z += d.vz * dt;

      // Strict Corridor Exclusion Enforcement:
      // If any distractor ever drifts too close to the playable corridor, push it outward
      if (Math.abs(pos.x) < PLAYABLE_EXCLUSION_ZONE.maxX && Math.abs(pos.y) < PLAYABLE_EXCLUSION_ZONE.maxY) {
        pos.x = (pos.x >= 0 ? 1 : -1) * (PLAYABLE_EXCLUSION_ZONE.maxX + 1.5);
      }

      // Type-specific animations
      if (d.type === 'buoy') {
        d.bobTime += dt * 3.0;
        pos.y = d.baseY + Math.sin(d.bobTime) * 0.6;
        if (d.haloRing) d.haloRing.object3D.rotation.z += dt * d.spin;
        // Fast flashing warning light
        const isBlinkOn = Math.sin(d.bobTime * 5.0) > 0;
        if (d.beaconTop) d.beaconTop.setAttribute('material', 'opacity', isBlinkOn ? 0.95 : 0.15);
      } else if (d.type === 'shards') {
        d.el.object3D.rotation.z += d.spin * dt;
        d.el.object3D.rotation.y += d.spin * 0.5 * dt;
        // Subtle micro-jitter glitch
        d.jitterTimer += dt;
        if (d.jitterTimer > 0.08) {
          d.jitterTimer = 0;
          pos.x += (Math.random() - 0.5) * 0.15;
          pos.y += (Math.random() - 0.5) * 0.15;
        }
      } else if (d.type === 'comet') {
        d.el.object3D.rotation.z += dt * 0.4;
      }

      // Cull after passing camera
      if (pos.z > 10.0 || Math.abs(pos.x) > 30.0 || Math.abs(pos.y) > 20.0) {
        if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
        this.distractors.splice(i, 1);
      }
    }
  }

  // Preferred decoupled update driven strictly by NeuroEffectEngine directives (no EEG math here)
  updateWithDirectives(dt, directives) {
    if (this.safeDockSuppressed || directives.suppressed) {
      if (this.overlayEl) this.overlayEl.style.opacity = '0';
      if (this.distractors.length > 0) this.clearAll();
      return;
    }

    this.shieldCalmSuppression = directives.shieldCalmSuppression || 0;

    if (this.activeWarningDuration > 0) {
      this.activeWarningDuration -= dt;
      if (this.activeWarningDuration <= 0 && this.distractors.length === 0) {
        this.distractorActive = false;
      }
    }

    if (this.overlayEl) {
      this.overlayEl.style.opacity = directives.noiseOpacity ?? '0';
    }

    if (directives.spawnEnabled) {
      this.spawnTimer -= dt;
      const spawnInterval = directives.spawnInterval ?? 4.0;
      if (this.spawnTimer <= 0) {
        this.spawnPeripheralDistractor(directives.level ?? 0.3);
        this.spawnTimer = spawnInterval * (0.85 + Math.random() * 0.3);
      }
    }

    this.animateDistractors(dt);
  }

  // Supports both directives object or legacy scalar (distractionLevel, attention, onShieldWaveTrigger)
  update(dt, distractionInput, attention, onShieldWaveTrigger) {
    if (distractionInput && typeof distractionInput === 'object') {
      this.updateWithDirectives(dt, distractionInput);
      return;
    }

    const distractionLevel = distractionInput;

    // Mode overlap protection: completely suppress distractors during Safe Dock
    if (this.safeDockSuppressed) {
      if (this.overlayEl) this.overlayEl.style.opacity = '0';
      this.sustainedFocusTimer = 0;
      if (this.distractors.length > 0) this.clearAll();
      return;
    }

    if (this.shieldCalmSuppression > 0) {
      this.shieldCalmSuppression -= dt;
    }

    if (this.activeWarningDuration > 0) {
      this.activeWarningDuration -= dt;
      if (this.activeWarningDuration <= 0 && this.distractors.length === 0) {
        this.distractorActive = false;
      }
    }

    // Dynamic 2D Screen-Edge Peripheral Interference Overlay
    if (this.overlayEl) {
      if (this.shieldCalmSuppression > 0 || distractionLevel <= 0.15) {
        this.overlayEl.style.opacity = '0';
      } else {
        const targetOpacity = (0.20 + (distractionLevel - 0.15) * 0.75).toFixed(2);
        this.overlayEl.style.opacity = String(targetOpacity);
      }
    }

    // Spawn logic scaled smoothly by Distraction Level
    if (distractionLevel > 0.15 && this.shieldCalmSuppression <= 0) {
      this.spawnTimer -= dt;
      const spawnInterval = THREE.MathUtils.lerp(4.0, 1.1, distractionLevel);
      if (this.spawnTimer <= 0) {
        this.spawnPeripheralDistractor(distractionLevel);
        this.spawnTimer = spawnInterval * (0.85 + Math.random() * 0.3);
      }
    } else {
      this.sustainedFocusTimer = 0;
    }

    this.animateDistractors(dt);

    // Legacy direct-call Impulse Control evaluation (for standalone DistractorSystem callers)
    const isChallenging = this.distractors.length > 0 || distractionLevel >= 0.35;
    if (isChallenging && attention >= 0.70 && this.shieldCalmSuppression <= 0) {
      this.sustainedFocusTimer += dt;
      if (this.sustainedFocusTimer >= this.requiredFocusDuration) {
        this.sustainedFocusTimer = 0;
        if (onShieldWaveTrigger) {
          onShieldWaveTrigger();
        }
      }
    } else if (attention < 0.60) {
      this.sustainedFocusTimer = Math.max(0, this.sustainedFocusTimer - dt * 2.0);
    }
  }

  getShieldChargePercent() {
    return Math.min(100, Math.round((this.sustainedFocusTimer / this.requiredFocusDuration) * 100));
  }

  isDistractorActive() {
    return this.distractorActive || this.distractors.length > 0;
  }

  destroy() {
    this.clearAll();
  }
}

window.DistractorSystem = DistractorSystem;
