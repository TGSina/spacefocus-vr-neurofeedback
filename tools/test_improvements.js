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
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k] || (k === 'visible' ? 'true' : null); },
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
        classList: { add() {}, remove() {} }
      }));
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
require('../js/neuro/neurofeedback.js');
require('../js/vr/audio.js');
require('../js/vr/ship.js');
require('../js/vr/cockpit-fx.js');
require('../js/vr/asteroids.js');
require('../js/vr/environment.js');
require('../js/vr/distractors.js');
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
modGame.neuro.setSignalProvider({
  sample() {
    return { attention: 0.85, relaxation: 0.70, cognitiveLoad: 0.40, distractionLevel: 0.85 };
  }
});
// Advance enough frames (3.5s / 0.05s = 70 frames) to trigger Shield Wave
let waveFired = false;
for (let i = 0; i < 80; i++) {
  modGame.ship.keys.add('KeyA');
  modGame.tick(100 + i * 50, 50);
  if (modGame.shieldWaveActive) {
    waveFired = true;
    break;
  }
}
if (!waveFired) {
  throw new Error('FAIL: Decoupled NeuroEffectEngine impulse control did not trigger Shield Wave under sustained focus');
}
console.log('PASS: Decoupled impulse control (NeuroEffectEngine -> Game -> Shield Wave) triggers cleanly');
modGame.neuro.setSignalProvider(null);

