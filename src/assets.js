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
    loaded: false,
  };

  const warned = new Set();

  function warnOnce(message) {
    if (warned.has(message)) return;
    warned.add(message);
    if (global.console && typeof global.console.warn === 'function') {
      global.console.warn(`[assets] ${message}`);
    }
  }

  function findHotspot(hotspotId) {
    if (typeof hotspotId !== 'string') return null;
    return config.hotspots.find((hotspot) => hotspot.id === hotspotId) || null;
  }

  /**
   * Loads every image and video declared in the config manifest.
   *
   * @param {object} [p5] object exposing p5's `loadImage` / `createVideo`.
   * @returns {{ images: object, videos: object }} the loaded asset maps.
   */
  function loadAll(p5 = global) {
    const images = Object.create(null);
    const videos = Object.create(null);

    Object.keys(config.images).forEach((key) => {
      const source = config.images[key];
      if (!p5 || typeof p5.loadImage !== 'function') {
        warnOnce(`loadImage is unavailable; image "${key}" (${source}) was skipped`);
        return;
      }
      const image = p5.loadImage(source);
      if (image) images[key] = image;
      else warnOnce(`image "${key}" (${source}) failed to load`);
    });

    Object.keys(config.videos).forEach((key) => {
      const source = config.videos[key];
      if (!p5 || typeof p5.createVideo !== 'function') {
        warnOnce(`createVideo is unavailable; video "${key}" (${source}) was skipped`);
        return;
      }
      const video = p5.createVideo(source);
      if (!video) {
        warnOnce(`video "${key}" (${source}) failed to load`);
        return;
      }
      if (typeof video.hide === 'function') video.hide();
      videos[key] = video;
    });

    state.images = images;
    state.videos = videos;
    state.loaded = true;
    return { images, videos };
  }

  /** Returns a loaded image, or `null` when it is missing. */
  function getImage(key) {
    const image = state.images[key];
    if (!image) warnOnce(`image "${key}" is not loaded`);
    return image || null;
  }

  /** Returns a loaded video, or `null` when it is missing. */
  function getVideo(key) {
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
      if (key === activeVideoKey) {
        if (typeof video.loop === 'function') video.loop();
      } else if (typeof video.stop === 'function') {
        video.stop();
      }
    });
  }

  /** Clears all loaded assets and warnings (mainly useful for tests). */
  function reset() {
    state.images = Object.create(null);
    state.videos = Object.create(null);
    state.loaded = false;
    warned.clear();
  }

  return {
    loadAll,
    getImage,
    getVideo,
    isLoaded,
    syncPlayback,
    reset,
  };
});
