/* Milestone 2 Step 3 & Milestone 4: Diegetic 3D Cockpit HUD, In-VR Interactive Menus & EEG Telemetry
 * Renders crisp Hi-DPI CanvasTexture HUD telemetry, mode alerts, read-only EEG bio-strip,
 * controller-clickable In-VR Setup/Pause menus, and 3D windshield fog inside Meta Quest 3 WebXR.
 *
 * Strictly consumes pre-computed HUD state and NeuroDirectives scalars;
 * zero EEG math or signal-processing code resides here. */
class VRCockpitHUD {
  constructor() {
    this.root = document.getElementById('vr-cockpit-hud');
    this.consolePanelEl = document.getElementById('vr-hud-console');
    this.statsTextEl = document.getElementById('vr-hud-stats');
    this.levelTextEl = document.getElementById('vr-hud-level');
    this.progressFillEl = document.getElementById('vr-hud-progress-fill');
    this.flowTextEl = document.getElementById('vr-hud-flow');
    this.eegStripEl = document.getElementById('vr-hud-eeg-strip');

    this.alertPanelEl = document.getElementById('vr-hud-alert-panel');
    this.alertTextEl = document.getElementById('vr-hud-alert-text');

    this.menuPanelEl = document.getElementById('vr-menu-panel');
    this.menuTitleEl = document.getElementById('vr-menu-title');
    this.menuPrimaryEl = document.getElementById('vr-menu-primary');
    this.menuRestartEl = document.getElementById('vr-menu-restart');
    this.menuPetEl = document.getElementById('vr-menu-pet');
    this.menuViewEl = document.getElementById('vr-menu-view');
    this.menuTiltEl = document.getElementById('vr-menu-tilt');
    this.menuCalibEl = document.getElementById('vr-menu-calib');
    this.menuFooterEl = document.getElementById('vr-menu-eeg-footer');
    this.menuShipEls = {
      '1': document.getElementById('vr-menu-ship-1'),
      '2': document.getElementById('vr-menu-ship-2'),
      '3': document.getElementById('vr-menu-ship-3')
    };
    this.menuSpaceEls = {
      'deep-cosmos': document.getElementById('vr-menu-space-deep'),
      'crimson-nebula': document.getElementById('vr-menu-space-crimson'),
      'amethyst-void': document.getElementById('vr-menu-space-amethyst')
    };

    this.neuroPanelEl = document.getElementById('vr-neuro-panel');
    this.neuroBackdropEl = document.getElementById('vr-neuro-backdrop');
    this.neuroStepButtons = [
      { id: 'attention', decEl: document.getElementById('vr-neuro-dec-attention'), incEl: document.getElementById('vr-neuro-inc-attention') },
      { id: 'relaxation', decEl: document.getElementById('vr-neuro-dec-relaxation'), incEl: document.getElementById('vr-neuro-inc-relaxation') },
      { id: 'cognitiveLoad', decEl: document.getElementById('vr-neuro-dec-cognitiveLoad'), incEl: document.getElementById('vr-neuro-inc-cognitiveLoad') },
      { id: 'fatigue', decEl: document.getElementById('vr-neuro-dec-fatigue'), incEl: document.getElementById('vr-neuro-inc-fatigue') },
      { id: 'distractionLevel', decEl: document.getElementById('vr-neuro-dec-distractionLevel'), incEl: document.getElementById('vr-neuro-inc-distractionLevel') }
    ];
    this.neuroPresetEls = {
      flow: document.getElementById('vr-neuro-preset-flow'),
      adhd_inattention: document.getElementById('vr-neuro-preset-adhd'),
      distractor_storm: document.getElementById('vr-neuro-preset-storm'),
      reset: document.getElementById('vr-neuro-preset-reset')
    };

    this.windshieldFogEl = document.getElementById('vr-windshield-fog');
    this.peripheralLeftEl = document.getElementById('vr-peripheral-left');
    this.peripheralRightEl = document.getElementById('vr-peripheral-right');

    this.visible = false;
    this.peripheralBarsAllowed = false;
    this.windshieldFogAllowed = true;
    this.transientAlertText = null;
    this.transientAlertColor = '#4ef2ff';
    this.alertTimeout = null;
    this.lastAlertString = '';
    this.progressTrackWidth = 0.60;

    // Hi-DPI CanvasTexture caches (avoids blurry MSDF text & unnecessary per-frame GPU uploads)
    this.lastConsoleKey = '';
    this.lastAlertKey = '';
    this.lastMenuKey = '';
    this.lastNeuroKey = '';
    this.neuroChipsDrawn = false;
    this.consoleCanvasSurf = this.createCanvasSurface(1024, 224, this.consolePanelEl);
    this.alertCanvasSurf = this.createCanvasSurface(1024, 112, this.alertPanelEl);
    this.neuroBackdropSurf = this.createCanvasSurface(720, 740, this.neuroBackdropEl);
    this.menuCardSurfaces = new Map();

    // Hide raw MSDF text children when Hi-DPI CanvasTexture renders cleanly on the parent plane
    if (this.consoleCanvasSurf) {
      for (const el of [this.statsTextEl, this.levelTextEl, this.flowTextEl, this.eegStripEl]) {
        if (el) el.setAttribute('visible', false);
      }
    }
    if (this.alertCanvasSurf && this.alertTextEl) {
      this.alertTextEl.setAttribute('visible', false);
    }

    this.setVisible(false);
  }

