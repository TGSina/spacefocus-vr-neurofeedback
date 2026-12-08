/* Stage 3+: Asteroid Field with High-Contrast Workload Scaling, Multi-Lane Belt, & Anti-Camping Sector Defense */
class AsteroidField {
  constructor(containerEl) {
    this.container = containerEl;
    this.asteroids = [];
    this.spawnClock = 0;
    this.baseTravelSpeed = 13;
    this.modelUrls = [1, 2, 3, 4].map(n => `assets/models/asteroid-${n}.glb`);
  }

  reset() {
    this.resetEmpty();
    this.spawnClock = 1.6;
    this.spawn(-24, -3.2, 0.8);
    this.spawn(-38, 2.0, -1.0);
    this.spawn(-54, 0.5, 1.8);
  }

  spawn(z = -68, x = (Math.random() - .5) * 13.0, y = (Math.random() - .5) * 7.2) {
    const radius = .65 + Math.random() * .65;
    const element = document.createElement('a-entity');
    element.setAttribute('position', { x, y, z });
    if (element.object3D && element.object3D.position && element.object3D.position.set) {
      element.object3D.position.set(x, y, z);
    }

    const fallback = document.createElement('a-entity');
    fallback.setAttribute('geometry', { primitive: 'sphere', radius: 1,
      segmentsWidth: 7, segmentsHeight: 5 });
    const colors = ['#8490a2', '#6d788d', '#7c7987', '#8a7777', '#56677d'];
    fallback.setAttribute('material', { color: colors[Math.floor(Math.random() * colors.length)],
      roughness: 1, flatShading: true });
    element.appendChild(fallback);

    const model = document.createElement('a-entity');
    const url = this.modelUrls[Math.floor(Math.random() * this.modelUrls.length)];
    model.setAttribute('gltf-model', `url(${url})`);
    model.addEventListener('model-loaded', () => { fallback.setAttribute('visible', false); });
    element.appendChild(model);
    this.container.appendChild(element);

    element.object3D.scale.setScalar(radius);
    element.object3D.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.asteroids.push({ element, radius, spin: (Math.random() - .5) * 1.1, avoided: false });
  }

