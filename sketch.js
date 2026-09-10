/**
 * Thin browser entry point.
 *
 * The sketch implementation lives in `src/`:
 *   src/config.js  -> `SketchConfig`  (canvas, enums, key bindings, manifest, UI config)
 *   src/assets.js  -> `SketchAssets`  (manifest path resolution, loading and playback)
 *   src/loader.js  -> `SketchLoader`  (preload pipeline, validation, placeholders, retry)
 *   src/errors.js  -> `SketchErrors`  (structured error log, global capture)
 *   src/ui/errorOverlay.js -> `SketchErrorOverlay` (DOM error panel with retry)
 *   src/sketch.js  -> `SketchApp`     (state machine, pure helpers, lifecycle)
 *
 * `index.html` loads the modules in dependency order:
 * config -> assets -> loader -> errors -> ui/errorOverlay -> sketch -> this file.
 * This file only exposes the p5.js global-mode lifecycle hooks (including
 * keyboard controls handled by `SketchApp.keyPressed`).
 */
(function (global) {
  'use strict';

  const app = global.SketchApp;

  if (!app) {
    if (global.console && typeof global.console.error === 'function') {
      global.console.error(
        '[sketch] SketchApp is unavailable. Load src/config.js, src/assets.js, src/loader.js, src/errors.js and src/sketch.js before sketch.js.',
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

  global.keyPressed = function () {
    app.keyPressed();
  };

  // Manual retry hook for assets that failed to load (also available from the
  // browser console: `retryFailedAssets()`).
  if (typeof app.retryFailedAssets === 'function') {
    global.retryFailedAssets = function (p5) {
      return app.retryFailedAssets(p5);
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
