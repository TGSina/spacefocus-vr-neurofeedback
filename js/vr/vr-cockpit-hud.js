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
    this.menuMainMenuEl = document.getElementById('vr-menu-mainmenu');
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

    this.neuroTabEl = document.getElementById('vr-neuro-tab');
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
    this.lastNeuroTabKey = '';
    this.neuroChipsDrawn = false;
    this.paramHistory = [];
    this.lastHistorySampleMs = 0;
    this.consoleCanvasSurf = this.createCanvasSurface(1024, 224, this.consolePanelEl);
    this.alertCanvasSurf = this.createCanvasSurface(1024, 112, this.alertPanelEl);
    this.neuroTabSurf = this.createCanvasSurface(512, 122, this.neuroTabEl);
    this.neuroBackdropSurf = this.createCanvasSurface(720, 940, this.neuroBackdropEl);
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
      if (this.neuroTabEl) {
        this.neuroTabEl.setAttribute('visible', false);
        if (this.neuroTabEl.object3D) this.neuroTabEl.object3D.visible = false;
      }
      if (this.neuroPanelEl) {
        this.neuroPanelEl.setAttribute('visible', false);
        if (this.neuroPanelEl.object3D) this.neuroPanelEl.object3D.visible = false;
      }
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
        ? 'PAUSED · PINCH RESUME, RESTART OR FIRST PAGE'
        : 'FLIGHT PAUSED · [A] RESUME  |  [R-GRIP] RESTART  |  MENU';
      alertColor = '#ffd166';
    } else if (state === 'breach') {
      alertValue = isHands
        ? `HULL DEPLETED (LVL ${level}/${maxLevel}) · CONTINUE, RESTART OR MENU`
        : `HULL DEPLETED (LVL ${level}/${maxLevel}) · [A] CONTINUE  |  RESTART  |  MENU`;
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
    this.recordParamHistory(hudData.neuroValues);
    this.syncInteractiveMenu(hudData);
    this.syncPauseNeuroPanel(hudData);
  }

  recordParamHistory(neuroValues) {
    if (!neuroValues) return;
    const now = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const last = this.paramHistory[this.paramHistory.length - 1];
    const att = Number(neuroValues.attention ?? 0.70);
    const rel = Number(neuroValues.relaxation ?? 0.60);
    const load = Number(neuroValues.cognitiveLoad ?? 0.40);
    const fat = Number(neuroValues.fatigue ?? 0.15);
    const changed = !last ||
      Math.abs(last.attention - att) > 0.005 ||
      Math.abs(last.cognitiveLoad - load) > 0.005 ||
      Math.abs(last.relaxation - rel) > 0.005 ||
      Math.abs(last.fatigue - fat) > 0.005;
    if (changed || (now - this.lastHistorySampleMs) >= 250) {
      this.lastHistorySampleMs = now;
      this.paramHistory.push({ t: now, attention: att, relaxation: rel, cognitiveLoad: load, fatigue: fat });
      if (this.paramHistory.length > 60) {
        this.paramHistory.shift();
      }
    }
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
    const isEmotiv = Boolean(hudData.eegCalibration && hudData.eegCalibration.device === 'emotiv' && hudData.eegCalibration.active);

    const key = [hudData.state, shipId, spaceId, petId, vrView, headTilt, calibrationMode, xrInputMode, isEmotiv, hudData.level, hudData.points].join('|');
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
      isEegCalib
        ? (isEmotiv ? 'EMOTIV BASELINE (20s · [B])' : 'EEG BASELINE (60 WINDOWS · [B])')
        : 'STANDARD WARMUP (TIMED · [B])',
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
    const showGoMenu = hudData.state !== 'ready';
    if (this.menuMainMenuEl) {
      this.menuMainMenuEl.setAttribute('visible', showGoMenu);
      if (this.menuMainMenuEl.object3D) {
        this.menuMainMenuEl.object3D.visible = showGoMenu;
      }
      if (showGoMenu) {
        this.drawMenuButtonCard(this.menuMainMenuEl, '⌂ FIRST PAGE', 'KEEP EEG LIVE', false, '#55ecff');
      }
    }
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

  renderNeuroTab(showTab, isExpanded, hudData) {
    if (!this.neuroTabEl) return;
    this.neuroTabEl.setAttribute('visible', showTab);
    if (this.neuroTabEl.object3D) {
      this.neuroTabEl.object3D.visible = showTab;
    }
    if (!showTab) return;

    const tel = hudData.eegTelemetry || {};
    const nv = hudData.neuroValues || {};
    const attPct = Math.round((nv.attention ?? 0.70) * 100);
    const loadPct = Math.round((nv.cognitiveLoad ?? 0.40) * 100);
    const isMuse = tel.device === 'muse2' && tel.active;
    const isEmotiv = tel.device === 'emotiv' && tel.active;
    const dotColor = isMuse || isEmotiv ? '#4df8be' : '#7fe4ff';
    const srcLabel = isMuse
      ? (tel.ready ? 'MUSE 2 LIVE' : `MUSE ${tel.baselineWindows || 0}/${tel.baselineTarget || 60}`)
      : (isEmotiv
        ? (tel.status === 'calibrating' ? `EMOTIV CAL ${tel.calProgress || 0}%` : 'EMOTIV LIVE')
        : 'SIMULATOR');
    const title = isExpanded ? '▾ HIDE NEURO & EEG' : '▸ NEURO & LIVE EEG';
    const sub = isExpanded
      ? `${srcLabel} · OPEN`
      : `${srcLabel} · A:${attPct}% L:${loadPct}%`;
    this.neuroTabEl.setAttribute('data-label', `${title} (${sub})`);

    if (!this.neuroTabSurf) return;
    const key = `${isExpanded}|${srcLabel}|${attPct}|${loadPct}`;
    if (key === this.lastNeuroTabKey) return;
    this.lastNeuroTabKey = key;

    const { ctx, texture, width, height, attachTexture } = this.neuroTabSurf;
    attachTexture();
    ctx.clearRect(0, 0, width, height);
    this.drawRoundRect(ctx, 6, 6, width - 12, height - 12, 20);
    ctx.fillStyle = isExpanded ? 'rgba(11, 48, 76, 0.95)' : 'rgba(6, 24, 44, 0.90)';
    ctx.fill();
    ctx.lineWidth = isExpanded ? 4 : 3;
    ctx.strokeStyle = isExpanded ? '#4df8be' : 'rgba(85, 228, 255, 0.72)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '800 28px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, width / 2, 42);

    ctx.fillStyle = dotColor;
    ctx.font = '700 20px Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillText(`● ${sub}`, width / 2, 84);
    texture.needsUpdate = true;
  }

  renderLiveEegStreamBox(ctx, width, height, tel, nv) {
    const bx = 28;
    const by = 720;
    const bw = width - 56;
    const bh = 196;
    this.drawRoundRect(ctx, bx, by, bw, bh, 14);
    ctx.fillStyle = 'rgba(3, 12, 26, 0.90)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(85, 228, 255, 0.34)';
    ctx.stroke();

    const isMuse = tel.device === 'muse2' && tel.active;
    const isEmotiv = tel.device === 'emotiv' && tel.active;
    const hasMuseWave = isMuse && Array.isArray(tel.waveform) && tel.waveform.length >= 2;

    ctx.textBaseline = 'middle';
    ctx.font = '700 16px Inter, "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = (isMuse || isEmotiv) ? '#4df8be' : '#7fe4ff';
    const leftTitle = hasMuseWave
      ? 'LIVE MUSE 2 WAVEFORM (5s · µV)'
      : (isEmotiv ? 'EMOTIV LIVE TRACE & DIAGNOSTICS' : (isMuse ? 'MUSE 2 STREAM (AWAITING WAVE)' : 'REAL-TIME PARAMETER TRACE (SIM)'));
    ctx.fillText(leftTitle, bx + 14, by + 20);

    ctx.textAlign = 'right';
    ctx.font = '600 14px Inter, "Segoe UI", Arial, sans-serif';
    if (isMuse && tel.quality) {
      const qTxt = Object.entries(tel.quality)
        .map(([ch, fl]) => `${ch}:${fl === 'PASS' ? 'OK' : fl === 'CALIBRATING' ? 'CAL' : 'CHK'}`)
        .join(' ');
      ctx.fillStyle = tel.contactHint ? '#ffd166' : '#8bebfc';
      ctx.fillText(qTxt, bx + bw - 14, by + 20);
    } else if (isEmotiv) {
      const hz = Number(tel.packetRateHz || 0).toFixed(1);
      const pz = typeof tel.pzAlpha === 'number' ? tel.pzAlpha.toFixed(2) : '—';
      const art = tel.pzFrozen ? (tel.pzArtifact || 'PZ FRZ') : (tel.artifact || 'CLEAN');
      ctx.fillStyle = tel.pzFrozen ? '#ffd166' : '#8bebfc';
      ctx.fillText(`${art} · ${tel.baselineSource || 'NONE'} · ${hz}Hz · α:${pz}`, bx + bw - 14, by + 20);
    } else {
      ctx.fillStyle = '#7fa9c3';
      ctx.fillText('ATT · REL · LOAD · FAT', bx + bw - 14, by + 20);
    }

    const px = bx + 12;
    const py = by + 38;
    const pw = bw - 24;
    const ph = bh - 48;

    if (hasMuseWave) {
      const rows = tel.waveform;
      const channels = Array.isArray(tel.channels) && tel.channels.length ? tel.channels : ['TP9', 'AF7', 'AF8', 'TP10'];
      const colors = ['#7bd8ff', '#64ecc4', '#ffcf70', '#e3a9ff'];
      const latest = rows[rows.length - 1][0];
      const bandH = ph / channels.length;

      channels.forEach((ch, idx) => {
        const vals = rows.map((r) => r[idx + 1]).filter(Number.isFinite);
        const top = py + bandH * idx;
        if (!vals.length) return;
        const low = Math.min(...vals);
        const high = Math.max(...vals);
        ctx.strokeStyle = 'rgba(110, 178, 220, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, top + bandH / 2);
        ctx.lineTo(px + pw, top + bandH / 2);
        ctx.stroke();

        ctx.strokeStyle = colors[idx % colors.length];
        ctx.fillStyle = colors[idx % colors.length];
        ctx.lineWidth = 2;
        ctx.beginPath();
        let connected = false;
        let prevStamp = null;
        for (const r of rows) {
          const stamp = r[0];
          const v = r[idx + 1];
          const x = px + pw * (1 - (latest - stamp) / 5);
          if (!Number.isFinite(v) || x < px) {
            connected = false;
            continue;
          }
          const y = top + bandH - 3 - ((v - low) / Math.max(high - low, 1)) * (bandH - 12);
          if (connected && stamp > prevStamp && (stamp - prevStamp) < 0.12) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
          prevStamp = stamp;
          connected = true;
        }
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.font = '700 12px Inter, "Segoe UI", Arial, sans-serif';
        ctx.fillText(`${ch} ${Math.round(low)}..${Math.round(high)}µV`, px + 4, top + 9);
      });
      return;
    }

    // Fallback / Emotiv / Sim: live scrolling 4-parameter trend chart
    for (const frac of [0, 0.5, 1]) {
      const gy = py + 8 + (1 - frac) * (ph - 16);
      ctx.strokeStyle = 'rgba(110, 178, 220, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, gy);
      ctx.lineTo(px + pw, gy);
      ctx.stroke();
    }

    const hist = this.paramHistory.length ? this.paramHistory : [{
      attention: nv.attention ?? 0.70,
      relaxation: nv.relaxation ?? 0.60,
      cognitiveLoad: nv.cognitiveLoad ?? 0.40,
      fatigue: nv.fatigue ?? 0.15
    }];
    const series = [
      { key: 'attention', color: '#55ecff', label: 'ATT' },
      { key: 'relaxation', color: '#4df8be', label: 'REL' },
      { key: 'cognitiveLoad', color: '#ffd166', label: 'LOAD' },
      { key: 'fatigue', color: '#ff6b6b', label: 'FAT' }
    ];
    for (const s of series) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        const x = hist.length === 1 ? px + pw / 2 : px + (idx / (hist.length - 1)) * pw;
        const y = py + 8 + (1 - Math.max(0, Math.min(1, pt[s.key] ?? 0))) * (ph - 16);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.font = '700 13px Inter, "Segoe UI", Arial, sans-serif';
    series.forEach((s, idx) => {
      ctx.fillStyle = s.color;
      ctx.fillText(s.label, px + 8 + idx * 62, py + ph - 6);
    });
  }

  // Side-mounted expandable Judge Neuro-Simulation & Live EEG Stream Panel
  // Controlled by first-page #toggle-vr-neuro-panel (default ON), collapsed to #vr-neuro-tab during flight, auto-open on Pause.
  syncPauseNeuroPanel(hudData) {
    const enabled = hudData.showVrNeuroPanel !== false;
    const showTab = this.visible && enabled;
    const isExpanded = hudData.vrNeuroPanelExpanded !== undefined
      ? !!hudData.vrNeuroPanelExpanded
      : (hudData.state === 'paused');
    const showPanel = showTab && isExpanded;

    this.renderNeuroTab(showTab, isExpanded, hudData);

    if (!this.neuroPanelEl) return;
    this.neuroPanelEl.setAttribute('visible', showPanel);
    if (this.neuroPanelEl.object3D) {
      this.neuroPanelEl.object3D.visible = showPanel;
    }
    if (!showPanel) return;

    const nv = hudData.neuroValues || {};
    const tel = hudData.eegTelemetry || {};
    const isMuseLive = tel.device === 'muse2' && tel.active;
    const isEmotivLive = tel.device === 'emotiv' && tel.active;
    const params = [
      { id: 'attention', label: isMuseLive ? 'ATTENTION [EEG]' : 'ATTENTION', val: nv.attention ?? 0.70, color: '#55ecff', y: 0.25 },
      { id: 'relaxation', label: 'RELAXATION', val: nv.relaxation ?? 0.60, color: '#4df8be', y: 0.16 },
      { id: 'cognitiveLoad', label: isMuseLive ? 'COG. LOAD [EEG]' : 'COG. LOAD', val: nv.cognitiveLoad ?? 0.40, color: '#ffd166', y: 0.07 },
      { id: 'fatigue', label: 'FATIGUE', val: nv.fatigue ?? 0.15, color: '#ff6b6b', y: -0.02 },
      { id: 'distractionLevel', label: 'DISTRACTION', val: nv.distractionLevel ?? 0.30, color: '#c084fc', y: -0.11 }
    ];

    const lastWaveStamp = (Array.isArray(tel.waveform) && tel.waveform.length)
      ? tel.waveform[tel.waveform.length - 1][0]
      : 0;
    const key = [
      ...params.map((p) => p.val.toFixed(2)),
      tel.device || 'sim',
      tel.status || '',
      tel.baselineWindows || 0,
      tel.calProgress || 0,
      tel.artifact || '',
      tel.pzFrozen ? 1 : 0,
      Number(tel.packetRateHz || 0).toFixed(1),
      String(lastWaveStamp),
      this.paramHistory.length,
      Math.floor(this.lastHistorySampleMs / 250)
    ].join('|');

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
        ctx.strokeStyle = 'rgba(85, 228, 255, 0.52)';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#8bebfc';
        ctx.font = '800 28px Inter, "Segoe UI", Arial, sans-serif';
        ctx.fillText('NEURO JUDGE & LIVE EEG', width / 2, 46);

        const modeSub = isMuseLive
          ? (tel.ready ? '● MUSE 2 LIVE · ATTENTION & LOAD LOCKED' : `● MUSE 2 CALIBRATING ${tel.baselineWindows || 0}/${tel.baselineTarget || 60}`)
          : (isEmotivLive
            ? `● EMOTIV ${String(tel.status || 'LIVE').toUpperCase()} · ${tel.baselineSource || 'NONE'}`
            : (hudData.state === 'paused' ? '● SIMULATOR · PAUSED OVERRIDE' : '● SIMULATOR · REAL-TIME VIEW'));
        ctx.fillStyle = (isMuseLive || isEmotivLive) ? '#4df8be' : '#7fa9c3';
        ctx.font = '700 17px Inter, "Segoe UI", Arial, sans-serif';
        ctx.fillText(modeSub, width / 2, 82);

        for (const p of params) {
          const rowY = ((0.47 - p.y) / 0.94) * height;
          const barX = 36;
          const barW = 396;

          ctx.textAlign = 'left';
          ctx.fillStyle = '#eaf6ff';
          ctx.font = '700 21px Inter, "Segoe UI", Arial, sans-serif';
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

        this.renderLiveEegStreamBox(ctx, width, height, tel, nv);
        texture.needsUpdate = true;
      }
    }

    if (!this.neuroChipsDrawn) {
      this.neuroChipsDrawn = true;
      for (const btn of this.neuroStepButtons) {
        this.drawMiniChipCard(btn.decEl, '-0.1', '#13395e', '#55ecff', '#eaf6ff', 140, 96);
        this.drawMiniChipCard(btn.incEl, '+0.1', '#145b78', '#4df8be', '#eaf6ff', 140, 96);
      }
      this.drawMiniChipCard(this.neuroPresetEls.flow, 'FLOW 2X', '#0e4c3f', '#4df8be', '#eafff7', 216, 96);
      this.drawMiniChipCard(this.neuroPresetEls.adhd_inattention, 'LOW ATT', '#3a3014', '#ffd166', '#fff6dc', 216, 96);
      this.drawMiniChipCard(this.neuroPresetEls.distractor_storm, 'STORM', '#3c183c', '#c084fc', '#faebff', 216, 96);
      this.drawMiniChipCard(this.neuroPresetEls.reset, 'RESET', '#17344f', '#8bebfc', '#eaf6ff', 216, 96);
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
    if (this.neuroTabSurf && this.neuroTabSurf.texture) this.neuroTabSurf.texture.dispose();
    if (this.neuroBackdropSurf && this.neuroBackdropSurf.texture) this.neuroBackdropSurf.texture.dispose();
    for (const surf of this.menuCardSurfaces.values()) {
      if (surf && surf.texture) surf.texture.dispose();
    }
    this.menuCardSurfaces.clear();
  }
}

window.VRCockpitHUD = VRCockpitHUD;