  createCanvasSurface(width, height, targetEl) {
    if (typeof document === 'undefined' || !targetEl) return null;
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.fillText !== 'function' || typeof THREE === 'undefined' || !THREE.CanvasTexture) {
      return null;
    }

    const texture = new THREE.CanvasTexture(canvas);
    if (typeof THREE.SRGBColorSpace !== 'undefined') {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    texture.needsUpdate = true;

    const attachTexture = () => {
      const mesh = targetEl.getObject3D ? targetEl.getObject3D('mesh') : null;
      if (mesh && mesh.material) {
        mesh.material.map = texture;
        if (mesh.material.color && typeof mesh.material.color.setHex === 'function') {
          mesh.material.color.setHex(0xffffff);
        }
        mesh.material.transparent = true;
        mesh.material.opacity = 1.0;
        mesh.material.depthWrite = false;
        mesh.material.needsUpdate = true;
        return true;
      }
      return false;
    };

    if (!attachTexture() && typeof targetEl.addEventListener === 'function') {
      targetEl.addEventListener('object3dset', (evt) => {
        if (evt && evt.detail && evt.detail.type === 'mesh') attachTexture();
      });
    }

    return { canvas, ctx, texture, width, height, attachTexture };
  }

  drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  setPeripheralBarsAllowed(_allowed) {
    // Peripheral colored bars are permanently removed in all VR modes.
    this.peripheralBarsAllowed = false;
    this.setPeripheralGlow(0);
  }

  setWindshieldFogAllowed(allowed) {
    this.windshieldFogAllowed = !!allowed;
    if (!this.windshieldFogAllowed) {
      this.setWindshieldFog(0);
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
      if (this.menuPanelEl) this.menuPanelEl.setAttribute('visible', false);
      if (this.neuroPanelEl) this.neuroPanelEl.setAttribute('visible', false);
    }
  }

