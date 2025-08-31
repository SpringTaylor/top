import test from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import app from '../src/sketch.js';

test('findHotspotAt matches the hotspot under the pointer within the radius', () => {
  const hotspot = config.hotspots[0];

  assert.equal(app.findHotspotAt(hotspot.x, hotspot.y).id, hotspot.id);
  assert.equal(app.findHotspotAt(hotspot.x + config.hotspotRadius, hotspot.y).id, hotspot.id);
  assert.equal(app.findHotspotAt(hotspot.x + config.hotspotRadius + 0.5, hotspot.y), null);
  assert.equal(app.findHotspotAt(NaN, hotspot.y), null);
  assert.equal(app.findHotspotAt(undefined, undefined), null);
});

test('findHotspotAt honours a custom radius', () => {
  const hotspot = config.hotspots[0];
  assert.equal(app.findHotspotAt(hotspot.x + 30, hotspot.y, 40).id, hotspot.id);
  assert.equal(app.findHotspotAt(hotspot.x + 30, hotspot.y, 20), null);
});

test('computeAspectFit letterboxes wide sources and pillarboxes tall sources', () => {
  const wide = app.computeAspectFit(1600, 900, { x: 100, y: 50, width: 400, height: 400 });
  assert.equal(wide.width, 400);
  assert.equal(wide.height, 225);
  assert.equal(wide.x, 100);
  assert.equal(wide.y, 50 + (400 - 225) / 2);

  const tall = app.computeAspectFit(500, 1000, { x: 0, y: 0, width: 400, height: 400 });
  assert.equal(tall.height, 400);
  assert.equal(tall.width, 200);
  assert.equal(tall.x, 100);
  assert.equal(tall.y, 0);
});

test('computeAspectFit returns null for missing or invalid inputs', () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  assert.equal(app.computeAspectFit(0, 0, box), null);
  assert.equal(app.computeAspectFit(100, undefined, box), null);
  assert.equal(app.computeAspectFit(100, 100, null), null);
  assert.equal(app.computeAspectFit(100, 100, { x: 0, y: 0, width: 0, height: 100 }), null);
  assert.equal(app.computeAspectFit(100, 100, { x: 0, y: 0, width: 100, height: -5 }), null);
});

test('computeProgressVertices traces the full border at completion', () => {
  const { width, height } = config.canvas;
  const { originX } = config.progressBar;

  const full = app.computeProgressVertices(config.sessionFrames, config.sessionFrames, width, height, originX);
  assert.deepEqual(full, [
    [originX, 0],
    [width, 0],
    [width, height],
    [0, height],
    [0, 0],
    [originX, 0],
  ]);

  const empty = app.computeProgressVertices(0, config.sessionFrames, width, height, originX);
  assert.deepEqual(empty, [[originX, 0]]);
});

test('computeProgressVertices at half-way reaches the middle of the bottom edge', () => {
  const total = config.sessionFrames;
  const vertices = app.computeProgressVertices(total / 2, total, 1920, 1080, 960);
  assert.deepEqual(vertices, [
    [960, 0],
    [1920, 0],
    [1920, 1080],
    [960, 1080],
  ]);
});

test('computeProgressVertices clamps invalid progress and total values', () => {
  const vertices = app.computeProgressVertices(-50, 0, 1920, 1080, 960);
  assert.deepEqual(vertices, [[960, 0]]);

  const clamped = app.computeProgressVertices(999999, config.sessionFrames, 1920, 1080, 960);
  assert.equal(clamped.length, 6);
});
