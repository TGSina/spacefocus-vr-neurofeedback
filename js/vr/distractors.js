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
    this.surround360 = false;
    this.exclusionZone = { ...PLAYABLE_EXCLUSION_ZONE };
  }

  setPlayableBounds(bounds) {
    if (!bounds) {
      this.exclusionZone = { ...PLAYABLE_EXCLUSION_ZONE };
      return;
    }
    const maxX = Math.max(6.5, Number(bounds.maxX) || 6.5);
    const maxY = Math.max(3.5, Number(bounds.maxY) || 3.5);
    this.exclusionZone = {
      minX: -(maxX + 2.8),
      maxX: maxX + 2.8,
      minY: -(maxY + 1.8),
      maxY: maxY + 1.8
    };
  }

  setSurround360(enabled, playableBounds = null) {
    this.surround360 = !!enabled;
    if (playableBounds) {
      this.setPlayableBounds(playableBounds);
    }
  }

  getPeripheralZones() {
    const exX = this.exclusionZone.maxX;
    const exY = this.exclusionZone.maxY;
    const padX = Math.max(0, exX - PLAYABLE_EXCLUSION_ZONE.maxX);
    const padY = Math.max(0, exY - PLAYABLE_EXCLUSION_ZONE.maxY);

    const forwardZones = [
      { name: 'left',   xMin: -18.5 - padX, xMax: -(exX + 1.5), yMin: -7.0 - padY, yMax: 7.0 + padY, zMin: -95, zMax: -70 },
      { name: 'right',  xMin: exX + 1.5,    xMax: 18.5 + padX,  yMin: -7.0 - padY, yMax: 7.0 + padY, zMin: -95, zMax: -70 },
      { name: 'top',    xMin: -15.0 - padX, xMax: 15.0 + padX,  yMin: exY + 0.8,   yMax: exY + 5.0,  zMin: -95, zMax: -70 },
      { name: 'bottom', xMin: -15.0 - padX, xMax: 15.0 + padX,  yMin: -(exY + 5.0), yMax: -(exY + 0.8), zMin: -95, zMax: -70 }
    ];

    if (!this.surround360) {
      return forwardZones;
    }

    // Full 360° Quest 3 Surround Zones (sides, overhead, underfoot, and rear hemisphere arcs)
    return forwardZones.concat([
      { name: 'side-left',   xMin: -(exX + 9.5), xMax: -(exX + 2.0), yMin: -6.0,         yMax: 6.0,         zMin: -16, zMax: 18 },
      { name: 'side-right',  xMin: exX + 2.0,    xMax: exX + 9.5,    yMin: -6.0,         yMax: 6.0,         zMin: -16, zMax: 18 },
      { name: 'overhead',    xMin: -14.0,        xMax: 14.0,         yMin: exY + 1.8,    yMax: exY + 6.5,   zMin: -24, zMax: 18 },
      { name: 'underfoot',   xMin: -14.0,        xMax: 14.0,         yMin: -(exY + 6.5), yMax: -(exY + 1.8), zMin: -24, zMax: 18 },
      { name: 'aft-left',    xMin: -(exX + 9.0), xMax: -(exX + 1.8), yMin: -6.5,         yMax: 6.5,         zMin: 14,  zMax: 34 },
      { name: 'aft-right',   xMin: exX + 1.8,    xMax: exX + 9.0,    yMin: -6.5,         yMax: 6.5,         zMin: 14,  zMax: 34 }
    ]);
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

    // High velocity streaking along corridor/surround tangent (aft distractors streak toward peripheral front/side)
    let vz = 28 + level * 16;
    if (zone.name === 'aft-left' || zone.name === 'aft-right') {
      vz = -(12 + level * 8);
    } else if (zone.name === 'side-left' || zone.name === 'side-right' || zone.name === 'overhead' || zone.name === 'underfoot') {
      vz = 14 + level * 9;
    }

    // Lateral velocity STRICTLY directed away from the center corridor
    let vx = 0;
    if (zone.name === 'left' || zone.name === 'side-left' || zone.name === 'aft-left') vx = -(0.5 + Math.random() * 2.5);
    else if (zone.name === 'right' || zone.name === 'side-right' || zone.name === 'aft-right') vx = (0.5 + Math.random() * 2.5);
    else vx = (Math.random() - 0.5) * 1.5;

    let vy = 0;
    if (zone.name === 'top' || zone.name === 'overhead') vy = (0.4 + Math.random() * 2.0);
    else if (zone.name === 'bottom' || zone.name === 'underfoot') vy = -(0.4 + Math.random() * 2.0);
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

    let vz = 8 + level * 5;
    if (zone.name === 'aft-left' || zone.name === 'aft-right') vz = -(4 + level * 3);
    else if (zone.name === 'side-left' || zone.name === 'side-right' || zone.name === 'overhead' || zone.name === 'underfoot') vz = 5 + level * 3;
    const isLeft = zone.name === 'left' || zone.name === 'side-left' || zone.name === 'aft-left';
    const isRight = zone.name === 'right' || zone.name === 'side-right' || zone.name === 'aft-right';
    const isTop = zone.name === 'top' || zone.name === 'overhead';
    const isBottom = zone.name === 'bottom' || zone.name === 'underfoot';
    let vx = (isLeft ? -0.2 : isRight ? 0.2 : 0);
    let vy = (isTop ? 0.2 : isBottom ? -0.2 : 0);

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

    let vz = 13 + level * 6;
    if (zone.name === 'aft-left' || zone.name === 'aft-right') vz = -(6 + level * 4);
    else if (zone.name === 'side-left' || zone.name === 'side-right' || zone.name === 'overhead' || zone.name === 'underfoot') vz = 8 + level * 4;
    const isLeft = zone.name === 'left' || zone.name === 'side-left' || zone.name === 'aft-left';
    const isRight = zone.name === 'right' || zone.name === 'side-right' || zone.name === 'aft-right';
    const isTop = zone.name === 'top' || zone.name === 'overhead';
    const isBottom = zone.name === 'bottom' || zone.name === 'underfoot';
    let vx = isLeft ? -(0.3 + Math.random() * 0.8) : isRight ? (0.3 + Math.random() * 0.8) : 0;
    let vy = isTop ? (0.3 + Math.random() * 0.8) : isBottom ? -(0.3 + Math.random() * 0.8) : 0;

    return {
      el,
      type: 'shards',
      vx, vy, vz,
      spin: (Math.random() - 0.5) * 3.5,
      jitterTimer: 0
    };
  }

  _resolveZoneVelocity(zoneName, { fwdZ, sideZ, aftZ, latScale = 0.8, latJitter = 0 }) {
    const isLeft = zoneName === 'left' || zoneName === 'side-left' || zoneName === 'aft-left';
    const isRight = zoneName === 'right' || zoneName === 'side-right' || zoneName === 'aft-right';
    const isTop = zoneName === 'top' || zoneName === 'overhead';
    const isBottom = zoneName === 'bottom' || zoneName === 'underfoot';

    let vz = fwdZ;
    if (zoneName === 'aft-left' || zoneName === 'aft-right') vz = aftZ;
    else if (zoneName === 'side-left' || zoneName === 'side-right' || zoneName === 'overhead' || zoneName === 'underfoot') vz = sideZ;

    const vx = isLeft ? -latScale : isRight ? latScale : (latJitter ? (Math.random() - 0.5) * latJitter : 0);
    const vy = isTop ? latScale : isBottom ? -latScale : (latJitter ? (Math.random() - 0.5) * latJitter : 0);
    return { vx, vy, vz };
  }

  // Type D – Peripheral Cruising Alien / Escort Spacecraft (for rich space-like Distractor Storms)
  createSpaceCraft(zone, level) {
    const el = document.createElement('a-entity');
    const hulls = ['#4fd1ff', '#ff5ea8', '#ffa94d', '#9f7aea'];
    const accent = hulls[Math.floor(Math.random() * hulls.length)];

    const fuselage = document.createElement('a-cylinder');
    fuselage.setAttribute('rotation', '90 0 0');
    fuselage.setAttribute('radius', '0.32');
    fuselage.setAttribute('height', '2.2');
    fuselage.setAttribute('material', { color: '#1b2b3d', metalness: 0.6, roughness: 0.35 });
    el.appendChild(fuselage);

    const nose = document.createElement('a-cone');
    nose.setAttribute('position', '0 0 1.45');
    nose.setAttribute('rotation', '90 0 0');
    nose.setAttribute('radius-bottom', '0.32');
    nose.setAttribute('height', '0.75');
    nose.setAttribute('material', { color: accent, metalness: 0.45, roughness: 0.3 });
    el.appendChild(nose);

    const wings = document.createElement('a-box');
    wings.setAttribute('position', '0 0 -0.15');
    wings.setAttribute('width', '2.5');
    wings.setAttribute('height', '0.09');
    wings.setAttribute('depth', '0.75');
    wings.setAttribute('material', { color: '#3b526b', metalness: 0.45, roughness: 0.4 });
    el.appendChild(wings);

    const canopy = document.createElement('a-sphere');
    canopy.setAttribute('position', '0 0.24 0.35');
    canopy.setAttribute('scale', '0.26 0.18 0.55');
    canopy.setAttribute('material', { color: accent, shader: 'flat', transparent: true, opacity: 0.85 });
    el.appendChild(canopy);

    const engine = document.createElement('a-sphere');
    engine.setAttribute('position', '0 0 -1.25');
    engine.setAttribute('radius', '0.24');
    engine.setAttribute('material', { color: '#78f5ff', shader: 'flat', transparent: true, opacity: 0.92 });
    el.appendChild(engine);

    const { vx, vy, vz } = this._resolveZoneVelocity(zone.name, {
      fwdZ: 20 + level * 12,
      sideZ: 12 + level * 7,
      aftZ: -(9 + level * 5),
      latScale: 0.55 + Math.random() * 0.75,
      latJitter: 0.9
    });
    if (vz < 0) el.setAttribute('rotation', '0 180 0');

    return {
      el,
      type: 'spacecraft',
      vx, vy, vz,
      spin: (Math.random() - 0.5) * 0.9,
      bobTime: Math.random() * 6
    };
  }

  // Type E – Glowing Tumbling Rogue Space Meteor / Ember Debris
  createSpaceMeteor(zone, level) {
    const el = document.createElement('a-entity');
    const palette = ['#ff8844', '#a855f7', '#38bdf8'];
    const glowColor = palette[Math.floor(Math.random() * palette.length)];

    const core = document.createElement('a-sphere');
    core.setAttribute('radius', (0.55 + Math.random() * 0.35).toFixed(2));
    core.setAttribute('segments-width', '7');
    core.setAttribute('segments-height', '5');
    core.setAttribute('material', { color: '#475569', roughness: 0.9, flatShading: true });
    el.appendChild(core);

    const halo = document.createElement('a-ring');
    halo.setAttribute('radius-inner', '0.78');
    halo.setAttribute('radius-outer', '0.96');
    halo.setAttribute('rotation', '65 20 0');
    halo.setAttribute('material', { color: glowColor, shader: 'flat', side: 'double', transparent: true, opacity: 0.52 });
    el.appendChild(halo);

    const { vx, vy, vz } = this._resolveZoneVelocity(zone.name, {
      fwdZ: 15 + level * 9,
      sideZ: 9 + level * 5,
      aftZ: -(7 + level * 4),
      latScale: 0.45 + Math.random() * 0.65,
      latJitter: 0.8
    });

    return {
      el,
      type: 'meteor',
      vx, vy, vz,
      spin: (Math.random() - 0.5) * 2.4
    };
  }

  /* -------------------------------------------------------------
   * SPATIAL EXCLUSION & SPAWN PIPELINE
   * ----------------------------------------------------------- */

  spawnPeripheralDistractor(level, forcedZoneName = null) {
    if (!this.container || this.shieldCalmSuppression > 0) return null;

    // 1. Pick one of the strict peripheral / 360° surround zones
    const zones = this.getPeripheralZones();
    const matched = forcedZoneName ? zones.find(z => z.name === forcedZoneName) : null;
    const zone = matched || zones[Math.floor(Math.random() * zones.length)];

    // 2. Compute spawn coordinate strictly inside peripheral bounds
    const startX = zone.xMin + Math.random() * (zone.xMax - zone.xMin);
    const startY = zone.yMin + Math.random() * (zone.yMax - zone.yMin);
    const zMin = zone.zMin !== undefined ? zone.zMin : -95;
    const zMax = zone.zMax !== undefined ? zone.zMax : -70;
    const startZ = zMin + Math.random() * (zMax - zMin);

    // Safety assert: verify it is outside active playable exclusion zone
    if (Math.abs(startX) < this.exclusionZone.maxX && Math.abs(startY) < this.exclusionZone.maxY) {
      return null; // Absolute safety safeguard
    }

    // 3. Pick space distractor type; Distractor Storm (level >= 0.65) surfaces rich alien ships & meteors
    const roll = Math.random();
    const stormMode = Number(level) >= 0.65;
    let distractorData = null;

    if (stormMode) {
      if (roll < 0.34) distractorData = this.createSpaceCraft(zone, level);
      else if (roll < 0.56) distractorData = this.createSpaceMeteor(zone, level);
      else if (roll < 0.78) distractorData = this.createNeonComet(zone, level);
      else if (roll < 0.90) {
        distractorData = this.createSignalBuoy(zone, level);
        distractorData.baseY = startY;
      } else distractorData = this.createNoiseShards(zone, level);
    } else {
      if (roll < 0.24) distractorData = this.createSpaceCraft(zone, level);
      else if (roll < 0.42) distractorData = this.createSpaceMeteor(zone, level);
      else if (roll < 0.68) distractorData = this.createNeonComet(zone, level);
      else if (roll < 0.86) {
        distractorData = this.createSignalBuoy(zone, level);
        distractorData.baseY = startY;
      } else distractorData = this.createNoiseShards(zone, level);
    }

    distractorData.zoneName = zone.name;
    distractorData.el.setAttribute('position', { x: startX, y: startY, z: startZ });
    if (distractorData.el.object3D && distractorData.el.object3D.position && distractorData.el.object3D.position.set) {
      distractorData.el.object3D.position.set(startX, startY, startZ);
    }
    this.container.appendChild(distractorData.el);
    this.distractors.push(distractorData);

    this.distractorActive = true;
    this.activeWarningDuration = 2.0;
    if (this.audio) this.audio.playDistractor();
    return distractorData;
  }

  // Animate, move, enforce exclusion corridor, and cull active 3D distractors
  animateDistractors(dt) {
    const exX = this.exclusionZone.maxX;
    const exY = this.exclusionZone.maxY;
    const maxZCull = this.surround360 ? 82.0 : 10.0;
    const minZCull = -105.0;
    const maxXCull = Math.max(38.0, exX + 26.0);
    const maxYCull = Math.max(26.0, exY + 18.0);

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

      // Keep distractors lingering longer once behind the player in 360° VR
      const behindBoost = (this.surround360 && pos.z > 6.0 && d.vz > 0) ? 0.72 : 1.0;
      pos.x += d.vx * dt;
      pos.y += d.vy * dt;
      pos.z += d.vz * behindBoost * dt;

      // Strict Corridor Exclusion Enforcement:
      // If any distractor ever drifts too close to the playable corridor, push it outward
      if (Math.abs(pos.x) < exX && Math.abs(pos.y) < exY) {
        pos.x = (pos.x >= 0 ? 1 : -1) * (exX + 1.5);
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
      } else if (d.type === 'spacecraft') {
        d.bobTime += dt * 2.2;
        d.el.object3D.rotation.z = Math.sin(d.bobTime) * 0.22;
      } else if (d.type === 'meteor') {
        d.el.object3D.rotation.x += d.spin * dt;
        d.el.object3D.rotation.y += d.spin * 0.7 * dt;
      }

      // Cull after passing surround bounds
      if (pos.z > maxZCull || pos.z < minZCull || Math.abs(pos.x) > maxXCull || Math.abs(pos.y) > maxYCull) {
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
