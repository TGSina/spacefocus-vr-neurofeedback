/* Stage 3+: Multi-Environment Space Renderer (GPU-friendly star layers & procedural nebulae)
 * Supports 3 distinctive, ADHD-optimized cosmic environments:
 * 1. Deep Cosmos (Cobalt Blue, Neptune Ice Giant, Europa Moon, Azure Ringed Planet)
 * 2. Crimson Expanse (Mars & Jupiter Solar System, Terracotta Giant, Rust Mars, Volcanic Io)
 * 3. Amethyst Void (Pitch Black / Violet Void, Double-Ringed Saturn, Obsidian Eclipse Planet, Lavender Moon)
 */
class SpaceEnvironment {
  constructor(containerEl) {
    this.container = containerEl;
    this.currentTheme = 'deep-cosmos';
    this.pointSystems = [];
    this.nebulas = [];

    this.themes = {
      'deep-cosmos': {
        name: 'Deep Cosmos',
        bgColor: '#020514',
        ambientColor: '#8d9dbc',
        dirLightColor: '#e4edff',
        pointLight1: '#45b5ff',
        pointLight2: '#9a80ff',
        starSpecs: [
          { count: 950, size: 1.5, color: 0xe9f4ff, speed: 3.5, opacity: 0.95 },
          { count: 360, size: 2.5, color: 0x94d4ff, speed: 5.0, opacity: 0.72 },
          { count: 180, size: 3.0, color: 0xd6baff, speed: 2.5, opacity: 0.56 }
        ],
        nebulaHues: [218, 278, 193]
      },
      'crimson-nebula': {
        name: 'Crimson Expanse',
        bgColor: '#0e0407',
        ambientColor: '#b88a82',
        dirLightColor: '#ffded4',
        pointLight1: '#ff4b36',
        pointLight2: '#ff9540',
        starSpecs: [
          { count: 950, size: 1.5, color: 0xfff2ec, speed: 3.5, opacity: 0.95 },
          { count: 360, size: 2.5, color: 0xffa875, speed: 5.0, opacity: 0.72 },
          { count: 180, size: 3.0, color: 0xff5533, speed: 2.5, opacity: 0.56 }
        ],
        nebulaHues: [8, 350, 24]
      },
      'amethyst-void': {
        name: 'Amethyst Void',
        bgColor: '#05010a',
        ambientColor: '#9d82b8',
        dirLightColor: '#eed9ff',
        pointLight1: '#bf55ec',
        pointLight2: '#9b59b6',
        starSpecs: [
          { count: 950, size: 1.5, color: 0xf3e8ff, speed: 3.5, opacity: 0.95 },
          { count: 360, size: 2.5, color: 0xc084fc, speed: 5.0, opacity: 0.72 },
          { count: 180, size: 3.0, color: 0xa855f7, speed: 2.5, opacity: 0.56 }
        ],
        nebulaHues: [285, 265, 305]
      }
    };

    // Backward compatibility aliases
    this.themes['amber-nebula'] = this.themes['crimson-nebula'];
    this.themes['emerald-void'] = this.themes['amethyst-void'];

    this.setTheme('deep-cosmos');
  }

  setTheme(themeId) {
    if (!this.themes[themeId]) themeId = 'deep-cosmos';
    // Resolve aliases to canonical names
    if (themeId === 'amber-nebula') themeId = 'crimson-nebula';
    if (themeId === 'emerald-void') themeId = 'amethyst-void';

    this.currentTheme = themeId;
    const config = this.themes[themeId];

    // Clear old stars and nebulae
    this.clearCurrent();

    // Rebuild stars and faint calm nebulae
    this.makeStars(config.starSpecs);
    this.makeNebulas(config.nebulaHues);

    // Update scene background and lights if in DOM
    const scene = document.getElementById('scene');
    if (scene) {
      scene.setAttribute('background', `color: ${config.bgColor}`);
    }

    const ambientLight = document.querySelector('a-ambient-light');
    if (ambientLight) {
      ambientLight.setAttribute('color', config.ambientColor);
    }

    const dirLight = document.querySelector('a-light[type="directional"]');
    if (dirLight) {
      dirLight.setAttribute('color', config.dirLightColor);
    }

    const pointLights = document.querySelectorAll('a-light[type="point"]');
    if (pointLights.length >= 1) {
      pointLights[0].setAttribute('color', config.pointLight1);
    }
    if (pointLights.length >= 2) {
      pointLights[1].setAttribute('color', config.pointLight2);
    }

    // Reconstruct celestial planets with completely different shapes, sizes, positions and rings
    this.buildPlanets(themeId);
  }

