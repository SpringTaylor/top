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

