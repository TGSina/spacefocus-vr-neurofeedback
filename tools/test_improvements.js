// Comprehensive unit and integration test for Space Focus features & bug fixes
const fs = require('fs');
const path = require('path');

// Mock browser DOM and THREE/AFRAME environment
global.Event = class Event {
  constructor(type, init = {}) {
    this.type = type;
    this.bubbles = !!init.bubbles;
  }
};

global.window = global;
global.window.listeners = {};
global.window.addEventListener = (type, fn) => {
  if (!global.window.listeners[type]) global.window.listeners[type] = [];
  global.window.listeners[type].push(fn);
};
global.window.removeEventListener = (type, fn) => {
  if (!global.window.listeners[type]) return;
  global.window.listeners[type] = global.window.listeners[type].filter(f => f !== fn);
};
global.window.dispatchEvent = (event) => {
  const type = event.type || event;
  if (global.window.listeners[type]) {
    global.window.listeners[type].forEach(fn => fn(event));
  }
};

global.document = {
  elements: {},
  getElementById(id) {
    if (!this.elements[id]) {
      this.elements[id] = {
        id,
        style: {},
        classList: {
          classes: new Set(),
          add(c) { this.classes.add(c); },
          remove(c) { this.classes.delete(c); },
          toggle(c, val) { if (val === undefined) val = !this.classes.has(c); if (val) this.classes.add(c); else this.classes.delete(c); return val; },
          has(c) { return this.classes.has(c); }
        },
        attrs: {},
        listeners: {},
        width: 296,
        height: 152,
        getContext() {
          return {
            clearRect() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            stroke() {},
            fillText() {}
          };
        },
        setAttribute(k, v, val) {
          if (val !== undefined) {
            this.attrs[`${k}.${v}`] = val;
            this.attrs[k] = val;
          } else {
            this.attrs[k] = v;
          }
        },
        getAttribute(k) {
          return this.attrs[k] !== undefined ? this.attrs[k] : (k === 'visible' ? 'true' : null);
        },
        appendChild(child) {},
        removeChild(child) {},
        remove() {},
        focus() {},
        blur() {},
        addEventListener(type, fn) {
          if (!this.listeners[type]) this.listeners[type] = [];
          this.listeners[type].push(fn);
        },
        removeEventListener(type, fn) {
          if (!this.listeners[type]) return;
          this.listeners[type] = this.listeners[type].filter(f => f !== fn);
        },
        dispatchEvent(event) {
          const type = event.type || event;
          const ev = typeof event === 'string' ? { type: event, target: this, currentTarget: this } : event;
          if (!ev.target) ev.target = this;
          if (!ev.currentTarget) ev.currentTarget = this;
          if (this.listeners[type]) {
            this.listeners[type].forEach(fn => fn(ev));
          }
        },
        object3D: {
          position: { x: 0, y: 0, z: 0, copy(p) { this.x = p.x; this.y = p.y; this.z = p.z; }, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
          rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
          scale: { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, setScalar(s) { this.x = s; this.y = s; this.z = s; } },
          add() {},
          remove() {}
        }
      };
    }
    return this.elements[id];
  },
  querySelector(sel) {
    if (sel.startsWith('#')) return this.getElementById(sel.slice(1));
    if (sel.includes('.judge-preset-btn')) {
      const match = sel.match(/data-preset="([^"]+)"/);
      const preset = match ? match[1] : 'flow';
      return {
        dataset: { preset },
        classList: { add() {}, remove() {} }
      };
    }
    return null;
  },
  querySelectorAll(sel) {
    if (sel === '.judge-preset-btn') {
      return ['flow', 'adhd_inattention', 'high_fatigue', 'distractor_storm'].map(preset => ({
        dataset: { preset },
        addEventListener() {},
        removeEventListener() {},
        classList: { add() {}, remove() {} }
      }));
    }
    if (sel === '.workflow-profile-btn') {
      if (!this._wfProfileBtns) {
        this._wfProfileBtns = ['classic_emotiv', 'relaxed', 'gentle', 'testing'].map(preset => {
          const listeners = {};
          return {
            dataset: { wfPreset: preset },
            classList: {
              classes: new Set(preset === 'relaxed' ? ['active'] : []),
              add(c) { this.classes.add(c); },
              remove(c) { this.classes.delete(c); },
              toggle(c, v) { if (v === undefined) v = !this.classes.has(c); if (v) this.classes.add(c); else this.classes.delete(c); return v; },
              has(c) { return this.classes.has(c); }
            },
            addEventListener(t, fn) {
              if (!listeners[t]) listeners[t] = [];
              listeners[t].push(fn);
            },
            removeEventListener(t, fn) {
              if (listeners[t]) listeners[t] = listeners[t].filter(f => f !== fn);
            },
            dispatchEvent(ev) {
              const type = ev.type || ev;
              if (listeners[type]) listeners[type].forEach(fn => fn(ev));
            }
          };
        });
      }
      return this._wfProfileBtns;
    }
    return [];
  },
  createElement(tag) {
    const el = {
      tag,
      style: {},
      attrs: {},
      getContext() {
        return {
          createRadialGradient() { return { addColorStop() {} }; },
          fillRect() {}
        };
      },
      setAttribute(k, v) {
        this.attrs[k] = v;
        if (k === 'position' && v && this.object3D) {
          if (v.x !== undefined) this.object3D.position.x = v.x;
          if (v.y !== undefined) this.object3D.position.y = v.y;
          if (v.z !== undefined) this.object3D.position.z = v.z;
        }
      },
      querySelectorAll() { return []; },
      querySelector() { return null; },
      getAttribute(k) { return this.attrs[k]; },
      appendChild() {},
      remove() {},
      addEventListener() {},
      object3D: {
        position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, distanceTo(p) { return Math.hypot(this.x - p.x, this.y - p.y, this.z - p.z); } },
        rotation: { x: 0, y: 0, z: 0, set() {} },
        scale: { setScalar() {} }
      }
    };
    return el;
  }
};

global.document.body = global.document.getElementById('body');

global.THREE = {
  MathUtils: {
    clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); },
    lerp(a, b, t) { return a + (b - a) * t; }
  },
  BufferGeometry: class {
    constructor() {
      this.attributes = { position: { needsUpdate: false } };
    }
    setAttribute(name, attr) {
      this.attributes[name] = attr || { needsUpdate: false };
    }
    dispose() {}
  },
  BufferAttribute: class {},
  PointsMaterial: class { dispose() {} },
  Points: class {},
  PlaneGeometry: class { dispose() {} },
  MeshBasicMaterial: class { dispose() {} },
  Mesh: class { position = { set() {} }; },
  CanvasTexture: class { dispose() {} },
  AdditiveBlending: 2,
  DoubleSide: 2
};

global.AFRAME = {
  registerComponent(name, def) {
    global.__component = def;
  }
};

// Load modularized subsystem files
require('../js/neuro/signal-acquisition.js');
require('../js/neuro/neuro-effects.js');
require('../js/neuro/neuro-panel.js');
require('../js/neuro/live-eeg.js');
require('../js/neuro/eeg-bridge.js');
require('../js/neuro/telemetry.js');
require('../js/neuro/eeg-connector.js');
require('../js/neuro/neurofeedback.js');
require('../js/vr/platform-detector.js');
require('../js/vr/xr-input.js');
require('../js/vr/vr-cockpit-hud.js');
require('../js/vr/audio.js');
require('../js/vr/ship.js');
require('../js/vr/cockpit-fx.js');
require('../js/vr/asteroids.js');
require('../js/vr/corridor-rails.js');
require('../js/vr/environment.js');
require('../js/vr/distractors.js');
require('../js/game/workflow-settings.js');
require('../js/game/ui-hud.js');
require('../js/game/game.js');

console.log('--- TEST 1: TOP-LEFT CORNER ANTI-CAMPING BUG FIX ---');
const container = document.getElementById('asteroid-field');
const asteroidField = new AsteroidField(container);
asteroidField.spawnClock = 0; // Force immediate spawn

// Simulate ship hiding in extreme top-left corner
const shipTopLeft = { x: -6.5, y: 3.5, z: 0 };
let hitsTargetSector = 0;
const testSpawns = 40;

for (let i = 0; i < testSpawns; i++) {
  asteroidField.spawnClock = 0;
  asteroidField.update(0.1, shipTopLeft, () => {}, () => {}, { density: 1, intervalScale: 1 });
  const latestAsteroid = asteroidField.asteroids[asteroidField.asteroids.length - 1];
  const pos = latestAsteroid.element.object3D.position;
  // Check if asteroid spawned near top-left sector (x <= -4.5, y >= 2.0)
  if (pos.x <= -4.5 && pos.y >= 2.0) {
    hitsTargetSector++;
  }
}

console.log(`Top-left target sector spawns: ${hitsTargetSector} / ${testSpawns} (${(hitsTargetSector/testSpawns*100).toFixed(1)}%)`);
if (hitsTargetSector === 0) {
  console.error('FAIL: No asteroids spawned in the top-left corner when ship was camping there!');
  process.exit(1);
} else {
  console.log('PASS: Asteroids actively target top-left camping sector!');
}

console.log('\n--- TEST 2: SPACESHIP VARIANTS & UPGRADES ---');
const shipEl = document.getElementById('ship');
const cameraEl = document.getElementById('camera-rig');
const shipController = new ShipController(shipEl, cameraEl);

shipController.setVariant('1');
if (shipController.variant !== '1') throw new Error('Variant 1 not set');
shipController.setVariant('2');
if (shipController.variant !== '2') throw new Error('Variant 2 not set');
shipController.setVariant('3');
if (shipController.variant !== '3') throw new Error('Variant 3 not set');
console.log('PASS: 3 Spaceship variants successfully switchable');

// Test upgrades
shipController.applyUpgrade('wings');
shipController.applyUpgrade('engine');
shipController.applyUpgrade('shield');
if (!shipController.upgrades.wings || !shipController.upgrades.engine || !shipController.upgrades.shield) {
  throw new Error('Upgrades not properly recorded');
}
console.log('PASS: Wings, Engine, and Shield upgrades properly applied');

console.log('\n--- TEST 3: ENVIRONMENT PRESETS & DISTINCT CELESTIAL PLANETS ---');
const envContainer = document.getElementById('starfield');
const planetsEl = document.getElementById('planets');
planetsEl.children = [];
planetsEl.appendChild = function(child) { this.children.push(child); };
planetsEl.removeChild = function(child) {
  const idx = this.children.indexOf(child);
  if (idx !== -1) this.children.splice(idx, 1);
};
Object.defineProperty(planetsEl, 'firstChild', {
  get() { return this.children[0] || null; }
});

const env = new SpaceEnvironment(envContainer);

// 1. Blue Theme (Deep Cosmos)
env.setTheme('deep-cosmos');
if (env.currentTheme !== 'deep-cosmos') throw new Error('deep-cosmos not set');
const bluePlanets = [...planetsEl.children];
const bluePositions = bluePlanets.map(p => p.attrs['position']);
console.log('Deep Cosmos celestial bodies count:', bluePlanets.length, 'positions:', bluePositions);

// 2. Red Theme (Crimson Expanse)
env.setTheme('crimson-nebula');
if (env.currentTheme !== 'crimson-nebula') throw new Error('crimson-nebula not set');
const redPlanets = [...planetsEl.children];
const redPositions = redPlanets.map(p => p.attrs['position']);
console.log('Crimson Expanse celestial bodies count:', redPlanets.length, 'positions:', redPositions);

// 3. Purple Theme (Amethyst Void)
env.setTheme('amethyst-void');
if (env.currentTheme !== 'amethyst-void') throw new Error('amethyst-void not set');
const purplePlanets = [...planetsEl.children];
const purplePositions = purplePlanets.map(p => p.attrs['position']);
console.log('Amethyst Void celestial bodies count:', purplePlanets.length, 'positions:', purplePositions);

// Verify that positions and sizes are completely different across themes
if (JSON.stringify(bluePositions) === JSON.stringify(redPositions) ||
    JSON.stringify(redPositions) === JSON.stringify(purplePositions) ||
    JSON.stringify(bluePositions) === JSON.stringify(purplePositions)) {
  throw new Error('Celestial planet positions must be different across all 3 environments!');
}

console.log('PASS: All 3 environments have distinct celestial shapes, sizes, positions and ring formations!');

console.log('\n--- TEST 4: MID-SESSION GIFT REWARDS & 4-LEVEL UPGRADE SPACING ---');
const game = Object.create(global.__component);
game.init();
game.setState('playing');

// Verify initial state
if (game.level !== 1) throw new Error('Initial level should be 1');
if (game.levelUpgradesCount !== 0) throw new Error('Initial levelUpgradesCount should be 0');
if (game.shipUpgrades.wings || game.shipUpgrades.engine || game.shipUpgrades.shield || game.shipUpgrades.pet) {
  throw new Error('Initial upgrades should be false');
}

// Level up 1 time (reaching Level 2) -> upgrade count 1 -> NO GIFT
game.levelUp();
if (game.level !== 2 || game.levelUpgradesCount !== 1) throw new Error('Level should be 2, upgrade count 1');
let activeGiftsCount = Object.values(game.shipUpgrades).filter(Boolean).length;
if (activeGiftsCount !== 0) throw new Error('FAIL: Reaching Level 2 should not award a gift (must wait for 4 upgrades)');

// Level up 2 more times (reaching Level 4) -> upgrade count 3 -> NO GIFT
game.levelUp(); // Level 3, count 2
game.levelUp(); // Level 4, count 3
activeGiftsCount = Object.values(game.shipUpgrades).filter(Boolean).length;
if (activeGiftsCount !== 0) throw new Error('FAIL: Reaching Level 4 should not award a gift yet');

// Level up 4th time (reaching Level 5) -> upgrade count 4 -> EXACTLY 1 GIFT!
game.levelUp(); // Level 5, count 4 (4 % 4 === 0)
activeGiftsCount = Object.values(game.shipUpgrades).filter(Boolean).length;
if (activeGiftsCount !== 1) throw new Error(`FAIL: After 4 upgrades, exactly 1 gift should be awarded, got ${activeGiftsCount}`);
console.log('PASS: Reached Level 5 (4 upgrades) -> First gift awarded successfully!');

// Level up another 4 times (reaching Level 9) -> upgrade count 8 -> EXACTLY 2 GIFTS!
game.levelUp(); // Level 6, count 5
game.levelUp(); // Level 7, count 6
game.levelUp(); // Level 8, count 7
if (Object.values(game.shipUpgrades).filter(Boolean).length !== 1) throw new Error('FAIL: No new gift should be awarded at levels 6-8');

game.levelUp(); // Level 9, count 8 (8 % 4 === 0)
activeGiftsCount = Object.values(game.shipUpgrades).filter(Boolean).length;
if (activeGiftsCount !== 2) throw new Error(`FAIL: After 8 upgrades, exactly 2 gifts should be awarded, got ${activeGiftsCount}`);
console.log('PASS: Reached Level 9 (8 upgrades) -> Second gift awarded successfully!');

// Level up to 16 upgrades -> all 4 gifts awarded!
for (let i = 0; i < 8; i++) {
  game.levelUp();
}
activeGiftsCount = Object.values(game.shipUpgrades).filter(Boolean).length;
if (activeGiftsCount !== 4) throw new Error(`FAIL: After 16 upgrades, all 4 gifts should be awarded, got ${activeGiftsCount}`);
console.log('PASS: All 4 mid-session gifts unlocked with strict 4-level spacing rule!');

console.log('\n--- TEST 5: JUDGE KEYBOARD SHORTKEYS (TOGGLE, 5-PARAM TUNING & PRESETS) ---');
// 1. Verify default state is strictly OFF
const testGame = Object.create(global.__component);
testGame.init();

if (testGame.judgeShortcutsEnabled !== false) {
  throw new Error('FAIL: judgeShortcutsEnabled should default to false (OFF)');
}
console.log('PASS: Toggle default state is strictly OFF');

// 2. When OFF, shortcut keys should NOT alter cognitive parameters or presets
const initialAttn = testGame.neuro.getAttention();
testGame.onKeys({ code: 'Digit1', shiftKey: true, key: '!' });
if (testGame.neuro.getAttention() !== initialAttn) {
  throw new Error('FAIL: Shortcuts should not affect parameters when toggle is OFF');
}
console.log('PASS: Shortcuts inactive when toggle is OFF');

// 3. Enable shortcuts toggle
testGame.toggleJudgeShortcuts.checked = true;
testGame.toggleJudgeShortcuts.dispatchEvent({ type: 'change', target: testGame.toggleJudgeShortcuts });

if (testGame.judgeShortcutsEnabled !== true) {
  throw new Error('FAIL: judgeShortcutsEnabled should be true after enabling toggle');
}
if (!document.body.classList.has('judge-shortcuts-enabled')) {
  throw new Error('FAIL: body should have judge-shortcuts-enabled class');
}
console.log('PASS: Enabling toggle activates shortcuts mode and mirrors state');

// 4. Test 5 Neurofeedback Parameters 0.1 stepping
// Attention (Param 1): default 0.70
// Unshifted Digit1 -> -0.10
testGame.onKeys({ code: 'Digit1', shiftKey: false, key: '1' });
if (Math.abs(testGame.neuro.values.attention - 0.60) > 0.001) {
  throw new Error(`FAIL: Attention should decrease to 0.60, got ${testGame.neuro.values.attention}`);
}
// Shifted Digit1 -> +0.10
testGame.onKeys({ code: 'Digit1', shiftKey: true, key: '!' });
if (Math.abs(testGame.neuro.values.attention - 0.70) > 0.001) {
  throw new Error(`FAIL: Attention should increase back to 0.70, got ${testGame.neuro.values.attention}`);
}

// Relaxation (Param 2): default 0.60 -> Shifted Digit2 -> 0.70
testGame.onKeys({ code: 'Digit2', shiftKey: true, key: '@' });
if (Math.abs(testGame.neuro.values.relaxation - 0.70) > 0.001) {
  throw new Error(`FAIL: Relaxation should increase to 0.70, got ${testGame.neuro.values.relaxation}`);
}

// Cognitive Load (Param 3): default 0.40 -> Unshifted Digit3 -> 0.30
testGame.onKeys({ code: 'Digit3', shiftKey: false, key: '3' });
if (Math.abs(testGame.neuro.values.cognitiveLoad - 0.30) > 0.001) {
  throw new Error(`FAIL: Cognitive load should decrease to 0.30, got ${testGame.neuro.values.cognitiveLoad}`);
}

// Fatigue (Param 4): default 0.15 -> Shifted Digit4 -> 0.25
testGame.onKeys({ code: 'Digit4', shiftKey: true, key: '$' });
if (Math.abs(testGame.neuro.values.fatigue - 0.25) > 0.001) {
  throw new Error(`FAIL: Fatigue should increase to 0.25, got ${testGame.neuro.values.fatigue}`);
}

// Distraction Level (Param 5): default 0.30 -> Shifted Digit5 -> 0.40
testGame.onKeys({ code: 'Digit5', shiftKey: true, key: '%' });
if (Math.abs(testGame.neuro.values.distractionLevel - 0.40) > 0.001) {
  throw new Error(`FAIL: Distraction level should increase to 0.40, got ${testGame.neuro.values.distractionLevel}`);
}
console.log('PASS: All 5 neurofeedback parameters increased and decreased with 0.1 step');

// 4.5. Test Closed-Loop Cognitive Load Biological Adaptation:
// High Load (0.90) -> Relieve the pilot: density = 1, slower speed, wider interval
testGame.neuro.values.cognitiveLoad = 0.90;
const highLoadMods = testGame.neuro.getObstacleModifiers();
if (highLoadMods.density !== 1 || highLoadMods.speedScale > 1.0 || highLoadMods.intervalScale < 1.4) {
  throw new Error(`FAIL: High Cognitive Load must reduce density and speed to relieve the user! Got density: ${highLoadMods.density}, speed: ${highLoadMods.speedScale}`);
}

// Low Load (0.10) -> Challenge the pilot: density = 3, faster speed, tighter interval
testGame.neuro.values.cognitiveLoad = 0.10;
const lowLoadMods = testGame.neuro.getObstacleModifiers();
if (lowLoadMods.density !== 3 || lowLoadMods.speedScale < 1.4 || lowLoadMods.intervalScale > 0.7) {
  throw new Error(`FAIL: Low Cognitive Load must increase density and speed to challenge the user! Got density: ${lowLoadMods.density}, speed: ${lowLoadMods.speedScale}`);
}
console.log('PASS: Closed-loop Cognitive Load correctly reduces density/speed at high load and increases at low load');

// 5. Active parameter stepping with + and - keys
// Active param is distractionLevel from last step -> '+' should make it 0.50
testGame.onKeys({ code: 'Equal', key: '+' });
if (Math.abs(testGame.neuro.values.distractionLevel - 0.50) > 0.001) {
  throw new Error(`FAIL: '+' key should increase active parameter to 0.50, got ${testGame.neuro.values.distractionLevel}`);
}
testGame.onKeys({ code: 'Minus', key: '-' });
if (Math.abs(testGame.neuro.values.distractionLevel - 0.40) > 0.001) {
  throw new Error(`FAIL: '-' key should decrease active parameter to 0.40, got ${testGame.neuro.values.distractionLevel}`);
}
console.log('PASS: Active parameter stepping with +/- works correctly');

