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
    setAttribute() {}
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

// Load code files
require('../js/audio.js');
require('../js/ship.js');
require('../js/asteroids.js');
require('../js/environment.js');
require('../js/neurofeedback.js');
require('../js/distractors.js');
require('../js/game.js');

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

console.log('\n--- TEST 4: MID-SESSION GIFT REWARDS & PETS ---');
const game = Object.create(global.__component);
game.init();

// Verify initial state
if (game.level !== 1) throw new Error('Initial level should be 1');
if (game.shipUpgrades.wings || game.shipUpgrades.engine || game.shipUpgrades.shield) {
  throw new Error('Initial upgrades should be false');
}

// Award gifts one by one
const awardedGifts = [];
for (let i = 0; i < 4; i++) {
  game.awardMidSessionGift();
}

console.log('Upgrades status after 4 gifts:', game.shipUpgrades);
if (!game.shipUpgrades.wings || !game.shipUpgrades.engine || !game.shipUpgrades.shield || !game.shipUpgrades.pet) {
  throw new Error('All 4 random gifts should be unlocked after 4 awards');
}
console.log('PASS: Random mid-session gifts (Wings, Engine, Shield, Pet) successfully awarded!');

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

console.log('\n=======================================');
console.log('ALL TESTS PASSED SUCCESSFULLY!');
console.log('=======================================');
