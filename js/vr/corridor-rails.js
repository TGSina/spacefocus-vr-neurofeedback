/* Milestone 3: Guided Narrow Corridor Rails & Depth Markers (3D WebXR)
 * Renders low-opacity longitudinal boundary rails and gently scrolling depth frames
 * matched to the active playable corridor bounds:
 *   - Standard (Desktop/Mobile): [-6.5, +6.5] x [-3.5, +3.5]
 *   - Expanded (Meta Quest 3 VR): [-9.2, +9.2] x [-5.0, +5.0]
 *
 * Calibrated for calm ADHD visual hygiene: thin edge-hugging guides that aid
 * stereoscopic depth judgment without cluttering the central flight view. */
class CorridorRails3D {
  constructor(containerEl) {
    this.container = containerEl;
    this.bounds = { maxX: 6.5, maxY: 3.5 };
    this.themeColor = '#45b5ff';
    this.safeDockColor = '#38ef7d';
    this.isSafeDock = false;
    this.rails = [];
    this.gates = [];
    this.gatePositionsZ = [-6, -20, -34, -48, -62];
    this.gateRecycleMinZ = -68;
    this.gateRecycleMaxZ = 4;
    this.gateSpanZ = this.gateRecycleMaxZ - this.gateRecycleMinZ; // 72m

    this.buildGeometry();
  }

  getThemeAccent(themeId) {
    if (themeId === 'crimson-nebula' || themeId === 'amber-nebula') return '#ff7b54';
    if (themeId === 'amethyst-void' || themeId === 'emerald-void') return '#a855f7';
    return '#45b5ff';
  }

  getActiveColor() {
    return this.isSafeDock ? this.safeDockColor : this.themeColor;
  }

  clearGeometry() {
    for (const r of this.rails) {
      if (r && r.parentNode) r.parentNode.removeChild(r);
    }
    for (const g of this.gates) {
      if (g && g.el && g.el.parentNode) g.el.parentNode.removeChild(g.el);
    }
    this.rails = [];
    this.gates = [];
  }

  buildGeometry() {
    if (!this.container) return;
    this.clearGeometry();

    const color = this.getActiveColor();
    const { maxX, maxY } = this.bounds;
    const cornerSigns = [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1]
    ];

    // 1. Four sleek longitudinal corner boundary rails (z from -68 to +2)
    for (const [sx, sy] of cornerSigns) {
      const rail = document.createElement('a-box');
      rail.setAttribute('position', { x: sx * maxX, y: sy * maxY, z: -33 });
      rail.setAttribute('width', '0.032');
      rail.setAttribute('height', '0.032');
      rail.setAttribute('depth', '70');
      rail.setAttribute('material', {
        color,
        shader: 'flat',
        transparent: true,
        opacity: 0.22,
        depthWrite: false
      });
      if (rail.object3D && rail.object3D.position && rail.object3D.position.set) {
        rail.object3D.position.set(sx * maxX, sy * maxY, -33);
      }
      this.container.appendChild(rail);
      this.rails.push(rail);
    }

    // 2. Subtle receding depth bracket gates (corner L-ticks for stereoscopic distance cues)
    for (const zPos of this.gatePositionsZ) {
      const gateEl = document.createElement('a-entity');
      gateEl.setAttribute('position', { x: 0, y: 0, z: zPos });
      if (gateEl.object3D && gateEl.object3D.position && gateEl.object3D.position.set) {
        gateEl.object3D.position.set(0, 0, zPos);
      }

      const tickParts = [];
      for (const [sx, sy] of cornerSigns) {
        const horizTick = document.createElement('a-box');
        horizTick.setAttribute('position', { x: sx * (maxX - 0.55), y: sy * maxY, z: 0 });
        horizTick.setAttribute('width', '1.10');
        horizTick.setAttribute('height', '0.028');
        horizTick.setAttribute('depth', '0.028');
        horizTick.setAttribute('material', {
          color,
          shader: 'flat',
          transparent: true,
          opacity: 0.26,
          depthWrite: false
        });
        gateEl.appendChild(horizTick);
        tickParts.push(horizTick);

        const vertTick = document.createElement('a-box');
        vertTick.setAttribute('position', { x: sx * maxX, y: sy * (maxY - 0.42), z: 0 });
        vertTick.setAttribute('width', '0.028');
        vertTick.setAttribute('height', '0.84');
        vertTick.setAttribute('depth', '0.028');
        vertTick.setAttribute('material', {
          color,
          shader: 'flat',
          transparent: true,
          opacity: 0.26,
          depthWrite: false
        });
        gateEl.appendChild(vertTick);
        tickParts.push(vertTick);
      }

      this.container.appendChild(gateEl);
      this.gates.push({ el: gateEl, z: zPos, parts: tickParts });
    }
  }

  setBounds(newBounds) {
    if (!newBounds) return;
    const nextX = Number(newBounds.maxX) || 6.5;
    const nextY = Number(newBounds.maxY) || 3.5;
    if (Math.abs(nextX - this.bounds.maxX) < 0.01 && Math.abs(nextY - this.bounds.maxY) < 0.01) {
      return;
    }
    this.bounds = { maxX: nextX, maxY: nextY };
    this.buildGeometry();
  }

  setTheme(themeId) {
    this.themeColor = this.getThemeAccent(themeId);
    this.refreshColors();
  }

  setSafeDock(active) {
    const next = !!active;
    if (this.isSafeDock === next) return;
    this.isSafeDock = next;
    this.refreshColors();
  }

  refreshColors() {
    const color = this.getActiveColor();
    for (const r of this.rails) {
      if (r) r.setAttribute('material', 'color', color);
    }
    for (const g of this.gates) {
      for (const p of g.parts) {
        if (p) p.setAttribute('material', 'color', color);
      }
    }
  }

  update(dt, travelSpeed = 6.5) {
    for (const g of this.gates) {
      g.z += travelSpeed * dt;
      if (g.z > this.gateRecycleMaxZ) {
        g.z -= this.gateSpanZ;
      }
      if (g.el && g.el.object3D && g.el.object3D.position) {
        g.el.object3D.position.z = g.z;
      }
    }
  }

  destroy() {
    this.clearGeometry();
  }
}

window.CorridorRails3D = CorridorRails3D;