  buildPlanets(themeId) {
    const planetsContainer = document.getElementById('planets');
    if (!planetsContainer) return;

    // Remove existing children
    while (planetsContainer.firstChild) {
      planetsContainer.removeChild(planetsContainer.firstChild);
    }

    if (themeId === 'deep-cosmos') {
      // THEME 1: BLUE (Neptune Ice Giant, Europa Cratered Moon, Azure Ringed Exoplanet, Blue-White Star)
      // 1. Neptune-style Ice Giant (Upper Left)
      const p1 = document.createElement('a-sphere');
      p1.setAttribute('position', '-28 15 -95');
      p1.setAttribute('radius', '13.5');
      p1.setAttribute('segments-width', '32');
      p1.setAttribute('segments-height', '20');
      p1.setAttribute('material', 'color: #1e4d8c; roughness: 0.88; metalness: 0.12');
      p1.setAttribute('animation', 'property: rotation; to: 0 360 0; dur: 280000; loop: true; easing: linear');
      planetsContainer.appendChild(p1);

      // 2. Europa / Triton Ice Moon (Bottom Left)
      const p2 = document.createElement('a-sphere');
      p2.setAttribute('position', '-16 -14 -112');
      p2.setAttribute('radius', '4.2');
      p2.setAttribute('segments-width', '24');
      p2.setAttribute('segments-height', '16');
      p2.setAttribute('material', 'color: #b2dff0; roughness: 1; metalness: 0');
      planetsContainer.appendChild(p2);

      // 3. Azure Gas Planet with Thin Ice Ring (Center Right)
      const p3 = document.createElement('a-sphere');
      p3.setAttribute('position', '25 -7 -120');
      p3.setAttribute('radius', '8.0');
      p3.setAttribute('material', 'color: #3b6b99; roughness: 0.95');
      planetsContainer.appendChild(p3);

      const r3 = document.createElement('a-ring');
      r3.setAttribute('position', '25 -7 -120');
      r3.setAttribute('rotation', '55 20 15');
      r3.setAttribute('radius-inner', '10.5');
      r3.setAttribute('radius-outer', '14.5');
      r3.setAttribute('segments-theta', '80');
      r3.setAttribute('material', 'color: #7abef0; side: double; transparent: true; opacity: 0.45; shader: flat');
      planetsContainer.appendChild(r3);

      // 4. Distant Blue-White Stellar Light (Far Upper Right)
      const p4 = document.createElement('a-sphere');
      p4.setAttribute('position', '32 20 -145');
      p4.setAttribute('radius', '3.2');
      p4.setAttribute('material', 'color: #cbe9ff; shader: flat');
      planetsContainer.appendChild(p4);

      // 5-7. 360° Surround Planets & Moons (Left Flank, Overhead-Right, Aft-Horizon)
      const p5 = document.createElement('a-sphere');
      p5.setAttribute('position', '-110 8 18');
      p5.setAttribute('radius', '11.0');
      p5.setAttribute('segments-width', '24');
      p5.setAttribute('segments-height', '16');
      p5.setAttribute('material', 'color: #255a9c; roughness: 0.92; metalness: 0.08');
      planetsContainer.appendChild(p5);

      const p6 = document.createElement('a-sphere');
      p6.setAttribute('position', '98 42 35');
      p6.setAttribute('radius', '6.8');
      p6.setAttribute('material', 'color: #82c6ee; roughness: 0.96');
      planetsContainer.appendChild(p6);

      const p7 = document.createElement('a-sphere');
      p7.setAttribute('position', '-22 -18 118');
      p7.setAttribute('radius', '9.5');
      p7.setAttribute('segments-width', '24');
      p7.setAttribute('segments-height', '16');
      p7.setAttribute('material', 'color: #163a6e; roughness: 0.9; metalness: 0.12');
      planetsContainer.appendChild(p7);

    } else if (themeId === 'crimson-nebula') {
      // THEME 2: RED (Massive Banded Jovian Giant, Mars Rust Planet, Volcanic Moon Io, Solar Red Dwarf)
      // 1. Massive Banded Red Jovian Giant with Wide Dust Ring (Center Right)
      const p1 = document.createElement('a-sphere');
      p1.setAttribute('position', '26 3 -88');
      p1.setAttribute('radius', '16.0');
      p1.setAttribute('segments-width', '36');
      p1.setAttribute('segments-height', '24');
      p1.setAttribute('material', 'color: #9c331e; roughness: 0.92; metalness: 0.08');
      p1.setAttribute('animation', 'property: rotation; to: 0 360 0; dur: 220000; loop: true; easing: linear');
      planetsContainer.appendChild(p1);

      const r1 = document.createElement('a-ring');
      r1.setAttribute('position', '26 3 -88');
      r1.setAttribute('rotation', '32 45 -15');
      r1.setAttribute('radius-inner', '19.0');
      r1.setAttribute('radius-outer', '24.5');
      r1.setAttribute('segments-theta', '80');
      r1.setAttribute('material', 'color: #d16b47; side: double; transparent: true; opacity: 0.52; shader: flat');
      planetsContainer.appendChild(r1);

      // 2. Mars / Rust Planet (Bottom Left)
      const p2 = document.createElement('a-sphere');
      p2.setAttribute('position', '-25 -13 -86');
      p2.setAttribute('radius', '7.5');
      p2.setAttribute('segments-width', '28');
      p2.setAttribute('segments-height', '18');
      p2.setAttribute('material', 'color: #b84328; roughness: 1; metalness: 0');
      planetsContainer.appendChild(p2);

      // 3. Volcanic Moon Io (Upper Center-Left)
      const p3 = document.createElement('a-sphere');
      p3.setAttribute('position', '13 18 -105');
      p3.setAttribute('radius', '3.8');
      p3.setAttribute('material', 'color: #dca338; roughness: 0.85');
      planetsContainer.appendChild(p3);

      // 4. Solar Flare Red Dwarf (Far Top Left)
      const p4 = document.createElement('a-sphere');
      p4.setAttribute('position', '-34 22 -140');
      p4.setAttribute('radius', '2.8');
      p4.setAttribute('material', 'color: #ff5533; shader: flat');
      planetsContainer.appendChild(p4);

      // 5-7. 360° Surround Bodies (Right Flank, Underfoot-Left, Aft-Amber Moon)
      const p5 = document.createElement('a-sphere');
      p5.setAttribute('position', '114 -12 24');
      p5.setAttribute('radius', '12.5');
      p5.setAttribute('segments-width', '24');
      p5.setAttribute('segments-height', '16');
      p5.setAttribute('material', 'color: #8f2d1b; roughness: 0.94');
      planetsContainer.appendChild(p5);

      const p6 = document.createElement('a-sphere');
      p6.setAttribute('position', '-92 -38 42');
      p6.setAttribute('radius', '6.4');
      p6.setAttribute('material', 'color: #cf6b36; roughness: 0.9');
      planetsContainer.appendChild(p6);

      const p7 = document.createElement('a-sphere');
      p7.setAttribute('position', '28 24 126');
      p7.setAttribute('radius', '8.2');
      p7.setAttribute('material', 'color: #d9822b; roughness: 0.88');
      planetsContainer.appendChild(p7);

    } else if (themeId === 'amethyst-void') {
      // THEME 3: BLACK & PURPLE (Saturn-Style Sovereign with Double Concentric Rings, Obsidian Eclipse Planet, Lavender Moon, Charcoal Satellite)
      // 1. The Majestic Ringed Saturn-style Sovereign (Bottom Left)
      const p1 = document.createElement('a-sphere');
      p1.setAttribute('position', '-22 -8 -84');
      p1.setAttribute('radius', '11.0');
      p1.setAttribute('segments-width', '32');
      p1.setAttribute('segments-height', '20');
      p1.setAttribute('material', 'color: #431663; roughness: 0.85; metalness: 0.15');
      p1.setAttribute('animation', 'property: rotation; to: 0 360 0; dur: 260000; loop: true; easing: linear');
      planetsContainer.appendChild(p1);

      // Ring A: Inner intense violet ring
      const r1a = document.createElement('a-ring');
      r1a.setAttribute('position', '-22 -8 -84');
      r1a.setAttribute('rotation', '72 -30 25');
      r1a.setAttribute('radius-inner', '13.2');
      r1a.setAttribute('radius-outer', '17.0');
      r1a.setAttribute('segments-theta', '90');
      r1a.setAttribute('material', 'color: #a855f7; side: double; transparent: true; opacity: 0.65; shader: flat');
      planetsContainer.appendChild(r1a);

      // Ring B: Outer glowing magenta-pink Saturn ring
      const r1b = document.createElement('a-ring');
      r1b.setAttribute('position', '-22 -8 -84');
      r1b.setAttribute('rotation', '72 -30 25');
      r1b.setAttribute('radius-inner', '17.8');
      r1b.setAttribute('radius-outer', '22.2');
      r1b.setAttribute('segments-theta', '90');
      r1b.setAttribute('material', 'color: #e879f9; side: double; transparent: true; opacity: 0.38; shader: flat');
      planetsContainer.appendChild(r1b);

      // 2. Dark Obsidian Eclipse Planet with Deep Violet Sheen (High Right)
      const p2 = document.createElement('a-sphere');
      p2.setAttribute('position', '24 16 -108');
      p2.setAttribute('radius', '9.2');
      p2.setAttribute('segments-width', '28');
      p2.setAttribute('segments-height', '18');
      p2.setAttribute('material', 'color: #240c38; roughness: 0.95; metalness: 0.25');
      planetsContainer.appendChild(p2);

      // 3. Pale Lavender Moonlet (Upper Middle)
      const p3 = document.createElement('a-sphere');
      p3.setAttribute('position', '-7 21 -120');
      p3.setAttribute('radius', '3.0');
      p3.setAttribute('material', 'color: #c4a1f5; roughness: 0.9');
      planetsContainer.appendChild(p3);

      // 4. Charcoal Shadow Satellite (Far Bottom Right)
      const p4 = document.createElement('a-sphere');
      p4.setAttribute('position', '32 -15 -132');
      p4.setAttribute('radius', '4.6');
      p4.setAttribute('material', 'color: #170d24; roughness: 1');
      planetsContainer.appendChild(p4);

      // 5-7. 360° Surround Bodies (Right-Overhead Ringed Dwarf, Left-Aft Moon, Aft Violet Giant)
      const p5 = document.createElement('a-sphere');
      p5.setAttribute('position', '106 28 16');
      p5.setAttribute('radius', '8.8');
      p5.setAttribute('material', 'color: #552380; roughness: 0.86; metalness: 0.15');
      planetsContainer.appendChild(p5);

      const p6 = document.createElement('a-sphere');
      p6.setAttribute('position', '-104 -14 -20');
      p6.setAttribute('radius', '7.2');
      p6.setAttribute('material', 'color: #9e6ce6; roughness: 0.92');
      planetsContainer.appendChild(p6);

      const p7 = document.createElement('a-sphere');
      p7.setAttribute('position', '14 -22 122');
      p7.setAttribute('radius', '11.4');
      p7.setAttribute('material', 'color: #361052; roughness: 0.9');
      planetsContainer.appendChild(p7);
    }
  }