  syncHudState(hudData) {
    if (!hudData) return;
    const {
      state,
      passed = 0,
      hits = 0,
      maxHullHits = 5,
      elapsed = 0,
      points = 0,
      level = 1,
      maxLevel = 24,
      progress = 0,
      is2xMultiplier = false,
      safeDockActive = false,
      familiarActive = false,
      familiarTimeRemaining = 0,
      safeDockTimeRemaining = 0,
      calibrationMode = 'standard',
      calibrationElapsed = 0,
      xrInputActiveMode = 'controllers',
      eegSourceMode = 'simulator',
      eegCalibration = null,
      neuroValues = null
    } = hudData;

    const seconds = Math.floor(elapsed);
    const timeStr = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    const hullStr = safeDockActive ? 'DOCK' : (familiarActive ? 'WARM' : `${hits}/${maxHullHits}`);
    const pct = Math.max(0, Math.min(100, Math.round(progress)));
    const statsSummary = `DODGED: ${passed}   HULL: ${hullStr}   TIME: ${timeStr}   PTS: ${points}`;
    const levelSummary = `LVL ${level}/${maxLevel}   ${pct}%`;
    const flowSummary = is2xMultiplier ? '2.0x FLOW ACTIVE' : '1.0x STANDARD';

    const nv = neuroValues || {};
    const attPct = Math.round((nv.attention ?? 0.70) * 100);
    const relPct = Math.round((nv.relaxation ?? 0.60) * 100);
    const loadPct = Math.round((nv.cognitiveLoad ?? 0.40) * 100);
    const fatPct = Math.round((nv.fatigue ?? 0.15) * 100);
    const distPct = Math.round((nv.distractionLevel ?? 0.30) * 100);
    const isStream = eegSourceMode === 'stream';
    const isEmotiv = Boolean(eegCalibration && eegCalibration.device === 'emotiv' && eegCalibration.active);
    const liveCalib = Boolean(familiarActive && calibrationMode === 'eeg' && eegCalibration && eegCalibration.active);
    const calibTarget = (eegCalibration && eegCalibration.target > 0) ? eegCalibration.target : (isEmotiv ? 100 : 60);
    const calibWindows = eegCalibration ? Math.max(0, Math.min(calibTarget, eegCalibration.windows || 0)) : 0;
    const calibPct = isEmotiv
      ? Math.round(Math.max(0, Math.min(100, (eegCalibration && eegCalibration.progressPct) ?? calibWindows)))
      : Math.round((calibWindows / calibTarget) * 100);
    const eegLabel = (liveCalib && !eegCalibration.ready)
      ? (isEmotiv ? `EMOTIV CAL ${calibPct}%` : `CALIB ${calibWindows}/${calibTarget} (${calibPct}%)`)
      : (isEmotiv ? 'EMOTIV LIVE STREAM' : (isStream ? 'LIVE EEG STREAM' : 'SIMULATOR'));
    const eegStripSummary = `EEG: ${eegLabel} · ATT ${attPct}% · REL ${relPct}% · LOAD ${loadPct}% · FAT ${fatPct}% · DIST ${distPct}%`;

    // Sync DOM text fallback nodes (readable in headless tests & non-canvas fallback)
    if (this.statsTextEl) this.statsTextEl.setAttribute('value', statsSummary);
    if (this.levelTextEl) this.levelTextEl.setAttribute('value', levelSummary);
    if (this.progressFillEl) {
      const ratio = Math.max(0.002, Math.min(1, progress / 100));
      this.progressFillEl.setAttribute('scale', `${ratio.toFixed(3)} 1 1`);
      const xOffset = -((this.progressTrackWidth / 2) * (1 - ratio));
      this.progressFillEl.setAttribute('position', `${xOffset.toFixed(4)} -0.018 0.005`);
    }
    if (this.flowTextEl) {
      this.flowTextEl.setAttribute('value', flowSummary);
      this.flowTextEl.setAttribute('color', is2xMultiplier ? '#4df8be' : '#8db8d2');
    }
    if (this.eegStripEl) {
      this.eegStripEl.setAttribute('value', eegStripSummary);
      this.eegStripEl.setAttribute('color', isStream ? '#4df8be' : '#9dc9db');
    }

    // Render crisp Hi-DPI CanvasTexture HUD header
    this.renderConsoleCanvas({
      passed,
      hullStr,
      timeStr,
      points,
      level,
      maxLevel,
      pct,
      progress,
      is2xMultiplier,
      eegLabel,
      isStream,
      attPct,
      relPct,
      loadPct,
      fatPct,
      distPct
    });

    // Mode / Status Banner Priority in VR Cockpit
    let alertValue = '';
    let alertColor = '#55ecff';

    const isHands = xrInputActiveMode === 'hands';
    if (state === 'ready') {
      alertValue = isHands
        ? 'HAND MODE · POINT HAND RAY & PINCH BUTTONS TO START'
        : 'MISSION READY · USE LASER + TRIGGER OR PRESS [A] TO LAUNCH';
      alertColor = isHands ? '#4df8be' : '#55ecff';
    } else if (state === 'paused') {
      alertValue = isHands
        ? 'PAUSED · PINCH RESUME/RESTART OR ADJUST NEURO SIDE PANEL'
        : 'FLIGHT PAUSED · [A] RESUME  |  [R-GRIP] RESTART';
      alertColor = '#ffd166';
    } else if (state === 'breach') {
      alertValue = isHands
        ? `HULL DEPLETED (LVL ${level}/${maxLevel}) · PINCH CONTINUE OR RESTART`
        : `HULL DEPLETED (LVL ${level}/${maxLevel}) · [A] CONTINUE MISSION  |  [R-GRIP] RESTART`;
      alertColor = '#ffb347';
    } else if (state === 'completed' || state === 'gameover') {
      alertValue = isHands
        ? `MISSION ACCOMPLISHED (${maxLevel}/${maxLevel} · ${points} PTS) · PINCH TO CONTINUE`
        : `MISSION ACCOMPLISHED (${maxLevel}/${maxLevel} · ${points} PTS) · [A] ENDLESS  |  [R-GRIP] NEW`;
      alertColor = '#4df8be';
    } else if (safeDockActive) {
      const sec = Math.ceil(Math.max(0, safeDockTimeRemaining));
      alertValue = `SAFE DOCK RECOVERY · BREATHE DEEPLY · ${sec}s`;
      alertColor = '#38ef7d';
    } else if (familiarActive) {
      const moveHint = isHands ? 'R-PINCH+MOVE HAND TO STEER' : 'MOVE THUMBSTICK';
      const finishHint = isHands ? 'L-PINCH OR SPACE TO FINISH' : '[A] SKIP';
      if (calibrationMode === 'eeg') {
        if (eegCalibration && eegCalibration.active) {
          const st = eegCalibration.status;
          if (isEmotiv) {
            if (st === 'waiting') {
              alertValue = `EMOTIV CALIBRATION · WAITING FOR HEADSET · ${finishHint}`;
              alertColor = '#ffd166';
            } else if (st === 'baseline_calibration') {
              alertValue = `EMOTIV RESTING CALIBRATION · ${calibPct}% · KEEP STILL`;
              alertColor = '#9b8aff';
            } else if (st === 'ready' && eegCalibration.calibrated) {
              alertValue = `EMOTIV BASELINE LOCKED · LAUNCHING FLIGHT`;
              alertColor = '#4df8be';
            } else if (st === 'server_lost' || st === 'error') {
              alertValue = `EMOTIV INTERRUPTED · ${finishHint}`;
              alertColor = '#ffb347';
            } else {
              alertValue = `EMOTIV LIVE · CLICK CAL 20s OR ${finishHint}`;
              alertColor = '#4df8be';
            }
          } else if (st === 'waiting') {
            alertValue = `EEG CALIBRATION · WAITING FOR MUSE 2 (${calibWindows}/${calibTarget}) · ${finishHint}`;
            alertColor = '#ffd166';
          } else if (st === 'warmup' || st === 'artifact_calibration') {
            alertValue = `EEG CALIBRATION · SIGNAL QUALITY CHECK · KEEP STILL`;
            alertColor = '#9b8aff';
          } else if (st === 'signal_rejected' || st === 'invalid_spectrum') {
            const hint = (eegCalibration.contactHint || 'CHECK CONTACT & KEEP STILL').toUpperCase();
            alertValue = `CALIB ${calibWindows}/${calibTarget} (${calibPct}%) · ${hint}`;
            alertColor = '#ffd166';
          } else if (st === 'server_lost' || st === 'error' || st === 'ended') {
            alertValue = `EEG INTERRUPTED (${calibWindows}/${calibTarget}) · ${finishHint}`;
            alertColor = '#ffb347';
          } else if (st === 'ready') {
            alertValue = `EEG BASELINE LOCKED (${calibTarget}/${calibTarget}) · LAUNCHING`;
            alertColor = '#4df8be';
          } else {
            alertValue = `EEG CALIBRATION · ${calibWindows}/${calibTarget} CLEAN WINDOWS (${calibPct}%)`;
            alertColor = '#9b8aff';
          }
        } else {
          const sec = Math.floor(Math.max(0, calibrationElapsed));
          alertValue = `EEG BASELINE CALIBRATION · ${sec}s · ${finishHint}`;
          alertColor = '#9b8aff';
        }
      } else {
        const sec = Math.ceil(Math.max(0, familiarTimeRemaining));
        alertValue = `GETTING FAMILIAR · ${moveHint} · ${sec}s (${finishHint})`;
        alertColor = '#7fe4ff';
      }
    } else if (this.transientAlertText) {
      alertValue = this.transientAlertText;
      alertColor = this.transientAlertColor;
    }

    this.applyAlertDisplay(alertValue, alertColor);
    this.syncInteractiveMenu(hudData);
    this.syncPauseNeuroPanel(hudData);
  }