// 6. Test Clamping between 0.0 and 1.0
for (let i = 0; i < 15; i++) {
  testGame.onKeys({ code: 'Digit1', shiftKey: true, key: '!' });
}
if (testGame.neuro.values.attention > 1.0) {
  throw new Error('FAIL: Attention exceeded 1.0 upper clamp');
}
for (let i = 0; i < 15; i++) {
  testGame.onKeys({ code: 'Digit1', shiftKey: false, key: '1' });
}
if (testGame.neuro.values.attention < 0.0) {
  throw new Error('FAIL: Attention dropped below 0.0 lower clamp');
}
console.log('PASS: Parameter value clamping [0.00, 1.00] properly enforced');

// 7. Test Judge Quick Test Presets via keyboard shortcuts
// KeyZ: Deep Flow (attention: 0.85, relaxation: 0.75, cognitiveLoad: 0.40, fatigue: 0.10, distractionLevel: 0.20)
testGame.onKeys({ code: 'KeyZ', key: 'z' });
if (testGame.neuro.values.attention !== 0.85 || testGame.neuro.values.relaxation !== 0.75) {
  throw new Error('FAIL: KeyZ should activate Deep Flow preset');
}

// KeyX: Low Attention (attention: 0.25, distractionLevel: 0.65)
testGame.onKeys({ code: 'KeyX', key: 'x' });
if (testGame.neuro.values.attention !== 0.25 || testGame.neuro.values.distractionLevel !== 0.65) {
  throw new Error('FAIL: KeyX should activate Low Attention preset');
}

// KeyC: Trigger Safe Dock (fatigue: 0.85)
testGame.onKeys({ code: 'KeyC', key: 'c' });
if (testGame.neuro.values.fatigue !== 0.85) {
  throw new Error('FAIL: KeyC should activate High Fatigue Safe Dock preset');
}

// KeyV: Distractor Storm (distractionLevel: 0.85)
testGame.onKeys({ code: 'KeyV', key: 'v' });
if (testGame.neuro.values.distractionLevel !== 0.85) {
  throw new Error('FAIL: KeyV should activate Distractor Storm preset');
}

// KeyB: Reset All Signals
testGame.onKeys({ code: 'KeyB', key: 'b' });
if (testGame.neuro.values.attention !== 0.70 || testGame.neuro.values.fatigue !== 0.15) {
  throw new Error('FAIL: KeyB should reset all cognitive signals back to defaults');
}
console.log('PASS: All Judge Quick Test Presets (Z, X, C, V) and Reset (B) triggered successfully');

// 8. Test that main gameplay controls (WASD, Arrows, Pause, Restart) do not conflict
testGame.setState('playing');
testGame.onKeys({ code: 'KeyW', key: 'w' });
testGame.onKeys({ code: 'KeyA', key: 'a' });
testGame.onKeys({ code: 'KeyP', key: 'p' });
if (testGame.state !== 'paused') {
  throw new Error('FAIL: KeyP should pause the game when playing');
}
testGame.onKeys({ code: 'KeyP', key: 'p' });
if (testGame.state !== 'playing') {
  throw new Error('FAIL: KeyP should resume the game when paused');
}
console.log('PASS: No conflict with movement keys or pause/restart commands');

console.log('\n--- TEST 6: MODE OVERLAP ELIMINATION & SAFE DOCK ISOLATION ---');
const overlapGame = Object.create(global.__component);
overlapGame.init();
overlapGame.setState('playing');

// 1. Verify Shield Wave cannot trigger during Safe Dock
overlapGame.triggerSafeDock('Test Safe Dock');
if (!overlapGame.safeDockActive) throw new Error('FAIL: Safe Dock should be active');

const initialProgress = overlapGame.progress;
const initialShieldState = overlapGame.shieldWaveActive;
overlapGame.triggerShieldWave();
if (overlapGame.shieldWaveActive !== false || overlapGame.progress !== initialProgress) {
  throw new Error('FAIL: Shield Wave must not trigger while in Safe Dock');
}
console.log('PASS: Shield Wave trigger rejected during Safe Dock');

// 2. Verify onAvoided() does not award points, progress, or level ups during Safe Dock
const initialPassed = overlapGame.passed;
const initialPoints = overlapGame.points;
overlapGame.onAvoided();
if (overlapGame.passed !== initialPassed || overlapGame.points !== initialPoints || overlapGame.progress !== initialProgress) {
  throw new Error('FAIL: onAvoided must award 0 points and 0 progress during Safe Dock');
}
console.log('PASS: Point acquisition & progress advancement blocked during Safe Dock');

// 3. Verify addProgress and levelUp are blocked during Safe Dock
overlapGame.addProgress(200);
if (overlapGame.progress !== initialProgress || overlapGame.level !== 1) {
  throw new Error('FAIL: addProgress and levelUp must be blocked during Safe Dock');
}
console.log('PASS: Level upgrades strictly blocked during Safe Dock');

// 4. Verify distractors are suppressed during Safe Dock
overlapGame.distractors.distractors.push({ el: { parentNode: { removeChild() {} } }, type: 'comet' });
overlapGame.distractors.update(0.016, 0.9, 0.7, () => {});
if (overlapGame.distractors.distractors.length > 0) {
  throw new Error('FAIL: Distractors must be suppressed during Safe Dock');
}
console.log('PASS: Distractors suppressed and cleared during Safe Dock');

// 5. Verify ship steering input is locked while in Autopilot
overlapGame.ship.keys = new Set();
const dummyEvent = { key: 'ArrowLeft', code: 'ArrowLeft', preventDefault() {} };
overlapGame.ship.onKeyDown(dummyEvent);
if (overlapGame.ship.keys.has('ArrowLeft')) {
  throw new Error('FAIL: Manual steering must be locked out during Safe Dock autopilot');
}
console.log('PASS: Manual steering locked out during Safe Dock autopilot');

// 6. Verify clean switching between modes: switching preset or resetting exits Safe Dock cleanly
overlapGame.handlePresetApplied('distractor_storm');
if (overlapGame.safeDockActive !== false) {
  throw new Error('FAIL: Applying distractor_storm preset should cleanly end Safe Dock');
}
if (overlapGame.distractors.safeDockSuppressed !== false) {
  throw new Error('FAIL: Distractors should no longer be suppressed after Safe Dock ends');
}
console.log('PASS: Preset switching cleanly terminates Safe Dock with zero mode conflict');

// 7. Verify Safe Dock immediately halts an ongoing Shield Wave if invoked
overlapGame.triggerShieldWave();
if (!overlapGame.shieldWaveActive) throw new Error('FAIL: Shield Wave should be active');
overlapGame.triggerSafeDock('Fatigue interrupt');
if (overlapGame.shieldWaveActive !== false) {
  throw new Error('FAIL: Safe Dock must abort active Shield Wave to eliminate mode overlap');
}
console.log('PASS: Triggering Safe Dock cleanly halts Shield Wave');

console.log('\n--- TEST 7: GETTING FAMILIAR MODE (WARMUP & FREE MOVEMENT WITHOUT OBSTACLES) ---');
const famGame = Object.create(global.__component);
famGame.init();

// 1. Verify fresh start launches Getting Familiar warmup mode
famGame.startFresh();
if (famGame.state !== 'playing') throw new Error('FAIL: State should be playing');
if (!famGame.familiarActive) throw new Error('FAIL: familiarActive should be true on launch');
if (famGame.familiarDuration < 5.0 || famGame.familiarDuration > 10.0) {
  throw new Error(`FAIL: familiarDuration should be between 5 and 10s, got ${famGame.familiarDuration}`);
}
if (Math.abs(famGame.familiarTimeRemaining - famGame.familiarDuration) > 0.001) {
  throw new Error('FAIL: familiarTimeRemaining not initialized correctly');
}
if (famGame.asteroids.asteroids.length !== 0) {
  throw new Error(`FAIL: Zero obstacles must be present during Getting Familiar mode, found ${famGame.asteroids.asteroids.length}`);
}
if (famGame.distractors.distractors.length !== 0) {
  throw new Error('FAIL: Distractors must not spawn during Getting Familiar mode');
}
console.log(`PASS: Getting Familiar mode active on launch with ${famGame.familiarDuration}s duration and 0 obstacles`);

// 2. Verify free movement steering without collisions or obstacles
famGame.ship.keys.add('KeyA');
famGame.ship.update(0.1, 0.7);
if (famGame.ship.ship.position.x >= 0) {
  throw new Error('FAIL: Spaceship should respond freely to steering keys');
}
famGame.ship.keys.clear();

// Tick during familiarization: no obstacles should spawn or hit
for (let i = 0; i < 40; i++) {
  famGame.tick(i * 50, 50); // 40 * 0.05s = 2.0s
}
if (famGame.asteroids.asteroids.length !== 0) {
  throw new Error('FAIL: Obstacles must not spawn while in Getting Familiar mode');
}
if (famGame.hits !== 0 || famGame.points !== 0) {
  throw new Error('FAIL: Hits and points should remain 0 during warmup');
}
console.log('PASS: Free spaceship movement verified without any obstacle generation or collision');

// 3. Verify timer countdown and transition to active flight corridor with obstacles
const remainingSteps = Math.ceil((famGame.familiarTimeRemaining + 0.5) / 0.05);
for (let i = 0; i < remainingSteps; i++) {
  famGame.tick(2000 + i * 50, 50);
}
if (famGame.familiarActive !== false) {
  throw new Error('FAIL: Getting Familiar mode should conclude after countdown elapses');
}
if (famGame.asteroids.asteroids.length === 0) {
  throw new Error('FAIL: Obstacles should begin arriving after Getting Familiar mode ends');
}
console.log('PASS: Getting Familiar mode cleanly concludes after countdown and spawns incoming obstacles');

// 4. Verify skip shortcut (Space key or button)
famGame.startFresh();
if (!famGame.familiarActive) throw new Error('FAIL: familiarActive should be true after fresh start');
famGame.onKeys({ code: 'Space', key: ' ', preventDefault() {} });
if (famGame.familiarActive !== false) {
  throw new Error('FAIL: Space key should immediately skip Getting Familiar mode');
}
if (famGame.asteroids.asteroids.length === 0) {
  throw new Error('FAIL: Obstacles should spawn immediately when warmup is skipped');
}
console.log('PASS: Skipping warmup via Space key immediately activates flight corridor');

console.log('\n--- TEST 8: HIT FREEZE (NO PROGRESS ON IMPACT & 0.4s NEURO POINT FREEZE) ---');
const hitGame = Object.create(global.__component);
hitGame.init();
hitGame.setState('playing');
hitGame.familiarActive = false; // exit warmup

// Add some baseline progress
hitGame.addProgress(30.0);
const progressBeforeHit = hitGame.progress;
if (progressBeforeHit !== 30.0) throw new Error(`FAIL: Initial progress should be 30.0, got ${progressBeforeHit}`);

// 1. Trigger collision / hit
hitGame.onHit();

// Verify progress did NOT fill and stayed exactly at the point it was
if (hitGame.progress !== progressBeforeHit) {
  throw new Error(`FAIL: Progress bar must stay at previous point on hit! Was ${progressBeforeHit}, now ${hitGame.progress}`);
}
if (!hitGame.isHitFrozen()) {
  throw new Error('FAIL: isHitFrozen() should be true immediately after a hit');
}
console.log('PASS: Progress bar stayed frozen at exact point upon obstacle impact');

// 2. Verify 0.4s timing freeze: no progress, no neuro points, no passed counter
const hitInitialPoints = hitGame.points;
const hitInitialPassed = hitGame.passed;

// Attempt to add progress during freeze window
hitGame.addProgress(15.0);
if (hitGame.progress !== progressBeforeHit) {
  throw new Error('FAIL: addProgress must be blocked during 0.4s hit freeze');
}

// Attempt to pass an obstacle right after hit (e.g. cluster neighbor)
hitGame.onAvoided();
if (hitGame.points !== hitInitialPoints || hitGame.passed !== hitInitialPassed || hitGame.progress !== progressBeforeHit) {
  throw new Error('FAIL: onAvoided must not award points or progress during 0.4s hit freeze');
}

// Tick game for 0.2s: continuous progress must not trickle
hitGame.tick(200, 200);
if (hitGame.progress !== progressBeforeHit) {
  throw new Error('FAIL: Continuous progress must not trickle during hit freeze');
}
console.log('PASS: 0.4s hit freeze successfully blocked all progress and neuro point acquisition from nearby obstacles');

// 3. Advance past 0.4s freeze window -> normal progress resumes
hitGame.elapsed += 0.45;
if (hitGame.isHitFrozen()) {
  throw new Error('FAIL: isHitFrozen() should be false after 0.4s elapsed');
}

// Ensure active movement so avoiding is permitted
hitGame.stationaryDuration = 0;
hitGame.isStationary = false;
hitGame.ship.keys.add('KeyD');

hitGame.onAvoided();
if (hitGame.points <= hitInitialPoints || hitGame.passed <= hitInitialPassed || hitGame.progress <= progressBeforeHit) {
  throw new Error('FAIL: Normal progress & neuro points should resume after 0.4s freeze window');
}
console.log('PASS: Normal progress and neuro points resumed cleanly after 0.4s hit freeze expired');

console.log('\n--- TEST 9: ANTI-IDLING & STATIONARY TARGETING (PROHIBIT LAZY PLAY) ---');
const idleGame = Object.create(global.__component);
idleGame.init();
idleGame.setState('playing');
idleGame.familiarActive = false; // exit warmup
idleGame.ship.keys.clear();
idleGame.ship.vx = 0;
idleGame.ship.vy = 0;

// 1. Tick for 1.2s without moving
for (let i = 0; i < 25; i++) {
  idleGame.tick(i * 50, 50); // 25 * 0.05s = 1.25s
}
if (!idleGame.isStationary) {
  throw new Error('FAIL: Ship should be detected as stationary after idling for > 1.0s');
}
console.log('PASS: Idle / stationary state correctly detected when user does not move');

// 2. Prohibit lazy scoring: continuous progress and onAvoided are blocked while stationary
const idleProgress = idleGame.progress;
const idlePoints = idleGame.points;
idleGame.onAvoided();
if (idleGame.points !== idlePoints || idleGame.progress !== idleProgress) {
  throw new Error('FAIL: Lazy user must not receive points or progress while stationary/idle');
}

idleGame.tick(1300, 50);
if (idleGame.progress !== idleProgress) {
  throw new Error('FAIL: Continuous progress must not trickle while stationary');
}
console.log('PASS: Lazy point acquisition and progress trickling strictly blocked while stationary');

// 3. Verify obstacles actively target the stationary ship position
idleGame.asteroids.resetEmpty();
idleGame.asteroids.spawnClock = 0; // force spawn
idleGame.ship.ship.position.set(1.5, -0.8, 0); // ship parked at (1.5, -0.8)

idleGame.asteroids.update(
  0.05,
  idleGame.ship.ship.position,
  () => {},
  () => {},
  { speedScale: 1, intervalScale: 1, density: 1, isStationary: true }
);

if (idleGame.asteroids.asteroids.length === 0) {
  throw new Error('FAIL: Obstacle should have spawned to target stationary ship');
}

const targetedAsteroid = idleGame.asteroids.asteroids[0];
const targetPos = targetedAsteroid.element.object3D.position;
const deltaX = Math.abs(targetPos.x - 1.5);
const deltaY = Math.abs(targetPos.y - (-0.8));

if (deltaX > 0.45 || deltaY > 0.40) {
  throw new Error(`FAIL: Spawned asteroid did not accurately target stationary ship! deltaX: ${deltaX}, deltaY: ${deltaY}`);
}
console.log(`PASS: Obstacle spawned directly on target coordinates (deltaX: ${deltaX.toFixed(2)}, deltaY: ${deltaY.toFixed(2)}) to force movement!`);

// 4. Moving clears stationary state and restores scoring
idleGame.ship.keys.add('KeyA');
idleGame.ship.update(0.1, 0.7);
idleGame.tick(1400, 50);

if (idleGame.isStationary) {
  throw new Error('FAIL: Moving the ship should immediately clear stationary state');
}
console.log('PASS: Steering input immediately clears stationary state and restores normal gameplay');

console.log('\n--- TEST 10: MODULAR ARCHITECTURE & EEG / VR BOUNDARY CONTRACT ---');
// 1. Standalone SignalAcquisition + NeuroEffectEngine (Zero DOM / Three.js dependency)
const standaloneAcq = new SignalAcquisition();
const standaloneFx = new NeuroEffectEngine();
standaloneAcq.ingestExternalSample({ attention: 0.20, relaxation: 0.65, cognitiveLoad: 0.85, fatigue: 0.10, distractionLevel: 0.80 });
const standaloneDir = standaloneFx.computeDirectives(0.05, standaloneAcq.getSignals(), false, {});
if (standaloneDir.visuals.cockpitFogOpacity !== '0.510') {
  throw new Error(`FAIL: Standalone effect fog opacity mismatch: expected 0.510, got ${standaloneDir.visuals.cockpitFogOpacity}`);
}
if (standaloneDir.obstacles.density !== 1 || standaloneDir.obstacles.speedScale > 1.0) {
  throw new Error('FAIL: High workload directive mismatch in standalone NeuroEffectEngine');
}
console.log('PASS: Standalone SignalAcquisition & NeuroEffectEngine verified with zero 3D/DOM dependencies');

// 2. Pluggable External EEG Stream Provider end-to-end inside Game loop
const modGame = Object.create(global.__component);
modGame.init();
modGame.setState('playing');
modGame.familiarActive = false;

let eegFeedActive = false;
modGame.neuro.setSignalProvider({
  sample(dt) {
    eegFeedActive = true;
    return { attention: 0.25, relaxation: 0.40, cognitiveLoad: 0.15, distractionLevel: 0.90 };
  }
});

modGame.ship.keys.add('KeyD');
modGame.tick(50, 50);

if (!eegFeedActive) throw new Error('FAIL: External EEG signal provider was not sampled during tick');
if (Math.abs(modGame.neuro.getAttention() - 0.25) > 0.001) {
  throw new Error(`FAIL: Game did not ingest streamed attention sample (got ${modGame.neuro.getAttention()})`);
}
if (modGame.ui.cockpitFog.style.opacity !== '0.425') {
  throw new Error(`FAIL: Cockpit fog overlay did not reflect streamed attention=0.25 (got ${modGame.ui.cockpitFog.style.opacity})`);
}
console.log('PASS: External EEG stream provider cleanly drives 3D game & HUD directives without modifying VR modules');

// 3. Shield Wave triggered via decoupled NeuroEffectEngine impulse control loop
// Under Relaxed Default (15s focus hold), 4s must NOT ambush player with Shield Wave
modGame.applyWorkflowPreset('relaxed');
modGame.neuro.setSignalProvider({
  sample() {
    return { attention: 0.85, relaxation: 0.70, cognitiveLoad: 0.40, distractionLevel: 0.85 };
  }
});
let prematureWave = false;
for (let i = 0; i < 80; i++) {
  modGame.ship.keys.add('KeyA');
  modGame.tick(100 + i * 50, 50);
  if (modGame.shieldWaveActive) {
    prematureWave = true;
    break;
  }
}
if (prematureWave) {
  throw new Error('FAIL: Under Relaxed Default pacing, Shield Wave should NOT trigger prematurely within 4.0s');
}
// With shorter focus threshold configured via WorkflowSettings, sustained focus triggers Shield Wave cleanly
modGame.updateWorkflowSettings({ shieldFocusSec: 3.5, shieldCooldownSec: 6, eventGapSec: 0 });
modGame.lastShieldWaveTime = -100;
let waveFired = false;
for (let i = 0; i < 80; i++) {
  modGame.ship.keys.add('KeyA');
  modGame.tick(4200 + i * 50, 50);
  if (modGame.shieldWaveActive) {
    waveFired = true;
    break;
  }
}
if (!waveFired) {
  throw new Error('FAIL: Decoupled NeuroEffectEngine impulse control did not trigger Shield Wave after configured focus duration');
}
console.log('PASS: Decoupled impulse control respects WorkflowSettings focus hold & cooldown cleanly');
modGame.neuro.setSignalProvider(null);

console.log('\n--- TEST 11: ANDROID MOBILE (ANALOG JOYSTICK, 360 VR/SENSORS, PAUSE, PORTRAIT/LANDSCAPE FOV) ---');
const origNavDesc = Object.getOwnPropertyDescriptor(global, 'navigator');
const setMockUserAgent = (ua) => {
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: { userAgent: ua }
  });
};

