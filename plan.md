# Space Focus — Multi-Step Shipping Roadmap (Android Mobile $\rightarrow$ Meta Quest 3 True-VR $\rightarrow$ Full 360° EEG Workflow)

This roadmap guides step-by-step development from the current Desktop/initial Android prototype toward a polished **Android Mobile** version, a minimal usable **Meta Quest 3 True-VR** version, a **True 360° Starfield & Narrow Flight Corridor** experience (shared by Quest 3 VR and Android), and finally **full Meta Quest 3 Touch Plus controllers & end-to-end EEG Neurofeedback integration**.

---

## 0. Non-Negotiable Architecture Rules & Branching Workflow

### Strict Zero-Regression Rule on EEG & Neurofeedback Logic
* **Do NOT modify `js/neuro/` during UI/UX, Android, or Quest 3-only VR phases:**
  * [js/neuro/signal-acquisition.js](js/neuro/signal-acquisition.js)
  * [js/neuro/neuro-effects.js](js/neuro/neuro-effects.js)
  * [js/neuro/neuro-panel.js](js/neuro/neuro-panel.js)
  * [js/neuro/live-eeg.js](js/neuro/live-eeg.js) *(added on `quest3-muse2` for Muse 2 live polling)*
  * [js/neuro/neurofeedback.js](js/neuro/neurofeedback.js)
* All 3D, VR, and UI layers must continue reading normalized `NeuroDirectives` (`flight`, `visuals`, `progression`, `obstacles`, `distractors`, `triggerSafeDock`) and reporting game events back via `neuro.registerCollision()`, `neuro.recoverFromSafeDock()`, and `neuro.stepImpulseControl()`.
* **Mandatory check on VR-only branches:** `git diff master -- js/neuro/` stays empty on `quest3-compatible-true-vr` (while `quest3-muse2` intentionally integrates `eeg-muse2` changes into `js/neuro/`), and all tests in [tools/test_improvements.js](tools/test_improvements.js) must pass 100%.

### Hybrid Branching + Single Runtime Detector Strategy
Because GitHub Pages deploys **one branch per URL** and Meta Quest 3's browser (`OculusBrowser`) also includes `Android` in its User-Agent string:
1. **Runtime:** A single shared detector (`PlatformProfile`) classifies the active device cleanly at runtime into `'desktop'`, `'android-mobile'`, or `'quest3'`, plus tracks live `isXRActive` (`enter-vr` / `exit-vr`).
2. **Git Branches:**
   * **`android-mobile-compatible`**: Stabilize Milestone 1 (Android UI/UX fixes) first so the live GitHub Pages phone demo is rock-solid.
   * **`quest3-compatible-true-vr`** (branched on top of `android-mobile-compatible`): Implement Milestones 2, 3, and 4 safely without destabilizing the phone demo, then fast-forward merge back into `android-mobile-compatible` and `master`.
   * **Parallel EEG Branch** (branched from `master`): Modifies only `js/neuro/`, guaranteeing trivial conflict-free merging with `quest3-compatible-true-vr`.

---

## Milestone 1: Minimal Usable Android Mobile Version (`android-mobile-compatible`) — **[COMPLETED BASELINE · PARKED]**

> **Status (`0f6efcb`):** Solid baseline reached and verified cleanly (`node tools/test_improvements.js`: 11/11 suites passing). Further non-critical Android mobile UX polish is intentionally parked so priority shifts to **Meta Quest 3 True-VR** on `quest3-compatible-true-vr`.

**Goal:** Resolve every visual/touch layout issue observed in the initial Android Chrome/Firefox screenshots so vertical (Portrait) and horizontal (Landscape) mobile gameplay is clean, unobstructed, and responsive.

### Issues Identified in Mobile Screenshots & Exact Fixes