  renderConsoleCanvas(data) {
    if (!this.consoleCanvasSurf) return;
    const key = [
      data.passed, data.hullStr, data.timeStr, data.points,
      data.level, data.maxLevel, data.pct, data.is2xMultiplier, data.isStream, data.eegLabel,
      data.attPct, data.relPct, data.loadPct, data.fatPct, data.distPct
    ].join('|');
    if (key === this.lastConsoleKey) return;
    this.lastConsoleKey = key;

    const { ctx, texture, width, height, attachTexture } = this.consoleCanvasSurf;
    attachTexture();
    ctx.clearRect(0, 0, width, height);

    // Outer translucent glass panel
    this.drawRoundRect(ctx, 6, 6, width - 12, height - 12, 22);
    ctx.fillStyle = 'rgba(6, 22, 44, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(85, 228, 255, 0.42)';
    ctx.stroke();

    // Row 1: Crisp Telemetry Columns
    ctx.textBaseline = 'middle';
    ctx.font = '700 28px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#edf8ff';
    ctx.textAlign = 'center';
    ctx.fillText(
      `DODGED: ${data.passed}     |     HULL: ${data.hullStr}     |     TIME: ${data.timeStr}     |     PTS: ${data.points}`,
      width / 2,
      50
    );

    // Subtle divider below stats
    ctx.strokeStyle = 'rgba(110, 185, 230, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(32, 82);
    ctx.lineTo(width - 32, 82);
    ctx.stroke();

    // Row 2: Level Pill + Progress Track + Flow Multiplier Pill
    this.drawRoundRect(ctx, 32, 96, 178, 42, 12);
    ctx.fillStyle = 'rgba(13, 56, 98, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(85, 214, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '800 20px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#8bebfc';
    ctx.textAlign = 'center';
    ctx.fillText(`LVL ${data.level}/${data.maxLevel || 24} · ${data.pct}%`, 121, 118);

    // Progress Track & Gradient Fill
    const trackX = 230;
    const trackY = 109;
    const trackW = 510;
    const trackH = 16;
    this.drawRoundRect(ctx, trackX, trackY, trackW, trackH, 8);
    ctx.fillStyle = 'rgba(13, 43, 69, 0.95)';
    ctx.fill();

    const fillW = Math.max(8, (Math.max(0, Math.min(100, data.progress)) / 100) * trackW);
    this.drawRoundRect(ctx, trackX, trackY, fillW, trackH, 8);
    ctx.fillStyle = data.is2xMultiplier ? '#4df8be' : '#3cd7ff';
    ctx.fill();

    // Flow Badge
    this.drawRoundRect(ctx, 760, 96, 232, 42, 12);
    ctx.fillStyle = data.is2xMultiplier ? 'rgba(12, 76, 58, 0.92)' : 'rgba(14, 38, 66, 0.85)';
    ctx.fill();
    ctx.strokeStyle = data.is2xMultiplier ? '#4df8be' : 'rgba(141, 184, 210, 0.45)';
    ctx.stroke();

    ctx.font = '800 19px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = data.is2xMultiplier ? '#72f7a9' : '#9dc9db';
    ctx.textAlign = 'center';
    ctx.fillText(data.is2xMultiplier ? '2.0x FLOW ACTIVE' : '1.0x STANDARD', 876, 118);

    // Row 3: Read-only In-VR EEG Status & Biomarker Telemetry Strip
    this.drawRoundRect(ctx, 32, 156, width - 64, 42, 10);
    ctx.fillStyle = 'rgba(4, 14, 28, 0.72)';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.font = '800 19px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = data.isStream ? '#4df8be' : '#7fe4ff';
    ctx.fillText(`● ${data.eegLabel}`, 52, 178);

    ctx.textAlign = 'right';
    ctx.font = '700 19px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#c4e3f6';
    ctx.fillText(
      `ATT ${data.attPct}%   ·   REL ${data.relPct}%   ·   LOAD ${data.loadPct}%   ·   FAT ${data.fatPct}%   ·   DIST ${data.distPct}%`,
      width - 52,
      178
    );

    texture.needsUpdate = true;
  }

