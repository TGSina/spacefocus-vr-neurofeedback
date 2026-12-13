/* Stage 3+ Modular 3D/VR Subsystem: Cockpit 3D Visual Effects
 * Owns 3D scene visual feedback for:
 * - Cockpit companion entities & harmonic aura rings
 * - Thruster plasma color & pulsing animations
 * - 3D Safe Dock forcefield & 3D Shield Wave shockwave ripple
 *
 * Consumes simple visual flags without containing EEG math or DOM HUD logic. */
class CockpitEffects3D {
  constructor() {
    this.shieldWave3D = document.getElementById('shield-wave');
    this.safeDockShield3D = document.getElementById('safe-dock-shield');
    this.cockpitPetCat = document.getElementById('cockpit-pet-cat');
    this.cockpitPetDrone = document.getElementById('cockpit-pet-drone');
    this.petCatAura = document.getElementById('pet-cat-aura');
    this.petDroneAura = document.getElementById('pet-drone-aura');
    this.engineLeft = document.getElementById('engine-left');
    this.engineRight = document.getElementById('engine-right');
    this.engineCenter = document.getElementById('engine-center');

    // 1st-Person Pilot Cockpit Elements (Enclosed 360° Cabin OR Minimal Open Canopy)
    this.vrPilotCockpit = document.getElementById('vr-pilot-cockpit');
    this.vrCabinEnclosure = document.getElementById('vr-cabin-enclosure');
    this.vrCockpitGlass = document.getElementById('vr-cockpit-glass');
    this.vrCockpitYoke = document.getElementById('vr-cockpit-yoke');
    this.vrConsoleBase = document.getElementById('vr-console-base');
    this.vrYokeStem = document.getElementById('vr-yoke-stem');
    this.vrYokeRing = document.getElementById('vr-yoke-ring');
    this.vrYokeHub = document.getElementById('vr-yoke-hub');
    this.vrYokeSpokeL = document.getElementById('vr-yoke-spoke-l');
    this.vrYokeSpokeR = document.getElementById('vr-yoke-spoke-r');
    this.vrYokeGripL = document.getElementById('vr-yoke-grip-l');
    this.vrYokeGripR = document.getElementById('vr-yoke-grip-r');
    this.vrBtn1 = document.getElementById('vr-btn-1');
    this.vrBtn2 = document.getElementById('vr-btn-2');
    this.vrBtn3 = document.getElementById('vr-btn-3');
    this.vrBtn4 = document.getElementById('vr-btn-4');
    this.cabinPrimaryEls = [
      'vr-cabin-floor', 'vr-cabin-dash-skirt', 'vr-cabin-roof-l',
      'vr-cabin-roof-r', 'vr-cabin-roof-back', 'vr-cabin-wall-back-low'
    ].map((id) => document.getElementById(id));
    this.cabinSecondaryEls = [
      'vr-cabin-brow', 'vr-cabin-chamfer-l', 'vr-cabin-chamfer-r',
      'vr-cabin-sill-l', 'vr-cabin-head-l', 'vr-cabin-sill-r', 'vr-cabin-head-r',
      'vr-cabin-wall-back-top', 'vr-cabin-wall-back-l', 'vr-cabin-wall-back-r',
      'vr-cabin-rib-mid'
    ].map((id) => document.getElementById(id));
    this.cabinPostEls = [
      'vr-cabin-post-fl', 'vr-cabin-post-bl', 'vr-cabin-post-fr', 'vr-cabin-post-br',
      'vr-cabin-rib-fore', 'vr-cabin-rib-aft'
    ].map((id) => document.getElementById(id));
    this.cabinTrimEls = [
      'vr-cabin-trim-l', 'vr-cabin-trim-r', 'vr-cabin-trim-back'
    ].map((id) => document.getElementById(id));
    this.cabinSpecEls = {
      '1': document.getElementById('vr-cabin-spec-1'),
      '2': document.getElementById('vr-cabin-spec-2'),
      '3': document.getElementById('vr-cabin-spec-3')
    };
    this.shipVariantEls = ['1', '2', '3'].map((id) => ({
      id,
      el: document.getElementById(`ship-variant-${id}`)
    }));

    this.inVRMode = false;
    this.vrViewMode = 'first-person';
    this.firstPersonCabinStyle = 'enclosed';
    this.selectedShip = '1';
    this.ovalCanopyTexture = null;
    this.applyOvalGlassTexture();
  }