// 1. Desktop user agent -> Android controls must stay hidden/disabled
setMockUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36');
const desktopGame = Object.create(global.__component);
desktopGame.init();
if (desktopGame.ui.isAndroid !== false || document.body.classList.has('android-device')) {
  throw new Error('FAIL: Desktop UA should not trigger android-device mode');
}
desktopGame.setState('playing');
if (desktopGame.ui.androidControls.hidden !== true || desktopGame.ui.androidPauseBtn.hidden !== true) {
  throw new Error('FAIL: Android controls & pause button must remain hidden on desktop');
}
if (desktopGame.androidSensor360 !== false || desktopGame.distractors.surround360 !== false) {
  throw new Error('FAIL: Android 360 sensor mode & surround360 distractors must stay off on desktop');
}
console.log('PASS: Android-only UI, analog joystick & 360 sensors strictly hidden on desktop browsers');

// 2. Android Chrome & Firefox UAs -> Android controls & 3rd-person 360° sensors enabled by default
setMockUserAgent('Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0');
const androidGame = Object.create(global.__component);
androidGame.init();
if (!androidGame.ui.isAndroid || !document.body.classList.has('android-device')) {
  throw new Error('FAIL: Firefox Android UA should activate android-device mode');
}
if (androidGame.selectedVrView !== 'third-person' ||
    !androidGame.androidSensor360 ||
    !androidGame.ship.androidSensor360Enabled ||
    !androidGame.distractors.surround360) {
  throw new Error('FAIL: Android phone should default to 3rd-person 360° sensor tracking and surround distractors');
}
if (androidGame.ui.androidControls.hidden !== true) {
  throw new Error('FAIL: Android controls should stay hidden during ready menu');
}

androidGame.startFresh();
androidGame.skipGettingFamiliar();
if (androidGame.ui.androidControls.hidden !== false ||
    androidGame.ui.touchJoystick.hidden !== false ||
    androidGame.ui.androidPauseBtn.hidden !== false ||
    androidGame.ui.androidLookBtn.hidden !== false ||
    androidGame.ui.androidVrBtn.hidden !== false) {
  throw new Error('FAIL: Android analog joystick, 360° sensor/VR buttons & pause button must be visible during flight');
}

// 3. Test Analog Virtual Joystick (#touch-joystick) continuous steering & release reset
const touchJoystick = document.getElementById('touch-joystick');
const touchKnob = document.getElementById('touch-joystick-knob');
touchJoystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 112, height: 112 });
const startX = androidGame.ship.ship.position.x;
const startY = androidGame.ship.ship.position.y;

touchJoystick.dispatchEvent({ type: 'pointerdown', pointerId: 1, clientX: 56, clientY: 56, preventDefault() {} });
touchJoystick.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 14, clientY: 14, preventDefault() {} });
if (!androidGame.ship.isMovingInputActive() ||
    androidGame.ship.analogInput.x >= -0.4 ||
    androidGame.ship.analogInput.y <= 0.4) {
  throw new Error(`FAIL: Analog joystick upper-left drag should set x<0, y>0, got (${androidGame.ship.analogInput.x}, ${androidGame.ship.analogInput.y})`);
}
if (!String(touchKnob.style.transform || '').includes('translate3d(') ||
    String(touchKnob.style.transform) === 'translate3d(0px, 0px, 0)') {
  throw new Error('FAIL: Joystick knob transform should visually displace while dragged');
}
androidGame.tick(100, 50);
androidGame.tick(150, 50);
if (androidGame.ship.ship.position.y <= startY || androidGame.ship.ship.position.x >= startX) {
  throw new Error('FAIL: Analog joystick upper-left drag should move ship up (+Y) and left (-X)');
}

touchJoystick.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 110, clientY: 110, preventDefault() {} });
const diagMag = Math.hypot(androidGame.ship.analogInput.x, androidGame.ship.analogInput.y);
if (diagMag > 1.001 || androidGame.ship.analogInput.x <= 0.4 || androidGame.ship.analogInput.y >= -0.4) {
  throw new Error('FAIL: Analog joystick lower-right clamp should normalize magnitude <= 1 with x>0, y<0');
}

touchJoystick.dispatchEvent({ type: 'pointerup', pointerId: 1, preventDefault() {} });
if (androidGame.ship.isMovingInputActive() || String(touchKnob.style.transform) !== 'translate3d(0px, 0px, 0)') {
  throw new Error('FAIL: Releasing analog joystick must zero analogInput and recenter knob');
}
console.log('PASS: Android Analog Virtual Joystick (360° smooth vector, radial clamp, knob reset) steers ship cleanly');

// 4. Test Android 360° Phone Orientation Sensors, Toggle & Recenter
const lookBtn = document.getElementById('android-look-btn');
const recenterBtn = document.getElementById('android-recenter-btn');
if (lookBtn.textContent !== '🧭 360°: ON' || recenterBtn.hidden !== false) {
  throw new Error('FAIL: 360° sensor toggle & recenter button should be active initially on Android');
}
global.window.dispatchEvent({ type: 'deviceorientation', alpha: 20, beta: 75, gamma: 0 });
global.window.dispatchEvent({ type: 'deviceorientation', alpha: 110, beta: 75, gamma: 0 });
for (let s = 0; s < 12; s++) androidGame.tick(200 + s * 40, 40);
if (androidGame.ship.camera.rotation.y <= 1.0) {
  throw new Error(`FAIL: Turning Android phone 90° should rotate 3rd-person camera yaw, got ${androidGame.ship.camera.rotation.y}`);
}
global.window.dispatchEvent({ type: 'deviceorientation', alpha: 200, beta: 75, gamma: 0 });
for (let s = 0; s < 15; s++) androidGame.tick(700 + s * 40, 40);
if (Math.abs(androidGame.ship.camera.rotation.y) <= 2.1 || Number.isNaN(androidGame.ship.camera.rotation.y)) {
  throw new Error(`FAIL: Turning Android phone 180° should cleanly look behind, got ${androidGame.ship.camera.rotation.y}`);
}
recenterBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
global.window.dispatchEvent({ type: 'deviceorientation', alpha: 200, beta: 75, gamma: 0 });
androidGame.tick(1400, 40);
if (Math.abs(androidGame.ship.camera.rotation.y) > 0.05) {
  throw new Error(`FAIL: Recenter should reset camera yaw to straight ahead, got ${androidGame.ship.camera.rotation.y}`);
}
lookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (androidGame.androidSensor360 !== false || lookBtn.textContent !== '🧭 360°: OFF' || recenterBtn.hidden !== true) {
  throw new Error('FAIL: Clicking 360° look toggle should disable phone sensor tracking');
}
lookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (androidGame.androidSensor360 !== true || lookBtn.textContent !== '🧭 360°: ON' || recenterBtn.hidden !== false) {
  throw new Error('FAIL: Clicking 360° look toggle again should re-enable phone sensor tracking');
}
console.log('PASS: Android 360° gyroscope/orientation sensor tracking, 180° aft look & recenter verified');

// 5. Test Android 3rd-Person 360° VR Mode entry & exit (never enters 1st-person Quest pilot box)
const vrBtn = document.getElementById('android-vr-btn');
const androidSceneEl = document.getElementById('scene');
androidSceneEl.dispatchEvent({ type: 'enter-vr' });
if (!androidGame.ship.inVRMode ||
    androidGame.ship.vrViewMode !== 'third-person' ||
    androidGame.ship.camera.position.z !== 11.5 ||
    androidGame.ship.getPlayableBounds().maxX !== 6.5 ||
    vrBtn.textContent !== '↩ EXIT VR') {
  throw new Error(`FAIL: Android VR mode must keep 3rd-person chase camera (z=11.5, maxX=6.5), got z=${androidGame.ship.camera.position.z}, view=${androidGame.ship.vrViewMode}`);
}
androidSceneEl.dispatchEvent({ type: 'exit-vr' });
if (androidGame.ship.inVRMode || androidGame.ship.camera.position.z !== 14) {
  throw new Error('FAIL: Exiting Android VR should cleanly restore handheld 360° 3rd-person view (z=14)');
}
console.log('PASS: Android 3rd-person 360° VR entry & exit verified');

// 6. Test Android-only Pause / Continue button toggle
const pauseBtn = document.getElementById('android-pause-btn');
if (pauseBtn.textContent !== '⏸ PAUSE') {
  throw new Error(`FAIL: Expected '⏸ PAUSE' while playing, got '${pauseBtn.textContent}'`);
}
pauseBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (androidGame.state !== 'paused' || pauseBtn.textContent !== '▶ CONTINUE' || androidGame.ui.touchJoystick.hidden !== true) {
  throw new Error('FAIL: Clicking Android pause button should pause flight, flip to ▶ CONTINUE, and hide joystick');
}
pauseBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (androidGame.state !== 'playing' || pauseBtn.textContent !== '⏸ PAUSE' || androidGame.ui.touchJoystick.hidden !== false) {
  throw new Error('FAIL: Clicking Android pause button again should resume flight and show joystick');
}
console.log('PASS: Android-only Pause/Continue button toggles playing <-> paused cleanly');

// 7. Test Responsive Portrait vs Landscape Camera FOV
const camEl = document.getElementById('main-camera');
global.window.innerWidth = 390;
global.window.innerHeight = 844;
androidGame.ship.updateCameraFov();
const portraitFov = Number(camEl.getAttribute('fov'));
if (portraitFov <= 80) {
  throw new Error(`FAIL: Portrait FOV should widen to keep full flight corridor visible, got ${portraitFov}`);
}
global.window.innerWidth = 844;
global.window.innerHeight = 390;
androidGame.ship.updateCameraFov();
const landscapeFov = Number(camEl.getAttribute('fov'));
if (landscapeFov !== 70) {
  throw new Error(`FAIL: Landscape FOV should stay at 70, got ${landscapeFov}`);
}
console.log(`PASS: Adaptive Camera FOV verified (Portrait: ${portraitFov}°, Landscape: ${landscapeFov}°)`);

// 8. Test Milestone 1 & Analog Joystick HTML/CSS (Forward Shield Wave, xr-mode-ui, Stacked Action CSS)
const shieldActive = androidGame.cockpitFx.updateShieldWaveRipple(0.425, { x: 1.0, y: 0.5, z: 0 });
const swPos = document.getElementById('shield-wave').object3D.position;
if (!shieldActive || swPos.z >= -5.0) {
  throw new Error(`FAIL: Shield Wave should propagate forward along -Z corridor, got z=${swPos.z}`);
}
const indexHtmlSrc = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
if (!indexHtmlSrc.includes('id="touch-joystick"') || indexHtmlSrc.includes('id="touch-dpad"')) {
  throw new Error('FAIL: index.html must use #touch-joystick instead of legacy #touch-dpad');
}
if (!indexHtmlSrc.includes('xr-mode-ui=') || indexHtmlSrc.includes('vr-mode-ui=')) {
  throw new Error('FAIL: index.html must use xr-mode-ui instead of deprecated vr-mode-ui');
}
if (!indexHtmlSrc.includes('<a-torus id="shield-wave"')) {
  throw new Error('FAIL: #shield-wave should use forward vertical <a-torus> shockwave geometry');
}
const styleCssSrc = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');
if (!styleCssSrc.includes('body.android-device .a-enter-vr') ||
    !styleCssSrc.includes('.touch-joystick') ||
    !styleCssSrc.includes('bottom: 172px')) {
  throw new Error('FAIL: style.css must hide A-Frame VR button on Android phones and define analog joystick & stacked action CSS');
}
console.log('PASS: Android Analog Joystick, 360° VR/Sensors & non-overlapping CSS verified');

console.log('\n--- TEST 12: META QUEST 3 XR INITIALIZATION (PLATFORM, ENTER-VR COCKPIT, CONTROLLERS) ---');
// Quest 3 UA contains both Android and OculusBrowser/Quest -> MUST detect 'quest3', NOT 'android-mobile'
setMockUserAgent('Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/34.0.0 Mobile VR Safari/537.36');
const questGame = Object.create(global.__component);
questGame.init();
if (!questGame.platform || questGame.platform.mode !== 'quest3' || !questGame.platform.isQuest3()) {
  throw new Error(`FAIL: Expected quest3 platform mode, got ${questGame.platform && questGame.platform.mode}`);
}
if (questGame.ui.isAndroid !== false || document.body.classList.has('android-device')) {
  throw new Error('FAIL: Quest 3 browser must NOT trigger phone android-device Touch D-Pad UI');
}
if (!document.body.classList.has('platform-quest3')) {
  throw new Error('FAIL: body should expose platform-quest3 class');
}
if (!indexHtmlSrc.includes('xr-mode-ui="enabled: true"') || !indexHtmlSrc.includes('oculus-touch-controls')) {
  throw new Error('FAIL: index.html on Quest 3 branch must enable xr-mode-ui and include oculus-touch-controls');
}
console.log('PASS: Meta Quest 3 browser cleanly classified separately from Android phones');

// 2. Test enter-vr / exit-vr 1st-person cockpit camera transition
const sceneEl = document.getElementById('scene');
sceneEl.dispatchEvent({ type: 'enter-vr' });
if (!questGame.platform.isXRActive || !questGame.ship.inVRMode) {
  throw new Error('FAIL: enter-vr should activate XR state and 1st-person VR cockpit mode');
}
if (Math.abs(questGame.ship.camera.position.z - (-0.15)) > 0.01) {
  throw new Error(`FAIL: VR camera rig should align inside cockpit z=-0.15, got ${questGame.ship.camera.position.z}`);
}
console.log('PASS: enter-vr transitions camera rig cleanly into 1st-person cockpit');

// 3. Test Oculus Touch controller A/Trigger (Start/Skip) & B (Pause/Continue) & Thumbstick analog steering
const rightHand = document.getElementById('right-hand');
const leftHand = document.getElementById('left-hand');

// Start flight with A button, skip Getting Familiar with Trigger
rightHand.dispatchEvent({ type: 'abuttondown' });
if (questGame.state !== 'playing' || !questGame.familiarActive) {
  throw new Error('FAIL: Quest A button should launch flight into Getting Familiar warmup');
}
rightHand.dispatchEvent({ type: 'triggerdown' });
if (questGame.familiarActive) {
  throw new Error('FAIL: Trigger during warmup should skip Getting Familiar into active flight');
}

// Thumbstick deadzone check (0.05 magnitude -> ignored)
leftHand.dispatchEvent({ type: 'thumbstickmoved', detail: { x: 0.04, y: -0.04 } });
if (questGame.ship.isMovingInputActive()) {
  throw new Error('FAIL: Sub-deadzone thumbstick noise should remain inactive');
}

// Active thumbstick steering: X=+0.8 (Right), Y=-0.9 (Up on Quest stick -> +Y climb)
const vrStartX = questGame.ship.ship.position.x;
const vrStartY = questGame.ship.ship.position.y;
leftHand.dispatchEvent({ type: 'thumbstickmoved', detail: { x: 0.8, y: -0.9 } });
if (!questGame.ship.isMovingInputActive()) {
  throw new Error('FAIL: Active Quest thumbstick deflection must register as movement');
}
questGame.tick(100, 50);
questGame.tick(150, 50);
if (questGame.ship.ship.position.x <= vrStartX || questGame.ship.ship.position.y <= vrStartY) {
  throw new Error('FAIL: Quest thumbstick right + up must steer ship right (+X) and up (+Y)');
}
// Verify 1st-person VR cockpit rig follows ship coordinates
if (Math.abs(questGame.ship.camera.position.x - questGame.ship.ship.position.x) > 0.01) {
  throw new Error('FAIL: VR cockpit camera rig must track ship X position smoothly in 1st-person');
}

// B button pauses flight
rightHand.dispatchEvent({ type: 'bbuttondown' });
if (questGame.state !== 'paused') {
  throw new Error('FAIL: Quest B button should toggle pause during flight');
}
rightHand.dispatchEvent({ type: 'bbuttondown' });
if (questGame.state !== 'playing') {
  throw new Error('FAIL: Quest B button again should resume flight');
}

// Left Touch Controller: 5 Judge Quick Test Presets (X, Y, Trigger, Grip, Stick Click)
leftHand.dispatchEvent({ type: 'xbuttondown' });
if (Math.abs(questGame.neuro.getAttention() - 0.85) > 0.01 ||
    Math.abs(questGame.neuro.getRelaxation() - 0.75) > 0.01) {
  throw new Error('FAIL: Left Controller X should apply Deep Flow preset');
}
leftHand.dispatchEvent({ type: 'ybuttondown' });
if (Math.abs(questGame.neuro.getAttention() - 0.25) > 0.01) {
  throw new Error('FAIL: Left Controller Y should apply Low Attention preset');
}
leftHand.dispatchEvent({ type: 'triggerdown' });
if (!questGame.safeDockActive || Math.abs(questGame.neuro.getFatigue() - 0.85) > 0.01) {
  throw new Error('FAIL: Left Controller Trigger should apply Fatigue/Safe Dock preset');
}
leftHand.dispatchEvent({ type: 'gripdown' });
if (questGame.safeDockActive || Math.abs(questGame.neuro.getDistractionLevel() - 0.85) > 0.01) {
  throw new Error('FAIL: Left Controller Grip should apply Distractor Storm preset and exit Safe Dock');
}
leftHand.dispatchEvent({ type: 'thumbstickdown' });
if (Math.abs(questGame.neuro.getAttention() - 0.70) > 0.01 ||
    Math.abs(questGame.neuro.getDistractionLevel() - 0.30) > 0.01) {
  throw new Error('FAIL: Left Controller Stick Click should reset all neuro signals to default');
}

// Right Controller Grip: Refresh / Restart fresh mission cleanly
questGame.points = 123;
rightHand.dispatchEvent({ type: 'gripdown' });
if (questGame.points !== 0 || !questGame.familiarActive || questGame.state !== 'playing') {
  throw new Error('FAIL: Right Controller Grip should refresh/restart mission into Getting Familiar warmup');
}

// exit-vr restores 3rd-person desktop chase view
sceneEl.dispatchEvent({ type: 'exit-vr' });
if (questGame.platform.isXRActive || questGame.ship.inVRMode || questGame.ship.camera.position.z !== 14) {
  throw new Error('FAIL: exit-vr should restore 3rd-person chase camera at z=14');
}
console.log('PASS: Quest 3 Touch Plus controllers (Flight + 5 Left-Hand Judge Presets + Right-Hand Refresh) & exit-vr recovery verified');

console.log('\n--- TEST 13: DIEGETIC 3D COCKPIT HUD, 1ST-PERSON PILOT BOX, SHIP THEMING & 3RD-PERSON VR VIEW ---');
const vrHudRoot = document.getElementById('vr-cockpit-hud');
const vrStatsEl = document.getElementById('vr-hud-stats');
const vrFogEl = document.getElementById('vr-windshield-fog');
const vrLeftGlowEl = document.getElementById('vr-peripheral-left');
const vrCatEl = document.getElementById('cockpit-pet-cat');
const vrPilotBoxEl = document.getElementById('vr-pilot-cockpit');
const vrYokeEl = document.getElementById('vr-cockpit-yoke');
const vrYokeRingEl = document.getElementById('vr-yoke-ring');
const vrYokeHubEl = document.getElementById('vr-yoke-hub');
const vrBtn1El = document.getElementById('vr-btn-1');
const outerShip1El = document.getElementById('ship-variant-1');
const outerShip3El = document.getElementById('ship-variant-3');
const engineLeftEl = document.getElementById('engine-left');

// 1. Outside VR, 3D VR HUD & 1st-person pilot box must remain hidden
if (questGame.vrHud.visible !== false || vrHudRoot.getAttribute('visible') !== false ||
    vrPilotBoxEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: Diegetic VR HUD & 1st-person pilot box must remain hidden outside XR session');
}
if (questGame.selectedVrView !== 'first-person') {
  throw new Error(`FAIL: Default VR camera view should be first-person, got ${questGame.selectedVrView}`);
}

// 2. Enter VR (1st-person Pilot Box) -> hides outer nose hull, shows Pilot Box, places companion inside
sceneEl.dispatchEvent({ type: 'enter-vr' });
if (!questGame.vrHud.visible || vrHudRoot.getAttribute('visible') !== true ||
    vrPilotBoxEl.getAttribute('visible') !== true) {
  throw new Error('FAIL: enter-vr in 1st-person should reveal 3D cockpit HUD and Pilot Cockpit Box');
}
if (outerShip1El.getAttribute('visible') !== false || engineLeftEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: 1st-person Pilot Box must hide outer ship hull and external engine flames');
}
if (Math.abs(vrCatEl.object3D.position.x - 0.56) > 0.01 ||
    Math.abs(vrCatEl.object3D.position.y - 0.24) > 0.01 ||
    Math.abs(vrCatEl.object3D.position.z - (-0.68)) > 0.01) {
  throw new Error(`FAIL: Pilot Box mode should place companion inside at (0.56, 0.24, -0.68), got (${vrCatEl.object3D.position.x}, ${vrCatEl.object3D.position.y}, ${vrCatEl.object3D.position.z})`);
}

