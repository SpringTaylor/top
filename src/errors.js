/**
 * Structured error logging for the sketch.
 *
 * Load order: src/config.js -> src/assets.js -> src/loader.js ->
 * src/errors.js -> src/ui/errorOverlay.js -> src/sketch.js.
 *
 * Zero dependencies: usable from the browser (classic script) and from Node
 * tests. Anything thrown is normalized into a frozen record:
 *
 *   { id, timestamp, level, code, source, name, message, details, stack }
 *
 * Records are kept in a bounded ring buffer (`getLog`), written to the
 * matching console method (`configure({ console: false })` silences output)
 * and pushed to subscribers (`subscribe`). The error overlay registers one
 * subscriber to display readable errors with a retry button.
 * `captureGlobalErrors(target)` hooks the window `error` and
 * `unhandledrejection` events so uncaught failures reach the same log.
 */
(function (global, factory) {
  'use strict';

  const errors = factory(global);

  global.SketchErrors = errors;
  if (typeof module !== 'undefined' && module.exports) module.exports = errors;
})(
  typeof globalThis !== 'undefined' ? globalThis : window,