  setFirstPersonCabinStyle(style) {
    this.firstPersonCabinStyle = (style === 'minimal') ? 'minimal' : 'enclosed';
    this.syncPilotBoxState(this.inVRMode, this.selectedShip);
  }

  applyOvalGlassTexture() {
    if (typeof document === 'undefined' || !this.vrCockpitGlass ||
        typeof document.createElement !== 'function' || typeof THREE === 'undefined' || !THREE.CanvasTexture) {
      return;
    }
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.createRadialGradient !== 'function' || typeof ctx.arc !== 'function') return;

    const grad = ctx.createRadialGradient(256, 256, 80, 256, 256, 252);
    grad.addColorStop(0.0, 'rgba(191, 232, 255, 0.01)');
    grad.addColorStop(0.72, 'rgba(191, 232, 255, 0.03)');
    grad.addColorStop(0.92, 'rgba(140, 224, 255, 0.14)');
    grad.addColorStop(1.0, 'rgba(140, 224, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.SRGBColorSpace !== 'undefined') tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.ovalCanopyTexture = tex;

    const attach = () => {
      const mesh = this.vrCockpitGlass && this.vrCockpitGlass.getObject3D ? this.vrCockpitGlass.getObject3D('mesh') : null;
      if (mesh && mesh.material) {
        mesh.material.map = tex;
        mesh.material.transparent = true;
        mesh.material.opacity = 1.0;
        mesh.material.depthWrite = false;
        mesh.material.needsUpdate = true;
        return true;
      }
      return false;
    };
    if (!attach() && typeof this.vrCockpitGlass.addEventListener === 'function') {
      this.vrCockpitGlass.addEventListener('object3dset', (evt) => {
        if (evt && evt.detail && evt.detail.type === 'mesh') attach();
      });
    }
  }

  isPilotBoxActive() {
    return this.inVRMode && this.vrViewMode === 'first-person';
  }

  setVRViewMode(mode, selectedShip) {
    this.vrViewMode = (mode === 'third-person') ? 'third-person' : 'first-person';
    if (selectedShip) this.selectedShip = String(selectedShip);
    this.applyCockpitShipTheme(this.selectedShip);
    this.syncPilotBoxState(this.inVRMode, this.selectedShip);
  }

  applyCockpitShipTheme(shipId) {
    this.selectedShip = String(shipId || this.selectedShip || '1');
    const palettes = {
      '1': {
        frame: '#728eaa',
        trim: '#55c2f3',
        rib: '#48617a',
        spoke: '#d5e9f4',
        deck: '#111c29',
        sill: '#1b2a3a',
        buttonA: '#55c2f3',
        buttonB: '#d5e9f4'
      },
      '2': {
        frame: '#3b4e5d',
        trim: '#2de69c',
        rib: '#324844',
        spoke: '#1c5240',
        deck: '#111e1b',
        sill: '#1b2d29',
        buttonA: '#2de69c',
        buttonB: '#1c5240'
      },
      '3': {
        frame: '#ff2d78',
        trim: '#ff80bf',
        rib: '#5b223d',
        spoke: '#ffd6e7',
        deck: '#220c18',
        sill: '#3c172b',
        buttonA: '#ff3399',
        buttonB: '#ffd6e7'
      }
    };
    const p = palettes[this.selectedShip] || palettes['1'];

    const setColor = (el, color) => {
      if (el && typeof el.setAttribute === 'function') {
        el.setAttribute('material', 'color', color);
      }
    };

    setColor(this.vrConsoleBase, p.deck);
    setColor(this.vrYokeStem, p.sill);
    setColor(this.vrYokeRing, p.frame);
    setColor(this.vrYokeHub, p.trim);
    setColor(this.vrYokeSpokeL, p.spoke);
    setColor(this.vrYokeSpokeR, p.spoke);
    setColor(this.vrYokeGripL, p.trim);
    setColor(this.vrYokeGripR, p.trim);
    setColor(this.vrBtn1, p.buttonA);
    setColor(this.vrBtn2, p.buttonB);
    setColor(this.vrBtn3, p.buttonB);
    setColor(this.vrBtn4, p.buttonA);
    for (const el of this.cabinPrimaryEls) setColor(el, p.deck);
    for (const el of this.cabinSecondaryEls) setColor(el, p.sill);
    for (const el of this.cabinPostEls) setColor(el, p.rib || p.frame);
    for (const el of this.cabinTrimEls) setColor(el, p.trim);
  }