| # | Observed Bug in Screenshots | Root Cause | Exact Fix | Target Files |
|---|---|---|---|---|
| 1 | **`#neuro-panel` covers the Touch D-Pad `▶` (Right) button** | In portrait `@media (max-width: 670px)`, `#neuro-panel` (`width: min(290px, ...)` at `bottom: 82px; right: 8px`) extends horizontally over the bottom-left D-Pad area. | On `body.android-device`, dock the collapsed `#neuro-panel` header safely above the D-Pad (`bottom: 205px` in portrait or compact pill on top-right below `#hud`) and constrain open height so `#touch-dpad` (`▲ ◀ ▶ ▼`) and `#android-pause-btn` are 100% uncovered at all times. | [style.css](style.css) |
| 2 | **White `VR` button collides directly behind `⏸ PAUSE`** | [index.html](index.html) uses deprecated `vr-mode-ui="enabled: false"`, which A-Frame 1.8.0 ignores (`xr-mode-ui` replaced `vr-mode-ui`), causing A-Frame's default VR button to render at bottom-right. | Update `<a-scene>` to `xr-mode-ui="enabled: false"` by default (and hide `.a-enter-vr` / `.a-enter-ar` on `body.android-device` unless Quest/XR mode is explicitly active). | [index.html](index.html), [style.css](style.css) |
| 3 | **`#shield-wave-banner` overlaps `#hud` stats & progression bar** | Wrapped stats + progression rows push `#hud` down to `~210px` on portrait phones while banners sit hardcoded at `top: 110–130px`. | Redesign mobile portrait `#hud` into a compact 4-column slim bar (`< 115px` total height) and move mobile banners (`familiar-banner`, `safe-dock-banner`, `shield-wave-banner`, `upgrade-toast-banner`) cleanly below `#hud` (e.g., `top: 155px+` / compact padding). | [style.css](style.css) |
| 4 | **3D `#shield-wave` looks like a flat cyan floor disc cutting space** | `<a-ring rotation="-90 0 0">` expands flat on the XZ plane at `y = 0`, appearing as a giant teal ground plane with a black hole in 3rd-person view. | Replace flat XZ disc scaling with a forward-oriented vertical shockwave torus/ring + soft translucent pulse sphere (`rotation="0 0 0"` expanding forward along `-Z` with fade-out) so it reads cleanly as an energy wave in both 3rd-person and 1st-person views. | [index.html](index.html), [js/vr/cockpit-fx.js](js/vr/cockpit-fx.js) |

### Milestone 1 Tests & Checks
* **Automated Node Suite:** `node tools/test_improvements.js` — add assertions verifying `#shield-wave` forward Z-wave scaling and zero JS errors.
* **DOM Layout / Non-Overlap Check:** Verify computed positions at `390×844` (Portrait) and `844×390` (Landscape) confirm zero bounding-box intersection between `#touch-dpad`, `#neuro-panel`, `#android-pause-btn`, and `#hud` vs. banners.
* **Neuro Isolation Check:** `git diff master -- js/neuro/` returns empty.
* **Device Check:** Push to `android-mobile-compatible` and verify on Android Chrome & Android Firefox via GitHub Pages (`https://tgsina.github.io/spacefocus-vr-neurofeedback/`).

---

## Milestone 2: Minimal Usable Meta Quest 3 Version (`quest3-compatible-true-vr`) — **[COMPLETED]**

**Goal:** Branch `quest3-compatible-true-vr` from `android-mobile-compatible` and specialize the A-Frame WebXR scene for **Meta Quest 3 (`OculusBrowser`)**, detecting the headset, enabling `ENTER VR`, transitioning into a 1st-person cockpit on `enter-vr`, supporting Quest 3 Touch Plus controllers, and rendering core HUD + bio-feedback visuals inside stereo eyes.

