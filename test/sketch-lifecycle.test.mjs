import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import assets from '../src/assets.js';
import app from '../src/sketch.js';

const FAKE_KEYS = [
  'width', 'height', 'mouseX', 'mouseY',
  'createCanvas', 'background', 'image',
  'stroke', 'strokeWeight', 'noFill',
  'beginShape', 'vertex', 'endShape',
  'fill', 'noStroke', 'ellipse',
  'loadImage', 'createVideo',
];

const p5 = installFakeP5();

function installFakeP5() {
  const calls = [];
  const record = (name) => (...args) => {
    calls.push({ name, args });
  };
  return {
    calls,
    width: config.canvas.width,
    height: config.canvas.height,
    mouseX: 0,
    mouseY: 0,
    createCanvas: record('createCanvas'),
    background: record('background'),
    image: record('image'),
    stroke: record('stroke'),
    strokeWeight: record('strokeWeight'),
    noFill: record('noFill'),
    beginShape: record('beginShape'),
    vertex: record('vertex'),
    endShape: record('endShape'),
    fill: record('fill'),
    noStroke: record('noStroke'),
    ellipse: record('ellipse'),
    loadImage: (src) => ({ src }),
    createVideo: (src) => ({
      src,
      width: 640,
      height: 360,
      hidden: false,
      playing: false,
      hide() { this.hidden = true; },
      loop() { this.playing = true; },
      stop() { this.playing = false; },
    }),
  };
}

const savedGlobals = new Map();

function boot() {
  app.reset();
  assets.reset();
  p5.calls.length = 0;
  p5.mouseX = 0;
  p5.mouseY = 0;
  app.preload();
  app.setup();
  p5.calls.length = 0;
}

function imageCalls() {
  return p5.calls.filter((call) => call.name === 'image');
}

before(() => {
  // Mirror the fake p5 object onto globalThis so `mouseX`/`mouseY`/`width`
  // updates made through `p5` are visible to the modules.
  for (const key of FAKE_KEYS) {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      get: () => p5[key],
      set: (value) => {
        p5[key] = value;
      },
    });
  }
});

after(() => {
  for (const key of FAKE_KEYS) {
    const descriptor = savedGlobals.get(key);
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

beforeEach(boot);

test('preload and setup create the canvas from the config', () => {
  app.reset();
  assets.reset();
  p5.calls.length = 0;

  app.preload();
  assert.equal(assets.isLoaded(), true);
  app.setup();

  const createCanvas = p5.calls.find((call) => call.name === 'createCanvas');
  assert.deepEqual(createCanvas.args, [config.canvas.width, config.canvas.height]);
});

test('hovering a hotspot renders its hover artwork', () => {
  const hotspot = config.hotspots[0];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;

  assert.equal(app.mouseMoved(), hotspot.id);
  assert.equal(app.getState().hoveredHotspotId, hotspot.id);

  app.draw();
  const drawn = imageCalls();
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0].args[0].src, config.images[hotspot.hoverImageKey]);
  assert.deepEqual(drawn[0].args.slice(1), [0, 0, config.canvas.width, config.canvas.height]);
});

test('moving away from a hotspot falls back to the base artwork', () => {
  const hotspot = config.hotspots[0];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;
  app.mouseMoved();

  p5.mouseX = 0;
  p5.mouseY = 0;
  assert.equal(app.mouseMoved(), null);

  p5.calls.length = 0;
  app.draw();
  const drawn = imageCalls();
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0].args[0].src, config.images[config.baseImageKey]);
});