// 2b. Ship material/color syncing & steering yoke response inside frameless 1st-person Cockpit
questGame.ui.callbacks.onSelectShip('3');
if (vrYokeHubEl.getAttribute('material.color') !== '#ff80bf' ||
    vrYokeRingEl.getAttribute('material.color') !== '#ff2d78' ||
    vrBtn1El.getAttribute('material.color') !== '#ff3399') {
  throw new Error('FAIL: Cockpit yoke & buttons must match selected Ship 3 (Solaris Phantom) palette');
}
if (outerShip3El.getAttribute('visible') !== false || outerShip3El.object3D.visible !== false) {
  throw new Error('FAIL: Selecting Ship 3 while in 1st-person Pilot Box must keep outer hull hidden');
}

// 2c. Reset / Restart (KeyR) while inside 1st-person VR MUST NEVER leak outer ship hull
questGame.reset();
if (outerShip3El.getAttribute('visible') !== false || outerShip3El.object3D.visible !== false) {
  throw new Error('FAIL: reset() in 1st-person VR leaked outer Ship 3 nose hull!');
}
questGame.startOrResume();
questGame.skipGettingFamiliar();

// 3. Telemetry & Mode syncing + Low Attention 3D Fog + Distraction 3D Peripheral Visor Glow + Yoke Banking
questGame.neuro.values.attention = 0.25;
questGame.neuro.values.distractionLevel = 0.85;
questGame.points = 420;
questGame.ship.ship.rotation.z = 0.25;
questGame.tick(200, 50);

if (vrYokeEl.object3D.rotation.z <= 0.1 ||
    Math.abs(vrYokeEl.object3D.rotation.z - (questGame.ship.ship.rotation.z * 1.4)) > 0.001) {
  throw new Error(`FAIL: Pilot steering yoke should respond to ship bank rotation, got z=${vrYokeEl.object3D.rotation.z}`);
}
if (!String(vrStatsEl.getAttribute('value')).includes('PTS: 420')) {
  throw new Error(`FAIL: VR HUD telemetry did not sync neuro points: ${vrStatsEl.getAttribute('value')}`);
}
if (vrFogEl.getAttribute('visible') !== true || Number(vrFogEl.getAttribute('material')) === 0) {
  throw new Error('FAIL: Low attention (0.25) should activate 3D VR windshield fog');
}
if (vrLeftGlowEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: Annoying left/right edge plank bars must remain hidden in 1st-person VR view');
}

// 4. Switch to Legacy 3rd-Person Chase View inside Quest 3 VR
questGame.ui.callbacks.onSelectVrView('third-person');
questGame.tick(250, 50);
const vrGlassEl = document.getElementById('vr-cockpit-glass');
const mainCamPos = document.getElementById('main-camera').getAttribute('position');
if (vrPilotBoxEl.getAttribute('visible') !== false ||
    vrGlassEl.getAttribute('visible') !== false ||
    vrFogEl.getAttribute('visible') !== false ||
    outerShip3El.getAttribute('visible') !== true ||
    engineLeftEl.getAttribute('visible') !== true) {
  throw new Error('FAIL: 3rd-person VR view must disable 1st-person glass/fog windows and restore selected outer Ship 3');
}
if (mainCamPos !== '0 0 0' || Math.abs(questGame.ship.camera.position.y - 1.25) > 0.15) {
  throw new Error(`FAIL: 3rd-person VR camera should keep #main-camera at 0 0 0 and elevate #camera-rig to y~1.25, got cam=${mainCamPos}, rigY=${questGame.ship.camera.position.y}`);
}
if (vrLeftGlowEl.getAttribute('visible') === true) {
  throw new Error('FAIL: Left/right peripheral edge bars must remain permanently removed in 3rd-person VR too');
}
if (Math.abs(questGame.ship.camera.position.z - 11.5) > 0.01) {
  throw new Error(`FAIL: 3rd-person VR view should position chase camera at z=11.5, got ${questGame.ship.camera.position.z}`);
}
if (Math.abs(vrCatEl.object3D.position.z - (-0.4)) > 0.01) {
  throw new Error('FAIL: 3rd-person VR view should place companion outside hull at z=-0.4');
}

// Switch back to 1st-person Pilot Box before testing Safe Dock & exit
questGame.ui.callbacks.onSelectVrView('first-person');

// 5. Safe Dock recovery alert in VR HUD
questGame.triggerSafeDock('VR Fatigue Check');
if (!questGame.vrHud.lastAlertString.includes('SAFE DOCK RECOVERY')) {
  throw new Error(`FAIL: Safe Dock alert missing from VR HUD: ${questGame.vrHud.lastAlertString}`);
}
if (vrLeftGlowEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: Peripheral visor glow must turn off during Safe Dock recovery');
}

// 6. Exit VR cleanly hides 3D HUD & Pilot Box, restores outer Ship 3 & 3rd-person companion position
sceneEl.dispatchEvent({ type: 'exit-vr' });
if (questGame.vrHud.visible !== false || vrHudRoot.getAttribute('visible') !== false ||
    vrPilotBoxEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: exit-vr should hide diegetic 3D cockpit HUD and Pilot Box');
}
if (outerShip3El.getAttribute('visible') !== true || Math.abs(vrCatEl.object3D.position.z - (-0.4)) > 0.01) {
  throw new Error('FAIL: exit-vr should restore outer Ship 3 and 3rd-person companion position z=-0.4');
}

// 7. Judge panel minimized by default + VR Mode button triggers enterVR & .a-enter-vr-button reset present
const updatedHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const updatedCss = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');
if (updatedHtml.includes('<aside id="neuro-panel"') &&
    /<aside id="neuro-panel"[\s\S]{0,120}<details\s+open/i.test(updatedHtml)) {
  throw new Error('FAIL: Judge Neuro-Simulation panel must be minimized (no open attr) by default');
}
if (updatedHtml.includes('id="vr-frame-')) {
  throw new Error('FAIL: Window frame bars (#vr-frame-*) must be removed from frameless 1st-person VR view');
}
if (!updatedHtml.includes('id="vr-hud-console" position="0 0.59 -0.96"')) {
  throw new Error('FAIL: VR HUD telemetry/progress console should be mounted higher at upper view (y=0.59, z=-0.96)');
}
if (!updatedHtml.includes('<a-circle id="vr-cockpit-glass"') ||
    !updatedHtml.includes('<a-sphere id="vr-windshield-fog"') ||
    !updatedHtml.includes('radius="1.65"')) {
  throw new Error('FAIL: 1st-person front viewport should keep <a-circle id="vr-cockpit-glass"> and use 360° <a-sphere id="vr-windshield-fog" radius="1.65">');
}
if (!updatedHtml.includes('id="vr-enter-btn"') || !updatedHtml.includes('id="preflight-vr-btn"')) {
  throw new Error('FAIL: VR entry buttons (#vr-enter-btn, #preflight-vr-btn) missing from index.html');
}
if (!updatedCss.includes('.a-enter-vr-button')) {
  throw new Error('FAIL: style.css must normalize .a-enter-vr-button size');
}
let enterVrCalled = false;
sceneEl.enterVR = () => { enterVrCalled = true; };
questGame.ui.callbacks.onToggleVR(true);
if (!enterVrCalled) {
  throw new Error('FAIL: onToggleVR must call sceneEl.enterVR()');
}
console.log('PASS: Minimal 1st-person Cockpit, Outer-Hull Lock on Reset, VR Mode Buttons, Minimized Judge Panel & 3rd-person switch verified!');

console.log('\n--- TEST 14: MILESTONE 3 — 360° COSMOS, 360° DISTRACTORS, EXPANDED QUEST 3 BOUNDS & CORRIDOR RAILS ---');

// 1. Verify full 360° spherical starfield distribution across all 8 spatial octants & wrap recycling
env.setTheme('deep-cosmos');
const starStats = env.getStarDistributionStats();
if (starStats.occupiedOctants !== 8) {
  throw new Error(`FAIL: 360° starfield should cover all 8 octants (+X/-X, +Y/-Y, +Z/-Z), got ${starStats.occupiedOctants} (${starStats.octants})`);
}
for (let s = 0; s < 30; s++) {
  env.update(0.5);
}
const afterStats = env.getStarDistributionStats();
if (afterStats.occupiedOctants !== 8) {
  throw new Error(`FAIL: 360° starfield should maintain all 8 octants during flight wrap, got ${afterStats.occupiedOctants}`);
}
if (env.nebulas.length < 6) {
  throw new Error(`FAIL: Expected 360° surround nebulae (>= 6), got ${env.nebulas.length}`);
}
console.log(`PASS: 360° spherical starfield verified across all 8 octants (${starStats.total} stars, ${env.nebulas.length} surround nebulae)`);

// 2. Verify CorridorRails3D aligns to 6.5x3.5 on desktop and dynamically expands to 9.2x5.0 in Quest 3 VR
const desktopBounds = questGame.ship.getPlayableBounds();
if (desktopBounds.maxX !== 6.5 || desktopBounds.maxY !== 3.5) {
  throw new Error(`FAIL: Desktop bounds should remain 6.5x3.5, got ${JSON.stringify(desktopBounds)}`);
}
if (questGame.corridorRails.rails.length !== 4 || questGame.corridorRails.gates.length !== 5) {
  throw new Error('FAIL: CorridorRails3D should create 4 longitudinal corner rails & 5 depth gates');
}
if (Math.abs(questGame.corridorRails.rails[0].object3D.position.x) !== 6.5) {
  throw new Error(`FAIL: Desktop corridor rail should sit at |x|=6.5, got ${questGame.corridorRails.rails[0].object3D.position.x}`);
}
const railMat = questGame.corridorRails.rails[0].getAttribute('material');
if (!railMat || railMat.opacity > 0.10) {
  throw new Error(`FAIL: Corridor rails should stay subtle (opacity <= 0.10), got ${railMat && railMat.opacity}`);
}

sceneEl.dispatchEvent({ type: 'enter-vr' });
const vrBounds = questGame.ship.getPlayableBounds();
if (vrBounds.maxX !== 9.2 || vrBounds.maxY !== 5.0) {
  throw new Error(`FAIL: Quest 3 VR bounds should expand to 9.2x5.0, got ${JSON.stringify(vrBounds)}`);
}
if (Math.abs(questGame.corridorRails.rails[0].object3D.position.x) !== 9.2) {
  throw new Error(`FAIL: VR corridor rail should expand to |x|=9.2, got ${questGame.corridorRails.rails[0].object3D.position.x}`);
}

// Fly to outer Quest 3 VR perimeter (> 6.5, > 3.5) and verify asteroids spawn across expanded corridor
questGame.startOrResume();
questGame.skipGettingFamiliar();
questGame.ship.setAnalogInput(1.0, 1.0);
for (let f = 0; f < 60; f++) {
  questGame.tick(f * 50, 50);
}
const vrShipX = questGame.ship.ship.position.x;
const vrShipY = questGame.ship.ship.position.y;
if (vrShipX <= 7.0 || vrShipX > 9.21 || vrShipY <= 3.8 || vrShipY > 5.01) {
  throw new Error(`FAIL: Ship in Quest 3 VR should maneuver past desktop bounds up to 9.2x5.0, got (${vrShipX}, ${vrShipY})`);
}
let sawExpandedWingAsteroid = false;
for (let s = 0; s < 60; s++) {
  questGame.asteroids.spawnClock = 0;
  questGame.asteroids.update(0.05, { x: 0, y: 0, z: 0 }, () => {}, () => {}, { density: 1, bounds: vrBounds });
  const lastAst = questGame.asteroids.asteroids[questGame.asteroids.asteroids.length - 1];
  if (Math.abs(lastAst.element.object3D.position.x) > 6.6) {
    sawExpandedWingAsteroid = true;
    break;
  }
}
if (!sawExpandedWingAsteroid) {
  throw new Error('FAIL: AsteroidField should populate expanded Quest 3 VR corridor wings (|x| > 6.6)');
}
console.log(`PASS: Expanded Quest 3 VR bounds (9.2x5.0) & expanded AsteroidField wings verified (ship reached x=${vrShipX.toFixed(2)}, y=${vrShipY.toFixed(2)})`);

// 3. Verify 360° surround non-playable distractor zones & dynamic exclusion zone protection
questGame.distractors.clearAll();
const surroundZones = questGame.distractors.getPeripheralZones().map(z => z.name);
if (!questGame.distractors.surround360 || !surroundZones.includes('aft-left') ||
    !surroundZones.includes('overhead') || !surroundZones.includes('side-right')) {
  throw new Error(`FAIL: VR mode should enable full 360° surround distractor zones, got ${surroundZones.join(', ')}`);
}
for (const zName of surroundZones) {
  const spawned = questGame.distractors.spawnPeripheralDistractor(0.6, zName);
  if (!spawned) {
    throw new Error(`FAIL: Surround zone ${zName} failed to spawn`);
  }
  const p = spawned.el.object3D.position;
  if (Math.abs(p.x) < 12.0 && Math.abs(p.y) < 6.8) {
    throw new Error(`FAIL: Surround distractor in ${zName} breached expanded Quest 3 exclusion zone (${p.x}, ${p.y})`);
  }
}
// Verify Safe Dock changes corridor rails to calm emerald
questGame.triggerSafeDock();
if (questGame.corridorRails.getActiveColor() !== '#38ef7d') {
  throw new Error('FAIL: Safe Dock should transition CorridorRails3D to emerald #38ef7d');
}

// 4. Exit VR restores desktop bounds (6.5x3.5) and clamps ship back cleanly
sceneEl.dispatchEvent({ type: 'exit-vr' });
if (questGame.ship.getPlayableBounds().maxX !== 6.5 ||
    Math.abs(questGame.ship.ship.position.x) > 6.501 ||
    Math.abs(questGame.ship.ship.position.y) > 3.501) {
  throw new Error('FAIL: exit-vr should clamp ship position back inside desktop 6.5x3.5 corridor');
}
if (Math.abs(questGame.corridorRails.rails[0].object3D.position.x) !== 6.5) {
  throw new Error('FAIL: exit-vr should restore CorridorRails3D width to 6.5');
}

// 5. Android optional 360° Sensor Look toggle
questGame.ui.callbacks.onToggleMobileGyro();
const questLookBtn = document.getElementById('android-look-btn');
const camAttrAfterOn = String(document.getElementById('main-camera').getAttribute('look-controls') || '');
if (!questGame.mobileGyroLookEnabled || !camAttrAfterOn.includes('enabled: true') || !questLookBtn.textContent.includes('ON')) {
  throw new Error(`FAIL: Mobile 360° gyro toggle should enable look-controls and update badge, got ${camAttrAfterOn}`);
}
questGame.ui.callbacks.onToggleMobileGyro();
const camAttrAfterOff = String(document.getElementById('main-camera').getAttribute('look-controls') || '');
if (questGame.mobileGyroLookEnabled || !camAttrAfterOff.includes('enabled: false')) {
  throw new Error('FAIL: Toggling mobile 360° gyro off should disable look-controls cleanly');
}
console.log('PASS: 360° Surround Distractors, Expanded Exclusion Zone, Dynamic Corridor Rails & Android 360° Look Toggle verified!');

console.log('\n--- TEST 15: MILESTONE 4 — IN-VR RAYCASTER MENUS, HEAD-TILT STEER, HAPTICS & LIVE EEG QUEST 3 WORKFLOW ---');

// Reset cleanly into ready state and enter Quest 3 VR
questGame.reset();
sceneEl.dispatchEvent({ type: 'enter-vr' });

const vrMenuEl = document.getElementById('vr-menu-panel');
const vrEegStripEl = document.getElementById('vr-hud-eeg-strip');
const menuShip2El = document.getElementById('vr-menu-ship-2');
menuShip2El.setAttribute('data-vr-action', 'ship:2');
const menuSpaceCrimsonEl = document.getElementById('vr-menu-space-crimson');
menuSpaceCrimsonEl.setAttribute('data-vr-action', 'space:crimson-nebula');
const menuPetEl = document.getElementById('vr-menu-pet');
menuPetEl.setAttribute('data-vr-action', 'pet:toggle');
const menuTiltEl = document.getElementById('vr-menu-tilt');
menuTiltEl.setAttribute('data-vr-action', 'tilt:toggle');
const menuPrimaryEl = document.getElementById('vr-menu-primary');
menuPrimaryEl.setAttribute('data-vr-action', 'primary');

// 1. In-VR menu must be visible & controller pointer rays active during ready state
if (vrMenuEl.getAttribute('visible') !== true || !questGame.xrInput.menuPointerActive ||
    !String(rightHand.getAttribute('raycaster')).includes('showLine: true')) {
  throw new Error('FAIL: In-VR interactive menu and controller pointer rays should be active in ready state');
}

// 2. Raycaster hover + Trigger pull selects Ship 2, Crimson Space, Cyber-Drone Pet, and Head-Tilt Assist
const hapticLog = [];
sceneEl.xrSession = {
  inputSources: [{
    gamepad: { hapticActuators: [{ pulse(i, d) { hapticLog.push({ i, d }); } }] }
  }]
};

rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [menuShip2El] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [menuSpaceCrimsonEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [menuPetEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [menuTiltEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });

if (questGame.selectedShip !== '2' || questGame.selectedSpace !== 'crimson-nebula' ||
    questGame.selectedPet !== 'drone' || !questGame.ship.headTiltAssist) {
  throw new Error(`FAIL: VR raycaster menu clicks failed (ship=${questGame.selectedShip}, space=${questGame.selectedSpace}, pet=${questGame.selectedPet}, tilt=${questGame.ship.headTiltAssist})`);
}
if (hapticLog.length < 4) {
  throw new Error('FAIL: Menu selections should pulse subtle haptic confirmation');
}

// 3. Head-Tilt Assist gently steers when camera rolls right in VR without thumbstick input
const camRot = document.getElementById('main-camera').object3D.rotation;
camRot.z = -0.22; // Tilt right
const beforeTiltX = questGame.ship.ship.position.x;
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [menuPrimaryEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });
questGame.skipGettingFamiliar();

if (vrMenuEl.getAttribute('visible') !== false || questGame.xrInput.menuPointerActive ||
    !String(rightHand.getAttribute('raycaster')).includes('showLine: false')) {
  throw new Error('FAIL: Entering active flight must hide #vr-menu-panel and turn off controller pointer lasers');
}
questGame.tick(100, 50);
questGame.tick(150, 50);
if (questGame.ship.ship.position.x <= beforeTiltX || !questGame.ship.isMovingInputActive()) {
  throw new Error('FAIL: Head-Tilt Assist should steer ship laterally inside VR when thumbsticks are idle');
}
camRot.z = 0;

// 4. Attach external Live EEG Stream Provider (Muse 2 / Emotiv simulation) & verify end-to-end Quest 3 pipeline
let streamSample = { attention: 0.92, relaxation: 0.88, cognitiveLoad: 0.45, fatigue: 0.12, distractionLevel: 0.85 };
questGame.neuro.setSignalProvider({ sample: () => streamSample });
questGame.distractors.spawnPeripheralDistractor(0.8);
questGame.points = 100;
for (let k = 1; k <= 8; k++) {
  questGame.tick(200 + k * 50, 50);
}
if (!String(vrEegStripEl.getAttribute('value')).includes('LIVE EEG STREAM') ||
    !String(vrEegStripEl.getAttribute('value')).includes('ATT 92%')) {
  throw new Error(`FAIL: In-VR EEG strip should show LIVE EEG STREAM & ATT 92%, got ${vrEegStripEl.getAttribute('value')}`);
}

// 5. Verify Gift Haptics & Shield Wave Haptics + Impact Haptics
const hapticsBeforeEvents = hapticLog.length;
questGame.triggerShieldWave();
questGame.awardMidSessionGift();
questGame.lastImpact = -100;
questGame.onHit();
if (hapticLog.length - hapticsBeforeEvents < 3) {
  throw new Error(`FAIL: Expected haptics on Shield Wave, Mid-Session Gift & Impact, got ${hapticLog.length - hapticsBeforeEvents}`);
}

// 6. Expanded Level Progression (maxLevel = 24) & Gentle Early-Level Obstacle Severity
const lv1Profile = questGame.asteroids.getLevelSeverityProfile(1);
const lv18Profile = questGame.asteroids.getLevelSeverityProfile(18);
if (lv1Profile.speedMult >= 0.70 || lv1Profile.intervalMult <= 1.4 || lv1Profile.maxDensity !== 1 ||
    lv18Profile.speedMult <= lv1Profile.speedMult) {
  throw new Error(`FAIL: Level 1 severity should be gentle (speedMult < 0.7, maxDensity=1) and ramp by Lv18, got ${JSON.stringify(lv1Profile)} vs ${JSON.stringify(lv18Profile)}`);
}
// Verify Level 1 caps asteroid burst count at 1 even if low cognitive load requests density 3
questGame.asteroids.resetEmpty();
questGame.asteroids.spawnClock = 0;
questGame.asteroids.update(0.05, { x: 0, y: 0, z: 0 }, () => {}, () => {}, { level: 1, density: 3, speedScale: 1, intervalScale: 1 });
if (questGame.asteroids.asteroids.length !== 1) {
  throw new Error(`FAIL: Level 1 should cap spawn burst at 1 obstacle, got ${questGame.asteroids.asteroids.length}`);
}
// Advance levelUp cleanly up to maxLevel = 24 (1 -> 24, then caps at 24)
questGame.reset();
questGame.setState('playing');
questGame.familiarActive = false;
if (questGame.maxLevel !== 24) {
  throw new Error(`FAIL: Expected maxLevel === 24, got ${questGame.maxLevel}`);
}
for (let step = 0; step < 30; step++) {
  questGame.levelUp();
}
if (questGame.level !== 24) {
  throw new Error(`FAIL: Game levels should expand and cap at maxLevel 24, got ${questGame.level}`);
}