  // Build full 360° spherical star shell layers surrounding the cockpit in all directions
  makeStars(specs) {
    if (!this.container || !this.container.object3D) return;
    for (const spec of specs) {
      const coords = new Float32Array(spec.count * 3);
      for (let i = 0; i < spec.count; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
        const radius = 42 + Math.random() * 178; // Spherical shell r in [42, 220]
        coords[i * 3] = radius * sinPhi * Math.cos(theta);
        coords[i * 3 + 1] = radius * u;
        coords[i * 3 + 2] = radius * sinPhi * Math.sin(theta);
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

  getStarDistributionStats() {
    const octants = [0, 0, 0, 0, 0, 0, 0, 0];
    let total = 0;
    for (const system of this.pointSystems) {
      const arr = system.coords;
      for (let i = 0; i < arr.length; i += 3) {
        const idx = (arr[i] >= 0 ? 4 : 0) | (arr[i + 1] >= 0 ? 2 : 0) | (arr[i + 2] >= 0 ? 1 : 0);
        octants[idx]++;
        total++;
      }
    }
    return { total, octants, occupiedOctants: octants.filter(c => c > 0).length };
  }

  nebulaTexture(hue) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(128, 128, 3, 128, 128, 127);
    gradient.addColorStop(0, `hsla(${hue}, 85%, 62%, 0.28)`);
    gradient.addColorStop(0.35, `hsla(${hue}, 75%, 42%, 0.12)`);
    gradient.addColorStop(0.70, `hsla(${hue}, 70%, 38%, 0.03)`);
    gradient.addColorStop(1, `hsla(${hue}, 65%, 22%, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  }

  makeNebulas(hues) {
    if (!this.container || !this.container.object3D) return;
    const nebulas = [
      { x: -18,  y: 16,  z: -110, w: 95,  h: 60, hue: hues[0], rx: 0,     ry: 0 },
      { x: 31,   y: -9,  z: -145, w: 110, h: 70, hue: hues[1], rx: 0,     ry: 0 },
      { x: -135, y: 12,  z: 10,   w: 110, h: 65, hue: hues[2], rx: 0,     ry: Math.PI / 2 },
      { x: 138,  y: -14, z: -12,  w: 110, h: 65, hue: hues[0], rx: 0,     ry: -Math.PI / 2 },
      { x: 16,   y: 86,  z: 28,   w: 115, h: 70, hue: hues[1], rx: Math.PI / 2.2, ry: 0 },
      { x: -24,  y: -22, z: 135,  w: 115, h: 70, hue: hues[2], rx: 0,     ry: Math.PI }
    ];
    for (const data of nebulas) {
      const texture = this.nebulaTexture(data.hue);
      if (!texture) continue;
      const geometry = new THREE.PlaneGeometry(data.w, data.h);
      const material = new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        opacity: 0.62, toneMapped: false
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(data.x, data.y, data.z);
      if (mesh.rotation && typeof mesh.rotation.set === 'function') {
        mesh.rotation.set(data.rx, data.ry, 0);
      }
      this.container.object3D.add(mesh);
      this.nebulas.push({ mesh, geometry, material, texture });
    }
  }

  clearCurrent() {
    if (!this.container || !this.container.object3D) return;
    for (const system of this.pointSystems) {
      this.container.object3D.remove(system.points);
      system.geometry.dispose();
      system.material.dispose();
    }
    this.pointSystems = [];

    for (const n of this.nebulas) {
      this.container.object3D.remove(n.mesh);
      n.geometry.dispose();
      n.material.dispose();
      n.texture.dispose();
    }
    this.nebulas = [];
  }

  update(dt) {
    for (const system of this.pointSystems) {
      const array = system.coords;
      for (let i = 0; i < array.length; i += 3) {
        const x = array[i];
        const y = array[i + 1];
        let z = array[i + 2] + system.speed * dt;
        const radialSq = x * x + y * y;
        if (radialSq < 576) {
          // Inner corridor cylinder (r_xy < 24): wrap before cockpit glass so stars never pierce face
          if (z > -22) z = -205;
        } else {
          // Full-360 surround shell: stream continuously past sides, above, below, and rear horizon
          if (z > 195) z = -195;
        }
        array[i + 2] = z;
      }
      if (system.geometry && system.geometry.attributes && system.geometry.attributes.position) {
        system.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  destroy() {
    this.clearCurrent();
  }
}

window.SpaceEnvironment = SpaceEnvironment;