  syncPilotBoxState(inVRMode, selectedShip) {
    this.inVRMode = !!inVRMode;
    if (selectedShip) this.selectedShip = String(selectedShip);
    const pilotBoxActive = this.isPilotBoxActive();
    const showEnclosedRoom = pilotBoxActive && this.firstPersonCabinStyle === 'enclosed';

    // Place companion strictly INSIDE the 360° cabin room in 1st-person VR, or outside wing in 3rd-person
    const x = pilotBoxActive ? 0.56 : 1.15;
    const y = pilotBoxActive ? 0.24 : 0.55;
    const z = pilotBoxActive ? -0.68 : -0.4;
    const s = pilotBoxActive ? 0.20 : 0.45;

    for (const pet of [this.cockpitPetCat, this.cockpitPetDrone]) {
      if (!pet) continue;
      if (pet.object3D && pet.object3D.position && pet.object3D.position.set) {
        pet.object3D.position.set(x, y, z);
      }
      if (pet.object3D && pet.object3D.scale && pet.object3D.scale.setScalar) {
        pet.object3D.scale.setScalar(s);
      }
    }

    const setVis = (el, visible) => {
      if (!el) return;
      if (typeof el.setAttribute === 'function') el.setAttribute('visible', visible);
      if (el.object3D) el.object3D.visible = !!visible;
    };

    setVis(this.vrPilotCockpit, pilotBoxActive);
    setVis(this.vrCockpitGlass, pilotBoxActive);
    setVis(this.vrCabinEnclosure, showEnclosedRoom);
    for (const [id, specEl] of Object.entries(this.cabinSpecEls)) {
      setVis(specEl, showEnclosedRoom && id === this.selectedShip);
    }

    // In 1st-person Minimal Cockpit mode, hide ALL outer ship hulls & aft thrusters
    // (both A-Frame attribute and Three.js object3D.visible) so zero outer hull protrudes;
    // in 3rd-person VR or Desktop, restore the selected outer spacecraft and thrusters.
    for (const { id, el } of this.shipVariantEls) {
      setVis(el, !pilotBoxActive && id === this.selectedShip);
    }
    setVis(this.engineLeft, !pilotBoxActive);
    setVis(this.engineRight, !pilotBoxActive);
    setVis(this.engineCenter, !pilotBoxActive && this.selectedShip === '3');
  }

  setVRMode(enabled, selectedShip) {
    this.syncPilotBoxState(enabled, selectedShip);
  }

  updatePilotYoke(shipRotZ, shipRotX) {
    if (!this.isPilotBoxActive() || !this.vrCockpitYoke || !this.vrCockpitYoke.object3D) return;
    this.vrCockpitYoke.object3D.rotation.z = (shipRotZ || 0) * 1.4;
    this.vrCockpitYoke.object3D.rotation.x = -0.4538 + (shipRotX || 0) * 0.45;
  }

  updatePetVisuals(selectedPet, petUpgraded) {
    const isCat = selectedPet === 'cat';
    const isDrone = selectedPet === 'drone';

    if (this.cockpitPetCat) {
      this.cockpitPetCat.setAttribute('visible', isCat);
    }
    if (this.cockpitPetDrone) {
      this.cockpitPetDrone.setAttribute('visible', isDrone);
    }

    if (this.petCatAura) {
      this.petCatAura.setAttribute('visible', isCat && !!petUpgraded);
      if (isCat && petUpgraded) this.petCatAura.setAttribute('material', 'opacity', 0.85);
    }
    if (this.petDroneAura) {
      this.petDroneAura.setAttribute('visible', isDrone && !!petUpgraded);
      if (isDrone && petUpgraded) this.petDroneAura.setAttribute('material', 'opacity', 0.85);
    }
  }

  setSafeDockShieldVisible(visible) {
    if (!this.safeDockShield3D) return;
    if (visible) {
      this.safeDockShield3D.setAttribute('visible', true);
      this.safeDockShield3D.setAttribute('material', 'opacity', 0.65);
    } else {
      this.safeDockShield3D.setAttribute('visible', false);
    }
  }