### Completed Implementation Steps
- [x] **Platform & WebXR Capability Detector ([js/vr/platform-detector.js](js/vr/platform-detector.js)):** Classifies `'quest3'` (`/OculusBrowser|Quest/i` checked before `/Android/i`), `'android-mobile'`, and `'desktop'`, tracks `enter-vr` / `exit-vr` (`isXRActive`), probes `immersive-vr`, and prevents mobile phone Touch D-Pad UI from appearing in Quest Browser.
- [x] **Meta Quest 3 Scene Specialization ([index.html](index.html)):** Enabled `xr-mode-ui="enabled: true"`, configured `webxr="referenceSpaceType: local; optionalFeatures: local-floor"` for seated cockpit eye level, and mounted `#left-hand` / `#right-hand` `oculus-touch-controls` entities inside `#camera-rig`.
- [x] **1st-Person Cockpit Camera & Touch Plus Controller Input ([js/vr/ship.js](js/vr/ship.js), [js/vr/xr-input.js](js/vr/xr-input.js), [js/game/game.js](js/game/game.js)):** Added `setVRMode()` (`enter-vr` cockpit alignment `(shipX, shipY + 0.52, shipZ - 0.15)` with `look-controls="enabled: true"` and clean `exit-vr` restoration), `setAnalogInput(ax, ay)` thumbstick steering (deadzone `0.15`, inverted Y, anti-idling compatible), `A`/`Trigger` (Start/Resume/Skip Warmup), `B`/`Y` (Pause/Continue), `X` (Restart when paused/gameover), and collision/Shield Wave WebXR haptic pulses (`TEST 12` passing).
- [x] **Minimal Diegetic 3D Cockpit HUD, 3D Bio-Visors & VR Pet Placement ([js/vr/vr-cockpit-hud.js](js/vr/vr-cockpit-hud.js), [js/vr/cockpit-fx.js](js/vr/cockpit-fx.js), [index.html](index.html)):**
   * Mounted `#vr-cockpit-hud` lower angled dash console inside `#ship` (visible strictly during `isXRActive`), displaying Dodged, Hull, Time, Points, Level + 3D progress bar, `2.0x FLOW`, and upper canopy alert strip (Warmup, Safe Dock, Shield Wave, Upgrades, Ready/Paused/GameOver).
   * Added translucent 3D `#vr-windshield-fog` (`cockpitFogOpacity`) and outer `#vr-peripheral-left`/`#vr-peripheral-right` visor glow strips (`noiseOpacity`) with zero changes to `js/neuro/`.
   * Tucked Astro-Cat / Cyber-Drone cleanly onto the right co-pilot dash (`z = -1.02`, scale `0.28`) inside VR and restored 3rd-person position on `exit-vr` (`TEST 13` passing).

### Milestone 2 Tests & Checks
* **Automated Node Suite:** Mock `OculusBrowser` UA vs Android Phone UA vs Desktop UA in `tools/test_improvements.js`:
  * Confirm `Quest` UA sets `mode === 'quest3'` and keeps `#android-controls` hidden.
  * Simulate `'enter-vr'` and `'exit-vr'` events; confirm camera rig switches cleanly between cockpit (`isXRActive === true`) and chase (`0 0 14`), `vrCockpitHud` updates text/bars, and 3D windshield fog matches `cockpitFogOpacity`.
* **Neuro Isolation Check:** `git diff master -- js/neuro/` remains empty.
* **Headset Check:** Open GitHub Pages link on Meta Quest 3 Browser, tap `ENTER VR`, verify stereoscopic depth clarity, HUD readability inside headset, and clean return on `exit-vr`.
* **Milestone 2.5 (Implemented before Milestone 3):** Added **Pre-Flight VR Camera View Selector** (`#vr-view-selector`: **1st-Person Pilot Cockpit** default vs. **3rd-Person Chase View**), redesigned the 1st-person view into a **Frameless Minimalist Open-Sky View** (`#vr-pilot-cockpit`: perimeter window frames removed cleanly, faint crystal glass, low-slung steering yoke & micro-buttons matched to Ship `1/2/3` palette only, outer hull strictly hidden during 1st-person VR, companion seated inside at `(0.48, 0.24, -0.82)`), moved `#vr-cockpit-hud` onto `#camera-rig`, added explicit `#preflight-vr-btn` / `#vr-enter-btn` WebXR buttons, normalized `.a-enter-vr-button`, and minimized `#neuro-panel` by default.

---

## Milestone 3: True 360° Cosmic Starfield, 360° Surround Distractors, Expanded VR Playable Bounds & Guided Narrow VR Flight Corridor (Quest 3 + Android) — ✅ Implemented on `quest3-compatible-true-vr`

**Goal:** Upgrade the 3D space environment from a flat forward-facing backdrop into a **true 360° spherical cosmos & 360° non-playable distractor surround** surrounding the pilot in all directions—paired with an **expanded Meta Quest 3 VR playable maneuver area**, **crisp narrow guided corridor rails**, and comfortable cockpit framing for zero motion sickness in Quest 3 and Android browsers.

