/**
 * Asset manifest resolution, loading and video playback control.
 *
 * Keeps the manifest from `src/config.js` (`SketchConfig`) decoupled from the
 * p5.js loading APIs, so the module can be unit tested with a fake p5 object.
 *
 * File names declared in the config manifest are resolved through
 * `config.assetBasePath` before being handed to p5, which lets the assets move
 * into a sub-directory or a CDN prefix without touching the config manifest or
 * the sketch code.
 */
(function (global, factory) {
  'use strict';

  const config = global.SketchConfig || (typeof require === 'function' ? require('./config.js') : null);
  const assets = factory(global, config);

  global.SketchAssets = assets;
  if (typeof module !== 'undefined' && module.exports) module.exports = assets;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (global, config) {
  'use strict';

  if (!config) throw new Error('SketchAssets requires src/config.js to be loaded first.');

  const state = {
    images: Object.create(null),
    videos: Object.create(null),
    placeholders: Object.create(null),
    loaded: false,
  };

  const warned = new Set();

  // Derived from the immutable config manifest, so it never needs to be reset.
  let manifestCache = null;

  function hasOwn(object, key) {
    return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key);
  }

  function warnOnce(message) {
    if (warned.has(message)) return;
    warned.add(message);
    if (global.console && typeof global.console.warn === 'function') {
      global.console.warn(`[assets] ${message}`);
    }
  }

  function describeError(error) {
    if (error === null || error === undefined) return 'unknown error';
    if (typeof error === 'string') return error || 'unknown error';
    if (typeof error.message === 'string' && error.message) return error.message;
    if (typeof error.type === 'string' && error.type) return `event "${error.type}"`;
    return String(error);
  }

  /**
   * Normalizes a base path so it either is empty or ends with a single `/`.
   *
   * @param {string} [basePath] raw base path.
   * @returns {string} normalized prefix (`''` for missing/invalid values).
   */
  function normalizeBasePath(basePath) {
    if (typeof basePath !== 'string') return '';
    const trimmed = basePath.trim();
    if (!trimmed) return '';
    const withoutTrailingSlashes = trimmed.replace(/\/+$/, '');
    return withoutTrailingSlashes ? `${withoutTrailingSlashes}/` : '/';
  }

  /**
   * Resolves a manifest file name against an optional base path.
   *
   * Absolute URLs (`https://...`, `data:...`), protocol-relative URLs
   * (`//cdn/...`) and root-relative paths (`/static/...`) are returned as-is.
   *
   * @param {string} fileName manifest file name.
   * @param {string} [basePath] overrides `config.assetBasePath` when provided.
   * @returns {string|null} resolved path, or `null` for invalid file names.
   */
  function resolveAssetPath(fileName, basePath) {
    if (typeof fileName !== 'string') return null;
    const trimmed = fileName.trim();
    if (!trimmed) return null;

    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(trimmed)) return trimmed;

    const rawBase = basePath === undefined ? config.assetBasePath : basePath;
    const prefix = normalizeBasePath(rawBase);
    return prefix ? `${prefix}${trimmed}` : trimmed;
  }

  function hasImage(key) {
    return typeof key === 'string' && hasOwn(config.images, key);
  }

  function hasVideo(key) {
    return typeof key === 'string' && hasOwn(config.videos, key);
  }

  /**
   * Returns the resolved path for an image key, or `null` when the key is not
   * declared in the manifest.
   */
  function getImagePath(key) {
    if (!hasImage(key)) {
      warnOnce(`image key "${String(key)}" is not declared in the manifest`);
      return null;
    }
    return resolveAssetPath(config.images[key]);
  }

  /** Returns the resolved path for a video key, or `null` when unknown. */
  function getVideoPath(key) {
    if (!hasVideo(key)) {
      warnOnce(`video key "${String(key)}" is not declared in the manifest`);
      return null;
    }
    return resolveAssetPath(config.videos[key]);
  }

  // -----------------------------------------------------------------------
  // Placeholders for missing assets
  // -----------------------------------------------------------------------

  function drawPlaceholderShape(p, kind, label, x, y, width, height) {
    if (!p || typeof p !== 'object') return false;
    const style = config.placeholder;
    const isVideo = kind === config.assetKinds.VIDEO;
    const boxWidth = Number.isFinite(width) && width > 0 ? width : config.canvas.width;
    const boxHeight = Number.isFinite(height) && height > 0 ? height : config.canvas.height;
    const left = Number.isFinite(x) ? x : 0;
    const top = Number.isFinite(y) ? y : 0;
    const canRect = typeof p.rect === 'function';
    const canText = typeof p.text === 'function';
    if (!canRect && !canText) return false;

    if (typeof p.push === 'function') p.push();
    try {
      if (canRect) {
        if (typeof p.noStroke === 'function') p.noStroke();
        if (typeof p.fill === 'function') p.fill(...(isVideo ? style.videoFill : style.imageFill));
        p.rect(left, top, boxWidth, boxHeight);
        if (typeof p.noFill === 'function') p.noFill();
        if (typeof p.stroke === 'function') p.stroke(...style.strokeColor);
        if (typeof p.strokeWeight === 'function') p.strokeWeight(style.strokeWeight);
        p.rect(left, top, boxWidth, boxHeight);
      }
      if (canText) {
        if (typeof p.noStroke === 'function') p.noStroke();
        if (typeof p.fill === 'function') p.fill(...(isVideo ? style.videoTextColor : style.textColor));
        if (typeof p.textSize === 'function') p.textSize(style.textSize);
        if (typeof p.textAlign === 'function' && p.CENTER !== undefined) p.textAlign(p.CENTER, p.CENTER);
        p.text(label, left + boxWidth / 2, top + boxHeight / 2);
      }
      return true;
    } catch (error) {
      warnOnce(`placeholder for ${kind} "${label}" could not be drawn: ${describeError(error)}`);
      return false;
    } finally {
      if (typeof p.pop === 'function') p.pop();
    }
  }

  /**
   * Creates a drawable placeholder for an asset that could not be loaded.
   *
   * The returned descriptor exposes `draw(p, x, y, width, height)` which paints
   * a labelled box through the p5 rendering API (and degrades to a no-op when
   * the host object cannot draw rectangles or text).
   *
   * @param {string} key logical manifest key.
   * @param {string} kind `config.assetKinds.IMAGE` or `.VIDEO`.
   * @param {string|null} [path] resolved path that failed to load.
   * @param {string} [message] human-readable failure reason.
   * @returns {Readonly<object>} frozen placeholder descriptor.
   */
  function createPlaceholder(key, kind, path, message) {
    const safeKey = typeof key === 'string' && key.trim() ? key.trim() : 'unknown';
    const safeKind = kind === config.assetKinds.VIDEO ? config.assetKinds.VIDEO : config.assetKinds.IMAGE;
    const isVideo = safeKind === config.assetKinds.VIDEO;
    const safePath = typeof path === 'string' && path ? path : null;
    const reason = typeof message === 'string' && message ? message : 'asset unavailable';
    const label = `missing ${safeKind}: ${safeKey}`;

    return Object.freeze({
      isPlaceholder: true,
      key: safeKey,
      kind: safeKind,
      path: safePath,
      message: reason,
      label,
      width: isVideo ? config.placeholder.defaultVideoWidth : config.canvas.width,
      height: isVideo ? config.placeholder.defaultVideoHeight : config.canvas.height,
      draw(p, x, y, width, height) {
        return drawPlaceholderShape(p, safeKind, label, x, y, width, height);
      },
    });
  }

  /** Registers (or clears, when `placeholder` is `null`) a placeholder. */
  function setPlaceholder(key, placeholder) {
    if (typeof key !== 'string' || key.length === 0) return null;
    if (placeholder === null || placeholder === undefined) {
      delete state.placeholders[key];
      return null;
    }
    if (typeof placeholder !== 'object') return null;
    state.placeholders[key] = placeholder;
    return placeholder;
  }

  /** Returns the placeholder registered for a key, or `null`. */
  function getPlaceholder(key) {
    if (typeof key !== 'string' || key.length === 0) return null;
    return state.placeholders[key] || null;
  }

  /** Drops every registered placeholder. */
  function clearPlaceholders() {
    state.placeholders = Object.create(null);
  }

  /**
   * Returns the loaded image for `key`, falling back to its placeholder when
   * the asset is missing, or `null` when neither exists.
   */
  function getImageOrPlaceholder(key) {
    if (typeof key !== 'string' || key.length === 0) return null;
    return state.images[key] || state.placeholders[key] || null;
  }

  /**
   * Returns the loaded video for `key`, falling back to its placeholder when
   * the asset is missing, or `null` when neither exists.
   */
  function getVideoOrPlaceholder(key) {
    if (typeof key !== 'string' || key.length === 0) return null;
    return state.videos[key] || state.placeholders[key] || null;
  }

  /**
   * Builds (and caches) the resolved asset manifest.
   *
   * @returns {{ images: object, videos: object }} frozen maps of
   *   logical key -> resolved path.
   */
  function getManifest() {
    if (manifestCache) return manifestCache;

    const images = Object.create(null);
    const videos = Object.create(null);
    Object.keys(config.images).forEach((key) => {
      const resolved = resolveAssetPath(config.images[key]);
      if (resolved) images[key] = resolved;
      else warnOnce(`image "${key}" has an invalid file name and was omitted from the manifest`);
    });
    Object.keys(config.videos).forEach((key) => {
      const resolved = resolveAssetPath(config.videos[key]);
      if (resolved) videos[key] = resolved;
      else warnOnce(`video "${key}" has an invalid file name and was omitted from the manifest`);
    });

    manifestCache = Object.freeze({
      images: Object.freeze(images),
      videos: Object.freeze(videos),
    });
    return manifestCache;
  }

  function findHotspot(hotspotId) {
    if (typeof hotspotId !== 'string') return null;
    return config.hotspots.find((hotspot) => hotspot.id === hotspotId) || null;
  }

  /**
   * Calls a video method without letting a single failing video abort the
   * playback synchronization of the others.
   */
  function invokeVideoMethod(videoKey, video, method) {
    if (!video || typeof video[method] !== 'function') return;
    try {
      video[method]();
    } catch (error) {
      warnOnce(`video "${videoKey}".${method}() failed: ${describeError(error)}`);
    }
  }

  /**
   * Loads every image and video declared in the resolved config manifest.
   *
   * A missing loader API, a thrown error or an empty result only skips the
   * affected asset (with a single warning) so one broken file cannot prevent
   * the rest of the scene from rendering.
   *
   * @param {object} [p5] object exposing p5's `loadImage` / `createVideo`.
   * @returns {{ images: object, videos: object }} the loaded asset maps.
   */
  function loadAll(p5 = global) {
    const images = Object.create(null);
    const videos = Object.create(null);
    const manifest = getManifest();

    const loadImage = p5 && typeof p5.loadImage === 'function' ? p5.loadImage.bind(p5) : null;
    const createVideo = p5 && typeof p5.createVideo === 'function' ? p5.createVideo.bind(p5) : null;

    Object.keys(manifest.images).forEach((key) => {
      const source = manifest.images[key];
      if (!loadImage) {
        warnOnce(`loadImage is unavailable; image "${key}" (${source}) was skipped`);
        return;
      }
      let image = null;
      try {
        image = loadImage(source);
      } catch (error) {
        warnOnce(`image "${key}" (${source}) failed to load: ${describeError(error)}`);
        return;
      }
      if (image) images[key] = image;
      else warnOnce(`image "${key}" (${source}) failed to load`);
    });

    Object.keys(manifest.videos).forEach((key) => {
      const source = manifest.videos[key];
      if (!createVideo) {
        warnOnce(`createVideo is unavailable; video "${key}" (${source}) was skipped`);
        return;
      }
      let video = null;
      try {
        video = createVideo(source);
      } catch (error) {
        warnOnce(`video "${key}" (${source}) failed to load: ${describeError(error)}`);
        return;
      }
      if (!video) {
        warnOnce(`video "${key}" (${source}) failed to load`);
        return;
      }
      if (typeof video.hide === 'function') {
        try {
          video.hide();
        } catch (error) {
          warnOnce(`video "${key}" (${source}) hide() failed: ${describeError(error)}`);
        }
      }
      videos[key] = video;
    });

    state.images = images;
    state.videos = videos;
    state.loaded = true;
    return { images, videos };
  }

  /**
   * Replaces the loaded asset registry (used by the preload pipeline in
   * `src/loader.js`). Only truthy entries are kept; placeholders whose key now
   * has a real asset are removed.
   *
   * @param {{ images?: object, videos?: object }} loaded loaded asset maps.
   * @returns {{ images: object, videos: object }} the stored maps.
   */
  function applyLoaded(loaded) {
    const source = loaded && typeof loaded === 'object' ? loaded : {};
    const images = Object.create(null);
    const videos = Object.create(null);

    if (source.images && typeof source.images === 'object') {
      Object.keys(source.images).forEach((key) => {
        if (source.images[key]) images[key] = source.images[key];
      });
    }
    if (source.videos && typeof source.videos === 'object') {
      Object.keys(source.videos).forEach((key) => {
        if (source.videos[key]) videos[key] = source.videos[key];
      });
    }

    state.images = images;
    state.videos = videos;
    state.loaded = true;

    Object.keys(state.placeholders).forEach((key) => {
      if (images[key] || videos[key]) delete state.placeholders[key];
    });

    return { images, videos };
  }

  /** Returns a loaded image, or `null` when the key is invalid or missing. */
  function getImage(key) {
    if (typeof key !== 'string' || key.length === 0) {
      warnOnce(`image key must be a non-empty string; received ${String(key)}`);
      return null;
    }
    const image = state.images[key];
    if (!image) warnOnce(`image "${key}" is not loaded`);
    return image || null;
  }

  /** Returns a loaded video, or `null` when the key is invalid or missing. */
  function getVideo(key) {
    if (typeof key !== 'string' || key.length === 0) {
      warnOnce(`video key must be a non-empty string; received ${String(key)}`);
      return null;
    }
    const video = state.videos[key];
    if (!video) warnOnce(`video "${key}" is not loaded`);
    return video || null;
  }

  function isLoaded() {
    return state.loaded;
  }

  /**
   * Loops the video that belongs to the active hotspot and stops all others.
   * Passing `null` (no active hotspot) stops every video.
   */
  function syncPlayback(activeHotspotId) {
    const activeHotspot = findHotspot(activeHotspotId);
    const activeVideoKey = activeHotspot ? activeHotspot.videoKey : null;

    Object.keys(state.videos).forEach((key) => {
      const video = state.videos[key];
      if (!video) return;
      if (key === activeVideoKey) invokeVideoMethod(key, video, 'loop');
      else invokeVideoMethod(key, video, 'stop');
    });
  }

  /** Clears all loaded assets, placeholders and warnings (mainly for tests). */
  function reset() {
    state.images = Object.create(null);
    state.videos = Object.create(null);
    state.placeholders = Object.create(null);
    state.loaded = false;
    warned.clear();
  }

  return {
    // manifest & path resolution
    normalizeBasePath,
    resolveAssetPath,
    getImagePath,
    getVideoPath,
    getManifest,
    hasImage,
    hasVideo,
    // loading & lookup
    loadAll,
    applyLoaded,
    getImage,
    getVideo,
    isLoaded,
    // placeholders
    createPlaceholder,
    setPlaceholder,
    getPlaceholder,
    clearPlaceholders,
    getImageOrPlaceholder,
    getVideoOrPlaceholder,
    // playback
    syncPlayback,
    reset,
  };
});