  setShieldWaveVisible(visible) {
    if (!this.shieldWave3D) return;
    if (visible) {
      this.shieldWave3D.setAttribute('visible', true);
      this.shieldWave3D.setAttribute('scale', '1 1 1');
      this.shieldWave3D.setAttribute('material', 'opacity', 0.95);
    } else {
      this.shieldWave3D.setAttribute('visible', false);
    }
  }

  updateSafeDockShieldRotation(dt) {
    if (this.safeDockShield3D) {
      this.safeDockShield3D.object3D.rotation.y += dt * 0.8;
    }
  }

  updateShieldWaveRipple(animTime, shipPosition) {
    if (!this.shieldWave3D) return false;
    const progress = animTime / 0.85; // 0.85s wave duration
    if (progress >= 1.0) {
      this.shieldWave3D.setAttribute('visible', false);
      return false;
    }
    const scale = 1.0 + progress * 8.5;
    this.shieldWave3D.object3D.scale.set(scale, scale, 1.0 + progress * 2.0);
    this.shieldWave3D.object3D.position.copy(shipPosition);
    this.shieldWave3D.object3D.position.z -= progress * 26.0;
    this.shieldWave3D.setAttribute('material', 'opacity', (1.0 - progress) * 0.92);
    return true;
  }

  updateEnginePlasma(elapsed, selectedShip, isFocused, engineUpgraded) {
    if (this.isPilotBoxActive()) return;
    let flameColor = isFocused ? '#55ecff' : '#ff9e42';
    if (selectedShip === '2') {
      flameColor = isFocused ? '#22ff88' : '#e08833';
    } else if (selectedShip === '3') {
      flameColor = isFocused ? '#ff2a85' : '#ff80aa';
    }

    if (this.engineLeft) this.engineLeft.setAttribute('material', 'color', flameColor);
    if (this.engineRight) this.engineRight.setAttribute('material', 'color', flameColor);
    if (this.engineCenter) this.engineCenter.setAttribute('material', 'color', flameColor);

    const basePulse = engineUpgraded ? 1.35 : 1.0;
    const pulseRange = engineUpgraded ? 0.35 : 0.20;
    const pulse = basePulse + pulseRange * Math.sin(elapsed * 18);

    if (this.engineLeft && this.engineLeft.object3D) {
      this.engineLeft.object3D.scale.setScalar(pulse);
    }
    if (this.engineRight && this.engineRight.object3D) {
      this.engineRight.object3D.scale.setScalar(pulse);
    }
    if (this.engineCenter && this.engineCenter.object3D) {
      this.engineCenter.object3D.scale.setScalar(pulse * 0.9);
    }
  }

  updateCompanions(dt, elapsed) {
    const pilotBoxActive = this.isPilotBoxActive();
    const baseY = pilotBoxActive ? 0.24 : 0.55;
    const hoverAmp = pilotBoxActive ? 0.022 : 0.08;

    // Astro-Cat animation
    if (this.cockpitPetCat && this.cockpitPetCat.getAttribute('visible') === 'true') {
      const hover = Math.sin(elapsed * 3.0) * hoverAmp;
      this.cockpitPetCat.object3D.position.y = baseY + hover;
      this.cockpitPetCat.object3D.rotation.y = Math.sin(elapsed * 1.5) * 0.2;
      if (this.petCatAura && this.petCatAura.getAttribute('visible') === 'true') {
        this.petCatAura.object3D.rotation.z += dt * 1.6;
      }
    }

    // Cyber-Drone animation
    if (this.cockpitPetDrone && this.cockpitPetDrone.getAttribute('visible') === 'true') {
      const hover = Math.sin(elapsed * 3.4) * (hoverAmp * 0.9);
      this.cockpitPetDrone.object3D.position.y = baseY + hover;
      this.cockpitPetDrone.object3D.rotation.y = Math.sin(elapsed * 2.0) * 0.25;
      this.cockpitPetDrone.object3D.rotation.x = Math.sin(elapsed * 1.2) * 0.08;
      if (this.petDroneAura && this.petDroneAura.getAttribute('visible') === 'true') {
        this.petDroneAura.object3D.rotation.z += dt * 1.8;
      }
    }
  }
}

window.CockpitEffects3D = CockpitEffects3D;
