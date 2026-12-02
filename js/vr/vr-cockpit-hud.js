/* Milestone 2 Step 3: Diegetic 3D Cockpit HUD & VR Bio-Visors
 * Renders telemetry, mode alerts, progress bar, 3D windshield attention fog,
 * and 3D peripheral distraction glow bars inside stereo WebXR / Quest 3 headsets
 * where 2D HTML/CSS overlays are invisible.
 *
 * Strictly consumes pre-computed HUD state and NeuroDirectives visual scalars;
 * zero EEG math or signal-processing code resides here. */
class VRCockpitHUD {
  constructor() {
    this.root = document.getElementById('vr-cockpit-hud');
    this.statsTextEl = document.getElementById('vr-hud-stats');
    this.levelTextEl = document.getElementById('vr-hud-level');
    this.progressFillEl = document.getElementById('vr-hud-progress-fill');
    this.flowTextEl = document.getElementById('vr-hud-flow');

    this.alertPanelEl = document.getElementById('vr-hud-alert-panel');
    this.alertTextEl = document.getElementById('vr-hud-alert-text');

    this.windshieldFogEl = document.getElementById('vr-windshield-fog');
    this.peripheralLeftEl = document.getElementById('vr-peripheral-left');
    this.peripheralRightEl = document.getElementById('vr-peripheral-right');

    this.visible = false;
    this.peripheralBarsAllowed = true;
    this.transientAlertText = null;
    this.transientAlertColor = '#4ef2ff';
    this.alertTimeout = null;
    this.lastAlertString = '';
    this.progressTrackWidth = 0.60;

    this.setVisible(false);
  }

  setPeripheralBarsAllowed(allowed) {
    this.peripheralBarsAllowed = !!allowed;
    if (!this.peripheralBarsAllowed) {
      this.setPeripheralGlow(0);
    }
  }

  setVisible(active) {
    this.visible = !!active;
    if (this.root && typeof this.root.setAttribute === 'function') {
      this.root.setAttribute('visible', this.visible);
    }
    if (!this.visible) {
      this.setWindshieldFog(0);
      this.setPeripheralGlow(0);
      this.clearTransientAlert();
    }
  }

  syncHudState(hudData) {
    if (!hudData) return;
    const {
      state,
      passed = 0,
      hits = 0,
      elapsed = 0,
      points = 0,
      level = 1,
      progress = 0,
      is2xMultiplier = false,
      safeDockActive = false,
      familiarActive = false,
      familiarTimeRemaining = 0,
      safeDockTimeRemaining = 0
    } = hudData;

    const seconds = Math.floor(elapsed);
    const timeStr = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    const hullStr = safeDockActive ? 'DOCK' : (familiarActive ? 'WARM' : `${hits}/3`);

    if (this.statsTextEl) {
      this.statsTextEl.setAttribute(
        'value',
        `DODGED: ${passed}   HULL: ${hullStr}   TIME: ${timeStr}   PTS: ${points}`
      );
    }

    const pct = Math.max(0, Math.min(100, Math.round(progress)));
    if (this.levelTextEl) {
      this.levelTextEl.setAttribute('value', `LVL ${level}   ${pct}%`);
    }

    if (this.progressFillEl) {
      const ratio = Math.max(0.002, Math.min(1, progress / 100));
      this.progressFillEl.setAttribute('scale', `${ratio.toFixed(3)} 1 1`);
      const xOffset = -((this.progressTrackWidth / 2) * (1 - ratio));
      this.progressFillEl.setAttribute('position', `${xOffset.toFixed(4)} -0.018 0.005`);
    }

    if (this.flowTextEl) {
      this.flowTextEl.setAttribute('value', is2xMultiplier ? '2.0x FLOW ACTIVE' : '1.0x STANDARD');
      this.flowTextEl.setAttribute('color', is2xMultiplier ? '#4df8be' : '#8db8d2');
    }

    // Mode / Status Banner Priority in VR Cockpit
    let alertValue = '';
    let alertColor = '#55ecff';

    if (state === 'ready') {
      alertValue = 'MISSION READY - PRESS [A] OR TRIGGER TO LAUNCH';
      alertColor = '#55ecff';
    } else if (state === 'paused') {
      alertValue = 'FLIGHT PAUSED - [A] RESUME   |   [X] RESTART';
      alertColor = '#ffd166';
    } else if (state === 'gameover') {
      alertValue = `COMPLETE (LVL ${level}, ${points} PTS) - PRESS [A] OR [X]`;
      alertColor = '#ff788c';
    } else if (safeDockActive) {
      const sec = Math.ceil(Math.max(0, safeDockTimeRemaining));
      alertValue = `SAFE DOCK RECOVERY · BREATHE DEEPLY · ${sec}s`;
      alertColor = '#38ef7d';
    } else if (familiarActive) {
      const sec = Math.ceil(Math.max(0, familiarTimeRemaining));
      alertValue = `GETTING FAMILIAR · MOVE THUMBSTICK · ${sec}s ([A] SKIP)`;
      alertColor = '#7fe4ff';
    } else if (this.transientAlertText) {
      alertValue = this.transientAlertText;
      alertColor = this.transientAlertColor;
    }

    this.applyAlertDisplay(alertValue, alertColor);
  }

