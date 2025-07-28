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

  if (showImg3 || showImg5 || showImg7 || showImg9 || showImg11 || showImg13 || showImg15) {
    fading = true;
    overlayY = 0;
  } else {
    fading = false;
  }
}

function drawEyes(x, y) {
  let eyeDistance = 50, eyeRadius = 20, pupilRadius = 8;
  let maxOffset = eyeRadius - pupilRadius;
  let leftEyeX = x - eyeDistance, rightEyeX = x + eyeDistance;
  let eyeY = y + 20;
  let dx = mouseX - x, dy = mouseY - y, angle = atan2(dy, dx);
  let offsetX = cos(angle) * maxOffset;
  let offsetY = sin(angle) * maxOffset;
  fill(255); stroke(0); strokeWeight(2);
  ellipse(leftEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);
  ellipse(rightEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);
  fill(0); noStroke();
  ellipse(leftEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
  ellipse(rightEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
}