  applyAlertDisplay(textValue, colorHex) {
    this.lastAlertString = textValue || '';
    const hasAlert = Boolean(textValue);

    if (this.alertPanelEl) {
      this.alertPanelEl.setAttribute('visible', hasAlert);
      if (hasAlert && !this.alertCanvasSurf) {
        this.alertPanelEl.setAttribute('material', 'color: #061b30; opacity: 0.84; shader: flat; transparent: true');
      }
    }
    if (this.alertTextEl && hasAlert) {
      this.alertTextEl.setAttribute('value', textValue);
      this.alertTextEl.setAttribute('color', colorHex || '#55ecff');
    }

    if (hasAlert && this.alertCanvasSurf) {
      const key = `${textValue}|${colorHex}`;
      if (key !== this.lastAlertKey) {
        this.lastAlertKey = key;
        const { ctx, texture, width, height, attachTexture } = this.alertCanvasSurf;
        attachTexture();
        ctx.clearRect(0, 0, width, height);
        this.drawRoundRect(ctx, 8, 8, width - 16, height - 16, 20);
        ctx.fillStyle = 'rgba(5, 22, 42, 0.90)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = colorHex || '#55ecff';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fontSize = textValue.length > 56 ? 24 : (textValue.length > 44 ? 27 : 30);
        ctx.font = `800 ${fontSize}px Inter, "Segoe UI", Arial, sans-serif`;
        ctx.fillStyle = colorHex || '#55ecff';
        ctx.fillText(textValue, width / 2, height / 2 + 1);
        texture.needsUpdate = true;
      }
    }
  }