### Implementation Steps
1. **360° Spherical Starfield & Surround Celestial Bodies (`js/vr/environment.js`):**
   * Replace front-only box distribution (`z ∈ [-210, -20]`) with **full spherical 360° star shell layers** surrounding the camera (`r ∈ [45, 220]`, full azimuth `0..2π` and elevation `-π/2..+π/2`), recycling stars smoothly along `+Z` (or wrapping cleanly behind-to-front) so looking left, right, up, down, or behind in Quest 3 VR (or gyro/Cardboard on Android!) reveals seamless deep-space parallax everywhere.
   * Distribute Solar-System planets, rings, and additive nebulae across wide lateral and overhead/underneath celestial coordinates across all 3 themes (`Deep Cosmos`, `Crimson Expanse`, `Amethyst Void`), maintaining calm ADHD sensory hygiene.
   * **Optional Android Enhancement:** Enable clean A-Frame `look-controls` gyroscopic look option or Cardboard stereo view button strictly as an opt-in mobile toggle when `vr-cockpit-hud` is ready, so Android users also experience the 360° starfield cleanly!
2. **360° Non-Playable Distractor Window & Expanded Meta Quest 3 Playable Area (`js/vr/distractors.js` + `js/vr/ship.js` + `js/vr/asteroids.js`):**
   * Expand `DistractorSystem` spawning from the narrow forward viewport into a **full 360° spherical surround window** (left, right, overhead, below, diagonal-aft peripheral arcs) outside the playable corridor shell so glancing around inside Quest 3 encounters non-playable attention distractors naturally across 360°.
   * Expand the **Meta Quest 3 VR playable maneuver bounds** in `ShipController` & `AsteroidField` (wider `X`/`Y` bounds when `inVRMode === true` vs. desktop), giving headsets generous spatial freedom inside the corridor without feeling cramped, while keeping desktop bounds unchanged.
3. **Guided Narrow Corridor Rails & Cockpit Frame Integration (`js/vr/corridor-rails.js` + `js/vr/cockpit-fx.js`):**
   * Render subtle, low-opacity holographic boundary rails / depth chevrons framing the playable tunnel extending along `-Z`, helping VR depth judgment for incoming asteroids without cluttering the center view.
   * Enforce strict `PLAYABLE_EXCLUSION_ZONE` around the active corridor rails so non-playable 360° distractors remain strictly outside the playable zone.

### Milestone 3 Tests & Checks
* **Automated Node Suite:**
  * Verify `SpaceEnvironment.makeStars()` generates points distributed across all 6 spatial octants/hemispheres (`+X, -X, +Y, -Y, +Z, -Z`) rather than solely `-Z`.
  * Verify corridor boundary guides align accurately to `±6.5` (X) and `±3.5` (Y) and never block asteroid ray/collision zones.
  * Confirm `DistractorSystem` spatial exclusion continues rejecting spawns inside `PLAYABLE_EXCLUSION_ZONE`.
* **Performance Check:** Confirm draw calls and star particle count maintain smooth frame pacing (`>= 60 FPS` on Android mobile, `>= 72–90 FPS` on Quest 3).

---

## Milestone 4: Full Meta Quest 3 Controllers, VR Menus & Final EEG-Ready Workflow — ✅ Implemented on `quest3-compatible-true-vr`

**Goal:** Deliver complete hands-on **Meta Quest 3 Touch Plus controller** gameplay, in-VR menus, haptics, and verify the end-to-end **True-VR EEG Neurofeedback workflow** ready for Muse 2.0 / Emotiv Insight 1.0 integration. *(Note: branch merging into `android-mobile-compatible` and `master` is intentionally deferred until explicit user approval after physical Meta Quest 3 headset testing.)*

### Implementation Steps
1. **Meta Quest 3 Controller Driver (`js/vr/xr-input.js`) + Analog Steering (`js/vr/ship.js`):**
   * Added `raycaster="objects: .vr-clickable; far: 12; showLine: ..."` and visible pointer line on `#left-hand` / `#right-hand` during In-VR menus (`ready` / `paused` / `gameover`), hidden automatically during active flight.
   * Map **Thumbsticks (Left or Right, 0.15 deadzone)** to `ShipController.setAnalogInput(ax, ay)` + optional **Head-Tilt Assist (`recenterHorizon()` + `setHeadTiltAssist`)** when thumbsticks are idle.
   * Map **Controller Buttons:**
     * **Right Hand (Flight & Session):** `A` / `Trigger` = Start / Resume / Skip Warmup (or click hovered VR menu card when pointer active); `B` = Pause / Continue Toggle (`[P]`); `Grip` / `Stick Click` = Refresh / Restart Mission (`[R]`).
     * **Left Hand (5 Judge Quick Test Presets):** `X` = Deep Flow (`[Z]`); `Y` = Low Attention (`[X]`); `Left Trigger` = Safe Dock (`[C]`, or click hovered VR menu card when menu pointer active); `Left Grip` = Distractor Storm (`[V]`); `Left Stick Click` = Reset All Signals (`[B]`).
   * **Haptic Feedback:** Trigger `gamepad.hapticActuators[0].pulse(intensity, durationMs)` on asteroid impact (`onHit`), Shield Wave blast, menu selections, and mid-session 3D upgrade gifts.