  // Impulse Control Shield Wave: vaporizes all incoming obstacles in front of the ship
  clearAllInFront() {
    let clearedCount = 0;
    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const item = this.asteroids[i];
      const pos = item.element.object3D.position;
      if (pos.z < 2.0) { // All incoming obstacles
        this.remove(i);
        clearedCount++;
      }
    }
    return clearedCount;
  }

  getLevelSeverityProfile(level = 1) {
    const lv = Math.max(1, Number(level) || 1);
    if (lv === 1) return { speedMult: 0.56, intervalMult: 1.65, maxDensity: 1 };
    if (lv === 2) return { speedMult: 0.62, intervalMult: 1.50, maxDensity: 1 };
    if (lv === 3) return { speedMult: 0.68, intervalMult: 1.38, maxDensity: 2 };
    if (lv <= 6) {
      const t = (lv - 3) / 3;
      return {
        speedMult: THREE.MathUtils.lerp(0.74, 0.88, t),
        intervalMult: THREE.MathUtils.lerp(1.28, 1.12, t),
        maxDensity: 2
      };
    }
    const masterT = Math.min(1, (lv - 7) / 17); // Smooth climb across Levels 7..24
    return {
      speedMult: THREE.MathUtils.lerp(0.94, 1.20, masterT),
      intervalMult: THREE.MathUtils.lerp(1.05, 0.84, masterT),
      maxDensity: 3
    };
  }

  update(dt, shipPosition, onHit, onAvoided, modifiers = { speedScale: 1, intervalScale: 1, density: 1, safeDock: false, gettingFamiliar: false, isStationary: false }) {
    const activeBounds = (modifiers && modifiers.bounds) ? modifiers.bounds : { maxX: 6.5, maxY: 3.5 };
    const boundX = Number(activeBounds.maxX) || 6.5;
    const boundY = Number(activeBounds.maxY) || 3.5;
    const levelProfile = this.getLevelSeverityProfile(modifiers && modifiers.level);

    // If in Getting Familiar warmup mode, completely suppress spawning and clear any obstacles
    if (modifiers.gettingFamiliar) {
      if (this.asteroids.length > 0) {
        this.resetEmpty();
      }
      return;
    }

    // If in Safe Dock autopilot, suppress new spawns or slow down dramatically
    if (modifiers.safeDock) {
      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const item = this.asteroids[i];
        const pos = item.element.object3D.position;
        pos.z += this.baseTravelSpeed * 0.6 * dt;
        pos.x += (pos.x >= 0 ? 3.5 : -3.5) * dt;
        if (pos.z > 4.0 || Math.abs(pos.x) > boundX + 5.5) {
          this.remove(i);
        }
      }
      return;
    }

    this.spawnClock -= dt;
    // Anti-idling: if player is stationary, accelerate next spawn so they cannot sit idle safely
    if (modifiers.isStationary && this.spawnClock > 0.65) {
      this.spawnClock = 0.65;
    }

    if (this.spawnClock <= 0) {
      const requestedCount = modifiers.density || 1;
      const count = Math.max(1, Math.min(requestedCount, levelProfile.maxDensity));

      // Anti-camping & stationary detection scaled proportionally to active playable corridor
      const shipX = shipPosition ? shipPosition.x : 0;
      const shipY = shipPosition ? shipPosition.y : 0;
      const isTopLeftHiding = shipPosition && (shipX <= -(boundX * 0.55) && shipY >= (boundY * 0.42));
      const isCornerHiding = shipPosition && (Math.abs(shipX) >= (boundX * 0.58) && Math.abs(shipY) >= (boundY * 0.45));
      const isStationary = !!modifiers.isStationary;
      const mustTargetShip = isStationary || isTopLeftHiding || (isCornerHiding && Math.random() < 0.75);

      for (let c = 0; c < count; c++) {
        let spawnX;
        let spawnY;

        // Dedicated anti-camping & anti-idling spawn: target their sector/position directly!
        if (mustTargetShip && c === 0) {
          spawnX = THREE.MathUtils.clamp(shipX + (Math.random() - 0.5) * 0.4, -boundX, boundX);
          spawnY = THREE.MathUtils.clamp(shipY + (Math.random() - 0.5) * 0.35, -boundY, boundY);
        } else if (count === 1) {
          // Broad full-corridor distribution covering ALL coordinates including extreme corners
          spawnX = (Math.random() - 0.5) * (boundX * 2);
          spawnY = (Math.random() - 0.5) * (boundY * 2.05);
        } else {
          // Multi-lane cluster distributed evenly across the entire corridor width
          const laneSpan = Math.max(10.0, (boundX * 2) - 1.0);
          const laneX = -laneSpan / 2 + ((c + 0.5) / count) * laneSpan;
          spawnX = THREE.MathUtils.clamp(laneX + (Math.random() - 0.5) * 2.2, -boundX, boundX);
          spawnY = (Math.random() - 0.5) * (boundY * 2.05);
        }

        this.spawn(-68 - c * 7.0, spawnX, spawnY);
      }

      // Interval scaled gently in early levels, tighter at high levels while preserving Cognitive Workload adaptation
      const baseInterval = 1.25;
      let interval = Math.max(0.42, baseInterval * (modifiers.intervalScale || 1.0) * levelProfile.intervalMult);
      // If stationary, keep pressure on by capping interval at 0.75s
      if (isStationary) {
        interval = Math.min(interval, 0.75);
      }
      this.spawnClock = interval;
    }

    const currentSpeed = this.baseTravelSpeed * (modifiers.speedScale || 1.0) * levelProfile.speedMult;
    // In 360° VR mode keep passed asteroids streaming behind the pilot so looking back shows them receding
    const cullBehindZ = (modifiers && modifiers.vr360) ? 34.0 : 4.0;

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const item = this.asteroids[i];
      const asteroidPosition = item.element.object3D.position;
      asteroidPosition.z += currentSpeed * dt;
      item.element.object3D.rotation.y += item.spin * dt;
      item.element.object3D.rotation.x += item.spin * 0.45 * dt;

      if (!item.avoided) {
        const distance = asteroidPosition.distanceTo(shipPosition);
        if (distance < item.radius * 0.8 + 0.68) {
          this.remove(i);
          onHit();
          continue;
        }
        if (asteroidPosition.z > 3.2) {
          item.avoided = true;
          onAvoided();
        }
      }

      if (asteroidPosition.z > cullBehindZ) {
        this.remove(i);
      }
    }
  }

  remove(index) {
    if (this.asteroids[index] && this.asteroids[index].element) {
      this.asteroids[index].element.remove();
    }
    this.asteroids.splice(index, 1);
  }

  resetEmpty() {
    this.asteroids.forEach(a => {
      if (a.element) a.element.remove();
    });
    this.asteroids = [];
  }

  destroy() { this.resetEmpty(); }
}

window.AsteroidField = AsteroidField;
