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
export function createP5Stub(options = {}) {
  const settings = options && typeof options === 'object' ? options : {};
  const mode = settings.mode || 'sync';
  const failures = settings.failures || {};
  const nullResults = Array.isArray(settings.nullResults) ? settings.nullResults : [];
  const calls = [];
  const loaderCalls = [];

  const record = (name) => (...args) => {
    calls.push({ name, args });
  };

  function outcomeFor(src) {
    if (Object.prototype.hasOwnProperty.call(failures, src)) return { failed: true, error: failures[src] };
    if (nullResults.includes(src)) return { failed: false, empty: true };
    return { failed: false, empty: false };
  }

  function load(kind, src, success, failure) {
    const call = { kind, src, success, failure };
    loaderCalls.push(call);
    calls.push({ name: kind === 'video' ? 'createVideo' : 'loadImage', args: [src] });

    if (mode === 'none') return undefined;
    if (mode === 'callback') return undefined;

    const outcome = outcomeFor(src);
    if (outcome.failed) {
      if (typeof failure === 'function') failure(outcome.error);
      return undefined;
    }
    if (outcome.empty) return null;
    return kind === 'video' ? createVideoStub(src) : createImageStub(src);
  }

  const host = {
    width: settings.width === undefined ? 1920 : settings.width,
    height: settings.height === undefined ? 1080 : settings.height,
    mouseX: 0,
    mouseY: 0,
    key: '',
    calls,
    loaderCalls,
    callsNamed(name) {
      return calls.filter((call) => call.name === name);
    },
    lastCall(name) {
      const matching = calls.filter((call) => call.name === name);
      return matching.length ? matching[matching.length - 1] : null;
    },
    createCanvas: (width, height) => {
      calls.push({ name: 'createCanvas', args: [width, height] });
      host.width = width;
      host.height = height;
    },
    resizeCanvas: (width, height) => {
      calls.push({ name: 'resizeCanvas', args: [width, height] });
      host.width = width;
      host.height = height;
    },
    background: record('background'),
    image: record('image'),
    stroke: record('stroke'),
    strokeWeight: record('strokeWeight'),
    noFill: record('noFill'),
    noStroke: record('noStroke'),
    fill: record('fill'),
    ellipse: record('ellipse'),
    rect: record('rect'),
    beginShape: record('beginShape'),
    vertex: record('vertex'),
    endShape: record('endShape'),
    text: record('text'),
    textSize: record('textSize'),
    textAlign: record('textAlign'),
  };

  if (mode !== 'none') {
    host.loadImage = (src, success, failure) => load('image', src, success, failure);
    host.createVideo = (src, success, failure) => load('video', src, success, failure);
  }

  return host;
}

/** Settles every recorded loader call with `decide(call)` (see `test/loader.test.mjs`). */
export function settleLoaderCalls(calls, decide) {
  (calls || []).forEach((call) => {
    const outcome = typeof decide === 'function' ? decide(call) : 'success';
    if (outcome === 'success') {
      call.success(call.kind === 'video' ? createVideoStub(call.src) : createImageStub(call.src));
    } else if (typeof call.failure === 'function') {
      call.failure(outcome === undefined ? new Error('loader failed') : outcome);
    }
  });
}
