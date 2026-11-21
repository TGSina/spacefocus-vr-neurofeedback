/* Stage 3+: Space Focus Neurofeedback Integration
 * Orchestrates WebXR A-Frame components, 5-scalar judge simulation,
 * Attention agility/fog, 2x Relaxation progression, Workload/Fatigue Safe Dock,
 * and Impulse Control distractor shield waves. */
AFRAME.registerComponent('space-game', {
  init: function () {
    // Sound & Synthesizer
    this.sound = new window.SoundEffects();

    // Controllers
    this.ship = new window.ShipController(
      document.getElementById('ship'),
      document.getElementById('camera-rig')
    );
    this.asteroids = new window.AsteroidField(document.getElementById('asteroid-field'));
    this.environment = new window.SpaceEnvironment(document.getElementById('starfield'));
    this.distractors = new window.DistractorSystem(
      document.getElementById('distractor-field'),
      this.sound
    );
    this.neuro = new window.NeurofeedbackSimulator();

    // DOM Elements - HUD
    this.screen = document.getElementById('screen');
    this.title = document.getElementById('screen-title');
    this.description = document.getElementById('screen-description');
    this.button = document.getElementById('start-button');
    this.passedEl = document.getElementById('passed');
    this.hitsEl = document.getElementById('hits');
    this.timerEl = document.getElementById('timer');
    this.pointsEl = document.getElementById('points');
    this.statusEl = document.getElementById('flight-status');
    this.lastKeyEl = document.getElementById('last-key');

    // Progression HUD
    this.progressBar = document.getElementById('progress-bar-fill');
    this.progressPctEl = document.getElementById('progress-percent');
    this.levelEl = document.getElementById('player-level');
    this.multiplierBadge = document.getElementById('multiplier-badge');
    this.petIndicator = document.getElementById('pet-indicator');

    // Overlays & Dynamic Feedback
    this.cockpitFog = document.getElementById('cockpit-fog');
    this.safeDockBanner = document.getElementById('safe-dock-banner');
    this.safeDockTimerEl = document.getElementById('safe-dock-timer');
    this.shieldWaveBanner = document.getElementById('shield-wave-banner');
    this.audioToggleBtn = document.getElementById('audio-toggle');

    // 3D Scene Entities
    this.shieldWave3D = document.getElementById('shield-wave');
    this.safeDockShield3D = document.getElementById('safe-dock-shield');
    this.cockpitPet3D = document.getElementById('cockpit-pet');
    this.engineLeft = document.getElementById('engine-left');
    this.engineRight = document.getElementById('engine-right');
    this.shipModel = document.getElementById('ship-model');
    this.shipFallback = document.getElementById('ship-fallback');

    this.onModelLoaded = () => {
      if (this.shipFallback) this.shipFallback.setAttribute('visible', false);
    };
    if (this.shipModel) {
      this.shipModel.addEventListener('model-loaded', this.onModelLoaded);
    }

    // State
    this.state = 'ready';
    this.flashTimeout = null;
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveAnimTime = 0;
    this.shieldWaveActive = false;

    // Cumulative Progression
    this.level = 1;
    this.progress = 0; // 0 to 100
    this.petUnlocked = false;

    // Event Listeners
    this.onStart = () => {
      this.sound.init();
      this.sound.resume();
      this.startOrResume();
    };

    if (this.audioToggleBtn) {
      this.audioToggleBtn.addEventListener('click', () => {
        this.sound.init();
        const isMuted = this.sound.toggleMute();
        this.audioToggleBtn.textContent = isMuted ? '🔇 AUDIO: OFF' : '🔊 AUDIO: ON';
        this.audioToggleBtn.classList.toggle('muted', isMuted);
      });
    }

    this.onKeys = (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const code = event.code || this.fallbackCode(event.key);
      const labels = {
        KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D',
        ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
        KeyP: 'P', KeyR: 'R'
      };
      if (labels[code]) this.lastKeyEl.textContent = labels[code];

      if (code === 'KeyR') {
        event.preventDefault();
        this.startFresh();
      } else if (code === 'KeyP') {
        event.preventDefault();
        this.togglePause();
      } else if (code === 'Enter' && this.state !== 'playing' &&
                 !(event.target && event.target.matches && event.target.matches('button, input'))) {
        event.preventDefault();
        this.startOrResume();
      }
    };

    this.button.addEventListener('click', this.onStart);
    window.addEventListener('keydown', this.onKeys, true);
    this.reset();
  },

  fallbackCode: function (key) {
    const mapping = {
      r: 'KeyR', p: 'KeyP', w: 'KeyW', a: 'KeyA',
      s: 'KeyS', d: 'KeyD', enter: 'Enter'
    };
    return mapping[(key || '').toLowerCase()] || key || '';
  },

  setState: function (state) {
    this.state = state;
    document.body.classList.toggle('playing', state === 'playing');
    document.body.classList.toggle('gameover', state === 'gameover');
    document.body.classList.toggle('safedock', this.safeDockActive);

    const labels = {
      ready: 'STANDBY',
      playing: this.safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : 'IN FLIGHT',
      paused: 'PAUSED',
      gameover: 'FLIGHT COMPLETED'
    };
    this.statusEl.textContent = labels[state] || state.toUpperCase();
    if (state !== 'playing') this.ship.keys.clear();
  },

  reset: function () {
    this.passed = 0;
    this.hits = 0;
    this.points = 0;
    this.elapsed = 0;
    this.lastImpact = -100;
    this.level = 1;
    this.progress = 0;
    this.petUnlocked = false;
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.shieldWaveActive = false;

    if (this.cockpitPet3D) this.cockpitPet3D.setAttribute('visible', false);
    if (this.safeDockShield3D) this.safeDockShield3D.setAttribute('visible', false);
    if (this.shieldWave3D) this.shieldWave3D.setAttribute('visible', false);
    if (this.safeDockBanner) this.safeDockBanner.hidden = true;
    if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;

    document.body.classList.remove('impact', 'safedock');
    clearTimeout(this.flashTimeout);

    this.setState('ready');
    this.ship.reset();
    this.asteroids.reset();
    this.distractors.reset();
    this.neuro.resetTracking();
    this.updateHud();

    this.title.textContent = 'Mission Ready: ADHD Neuro-Flight';
    this.description.textContent = 'Navigate the asteroid stream. Cognitive parameters (Attention, Relaxation, Workload, Fatigue, Distraction) dynamically alter flight dynamics and reward progression in real-time.';
    this.button.textContent = 'BEGIN FLIGHT';
    this.screen.hidden = false;
  },

  startFresh: function () {
    this.reset();
    this.setState('playing');
    this.screen.hidden = true;
    this.button.blur();
  },

  startOrResume: function () {
    if (this.state === 'paused') {
      this.setState('playing');
      this.screen.hidden = true;
      this.button.blur();
    } else {
      this.startFresh();
    }
  },

  togglePause: function () {
    if (this.state === 'playing') {
      this.setState('paused');
      this.title.textContent = 'Flight Paused';
      this.description.textContent = 'Neurofeedback signals holding state. Press P or click Resume to continue.';
      this.button.textContent = 'RESUME FLIGHT';
      this.screen.hidden = false;
    } else if (this.state === 'paused') {
      this.startOrResume();
    }
  },

  // Workload & Fatigue Recovery Mechanic: Autopilot / Safe Dock
  triggerSafeDock: function (reason = 'Consecutive collisions detected') {
    if (this.safeDockActive || this.state !== 'playing') return;

    this.safeDockActive = true;
    this.safeDockTimeRemaining = 12.0; // 12 seconds recovery period
    this.setState('playing');
    this.ship.setAutopilot(true);
    this.neuro.setSafeDock(true);

    // Non-punitive restorative care: repair 1 hit point
    if (this.hits > 0) {
      this.hits--;
    }

    if (this.safeDockBanner) {
      this.safeDockBanner.hidden = false;
    }
    if (this.safeDockShield3D) {
      this.safeDockShield3D.setAttribute('visible', true);
      this.safeDockShield3D.setAttribute('material', 'opacity', 0.65);
    }

    this.sound.playSafeDock();
    this.updateHud();
  },

  endSafeDock: function () {
    this.safeDockActive = false;
    this.safeDockTimeRemaining = 0;
    this.ship.setAutopilot(false);
    this.neuro.recoverFromSafeDock();

    if (this.safeDockBanner) {
      this.safeDockBanner.hidden = true;
    }
    if (this.safeDockShield3D) {
      this.safeDockShield3D.setAttribute('visible', false);
    }

    this.setState('playing');
    this.updateHud();
  },

  // Impulse Control Reward Mechanic: Shield Wave
  triggerShieldWave: function () {
    this.shieldWaveActive = true;
    this.shieldWaveAnimTime = 0;

    // 1. Vaporize all incoming obstacles in front of ship
    const cleared = this.asteroids.clearAllInFront();

    // 2. Smoothly dissolve peripheral distractors and clear 2D interference
    if (this.distractors && this.distractors.triggerShieldWaveClear) {
      this.distractors.triggerShieldWaveClear();
    }

    // 3. Grant special +15% cumulative progress boost as defined in game design doc
    this.addProgress(15.0);

    // 3. Audio & Visual Banner
    this.sound.playShieldWave();

    if (this.shieldWaveBanner) {
      this.shieldWaveBanner.hidden = false;
      clearTimeout(this.shieldBannerTimeout);
      this.shieldBannerTimeout = setTimeout(() => {
        if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
      }, 2600);
    }

    if (this.shieldWave3D) {
      this.shieldWave3D.setAttribute('visible', true);
      this.shieldWave3D.setAttribute('scale', '1 1 1');
      this.shieldWave3D.setAttribute('material', 'opacity', 0.95);
    }
  },

  addProgress: function (amount) {
    this.progress += amount;
    if (this.progress >= 100) {
      this.levelUp();
    }
    this.updateHud();
  },

  levelUp: function () {
    this.level++;
    this.progress = Math.max(0, this.progress - 100);
    this.sound.playLevelUp();

    // At Level 5: Unlock Cockpit Companion Pet as specified in design doc
    if (this.level >= 5 && !this.petUnlocked) {
      this.petUnlocked = true;
      if (this.cockpitPet3D) this.cockpitPet3D.setAttribute('visible', true);
      if (this.petIndicator) this.petIndicator.hidden = false;
    }
  },

  onHit: function () {
    if (this.state !== 'playing' || this.safeDockActive) return;
    if (this.elapsed - this.lastImpact < 0.65) return;

    this.lastImpact = this.elapsed;
    this.hits++;
    this.sound.playImpact();

    document.body.classList.add('impact');
    clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => document.body.classList.remove('impact'), 200);

    // Check if fatigue or consecutive hits trigger Safe Dock
    const shouldSafeDock = this.neuro.registerCollision(this.elapsed);
    if (shouldSafeDock && this.hits < 3) {
      this.triggerSafeDock('Fatigue overload / consecutive impacts');
      return;
    }

    if (this.hits >= 3) {
      this.setState('gameover');
      this.title.textContent = 'Mission Complete';
      this.description.textContent = `Completed flight with ${this.passed} asteroids avoided, reaching Level ${this.level} and earning ${this.points.toLocaleString()} neuro points. Press R to restart.`;
      this.button.textContent = 'RESTART SIMULATION';
      this.screen.hidden = false;
    }
    this.updateHud();
  },

  onAvoided: function () {
    if (this.state !== 'playing') return;
    this.passed++;
    
    // Neuro points
    const earnedPoints = this.neuro.pointsForAvoidedAsteroid();
    this.points += earnedPoints;

    // Cumulative progress: 4% base, multiplied by Relaxation 2x modifier!
    const multiplier = this.neuro.getRewardMultiplier();
    this.addProgress(4.0 * multiplier);

    this.sound.playAvoid(multiplier);
  },

  updateHud: function () {
    if (this.passedEl) this.passedEl.textContent = this.passed.toLocaleString('en-US');
    if (this.hitsEl) {
      this.hitsEl.textContent = this.safeDockActive ? 'SAFE DOCK' : `${this.hits} / 3`;
    }
    if (this.pointsEl) this.pointsEl.textContent = this.points.toLocaleString('en-US');
    
    const seconds = Math.floor(this.elapsed);
    if (this.timerEl) {
      this.timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    // Progression bar & level
    if (this.progressBar) {
      this.progressBar.style.width = `${Math.min(100, this.progress)}%`;
    }
    if (this.progressPctEl) {
      this.progressPctEl.textContent = `${Math.round(this.progress)}%`;
    }
    if (this.levelEl) {
      this.levelEl.textContent = `LVL ${this.level}`;
    }

    // 2x Multiplier Badge
    const is2x = this.neuro.getRewardMultiplier() >= 2.0;
    if (this.multiplierBadge) {
      this.multiplierBadge.classList.toggle('active', is2x);
      this.multiplierBadge.textContent = is2x ? '×2.0 FLOW ACTIVE' : '×1.0 STANDARD';
    }
  },

  tick: function (time, deltaMs) {
    if (this.state !== 'playing' || !deltaMs) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;

    // Continuous progress trickling during flight (boosted by Relaxation 2x)
    const multiplier = this.neuro.getRewardMultiplier();
    if (!this.safeDockActive) {
      this.addProgress(dt * 0.75 * multiplier);
    }

    // Neuro update: check for judge pushing fatigue to critical
    const neuroSignal = this.neuro.update(dt);
    if (neuroSignal === 'trigger_safe_dock' && !this.safeDockActive) {
      this.triggerSafeDock('Judge Fatigue Override');
    }

    const attention = this.neuro.getAttention();

    // 1. Attention -> Steering Agility & Sluggishness
    this.ship.update(dt, attention);

    // 2. Attention -> Cockpit Clarity / Fog Effect
    if (this.cockpitFog) {
      if (attention < 0.50) {
        const fogOpacity = (0.50 - attention) * 1.7; // up to 0.85 opacity
        this.cockpitFog.style.opacity = fogOpacity.toFixed(3);
      } else {
        this.cockpitFog.style.opacity = '0';
      }
    }

    // 3. Attention -> Harmonic Blue Thruster Plasma Flame
    const isFocused = attention >= 0.60;
    const flameColor = isFocused ? '#55ecff' : '#ff9e42';
    if (this.engineLeft) {
      this.engineLeft.setAttribute('material', 'color', flameColor);
    }
    if (this.engineRight) {
      this.engineRight.setAttribute('material', 'color', flameColor);
    }

    // 4. Safe Dock Timer & Recovery Mechanics
    if (this.safeDockActive) {
      this.safeDockTimeRemaining -= dt;
      if (this.safeDockTimerEl) {
        this.safeDockTimerEl.textContent = `${Math.ceil(this.safeDockTimeRemaining)}s`;
      }
      if (this.safeDockTimeRemaining <= 0) {
        this.endSafeDock();
      }
      // Pulsing safe dock forcefield
      if (this.safeDockShield3D) {
        this.safeDockShield3D.object3D.rotation.y += dt * 0.8;
      }
    }

    // 5. Environmental Distractors & Impulse Control
    this.distractors.update(
      dt,
      this.neuro.getDistractionLevel(),
      attention,
      () => this.triggerShieldWave()
    );

    // 6. Shield Wave Animation in 3D
    if (this.shieldWaveActive && this.shieldWave3D) {
      this.shieldWaveAnimTime += dt;
      const progress = this.shieldWaveAnimTime / 0.85; // 0.85s wave duration
      if (progress >= 1.0) {
        this.shieldWaveActive = false;
        this.shieldWave3D.setAttribute('visible', false);
      } else {
        const scale = 1.0 + progress * 24.0;
        this.shieldWave3D.object3D.scale.set(scale, scale, scale);
        this.shieldWave3D.object3D.position.copy(this.ship.ship.position);
        this.shieldWave3D.setAttribute('material', 'opacity', (1.0 - progress) * 0.9);
      }
    }

    // 7. Asteroid Field with Workload-Mapped Modifiers
    this.asteroids.update(
      dt,
      this.ship.ship.position,
      () => this.onHit(),
      () => this.onAvoided(),
      this.neuro.getObstacleModifiers()
    );

    // 8. Dynamic Environment & Cockpit Pet Idle Animation
    this.environment.update(dt);

    if (this.petUnlocked && this.cockpitPet3D) {
      const hover = Math.sin(this.elapsed * 3.0) * 0.08;
      this.cockpitPet3D.object3D.position.y = 0.55 + hover;
      this.cockpitPet3D.object3D.rotation.y = Math.sin(this.elapsed * 1.5) * 0.2;
    }

    // Engine flame pulsing
    const pulse = 1.0 + 0.20 * Math.sin(this.elapsed * 18);
    if (this.engineLeft && this.engineLeft.object3D) {
      this.engineLeft.object3D.scale.setScalar(pulse);
    }
    if (this.engineRight && this.engineRight.object3D) {
      this.engineRight.object3D.scale.setScalar(pulse);
    }

    this.updateHud();
  },

  remove: function () {
    this.button.removeEventListener('click', this.onStart);
    window.removeEventListener('keydown', this.onKeys, true);
    if (this.shipModel) {
      this.shipModel.removeEventListener('model-loaded', this.onModelLoaded);
    }
    clearTimeout(this.flashTimeout);
    clearTimeout(this.shieldBannerTimeout);
    this.ship.destroy();
    this.asteroids.destroy();
    this.environment.destroy();
    this.distractors.destroy();
    this.neuro.destroy();
  }
});
