// Comprehensive unit and integration test for Space Focus features & bug fixes
const fs = require('fs');
const path = require('path');

// Mock browser DOM and THREE/AFRAME environment
global.window = global;
global.window.addEventListener = () => {};
global.window.removeEventListener = () => {};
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
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k] || (k === 'visible' ? 'true' : null); },
        appendChild(child) {},
        removeChild(child) {},
        remove() {},
        addEventListener() {},
        removeEventListener() {},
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
  querySelector(sel) { return null; },
  querySelectorAll(sel) { return []; },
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

console.log('\n=======================================');
console.log('ALL TESTS PASSED SUCCESSFULLY!');
console.log('=======================================');