  drawMenuButtonCard(el, title, subtitle, isSelected, accentHex = '#4df8be') {
    if (!el) return;
    el.setAttribute('data-label', subtitle ? `${title}: ${subtitle}` : title);

    let surf = this.menuCardSurfaces.get(el);
    if (!surf) {
      surf = this.createCanvasSurface(512, 144, el);
      if (surf) this.menuCardSurfaces.set(el, surf);
    }
    if (!surf) {
      el.setAttribute('material', 'color', isSelected ? '#124e73' : '#0b223b');
      return;
    }

    const { ctx, texture, width, height, attachTexture } = surf;
    attachTexture();
    ctx.clearRect(0, 0, width, height);

    this.drawRoundRect(ctx, 6, 6, width - 12, height - 12, 18);
    ctx.fillStyle = isSelected ? 'rgba(14, 62, 92, 0.96)' : 'rgba(9, 27, 49, 0.92)';
    ctx.fill();
    ctx.lineWidth = isSelected ? 5 : 2;
    ctx.strokeStyle = isSelected ? accentHex : 'rgba(110, 178, 220, 0.42)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2faff';
    ctx.font = '800 28px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, width / 2, subtitle ? 52 : height / 2);

    if (subtitle) {
      ctx.fillStyle = isSelected ? accentHex : '#95bdd6';
      ctx.font = '700 21px Inter, "Segoe UI", Arial, sans-serif';
      ctx.fillText(subtitle, width / 2, 102);
    }

    texture.needsUpdate = true;
  }

  syncInteractiveMenu(hudData) {
    if (!this.menuPanelEl) return;
    const showMenu = this.visible && hudData.state !== 'playing';
    this.menuPanelEl.setAttribute('visible', showMenu);
    if (!showMenu) return;

    const shipId = String(hudData.selectedShip || '1');
    const spaceId = String(hudData.selectedSpace || 'deep-cosmos');
    const petId = String(hudData.selectedPet || 'cat');
    const vrView = String(hudData.selectedVrView || 'first-person');
    const headTilt = !!hudData.headTiltAssist;
    const calibrationMode = String(hudData.calibrationMode || 'standard');
    const xrInputMode = String(hudData.xrInputActiveMode || 'controllers');

    const key = [hudData.state, shipId, spaceId, petId, vrView, headTilt, calibrationMode, xrInputMode, hudData.level, hudData.points].join('|');
    if (key === this.lastMenuKey) return;
    this.lastMenuKey = key;

    if (this.menuFooterEl) {
      this.menuFooterEl.setAttribute(
        'value',
        xrInputMode === 'hands'
          ? 'HAND GESTURES ACTIVE · PINCH TO SELECT · FLIGHT: R-PINCH+MOVE STEER · L-PINCH PAUSE'
          : 'POINT TRIGGER OR [A] LAUNCH · [B] CALIBRATION (READY) / PAUSE (FLIGHT) · [L] PRESETS'
      );
    }

    if (this.menuTitleEl) {
      const titles = {
        ready: 'MISSION SETUP · POINT CONTROLLER & PULL TRIGGER',
        paused: 'FLIGHT PAUSED · RESUME OR RESTART',
        breach: `HULL DEPLETED (LVL ${hudData.level || 1}/${hudData.maxLevel || 24}) · REPAIR OR RESTART`,
        completed: `MISSION ACCOMPLISHED! (ALL ${hudData.maxLevel || 24} SECTORS · ${hudData.points || 0} PTS)`,
        gameover: `MISSION COMPLETE (LVL ${hudData.level || 1} · ${hudData.points || 0} PTS)`
      };
      this.menuTitleEl.setAttribute('value', titles[hudData.state] || titles.ready);
    }

    this.drawMenuButtonCard(this.menuShipEls['1'], 'SHIP 1: AEGIS', 'TACTICAL SCOUT', shipId === '1', '#55ecff');
    this.drawMenuButtonCard(this.menuShipEls['2'], 'SHIP 2: VANGUARD', 'HEAVY CRUISER', shipId === '2', '#2de69c');
    this.drawMenuButtonCard(this.menuShipEls['3'], 'SHIP 3: SOLARIS', 'STEALTH PHANTOM', shipId === '3', '#ff77b4');

    this.drawMenuButtonCard(this.menuSpaceEls['deep-cosmos'], 'DEEP COSMOS', 'AZURE STARFIELD', spaceId === 'deep-cosmos', '#55ecff');
    this.drawMenuButtonCard(this.menuSpaceEls['crimson-nebula'], 'CRIMSON EXPANSE', 'SOLAR DUST', spaceId === 'crimson-nebula', '#ff7b54');
    this.drawMenuButtonCard(this.menuSpaceEls['amethyst-void'], 'AMETHYST VOID', 'VIOLET RINGS', spaceId === 'amethyst-void', '#c084fc');

    const petLabel = petId === 'drone' ? 'CYBER-DRONE' : (petId === 'none' ? 'NONE' : 'ASTRO-CAT');
    this.drawMenuButtonCard(this.menuPetEl, 'COMPANION', petLabel, petId !== 'none', '#55ecff');

    const viewLabel = vrView === 'third-person' ? '3RD-PERSON CHASE' : '1ST-PERSON COCKPIT';
    this.drawMenuButtonCard(this.menuViewEl, 'VR VIEW', viewLabel, true, '#4df8be');

    this.drawMenuButtonCard(this.menuTiltEl, 'HEAD-TILT STEER', headTilt ? 'ON (GENTLE)' : 'OFF (STICK)', headTilt, '#4df8be');

    const isEegCalib = calibrationMode === 'eeg';
    this.drawMenuButtonCard(
      this.menuCalibEl,
      'CALIBRATION MODE',
      isEegCalib ? 'EEG BASELINE (60 WINDOWS · [B])' : 'STANDARD WARMUP (TIMED · [B])',
      true,
      isEegCalib ? '#9b8aff' : '#55ecff'
    );

    let primaryLabel = '▶ BEGIN FLIGHT';
    let primarySub = 'OR PRESS [A]';
    let restartSub = 'RESET TO LVL 1';
    if (hudData.state === 'paused') {
      primaryLabel = '▶ RESUME FLIGHT';
      primarySub = 'KEEP PROGRESS · [A]';
    } else if (hudData.state === 'breach') {
      primaryLabel = '▶ CONTINUE MISSION';
      primarySub = 'REPAIR HULL & KEEP LVL';
    } else if (hudData.state === 'completed' || hudData.state === 'gameover') {
      primaryLabel = '▶ CONTINUE FLIGHT';
      primarySub = 'ENDLESS MODE · [A]';
    }
    this.drawMenuButtonCard(this.menuPrimaryEl, primaryLabel, primarySub, true, '#4df8be');
    this.drawMenuButtonCard(this.menuRestartEl, '↺ RESTART', restartSub, false, '#ffd166');
  }

