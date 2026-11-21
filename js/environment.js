/* Stage 2 environment: GPU-friendly star layers and faint procedural nebulas.
 * No third-party textures or assets needed. */
class SpaceEnvironment {
  constructor(containerEl) {
    this.container = containerEl;
    this.pointSystems = [];
    this.nebulas = [];
    this.makeStars();
    this.makeNebulas();
  }

  makeStars() {
    const specs = [
      { count: 950, size: 1.5, color: 0xe9f4ff, speed: 3.5, opacity: 0.95 },
      { count: 360, size: 2.5, color: 0x94d4ff, speed: 5.0, opacity: 0.72 },
      { count: 180, size: 3.0, color: 0xd6baff, speed: 2.5, opacity: 0.56 }
    ];
    for (const spec of specs) {
      const coords = new Float32Array(spec.count * 3);
      for (let i = 0; i < spec.count; i++) {
        coords[i * 3] = (Math.random() - 0.5) * 200;
        coords[i * 3 + 1] = (Math.random() - 0.5) * 125;
        coords[i * 3 + 2] = -20 - Math.random() * 190;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(coords, 3));
      const material = new THREE.PointsMaterial({
        color: spec.color, size: spec.size, sizeAttenuation: false,
        transparent: true, opacity: spec.opacity, depthWrite: false
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      this.container.object3D.add(points);
      this.pointSystems.push({ points, geometry, material, coords, speed: spec.speed });
    }
  }

  nebulaTexture(hue) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(128, 128, 3, 128, 128, 127);
    gradient.addColorStop(0, `hsla(${hue}, 90%, 65%, 0.30)`);
    gradient.addColorStop(0.32, `hsla(${hue}, 80%, 45%, 0.13)`);
    gradient.addColorStop(0.70, `hsla(${hue}, 75%, 40%, 0.035)`);
    gradient.addColorStop(1, `hsla(${hue}, 70%, 25%, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  }

  makeNebulas() {
    const nebulas = [
      { x: -18, y: 16, z: -110, w: 95, h: 60, hue: 218 },
      { x: 31, y: -9, z: -145, w: 110, h: 70, hue: 278 },
      { x: -35, y: -18, z: -160, w: 100, h: 65, hue: 193 }
    ];
    for (const data of nebulas) {
      const texture = this.nebulaTexture(data.hue);
      if (!texture) continue;
      const geometry = new THREE.PlaneGeometry(data.w, data.h);
      const material = new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        opacity: 0.7, toneMapped: false
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(data.x, data.y, data.z);
      this.container.object3D.add(mesh);
      this.nebulas.push({ mesh, geometry, material, texture });
    }
  }

  update(dt) {
    for (const system of this.pointSystems) {
      const array = system.coords;
      for (let i = 2; i < array.length; i += 3) {
        array[i] += system.speed * dt;
        if (array[i] > 12) array[i] = -200;
      }
      system.geometry.attributes.position.needsUpdate = true;
    }
  }

  destroy() {
    for (const system of this.pointSystems) {
      this.container.object3D.remove(system.points);
      system.geometry.dispose();
      system.material.dispose();
    }
    for (const n of this.nebulas) {
      this.container.object3D.remove(n.mesh);
      n.geometry.dispose();
      n.material.dispose();
      n.texture.dispose();
    }
  }
}
window.SpaceEnvironment = SpaceEnvironment;
