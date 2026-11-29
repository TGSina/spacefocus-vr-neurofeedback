/* Stage 3+ Modular Game Subsystem: 2D HUD, Pre-Flight Menus & Overlays
 * Owns ALL 2D HTML/DOM presentation elements (banners, stats, progress bar,
 * pre-flight customization selectors, overlay screens, and cockpit fog).
 *
 * Kept strictly independent from EEG signal computation so desktop DOM overlays
 * can be mirrored or replaced cleanly by 3D WebXR diegetic UI in the True-VR branch. */
class GameHudUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    // Overlay & menu DOM
    this.screen = document.getElementById('screen');
    this.title = document.getElementById('screen-title');
    this.description = document.getElementById('screen-description');
    this.button = document.getElementById('start-button');
    this.preflightSelection = document.getElementById('preflight-selection');

    // Top telemetry stats
    this.passedEl = document.getElementById('passed');
    this.hitsEl = document.getElementById('hits');
    this.timerEl = document.getElementById('timer');
    this.pointsEl = document.getElementById('points');
    this.statusEl = document.getElementById('flight-status');
    this.lastKeyEl = document.getElementById('last-key');

    // Progression HUD & Upgrade Chips
    this.progressBar = document.getElementById('progress-bar-fill');
    this.progressPctEl = document.getElementById('progress-percent');
    this.levelEl = document.getElementById('player-level');
    this.multiplierBadge = document.getElementById('multiplier-badge');
    this.petIndicator = document.getElementById('pet-indicator');
    this.chipWings = document.getElementById('chip-wings');
    this.chipEngine = document.getElementById('chip-engine');
    this.chipShield = document.getElementById('chip-shield');
    this.chipPet = document.getElementById('chip-pet');

    // Overlays, Banners & Actions
    this.cockpitFog = document.getElementById('cockpit-fog');
    this.safeDockBanner = document.getElementById('safe-dock-banner');
    this.safeDockTimerEl = document.getElementById('safe-dock-timer');
    this.shieldWaveBanner = document.getElementById('shield-wave-banner');
    this.upgradeToastBanner = document.getElementById('upgrade-toast-banner');
    this.upgradeToastName = document.getElementById('upgrade-toast-name');
    this.upgradeToastDesc = document.getElementById('upgrade-toast-desc');
    this.audioToggleBtn = document.getElementById('audio-toggle');
    this.familiarBanner = document.getElementById('familiar-banner');
    this.familiarCountdownSec = document.getElementById('familiar-countdown-sec');
    this.skipFamiliarBtn = document.getElementById('skip-familiar-btn');

    // Banner / flash timers
    this.flashTimeout = null;
    this.upgradeBannerTimeout = null;
    this.shieldBannerTimeout = null;

    this.boundListeners = [];
    this.bindEvents();
  }

  addDomListener(el, type, handler) {
    if (!el) return;
    el.addEventListener(type, handler);
    this.boundListeners.push([el, type, handler]);
  }

  bindEvents() {
    this.addDomListener(this.button, 'click', () => {
      if (typeof this.callbacks.onStart === 'function') this.callbacks.onStart();
    });

    this.addDomListener(this.audioToggleBtn, 'click', () => {
      if (typeof this.callbacks.onToggleAudio === 'function') {
        const isMuted = this.callbacks.onToggleAudio();
        this.audioToggleBtn.textContent = isMuted ? '🔇 AUDIO: OFF' : '🔊 AUDIO: ON';
        this.audioToggleBtn.classList.toggle('muted', isMuted);
      }
    });

    this.addDomListener(this.skipFamiliarBtn, 'click', (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      if (typeof this.callbacks.onSkipFamiliar === 'function') this.callbacks.onSkipFamiliar();
    });

    this.bindCardGroup('#ship-selector .selection-card', 'ship', (val) => {
      if (typeof this.callbacks.onSelectShip === 'function') this.callbacks.onSelectShip(val);
    });
    this.bindCardGroup('#space-selector .selection-card', 'space', (val) => {
      if (typeof this.callbacks.onSelectSpace === 'function') this.callbacks.onSelectSpace(val);
    });
    this.bindCardGroup('#pet-selector .selection-card', 'pet', (val) => {
      if (typeof this.callbacks.onSelectPet === 'function') this.callbacks.onSelectPet(val);
    });
  }

  bindCardGroup(selector, dataAttr, onSelect) {
    const cards = document.querySelectorAll(selector);
    cards.forEach(card => {
      const selectCard = () => {
        cards.forEach(c => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        onSelect(card.dataset[dataAttr]);
      };
      this.addDomListener(card, 'click', selectCard);
      this.addDomListener(card, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectCard();
        }
      });
    });
  }

  setLastKey(label) {
    if (this.lastKeyEl) {
      this.lastKeyEl.textContent = label;
    }
  }

  setCockpitFog(opacityStr) {
    if (this.cockpitFog) {
      this.cockpitFog.style.opacity = String(opacityStr);
    }
  }

  updatePetBadge(selectedPet, petUpgraded) {
    const isNone = selectedPet === 'none';
    const isDrone = selectedPet === 'drone';
    if (this.petIndicator) {
      if (isNone && !petUpgraded) {
        this.petIndicator.hidden = true;
      } else {
        this.petIndicator.hidden = false;
        this.petIndicator.textContent = isDrone ? '🤖 DRONE COMPANION' : '🐱 ASTRO-CAT COMPANION';
      }
    }
  }

  setStatePresentation(state, { safeDockActive, familiarActive }) {
    document.body.classList.toggle('playing', state === 'playing');
    document.body.classList.toggle('gameover', state === 'gameover');
    document.body.classList.toggle('safedock', safeDockActive);

    const labels = {
      ready: 'STANDBY',
      playing: safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : (familiarActive ? 'GETTING FAMILIAR' : 'IN FLIGHT'),
      paused: 'PAUSED',
      gameover: 'FLIGHT COMPLETED'
    };
    if (this.statusEl) {
      this.statusEl.textContent = labels[state] || state.toUpperCase();
    }
    if (this.preflightSelection) {
      this.preflightSelection.hidden = (state === 'paused');
    }
  }

  showOverlay({ title, description, buttonText }) {
    if (this.title && title !== undefined) this.title.textContent = title;
    if (this.description && description !== undefined) this.description.textContent = description;
    if (this.button && buttonText !== undefined) this.button.textContent = buttonText;
    if (this.screen) this.screen.hidden = false;
  }

  hideOverlay() {
    if (this.screen) this.screen.hidden = true;
    if (this.button && this.button.blur) this.button.blur();
  }

  showFamiliarBanner(secondsRemaining) {
    if (this.familiarBanner) this.familiarBanner.hidden = false;
    this.updateFamiliarCountdown(secondsRemaining);
  }

  updateFamiliarCountdown(secondsRemaining) {
    if (this.familiarCountdownSec) {
      this.familiarCountdownSec.textContent = `${Math.ceil(Math.max(0, secondsRemaining))}s`;
    }
  }

  hideFamiliarBanner() {
    if (this.familiarBanner) this.familiarBanner.hidden = true;
  }

  showSafeDockBanner() {
    if (this.safeDockBanner) this.safeDockBanner.hidden = false;
  }

  updateSafeDockTimer(secondsRemaining) {
    if (this.safeDockTimerEl) {
      this.safeDockTimerEl.textContent = `${Math.ceil(secondsRemaining)}s`;
    }
  }

  hideSafeDockBanner() {
    if (this.safeDockBanner) this.safeDockBanner.hidden = true;
  }

  showShieldWaveBanner() {
    if (!this.shieldWaveBanner) return;
    this.shieldWaveBanner.hidden = false;
    clearTimeout(this.shieldBannerTimeout);
    this.shieldBannerTimeout = setTimeout(() => {
      if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
    }, 2600);
  }

  hideShieldWaveBanner() {
    clearTimeout(this.shieldBannerTimeout);
    if (this.shieldWaveBanner) this.shieldWaveBanner.hidden = true;
  }

  showUpgradeToast(titleText, descText, blocked = false) {
    if (!this.upgradeToastBanner || blocked) return;
    if (this.upgradeToastName) this.upgradeToastName.textContent = titleText;
    if (this.upgradeToastDesc) this.upgradeToastDesc.textContent = descText;

    this.upgradeToastBanner.hidden = false;
    clearTimeout(this.upgradeBannerTimeout);
    this.upgradeBannerTimeout = setTimeout(() => {
      if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;
    }, 2800);
  }

  hideUpgradeToast() {
    clearTimeout(this.upgradeBannerTimeout);
    if (this.upgradeToastBanner) this.upgradeToastBanner.hidden = true;
  }

  triggerImpactFlash() {
    document.body.classList.add('impact');
    clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => document.body.classList.remove('impact'), 200);
  }

  resetAllBanners() {
    this.hideFamiliarBanner();
    this.hideSafeDockBanner();
    this.hideShieldWaveBanner();
    this.hideUpgradeToast();
    document.body.classList.remove('impact', 'safedock');
    clearTimeout(this.flashTimeout);
  }

  syncHudState({
    state,
    passed,
    hits,
    elapsed,
    points,
    level,
    progress,
    is2xMultiplier,
    safeDockActive,
    familiarActive,
    shipUpgrades,
    selectedPet
  }) {
    if (this.passedEl) this.passedEl.textContent = passed.toLocaleString('en-US');
    if (this.hitsEl) {
      this.hitsEl.textContent = safeDockActive ? 'SAFE DOCK' : (familiarActive ? 'CALIBRATING' : `${hits} / 3`);
    }
    if (this.statusEl && state === 'playing') {
      this.statusEl.textContent = safeDockActive ? 'AUTOPILOT (SAFE DOCK)' : (familiarActive ? 'GETTING FAMILIAR' : 'IN FLIGHT');
    }
    if (this.pointsEl) this.pointsEl.textContent = points.toLocaleString('en-US');

    const seconds = Math.floor(elapsed);
    if (this.timerEl) {
      this.timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    if (this.progressBar) {
      this.progressBar.style.width = `${Math.min(100, progress)}%`;
    }
    if (this.progressPctEl) {
      this.progressPctEl.textContent = `${Math.round(progress)}%`;
    }
    if (this.levelEl) {
      this.levelEl.textContent = `LVL ${level}`;
    }

    if (this.multiplierBadge) {
      this.multiplierBadge.classList.toggle('active', !!is2xMultiplier);
      this.multiplierBadge.textContent = is2xMultiplier ? '×2.0 FLOW ACTIVE' : '×1.0 STANDARD';
    }

    if (this.chipWings) this.chipWings.classList.toggle('unlocked', !!shipUpgrades.wings);
    if (this.chipEngine) this.chipEngine.classList.toggle('unlocked', !!shipUpgrades.engine);
    if (this.chipShield) this.chipShield.classList.toggle('unlocked', !!shipUpgrades.shield);
    if (this.chipPet) this.chipPet.classList.toggle('unlocked', !!shipUpgrades.pet || selectedPet !== 'none');
  }

  destroy() {
    clearTimeout(this.flashTimeout);
    clearTimeout(this.upgradeBannerTimeout);
    clearTimeout(this.shieldBannerTimeout);
    for (const [el, type, handler] of this.boundListeners) {
      el.removeEventListener(type, handler);
    }
    this.boundListeners = [];
  }
}

window.GameHudUI = GameHudUI;
