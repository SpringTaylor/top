/**
 * Sketch state machine, pure geometry helpers and p5.js lifecycle hooks.
 *
 * Load order: src/config.js -> src/assets.js -> src/sketch.js -> sketch.js.
 * The pure helpers (`findHotspotAt`, `computeAspectFit`,
 * `computeProgressVertices`) live on `SketchApp` so they can be unit tested
 * without a real p5.js instance.
 */
(function (global, factory) {
  'use strict';

  const config = global.SketchConfig || (typeof require === 'function' ? require('./config.js') : null);
  const assets = global.SketchAssets || (typeof require === 'function' ? require('./assets.js') : null);

  const app = factory(global, config, assets);

  global.SketchApp = app;
  if (typeof module !== 'undefined' && module.exports) module.exports = app;
})(
  typeof globalThis !== 'undefined' ? globalThis : window,
