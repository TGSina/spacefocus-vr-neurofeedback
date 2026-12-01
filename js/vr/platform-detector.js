/* Stage 4 / Quest 3 Initialization: Platform & WebXR Capability Detector
 * Classifies runtime target into:
 *   - 'quest3'         : Meta Quest Browser (OculusBrowser / Quest UA)
 *   - 'android-mobile' : Android mobile browser (Chrome / Firefox on phone/tablet)
 *   - 'desktop'        : Standard desktop browser
 *
 * Strictly checks Quest/OculusBrowser BEFORE generic /Android/i because Quest OS
 * embeds "Android" in its User-Agent string. Also tracks live enter-vr / exit-vr state. */
class PlatformProfile {
  constructor(sceneEl = null, callbacks = {}) {
    this.sceneEl = sceneEl;
    this.callbacks = callbacks;
    this.mode = this.detectMode();
    this.supportsWebXR = false;
    this.isXRActive = false;

    this.onEnterVR = () => {
      this.isXRActive = true;
      this.syncBodyClasses();
      if (typeof this.callbacks.onEnterVR === 'function') {
        this.callbacks.onEnterVR();
      }
    };

    this.onExitVR = () => {
      this.isXRActive = false;
      this.syncBodyClasses();
      if (typeof this.callbacks.onExitVR === 'function') {
        this.callbacks.onExitVR();
      }
    };

    if (this.sceneEl && typeof this.sceneEl.addEventListener === 'function') {
      this.sceneEl.addEventListener('enter-vr', this.onEnterVR);
      this.sceneEl.addEventListener('exit-vr', this.onExitVR);
    }

    this.syncBodyClasses();
    this.probeWebXRSupport();
  }

  detectMode() {
    if (typeof navigator === 'undefined') return 'desktop';
    const ua = navigator.userAgent || '';
    const uaDataPlatform = navigator.userAgentData && navigator.userAgentData.platform;

    // Must check OculusBrowser / Quest BEFORE generic Android
    if (/OculusBrowser|Quest/i.test(ua)) {
      return 'quest3';
    }
    if (/Android/i.test(ua) || uaDataPlatform === 'Android') {
      return 'android-mobile';
    }
    return 'desktop';
  }

  isQuest3() {
    return this.mode === 'quest3';
  }

  isAndroidMobile() {
    return this.mode === 'android-mobile';
  }

  isDesktop() {
    return this.mode === 'desktop';
  }

  async probeWebXRSupport() {
    if (typeof navigator !== 'undefined' && navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      try {
        this.supportsWebXR = await navigator.xr.isSessionSupported('immersive-vr');
      } catch (_) {
        this.supportsWebXR = false;
      }
    } else {
      this.supportsWebXR = false;
    }
    this.syncBodyClasses();
    return this.supportsWebXR;
  }

  syncBodyClasses() {
    if (typeof document === 'undefined' || !document.body || !document.body.classList) return;
    document.body.classList.toggle('platform-quest3', this.mode === 'quest3');
    document.body.classList.toggle('platform-android-mobile', this.mode === 'android-mobile');
    document.body.classList.toggle('platform-desktop', this.mode === 'desktop');
    document.body.classList.toggle('xr-active', !!this.isXRActive);
    document.body.classList.toggle('xr-supported', !!this.supportsWebXR);
  }

  destroy() {
    if (this.sceneEl && typeof this.sceneEl.removeEventListener === 'function') {
      this.sceneEl.removeEventListener('enter-vr', this.onEnterVR);
      this.sceneEl.removeEventListener('exit-vr', this.onExitVR);
    }
  }
}

window.PlatformProfile = PlatformProfile;
