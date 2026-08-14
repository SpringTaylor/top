/**
 * Minimal p5.js test stub.
 *
 * Provides a fake p5 host that records every drawing call and exposes
 * configurable `loadImage` / `createVideo` loaders:
 *
 *   - `mode: 'sync'`     loaders return an asset immediately (p5 inside preload)
 *   - `mode: 'callback'` loaders return `undefined` and record the callbacks so
 *                        a test can settle success/failure later
 *   - `mode: 'none'`     loader methods are missing entirely (degraded host)
 *
 * Only the API surface touched by src/assets.js, src/loader.js and
 * src/sketch.js is modelled, so no real p5 instance or DOM is required.
 */

export function createImageStub(src) {
  return { src, width: 320, height: 180, kind: 'image' };
}

export function createVideoStub(src) {
  const listeners = [];
  const playback = [];

  const element = {
    src,
    listeners,
    addEventListener(type, handler) {
      listeners.push({ type, handler });
    },
    removeEventListener(type, handler) {
      const index = listeners.findIndex((item) => item.type === type && item.handler === handler);
      if (index !== -1) listeners.splice(index, 1);
    },
    emit(type, event) {
      listeners
        .filter((item) => item.type === type)
        .forEach((item) => item.handler(event));
    },
  };

  const video = {
    src,
    width: 640,
    height: 360,
    kind: 'video',
    elt: element,
    playback,
    hide() {
      playback.push('hide');
    },
    show() {
      playback.push('show');
    },
    play() {
      playback.push('play');
    },
    pause() {
      playback.push('pause');
    },
    loop() {
      playback.push('loop');
    },
    stop() {
      playback.push('stop');
    },
    volume() {
      playback.push('volume');
    },
  };

  return video;
}

/**
 * Creates a fake p5 host.
 *
 * @param {object} [options]
 *   - `width`, `height`: canvas size reported by the host (default 1920x1080)
 *   - `mode`: `'sync'` (default), `'callback'` or `'none'`
 *   - `failures`: map of `src -> Error|string|object` settled as a failure
 *   - `nullResults`: array of `src` for which the loader returns `null`
 * @returns {object} fake p5 host with `calls`, `callsNamed()`, `loaderCalls`.
 */
