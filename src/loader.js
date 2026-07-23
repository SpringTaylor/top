/**
 * Preload pipeline: manifest validation, p5 loading callbacks, error
 * aggregation, placeholders and retryable load state.
 *
 * Load order: src/config.js -> src/assets.js -> src/loader.js -> src/sketch.js.
 *
 * `preloadAssets(p5)` is meant to be called from p5's `preload()` hook. Every
 * entry of the resolved manifest is checked first (path, kind/extension and
 * count limits) and then handed to `p5.loadImage` / `p5.createVideo` together
 * with a success and a failure callback, so asynchronous p5 failures are
 * recorded instead of disappearing into the console.
 *
 * Failed entries never abort the pipeline:
 *   - the error is aggregated in `getLoadState().errors`
 *   - a placeholder descriptor is registered in `SketchAssets`
 *   - the entry stays retryable (`retryFailed()` / `retryEntry()`)
 *
 * Loaders that return their asset synchronously (p5 does this inside
 * `preload()`) are treated as loaded immediately; loaders that return nothing
 * stay `pending` until a callback settles them.
 */
(function (global, factory) {
  'use strict';

  const config = global.SketchConfig || (typeof require === 'function' ? require('./config.js') : null);
  const assets = global.SketchAssets || (typeof require === 'function' ? require('./assets.js') : null);

  const loader = factory(global, config, assets);

  global.SketchLoader = loader;
  if (typeof module !== 'undefined' && module.exports) module.exports = loader;
})(
  typeof globalThis !== 'undefined' ? globalThis : window,
  function factory(global, config, assets) {
    'use strict';

    if (!config) throw new Error('SketchLoader requires src/config.js to be loaded first.');
    if (!assets) throw new Error('SketchLoader requires src/assets.js to be loaded first.');

    const KINDS = config.assetKinds;
    const EXTENSIONS = config.assetExtensions;
    const LIMITS = config.assetLimits;

    // Error codes reported by `validateManifest` and `getLoadState().errors`.
    const ERROR_CODES = Object.freeze({
      INVALID_MANIFEST: 'invalid-manifest',
      INVALID_KEY: 'invalid-key',
      INVALID_PATH: 'invalid-path',
      INVALID_EXTENSION: 'invalid-extension',
      TYPE_MISMATCH: 'type-mismatch',
      DUPLICATE_PATH: 'duplicate-path',
      TOO_MANY_ASSETS: 'too-many-assets',
      EMPTY_MANIFEST: 'empty-manifest',
      LOADER_UNAVAILABLE: 'loader-unavailable',
      LOAD_ERROR: 'load-error',
      EMPTY_RESULT: 'empty-result',
    });

    // Pipeline status reported by `getLoadState().status`.
    const LOAD_STATUS = Object.freeze({
      IDLE: 'idle',
      LOADING: 'loading',
      COMPLETE: 'complete',
      PARTIAL: 'partial',
      FAILED: 'failed',
    });

    const state = {
      status: LOAD_STATUS.IDLE,
      entries: Object.create(null),
      order: [],
      errors: [],
      manifestProblems: 0,
      p5: null,
    };

    const warned = new Set();

    function warnOnce(message) {
      if (warned.has(message)) return;
      warned.add(message);
      if (global.console && typeof global.console.warn === 'function') {
        global.console.warn(`[loader] ${message}`);
      }
    }

    function describeError(error) {
      if (error === null || error === undefined) return 'unknown error';
      if (typeof error === 'string') return error || 'unknown error';
      if (typeof error.message === 'string' && error.message) return error.message;
      if (typeof error.type === 'string' && error.type) return `event "${error.type}"`;
      return String(error);
    }

    function entryId(kind, key) {
      return `${kind}:${key}`;
    }

    function makeError(code, kind, key, path, message) {
      return Object.freeze({
        code,
        kind: kind || null,
        key: key === undefined ? null : key,
        path: typeof path === 'string' && path ? path : null,
        message: typeof message === 'string' && message ? message : 'unknown error',
      });
    }

    function hasAllowedExtension(pathname, kind) {
      const allowed = EXTENSIONS[kind] || [];
      const clean = String(pathname).split(/[?#]/)[0].toLowerCase();
      return allowed.some((extension) => clean.endsWith(extension));
    }

    // ---------------------------------------------------------------------
    // Manifest validation
    // ---------------------------------------------------------------------

    /**
     * Validates every manifest entry: key, file path, kind/extension, duplicate
     * paths and the configured count limits (`config.assetLimits`).
     *
     * @param {object} [source] manifest with `images` / `videos` maps; defaults
     *   to `SketchConfig` (the raw, unresolved manifest).
     * @returns {Readonly<{ valid: boolean, problems: ReadonlyArray<object>,
     *   entries: ReadonlyArray<{ id: string, kind: string, key: string, path: string }>,
     *   counts: Readonly<{ images: number, videos: number, total: number }> }>}
     */
    function validateManifest(source) {
      const input = source === undefined ? config : source;
      const problems = [];
      const candidates = [];

      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        problems.push(makeError(
          ERROR_CODES.INVALID_MANIFEST,
          null,
          null,
          null,
          'manifest must be an object with images and videos maps',
        ));
        const frozenProblems = Object.freeze(problems);
        return Object.freeze({
          valid: false,
          problems: frozenProblems,
          errors: frozenProblems,
          entries: Object.freeze([]),
          counts: Object.freeze({ images: 0, videos: 0, total: 0 }),
        });
      }

      const groups = [
        { kind: KINDS.IMAGE, field: 'images', map: input.images },
        { kind: KINDS.VIDEO, field: 'videos', map: input.videos },
      ];
      const seenPaths = new Map();

      groups.forEach(({ kind, field, map }) => {
        if (map === undefined) return;
        if (!map || typeof map !== 'object' || Array.isArray(map)) {
          problems.push(makeError(
            ERROR_CODES.INVALID_MANIFEST,
            kind,
            null,
            null,
            `manifest.${field} must be a plain object map of keys to file names`,
          ));
          return;
        }

        Object.keys(map).forEach((key) => {
          if (!key.trim()) {
            problems.push(makeError(ERROR_CODES.INVALID_KEY, kind, key, null, `${field} contains an empty asset key`));
            return;
          }

          const declared = map[key];
          if (typeof declared !== 'string') {
            problems.push(makeError(
              ERROR_CODES.INVALID_PATH,
              kind,
              key,
              null,
              `${field}.${key} must be a non-empty file name string`,
            ));
            return;
          }

          const trimmed = declared.trim();
          if (!trimmed) {
            problems.push(makeError(ERROR_CODES.INVALID_PATH, kind, key, null, `${field}.${key} must be a non-empty file name`));
            return;
          }

          const pathOnly = trimmed.split(/[?#]/)[0];
          if (/[\u0000-\u001f\u007f\\]/.test(trimmed) || pathOnly.split('/').indexOf('..') !== -1) {
            problems.push(makeError(
              ERROR_CODES.INVALID_PATH,
              kind,
              key,
              null,
              `${field}.${key} ("${trimmed}") contains invalid path segments`,
            ));
            return;
          }

          const resolved = assets.resolveAssetPath(trimmed);
          if (!resolved) {
            problems.push(makeError(ERROR_CODES.INVALID_PATH, kind, key, null, `${field}.${key} could not be resolved`));
            return;
          }

          if (!hasAllowedExtension(resolved, kind)) {
            const otherKind = kind === KINDS.IMAGE ? KINDS.VIDEO : KINDS.IMAGE;
            if (hasAllowedExtension(resolved, otherKind)) {
              problems.push(makeError(
                ERROR_CODES.TYPE_MISMATCH,
                kind,
                key,
                resolved,
                `${field}.${key} ("${trimmed}") is a ${otherKind} file declared as ${kind}`,
              ));
            } else {
              problems.push(makeError(
                ERROR_CODES.INVALID_EXTENSION,
                kind,
                key,
                resolved,
                `${field}.${key} ("${trimmed}") has an unsupported ${kind} extension`,
              ));
            }
            return;
          }

          if (seenPaths.has(resolved)) {
            const previous = seenPaths.get(resolved);
            problems.push(makeError(
              ERROR_CODES.DUPLICATE_PATH,
              kind,
              key,
              resolved,
              `${field}.${key} duplicates the path already declared by ${previous.kind} "${previous.key}"`,
            ));
            return;
          }

          seenPaths.set(resolved, { kind, key });
          candidates.push(Object.freeze({ id: entryId(kind, key), kind, key, path: resolved }));
        });
      });

      const accepted = [];
      const perKind = { image: 0, video: 0 };
      candidates.forEach((entry) => {
        if (perKind[entry.kind] >= LIMITS.maxPerKind) {
          problems.push(makeError(
            ERROR_CODES.TOO_MANY_ASSETS,
            entry.kind,
            entry.key,
            entry.path,
            `manifest declares more than ${LIMITS.maxPerKind} ${entry.kind} assets; "${entry.key}" was skipped`,
          ));
          return;
        }
        if (accepted.length >= LIMITS.maxTotal) {
          problems.push(makeError(
            ERROR_CODES.TOO_MANY_ASSETS,
            entry.kind,
            entry.key,
            entry.path,
            `manifest declares more than ${LIMITS.maxTotal} assets in total; "${entry.key}" was skipped`,
          ));
          return;
        }
        perKind[entry.kind] += 1;
        accepted.push(entry);
      });

      if (candidates.length === 0 && problems.length === 0) {
        problems.push(makeError(ERROR_CODES.EMPTY_MANIFEST, null, null, null, 'manifest declares no assets'));
      }

      const frozenProblems = Object.freeze(problems);

      return Object.freeze({
        valid: frozenProblems.length === 0,
        problems: frozenProblems,
        // Alias so callers can treat validation results and load state alike.
        errors: frozenProblems,
        entries: Object.freeze(accepted),
        counts: Object.freeze({ images: perKind.image, videos: perKind.video, total: accepted.length }),
      });
    }

    // ---------------------------------------------------------------------
    // Pipeline state helpers
    // ---------------------------------------------------------------------

    function createEntry(kind, key, path) {
      const entry = {
        id: entryId(kind, key),
        kind,
        key,
        path: typeof path === 'string' && path ? path : null,
        status: 'pending',
        attempts: 0,
        error: null,
        placeholder: null,
        asset: null,
        retryable: true,
      };
      state.entries[entry.id] = entry;
      state.order.push(entry.id);
      return entry;
    }

    function attachPlaceholder(entry, message) {
      const placeholder = assets.createPlaceholder(entry.key, entry.kind, entry.path, message);
      entry.placeholder = placeholder;
      assets.setPlaceholder(entry.key, placeholder);
      return placeholder;
    }

    function refreshStatus() {
      const entries = state.order.map((id) => state.entries[id]);
      if (entries.some((entry) => entry.status === 'pending')) {
        state.status = LOAD_STATUS.LOADING;
        return;
      }
      const loaded = entries.filter((entry) => entry.status === 'loaded').length;
      const failed = entries.length - loaded;
      if (failed === 0 && state.manifestProblems === 0) state.status = LOAD_STATUS.COMPLETE;
      else if (loaded > 0) state.status = LOAD_STATUS.PARTIAL;
      else state.status = LOAD_STATUS.FAILED;
    }

    /** Mirrors the loaded entries into `SketchAssets` so the sketch can draw them. */
    function syncAssets() {
      const images = Object.create(null);
      const videos = Object.create(null);
      state.order.forEach((id) => {
        const entry = state.entries[id];
        if (entry.status !== 'loaded' || !entry.asset) return;
        if (entry.kind === KINDS.VIDEO) videos[entry.key] = entry.asset;
        else images[entry.key] = entry.asset;
      });
      assets.applyLoaded({ images, videos });
    }

    function failEntry(entry, code, message) {
      entry.status = 'failed';
      entry.asset = null;
      entry.retryable = true;
      entry.error = makeError(code, entry.kind, entry.key, entry.path, message);
      state.errors.push(entry.error);
      attachPlaceholder(entry, entry.error.message);
      warnOnce(`${entry.kind} "${entry.key}" (${entry.path || 'no path'}) failed to load: ${entry.error.message}`);
      refreshStatus();
    }

    function settleSuccess(entry, asset) {
      if (entry.status !== 'pending') return;
      if (!asset || typeof asset !== 'object') {
        settleFailure(entry, new Error('loader returned no asset'), ERROR_CODES.EMPTY_RESULT);
        return;
      }

      if (entry.kind === KINDS.VIDEO) {
        if (typeof asset.hide === 'function') {
          try {
            asset.hide();
          } catch (error) {
            warnOnce(`video "${entry.key}" hide() failed: ${describeError(error)}`);
          }
        }
        watchVideoElement(entry, asset);
      }

      entry.asset = asset;
      entry.status = 'loaded';
      entry.error = null;
      entry.placeholder = null;
      assets.setPlaceholder(entry.key, null);
      refreshStatus();
      syncAssets();
    }

    function settleFailure(entry, error, code) {
      if (entry.status !== 'pending') return;
      failEntry(entry, code || ERROR_CODES.LOAD_ERROR, describeError(error));
    }

    /**
     * p5's `createVideo` resolves synchronously and only reports network errors
     * on the underlying `<video>` element, so listen for that event too.
     */
    function watchVideoElement(entry, video) {
      const element = video && video.elt;
      if (!element || typeof element.addEventListener !== 'function') return;
      try {
        element.addEventListener('error', (event) => {
          if (entry.status !== 'loaded' || entry.asset !== video) return;
          const source = event && event.target ? event.target : {};
          const detail = source.error ? describeError(source.error) : describeError(event);
          failEntry(entry, ERROR_CODES.LOAD_ERROR, detail || 'video element failed to load');
          syncAssets();
        });
      } catch (error) {
        warnOnce(`video "${entry.key}" error listener could not be attached: ${describeError(error)}`);
      }
    }

    function loaderMethodName(kind) {
      return kind === KINDS.VIDEO ? 'createVideo' : 'loadImage';
    }

    /**
     * Starts loading one validated entry through p5's callback-based API.
     *
     * - synchronous return value -> loaded immediately (p5 inside `preload()`)
     * - `undefined` return      -> stays pending until a callback fires
     * - thrown error / `null`   -> recorded failure + placeholder
     */
    function startLoad(entry, p5) {
      entry.attempts += 1;
      const methodName = loaderMethodName(entry.kind);
      const method = p5 && typeof p5[methodName] === 'function' ? p5[methodName] : null;

      if (!method) {
        entry.status = 'pending';
        settleFailure(entry, new Error(`${methodName} is unavailable on the provided p5 object`), ERROR_CODES.LOADER_UNAVAILABLE);
        return;
      }

      const success = (asset) => settleSuccess(entry, asset);
      const failure = (error) => settleFailure(entry, error, ERROR_CODES.LOAD_ERROR);

      let result;
      try {
        result = method.call(p5, entry.path, success, failure);
      } catch (error) {
        settleFailure(entry, error, ERROR_CODES.LOAD_ERROR);
        return;
      }

      if (entry.status !== 'pending') return; // a callback settled the entry synchronously
      if (result === undefined) return; // asynchronous loader: wait for the callbacks
      if (result === null || result === false) {
        settleFailure(entry, new Error(`${methodName} returned no asset for "${entry.path}"`), ERROR_CODES.EMPTY_RESULT);
        return;
      }
      settleSuccess(entry, result);
    }

    // ---------------------------------------------------------------------
    // Public pipeline API
    // ---------------------------------------------------------------------

    /**
     * Validates the manifest and loads every declared asset.
     *
     * @param {object} [p5] object exposing `loadImage(src, ok, fail)` and
     *   `createVideo(src, ok, fail)`; defaults to the p5 global scope.
     * @param {{ manifest?: object }} [options] manifest override (mainly tests).
     * @returns {object} frozen load-state snapshot (see `getLoadState`).
     */
    function preloadAssets(p5, options) {
      const resolvedP5 = p5 === undefined ? global : p5;
      const opts = options && typeof options === 'object' ? options : {};

      reset();
      state.p5 = resolvedP5;

      const validation = validateManifest(opts.manifest);
      validation.problems.forEach((problem) => {
        state.errors.push(problem);
        if (!problem.kind || typeof problem.key !== 'string' || !problem.key) {
          state.manifestProblems += 1;
          warnOnce(`${problem.code}: ${problem.message}`);
          return;
        }
        if (state.entries[entryId(problem.kind, problem.key)]) return;

        const entry = createEntry(problem.kind, problem.key, problem.path);
        entry.status = 'failed';
        entry.retryable = false;
        entry.error = problem;
        attachPlaceholder(entry, problem.message);
        warnOnce(`${problem.code}: ${problem.message}`);
      });

      validation.entries.forEach((item) => {
        const entry = createEntry(item.kind, item.key, item.path);
        startLoad(entry, resolvedP5);
      });

      refreshStatus();
      syncAssets();
      return getLoadState();
    }

    function prepareRetry(entry) {
      state.errors = state.errors.filter((error) => !(error.kind === entry.kind && error.key === entry.key));
      entry.status = 'pending';
      entry.error = null;
      entry.placeholder = null;
      assets.setPlaceholder(entry.key, null);
    }

    /**
     * Retries every failed, retryable entry (validation failures such as an
     * unsupported extension are permanent and stay untouched).
     *
     * @param {object} [p5] p5 object to retry with; defaults to the last one.
     * @returns {object} frozen load-state snapshot.
     */
    function retryFailed(p5) {
      const resolvedP5 = p5 === undefined ? (state.p5 || global) : p5;
      state.p5 = resolvedP5;

      let retried = 0;
      state.order.forEach((id) => {
        const entry = state.entries[id];
        if (entry.status !== 'failed' || !entry.retryable) return;
        retried += 1;
        prepareRetry(entry);
        startLoad(entry, resolvedP5);
      });

      if (retried > 0) {
        refreshStatus();
        syncAssets();
      }
      return getLoadState();
    }

    /**
     * Retries a single failed entry.
     *
     * @param {string} kind `config.assetKinds.IMAGE` or `.VIDEO`.
     * @param {string} key manifest key.
     * @param {object} [p5] p5 object to retry with.
     * @returns {object} frozen load-state snapshot.
     */
    function retryEntry(kind, key, p5) {
      const resolvedP5 = p5 === undefined ? (state.p5 || global) : p5;
      const entry = state.entries[entryId(kind, key)];
      if (!entry || entry.status !== 'failed' || !entry.retryable) return getLoadState();

      state.p5 = resolvedP5;
      prepareRetry(entry);
      startLoad(entry, resolvedP5);
      refreshStatus();
      syncAssets();
      return getLoadState();
    }

    /** Returns a frozen snapshot of the pipeline, error and retry state. */
    function getLoadState() {
      const counts = { total: 0, loaded: 0, failed: 0, pending: 0, placeholders: 0 };
      const entries = state.order.map((id) => {
        const entry = state.entries[id];
        counts.total += 1;
        counts[entry.status] += 1;
        if (entry.placeholder) counts.placeholders += 1;
        return Object.freeze({
          id: entry.id,
          key: entry.key,
          kind: entry.kind,
          path: entry.path,
          status: entry.status,
          attempts: entry.attempts,
          retryable: Boolean(entry.retryable && entry.status === 'failed'),
          error: entry.error,
          hasPlaceholder: Boolean(entry.placeholder),
        });
      });

      return Object.freeze({
        status: state.status,
        complete: state.status === LOAD_STATUS.COMPLETE,
        hasErrors: state.errors.length > 0,
        counts: Object.freeze(counts),
        errors: Object.freeze(state.errors.slice()),
        retryable: Object.freeze(entries.filter((entry) => entry.retryable).map((entry) => entry.key)),
        entries: Object.freeze(entries),
      });
    }

    /** Aggregated error list (same records as `getLoadState().errors`). */
    function getErrors() {
      return state.errors.slice();
    }

    function getStatus() {
      return state.status;
    }

    function isComplete() {
      return state.status === LOAD_STATUS.COMPLETE;
    }

    /** Returns the placeholder registered in `SketchAssets` for `key`, or `null`. */
    function getPlaceholder(key) {
      return assets.getPlaceholder(key);
    }

    /** Clears the pipeline state and every registered placeholder. */
    function reset() {
      state.status = LOAD_STATUS.IDLE;
      state.entries = Object.create(null);
      state.order = [];
      state.errors = [];
      state.manifestProblems = 0;
      state.p5 = null;
      warned.clear();
      assets.clearPlaceholders();
    }

    return {
      ERROR_CODES,
      LOAD_STATUS,
      // validation
      validateManifest,
      // pipeline
      preloadAssets,
      retryFailed,
      retryEntry,
      // state queries
      getLoadState,
      getErrors,
      getStatus,
      isComplete,
      getPlaceholder,
      reset,
    };
  },
);
