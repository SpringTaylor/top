import test from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';

test('config exposes the expected canvas and timing defaults', () => {
  assert.equal(config.canvas.width, 1920);
  assert.equal(config.canvas.height, 1080);
  assert.equal(config.sessionFrames, 60 * 60);
  assert.equal(config.hotspotRadius, 10);
  assert.equal(config.fadeStep, 10);
  assert.equal(config.colors.background, 255);
});

test('special image keys exist in the image manifest', () => {
  for (const key of [config.baseImageKey, config.overlayImageKey, config.popupImageKey]) {
    assert.ok(config.images[key], `missing image for "${key}"`);
  }
});

test('hotspots are unique, inside the canvas and reference known assets', () => {
  const ids = new Set();

  for (const hotspot of config.hotspots) {
    assert.equal(typeof hotspot.id, 'string');
    assert.ok(hotspot.id.length > 0);
    assert.ok(!ids.has(hotspot.id), `duplicate hotspot id: ${hotspot.id}`);
    ids.add(hotspot.id);

    assert.ok(hotspot.x >= 0 && hotspot.x <= config.canvas.width, `${hotspot.id} x out of canvas`);
    assert.ok(hotspot.y >= 0 && hotspot.y <= config.canvas.height, `${hotspot.id} y out of canvas`);

    assert.ok(config.images[hotspot.hoverImageKey], `${hotspot.id} hover image missing`);
    assert.ok(config.images[hotspot.activeImageKey], `${hotspot.id} active image missing`);
    assert.ok(config.videos[hotspot.videoKey], `${hotspot.id} video missing`);

    const box = hotspot.videoBox;
    assert.ok(box, `${hotspot.id} videoBox missing`);
    assert.ok(box.width > 0 && box.height > 0, `${hotspot.id} videoBox has no area`);
    assert.ok(box.x >= 0 && box.x + box.width <= config.canvas.width, `${hotspot.id} videoBox x out of canvas`);
    assert.ok(box.y >= 0 && box.y + box.height <= config.canvas.height, `${hotspot.id} videoBox y out of canvas`);
    assert.ok(['aspect', 'stretch'].includes(hotspot.videoFit), `${hotspot.id} has an unknown videoFit`);
  }
});

test('progress bar and eye configuration stay inside the canvas', () => {
  const { originX, strokeColor, strokeWeight } = config.progressBar;
  assert.ok(originX >= 0 && originX <= config.canvas.width);
  assert.equal(strokeColor.length, 3);
  assert.ok(strokeWeight > 0);

  const eyes = config.eyes;
  assert.ok(eyes.eyeRadius > eyes.pupilRadius);
  assert.ok(eyes.x - eyes.eyeDistance >= 0 && eyes.x + eyes.eyeDistance <= config.canvas.width);
  assert.ok(eyes.y + eyes.verticalOffset >= 0 && eyes.y + eyes.verticalOffset <= config.canvas.height);
});

test('shared enums and interaction keys are frozen and consistent', () => {
  assert.equal(Object.isFrozen(config.videoFit), true);
  assert.equal(Object.isFrozen(config.sceneStates), true);
  assert.equal(Object.isFrozen(config.keys), true);

  assert.deepEqual(Object.values(config.videoFit).sort(), ['aspect', 'stretch']);
  assert.deepEqual(Object.values(config.sceneStates).sort(), ['active', 'base', 'hover', 'popup']);

  const fits = Object.values(config.videoFit);
  for (const hotspot of config.hotspots) {
    assert.ok(fits.includes(hotspot.videoFit), `${hotspot.id} has an unregistered videoFit`);
  }

  const bindings = Object.values(config.keys);
  assert.equal(bindings.length, 3);
  for (const binding of bindings) {
    assert.equal(typeof binding, 'string');
    assert.ok(binding.trim().length > 0, 'key bindings must not be blank');
  }
  const normalized = bindings.map((binding) => binding.trim().toLowerCase());
  assert.equal(new Set(normalized).size, bindings.length, 'key bindings must be unique');
});

test('asset base path and eye styling defaults are configured', () => {
  assert.equal(config.assetBasePath, '');

  const { eyes } = config;
  assert.ok(Number.isFinite(eyes.eyeFill));
  assert.ok(Number.isFinite(eyes.pupilFill));
  assert.ok(Number.isFinite(eyes.outlineColor));
  assert.ok(Number.isFinite(eyes.outlineWeight) && eyes.outlineWeight > 0);
});

test('nested configuration entries are frozen', () => {
  assert.equal(Object.isFrozen(config), true);
  assert.equal(Object.isFrozen(config.hotspots), true);
  assert.equal(Object.isFrozen(config.images), true);
  assert.equal(Object.isFrozen(config.videos), true);
  assert.equal(Object.isFrozen(config.eyes), true);
  assert.equal(Object.isFrozen(config.progressBar), true);
  assert.equal(Object.isFrozen(config.progressBar.strokeColor), true);

  for (const hotspot of config.hotspots) {
    assert.equal(Object.isFrozen(hotspot), true, `${hotspot.id} should be frozen`);
    assert.equal(Object.isFrozen(hotspot.videoBox), true, `${hotspot.id} videoBox should be frozen`);
  }
});

test('validate accepts the shipped config and reports broken entries', () => {
  assert.deepEqual(config.validate(), []);
  assert.ok(config.validate({}).length > 0, 'an empty config must report problems');

  const broken = config.validate({
    ...config,
    canvas: { width: 0, height: -1 },
    sessionFrames: 0,
    hotspotRadius: -5,
    fadeStep: 0,
    assetBasePath: 42,
    keys: { activate: '', clear: 'Enter', reset: 'ENTER' },
    images: { ...config.images, img2: '' },
    videos: { ...config.videos },
    hotspots: [
      {
        ...config.hotspots[0],
        id: '',
        x: -1,
        y: NaN,
        hoverImageKey: 'missing',
        videoKey: 'nope',
        videoBox: { x: -5, y: 10, width: 100, height: 100 },
        videoFit: 'cover',
      },
      { ...config.hotspots[1], id: 'gh' },
      { ...config.hotspots[2], id: 'gh' },
    ],
  });
  const report = broken.join('\n');

  assert.match(report, /canvas\.width/);
  assert.match(report, /canvas\.height/);
  assert.match(report, /sessionFrames/);
  assert.match(report, /hotspotRadius/);
  assert.match(report, /fadeStep/);
  assert.match(report, /assetBasePath/);
  assert.match(report, /images\.img2/);
  assert.match(report, /keys\.activate/);
  assert.match(report, /keys\.reset duplicates/);
  assert.match(report, /hotspots\[0\]\.id/);
  assert.match(report, /hotspots\[0\]\.x/);
  assert.match(report, /hotspots\[0\]\.y/);
  assert.match(report, /hoverImageKey/);
  assert.match(report, /videoKey/);
  assert.match(report, /videoBox\.x/);
  assert.match(report, /videoFit/);
  assert.match(report, /gh\.id is duplicated/);
});