  drawMiniChipCard(el, label, fillHex, borderHex, textHex, w = 160, h = 96) {
    if (!el) return;
    el.setAttribute('data-label', label);
    let surf = this.menuCardSurfaces.get(el);
    if (!surf) {
      surf = this.createCanvasSurface(w, h, el);
      if (surf) this.menuCardSurfaces.set(el, surf);
    }
    if (!surf) {
      el.setAttribute('material', 'color', fillHex);
      return;
    }
    const { ctx, texture, width, height, attachTexture } = surf;
    attachTexture();
    ctx.clearRect(0, 0, width, height);
    this.drawRoundRect(ctx, 4, 4, width - 8, height - 8, 16);
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = borderHex;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textHex;
    ctx.font = '800 30px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillText(label, width / 2, height / 2 + 1);
    texture.needsUpdate = true;
  }

  // Side-mounted compressed Judge Neuro-Simulation panel, visible strictly on Pause
  syncPauseNeuroPanel(hudData) {
    if (!this.neuroPanelEl) return;
    const showPanel = this.visible && hudData.state === 'paused';
    this.neuroPanelEl.setAttribute('visible', showPanel);
    if (this.neuroPanelEl.object3D) {
      this.neuroPanelEl.object3D.visible = showPanel;
    }
    if (!showPanel) return;

    const nv = hudData.neuroValues || {};
    const params = [
      { id: 'attention', label: 'ATTENTION', val: nv.attention ?? 0.70, color: '#55ecff', y: 0.20 },
      { id: 'relaxation', label: 'RELAXATION', val: nv.relaxation ?? 0.60, color: '#4df8be', y: 0.10 },
      { id: 'cognitiveLoad', label: 'COG. LOAD', val: nv.cognitiveLoad ?? 0.40, color: '#ffd166', y: 0.00 },
      { id: 'fatigue', label: 'FATIGUE', val: nv.fatigue ?? 0.15, color: '#ff6b6b', y: -0.10 },
      { id: 'distractionLevel', label: 'DISTRACTION', val: nv.distractionLevel ?? 0.30, color: '#c084fc', y: -0.20 }
    ];

    const key = params.map((p) => p.val.toFixed(2)).join('|');
    if (key !== this.lastNeuroKey) {
      this.lastNeuroKey = key;

      if (this.neuroBackdropSurf) {
        const { ctx, texture, width, height, attachTexture } = this.neuroBackdropSurf;
        attachTexture();
        ctx.clearRect(0, 0, width, height);

        this.drawRoundRect(ctx, 8, 8, width - 16, height - 16, 24);
        ctx.fillStyle = 'rgba(5, 20, 38, 0.94)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(85, 228, 255, 0.50)';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#8bebfc';
        ctx.font = '800 28px Inter, "Segoe UI", Arial, sans-serif';
        ctx.fillText('JUDGE NEURO-SIMULATION', width / 2, 48);

        ctx.fillStyle = '#7fa9c3';
        ctx.font = '600 18px Inter, "Segoe UI", Arial, sans-serif';
        ctx.fillText('PAUSED OVERRIDE · ADJUST & RESUME', width / 2, 80);

        for (const p of params) {
          const rowY = ((0.37 - p.y) / 0.74) * height;
          const barX = 36;
          const barW = 396;

          ctx.textAlign = 'left';
          ctx.fillStyle = '#eaf6ff';
          ctx.font = '700 22px Inter, "Segoe UI", Arial, sans-serif';
          ctx.fillText(p.label, barX, rowY - 18);

          ctx.textAlign = 'right';
          ctx.fillStyle = p.color;
          ctx.font = '800 22px Inter, "Segoe UI", Arial, sans-serif';
          ctx.fillText(p.val.toFixed(2), barX + barW, rowY - 18);

          this.drawRoundRect(ctx, barX, rowY + 4, barW, 14, 7);
          ctx.fillStyle = 'rgba(13, 43, 69, 0.95)';
          ctx.fill();

          const fillW = Math.max(8, Math.max(0, Math.min(1, p.val)) * barW);
          this.drawRoundRect(ctx, barX, rowY + 4, fillW, 14, 7);
          ctx.fillStyle = p.color;
          ctx.fill();
        }
        texture.needsUpdate = true;
      }
    }

    if (!this.neuroChipsDrawn) {
      this.neuroChipsDrawn = true;
      for (const btn of this.neuroStepButtons) {
        this.drawMiniChipCard(btn.decEl, '-0.1', '#13395e', '#55ecff', '#eaf6ff', 140, 104);
        this.drawMiniChipCard(btn.incEl, '+0.1', '#145b78', '#4df8be', '#eaf6ff', 140, 104);
      }
      this.drawMiniChipCard(this.neuroPresetEls.flow, 'FLOW 2X', '#0e4c3f', '#4df8be', '#eafff7', 216, 104);
      this.drawMiniChipCard(this.neuroPresetEls.adhd_inattention, 'LOW ATT', '#3a3014', '#ffd166', '#fff6dc', 216, 104);
      this.drawMiniChipCard(this.neuroPresetEls.distractor_storm, 'STORM', '#3c183c', '#c084fc', '#faebff', 216, 104);
      this.drawMiniChipCard(this.neuroPresetEls.reset, 'RESET', '#17344f', '#8bebfc', '#eaf6ff', 216, 104);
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

  // Translucent 360° 1st-person mist sphere surrounding head when Attention drops in NeuroEffectEngine
  setWindshieldFog(opacityInput) {
    const raw = Math.max(0, Math.min(1, Number(opacityInput) || 0));
    const vrOpacity = Number((raw * 0.56).toFixed(3));
    if (!this.windshieldFogEl) return;

    const show = this.visible && this.windshieldFogAllowed && vrOpacity > 0.01;
    this.windshieldFogEl.setAttribute('visible', show);
    if (this.windshieldFogEl.object3D) {
      this.windshieldFogEl.object3D.visible = show;
    }
    if (show) {
      this.windshieldFogEl.setAttribute('material', 'opacity', vrOpacity);
    } else {
      this.windshieldFogEl.setAttribute('material', 'opacity', 0);
    }
  }

  // Peripheral edge bars are permanently removed in all VR modes
  setPeripheralGlow(_opacityInput) {
    for (const bar of [this.peripheralLeftEl, this.peripheralRightEl]) {
      if (!bar) continue;
      bar.setAttribute('visible', false);
      bar.setAttribute('material', 'opacity', 0);
    }
  }

  destroy() {
    clearTimeout(this.alertTimeout);
    if (this.consoleCanvasSurf && this.consoleCanvasSurf.texture) this.consoleCanvasSurf.texture.dispose();
    if (this.alertCanvasSurf && this.alertCanvasSurf.texture) this.alertCanvasSurf.texture.dispose();
    if (this.neuroBackdropSurf && this.neuroBackdropSurf.texture) this.neuroBackdropSurf.texture.dispose();
    for (const surf of this.menuCardSurfaces.values()) {
      if (surf && surf.texture) surf.texture.dispose();
    }
    this.menuCardSurfaces.clear();
  }
}

window.VRCockpitHUD = VRCockpitHUD;