// Restore defaults cleanly
questGame.neuro.setSignalProvider(null);
questGame.ship.setHeadTiltAssist(false);
sceneEl.xrSession = null;
sceneEl.dispatchEvent({ type: 'exit-vr' });
console.log('PASS: Milestone 4 + Level 1-24 Gentle Ramp + 3rd-Person Oval Window Fixes verified!');

console.log('\n--- TEST 16: CALM WORKFLOW PACING, ANTI-OVERLAP, CONTINUE VS RESTART & WORKFLOW SETTINGS FORM ---');
const wfGame = Object.create(global.__component);
wfGame.init();

// 1. Verify Default is Relaxed Default and Classic Tempo is available as a preset
const defaults = wfGame.workflow.get();
if (wfGame.workflow.activePreset !== 'relaxed' ||
    defaults.maxHullHits !== 5 || defaults.shieldFocusSec !== 15 ||
    defaults.safeDockSustainedSec !== 10 || defaults.safeDockHitThreshold !== 3 ||
    defaults.eventGapSec !== 8 || defaults.progressPaceScale !== 0.4) {
  throw new Error(`FAIL: Unexpected Relaxed Default workflow settings: ${JSON.stringify(defaults)}`);
}
const classicEntry = wfGame.workflow.applyPreset('classic_emotiv');
if (!classicEntry || classicEntry.label !== 'Classic Tempo' ||
    classicEntry.values.maxHullHits !== 3 || classicEntry.values.progressPaceScale !== 1.0 ||
    classicEntry.values.obstacleSpeedScale !== 1.0 || classicEntry.values.obstacleIntervalScale !== 1.0 ||
    classicEntry.values.distractorRateScale !== 1.0 || classicEntry.values.shieldFocusSec !== 3.5 ||
    classicEntry.values.shieldCooldownSec !== 3 || classicEntry.values.shieldDodgeStreak !== 8 ||
    classicEntry.values.safeDockHitThreshold !== 2 || classicEntry.values.safeDockHitWindowSec !== 10 ||
    classicEntry.values.safeDockDurationSec !== 12 || classicEntry.values.eventGapSec !== 0) {
  throw new Error(`FAIL: Unexpected Classic Tempo preset settings: ${JSON.stringify(classicEntry)}`);
}
wfGame.applyWorkflowPreset('relaxed');

const upgradeBanner = document.getElementById('upgrade-toast-banner');
upgradeBanner.hidden = true;
wfGame.startFresh();
wfGame.skipGettingFamiliar();
if (upgradeBanner.hidden !== true) {
  throw new Error('FAIL: Ending Getting Familiar calibration must NOT show MID-SESSION UPGRADE banner right at game start!');
}
console.log('PASS: Warmup transitions smoothly into corridor with ZERO false upgrade/achievement banner');

// 2. Verify Long-Window Fatigue & Impact Tracking (2 quick hits OR 1 frame high fatigue must NOT ambush with Safe Dock)
wfGame.elapsed = 20.0; // Clear initial eventGapSec from warmup transition
wfGame.lastMajorEventTime = -100;
wfGame.lastSafeDockTime = -100;
wfGame.onHit();
wfGame.elapsed += 1.0;
wfGame.onHit();
if (wfGame.safeDockActive || wfGame.hits !== 2 || wfGame.state !== 'playing') {
  throw new Error(`FAIL: 2 hits should not force Safe Dock or end game early (safeDock=${wfGame.safeDockActive}, hits=${wfGame.hits}, state=${wfGame.state})`);
}
// Brief fatigue spike (2s) stays manual; sustained fatigue (>= 10s) triggers Safe Dock cleanly
wfGame.neuro.values.fatigue = 0.90;
for (let f = 0; f < 40; f++) { // 2.0s
  wfGame.ship.keys.add('KeyD');
  wfGame.tick(21000 + f * 50, 50);
}
if (wfGame.safeDockActive) {
  throw new Error('FAIL: 2s brief fatigue spike must NOT prematurely hijack player into Safe Dock');
}
for (let f = 0; f < 170; f++) { // +8.5s => >10s total sustained fatigue
  wfGame.ship.keys.add('KeyD');
  wfGame.tick(23000 + f * 50, 50);
  if (wfGame.safeDockActive) break;
}
if (!wfGame.safeDockActive) {
  throw new Error('FAIL: Sustained 10s+ high cognitive fatigue should trigger Safe Dock recovery cleanly');
}
wfGame.endSafeDock();
console.log('PASS: Safe Dock evaluates sustained fatigue & extended impact window instead of instant ambush');

// 3. Anti-Overlap Gap & Cooldown: Upgrade toast blocks immediate auto Shield Wave within eventGapSec
wfGame.neuro.values.fatigue = 0.15;
wfGame.neuro.values.attention = 0.90;
wfGame.neuro.values.distractionLevel = 0.85;
wfGame.awardMidSessionGift(); // fires upgrade toast & sets lastMajorEventTime = wfGame.elapsed
wfGame.neuro.effects.requiredFocusDuration = 0.2;
wfGame.lastShieldWaveTime = -100;
wfGame.tick(35000, 50);
wfGame.tick(35050, 50);
wfGame.tick(35100, 50);
wfGame.tick(35150, 50);
wfGame.tick(35200, 50);
if (wfGame.shieldWaveActive) {
  throw new Error('FAIL: Shield Wave must wait out eventGapSec / visible Upgrade Toast to avoid overlapping events');
}
console.log('PASS: Anti-overlap event gap prevents back-to-back banner/scenario collisions');

// 4. Hull Depletion ('breach') BEFORE Level 24 -> Continue Mission (Repair Hull) vs Restart (Distinct Actions)
wfGame.level = 6;
wfGame.progress = 42;
wfGame.points = 1250;
wfGame.passed = 44;
wfGame.shipUpgrades.wings = true;
wfGame.hits = 4;
wfGame.lastSafeDockTime = wfGame.elapsed; // cooldown prevents Safe Dock intercepting hit #5
wfGame.lastImpact = -100;
wfGame.onHit(); // 5th hit reaches maxHullHits (5)

const overlayTitle = document.getElementById('screen-title').textContent;
const startBtnText = document.getElementById('start-button').textContent;
const restartBtnEl = document.getElementById('restart-button');
if (wfGame.state !== 'breach' ||
    overlayTitle.toLowerCase().includes('complete') ||
    overlayTitle.toLowerCase().includes('accomplish') ||
    !startBtnText.includes('CONTINUE') ||
    restartBtnEl.hidden !== false) {
  throw new Error(`FAIL: Hull depletion before Lv24 must enter 'breach' with CONTINUE + RESTART buttons, got state=${wfGame.state}, title=${overlayTitle}, btn=${startBtnText}, restartHidden=${restartBtnEl.hidden}`);
}

// Continue Mission repairs hull, preserves Level/Progress/Points/Upgrades, & grants grace immunity
wfGame.ui.callbacks.onStart();
if (wfGame.state !== 'playing' || wfGame.hits !== 0 || wfGame.level !== 6 ||
    wfGame.points !== 1250 || !wfGame.shipUpgrades.wings || wfGame.recoveryGraceRemaining <= 2.0) {
  throw new Error(`FAIL: Continuing from breach must keep Level/Score/Upgrades and repair hull, got hits=${wfGame.hits}, lvl=${wfGame.level}, pts=${wfGame.points}`);
}

// Verify VR Menu reflects Breach state with Continue Mission vs Restart
wfGame.vrHud.setVisible(true);
wfGame.hits = 4;
wfGame.lastImpact = -100;
wfGame.recoveryGraceRemaining = 0;
wfGame.onHit();
const vrPrimaryLabel = document.getElementById('vr-menu-primary').getAttribute('data-label') || '';
const vrRestartLabel = document.getElementById('vr-menu-restart').getAttribute('data-label') || '';
if (!vrPrimaryLabel.includes('CONTINUE MISSION') || !vrRestartLabel.includes('RESTART')) {
  throw new Error(`FAIL: VR Menu in breach must offer distinct CONTINUE vs RESTART, got primary='${vrPrimaryLabel}', restart='${vrRestartLabel}'`);
}

// Restart from Level 1 resets everything cleanly
wfGame.ui.callbacks.onRestart();
if (wfGame.state !== 'playing' || wfGame.level !== 1 || wfGame.points !== 0 || wfGame.hits !== 0) {
  throw new Error(`FAIL: Restart action must reset cleanly to Level 1 / 0 pts, got lvl=${wfGame.level}, pts=${wfGame.points}`);
}
console.log('PASS: Hull Depletion shows recovery Continue vs Restart (never false Mission Complete) & preserves progress');

// 5. True Mission Accomplished ONLY after completing Level 24
wfGame.skipGettingFamiliar();
wfGame.level = 24;
wfGame.progress = 99;
wfGame.addProgress(2);
const accomplishedTitle = document.getElementById('screen-title').textContent;
if (wfGame.state !== 'completed' || !accomplishedTitle.includes('Accomplished')) {
  throw new Error(`FAIL: Completing Level 24 should enter 'completed' Mission Accomplished state, got state=${wfGame.state}, title=${accomplishedTitle}`);
}
wfGame.ui.callbacks.onStart(); // Continue Endless Flight
if (wfGame.state !== 'playing' || wfGame.level !== 24 || wfGame.hits !== 0) {
  throw new Error('FAIL: Continuing after Mission Accomplished should launch Endless Flight cleanly at Lv24');
}
console.log('PASS: True Mission Accomplished fires exclusively after finishing all 24 levels');

// 6. Start-Page "Game Workflow Settings" Toggle Button, Form Controls, Presets & Reset Defaults
wfGame.reset();
const wfEntry = document.getElementById('workflow-settings-entry');
const wfToggle = document.getElementById('workflow-settings-toggle');
const wfForm = document.getElementById('workflow-settings-form');
const wfHullSlider = document.getElementById('wf-max-hull');
const wfResetBtn = document.getElementById('workflow-reset-btn');
const wfDemoBtn = document.querySelectorAll('.workflow-profile-btn').find(b => b.dataset.wfPreset === 'testing');

if (wfEntry.hidden !== false || !wfForm) {
  throw new Error('FAIL: Game Workflow Settings entry should be visible on the first setup page');
}
wfToggle.dispatchEvent({ type: 'click', stopPropagation() {} });
if (wfForm.hidden !== false) {
  throw new Error('FAIL: Clicking Workflow Settings button should open settings form');
}
wfDemoBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (wfGame.workflowSettings.shieldFocusSec !== 5 || wfGame.workflowSettings.progressPaceScale !== 1.4) {
  throw new Error('FAIL: Selecting Fast QA/Demo preset should update game workflow parameters immediately');
}
wfHullSlider.value = '9';
wfHullSlider.dispatchEvent({ type: 'change' });
if (wfGame.maxHullHits !== 9 || document.getElementById('hits').textContent !== '0 / 9') {
  throw new Error(`FAIL: Workflow form hull slider should update maxHullHits to 9 & HUD readout, got max=${wfGame.maxHullHits}, hud=${document.getElementById('hits').textContent}`);
}
wfResetBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (wfGame.workflow.activePreset !== 'relaxed' || wfGame.maxHullHits !== 5 || wfGame.workflowSettings.shieldFocusSec !== 15) {
  throw new Error(`FAIL: Reset Workflow Defaults should restore Relaxed Default (maxHullHits=5, shieldFocusSec=15), got preset=${wfGame.workflow.activePreset}, max=${wfGame.maxHullHits}, focus=${wfGame.workflowSettings.shieldFocusSec}`);
}
const wfClassicBtn = document.querySelectorAll('.workflow-profile-btn').find(b => b.dataset.wfPreset === 'classic_emotiv');
wfClassicBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
if (wfGame.maxHullHits !== 3 || wfGame.workflowSettings.shieldFocusSec !== 3.5 || wfGame.workflow.getActivePresetLabel() !== 'Classic Tempo') {
  throw new Error('FAIL: Selecting Classic Tempo preset should apply maxHullHits=3, shieldFocusSec=3.5, label=Classic Tempo');
}
wfGame.applyWorkflowPreset('relaxed');
const wfHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
if (!wfHtml.includes('id="workflow-settings-toggle"') || !wfHtml.includes('Game Workflow Settings')) {
  throw new Error('FAIL: index.html must include Game Workflow Settings toggle button & form at bottom of start window');
}
console.log('PASS: Start-page Game Workflow Settings button, form sliders, presets & Reset Defaults verified');

console.log('\n--- TEST 17: QUEST 3 BUGFIXES, EEG CALIBRATION, RAY ALIGNMENT, PAUSE NEURO PANEL, 360° CABIN & AFT PERSISTENCE ---');
questGame.remove();
wfGame.remove();
const q3Game = Object.create(global.__component);
q3Game.init();

const vrHtmlCheck = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

// 1. Zero left/right peripheral red/blue edge strips in ALL VR views
if (vrHtmlCheck.includes('id="vr-peripheral-left"') || vrHtmlCheck.includes('id="vr-peripheral-right"')) {
  throw new Error('FAIL: Left and right blue/red glass strips (#vr-peripheral-left/right) must be removed from index.html');
}
sceneEl.dispatchEvent({ type: 'enter-vr' });
q3Game.vrHud.setPeripheralGlow(0.95);
if (q3Game.vrHud.peripheralBarsAllowed !== false) {
  throw new Error('FAIL: peripheralBarsAllowed must remain permanently false in all VR views');
}
q3Game.ui.callbacks.onSelectVrView('third-person');
if (q3Game.vrHud.peripheralBarsAllowed !== false) {
  throw new Error('FAIL: peripheralBarsAllowed must remain false in 3rd-person VR view');
}
q3Game.ui.callbacks.onSelectVrView('first-person');

// 2. Controller Ray Alignment calibrated for Meta Quest 3 Touch Plus downward grip offset
if (!vrHtmlCheck.includes('origin: -0.0065 -0.0186 -0.05; direction: -0.1239 -0.5944 -0.7946')) {
  throw new Error('FAIL: index.html #right-hand raycaster must carry Meta Quest 3 Touch Plus pointer origin & direction');
}
q3Game.xrInput.setMenuPointerActive(true);
const rcActiveStr = String(rightHand.getAttribute('raycaster') || '');
if (!rcActiveStr.includes('direction: -0.1239 -0.5944 -0.7946') || !rcActiveStr.includes('showLine: true')) {
  throw new Error(`FAIL: setMenuPointerActive(true) must preserve calibrated Quest 3 ray direction, got ${rcActiveStr}`);
}
rightHand.dispatchEvent({
  type: 'controllermodelready',
  detail: { rayOrigin: { origin: { x: -0.01, y: -0.02, z: -0.06 }, direction: { x: -0.1, y: -0.55, z: -0.82 } } }
});
const rcDynamicStr = String(rightHand.getAttribute('raycaster') || '');
if (!rcDynamicStr.includes('direction: -0.1 -0.55 -0.82')) {
  throw new Error(`FAIL: controllermodelready should dynamically adopt profile rayOrigin, got ${rcDynamicStr}`);
}

// 3. Pre-Flight Calibration Mode Selector: Standard Timed vs EEG Baseline Unlimited (KeyK, Quest [B], VR Menu)
if (q3Game.calibrationMode !== 'standard') {
  throw new Error(`FAIL: Default calibrationMode should be standard, got ${q3Game.calibrationMode}`);
}
window.dispatchEvent({ type: 'keydown', code: 'KeyK', preventDefault() {} });
if (q3Game.calibrationMode !== 'eeg') {
  throw new Error('FAIL: KeyK in ready state should toggle calibrationMode to eeg');
}
rightHand.dispatchEvent({ type: 'bbuttondown' });
if (q3Game.calibrationMode !== 'standard') {
  throw new Error('FAIL: Quest Right [B] in ready state should toggle calibrationMode back to standard');
}
const vrMenuCalibEl = document.getElementById('vr-menu-calib');
vrMenuCalibEl.setAttribute('data-vr-action', 'calib:toggle');
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [vrMenuCalibEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });
if (q3Game.calibrationMode !== 'eeg') {
  throw new Error('FAIL: VR menu card calib:toggle should switch calibrationMode to eeg');
}

// Start flight in EEG Calibration mode -> no time limit until manual Space / [A] / isEegCalibrationFinished
q3Game.startFresh();
if (!q3Game.familiarActive || q3Game.isEegCalibrationFinished() !== false) {
  throw new Error('FAIL: EEG calibration mode should enter obstacle-free calibration with isEegCalibrationFinished() === false');
}
for (let i = 0; i < 650; i++) {
  q3Game.tick(1000 + i * 50, 50); // 32.5 simulated seconds
}
if (!q3Game.familiarActive || q3Game.asteroids.asteroids.length !== 0) {
  throw new Error('FAIL: EEG Baseline Calibration must have NO time limit and remain obstacle-free until manual finish');
}
const eegCountdownTxt = document.getElementById('familiar-countdown-sec').textContent || '';
if (!eegCountdownTxt.includes('UNLIMITED')) {
  throw new Error(`FAIL: EEG Calibration banner should show UNLIMITED elapsed timer, got "${eegCountdownTxt}"`);
}
window.dispatchEvent({ type: 'keydown', code: 'Space', preventDefault() {} });
if (q3Game.familiarActive) {
  throw new Error('FAIL: Pressing Space must manually finish EEG calibration');
}
// Verify future EEG completion hook also finishes automatically when signaled in EEG mode
q3Game.applyCalibrationModeSelection('eeg');
q3Game.startFresh();
q3Game.markEegCalibrationComplete(true);
if (q3Game.familiarActive) {
  throw new Error('FAIL: markEegCalibrationComplete(true) should conclude EEG calibration cleanly when connected');
}

// 4. Side Judge Neuro-Simulation Panel in VR: hidden in playing/ready, visible ONLY on Pause & ray-clickable
const vrNeuroPanelEl = document.getElementById('vr-neuro-panel');
if (vrNeuroPanelEl.getAttribute('visible') === true) {
  throw new Error('FAIL: #vr-neuro-panel must remain hidden during active playing flight');
}
q3Game.togglePause();
if (q3Game.state !== 'paused' || vrNeuroPanelEl.getAttribute('visible') !== true) {
  throw new Error('FAIL: #vr-neuro-panel must appear on the side ONLY when paused in VR');
}
const baseAtt = q3Game.neuro.values.attention;
const decAttEl = document.getElementById('vr-neuro-dec-attention');
decAttEl.setAttribute('data-vr-action', 'neuro:dec:attention');
const incDistEl = document.getElementById('vr-neuro-inc-distractionLevel');
incDistEl.setAttribute('data-vr-action', 'neuro:inc:distractionLevel');
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [decAttEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [incDistEl] } });
rightHand.dispatchEvent({ type: 'triggerdown' });
rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });
if (q3Game.neuro.values.attention >= baseAtt - 0.15) {
  throw new Error(`FAIL: Paused VR Judge Neuro dec:attention should lower attention, got ${q3Game.neuro.values.attention}`);
}
q3Game.startOrResume();
if (vrNeuroPanelEl.getAttribute('visible') === true) {
  throw new Error('FAIL: Resuming flight must hide #vr-neuro-panel immediately out of active play');
}

// 5. True 360° Low-Attention Mist Sphere around pilot head + Enclosed vs Minimal 360° Cabin Toggle
q3Game.neuro.values.attention = 0.20;
q3Game.tick(2000, 50);
const fogSphereEl = document.getElementById('vr-windshield-fog');
if (fogSphereEl.getAttribute('visible') !== true || Number(fogSphereEl.getAttribute('material')) === 0) {
  throw new Error('FAIL: Low attention in 1st-person VR must activate the 360° mist sphere around the head');
}
const cabinEncEl = document.getElementById('vr-cabin-enclosure');
if (q3Game.workflowSettings.firstPersonCabinStyle !== 'enclosed' || cabinEncEl.getAttribute('visible') !== true) {
  throw new Error('FAIL: 1st-person VR should default to Enclosed 360° Cabin showing #vr-cabin-enclosure');
}
const cabinBackTrim = document.getElementById('vr-cabin-trim-back');
q3Game.ui.callbacks.onSelectShip('2');
if (cabinBackTrim.getAttribute('material.color') !== '#2de69c') {
  throw new Error('FAIL: Enclosed 360° cabin trim should theme to selected Ship 2 emerald palette');
}
const cabinStyleSelect = document.getElementById('wf-cabin-style');
cabinStyleSelect.value = 'minimal';
cabinStyleSelect.dispatchEvent({ type: 'change' });
if (q3Game.workflowSettings.firstPersonCabinStyle !== 'minimal' || cabinEncEl.getAttribute('visible') === true) {
  throw new Error('FAIL: Selecting minimal in workflow form should hide #vr-cabin-enclosure while keeping yoke & glass');
}
cabinStyleSelect.value = 'enclosed';
cabinStyleSelect.dispatchEvent({ type: 'change' });

