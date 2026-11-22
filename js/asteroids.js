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
    this.asteroids.push({ element, radius, spin: (Math.random() - .5) * 1.1 });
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

  update(dt, shipPosition, onHit, onAvoided, modifiers = { speedScale: 1, intervalScale: 1, density: 1, safeDock: false, gettingFamiliar: false }) {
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
        if (pos.z > 4.0 || Math.abs(pos.x) > 12) {
          this.remove(i);
        }
      }
      return;
    }

    this.spawnClock -= dt;
    if (this.spawnClock <= 0) {
      const count = modifiers.density || 1;

      // Anti-camping sector detection:
      // If the player parks in extreme corners (e.g. top-left: x <= -3.8, y >= 1.6)
      // or edges, actively spawn an obstacle directly through that sector!
      const shipX = shipPosition ? shipPosition.x : 0;
      const shipY = shipPosition ? shipPosition.y : 0;
      const isTopLeftHiding = shipPosition && (shipX <= -3.6 && shipY >= 1.5);
      const isCornerHiding = shipPosition && (Math.abs(shipX) >= 3.8 && Math.abs(shipY) >= 1.6);

      for (let c = 0; c < count; c++) {
        let spawnX;
        let spawnY;

        // Dedicated anti-camping spawn: if player hides in top-left or corner, target their sector!
        if (c === 0 && (isTopLeftHiding || (isCornerHiding && Math.random() < 0.75))) {
          spawnX = THREE.MathUtils.clamp(shipX + (Math.random() - 0.5) * 1.8, -6.5, 6.5);
          spawnY = THREE.MathUtils.clamp(shipY + (Math.random() - 0.5) * 1.5, -3.5, 3.5);
        } else if (count === 1) {
          // Broad full-corridor distribution covering ALL coordinates including extreme corners
          spawnX = (Math.random() - 0.5) * 13.0; // [-6.5, +6.5]
          spawnY = (Math.random() - 0.5) * 7.2;  // [-3.6, +3.6]
        } else {
          // Multi-lane cluster distributed evenly across the entire corridor width
          const laneSpan = 12.0;
          const laneX = -laneSpan / 2 + ((c + 0.5) / count) * laneSpan;
          spawnX = THREE.MathUtils.clamp(laneX + (Math.random() - 0.5) * 2.2, -6.5, 6.5);
          spawnY = (Math.random() - 0.5) * 7.2;
        }

        this.spawn(-68 - c * 7.0, spawnX, spawnY);
      }

      // Interval scaled: 0.42s (intense) to 2.4s (sparse cruise)
      const baseInterval = 1.25;
      this.spawnClock = Math.max(0.42, baseInterval * (modifiers.intervalScale || 1.0));
    }

    const currentSpeed = this.baseTravelSpeed * (modifiers.speedScale || 1.0);

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const item = this.asteroids[i];
      const asteroidPosition = item.element.object3D.position;
      asteroidPosition.z += currentSpeed * dt;
      item.element.object3D.rotation.y += item.spin * dt;
      item.element.object3D.rotation.x += item.spin * 0.45 * dt;

      const distance = asteroidPosition.distanceTo(shipPosition);
      if (distance < item.radius * 0.8 + 0.68) {
        this.remove(i);
        onHit();
      } else if (asteroidPosition.z > 3.2) {
        this.remove(i);
        onAvoided();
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