2. **In-VR Interactive Pre-Flight, Pause & EEG Status Panel (`js/vr/vr-cockpit-hud.js`):**
   * Upgraded `#vr-hud-console` to high upper-canopy placement (`0 0.59 -0.96`) with **Hi-DPI CanvasTexture rendering** and a read-only **In-VR EEG Telemetry Strip** (`SIMULATOR` vs `LIVE EEG STREAM` + live Attention/Relaxation/Workload/Fatigue/Distraction metrics read from `neuro`).
   * Added `#vr-menu-panel` with raycaster-clickable `.vr-clickable` 3D cards inside VR for Pre-Flight & Pause configuration (**Ship 1/2/3**, **Environment**, **Companion**, **1st/3rd-Person VR View**, **Head-Tilt Assist**, **BEGIN/RESUME FLIGHT**, **RESTART**).
3. **Final End-to-End EEG + Quest 3 Workflow Verification:**
   * Verify attaching an external signal provider (`gameComp.neuro.setSignalProvider(...)` or `ingestExternalSignals(...)` as documented in [EEG_ARCHITECTURE_INTEGRATION.md](EEG_ARCHITECTURE_INTEGRATION.md) and [EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md](EEG_DEVICE_GUIDES_MUSE2_EMOTIV_INSIGHT.md)) smoothly drives:
     * VR analog thumbstick responsiveness & cockpit fog opacity (`attention`)
     * VR `2.0x` Flow progress bar acceleration (`relaxation`)
     * Dynamic corridor asteroid speed & density (`cognitiveLoad`)
     * 10s default Restorative Safe Dock autopilot + 432 Hz chords + hull repair (`fatigue`)
     * Peripheral neon distractor storms & haptic Shield Wave purge (`distractionLevel` + sustained `attention`)
4. **Future Release Step (After Headset & Live EEG Testing):**
   * Keep `quest3-compatible-true-vr` clean from EEG code (`eeb7904` includes hand-tracking `targetRaySpace` ray & pinch air-joystick fixes).
   * Perform combined Quest 3 + Muse 2 integration on **`quest3-muse2`** (and later Emotiv Insight on **`quest3-emotiv`**) before merging back into `android-mobile-compatible` or `master`.

### Milestone 4 Tests & Checks
* **Automated Node Suite:**
  * Analog thumbstick input (`ax`, `ay`), deadzone filtering (`< 0.12`), attention-scaled responsiveness parity, and `isMovingInputActive()` anti-idling clearing.
  * Controller button events triggering Warmup Skip, Pause/Continue, and Restart cleanly.
  * Haptic pulse mock invocation on `onHit()` and `triggerShieldWave()`.
  * Full End-to-End Workflow Test: external EEG stream provider (`setSignalProvider`) driving Quest 3 `isXRActive === true` cockpit HUD + analog controller steering + Safe Dock + Shield Wave + 4-level gift spacing simultaneously.
* **Final Cleanliness Check:** `git diff master -- js/neuro/` stays empty on `quest3-compatible-true-vr`; all `node tools/test_improvements.js` suites pass 100%; clean fast-forward merge tested before pushing.

---

## Milestone 5: Meta Quest 3 + Muse 2 Live EEG Branch (`quest3-muse2`) — **[MERGED · READY FOR HEADSET + MUSE 2 TESTING]**