// 6. Passed Asteroids & Distractors Stay Visible Aft Behind Player in 360° VR + Distractor Storm Space Variety
const aftAsteroids = new AsteroidField(document.getElementById('asteroid-field'));
aftAsteroids.spawnClock = 999;
let avoidedCount = 0;
aftAsteroids.spawn(2.8, 4.0, 2.0);
aftAsteroids.update(0.1, { x: 0, y: 0 }, () => {}, () => { avoidedCount++; }, { vr360: true, speedScale: 1, intervalScale: 999 });
aftAsteroids.asteroids[0].element.object3D.position.z = 18.0;
aftAsteroids.update(0.05, { x: 0, y: 0 }, () => {}, () => { avoidedCount++; }, { vr360: true, speedScale: 1, intervalScale: 999 });
if (avoidedCount !== 1 || aftAsteroids.asteroids.length !== 1) {
  throw new Error(`FAIL: In 360° VR passed asteroids must count avoided once and remain visible aft (z=18), avoided=${avoidedCount}, len=${aftAsteroids.asteroids.length}`);
}
aftAsteroids.asteroids[0].element.object3D.position.z = 35.0;
aftAsteroids.update(0.05, { x: 0, y: 0 }, () => {}, () => { avoidedCount++; }, { vr360: true, speedScale: 1, intervalScale: 999 });
if (aftAsteroids.asteroids.length !== 0) {
  throw new Error('FAIL: Passed asteroids in vr360 mode should cull cleanly once beyond z > 34 aft');
}

const stormDistractors = new DistractorSystem(document.getElementById('distractor-field'), null, document.createElement('div'));
stormDistractors.setSurround360(true);
const kindCounts = { spacecraft: 0, meteor: 0, other: 0 };
for (let i = 0; i < 60; i++) {
  const d = stormDistractors.spawnPeripheralDistractor(0.90);
  if (!d) continue;
  if (d.type === 'spacecraft') kindCounts.spacecraft++;
  else if (d.type === 'meteor') kindCounts.meteor++;
  else kindCounts.other++;
  if (i === 0) {
    d.el.object3D.position.z = 52;
    stormDistractors.animateDistractors(0.05);
    if (d.el.object3D.position.z > 82 || stormDistractors.distractors.indexOf(d) === -1) {
      throw new Error('FAIL: 360° VR distractor at z=52 should remain visible aft behind player up to z=82');
    }
  }
}
if (kindCounts.spacecraft === 0 || kindCounts.meteor === 0) {
  throw new Error(`FAIL: Distractor Storm should spawn space-like spacecraft & meteor varieties, got ${JSON.stringify(kindCounts)}`);
}
stormDistractors.clearAll();
q3Game.remove();

console.log('PASS: All 8 Quest 3 fixes, EEG Baseline Calibration, Ray Alignment, Pause Neuro Panel, 360° Cabin & Aft Visibility verified!');

console.log('\n--- TEST 18: QUEST 3 AUTO HAND GESTURES, ANDROID 360° STREAM LOCK / COMPACT UI & SHIP-SPECIALIZED CABINS ---');
setMockUserAgent('Mozilla/5.0 (Linux; Android 12; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/31.0 Chrome/120.0.0.0 Mobile VR Safari/537.36');
const handGame = Object.create(global.__component);
handGame.init();
const leftHandTrackEl = document.getElementById('left-hand-tracking');
const rightHandTrackEl = document.getElementById('right-hand-tracking');

// 1. Default input mode = 'auto' (Controllers Default; Hands turn on ONLY when controllers absent)
if (handGame.workflowSettings.xrInputMode !== 'auto' || handGame.xrInput.activeInputSource !== 'controllers') {
  throw new Error(`FAIL: Default XR input mode should be auto with controllers active, got pref=${handGame.workflowSettings.xrInputMode}, active=${handGame.xrInput.activeInputSource}`);
}
sceneEl.xrSession = { inputSources: [{ gamepad: { axes: [0, 0, 0, 0] }, profiles: ['meta-quest-touch-plus'] }, { hand: {} }] };
sceneEl.dispatchEvent({ type: 'enter-vr' });
if (handGame.xrInput.activeInputSource !== 'controllers' || rightHandTrackEl.getAttribute('visible') !== false) {
  throw new Error('FAIL: Controllers MUST override hands when any controller is connected in auto mode');
}
// Remove controllers, keep hand source -> Auto-switch to hand gestures (even if a profileless gaze source exists!)
sceneEl.xrSession = { inputSources: [{ hand: {} }, { hand: {} }, { targetRayMode: 'gaze', profiles: [] }] };
handGame.xrInput.evaluateInputSources();
const rightHandRayEl = document.getElementById('right-hand-ray');
if (handGame.xrInput.activeInputSource !== 'hands' ||
    rightHandTrackEl.getAttribute('visible') !== true ||
    rightHandRayEl.getAttribute('visible') !== true ||
    document.getElementById('right-hand').getAttribute('visible') !== false) {
  throw new Error('FAIL: Hand gestures must auto-activate ONLY when controllers are not found');
}
// Reconnect controller -> Seamlessly switch back to controllers
sceneEl.xrSession = { inputSources: [{ gamepad: {}, profiles: ['oculus-touch-v3'] }] };
handGame.xrInput.evaluateInputSources();
if (handGame.xrInput.activeInputSource !== 'controllers') {
  throw new Error('FAIL: Connecting a controller should switch auto mode back to controllers immediately');
}

// 2. Developer setting #wf-xr-input-mode can force 'hands' or 'controllers'
const xrModeSelect = document.getElementById('wf-xr-input-mode');
xrModeSelect.value = 'hands';
xrModeSelect.dispatchEvent({ type: 'change' });
if (handGame.workflowSettings.xrInputMode !== 'hands' || handGame.xrInput.activeInputSource !== 'hands') {
  throw new Error('FAIL: Developer XR Input Mode setting = hands must force hand gesture mode');
}

// Test Hand Ray (dedicated #right-hand-ray) + Pinch UI click, Right Pinch+Drag Virtual Air-Joystick (WebXR refSpace), & Left Pinch Pause/Skip
const vrShip3Card = document.getElementById('vr-menu-ship-3');
vrShip3Card.setAttribute('data-vr-action', 'ship:3');
rightHandRayEl.dispatchEvent({
  type: 'raycaster-intersection',
  detail: { els: [vrShip3Card], intersections: [{ point: { x: 0.38, y: 0.26, z: -1.07 } }] }
});
rightHandTrackEl.dispatchEvent({ type: 'pinchstarted', detail: { position: { x: 0.2, y: 1.0, z: -0.4 } } });
rightHandTrackEl.dispatchEvent({ type: 'pinchended' });
rightHandRayEl.dispatchEvent({ type: 'raycaster-intersection-cleared' });
if (handGame.selectedShip !== '3') {
  throw new Error(`FAIL: Hand ray + pinchstarted should select Ship 3 in VR menu, got ${handGame.selectedShip}`);
}

// Verify WebXR targetRaySpace pose alignment updates #right-hand-ray directly (not stuck at 0,0,0!)
const mockRayPose = {
  transform: {
    position: { x: 0.22, y: 0.08, z: -0.35 },
    orientation: { x: 0.05, y: -0.10, z: 0.0, w: 0.9937 }
  }
};
sceneEl.xrSession = {
  inputSources: [{
    handedness: 'right',
    hand: {
      get: (name) => ({ name })
    },
    targetRaySpace: {}
  }]
};
sceneEl.renderer = {
  xr: {
    getFrame: () => ({
      getPose: () => mockRayPose,
      getJointPose: (sp) => {
        if (sp.name === 'thumb-tip') return { transform: { position: { x: 0.21, y: 0.08, z: -0.38 } } };
        if (sp.name === 'index-finger-tip') return { transform: { position: { x: 0.22, y: 0.09, z: -0.38 } } };
        if (sp.name === 'wrist') return { transform: { position: { x: 0.24, y: 0.00, z: -0.25 } } };
        return null;
      }
    }),
    getReferenceSpace: () => ({})
  }
};
rightHandRayEl.object3D.quaternion = { x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } };
handGame.xrInput.updateHandFrame();
if (Math.abs(rightHandRayEl.object3D.position.x - 0.22) > 0.01 ||
    Math.abs(rightHandRayEl.object3D.position.z - (-0.35)) > 0.01 ||
    Math.abs(rightHandRayEl.object3D.quaternion.y - (-0.10)) > 0.01) {
  throw new Error(`FAIL: #right-hand-ray must follow WebXR targetRaySpace pose, got pos=${JSON.stringify(rightHandRayEl.object3D.position)}, quat=${JSON.stringify(rightHandRayEl.object3D.quaternion)}`);
}

// Verify thumb-tip / index-finger-tip fallback ray points from pinch midpoint forward along aim vector
const fallbackRay = handGame.xrInput.computeHandRayPoseFromJoints({
  thumbTip: { x: 0.20, y: 0.00, z: -0.40 },
  indexTip: { x: 0.22, y: 0.02, z: -0.40 },
  wrist: { x: 0.22, y: -0.06, z: -0.24 }
}, 'right', { x: 0, y: 0, z: 0 }, 0);
if (!fallbackRay || Math.abs(fallbackRay.position.x - 0.21) > 0.001 || fallbackRay.direction.z >= -0.5) {
  throw new Error(`FAIL: Joint fallback ray must originate at thumb/index midpoint and aim forward (-Z), got ${JSON.stringify(fallbackRay)}`);
}

// Start flight & skip warmup with Left Hand quick pinch
handGame.startFresh();
if (rightHandRayEl.getAttribute('visible') === true) {
  throw new Error('FAIL: Hand ray line must hide automatically during active flight');
}
leftHandTrackEl.dispatchEvent({ type: 'pinchstarted', detail: { position: { x: -0.2, y: 1.0, z: -0.4 } } });
leftHandTrackEl.dispatchEvent({ type: 'pinchended' });
if (handGame.familiarActive) {
  throw new Error('FAIL: Left-hand pinch during Getting Familiar should skip warmup immediately');
}

// Right-hand hold pinch + move uses WebXR refSpace coordinates directly (NO double-subtraction of ship/rig position!)
handGame.xrInput.latestPinchMid.right = null;
handGame.xrInput.latestPinchDist.right = null;
handGame.ship.camera.position.set(1.5, 0.8, -0.15);
rightHandTrackEl.dispatchEvent({ type: 'pinchstarted', detail: { position: { x: 0.20, y: -0.05, z: -0.40 } } });
// Ship moves substantially in world space while hand stays shifted +0.075m right / +0.055m up in refSpace
handGame.ship.camera.position.set(5.2, 2.4, -0.15);
for (let step = 0; step < 6; step++) {
  rightHandTrackEl.dispatchEvent({ type: 'pinchmoved', detail: { position: { x: 0.275, y: 0.005, z: -0.40 } } });
}
if (handGame.ship.analogInput.x <= 0.70 || handGame.ship.analogInput.y <= 0.50) {
  throw new Error(`FAIL: Right-hand pinch+move steering must NOT subtract rig position and should stay strong & smooth, got (${handGame.ship.analogInput.x}, ${handGame.ship.analogInput.y})`);
}
// Flicker hysteresis: transient 2.4cm drop (<= 3.6cm) must NOT cancel active steering; 4.5cm release MUST zero immediately
handGame.xrInput.latestPinchDist.right = 0.024;
rightHandTrackEl.dispatchEvent({ type: 'pinchended' });
if (handGame.ship.analogInput.x <= 0.50) {
  throw new Error(`FAIL: Transient 2.4cm pinch flicker must not cut off steering, got x=${handGame.ship.analogInput.x}`);
}
handGame.xrInput.latestPinchDist.right = 0.045;
rightHandTrackEl.dispatchEvent({ type: 'pinchended' });
if (handGame.ship.analogInput.x !== 0 || handGame.ship.analogInput.y !== 0) {
  throw new Error('FAIL: Releasing right pinch past hysteresis must zero analog steering immediately');
}
sceneEl.renderer = null;

// 3. Curved Architectural Cabin & Ship-Specific Specialized Interiors (Ships 1, 2, 3)
const spec1 = document.getElementById('vr-cabin-spec-1');
const spec2 = document.getElementById('vr-cabin-spec-2');
const spec3 = document.getElementById('vr-cabin-spec-3');
handGame.ui.callbacks.onSelectShip('1');
if (spec1.getAttribute('visible') !== true || spec2.getAttribute('visible') === true || spec3.getAttribute('visible') === true) {
  throw new Error('FAIL: Ship 1 enclosed cabin must show only #vr-cabin-spec-1 specialized interior');
}
handGame.ui.callbacks.onSelectShip('2');
if (spec2.getAttribute('visible') !== true || spec1.getAttribute('visible') === true || spec3.getAttribute('visible') === true) {
  throw new Error('FAIL: Ship 2 enclosed cabin must show only #vr-cabin-spec-2 specialized interior');
}
handGame.ui.callbacks.onSelectShip('3');
if (spec3.getAttribute('visible') !== true || spec1.getAttribute('visible') === true || spec2.getAttribute('visible') === true) {
  throw new Error('FAIL: Ship 3 enclosed cabin must show only #vr-cabin-spec-3 specialized interior');
}
const cabinHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
if (!cabinHtml.includes('id="vr-cabin-rib-fore"') || !cabinHtml.includes('id="vr-cabin-chamfer-l"') ||
    !cabinHtml.includes('hand-tracking-controls=')) {
  throw new Error('FAIL: index.html missing curved cabin ribs/chamfers or hand-tracking-controls entities');
}
const readmeDoc = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
if (!readmeDoc.includes('Hand Gestures') || !readmeDoc.includes('What Hand Gestures Cannot Do')) {
  throw new Error('FAIL: README.md must document Quest 3 Hand Gestures and their limitations vs controllers');
}
handGame.remove();
sceneEl.xrSession = null;

// 4. Android 360° Single-Stream Lock (no gyro vs compass infinite loop) + non-touch look-controls + Compact CSS
setMockUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
const andFixGame = Object.create(global.__component);
andFixGame.init();
const camAttrAndroid = String(document.getElementById('main-camera').getAttribute('look-controls') || '');
if (!camAttrAndroid.includes('enabled: true') || !camAttrAndroid.includes('touchEnabled: false')) {
  throw new Error(`FAIL: Android 360° look-controls should set touchEnabled: false while keeping enabled: true, got ${camAttrAndroid}`);
}
global.window.dispatchEvent({ type: 'deviceorientation', absolute: false, alpha: 30, beta: 78, gamma: 0 });
global.window.dispatchEvent({ type: 'deviceorientation', absolute: false, alpha: 35, beta: 78, gamma: 0 });
// Interleave wildly offset magnetometer deviceorientationabsolute -> MUST be ignored to avoid spin loop!
for (let k = 0; k < 10; k++) {
  global.window.dispatchEvent({ type: 'deviceorientationabsolute', absolute: true, alpha: 245, beta: 78, gamma: 0 });
}
for (let s = 0; s < 10; s++) andFixGame.tick(200 + s * 40, 40);
if (Math.abs(andFixGame.ship.camera.rotation.y) > 0.25) {
  throw new Error(`FAIL: Conflicting deviceorientationabsolute compass events caused yaw jump/loop: ${andFixGame.ship.camera.rotation.y}`);
}
const andCss = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');
if (!andCss.includes('body.android-device #neuro-panel details[open]') ||
    !andCss.includes('width: min(192px, 47vw)')) {
  throw new Error('FAIL: style.css must compress Android panels/HUD so game view stays visible');
}
andFixGame.remove();

console.log('PASS: Quest 3 Hand Gestures, Android 360° Stream Lock / Compact UI & Ship-Specialized 360° Cabins verified!');

// Restore navigator
if (origNavDesc) {
  Object.defineProperty(global, 'navigator', origNavDesc);
} else {
  delete global.navigator;
}

