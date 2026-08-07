/**
 * Minimal DOM test stubs.
 *
 * Enough of document, Element and window for src/errors.js
 * (captureGlobalErrors) and src/ui/errorOverlay.js to be unit tested without
 * jsdom: element creation, class names, attributes, child handling and event
 * dispatching.
 */

function parseSelector(selector) {
  const text = String(selector).trim();
  if (text.startsWith('#')) return { type: 'id', value: text.slice(1) };
  if (text.startsWith('.')) return { type: 'class', value: text.slice(1) };
  return { type: 'tag', value: text.toLowerCase() };
}

function matchesSelector(element, selector) {
  const parsed = parseSelector(selector);
  if (parsed.type === 'id') return element.id === parsed.value;
  if (parsed.type === 'class') return element.classList.contains(parsed.value);
  return element.tagName.toLowerCase() === parsed.value;
}

export function createElementStub(tagName) {
  const attributes = new Map();
  const listeners = [];

  function classNames() {
    return element.className ? element.className.split(/\s+/).filter(Boolean) : [];
  }

  const element = {
    tagName: String(tagName),
    id: '',
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    type: '',
    parentNode: null,
    children: [],
    attributes,
    listeners,
    classList: {
      add(...names) {
        const current = classNames();
        names.forEach((name) => {
          if (name && !current.includes(name)) current.push(name);
        });
        element.className = current.join(' ');
      },
      remove(name) {
        element.className = classNames().filter((item) => item !== name).join(' ');
      },
      contains(name) {
        return classNames().includes(name);
      },
    },
    get firstChild() {
      return element.children.length ? element.children[0] : null;
    },
    appendChild(child) {
      if (!child) throw new TypeError('appendChild requires an element');
      if (child.parentNode && typeof child.parentNode.removeChild === 'function') {
        child.parentNode.removeChild(child);
      }
      child.parentNode = element;
      element.children.push(child);
      return child;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index === -1) return null;
      element.children.splice(index, 1);
      child.parentNode = null;
      return child;
    },
    setAttribute(name, value) {
      if (name === 'id') element.id = String(value);
      if (name === 'class') element.className = String(value);
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    addEventListener(type, handler) {
      if (typeof handler === 'function') listeners.push({ type, handler });
    },
    removeEventListener(type, handler) {
      const index = listeners.findIndex((item) => item.type === type && item.handler === handler);
      if (index !== -1) listeners.splice(index, 1);
    },
    dispatch(type, event) {
      listeners
        .filter((item) => item.type === type)
        .forEach((item) => item.handler(event || { type, target: element }));
    },
    click() {
      element.dispatch('click', { type: 'click', target: element });
    },
    querySelector(selector) {
      for (const child of element.children) {
        if (matchesSelector(child, selector)) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
      return null;
    },
    querySelectorAll(selector) {
      const found = [];
      element.children.forEach((child) => {
        if (matchesSelector(child, selector)) found.push(child);
        found.push(...child.querySelectorAll(selector));
      });
      return found;
    },
  };

  return element;
}

/** Creates a document stub with a single body container. */
export function createDocumentStub() {
  const body = createElementStub('body');
  const documentElement = createElementStub('html');
  documentElement.appendChild(body);

  return {
    body,
    documentElement,
    createElement: (tagName) => createElementStub(tagName),
    querySelector: (selector) => documentElement.querySelector(selector),
    querySelectorAll: (selector) => documentElement.querySelectorAll(selector),
  };
}

/** Creates a window-like event target stub. */
export function createWindowStub(options = {}) {
  const listeners = [];
  const settings = options && typeof options === 'object' ? options : {};

  return {
    innerWidth: settings.innerWidth === undefined ? 1920 : settings.innerWidth,
    innerHeight: settings.innerHeight === undefined ? 1080 : settings.innerHeight,
    listeners,
    addEventListener(type, handler) {
      if (typeof handler === 'function') listeners.push({ type, handler });
    },
    removeEventListener(type, handler) {
      const index = listeners.findIndex((item) => item.type === type && item.handler === handler);
      if (index !== -1) listeners.splice(index, 1);
    },
    dispatch(type, event) {
      const matching = listeners.filter((item) => item.type === type);
      matching.forEach((item) => item.handler(event || { type }));
      return matching.length;
    },
    listenerCount(type) {
      return listeners.filter((item) => item.type === type).length;
    },
  };
}