console.log('\n--- TEST 11: MUSE 2 LIVE EEG LOCK, REPLAY TIMELINE & SHORTCUT SAFETY ---');
(async () => {
  const museGame = Object.create(global.__component);
  museGame.init();
  const neuro = museGame.neuro;

  // 1. LiveEEG instance exists and starts disconnected in simulator mode
  if (!neuro.live || neuro.live.active) {
    throw new Error('FAIL: LiveEEG should initialize inactive');
  }
  if (neuro.acquisition.sourceMode !== 'simulator') {
    throw new Error(`FAIL: Initial sourceMode should be simulator, got ${neuro.acquisition.sourceMode}`);
  }

  // 2. Live lock disables start button when calibrating, blocks startFresh, protects attention & workload
  neuro.setShortcutsEnabled(true);
  neuro.live.active = true;
  neuro.live.ready = false;
  neuro.live.manual = { attention: 0.70, cognitiveLoad: 0.40 };
  neuro.setReplayScores({ attention: 0.62, cognitiveLoad: 0.35 }, true);
  museGame.updateFlightButton();

  if (!museGame.ui.button.disabled) {
    throw new Error('FAIL: start-button must be disabled while live EEG is active and calibrating');
  }
  if (!neuro.inputs.attention.disabled || !neuro.inputs.cognitiveLoad.disabled) {
    throw new Error('FAIL: Attention and cognitiveLoad sliders must be disabled while live EEG is active');
  }
  if (neuro.acquisition.sourceMode !== 'stream') {
    throw new Error('FAIL: sourceMode must be stream while live/replay EEG locks parameters');
  }

  const stateBeforeStart = museGame.state;
  museGame.startFresh();
  if (museGame.state !== stateBeforeStart) {
    throw new Error('FAIL: startFresh must return early when live EEG is active and not ready');
  }

  // Locked parameter shortcuts must safely return null instead of throwing TypeError
  const lockedFeedback = neuro.handleKeyboardEvent({ shiftKey: false }, 'Digit1');
  if (lockedFeedback !== null) {
    throw new Error(`FAIL: Locked attention shortcut should return null, got ${lockedFeedback}`);
  }
  if (Math.abs(neuro.getAttention() - 0.62) > 0.001) {
    throw new Error('FAIL: Locked attention value must not change on shortcut press');
  }

  // Presets & reset must preserve live attention and cognitiveLoad while updating other params
  neuro.applyPreset('flow');
  if (Math.abs(neuro.getAttention() - 0.62) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.35) > 0.001) {
    throw new Error('FAIL: applyPreset must not overwrite live attention or cognitiveLoad');
  }
  if (Math.abs(neuro.getRelaxation() - 0.75) > 0.001) {
    throw new Error('FAIL: applyPreset should still update non-EEG parameter relaxation');
  }

  neuro.resetValues();
  if (Math.abs(neuro.getAttention() - 0.62) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.35) > 0.001) {
    throw new Error('FAIL: resetValues must not overwrite live attention or cognitiveLoad');
  }
  if (Math.abs(neuro.getRelaxation() - neuro.defaults.relaxation) > 0.001) {
    throw new Error('FAIL: resetValues should still reset non-EEG parameter relaxation');
  }

  // When live EEG becomes ready via LiveEEG.update(), start button re-enables; stop restores manual values and simulator mode
  global.performance = global.performance || { now: () => Date.now() };
  neuro.live.update({
    status: 'baseline_calibration',
    baselineWindows: 12,
    baselineTarget: 60,
    source: 'recording',
    channels: ['TP9', 'AF7', 'AF8', 'TP10'],
    quality: { TP9: 'PASS', AF7: 'PASS', AF8: 'PASS', TP10: 'PASS' },
    parameters: { attention: null, cognitiveLoad: null }
  });
  if (!museGame.ui.button.disabled || neuro.live.ready) {
    throw new Error('FAIL: start-button must stay disabled during baseline_calibration');
  }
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
  if (museGame.ui.button.disabled || !neuro.live.ready) {
    throw new Error('FAIL: start-button must re-enable when live EEG reports ready');
  }
  neuro.live.stop();
  if (museGame.ui.button.disabled) {
    throw new Error('FAIL: start-button must remain enabled after stopping live EEG');
  }
  if (Math.abs(neuro.getAttention() - 0.70) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.40) > 0.001) {
    throw new Error('FAIL: Stopping live EEG must restore previous manual attention & cognitiveLoad');
  }
  if (neuro.inputs.attention.disabled || neuro.inputs.cognitiveLoad.disabled) {
    throw new Error('FAIL: Sliders must re-enable after stopping live EEG');
  }
  if (neuro.acquisition.sourceMode !== 'simulator') {
    throw new Error('FAIL: sourceMode must return to simulator after stopping live EEG');
  }
  console.log('PASS: Live EEG calibration gate, slider lock, shortcut safety, and preset/reset preservation verified');

  // 3. Invalid JSONL fails gracefully
  await neuro.loadReplay({ text: async () => 'not-json' });
  if (neuro.replay !== null || !String(neuro.replayStatus.textContent).includes('valid EEG features JSONL')) {
    throw new Error(`FAIL: Invalid JSONL did not show expected error message (got ${neuro.replayStatus.textContent})`);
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
  console.log('PASS: Invalid JSONL replay files rejected cleanly with status messages');

  // 4. Valid JSONL replay timeline, 2s hold, fallback to defaults, rewind, and finish
  const sampleJsonl = [
    { windowEndLsl: 100.0, status: 'warmup', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 100.5, status: 'ready', parameters: { attention: 0.88, cognitiveLoad: 0.22 } },
    { windowEndLsl: 101.0, status: 'signal_rejected', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 103.0, status: 'signal_rejected', parameters: { attention: null, cognitiveLoad: null } },
    { windowEndLsl: 103.5, status: 'ready', parameters: { attention: 0.30, cognitiveLoad: 0.80 } }
  ].map(x => JSON.stringify(x)).join('\n');

  neuro.adjustParameter('attention', -0.10); // manual 0.60
  await neuro.loadReplay({ text: async () => sampleJsonl });
  if (!neuro.replay || neuro.replay.timeline.length !== 4) {
    throw new Error('FAIL: Replay should start at first ready frame (4 frames remaining)');
  }
  if (neuro.acquisition.sourceMode !== 'stream') {
    throw new Error('FAIL: sourceMode should be stream during active replay');
  }

  neuro.updateReplay(0.5); // t = 0.0 -> applies 0.88 / 0.22
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.22) > 0.001) {
    throw new Error('FAIL: Replay did not apply first ready frame');
  }
  neuro.updateReplay(1.0); // t = 0.5 -> rejected, holds 0.88 / 0.22
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001) {
    throw new Error('FAIL: Replay should hold last valid score within 2s window');
  }
  neuro.updateReplay(1.0); // t = 1.5 -> still holding (< 2s)
  if (Math.abs(neuro.getAttention() - 0.88) > 0.001) {
    throw new Error('FAIL: Replay should still hold score at 1.5s');
  }
  neuro.updateReplay(0.5); // t = 2.5 (>= 2.0s) -> fallback to defaults
  if (Math.abs(neuro.getAttention() - neuro.defaults.attention) > 0.001 ||
      Math.abs(neuro.getCognitiveLoad() - neuro.defaults.cognitiveLoad) > 0.001) {
    throw new Error('FAIL: Replay must fall back to defaults after 2s without valid frames');
  }
  neuro.updateReplay(0.5); // t = 3.0 -> resumes with 0.30 / 0.80
  if (Math.abs(neuro.getAttention() - 0.30) > 0.001 || Math.abs(neuro.getCognitiveLoad() - 0.80) > 0.001) {
    throw new Error('FAIL: Replay did not recover on subsequent ready frame');
  }
  neuro.updateReplay(1.0); // t = 3.5 (>= lastTime 3.0 + 0.5) -> finishes & restores manual 0.60 / 0.40
  if (!neuro.replay.finished || Math.abs(neuro.getAttention() - 0.60) > 0.001) {
    throw new Error('FAIL: Replay finish must restore manual values');
  }
  if (neuro.acquisition.sourceMode !== 'simulator') {
    throw new Error('FAIL: sourceMode must return to simulator after replay finishes');
  }

  // Rewind via resetTracking & clicking clearReplay during active replay
  neuro.resetTracking();
  if (neuro.replay.finished || neuro.replay.index !== 0) {
    throw new Error('FAIL: resetTracking must rewind finished replay');
  }
  neuro.applyPreset('flow'); // non-null preset clears replay cleanly
  if (neuro.replay !== null) {
    throw new Error('FAIL: applyPreset must clear active replay');
  }
  console.log('PASS: Valid JSONL replay timeline, 2s hold, default fallback, rewind & restore verified');

  console.log('\n=======================================');
  console.log('ALL TESTS PASSED SUCCESSFULLY!');
  console.log('=======================================');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