  applyAlertDisplay(textValue, colorHex) {
    this.lastAlertString = textValue || '';
    const hasAlert = Boolean(textValue);

    if (this.alertPanelEl) {
      this.alertPanelEl.setAttribute('visible', hasAlert);
      if (hasAlert) {
        this.alertPanelEl.setAttribute('material', `color: #061b30; opacity: 0.78; shader: flat; transparent: true`);
      }
    }
    if (this.alertTextEl && hasAlert) {
      this.alertTextEl.setAttribute('value', textValue);
      this.alertTextEl.setAttribute('color', colorHex || '#55ecff');
    }
  }

  showTransientAlert(text, color = '#4ef2ff', durationMs = 2600) {
    this.transientAlertText = text;
    this.transientAlertColor = color;
    clearTimeout(this.alertTimeout);
    this.alertTimeout = setTimeout(() => {
      this.transientAlertText = null;
      this.applyAlertDisplay('', color);
    }, durationMs);
    this.applyAlertDisplay(text, color);
  }

  clearTransientAlert() {
    clearTimeout(this.alertTimeout);
    this.transientAlertText = null;
    this.applyAlertDisplay('', '#55ecff');
  }

  // Translucent 3D cockpit windshield fog driven by NeuroEffectEngine cockpitFogOpacity
  setWindshieldFog(opacityInput) {
    const raw = Math.max(0, Math.min(1, Number(opacityInput) || 0));
    const vrOpacity = Number((raw * 0.72).toFixed(3));
    if (!this.windshieldFogEl) return;

    const show = this.visible && vrOpacity > 0.01;
    this.windshieldFogEl.setAttribute('visible', show);
    if (show) {
      this.windshieldFogEl.setAttribute('material', 'opacity', vrOpacity);
    } else {
      this.windshieldFogEl.setAttribute('material', 'opacity', 0);
    }
  }

  // Subtle peripheral edge glow strips driven by NeuroEffectEngine distractors.noiseOpacity
  // Automatically suppressed in 1st-person VR where 360° 3D surround distractors handle immersion cleanly
  setPeripheralGlow(opacityInput) {
    const raw = Math.max(0, Math.min(1, Number(opacityInput) || 0));
    const vrOpacity = Number((raw * 0.65).toFixed(3));
    const show = this.visible && this.peripheralBarsAllowed && vrOpacity > 0.01;

    for (const bar of [this.peripheralLeftEl, this.peripheralRightEl]) {
      if (!bar) continue;
      bar.setAttribute('visible', show);
      bar.setAttribute('material', 'opacity', show ? vrOpacity : 0);
    }
  }

  destroy() {
    clearTimeout(this.alertTimeout);
  }
}

window.VRCockpitHUD = VRCockpitHUD;
