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
    this.inVRMode = false;
  }

  setVRMode(enabled) {
    this.inVRMode = !!enabled;
    const x = this.inVRMode ? 0.68 : 1.15;
    const y = this.inVRMode ? 0.36 : 0.55;
    const z = this.inVRMode ? -1.02 : -0.4;
    const s = this.inVRMode ? 0.28 : 0.45;

    for (const pet of [this.cockpitPetCat, this.cockpitPetDrone]) {
      if (!pet) continue;
      if (pet.object3D && pet.object3D.position && pet.object3D.position.set) {
        pet.object3D.position.set(x, y, z);
      }
      if (pet.object3D && pet.object3D.scale && pet.object3D.scale.setScalar) {
        pet.object3D.scale.setScalar(s);
      }
    }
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
    const baseY = this.inVRMode ? 0.36 : 0.55;
    const hoverAmp = this.inVRMode ? 0.035 : 0.08;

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
