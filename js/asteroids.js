/* Stage 3+: Asteroid Field with High-Contrast Workload Scaling & Cluster Spawns */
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
    this.spawnClock = 1.8;
    this.spawn(-24, -3.2, 0.8);
    this.spawn(-38, 2.0, -1.0);
    this.spawn(-54, 0.5, 1.8);
  }

  spawn(z = -68, x = (Math.random() - .5) * 12.5, y = (Math.random() - .5) * 6.8) {
    const radius = .65 + Math.random() * .65;
    const element = document.createElement('a-entity');
    element.setAttribute('position', { x, y, z });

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

  update(dt, shipPosition, onHit, onAvoided, modifiers = { speedScale: 1, intervalScale: 1, density: 1, safeDock: false }) {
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
      // Density-based spawning: at high workload, spawn clusters (2 or 3 obstacles)
      const count = modifiers.density || 1;
      for (let c = 0; c < count; c++) {
        const laneOffset = (c - (count - 1) / 2) * 5.0 + (Math.random() - 0.5) * 3.0;
        const clampX = THREE.MathUtils.clamp(laneOffset, -6.0, 6.0);
        this.spawn(-68 - c * 7.0, clampX, (Math.random() - 0.5) * 6.0);
      }

      // Interval scaled drastically: 0.45s (intense) to 2.4s (sparse cruise)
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
