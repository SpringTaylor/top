/**
 * DOM error overlay: shows a readable error message, an optional detail list,
 * a retry button and a dismiss button.
 *
 * Load order: src/errors.js -> src/ui/errorOverlay.js -> src/sketch.js.
 *
 * Degrades gracefully: when no usable DOM is available (Node unit tests, a
 * missing `<body>`, or a container that rejects appends) `createErrorOverlay`
 * returns a no-op controller with `isSupported === false`, so the caller can
 * keep running without branching on the environment.
 */
(function (global, factory) {
  'use strict';

  const errors = global.SketchErrors || (typeof require === 'function' ? require('../errors.js') : null);
  const overlay = factory(global, errors);

  global.SketchErrorOverlay = overlay;
  if (typeof module !== 'undefined' && module.exports) module.exports = overlay;
})(
  typeof globalThis !== 'undefined' ? globalThis : window,
