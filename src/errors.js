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
  function factory(global) {
    'use strict';

    /** Structured log levels used by every `report` record. */
    const LEVELS = Object.freeze({
      DEBUG: 'debug',
      INFO: 'info',
      WARN: 'warn',
      ERROR: 'error',
    });

    /** Machine readable codes attached to structured records. */
    const ERROR_CODES = Object.freeze({
      UNKNOWN: 'unknown-error',
      RUNTIME: 'runtime-error',
      LIFECYCLE: 'lifecycle-error',
      ASSET_LOAD: 'asset-load',
      VALIDATION: 'validation-error',
      INVALID_INPUT: 'invalid-input',
      OUT_OF_RANGE: 'out-of-range',
      DOM_UNAVAILABLE: 'dom-unavailable',
      GLOBAL: 'global-error',
    });

    const MAX_RECORDS = 200;

    const state = {
      records: [],
      listeners: new Set(),
      nextId: 1,
      maxRecords: MAX_RECORDS,
      consoleEnabled: true,
      clock: defaultClock,
    };

    function defaultClock() {
      return new Date().toISOString();
    }

    function isLevel(value) {
      return value === LEVELS.DEBUG
        || value === LEVELS.INFO
        || value === LEVELS.WARN
        || value === LEVELS.ERROR;
    }

    /**
     * Converts any thrown value into a plain `{ name, message, stack }`.
     * Handles `Error` instances, DOM-style event objects (`{ type }`),
     * strings, primitives, `null` and `undefined`.
     *
     * @param {*} input value that was thrown or reported.
     * @returns {{ name: string, message: string, stack: string|null }}
     */
    function normalizeError(input) {
      if (input === null || input === undefined) {
        return { name: 'Error', message: 'unknown error', stack: null };
      }
      if (typeof input === 'string') {
        return { name: 'Error', message: input.trim() || 'unknown error', stack: null };
      }
      if (typeof input === 'object') {
        const name = typeof input.name === 'string' && input.name ? input.name : 'Error';
        let message = null;
        if (typeof input.message === 'string' && input.message.trim()) {
          message = input.message.trim();
        } else if (typeof input.type === 'string' && input.type) {
          message = `event "${input.type}"`;
        } else {
          message = String(input);
        }
        const stack = typeof input.stack === 'string' && input.stack ? input.stack : null;
        return { name, message, stack };
      }
      return { name: 'Error', message: String(input), stack: null };
    }

    function sanitizeValue(value, depth) {
      if (value === null) return null;
      const type = typeof value;
      if (type === 'string' || type === 'number' || type === 'boolean') return value;
      if (type === 'bigint') return `${value}n`;
      if (type !== 'object') return undefined;
      if (depth <= 0) return '[object]';
      if (typeof value.message === 'string') return value.message || String(value);
      if (Array.isArray(value)) {
        return value.map((item) => {
          const sanitized = sanitizeValue(item, depth - 1);
          return sanitized === undefined ? null : sanitized;
        });
      }
      const result = {};
      Object.keys(value).forEach((key) => {
        const sanitized = sanitizeValue(value[key], depth - 1);
        if (sanitized !== undefined) result[key] = sanitized;
      });
      return result;
    }

    function sanitizeDetails(details) {
      const sanitized = sanitizeValue(details, 2);
      if (!sanitized || typeof sanitized !== 'object' || Array.isArray(sanitized)) {
        return Object.freeze({});
      }
      return Object.freeze(sanitized);
    }

    /**
     * Builds a frozen structured record (without storing it yet).
     *
     * @param {*} input thrown value or message to normalize.
     * @param {object} [context] `{ level, code, source, details }`.
     * @returns {Readonly<object>} structured record.
     */
    function createRecord(input, context) {
      const ctx = context && typeof context === 'object' ? context : {};
      const normalized = normalizeError(input);
      const level = isLevel(ctx.level) ? ctx.level : LEVELS.ERROR;
      const code = typeof ctx.code === 'string' && ctx.code ? ctx.code : ERROR_CODES.UNKNOWN;
      const source = typeof ctx.source === 'string' && ctx.source ? ctx.source : 'app';

      return Object.freeze({
        id: state.nextId++,
        timestamp: state.clock(),
        level,
        code,
        source,
        name: normalized.name,
        message: normalized.message,
        details: sanitizeDetails(ctx.details),
        stack: normalized.stack,
      });
    }

    /** Formats a record as a single readable log line. */
    function formatRecord(record) {
      if (!record || typeof record !== 'object') return 'unknown error';
      const level = isLevel(record.level) ? record.level : LEVELS.ERROR;
      const source = typeof record.source === 'string' && record.source ? record.source : 'app';
      const code = typeof record.code === 'string' && record.code ? record.code : ERROR_CODES.UNKNOWN;
      const message = typeof record.message === 'string' && record.message ? record.message : 'unknown error';
      return `[${level}] ${source} (${code}): ${message}`;
    }

    function writeToConsole(record) {
      if (!state.consoleEnabled) return;
      const consoleObject = global.console;
      if (!consoleObject) return;
      const method = record.level === LEVELS.ERROR
        ? 'error'
        : record.level === LEVELS.WARN ? 'warn' : record.level === LEVELS.INFO ? 'info' : 'debug';
      if (typeof consoleObject[method] === 'function') {
        consoleObject[method](`[errors] ${formatRecord(record)}`);
      }
    }

    function notify(record) {
      state.listeners.forEach((listener) => {
        try {
          listener(record);
        } catch (listenerError) {
          // A broken subscriber must never break error reporting itself.
          if (state.consoleEnabled && global.console && typeof global.console.warn === 'function') {
            global.console.warn(`[errors] subscriber failed: ${normalizeError(listenerError).message}`);
          }
        }
      });
    }

    /**
     * Normalizes, stores, logs and broadcasts an error record.
     *
     * @param {*} input thrown value or message.
     * @param {object} [context] `{ level, code, source, details }`.
     * @returns {Readonly<object>} the stored record.
     */
    function report(input, context) {
      const record = createRecord(input, context);
      state.records.push(record);
      while (state.records.length > state.maxRecords) state.records.shift();
      writeToConsole(record);
      notify(record);
      return record;
    }

    function withLevel(level) {
      return function (input, context) {
        const ctx = context && typeof context === 'object' ? context : {};
        return report(input, { ...ctx, level });
      };
    }

    const debug = withLevel(LEVELS.DEBUG);
    const info = withLevel(LEVELS.INFO);
    const warn = withLevel(LEVELS.WARN);
    const error = withLevel(LEVELS.ERROR);

    /**
     * Registers a record listener.
     *
     * @param {function} listener called with every new record.
     * @returns {function} unsubscribe function (safe to call multiple times).
     */
    function subscribe(listener) {
      if (typeof listener !== 'function') return function noop() {};
      state.listeners.add(listener);
      let active = true;
      return function unsubscribe() {
        if (!active) return;
        active = false;
        state.listeners.delete(listener);
      };
    }

    /** Returns a snapshot of the stored records, oldest first. */
    function getLog() {
      return Object.freeze(state.records.slice());
    }

    /** Returns at most the last `count` stored records, oldest first. */
    function getRecent(count) {
      if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return Object.freeze([]);
      return Object.freeze(state.records.slice(-Math.floor(count)));
    }

    /** Drops every stored record. */
    function clearLog() {
      state.records = [];
    }

    /**
     * Clears records, ids, subscribers and restores the default configuration.
     * Useful for tests and for a fresh session after `reset()`.
     */
    function reset() {
      state.records = [];
      state.listeners = new Set();
      state.nextId = 1;
      state.maxRecords = MAX_RECORDS;
      state.consoleEnabled = true;
      state.clock = defaultClock;
    }

    /**
     * Adjusts the logging behavior at runtime.
     *
     * @param {object} [options] `{ maxRecords, console, clock }`.
     * @returns {{ maxRecords: number, console: boolean }} effective settings.
     */
    function configure(options) {
      const opts = options && typeof options === 'object' ? options : {};
      if (typeof opts.maxRecords === 'number' && Number.isFinite(opts.maxRecords) && opts.maxRecords > 0) {
        state.maxRecords = Math.floor(opts.maxRecords);
        while (state.records.length > state.maxRecords) state.records.shift();
      }
      if (typeof opts.console === 'boolean') state.consoleEnabled = opts.console;
      if (opts.clock === null) state.clock = defaultClock;
      else if (typeof opts.clock === 'function') state.clock = opts.clock;
      return { maxRecords: state.maxRecords, console: state.consoleEnabled };
    }

    /**
     * Captures `window` level failures: `error` events (including uncaught
     * exceptions) and `unhandledrejection` events.
     *
     * @param {object} target event target (usually `window`); `null` degrades
     *   to a no-op detach function.
     * @param {object} [options] `{ code, source, onError }`.
     * @returns {function} detach function removing both listeners.
     */
    function captureGlobalErrors(target, options) {
      if (!target || typeof target.addEventListener !== 'function') return function noop() {};
      const opts = options && typeof options === 'object' ? options : {};
      const code = typeof opts.code === 'string' && opts.code ? opts.code : ERROR_CODES.GLOBAL;
      const source = typeof opts.source === 'string' && opts.source ? opts.source : 'window';
      const onError = typeof opts.onError === 'function' ? opts.onError : null;

      function emit(input, details) {
        const record = report(input, { level: LEVELS.ERROR, code, source, details });
        if (onError) {
          try {
            onError(record);
          } catch (listenerError) {
            // Ignore handler failures to avoid recursive error loops.
          }
        }
        return record;
      }

      function handleError(event) {
        const input = event && (event.error !== undefined && event.error !== null ? event.error : event.message);
        const details = {
          type: 'error',
          filename: event ? event.filename : undefined,
          lineno: event ? event.lineno : undefined,
          colno: event ? event.colno : undefined,
        };
        emit(input === undefined ? 'uncaught error' : input, details);
      }

      function handleRejection(event) {
        const input = event && 'reason' in event ? event.reason : 'unhandled rejection';
        emit(input === null || input === undefined ? 'unhandled rejection' : input, { type: 'unhandledrejection' });
      }

      target.addEventListener('error', handleError);
      target.addEventListener('unhandledrejection', handleRejection);

      let detached = false;
      return function detach() {
        if (detached) return;
        detached = true;
        if (typeof target.removeEventListener === 'function') {
          target.removeEventListener('error', handleError);
          target.removeEventListener('unhandledrejection', handleRejection);
        }
      };
    }

    return {
      LEVELS,
      ERROR_CODES,
      MAX_RECORDS,
      normalizeError,
      createRecord,
      formatRecord,
      report,
      debug,
      info,
      warn,
      error,
      subscribe,
      getLog,
      getRecent,
      clearLog,
      reset,
      configure,
      captureGlobalErrors,
    };
  },
);