console.log('\n--- TEST 19: MUSE 2 LIVE EEG + QUEST 3 INTEGRATION (FIRST-PAGE URL, REPLAY, CALIBRATION & VR HUD) ---');
(async () => {
  const museGame = Object.create(global.__component);
  museGame.init();
  const neuro = museGame.neuro;

  // 1. LiveEEG initializes inactive in simulator mode
  if (!neuro.live || neuro.live.active) {
    throw new Error('FAIL: LiveEEG should initialize inactive');
  }
  if (neuro.acquisition.sourceMode !== 'simulator') {
    throw new Error(`FAIL: Initial sourceMode should be simulator, got ${neuro.acquisition.sourceMode}`);
  }

  // 2. EEG Server URL normalization & mixed-content guard (Option 1 same-origin & Option 2 Cloudflare HTTPS)
  const serverInput = document.getElementById('eeg-server-url');
  serverInput.value = '';
  if (neuro.live.resolveApiBase().base !== '') {
    throw new Error('FAIL: Blank EEG server URL must resolve to same-origin empty string');
  }
  serverInput.value = 'https://demo-muse.trycloudflare.com/';
  if (neuro.live.resolveApiBase().base !== 'https://demo-muse.trycloudflare.com') {
    throw new Error('FAIL: Trailing slash should be stripped from HTTPS tunnel URL');
  }
  serverInput.value = 'not-a-url';
  if (neuro.live.resolveApiBase().ok !== false) {
    throw new Error('FAIL: Invalid EEG server URL should be rejected');
  }
  const origLocation = global.window.location;
  global.window.location = { protocol: 'https:' };
  serverInput.value = 'http://192.168.1.25:8001';
  if (neuro.live.resolveApiBase().ok !== false) {
    throw new Error('FAIL: Plain http:// EEG server URL must be blocked on HTTPS pages');
  }
  global.window.location = origLocation;
  serverInput.value = '';

  // 3. Enter VR and confirm live lock drives VR HUD EEG strip, disables Start, shows Continue-without-EEG, preserves non-EEG params
  sceneEl.dispatchEvent({ type: 'enter-vr' });
  const vrEegStrip = document.getElementById('vr-hud-eeg-strip');
  const skipBtn = document.getElementById('eeg-preflight-skip');

  global.performance = global.performance || { now: () => Date.now() };
  neuro.setShortcutsEnabled(true);
  neuro.live.active = true;
  neuro.live.ready = false;
  neuro.live.manual = { attention: 0.70, cognitiveLoad: 0.40 };
  neuro.setReplayScores({ attention: 0.62, cognitiveLoad: 0.35 }, true);
  neuro.live.update({
    status: 'baseline_calibration',
    baselineWindows: 12,
    baselineTarget: 60,
    source: 'recording',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: null, cognitiveLoad: null }
  });
  museGame.updateHud();

  if (!museGame.ui.button.disabled || skipBtn.hidden !== false) {
    throw new Error('FAIL: While calibrating live EEG, BEGIN FLIGHT must be disabled and Continue-without-EEG must be visible');
  }
  if (!neuro.inputs.attention.disabled || !neuro.inputs.cognitiveLoad.disabled) {
    throw new Error('FAIL: Attention and cognitiveLoad sliders must be disabled while live EEG is active');
  }
  if (!String(vrEegStrip.getAttribute('value')).includes('LIVE EEG STREAM')) {
    throw new Error(`FAIL: VR HUD EEG strip should reflect LIVE EEG STREAM, got ${vrEegStrip.getAttribute('value')}`);
  }
  if (museGame.isEegCalibrationFinished()) {
    throw new Error('FAIL: isEegCalibrationFinished must remain false before live baseline completes');
  }

  const stateBeforeStart = museGame.state;
  museGame.startFresh();
  if (museGame.state !== stateBeforeStart) {
    throw new Error('FAIL: startFresh must return early when live EEG is active and not ready');
  }

  // Locked shortcuts & VR paused neuro steppers must not throw or overwrite live EEG values
  const lockedShortcutResult = neuro.handleKeyboardEvent({ shiftKey: false }, 'Digit1');
  if (lockedShortcutResult !== null || Math.abs(neuro.getAttention() - 0.62) > 0.001) {
    throw new Error(`FAIL: Locked attention shortcut must return null without modifying live attention (res=${lockedShortcutResult}, att=${neuro.getAttention()}, active=${neuro.live.active})`);
  }
  neuro.applyPreset('flow');
  if (Math.abs(neuro.getAttention() - 0.62) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.35) > 0.001 ||
      Math.abs(neuro.getRelaxation() - 0.75) > 0.001) {
    throw new Error('FAIL: applyPreset must preserve live attention/load while updating relaxation');
  }
  neuro.resetValues();
  if (Math.abs(neuro.getAttention() - 0.62) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.35) > 0.001 ||
      Math.abs(neuro.getRelaxation() - neuro.defaults.relaxation) > 0.001) {
    throw new Error('FAIL: resetValues must preserve live attention/load while resetting relaxation');
  }

  // Live EEG reporting ready completes calibration hook & enables launch; Continue-without-EEG stops cleanly
  global.performance = global.performance || { now: () => Date.now() };
  neuro.live.update({
    status: 'ready',
    sequence: 1,
    baselineWindows: 60,
    baselineTarget: 60,
    source: 'recording',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: 0.62, cognitiveLoad: 0.35 }
  });
  if (museGame.ui.button.disabled || !neuro.live.ready || !museGame.isEegCalibrationFinished()) {
    throw new Error('FAIL: Ready live EEG must enable BEGIN FLIGHT and satisfy isEegCalibrationFinished()');
  }
  neuro.live.onSkip();
  museGame.updateHud();
  if (museGame.ui.button.disabled || neuro.acquisition.sourceMode !== 'simulator' ||
      !String(vrEegStrip.getAttribute('value')).includes('SIMULATOR') ||
      Math.abs(neuro.getAttention() - 0.70) > 0.001) {
    throw new Error('FAIL: Continue-without-EEG must return to simulator mode and restore manual values');
  }
  sceneEl.dispatchEvent({ type: 'exit-vr' });

  // 4. Invalid JSONL files rejected gracefully
  await neuro.loadReplay({ text: async () => 'not-json' });
  if (neuro.replay !== null || !String(neuro.replayStatus.textContent).includes('valid EEG features JSONL')) {
    throw new Error('FAIL: Invalid JSONL should be rejected with status message');
  }
  await neuro.loadReplay({ text: async () => JSON.stringify({ windowEndLsl: 1, status: 'warmup', parameters: { attention: null, cognitiveLoad: null } }) });
  if (neuro.replay !== null || !String(neuro.replayStatus.textContent).includes('No ready scores')) {
    throw new Error('FAIL: JSONL without ready frames should be rejected');
  }
  await neuro.loadReplay({
    text: async () => [
      { windowEndLsl: 10.0, status: 'ready', parameters: { attention: 0.4, cognitiveLoad: 0.6 } },
      { windowEndLsl: 9.5, status: 'ready', parameters: { attention: 0.5, cognitiveLoad: 0.5 } }
    ].map(x => JSON.stringify(x)).join('\n')
  });
  if (neuro.replay !== null || !String(neuro.replayStatus.textContent).includes('increasing EEG timestamps')) {
    throw new Error('FAIL: Non-increasing timestamps should be rejected');
  }

  // 5. Valid JSONL replay timeline, 2s hold, default fallback, rewind, and finish
  const sampleJsonl = [
    { windowEndLsl: 100.0, status: 'warmup', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 100.5, status: 'ready', parameters: { attention: 0.88, cognitiveLoad: 0.22 } },
    { windowEndLsl: 101.0, status: 'signal_rejected', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 103.0, status: 'signal_rejected', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 103.5, status: 'ready', parameters: { attention: 0.30, cognitiveLoad: 0.80 } }
  ].map(x => JSON.stringify(x)).join('\n');

  neuro.adjustParameter('attention', -0.10); // manual 0.60
  await neuro.loadReplay({ text: async () => sampleJsonl });
  if (!neuro.replay || neuro.replay.timeline.length !== 4 || neuro.acquisition.sourceMode !== 'stream') {
    throw new Error('FAIL: Replay should start at first ready frame in stream mode');
  }
  neuro.updateReplay(0.5);
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.22) > 0.001) {
    throw new Error('FAIL: Replay did not apply first ready frame');
  }
  neuro.updateReplay(1.0);
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001) {
    throw new Error('FAIL: Replay should hold last valid score within 2s window');
  }
  neuro.updateReplay(1.0);
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001) {
    throw new Error('FAIL: Replay should still hold score at 1.5s');
  }
  neuro.updateReplay(0.5);
  if (Math.abs(neuro.getAttention() - neuro.defaults.attention) > 0.001 ||
      Math.abs(neuro.getCognitiveLoad() - neuro.defaults.cognitiveLoad) > 0.001) {
    throw new Error('FAIL: Replay must fall back to defaults after 2s without valid frames');
  }
  neuro.updateReplay(0.5);
  if (Math.abs(neuro.getAttention() - 0.30) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.80) > 0.001) {
    throw new Error('FAIL: Replay did not recover on subsequent ready frame');
  }
  neuro.updateReplay(1.0);
  if (!neuro.replay.finished || Math.abs(neuro.getAttention() - 0.60) > 0.001 ||
      neuro.acquisition.sourceMode !== 'simulator') {
    throw new Error('FAIL: Replay finish must restore manual values and simulator mode');
  }
  neuro.resetTracking();
  if (neuro.replay.finished || neuro.replay.index !== 0) {
    throw new Error('FAIL: resetTracking must rewind finished replay');
  }
  neuro.applyPreset('flow');
  if (neuro.replay !== null) {
    throw new Error('FAIL: applyPreset must clear active replay');
  }
  museGame.remove();
  console.log('PASS: Muse 2 + Quest 3 integration (URL guard, preflight skip, VR HUD live mode, replay & fallback) verified!');

  console.log('\n--- TEST 20: FIRST-PAGE MUSE 2 ORDER & 60-WINDOW VR BASELINE CALIBRATION FLOW ---');
  const orderHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const museCardPos = orderHtml.indexOf('id="eeg-preflight-card"');
  const shipSelectPos = orderHtml.indexOf('id="preflight-selection"');
  if (museCardPos < 0 || shipSelectPos < 0 || museCardPos >= shipSelectPos) {
    throw new Error(`FAIL: #eeg-preflight-card must appear above #preflight-selection (muse=${museCardPos}, selection=${shipSelectPos})`);
  }

  const calGame = Object.create(global.__component);
  calGame.init();
  const calNeuro = calGame.neuro;
  const calTrack = document.getElementById('familiar-progress-track');
  const calFill = document.getElementById('familiar-progress-fill');
  const calSub = document.getElementById('familiar-sub');
  const calSec = document.getElementById('familiar-countdown-sec');
  const calVrStrip = document.getElementById('vr-hud-eeg-strip');

  // Auto-select EEG Baseline mode when live connection succeeds in ready state
  calNeuro.onLiveConnected();
  if (calGame.calibrationMode !== 'eeg') {
    throw new Error(`FAIL: onLiveConnected in ready state should switch calibrationMode to eeg, got ${calGame.calibrationMode}`);
  }

  // Active 60-window calibration in EEG mode enables launch into obstacle-free 360° VR space
  sceneEl.dispatchEvent({ type: 'enter-vr' });
  calNeuro.live.active = true;
  calNeuro.live.ready = false;
  calNeuro.live.manual = { attention: 0.70, cognitiveLoad: 0.40 };
  calNeuro.setReplayScores({ attention: 0.70, cognitiveLoad: 0.40 }, true);
  calNeuro.live.update({
    status: 'baseline_calibration',
    baselineWindows: 12,
    baselineTarget: 60,
    source: 'recording',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: null, cognitiveLoad: null }
  });
  if (calGame.ui.button.disabled || !String(calGame.ui.button.textContent).includes('CALIBRATION')) {
    throw new Error(`FAIL: EEG Baseline mode must allow entering VR while calibrating (disabled=${calGame.ui.button.disabled}, text='${calGame.ui.button.textContent}')`);
  }

  // Switching back to standard mode while calibrating blocks launch again
  calGame.applyCalibrationModeSelection('standard');
  if (!calGame.ui.button.disabled) {
    throw new Error('FAIL: Switching back to standard mode while calibrating must disable BEGIN FLIGHT');
  }
  calGame.applyCalibrationModeSelection('eeg');

  calGame.startFresh();
  if (calGame.state !== 'playing' || !calGame.familiarActive || calGame.asteroids.asteroids.length !== 0) {
    throw new Error('FAIL: startFresh in EEG mode while calibrating must launch obstacle-free VR calibration room');
  }
  for (let i = 0; i < 650; i++) {
    calGame.tick(5000 + i * 50, 50); // 32.5 simulated seconds with zero obstacles
  }
  if (!calGame.familiarActive || calGame.asteroids.asteroids.length !== 0 || calGame.distractors.distractors.length !== 0) {
    throw new Error('FAIL: 360° VR EEG calibration must stay obstacle-free and distractor-free until 60 clean windows finish');
  }
  if (calTrack.hidden !== false || calFill.style.width !== '20%' || !String(calSec.textContent).includes('12 / 60')) {
    throw new Error(`FAIL: 2D calibration banner must show 12 / 60 (20%) progress bar, got hidden=${calTrack.hidden}, width=${calFill.style.width}, text='${calSec.textContent}'`);
  }
  if (!String(calGame.vrHud.lastAlertString).includes('12/60') || !String(calVrStrip.getAttribute('value')).includes('CALIB 12/60')) {
    throw new Error(`FAIL: VR HUD must show live 12/60 clean window count, got alert='${calGame.vrHud.lastAlertString}', strip='${calVrStrip.getAttribute('value')}'`);
  }

  // Signal rejection shows AF7 contact hint on both 2D banner & VR HUD without spawning obstacles
  calNeuro.live.update({
    status: 'signal_rejected',
    baselineWindows: 12,
    baselineTarget: 60,
    source: 'muse',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'NOISE', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: null, cognitiveLoad: null }
  });
  calGame.tick(40000, 50);
  if (!String(calSub.textContent).includes('AF7') || !calFill.classList.has('is-check-fit') ||
      !String(calGame.vrHud.lastAlertString).includes('AF7')) {
    throw new Error(`FAIL: Rejected EEG window must surface AF7 contact hint in 2D & VR, got sub='${calSub.textContent}', vr='${calGame.vrHud.lastAlertString}'`);
  }

  // Reaching 60/60 ready windows automatically launches the asteroid flight corridor
  calNeuro.live.update({
    status: 'ready',
    sequence: 1,
    baselineWindows: 60,
    baselineTarget: 60,
    source: 'muse',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: 0.78, cognitiveLoad: 0.34 }
  });
  calGame.tick(40050, 50);
  if (calGame.familiarActive || calGame.asteroids.asteroids.length < 1 ||
      !String(calGame.vrHud.lastAlertString).includes('LOCKED (60/60)')) {
    throw new Error(`FAIL: Ready 60/60 EEG baseline must auto-start flight corridor, got familiar=${calGame.familiarActive}, asteroids=${calGame.asteroids.asteroids.length}, alert='${calGame.vrHud.lastAlertString}'`);
  }
  calNeuro.live.stop();
  sceneEl.dispatchEvent({ type: 'exit-vr' });
  calGame.remove();
  console.log('PASS: Muse 2 top-of-page card & 60-window obstacle-free 360° VR calibration flow verified!');

  console.log('\n--- TEST 21: UNIFIED AUTO-DETECT (MUSE 2 + EMOTIV), EMOTIV VR CALIBRATION, TELEMETRY & LOAD BENCHMARK ---');
  const origFetch = global.fetch;
  const origAbortTimeout = global.AbortSignal && global.AbortSignal.timeout;
  if (!global.AbortSignal) global.AbortSignal = {};
  global.AbortSignal.timeout = () => undefined;

  const uGame = Object.create(global.__component);
  uGame.init();
  const uConn = uGame.eegConnector;
  const uNeuro = uGame.neuro;
  if (!uConn || !uGame.telemetry || !uGame.eegBridge) {
    throw new Error('FAIL: UnifiedEegConnector, GameTelemetryRecorder, and EmotivBridgeClient must be initialized on game');
  }

  // 1. Endpoint resolver & mixed-content guards (http:// and ws:// blocked on https://)
  const savedLoc = global.window.location;
  if (uConn.resolveEndpoint('').base !== '' || uConn.resolveEndpoint('').kind !== 'http') {
    throw new Error('FAIL: Blank endpoint must resolve to same-origin HTTP');
  }
  if (uConn.resolveEndpoint('https://demo.ts.net/').base !== 'https://demo.ts.net') {
    throw new Error('FAIL: HTTPS Tailscale URL should strip trailing slash');
  }
  if (uConn.resolveEndpoint('wss://demo.ts.net/ws').kind !== 'ws') {
    throw new Error('FAIL: wss:// endpoint should resolve to kind=ws');
  }
  global.window.location = { protocol: 'https:' };
  if (uConn.resolveEndpoint('http://127.0.0.1:8001').ok !== false ||
      uConn.resolveEndpoint('ws://127.0.0.1:8765').ok !== false) {
    throw new Error('FAIL: Plain http:// and ws:// must be blocked on https:// pages');
  }
  global.window.location = savedLoc;

  // 2. Auto-detect Muse 2 via /api/eeg/info and 404 backward-compat fallback
  const fetchCalls = [];
  let mockMode = 'muse2';
  let mockEmotivSample = null;
  let mockPacketSeq = 1;
  global.fetch = async (url) => {
    fetchCalls.push(String(url));
    if (String(url).endsWith('/api/eeg/info')) {
      if (mockMode === '404') return { ok: false, status: 404, json: async () => ({}) };
      if (mockMode === 'muse2') return { ok: true, status: 200, json: async () => ({ device: 'muse2', transport: 'http-poll', baselineTarget: 60 }) };
      return { ok: true, status: 200, json: async () => ({ device: 'emotiv', transport: 'http-poll', mode: 'demo', calibration: '20s' }) };
    }
    if (String(url).endsWith('/api/local-eeg/start')) {
      return { ok: true, status: 200, json: async () => ({ session: 'sess-123' }) };
    }
    if (String(url).includes('/api/local-eeg/calibrate')) {
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (String(url).includes('/api/local-eeg/event')) {
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (String(url).includes('/api/local-eeg/stop')) {
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (String(url).includes('/api/local-eeg?session=')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ready',
          source: 'demo',
          packetSeq: mockPacketSeq,
          packetRateHz: 4.0,
          sample: mockEmotivSample
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  mockMode = 'muse2';
  const museRes = await uConn.connect('https://muse-demo.ts.net');
  if (!museRes.ok || museRes.device !== 'muse2' || !uNeuro.live.active || uConn.activeDevice !== 'muse2') {
    throw new Error(`FAIL: /api/eeg/info device=muse2 must route to LiveEEG, got ${JSON.stringify(museRes)}`);
  }
  uConn.stop();

  mockMode = '404';
  const fallbackRes = await uConn.connect('https://legacy-muse.ts.net');
  if (!fallbackRes.ok || fallbackRes.device !== 'muse2' || !uNeuro.live.active) {
    throw new Error(`FAIL: HTTP 404 on /api/eeg/info must fall back to Muse 2 LiveEEG, got ${JSON.stringify(fallbackRes)}`);
  }
  uConn.stop();

  // 3. Auto-detect Emotiv Insight over HTTP tunnel + sample ingestion + CAL 20s in 360° VR
  mockMode = 'emotiv';
  mockEmotivSample = {
    timestamp_iso: '2026-12-26T10:00:00.000',
    is_calibrating: false,
    calibrated: false,
    cal_progress: 0,
    baseline_source: 'NONE',
    artifact_status: 'BLINK_AF',
    pz_is_frozen: false,
    pz_artifact_status: 'CLEAN',
    game_params: { attention: 0.82, relaxation: 0.71, cognitiveLoad: 0.44, fatigue_eeg: 0.18 },
    metrics: { pz_alpha: 1.25, pz_alpha_log_z: 0.4 },
    bands: { 'Pz/alpha': 1.25, 'Pz/theta': 0.55 }
  };
  uGame.reset();
  sceneEl.dispatchEvent({ type: 'enter-vr' });
  const emRes = await uConn.connect('https://emotiv-demo.ts.net');
  if (!emRes.ok || emRes.device !== 'emotiv' || uConn.activeDevice !== 'emotiv' ||
      uNeuro.getMode() !== 'eeg' || uGame.calibrationMode !== 'eeg' ||
      document.getElementById('eeg-preflight-cal').hidden !== false) {
    throw new Error(`FAIL: Emotiv auto-detect must activate eeg mode, calibrationMode=eeg & show CAL 20s (res=${JSON.stringify(emRes)}, mode=${uNeuro.getMode()}, calMode=${uGame.calibrationMode})`);
  }
  if (Math.abs(uNeuro.getAttention() - 0.82) > 0.001 || Math.abs(uNeuro.getCognitiveLoad() - 0.44) > 0.001 ||
      !String(document.getElementById('eeg-floating-badge').textContent).includes('Pz OK')) {
    throw new Error(`FAIL: Emotiv sample ingestion must drive neuro values and Pz-OK badge (att=${uNeuro.getAttention()}, badge='${document.getElementById('eeg-floating-badge').textContent}')`);
  }

  // Trigger CAL 20s -> obstacle-free 360° VR -> progress 50% -> auto-launch on calibrated:true
  await uConn.requestCalibration();
  if (uGame.ui.button.disabled || !String(uGame.ui.button.textContent).includes('CALIBRATION')) {
    throw new Error(`FAIL: Emotiv CAL 20s in eeg mode must show ENTER EEG CALIBRATION, got disabled=${uGame.ui.button.disabled}, text='${uGame.ui.button.textContent}'`);
  }
  uGame.startFresh();
  uConn.handleEmotivSample({
    ...mockEmotivSample,
    is_calibrating: true,
    calibrated: false,
    cal_progress: 50
  }, true);
  uGame.tick(1000, 50);
  const emTrack = document.getElementById('familiar-progress-track');
  const emFill = document.getElementById('familiar-progress-fill');
  const emTitle = document.getElementById('familiar-title');
  const emVrStrip = document.getElementById('vr-hud-eeg-strip');
  if (!uGame.familiarActive || uGame.asteroids.asteroids.length !== 0 ||
      emTrack.hidden !== false || emFill.style.width !== '50%' ||
      !String(emTitle.textContent).includes('EMOTIV') ||
      !String(emVrStrip.getAttribute('value')).includes('EMOTIV CAL 50%')) {
    throw new Error(`FAIL: Emotiv 50% VR calibration mismatch (familiar=${uGame.familiarActive}, asteroids=${uGame.asteroids.asteroids.length}, width=${emFill.style.width}, title='${emTitle.textContent}', strip='${emVrStrip.getAttribute('value')}')`);
  }

  uConn.handleEmotivSample({
    ...mockEmotivSample,
    is_calibrating: false,
    calibrated: true,
    cal_progress: 100,
    baseline_source: 'SESSION',
    artifact_status: 'CLEAN'
  }, true);
  uGame.tick(1050, 50);
  if (uGame.familiarActive || uGame.asteroids.asteroids.length < 1 ||
      !String(uGame.vrHud.lastAlertString).includes('EMOTIV BASELINE LOCKED')) {
    throw new Error(`FAIL: Completing Emotiv 20s cal must auto-launch flight corridor (familiar=${uGame.familiarActive}, asteroids=${uGame.asteroids.asteroids.length}, alert='${uGame.vrHud.lastAlertString}')`);
  }

  // 4. Emotiv hitFatigueOffset + decay + game-driven distraction + manual override -> sim
  uGame.elapsed = 10.0;
  uGame.lastImpact = -100;
  uGame.recoveryGraceRemaining = 0;
  const fatBefore = uNeuro.getFatigue();
  uGame.onHit();
  if (Math.abs(uNeuro.acquisition.hitFatigueOffset - 0.30) > 0.001 || uNeuro.getFatigue() <= fatBefore + 0.25) {
    throw new Error(`FAIL: Collision in Emotiv eeg mode must add +0.30 hitFatigueOffset (offset=${uNeuro.acquisition.hitFatigueOffset}, fat=${uNeuro.getFatigue()})`);
  }
  uNeuro.acquisition.decayHitFatigue(10.0);
  if (uNeuro.acquisition.hitFatigueOffset >= 0.29) {
    throw new Error(`FAIL: hitFatigueOffset should decay over time, got ${uNeuro.acquisition.hitFatigueOffset}`);
  }
  uNeuro.updateGameDistraction(13.0, 2, false, false); // wave peak near 13s
  if (uNeuro.getDistractionLevel() < 0.65) {
    throw new Error(`FAIL: Emotiv game-driven distraction wave should peak >= 0.65 at 13s, got ${uNeuro.getDistractionLevel()}`);
  }

  // 5. 80-column CSV Telemetry Recorder verification
  uGame.telemetry.start(uGame.getTelemetrySnapshot());
  uGame.logTelemetryEvent('KEY_PRESS', 'W');
  uGame.telemetry.recordTick(uGame.getTelemetrySnapshot());
  const csvResult = uGame.telemetry.stop(uGame.getTelemetrySnapshot(), false);
  const headerCols = csvResult.csvText.split('\r\n')[0].split(',');
  if (headerCols.length !== 80 || headerCols[78] !== 'pz_is_frozen' || headerCols[79] !== 'pz_artifact_status' ||
      !csvResult.csvText.includes('KEY_PRESS') || !csvResult.csvText.includes('EEG_LIVE')) {
    throw new Error(`FAIL: Telemetry CSV must have 80 cols ending with pz_is_frozen,pz_artifact_status (len=${headerCols.length}, tail=${headerCols.slice(-2)})`);
  }

  // Manual override switches Emotiv eeg mode back to sim
  uNeuro.adjustParameter('attention', -0.10);
  if (uNeuro.getMode() !== 'sim') {
    throw new Error(`FAIL: Manual parameter adjustment must switch Emotiv mode back to sim, got ${uNeuro.getMode()}`);
  }

  // 6. Cognitive Load Benchmark (REST -> EASY -> RATE -> HARD -> RATE -> REST, no Safe Dock/Breach, cleanup)
  uGame.startLoadBenchmark('E->H');
  if (!uGame.loadBench.active || uGame.loadBench.phase !== 'LOAD_REST_1' || !uGame.telemetry.isRecording) {
    throw new Error(`FAIL: startLoadBenchmark must enter LOAD_REST_1 and auto-record CSV (active=${uGame.loadBench.active}, phase=${uGame.loadBench.phase})`);
  }
  uGame.advanceLoadBenchPhase(); // LOAD_EASY
  const easyMods = uGame.getLoadBenchModifiers();
  if (uGame.loadBench.phase !== 'LOAD_EASY' || easyMods.density !== 1 || easyMods.steering !== 0.75 || easyMods.distraction !== 0) {
    throw new Error(`FAIL: LOAD_EASY modifiers incorrect: ${JSON.stringify(easyMods)}`);
  }
  uGame.advanceLoadBenchPhase(); // LOAD_RATE_EASY
  uGame.submitLoadRating(3);     // -> LOAD_HARD
  const hardMods = uGame.getLoadBenchModifiers();
  if (uGame.loadBench.phase !== 'LOAD_HARD' || hardMods.density !== 3 || hardMods.steering !== 0.75 || hardMods.distraction !== 0.80) {
    throw new Error(`FAIL: LOAD_HARD modifiers incorrect: ${JSON.stringify(hardMods)}`);
  }
  uGame.hits = 4;
  uGame.lastImpact = -100;
  uGame.recoveryGraceRemaining = 0;
  uGame.onHit();
  if (uGame.state !== 'playing' || uGame.safeDockActive || uGame.loadBench.stats.hardHits !== 1) {
    throw new Error(`FAIL: Hits during Load Benchmark must NEVER trigger Breach or Safe Dock (state=${uGame.state}, safeDock=${uGame.safeDockActive}, hardHits=${uGame.loadBench.stats.hardHits})`);
  }
  uGame.cancelLoadBenchmark('test done');
  if (uGame.loadBench.active || uGame.loadBench.intervalId !== null || uGame.telemetry.isRecording) {
    throw new Error('FAIL: cancelLoadBenchmark must clear timer, deactivate benchmark, and stop auto-recording');
  }

  // Verify sendGameEvent was called via HTTP during benchmark & hit
  if (!fetchCalls.some(u => u.includes('/api/local-eeg/event'))) {
    throw new Error('FAIL: Emotiv HTTP game events must POST to /api/local-eeg/event');
  }

  uConn.stop();
  sceneEl.dispatchEvent({ type: 'exit-vr' });
  uGame.remove();
  global.fetch = origFetch;
  if (origAbortTimeout) global.AbortSignal.timeout = origAbortTimeout;
  else delete global.AbortSignal.timeout;

  console.log('PASS: Unified Auto-Detect (Muse 2 + Emotiv), Emotiv 20s VR cal, 80-col CSV & Load Benchmark verified!');

  console.log('\n--- TEST 22: EXPANDABLE VR NEURO JUDGE & LIVE EEG PANEL (TOGGLE, TAB, WAVEFORM & TRACE) ---');
  const vpHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  if (!vpHtml.includes('id="toggle-vr-neuro-panel"') ||
      !vpHtml.includes('id="vr-neuro-tab"') ||
      !vpHtml.includes('data-vr-action="neuro:panel:toggle"')) {
    throw new Error('FAIL: index.html must include #toggle-vr-neuro-panel and #vr-neuro-tab');
  }

  const vpGame = Object.create(global.__component);
  vpGame.init();
  const vpToggle = document.getElementById('toggle-vr-neuro-panel');
  const vpTab = document.getElementById('vr-neuro-tab');
  const vpPanel = document.getElementById('vr-neuro-panel');

  // 1. Default ON on first page; compressed tab visible in VR while panel stays collapsed in ready & playing
  if (vpGame.showVrNeuroPanel !== true || vpToggle.checked !== true) {
    throw new Error(`FAIL: VR Neuro Panel toggle must default ON (show=${vpGame.showVrNeuroPanel}, checked=${vpToggle.checked})`);
  }
  sceneEl.dispatchEvent({ type: 'enter-vr' });
  if (vpTab.getAttribute('visible') !== true || vpPanel.getAttribute('visible') === true) {
    throw new Error(`FAIL: In ready VR state, #vr-neuro-tab must be visible & #vr-neuro-panel collapsed (tab=${vpTab.getAttribute('visible')}, panel=${vpPanel.getAttribute('visible')})`);
  }
  vpGame.startFresh();
  vpGame.skipGettingFamiliar();
  if (vpTab.getAttribute('visible') !== true || vpPanel.getAttribute('visible') === true || vpGame.xrInput.hudPanelPointerActive !== true) {
    throw new Error('FAIL: During active VR flight, collapsed #vr-neuro-tab must stay visible & clickable while #vr-neuro-panel stays collapsed');
  }

  // 2. Hidden menu button must NOT fire during active flight even if intersected
  const hiddenShip2 = document.getElementById('vr-menu-ship-2');
  hiddenShip2.setAttribute('data-vr-action', 'ship:2');
  rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [hiddenShip2] } });
  rightHand.dispatchEvent({ type: 'triggerdown' });
  if (vpGame.selectedShip === '2') {
    throw new Error('FAIL: Hidden #vr-menu-panel card must not trigger during active flight');
  }

  // 3. Clicking #vr-neuro-tab with controller ray + Right Trigger opens panel & enables live Muse 2 waveform requests
  vpTab.setAttribute('data-vr-action', 'neuro:panel:toggle');
  vpGame.neuro.live.active = true;
  vpGame.neuro.live.ready = true;
  vpGame.neuro.live.update({
    status: 'ready',
    sequence: 9,
    baselineWindows: 60,
    baselineTarget: 60,
    source: 'muse',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: 0.74, cognitiveLoad: 0.38 },
    waveform: [
      [1.00, 10, -5, 8, -2],
      [1.04, 15, -2, 6, 4],
      [1.08, 8, 6, -4, 1]
    ]
  });
  rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [vpTab] } });
  rightHand.dispatchEvent({ type: 'triggerdown' });
  rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });
  if (vpGame.vrNeuroPanelExpanded !== true || vpPanel.getAttribute('visible') !== true || vpGame.neuro.live.vrWaveformWanted !== true) {
    throw new Error(`FAIL: Clicking #vr-neuro-tab must expand panel & enable vrWaveformWanted (exp=${vpGame.vrNeuroPanelExpanded}, panel=${vpPanel.getAttribute('visible')}, wave=${vpGame.neuro.live.vrWaveformWanted})`);
  }
  const vpTel = vpGame.getEegTelemetrySnapshot();
  if (vpTel.device !== 'muse2' || vpTel.waveform.length !== 3) {
    throw new Error(`FAIL: getEegTelemetrySnapshot must surface Muse 2 waveform rows, got ${JSON.stringify(vpTel)}`);
  }

  // Verify Canvas drawing math runs cleanly for Muse 2 raw waveform AND Emotiv/Sim trend trace
  const drawCalls = [];
  const fakeCtx = {
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arcTo() {}, closePath() {},
    fill() {}, stroke() { drawCalls.push('stroke'); }, fillText(t) { drawCalls.push(String(t)); },
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: ''
  };
  vpGame.vrHud.renderLiveEegStreamBox(fakeCtx, 720, 940, vpTel, vpGame.neuro.values);
  if (!drawCalls.some((c) => c.includes('LIVE MUSE 2 WAVEFORM')) || !drawCalls.some((c) => c.includes('TP9'))) {
    throw new Error(`FAIL: Muse 2 VR waveform renderer did not draw waveform/channel labels, got ${drawCalls.slice(0, 8)}`);
  }
  drawCalls.length = 0;
  vpGame.vrHud.renderLiveEegStreamBox(
    fakeCtx, 720, 940,
    { device: 'emotiv', active: true, artifact: 'CLEAN', pzFrozen: false, baselineSource: 'SESSION', packetRateHz: 4.0, pzAlpha: 1.25 },
    vpGame.neuro.values
  );
  if (!drawCalls.some((c) => c.includes('EMOTIV LIVE TRACE')) || !drawCalls.some((c) => c.includes('α:1.25'))) {
    throw new Error(`FAIL: Emotiv VR live trace renderer did not draw diagnostics, got ${drawCalls.slice(0, 8)}`);
  }

  // 4. Clicking #vr-neuro-tab again collapses panel & disables extra waveform fetching
  rightHand.dispatchEvent({ type: 'raycaster-intersection', detail: { els: [vpTab] } });
  rightHand.dispatchEvent({ type: 'triggerdown' });
  rightHand.dispatchEvent({ type: 'raycaster-intersection-cleared' });
  if (vpGame.vrNeuroPanelExpanded !== false || vpPanel.getAttribute('visible') === true || vpGame.neuro.live.vrWaveformWanted !== false) {
    throw new Error('FAIL: Second click on #vr-neuro-tab must collapse panel & stop waveform polling');
  }

  // 5. Turning first-page toggle OFF hides BOTH tab and panel even on Pause, and disables HUD raycast
  vpToggle.checked = false;
  vpToggle.dispatchEvent({ type: 'change' });
  vpGame.togglePause();
  if (vpGame.showVrNeuroPanel !== false || vpTab.getAttribute('visible') === true || vpPanel.getAttribute('visible') === true ||
      vpGame.xrInput.hudPanelPointerActive !== false) {
    throw new Error('FAIL: First-page toggle OFF must hide both #vr-neuro-tab and #vr-neuro-panel even on Pause');
  }
  // Turning toggle back ON while paused immediately restores both tab and auto-expanded panel
  vpToggle.checked = true;
  vpToggle.dispatchEvent({ type: 'change' });
  if (vpTab.getAttribute('visible') !== true || vpPanel.getAttribute('visible') !== true ||
      vpGame.xrInput.hudPanelPointerActive !== true) {
    throw new Error('FAIL: Turning first-page toggle ON while paused must restore #vr-neuro-tab and #vr-neuro-panel');
  }

  vpGame.neuro.live.stop();
  sceneEl.dispatchEvent({ type: 'exit-vr' });
  vpGame.remove();
  console.log('PASS: Expandable VR Neuro Judge & Live EEG Panel (default-ON toggle, side tab, Muse 2 waveform & Emotiv trace) verified!');

  console.log('\n--- TEST 23: CLASSIC TEMPO PRESET, ZERO-VALUE COOLDOWNS & DUAL-PATH SHIELD WAVE ---');
  const swGame = Object.create(global.__component);
  swGame.init();

  // 1. Default is Relaxed Default; Classic Tempo preset matches temp/emotiv/ tempo & 0s cooldown/eventGap are NOT coerced by `||`
  if (swGame.workflow.activePreset !== 'relaxed' || swGame.workflowSettings.shieldFocusSec !== 15) {
    throw new Error(`FAIL: Default preset should be relaxed, got ${JSON.stringify(swGame.workflowSettings)}`);
  }
  swGame.applyWorkflowPreset('classic_emotiv');
  if (swGame.workflow.getActivePresetLabel() !== 'Classic Tempo' || swGame.workflowSettings.shieldFocusSec !== 3.5 ||
      swGame.workflowSettings.eventGapSec !== 0 || swGame.workflowSettings.shieldCooldownSec !== 3) {
    throw new Error(`FAIL: Classic Tempo preset mismatch, got ${JSON.stringify(swGame.workflowSettings)}`);
  }
  swGame.updateWorkflowSettings({ shieldCooldownSec: 0, safeDockCooldownSec: 0, eventGapSec: 0 });
  if (swGame.workflowSettings.shieldCooldownSec !== 0 || swGame.workflowSettings.eventGapSec !== 0) {
    throw new Error('FAIL: Zero cooldown/eventGap values must be preserved');
  }
  swGame.applyWorkflowPreset('classic_emotiv');

  // 2. Path 1: Classic 3.5s sustained-focus impulse-control wave fires & clears all incoming asteroids
  swGame.startFresh();
  swGame.skipGettingFamiliar();
  swGame.ui.hideUpgradeToast();
  swGame.neuro.values.attention = 0.80;
  swGame.neuro.values.distractionLevel = 0.60;
  swGame.asteroids.spawn(-30, 0, 0);
  swGame.asteroids.spawn(-45, 2, -1);
  let waveFired = false;
  for (let i = 0; i < 80; i++) { // 4.0s
    swGame.ship.keys.add('KeyD');
    swGame.tick(1000 + i * 50, 50);
    if (swGame.shieldWaveActive) {
      waveFired = true;
      break;
    }
  }
  if (!waveFired || swGame.asteroids.asteroids.some(a => a.element.object3D.position.z < 2.0)) {
    throw new Error(`FAIL: Classic Emotiv 3.5s sustained focus must trigger Shield Wave & clear asteroids (fired=${waveFired}, remaining=${swGame.asteroids.asteroids.length})`);
  }

  // 3. Path 2: Accumulative good-attention dodge streak (8 consecutive dodges at attention=0.60, low distractors) works on ANY level
  swGame.shieldWaveActive = false;
  swGame.pendingAutoShieldWave = false;
  swGame.ui.hideShieldWaveBanner();
  swGame.lastShieldWaveTime = -100;
  swGame.elapsed = 15.0;
  swGame.level = 1;
  swGame.neuro.values.attention = 0.60; // below 0.70 impulse-control gate!
  swGame.neuro.values.distractionLevel = 0.20; // low distractors!
  swGame.lastImpact = -100;
  swGame.isStationary = false;
  swGame.asteroids.spawn(-25, 0, 0);
  swGame.asteroids.spawn(-40, -1, 1);
  for (let d = 0; d < 7; d++) swGame.onAvoided();
  if (swGame.focusedDodgeStreak !== 7 || swGame.shieldWaveActive) {
    throw new Error(`FAIL: 7 focused dodges should build streak=7 without premature wave (streak=${swGame.focusedDodgeStreak}, active=${swGame.shieldWaveActive})`);
  }
  // Impact resets streak cleanly to 0
  swGame.onHit();
  if (swGame.focusedDodgeStreak !== 0) {
    throw new Error(`FAIL: Asteroid impact must reset focusedDodgeStreak to 0, got ${swGame.focusedDodgeStreak}`);
  }
  // Now test on Level 15 -> 8 clean dodges with good attention triggers Shield Wave and clears upcoming asteroids!
  swGame.level = 15;
  swGame.lastImpact = -100;
  swGame.recoveryGraceRemaining = 0;
  swGame.elapsed = 25.0;
  swGame.ui.hideShieldWaveBanner();
  swGame.asteroids.spawn(-22, 1, 0);
  swGame.asteroids.spawn(-36, -2, 1);
  for (let d = 0; d < 8; d++) swGame.onAvoided();
  if (!swGame.shieldWaveActive || swGame.focusedDodgeStreak !== 0 ||
      swGame.asteroids.asteroids.some(a => a.element.object3D.position.z < 2.0)) {
    throw new Error(`FAIL: 8 focused dodges on Level 15 must trigger Shield Wave & clear asteroids (active=${swGame.shieldWaveActive}, streak=${swGame.focusedDodgeStreak}, left=${swGame.asteroids.asteroids.length})`);
  }

  // 4. Verify low distraction (<0.15) does NOT wipe sustainedFocusTimer during impulse-control charge
  swGame.neuro.effects.sustainedFocusTimer = 2.0;
  swGame.neuro.effects.getDistractorDirectives(0.05, { attention: 0.75, distractionLevel: 0.10 }, { safeDockActive: false, gettingFamiliar: false });
  if (swGame.neuro.effects.sustainedFocusTimer !== 2.0) {
    throw new Error(`FAIL: Brief low distraction must not wipe sustainedFocusTimer, got ${swGame.neuro.effects.sustainedFocusTimer}`);
  }

  swGame.remove();
  console.log('PASS: Classic Tempo preset, Relaxed Default, 0s cooldowns & Dual-Path Shield Wave (3.5s hold + 8-dodge streak) verified!');

  console.log('\n--- TEST 24: GO TO MENU ON PAUSE (DESKTOP & VR), KEEP EEG LIVE & LAST 2 RECENT EEG LINKS ---');
  const html24 = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  if (!html24.includes('id="menu-button"') || !html24.includes('id="vr-menu-mainmenu"') ||
      !html24.includes('id="eeg-recent-links"') || html24.includes('Classic Emotiv Tempo') ||
      !html24.includes('>Classic Tempo</button>')) {
    throw new Error('FAIL: index.html missing Go to Menu buttons, #eeg-recent-links, or Classic Tempo rename');
  }

  // Mock localStorage to verify reload survival of last 2 EEG HTTPS links
  const memStore = new Map();
  const prevLocalStorage = global.window.localStorage;
  global.window.localStorage = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => { memStore.set(k, String(v)); }
  };

  const mGame = Object.create(global.__component);
  mGame.init();
  const mConn = mGame.eegConnector;

  // Record 3 links (plus duplicate case-insensitive) -> keeps ONLY the 2 most recent unique URLs
  mConn.recordRecentLink('https://first-muse.ts.net/');
  mConn.recordRecentLink('https://second-emotiv.trycloudflare.com');
  mConn.recordRecentLink('https://FIRST-MUSE.ts.net');
  mConn.recordRecentLink('https://third-lab.ts.net/');
  const recents = mConn.getRecentLinks();
  if (recents.length !== 2 || recents[0] !== 'https://third-lab.ts.net' || recents[1] !== 'https://FIRST-MUSE.ts.net') {
    throw new Error(`FAIL: Recent EEG links must retain last 2 deduplicated URLs in MRU order, got ${JSON.stringify(recents)}`);
  }

  // Simulate full browser reload: new connector restores last 2 URLs from localStorage
  const reloadedConn = new window.UnifiedEegConnector(mGame.neuro, null);
  const restored = reloadedConn.getRecentLinks();
  if (restored.length !== 2 || restored[0] !== 'https://third-lab.ts.net' || restored[1] !== 'https://FIRST-MUSE.ts.net') {
    throw new Error(`FAIL: Reloaded connector must restore last 2 EEG URLs from localStorage, got ${JSON.stringify(restored)}`);
  }

  // Simulate active live Muse 2 EEG, launch flight, pause, verify Go to Menu button appears & preserves EEG link
  mGame.neuro.live.active = true;
  mGame.neuro.live.ready = true;
  mConn.activeDevice = 'muse2';
  mGame.startFresh();
  mGame.skipGettingFamiliar();
  mGame.points = 250;
  mGame.togglePause();
  const menuBtn = document.getElementById('menu-button');
  if (mGame.state !== 'paused' || menuBtn.hidden !== false) {
    throw new Error('FAIL: Paused overlay must show #menu-button (GO TO MENU)');
  }
  menuBtn.dispatchEvent({ type: 'click' });
  if (mGame.state !== 'ready' || mGame.points !== 0 ||
      document.getElementById('preflight-selection').hidden !== false ||
      document.getElementById('workflow-settings-entry').hidden !== false ||
      menuBtn.hidden !== true || !mGame.neuro.live.active || mConn.activeDevice !== 'muse2') {
    throw new Error(`FAIL: Go to Menu must reset session to full setup page while keeping live EEG active (state=${mGame.state}, pts=${mGame.points}, eegActive=${mGame.neuro.live.active}, dev=${mConn.activeDevice})`);
  }

  // Verify VR Mode Pause Menu shows #vr-menu-mainmenu and hides it on setup page while keeping EEG alive
  sceneEl.dispatchEvent({ type: 'enter-vr' });
  const vrMenuMain = document.getElementById('vr-menu-mainmenu');
  if (vrMenuMain.getAttribute('visible') !== false) {
    throw new Error('FAIL: #vr-menu-mainmenu must stay hidden on ready setup screen');
  }
  mGame.startFresh();
  mGame.togglePause();
  if (vrMenuMain.getAttribute('visible') !== true) {
    throw new Error('FAIL: #vr-menu-mainmenu must be visible when paused inside VR Mode');
  }
  mGame.handleVrMenuAction('menu');
  if (mGame.state !== 'ready' || vrMenuMain.getAttribute('visible') !== false ||
      !mGame.neuro.live.active || !mGame.xrInput.menuPointerActive) {
    throw new Error(`FAIL: VR Go to First Page must return to setup menu with pointer active & live EEG preserved (state=${mGame.state}, eeg=${mGame.neuro.live.active})`);
  }

  mGame.neuro.live.active = false;
  mConn.activeDevice = null;
  sceneEl.dispatchEvent({ type: 'exit-vr' });
  mGame.remove();
  global.window.localStorage = prevLocalStorage;
  console.log('PASS: Go to Menu (Desktop & VR), Live EEG preservation, Classic Tempo rename & last-2 EEG link memory verified!');

  console.log('\n=======================================');
  console.log('ALL TESTS PASSED SUCCESSFULLY!');
  console.log('=======================================');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
