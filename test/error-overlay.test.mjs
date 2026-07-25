import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import errors from '../src/errors.js';
import overlay from '../src/ui/errorOverlay.js';
import { createDocumentStub, createElementStub } from './helpers/domStub.mjs';

let savedConsole;

beforeEach(() => {
  errors.reset();
  errors.configure({ console: false });
  savedConsole = { error: console.error, warn: console.warn };
  console.error = () => {};
  console.warn = () => {};
});

afterEach(() => {
  if (savedConsole) {
    console.error = savedConsole.error;
    console.warn = savedConsole.warn;
    savedConsole = null;
  }
});

function mount(options = {}) {
  const doc = createDocumentStub();
  const controller = overlay.createErrorOverlay({ document: doc, ...options });
  return { doc, controller };
}

function textOf(root, selector) {
  const found = root.querySelector(selector);
  return found ? found.textContent : null;
}

test('createErrorOverlay degrades to an unsupported controller without a DOM', () => {
  const controller = overlay.createErrorOverlay({ document: null });

  assert.equal(controller.isSupported, false);
  assert.equal(controller.element, null);
  assert.equal(controller.show(new Error('boom')), false);
  assert.equal(controller.hide(), false);
  assert.equal(controller.isVisible(), false);
  assert.equal(controller.getCurrent(), null);
  assert.doesNotThrow(() => controller.setRetryHandler(() => {}));
  assert.doesNotThrow(() => controller.destroy());
});

test('a container that rejects appends also yields the unsupported controller', () => {
  const doc = createDocumentStub();
  const container = {
    appendChild() {
      throw new Error('container refuses children');
    },
  };

  const controller = overlay.createErrorOverlay({ document: doc, container });
  assert.equal(controller.isSupported, false);
  assert.equal(doc.documentElement.querySelector('.error-overlay'), null);
});

test('the overlay mounts hidden into the document body', () => {
  const { doc, controller } = mount({ title: 'Story halted' });

  assert.equal(controller.isSupported, true);
  assert.equal(controller.element.parentNode, doc.body);
  assert.equal(controller.element.hidden, true);
  assert.equal(controller.element.getAttribute('role'), 'alertdialog');
  assert.equal(controller.element.getAttribute('aria-live'), 'assertive');
  assert.equal(controller.element.getAttribute('aria-hidden'), 'true');
  assert.equal(controller.isVisible(), false);
  assert.ok(controller.element.querySelector(`.${overlay.CLASS_NAMES.dismissButton}`));
});

test('the overlay can mount into a container resolved from a selector', () => {
  const doc = createDocumentStub();
  const host = createElementStub('div');
  host.className = 'overlay-host';
  doc.body.appendChild(host);

  const controller = overlay.createErrorOverlay({ document: doc, container: '.overlay-host' });
  assert.equal(controller.isSupported, true);
  assert.equal(controller.element.parentNode, host);
});
