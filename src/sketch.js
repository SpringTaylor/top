/**
 * Sketch state machine, pure geometry helpers and p5.js lifecycle hooks.
 *
 * Load order: src/config.js -> src/assets.js -> src/loader.js ->
 * src/errors.js -> src/ui/errorOverlay.js -> src/sketch.js -> sketch.js.
 * The pure helpers (`findHotspotAt`, `computeAspectFit`,
 * `computeProgressVertices`) and state query (`getSceneState`) live on
 * `SketchApp` so they can be unit tested without a real p5.js instance.
 * Shared enums (`config.videoFit`, `config.sceneStates`) and keyboard
 * bindings (`config.keys`) are read from `src/config.js`.
 */
(function (global, factory) {
  'use strict';

  const config = global.SketchConfig || (typeof require === 'function' ? require('./config.js') : null);
  const assets = global.SketchAssets || (typeof require === 'function' ? require('./assets.js') : null);
  const loader = global.SketchLoader || (typeof require === 'function' ? require('./loader.js') : null);
  const errors = global.SketchErrors || (typeof require === 'function' ? require('./errors.js') : null);

  const app = factory(global, config, assets, loader, errors);

  global.SketchApp = app;
  if (typeof module !== 'undefined' && module.exports) module.exports = app;
})(
  typeof globalThis !== 'undefined' ? globalThis : window,
  function factory(global, config, assets, loader, errors) {
    'use strict';

    if (!config) throw new Error('SketchApp requires src/config.js to be loaded first.');
    if (!assets) throw new Error('SketchApp requires src/assets.js to be loaded first.');
    if (!loader) throw new Error('SketchApp requires src/loader.js to be loaded first.');
    if (!errors) throw new Error('SketchApp requires src/errors.js to be loaded first.');

    const SCENE_STATES = config.sceneStates;
    const VIDEO_FIT = config.videoFit;
    const KEYS = config.keys;
    const ERROR_CODES = errors.ERROR_CODES;

    const state = {
      hoveredHotspotId: null,
      activeHotspotId: null,
      fading: false,
      overlayY: 0,
      progress: 0,
      showPopup: false,
    };

    const warned = new Set();

    // ---------------------------------------------------------------------
    // Boundary guards and structured logging
    // ---------------------------------------------------------------------

    /** Reports a boundary warning once per distinct message. */
    function warnOnce(message, code, details) {
      if (warned.has(message)) return;
      warned.add(message);
      errors.warn(message, {
        code: code || ERROR_CODES.INVALID_INPUT,
        source: 'sketch',
        details,
      });
    }

    /** Reports an error through the structured error log. */
    function reportError(input, code, details) {
      return errors.error(input, {
        code: code || ERROR_CODES.RUNTIME,
        source: 'sketch',
        details,
      });
    }

    /** True for finite numbers strictly greater than zero. */
    function isPositiveSize(value) {
      return typeof value === 'number' && Number.isFinite(value) && value > 0;
    }

    /**
     * A canvas is renderable only when the p5 host exists and reports a
     * positive, finite width and height (zero-size window / DOM missing).
     */
    function isCanvasReady(p) {
      return Boolean(p) && isPositiveSize(p.width) && isPositiveSize(p.height);
    }

    /**
     * Reads the pointer position from the p5 host. Returns `null` when the
     * coordinates are missing or not finite numbers (invalid pointer event).
     *
     * @param {object} [p] p5 host; defaults to the global p5 scope.
     * @returns {{ x: number, y: number }|null} pointer position or `null`.
     */
    function readPointer(p) {
      const host = p === undefined ? global : p;
      if (!host || typeof host !== 'object') return null;
      const x = host.mouseX;
      const y = host.mouseY;
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
      }
      return { x, y };
    }

    // ---------------------------------------------------------------------
    // Pure helpers
    // ---------------------------------------------------------------------

    /** Returns the hotspot with the given id, or `null`. */
    function findHotspot(hotspotId) {
      if (typeof hotspotId !== 'string') return null;
      return config.hotspots.find((hotspot) => hotspot.id === hotspotId) || null;
    }

    /**
     * Resolves a hotspot reference used by keyboard shortcuts, pointer events
     * or external callers: an id string, a zero-based numeric index (bounds
     * checked against `config.hotspots`) or a hotspot-like object with an `id`.
     *
     * @param {string|number|object} target hotspot reference.
     * @returns {object|null} declared hotspot, or `null` when unknown or the
     *   index is out of range.
     */
    function resolveHotspot(target) {
      if (typeof target === 'string') return findHotspot(target);
      if (typeof target === 'number') {
        if (!Number.isInteger(target)) {
          warnOnce(
            `hotspot index ${String(target)} is not an integer`,
            ERROR_CODES.INVALID_INPUT,
            { index: target },
          );
          return null;
        }
        if (target < 0 || target >= config.hotspots.length) {
          warnOnce(
            `hotspot index ${target} is out of range (0..${config.hotspots.length - 1})`,
            ERROR_CODES.OUT_OF_RANGE,
            { index: target, count: config.hotspots.length },
          );
          return null;
        }
        return config.hotspots[target] || null;
      }
      if (target && typeof target === 'object' && typeof target.id === 'string') {
        return findHotspot(target.id);
      }
      return null;
    }

    /**
     * Returns the first hotspot whose center is within `radius` of (x, y).
     * Hotspot order wins when two centers overlap.
     */
    function findHotspotAt(x, y, radius) {
      const hitRadius = typeof radius === 'number' && Number.isFinite(radius) && radius >= 0
        ? radius
        : config.hotspotRadius;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      for (let i = 0; i < config.hotspots.length; i += 1) {
        const hotspot = config.hotspots[i];
        if (Math.hypot(x - hotspot.x, y - hotspot.y) <= hitRadius) return hotspot;
      }
      return null;
    }

    /**
     * Fits a `sourceWidth x sourceHeight` source inside `box` while keeping
     * its aspect ratio and centering it. Returns `null` when the source has no
     * measurable size yet (e.g. a video that has not reported metadata).
     */
    function computeAspectFit(sourceWidth, sourceHeight, box) {
      if (!box) return null;
      const boxWidth = box.width;
      const boxHeight = box.height;
      if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
        return null;
      }
      if (!Number.isFinite(boxWidth) || !Number.isFinite(boxHeight) || boxWidth <= 0 || boxHeight <= 0) {
        return null;
      }
      if (!Number.isFinite(box.x) || !Number.isFinite(box.y)) return null;

      const sourceRatio = sourceWidth / sourceHeight;
      const boxRatio = boxWidth / boxHeight;
      let drawWidth;
      let drawHeight;
      if (sourceRatio > boxRatio) {
        drawWidth = boxWidth;
        drawHeight = boxWidth / sourceRatio;
      } else {
        drawHeight = boxHeight;
        drawWidth = boxHeight * sourceRatio;
      }

      return {
        x: box.x + (boxWidth - drawWidth) / 2,
        y: box.y + (boxHeight - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      };
    }

    /**
     * Builds the progress-bar polyline for the given progress.
     * The bar starts at the top center, runs clockwise around the canvas edge
     * and closes again at the top center after `2 * (width + height)` pixels.
     */
    function computeProgressVertices(progress, totalFrames, canvasWidth, canvasHeight, originX) {
      const safeTotal = Number.isFinite(totalFrames) && totalFrames > 0 ? totalFrames : 1;
      const clampedProgress = Math.min(Math.max(Number.isFinite(progress) ? progress : 0, 0), safeTotal);
      let remaining = (clampedProgress / safeTotal) * 2 * (canvasWidth + canvasHeight);
      const startX = Number.isFinite(originX) ? originX : canvasWidth / 2;
      const vertices = [[startX, 0]];

      if (remaining > 0) {
        const step = Math.min(remaining, Math.max(canvasWidth - startX, 0));
        vertices.push([startX + step, 0]);
        remaining -= step;
      }
      if (remaining > 0) {
        const step = Math.min(remaining, canvasHeight);
        vertices.push([canvasWidth, step]);
        remaining -= step;
      }
      if (remaining > 0) {
        const step = Math.min(remaining, canvasWidth);
        vertices.push([canvasWidth - step, canvasHeight]);
        remaining -= step;
      }
      if (remaining > 0) {
        const step = Math.min(remaining, canvasHeight);
        vertices.push([0, canvasHeight - step]);
        remaining -= step;
      }
      if (remaining > 0) {
        const step = Math.min(remaining, canvasWidth);
        vertices.push([step, 0]);
        remaining -= step;
      }

      return vertices;
    }

    // ---------------------------------------------------------------------
    // State helpers
    // ---------------------------------------------------------------------

    /**
     * Returns the scene that should be rendered for the current state:
     * active hotspot > popup > hovered hotspot > base artwork.
     */
    function getSceneState() {
      if (findHotspot(state.activeHotspotId)) return SCENE_STATES.ACTIVE;
      if (state.showPopup) return SCENE_STATES.POPUP;
      if (findHotspot(state.hoveredHotspotId)) return SCENE_STATES.HOVER;
      return SCENE_STATES.BASE;
    }

    /** Snapshot of the mutable sketch state. */
    function getState() {
      return {
        hoveredHotspotId: state.hoveredHotspotId,
        activeHotspotId: state.activeHotspotId,
        fading: state.fading,
        overlayY: state.overlayY,
        progress: state.progress,
        showPopup: state.showPopup,
      };
    }

    /** Restores the initial state and stops every video (also useful for tests). */
    function reset() {
      state.hoveredHotspotId = null;
      state.activeHotspotId = null;
      state.fading = false;
      state.overlayY = 0;
      state.progress = 0;
      state.showPopup = false;
      assets.syncPlayback(null);
    }

    /**
     * Activates a hotspot, or clears the active scene when `hotspot` is `null`.
     * Starts the matching video and resets the fade overlay.
     *
     * @returns {string|null} the active hotspot id.
     */
    function activateHotspot(hotspot) {
      state.activeHotspotId = hotspot ? hotspot.id : null;
      assets.syncPlayback(state.activeHotspotId);
      state.fading = Boolean(hotspot);
      state.overlayY = 0;
      return state.activeHotspotId;
    }

    // ---------------------------------------------------------------------
    // p5.js lifecycle
    // ---------------------------------------------------------------------

    /**
     * Runs the preload pipeline: manifest validation, p5 loading callbacks,
     * error aggregation, placeholders for missing assets and retry state.
     */
    function preload() {
      return loader.preloadAssets(global);
    }

    /** Snapshot of the asset preload pipeline (status, errors, retry keys). */
    function getAssetLoadState() {
      return loader.getLoadState();
    }

    /** Retries every asset that failed for a retryable reason. */
    function retryFailedAssets(p5) {
      return loader.retryFailed(p5 === undefined ? global : p5);
    }

    function setup() {
      const p = global;
      if (!p || typeof p.createCanvas !== 'function') {
        reportError(
          'p5 createCanvas() is unavailable; the canvas could not be created',
          ERROR_CODES.DOM_UNAVAILABLE,
          { hook: 'setup' },
        );
        return false;
      }
      p.createCanvas(config.canvas.width, config.canvas.height);
      if (typeof p.background === 'function') p.background(config.colors.background);
      return true;
    }

    function draw() {
      const p = global;
      if (!isCanvasReady(p)) {
        warnOnce(
          `draw skipped: canvas size ${String(p ? p.width : undefined)}x${String(p ? p.height : undefined)} is not a positive size`,
          ERROR_CODES.DOM_UNAVAILABLE,
          { hook: 'draw' },
        );
        return false;
      }
      if (typeof p.background === 'function') p.background(config.colors.background);

      const scene = getSceneState();
      if (scene === SCENE_STATES.ACTIVE) {
        const activeHotspot = findHotspot(state.activeHotspotId);
        if (activeHotspot) {
          drawActiveScene(p, activeHotspot);
          updateFade(p);
        } else {
          drawSceneImage(p, config.baseImageKey);
        }
      } else if (scene === SCENE_STATES.HOVER) {
        const hoveredHotspot = findHotspot(state.hoveredHotspotId);
        drawSceneImage(p, hoveredHotspot ? hoveredHotspot.hoverImageKey : config.baseImageKey);
      } else {
        drawSceneImage(p, config.baseImageKey);
      }

      drawProgressBar(p);
      drawEyes(p, config.eyes.x, config.eyes.y);

      if (state.showPopup) drawSceneImage(p, config.popupImageKey);
      return true;
    }

    function mouseMoved() {
      const pointer = readPointer(global);
      if (!pointer) {
        state.hoveredHotspotId = null;
        warnOnce(
          'mouseMoved ignored: pointer coordinates are not finite numbers',
          ERROR_CODES.INVALID_INPUT,
          { hook: 'mouseMoved' },
        );
        return null;
      }
      const hotspot = findHotspotAt(pointer.x, pointer.y);
      state.hoveredHotspotId = hotspot ? hotspot.id : null;
      return state.hoveredHotspotId;
    }

    function mousePressed() {
      const pointer = readPointer(global);
      if (!pointer) {
        warnOnce(
          'mousePressed ignored: pointer coordinates are not finite numbers',
          ERROR_CODES.INVALID_INPUT,
          { hook: 'mousePressed' },
        );
        return state.activeHotspotId;
      }
      return activateHotspot(findHotspotAt(pointer.x, pointer.y));
    }

    function matchesKey(pressed, binding) {
      return typeof pressed === 'string'
        && typeof binding === 'string'
        && binding.length > 0
        && pressed.toLowerCase() === binding.toLowerCase();
    }

    /**
     * Keyboard controls configured via `config.keys`:
     * - `activate` (Enter): activates the hotspot under the pointer, falling
     *   back to the last hovered hotspot.
     * - `clear` (Escape): clears the active scene and stops every video.
     * - `reset` (R): restores the initial sketch state and stops playback.
     *
     * @param {string} [key] key name; defaults to p5's global `key`.
     * @returns {string|null} the active hotspot id after handling the key.
     */
    function keyPressed(key) {
      const p = global;
      const pressed = typeof key === 'string' ? key : (p ? p.key : undefined);
      if (typeof pressed !== 'string' || pressed.length === 0) {
        warnOnce(
          `keyPressed ignored: expected a non-empty key name, received ${typeof pressed}`,
          ERROR_CODES.INVALID_INPUT,
          { hook: 'keyPressed' },
        );
        return state.activeHotspotId;
      }

      if (matchesKey(pressed, KEYS.activate)) {
        const pointer = readPointer(p);
        const hotspot = (pointer ? findHotspotAt(pointer.x, pointer.y) : null)
          || findHotspot(state.hoveredHotspotId);
        return activateHotspot(hotspot);
      }
      if (matchesKey(pressed, KEYS.clear)) return activateHotspot(null);
      if (matchesKey(pressed, KEYS.reset)) {
        reset();
        return state.activeHotspotId;
      }
      return state.activeHotspotId;
    }

    /**
     * Handles a canvas resize request. Zero, negative or non-finite sizes
     * (a collapsed or hidden window) are rejected so the canvas never becomes
     * unrenderable.
     *
     * @param {number} [width] target width; defaults to `window.innerWidth`.
     * @param {number} [height] target height; defaults to `window.innerHeight`.
     * @returns {boolean} `true` when the canvas was resized.
     */
    function windowResized(width, height) {
      const p = global;
      const win = global.window || null;
      const rawWidth = width === undefined ? (win ? win.innerWidth : undefined) : width;
      const rawHeight = height === undefined ? (win ? win.innerHeight : undefined) : height;
      if (!isPositiveSize(rawWidth) || !isPositiveSize(rawHeight)) {
        warnOnce(
          `windowResized ignored invalid size ${String(rawWidth)}x${String(rawHeight)}`,
          ERROR_CODES.INVALID_INPUT,
          { hook: 'windowResized', width: rawWidth, height: rawHeight },
        );
        return false;
      }
      if (!p || typeof p.resizeCanvas !== 'function') {
        warnOnce(
          'windowResized ignored: resizeCanvas() is unavailable',
          ERROR_CODES.DOM_UNAVAILABLE,
          { hook: 'windowResized' },
        );
        return false;
      }
      p.resizeCanvas(rawWidth, rawHeight);
      return true;
    }

    // ---------------------------------------------------------------------
    // Rendering helpers
    // ---------------------------------------------------------------------

    function drawSceneImage(p, imageKey) {
      if (!p || typeof p.image !== 'function') return false;
      const image = assets.getImage(imageKey);
      if (image) {
        p.image(image, 0, 0, p.width, p.height);
        return true;
      }
      const placeholder = assets.getPlaceholder(imageKey);
      if (placeholder) return placeholder.draw(p, 0, 0, p.width, p.height);
      return false;
    }

    function drawActiveScene(p, hotspot) {
      if (!p || typeof p.image !== 'function') return;
      drawSceneImage(p, hotspot.activeImageKey);

      const box = hotspot.videoBox;
      if (!box) return;

      const video = assets.getVideo(hotspot.videoKey);
      if (!video) {
        const placeholder = assets.getPlaceholder(hotspot.videoKey);
        if (placeholder) placeholder.draw(p, box.x, box.y, box.width, box.height);
        return;
      }

      if (hotspot.videoFit === VIDEO_FIT.STRETCH) {
        p.image(video, box.x, box.y, box.width, box.height);
        return;
      }

      const placement = computeAspectFit(video.width, video.height, box);
      if (!placement) return;
      p.image(video, placement.x, placement.y, placement.width, placement.height);
    }

    function updateFade(p) {
      if (!state.fading) return;
      if (!p || typeof p.image !== 'function') return;
      const overlay = assets.getImage(config.overlayImageKey);
      if (overlay) p.image(overlay, 0, state.overlayY, p.width, p.height);
      state.overlayY += config.fadeStep;
      if (state.overlayY > p.height) state.fading = false;
    }

    function drawProgressBar(p) {
      if (!p || typeof p.stroke !== 'function' || typeof p.beginShape !== 'function') return false;
      const vertices = computeProgressVertices(
        state.progress,
        config.sessionFrames,
        p.width,
        p.height,
        config.progressBar.originX,
      );

      p.stroke(...config.progressBar.strokeColor);
      p.strokeWeight(config.progressBar.strokeWeight);
      p.noFill();
      p.beginShape();
      for (let i = 0; i < vertices.length; i += 1) {
        p.vertex(vertices[i][0], vertices[i][1]);
      }
      p.endShape();

      if (state.progress < config.sessionFrames) state.progress += 1;
      else state.showPopup = true;
      return true;
    }

    function drawEyes(p, x, y) {
      if (!p || typeof p.ellipse !== 'function') return false;
      const eyes = config.eyes;
      const eyeRadius = eyes.eyeRadius;
      const pupilRadius = eyes.pupilRadius;
      const maxOffset = Math.max(eyeRadius - pupilRadius, 0);
      const eyeY = y + eyes.verticalOffset;
      const leftEyeX = x - eyes.eyeDistance;
      const rightEyeX = x + eyes.eyeDistance;
      const angle = Math.atan2(p.mouseY - y, p.mouseX - x);
      const offsetX = Math.cos(angle) * maxOffset;
      const offsetY = Math.sin(angle) * maxOffset;

      p.fill(eyes.eyeFill);
      p.stroke(eyes.outlineColor);
      p.strokeWeight(eyes.outlineWeight);
      p.ellipse(leftEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);
      p.ellipse(rightEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);

      p.fill(eyes.pupilFill);
      p.noStroke();
      p.ellipse(leftEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
      p.ellipse(rightEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
      return true;
    }

    return {
      // p5 lifecycle
      preload,
      setup,
      draw,
      mouseMoved,
      mousePressed,
      keyPressed,
      windowResized,
      // pure helpers
      findHotspotAt,
      resolveHotspot,
      computeAspectFit,
      computeProgressVertices,
      // boundary helpers
      readPointer,
      isCanvasReady,
      // state
      getState,
      getSceneState,
      getAssetLoadState,
      retryFailedAssets,
      reset,
    };
  },
);
