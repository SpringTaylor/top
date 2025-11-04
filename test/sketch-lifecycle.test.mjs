import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import assets from '../src/assets.js';
import app from '../src/sketch.js';

const FAKE_KEYS = [
  'width', 'height', 'mouseX', 'mouseY', 'key',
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
    key: '',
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
  p5.key = '';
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

test('clicking a hotspot starts its video and drives the fade overlay', () => {
  const hotspot = config.hotspots[1];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;

  assert.equal(app.mousePressed(), hotspot.id);
  const clicked = app.getState();
  assert.equal(clicked.activeHotspotId, hotspot.id);
  assert.equal(clicked.fading, true);
  assert.equal(clicked.overlayY, 0);

  for (const key of Object.keys(config.videos)) {
    assert.equal(assets.getVideo(key).playing, key === hotspot.videoKey, `${key} playback mismatch`);
  }

  p5.calls.length = 0;
  app.draw();

  const drawn = imageCalls();
  assert.equal(drawn[0].args[0].src, config.images[hotspot.activeImageKey]);

  const videoCall = drawn.find((call) => call.args[0].src === config.videos[hotspot.videoKey]);
  assert.ok(videoCall, 'active hotspot video should be drawn');

  const overlayCall = drawn.find((call) => call.args[0].src === config.images[config.overlayImageKey]);
  assert.ok(overlayCall, 'fade overlay should be drawn while fading');
  assert.equal(overlayCall.args[2], 0);
  assert.equal(app.getState().overlayY, config.fadeStep);
});

test('clicking empty canvas clears the active scene and stops every video', () => {
  const hotspot = config.hotspots[0];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;
  app.mousePressed();

  p5.mouseX = 0;
  p5.mouseY = 0;
  assert.equal(app.mousePressed(), null);

  const clicked = app.getState();
  assert.equal(clicked.activeHotspotId, null);
  assert.equal(clicked.fading, false);
  assert.equal(clicked.overlayY, 0);
  assert.equal(assets.getVideo(hotspot.videoKey).playing, false);

  p5.calls.length = 0;
  app.draw();
  const drawn = imageCalls();
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0].args[0].src, config.images[config.baseImageKey]);
});

test('progress bar advances every frame and shows the popup after the session', () => {
  app.draw();
  assert.equal(app.getState().progress, 1);

  for (let i = 1; i < config.sessionFrames; i += 1) app.draw();
  let state = app.getState();
  assert.equal(state.progress, config.sessionFrames);
  assert.equal(state.showPopup, false);

  p5.calls.length = 0;
  app.draw();
  state = app.getState();
  assert.equal(state.showPopup, true);
  assert.ok(
    imageCalls().some((call) => call.args[0].src === config.images[config.popupImageKey]),
    'popup artwork should be drawn once the session ends',
  );

  p5.calls.length = 0;
  app.draw();
  assert.equal(app.getSceneState(), config.sceneStates.POPUP);
  assert.ok(imageCalls().some((call) => call.args[0].src === config.images[config.popupImageKey]));
});

test('reset restores the initial sketch state', () => {
  p5.mouseX = config.hotspots[0].x;
  p5.mouseY = config.hotspots[0].y;
  app.mouseMoved();
  app.mousePressed();
  app.draw();

  app.reset();
  assert.deepEqual(app.getState(), {
    hoveredHotspotId: null,
    activeHotspotId: null,
    fading: false,
    overlayY: 0,
    progress: 0,
    showPopup: false,
  });
  assert.equal(app.getSceneState(), config.sceneStates.BASE);
});

test('getSceneState tracks base, hover, active and popup scenes', () => {
  const hotspot = config.hotspots[1];
  assert.equal(app.getSceneState(), config.sceneStates.BASE);

  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;
  app.mouseMoved();
  assert.equal(app.getSceneState(), config.sceneStates.HOVER);

  app.mousePressed();
  assert.equal(app.getSceneState(), config.sceneStates.ACTIVE);

  app.reset();
  p5.mouseX = 0;
  p5.mouseY = 0;
  p5.calls.length = 0;
  for (let i = 0; i <= config.sessionFrames; i += 1) app.draw();
  assert.equal(app.getSceneState(), config.sceneStates.POPUP);
});

test('keyPressed activates, clears and resets through the configured bindings', () => {
  const hotspot = config.hotspots[2];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;
  app.mouseMoved();
  assert.equal(app.getSceneState(), config.sceneStates.HOVER);

  p5.key = config.keys.activate;
  assert.equal(app.keyPressed(), hotspot.id);
  assert.equal(app.getState().activeHotspotId, hotspot.id);
  assert.equal(assets.getVideo(hotspot.videoKey).playing, true);
  assert.equal(app.getSceneState(), config.sceneStates.ACTIVE);

  p5.key = config.keys.clear;
  assert.equal(app.keyPressed(), null);
  assert.equal(app.getState().activeHotspotId, null);
  assert.equal(app.getState().fading, false);
  assert.equal(app.getState().overlayY, 0);
  assert.equal(assets.getVideo(hotspot.videoKey).playing, false);
  assert.equal(app.getSceneState(), config.sceneStates.HOVER);

  p5.key = config.keys.activate.toUpperCase();
  assert.equal(app.keyPressed(), hotspot.id);

  p5.key = config.keys.reset;
  assert.equal(app.keyPressed(), null);
  assert.deepEqual(app.getState(), {
    hoveredHotspotId: null,
    activeHotspotId: null,
    fading: false,
    overlayY: 0,
    progress: 0,
    showPopup: false,
  });
  assert.equal(assets.getVideo(hotspot.videoKey).playing, false);
  assert.equal(app.getSceneState(), config.sceneStates.BASE);
});

test('keyPressed falls back to the hovered hotspot and ignores unbound keys', () => {
  const hotspot = config.hotspots[3];
  p5.mouseX = hotspot.x;
  p5.mouseY = hotspot.y;
  app.mouseMoved();

  p5.mouseX = 0;
  p5.mouseY = 0;
  assert.equal(app.keyPressed('Enter'), hotspot.id);
  assert.equal(app.getState().activeHotspotId, hotspot.id);

  assert.equal(app.keyPressed('x'), hotspot.id);
  assert.equal(app.getState().activeHotspotId, hotspot.id);
  assert.equal(app.getState().fading, true);

  p5.key = '';
  assert.equal(app.keyPressed(), hotspot.id);
  assert.equal(app.keyPressed(null), hotspot.id);
});
