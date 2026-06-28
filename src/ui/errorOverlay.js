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
  function factory(global, errors) {
    'use strict';

    const CLASS_NAMES = Object.freeze({
      root: 'error-overlay',
      panel: 'error-overlay__panel',
      title: 'error-overlay__title',
      message: 'error-overlay__message',
      details: 'error-overlay__details',
      detailItem: 'error-overlay__detail',
      actions: 'error-overlay__actions',
      button: 'error-overlay__button',
      retryButton: 'error-overlay__button--retry',
      dismissButton: 'error-overlay__button--dismiss',
    });

    const DEFAULT_TITLE = 'Something went wrong';

    function applyClassName(element, className) {
      if (!element || typeof className !== 'string' || !className) return;
      if (element.classList && typeof element.classList.add === 'function') {
        className.split(/\s+/).forEach((name) => {
          if (name) element.classList.add(name);
        });
        return;
      }
      element.className = className;
    }

    function setAttribute(element, name, value) {
      if (element && typeof element.setAttribute === 'function') {
        element.setAttribute(name, String(value));
      }
    }

    function addListener(element, type, handler) {
      if (element && typeof element.addEventListener === 'function') {
        element.addEventListener(type, handler);
      }
    }

    function removeListener(element, type, handler) {
      if (element && typeof element.removeEventListener === 'function') {
        element.removeEventListener(type, handler);
      }
    }

    function createElement(doc, tagName, className, text) {
      if (!doc || typeof doc.createElement !== 'function') return null;
      const element = doc.createElement(tagName);
      if (!element) return null;
      applyClassName(element, className);
      if (text !== undefined) element.textContent = String(text);
      return element;
    }

    function resolveDocument(options) {
      const doc = options && options.document !== undefined ? options.document : global.document;
      if (!doc || typeof doc.createElement !== 'function') return null;
      return doc;
    }

    function resolveContainer(doc, container) {
      if (container && typeof container.appendChild === 'function') return container;
      if (typeof container === 'string' && typeof doc.querySelector === 'function') {
        const found = doc.querySelector(container);
        if (found && typeof found.appendChild === 'function') return found;
      }
      return doc.body || doc.documentElement || null;
    }

    function describeErrorInput(input) {
      if (typeof input === 'string') return input || 'unknown error';
      if (errors && typeof errors.normalizeError === 'function') return errors.normalizeError(input).message;
      if (input && typeof input === 'object' && typeof input.message === 'string' && input.message) {
        return input.message;
      }
      return input === undefined || input === null ? 'unknown error' : String(input);
    }

    function stringifyDetail(value) {
      if (typeof value === 'string') return value;
      if (value === null || value === undefined) return '';
      try {
        return typeof value === 'object' ? JSON.stringify(value) : String(value);
      } catch (stringifyError) {
        return String(value);
      }
    }

    function buildDetailLines(record, options) {
      const lines = [];
      if (Array.isArray(options.details)) {
        options.details.forEach((line) => {
          const text = stringifyDetail(line);
          if (text) lines.push(text);
        });
      }
      if (record && typeof record === 'object') {
        if (typeof record.code === 'string' && record.code) lines.push(`code: ${record.code}`);
        if (typeof record.source === 'string' && record.source) lines.push(`source: ${record.source}`);
        if (record.details && typeof record.details === 'object') {
          Object.keys(record.details).forEach((key) => {
            const text = stringifyDetail(record.details[key]);
            if (text) lines.push(`${key}: ${text}`);
          });
        }
      }
      return lines;
    }

    /**
     * Returns a controller that behaves like an unsupported overlay.
     * Every method is a safe no-op so callers never need extra guards.
     */
    function createUnsupportedController() {
      return {
        isSupported: false,
        element: null,
        show: function () {
          return false;
        },
        hide: function () {
          return false;
        },
        destroy: function () {},
        isVisible: function () {
          return false;
        },
        setRetryHandler: function () {},
        getCurrent: function () {
          return null;
        },
      };
    }

    /**
     * Creates and mounts the error overlay.
     *
     * @param {object} [options]
     *   - `document`: DOM document override (defaults to `global.document`)
     *   - `container`: element, selector string or `null` (defaults to `<body>`)
     *   - `title`: default overlay title
     *   - `onRetry`: retry handler; returning `false` keeps the overlay open
     * @returns {object} controller `{ isSupported, element, show, hide, destroy,
     *   isVisible, setRetryHandler, getCurrent }`.
     */
    function createErrorOverlay(options) {
      const settings = options && typeof options === 'object' ? options : {};
      const doc = resolveDocument(settings);
      if (!doc) return createUnsupportedController();
      const container = resolveContainer(doc, settings.container);
      if (!container) return createUnsupportedController();

      const element = createElement(doc, 'div', CLASS_NAMES.root);
      const panel = createElement(doc, 'div', CLASS_NAMES.panel);
      const titleElement = createElement(doc, 'h2', CLASS_NAMES.title, settings.title || DEFAULT_TITLE);
      const messageElement = createElement(doc, 'p', CLASS_NAMES.message);
      const detailsElement = createElement(doc, 'ul', CLASS_NAMES.details);
      const actionsElement = createElement(doc, 'div', CLASS_NAMES.actions);
      const retryButton = createElement(
        doc,
        'button',
        `${CLASS_NAMES.button} ${CLASS_NAMES.retryButton}`,
        typeof settings.retryLabel === 'string' ? settings.retryLabel : 'Retry',
      );
      const dismissButton = createElement(
        doc,
        'button',
        `${CLASS_NAMES.button} ${CLASS_NAMES.dismissButton}`,
        typeof settings.dismissLabel === 'string' ? settings.dismissLabel : 'Dismiss',
      );

      if (!element || !panel || !titleElement || !messageElement || !detailsElement
        || !actionsElement || !retryButton || !dismissButton) {
        return createUnsupportedController();
      }

      retryButton.type = 'button';
      dismissButton.type = 'button';
      setAttribute(element, 'role', 'alertdialog');
      setAttribute(element, 'aria-live', 'assertive');
      setAttribute(element, 'aria-hidden', 'true');
      element.hidden = true;
      detailsElement.hidden = true;

      panel.appendChild(titleElement);
      panel.appendChild(messageElement);
      panel.appendChild(detailsElement);
      panel.appendChild(actionsElement);
      actionsElement.appendChild(retryButton);
      actionsElement.appendChild(dismissButton);
      element.appendChild(panel);

      try {
        container.appendChild(element);
      } catch (appendError) {
        return createUnsupportedController();
      }

      let visible = false;
      let destroyed = false;
      let current = null;
      let retryHandler = typeof settings.onRetry === 'function' ? settings.onRetry : null;

      function renderDetails(lines) {
        while (detailsElement.firstChild) detailsElement.removeChild(detailsElement.firstChild);
        lines.forEach((line) => {
          const item = createElement(doc, 'li', CLASS_NAMES.detailItem, line);
          if (item) detailsElement.appendChild(item);
        });
        detailsElement.hidden = lines.length === 0;
      }

      function show(input, showOptions) {
        if (destroyed) return false;
        const opts = showOptions && typeof showOptions === 'object' ? showOptions : {};
        const record = input && typeof input === 'object' && typeof input.message === 'string' ? input : null;
        const text = describeErrorInput(record || input);
        const heading = opts.title || settings.title || DEFAULT_TITLE;

        titleElement.textContent = heading;
        messageElement.textContent = text;
        renderDetails(buildDetailLines(record, opts));

        const canRetry = typeof retryHandler === 'function' && opts.retryable !== false;
        retryButton.hidden = !canRetry;
        if (typeof retryButton.disabled === 'boolean' || retryButton.disabled === undefined) {
          retryButton.disabled = !canRetry;
        }

        visible = true;
        current = { record, title: heading, message: text };
        element.hidden = false;
        setAttribute(element, 'aria-hidden', 'false');
        return true;
      }

      function hide() {
        if (destroyed) return false;
        visible = false;
        current = null;
        element.hidden = true;
        setAttribute(element, 'aria-hidden', 'true');
        return true;
      }

      function handleRetry() {
        if (typeof retryHandler !== 'function') return;
        try {
          const result = retryHandler(current ? current.record : null);
          if (result !== false) hide();
        } catch (retryError) {
          const record = errors && typeof errors.error === 'function'
            ? errors.error(retryError, {
              code: errors.ERROR_CODES ? errors.ERROR_CODES.RUNTIME : 'runtime-error',
              source: 'error-overlay',
              details: { action: 'retry' },
            })
            : null;
          show(record || describeErrorInput(retryError), { retryable: true });
        }
      }

      function handleDismiss() {
        hide();
      }

      addListener(retryButton, 'click', handleRetry);
      addListener(dismissButton, 'click', handleDismiss);

      function destroy() {
        if (destroyed) return;
        destroyed = true;
        visible = false;
        current = null;
        retryHandler = null;
        removeListener(retryButton, 'click', handleRetry);
        removeListener(dismissButton, 'click', handleDismiss);
        if (element.parentNode && typeof element.parentNode.removeChild === 'function') {
          element.parentNode.removeChild(element);
        }
      }

      function setRetryHandler(handler) {
        retryHandler = typeof handler === 'function' ? handler : null;
        retryButton.hidden = !retryHandler;
      }

      return {
        isSupported: true,
        element,
        show,
        hide,
        destroy,
        isVisible: function () {
          return visible;
        },
        setRetryHandler,
        getCurrent: function () {
          return current;
        },
      };
    }

    /**
     * Connects a structured error log to an overlay: every `error` level
     * record is displayed; `warn`, `info` and `debug` records are ignored.
     *
     * @param {object} overlay controller returned by `createErrorOverlay`.
     * @param {object} [errorsModule] defaults to `SketchErrors`.
     * @returns {function} unsubscribe function.
     */
    function attachErrorReporter(overlay, errorsModule) {
      const source = errorsModule || errors;
      if (!overlay || !overlay.isSupported || !source || typeof source.subscribe !== 'function') {
        return function noop() {};
      }
      return source.subscribe((record) => {
        if (!record || record.level !== 'error') return;
        overlay.show(record, { retryable: true });
      });
    }

    return {
      CLASS_NAMES,
      DEFAULT_TITLE,
      createErrorOverlay,
      attachErrorReporter,
    };
  },
);
