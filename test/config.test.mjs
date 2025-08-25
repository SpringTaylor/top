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
