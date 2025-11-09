/**
 * Sketch configuration and asset manifest.
 *
 * Kept free of p5.js dependencies so it can be loaded in the browser (as a
 * classic script) and required from Node for unit tests.
 *
 * Sections:
 *   - CANVAS / SESSION_FRAMES: canvas size and timing defaults
 *   - VIDEO_FIT / SCENE_STATES / KEYS: shared enums and interaction bindings
 *   - IMAGES / VIDEOS: resource manifest (logical key -> file name)
 *   - HOTSPOTS: clickable regions and the assets they reference
 *   - CONFIG: frozen, validated aggregate exposed as `SketchConfig`
 */
(function (global) {
  'use strict';

  const CANVAS = Object.freeze({ width: 1920, height: 1080 });

  // Duration of a full progress-bar loop, in frames (~60s at 60fps).
  const SESSION_FRAMES = 60 * 60;

  // How a video is mapped into its `videoBox`.
  const VIDEO_FIT = Object.freeze({
    ASPECT: 'aspect', // keep the source ratio and center it inside the box
    STRETCH: 'stretch', // fill the box exactly
  });

  // Scene currently rendered by the sketch (see `SketchApp.getSceneState`).
  const SCENE_STATES = Object.freeze({
    BASE: 'base',
    HOVER: 'hover',
    ACTIVE: 'active',
    POPUP: 'popup',
  });

  // Keyboard bindings handled by `SketchApp.keyPressed`.
  const KEYS = Object.freeze({
    activate: 'Enter',
    clear: 'Escape',
    reset: 'r',
  });

  // Optional prefix applied to every manifest file name (e.g. `'assets/'`).
  const ASSET_BASE_PATH = '';

  // Manifest asset kinds handled by the preload pipeline.
  const ASSET_KINDS = Object.freeze({
    IMAGE: 'image',
    VIDEO: 'video',
  });

  // File extensions accepted per asset kind (lowercase, query strings ignored).
  const ASSET_EXTENSIONS = Object.freeze({
    image: Object.freeze(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg']),
    video: Object.freeze(['.mp4', '.webm', '.ogv', '.ogg', '.mov', '.m4v']),
  });

  // Sanity limits enforced by `SketchLoader.validateManifest`.
  const ASSET_LIMITS = Object.freeze({
    maxPerKind: 256,
    maxTotal: 512,
  });

  // Styling and fallback sizes used when a missing asset is drawn as a placeholder.
  const PLACEHOLDER = Object.freeze({
    imageFill: Object.freeze([236, 236, 236]),
    videoFill: Object.freeze([36, 38, 46]),
    strokeColor: Object.freeze([210, 70, 70]),
    strokeWeight: 3,
    textColor: Object.freeze([70, 70, 70]),
    videoTextColor: Object.freeze([235, 235, 235]),
    textSize: 28,
    defaultVideoWidth: 640,
    defaultVideoHeight: 360,
  });

  // Image key -> file name relative to `assetBasePath`.
  const IMAGES = Object.freeze({
    img1: '2.0.png',
    img2: '2gh.png',
    img3: '2.1.png',
    img4: '2ac.png',
    img5: '2.2.png',
    img6: '2sg.png',
    img7: '2.3.png',
    img8: '2ms.png',
    img9: '2.4.png',
    img10: '2eb.png',
    img11: '2.5.png',
    img12: '2gs.png',
    img13: '2.6.png',
    img14: '2e.png',
    img15: '2.7.png',
    img16: '2d.png',
    imgT: '2t.png',
  });

  // Video key -> file name relative to `assetBasePath`.
  const VIDEOS = Object.freeze({
    video: '2dc.mp4',
    video1: '1.mp4',
    video3: '3.mp4',
    video4: '4.mp4',
    video5: '5.mp4',
    video7: '7.mp4',
    video8: '8.mp4',
  });

  /** Freezes a hotspot definition together with its nested video box. */
  function freezeHotspot(hotspot) {
    return Object.freeze({
      ...hotspot,
      videoBox: Object.freeze({ ...hotspot.videoBox }),
    });
  }

  /**
   * Interactive hotspots.
   *
   * - `x`, `y`: clickable center in canvas coordinates.
   * - `hoverImageKey`: artwork shown while the pointer hovers the hotspot.
   * - `activeImageKey`: artwork shown after the hotspot is clicked.
   * - `videoKey`, `videoBox`: video drawn on top of the active artwork.
   * - `videoFit`: one of `VIDEO_FIT` (`ASPECT` keeps the source ratio inside
   *   the box, `STRETCH` fills the box exactly).
   */
  const HOTSPOTS = Object.freeze([
    {
      id: 'gh',
      x: 1444,
      y: 832,
      hoverImageKey: 'img2',
      activeImageKey: 'img3',
      videoKey: 'video1',
      videoBox: { x: 730, y: 280, width: 470, height: 500 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'ac',
      x: 665,
      y: 934,
      hoverImageKey: 'img4',
      activeImageKey: 'img5',
      videoKey: 'video8',
      videoBox: { x: 680, y: 370, width: 550, height: 410 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'sg',
      x: 508,
      y: 435,
      hoverImageKey: 'img6',
      activeImageKey: 'img7',
      videoKey: 'video3',
      videoBox: { x: 700, y: 300, width: 500, height: 460 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'ms',
      x: 1394,
      y: 348,
      hoverImageKey: 'img8',
      activeImageKey: 'img9',
      videoKey: 'video4',
      videoBox: { x: 760, y: 380, width: 400, height: 300 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'eb',
      x: 575,
      y: 272,
      hoverImageKey: 'img10',
      activeImageKey: 'img11',
      videoKey: 'video5',
      videoBox: { x: 680, y: 320, width: 550, height: 450 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'gs',
      x: 1164,
      y: 967,
      hoverImageKey: 'img12',
      activeImageKey: 'img13',
      videoKey: 'video',
      videoBox: { x: 710, y: 260, width: 510, height: 554 },
      videoFit: VIDEO_FIT.STRETCH,
    },
    {
      id: 'e',
      x: 371,
      y: 868,
      hoverImageKey: 'img14',
      activeImageKey: 'img15',
      videoKey: 'video7',
      videoBox: { x: 680, y: 320, width: 560, height: 440 },
      videoFit: VIDEO_FIT.ASPECT,
    },
  ].map(freezeHotspot));

  function isPositiveFinite(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
  }

  function isNonNegativeFinite(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function hasKey(object, key) {
    return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key);
  }

  /**
   * Returns a list of human-readable configuration problems.
   * An empty array means the configuration is internally consistent.
   *
   * @param {object} [target] configuration object to inspect (defaults to `CONFIG`).
   * @returns {string[]} validation problems.
   */
  function validateConfig(target) {
    const cfg = target && typeof target === 'object' ? target : CONFIG;
    const problems = [];

    const canvas = cfg.canvas && typeof cfg.canvas === 'object' ? cfg.canvas : {};
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const hasCanvas = isPositiveFinite(canvasWidth) && isPositiveFinite(canvasHeight);
    if (!isPositiveFinite(canvasWidth)) problems.push('canvas.width must be a positive finite number');
    if (!isPositiveFinite(canvasHeight)) problems.push('canvas.height must be a positive finite number');

    if (!isPositiveFinite(cfg.sessionFrames)) problems.push('sessionFrames must be a positive finite number');
    if (!isNonNegativeFinite(cfg.hotspotRadius)) problems.push('hotspotRadius must be a non-negative finite number');
    if (!isPositiveFinite(cfg.fadeStep)) problems.push('fadeStep must be a positive finite number');
    if (typeof cfg.assetBasePath !== 'string') problems.push('assetBasePath must be a string');

    if (cfg.assetExtensions !== undefined) {
      const extensions = cfg.assetExtensions && typeof cfg.assetExtensions === 'object' ? cfg.assetExtensions : {};
      ['image', 'video'].forEach((kind) => {
        const list = extensions[kind];
        if (!Array.isArray(list) || list.length === 0) {
          problems.push(`assetExtensions.${kind} must be a non-empty array of extensions`);
          return;
        }
        list.forEach((extension, index) => {
          if (!isNonEmptyString(extension) || extension.trim()[0] !== '.') {
            problems.push(`assetExtensions.${kind}[${index}] must be a non-empty string starting with "."`);
          }
        });
      });
    }

    if (cfg.assetLimits !== undefined) {
      const limits = cfg.assetLimits && typeof cfg.assetLimits === 'object' ? cfg.assetLimits : {};
      ['maxPerKind', 'maxTotal'].forEach((name) => {
        if (!Number.isInteger(limits[name]) || limits[name] <= 0) {
          problems.push(`assetLimits.${name} must be a positive integer`);
        }
      });
      if (Number.isInteger(limits.maxPerKind) && Number.isInteger(limits.maxTotal)
        && limits.maxTotal < limits.maxPerKind) {
        problems.push('assetLimits.maxTotal must be greater than or equal to assetLimits.maxPerKind');
      }
    }

    if (cfg.placeholder !== undefined) {
      const placeholder = cfg.placeholder && typeof cfg.placeholder === 'object' ? cfg.placeholder : {};
      ['imageFill', 'videoFill', 'strokeColor', 'textColor', 'videoTextColor'].forEach((name) => {
        const color = placeholder[name];
        if (!Array.isArray(color) || color.length !== 3 || color.some((channel) => !Number.isFinite(channel))) {
          problems.push(`placeholder.${name} must be an array of three finite color channels`);
        }
      });
      if (!isPositiveFinite(placeholder.textSize)) problems.push('placeholder.textSize must be a positive finite number');
      if (!isNonNegativeFinite(placeholder.strokeWeight)) {
        problems.push('placeholder.strokeWeight must be a non-negative finite number');
      }
      if (!isPositiveFinite(placeholder.defaultVideoWidth)) {
        problems.push('placeholder.defaultVideoWidth must be a positive finite number');
      }
      if (!isPositiveFinite(placeholder.defaultVideoHeight)) {
        problems.push('placeholder.defaultVideoHeight must be a positive finite number');
      }
    }

    const images = cfg.images && typeof cfg.images === 'object' ? cfg.images : {};
    const videos = cfg.videos && typeof cfg.videos === 'object' ? cfg.videos : {};
    Object.keys(images).forEach((key) => {
      if (!isNonEmptyString(images[key])) problems.push(`images.${key} must be a non-empty file name`);
    });
    Object.keys(videos).forEach((key) => {
      if (!isNonEmptyString(videos[key])) problems.push(`videos.${key} must be a non-empty file name`);
    });

    ['baseImageKey', 'overlayImageKey', 'popupImageKey'].forEach((field) => {
      const key = cfg[field];
      if (!isNonEmptyString(key)) problems.push(`${field} must be a non-empty image key`);
      else if (!hasKey(images, key)) problems.push(`${field} ("${key}") is not declared in images`);
    });

    const keys = cfg.keys && typeof cfg.keys === 'object' ? cfg.keys : {};
    const bindings = new Map();
    ['activate', 'clear', 'reset'].forEach((name) => {
      const binding = keys[name];
      if (!isNonEmptyString(binding)) {
        problems.push(`keys.${name} must be a non-empty key binding`);
        return;
      }
      const normalized = binding.trim().toLowerCase();
      if (bindings.has(normalized)) {
        problems.push(`keys.${name} duplicates the "${bindings.get(normalized)}" binding ("${binding}")`);
      } else {
        bindings.set(normalized, name);
      }
    });

    if (!Array.isArray(cfg.hotspots) || cfg.hotspots.length === 0) {
      problems.push('hotspots must be a non-empty array');
    } else {
      const fits = Object.keys(VIDEO_FIT).map((name) => VIDEO_FIT[name]);
      const seenIds = new Set();
      cfg.hotspots.forEach((hotspot, index) => {
        if (!hotspot || typeof hotspot !== 'object') {
          problems.push(`hotspots[${index}] must be an object`);
          return;
        }
        const label = isNonEmptyString(hotspot.id) ? hotspot.id : `hotspots[${index}]`;

        if (!isNonEmptyString(hotspot.id)) problems.push(`${label}.id must be a non-empty string`);
        else if (seenIds.has(hotspot.id)) problems.push(`${label}.id is duplicated`);
        else seenIds.add(hotspot.id);

        if (!Number.isFinite(hotspot.x) || hotspot.x < 0) {
          problems.push(`${label}.x must be a non-negative finite number`);
        } else if (hasCanvas && hotspot.x > canvasWidth) {
          problems.push(`${label}.x is outside the canvas width`);
        }
        if (!Number.isFinite(hotspot.y) || hotspot.y < 0) {
          problems.push(`${label}.y must be a non-negative finite number`);
        } else if (hasCanvas && hotspot.y > canvasHeight) {
          problems.push(`${label}.y is outside the canvas height`);
        }

        if (!hasKey(images, hotspot.hoverImageKey)) {
          problems.push(`${label}.hoverImageKey ("${hotspot.hoverImageKey}") is not declared in images`);
        }
        if (!hasKey(images, hotspot.activeImageKey)) {
          problems.push(`${label}.activeImageKey ("${hotspot.activeImageKey}") is not declared in images`);
        }
        if (!hasKey(videos, hotspot.videoKey)) {
          problems.push(`${label}.videoKey ("${hotspot.videoKey}") is not declared in videos`);
        }

        const box = hotspot.videoBox;
        if (!box || typeof box !== 'object') {
          problems.push(`${label}.videoBox must be an object`);
        } else {
          if (!Number.isFinite(box.x) || !Number.isFinite(box.y)) {
            problems.push(`${label}.videoBox x/y must be finite numbers`);
          }
          if (!isPositiveFinite(box.width) || !isPositiveFinite(box.height)) {
            problems.push(`${label}.videoBox width/height must be positive finite numbers`);
          } else if (Number.isFinite(box.x) && Number.isFinite(box.y)) {
            if (box.x < 0) problems.push(`${label}.videoBox.x must be non-negative`);
            else if (hasCanvas && box.x + box.width > canvasWidth) {
              problems.push(`${label}.videoBox exceeds the canvas width`);
            }
            if (box.y < 0) problems.push(`${label}.videoBox.y must be non-negative`);
            else if (hasCanvas && box.y + box.height > canvasHeight) {
              problems.push(`${label}.videoBox exceeds the canvas height`);
            }
          }
        }

        if (fits.indexOf(hotspot.videoFit) === -1) {
          problems.push(`${label}.videoFit must be one of ${fits.join(', ')}`);
        }
      });
    }

    return problems;
  }

  const CONFIG = Object.freeze({
    canvas: CANVAS,
    sessionFrames: SESSION_FRAMES,
    hotspotRadius: 10,
    fadeStep: 10,
    assetBasePath: ASSET_BASE_PATH,
    assetKinds: ASSET_KINDS,
    assetExtensions: ASSET_EXTENSIONS,
    assetLimits: ASSET_LIMITS,
    placeholder: PLACEHOLDER,
    videoFit: VIDEO_FIT,
    sceneStates: SCENE_STATES,
    keys: KEYS,
    baseImageKey: 'img1',
    overlayImageKey: 'img16',
    popupImageKey: 'imgT',
    colors: Object.freeze({ background: 255 }),
    progressBar: Object.freeze({
      originX: 960,
      strokeColor: Object.freeze([239, 255, 123]),
      strokeWeight: 20,
    }),
    eyes: Object.freeze({
      x: 1790,
      y: 40,
      eyeDistance: 50,
      eyeRadius: 20,
      pupilRadius: 8,
      verticalOffset: 20,
      eyeFill: 255,
      outlineColor: 0,
      outlineWeight: 2,
      pupilFill: 0,
    }),
    images: IMAGES,
    videos: VIDEOS,
    hotspots: HOTSPOTS,
    validate: validateConfig,
  });

  global.SketchConfig = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : window);