- [x] **Branch & Clean Merge:** Branched `quest3-muse2` from `quest3-compatible-true-vr` (`eeb7904`) and merged `eeg-muse2` (`afe1d5e`) keeping all Quest 3 hand-tracking fixes intact.
- [x] **First-Page Muse 2 Connection UI (`index.html`, `style.css`, `js/neuro/live-eeg.js`):** Moved **MUSE 2 LIVE EEG** card above ship/environment selection; supports blank (same-origin) or `https://` tunnel URLs (Tailscale `.ts.net` / Cloudflare `.trycloudflare.com`), live badge (`SIMULATOR` / `CALIBRATING` / `LIVE`), mixed-content `http://`-on-`https://` block, and **Continue without EEG** instant fallback.
- [x] **Quest 3 HTTPS Tunnel Support (`eeg/live_game.py`):** Supports both **Tailscale Funnel** (`--allow-host .ts.net --allow-origin https://tgsina.github.io`, permanent URL over port `443`) and **Cloudflare Tunnel** (`--quest-tunnel`, `--protocol http2` over port `7844`), `OPTIONS` preflight, and Private Network Access headers (still bound strictly to `127.0.0.1:8001`).
- [x] **60-Window VR Baseline Calibration & Telemetry (`js/game/game.js`, `js/game/ui-hud.js`, `js/vr/vr-cockpit-hud.js`, `js/neuro/live-eeg.js`):** Auto-selects `EEG Baseline Calibration` on live connect; lets pilots explore obstacle-free 360° VR while collecting 60 clean windows with live progress bar and `AF7`/`AF8` contact hints; auto-launches asteroid flight on baseline lock; `sourceMode` flips `vr-hud-eeg-strip` between `● LIVE EEG STREAM`, `● CALIB x/60`, and `SIMULATOR`.
- [x] **Tests & Documentation:** All **20 suites** pass in [tools/test_improvements.js](tools/test_improvements.js) (**TEST 19–20** cover URL guard, pre-flight skip, VR HUD sync, top-of-page card order, 60-window obstacle-free VR calibration, auto-launch on lock, locked shortcuts, and `.jsonl` replay). Docs updated with **Why HTTPS instead of `localhost`**, Windows **Muse 2 Bluetooth (`muselsl` / BlueMuse)**, **Tailscale Funnel**, and **Cloudflare Tunnel**.
- [ ] **Next — Hardware Validation:** Test `quest3-muse2` on physical Meta Quest 3 + Muse 2 via **Tailscale Funnel** (or `cloudflared` where port `7844` is open) and validate hand-tracking rays (`eeb7904`) inside the headset.
- [ ] **Next — Future Emotiv Branch (`quest3-emotiv`):** Once Emotiv Insight live code is added, branch `eeg-emotiv-insight` from `master` (`56ee44d`) and merge into a new `quest3-emotiv` branch from `quest3-compatible-true-vr`.

---

## 5. Implementation & Concepts Quick Reference

### Key Engineering Concepts Used Across Milestones
1. **A-Frame 1.8.0 `xr-mode-ui` vs. Deprecated `vr-mode-ui`:** A-Frame 1.8+ binds the Enter VR button UI to `xr-mode-ui`; keeping `xr-mode-ui="enabled: false"` on Android phone prevents the bottom-right VR button collision, while toggling `enabled: true` on `quest3` cleanly exposes WebXR entry.
2. **2D DOM vs. Diegetic 3D HUD Mirroring:** HTML/CSS overlays cannot render inside WebXR stereoscopic layers. Keeping `GameHudUI` as a presentation adapter that forwards `syncHudState(...)` updates to `VRCockpitHUD` whenever `isXRActive` is true ensures zero duplicate game-state logic.
3. **Vestibular Comfort & Cognitive Hygiene in VR (ADHD Safety):** A fixed subtle cockpit canopy frame reduces vection/motion sickness during 6DoF flight, while keeping central corridor star density balanced and non-punitive feedback smooth (3D gradual fog & emerald Safe Dock shield instead of jarring flashes) preserves clinical safety.
4. **Decoupled File Ownership for Parallel Merging:**
   * **EEG Branch owns:** `js/neuro/*`
   * **Android + Quest 3 True-VR Branch owns:** `js/vr/*`, `js/game/ui-hud.js`, `#android-controls` / `#scene` in `index.html`, `style.css`
   * **Shared thin bridge:** `js/game/game.js` (strictly wiring `neuro` directives $\leftrightarrow$ `vr` + `ui-hud`)
