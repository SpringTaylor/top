/**
 * Thin browser entry point.
 *
 * The sketch implementation lives in `src/`:
 *   src/config.js  -> `SketchConfig`  (canvas, manifest, hotspots, UI config)
 *   src/assets.js  -> `SketchAssets`  (image/video loading and playback)
 *   src/sketch.js  -> `SketchApp`     (state machine, pure helpers, lifecycle)
 *
 * `index.html` loads the modules in dependency order:
 * config -> assets -> sketch -> this file.
 * This file only exposes the p5.js global-mode lifecycle hooks.
 */
(function (global) {
  'use strict';

  const app = global.SketchApp;

  if (!app) {
    if (global.console && typeof global.console.error === 'function') {
      global.console.error(
        '[sketch] SketchApp is unavailable. Load src/config.js, src/assets.js and src/sketch.js before sketch.js.',
      );
    }
    return;
  }

  global.preload = function () {
    app.preload();
  };

  global.setup = function () {
    app.setup();
  };

  global.draw = function () {
    app.draw();
  };

  global.mouseMoved = function () {
    app.mouseMoved();
  };

  global.mousePressed = function () {
    app.mousePressed();
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
