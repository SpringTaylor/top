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

test('show renders the error message and details, hide clears them', () => {
  const { controller } = mount();

  const shown = controller.show(new Error('asset missing'));
  assert.equal(shown, true);
  assert.equal(controller.isVisible(), true);
  assert.equal(controller.element.hidden, false);
  assert.equal(controller.element.getAttribute('aria-hidden'), 'false');
  assert.equal(textOf(controller.element, '.error-overlay__message'), 'asset missing');
  assert.equal(controller.getCurrent().message, 'asset missing');

  const record = errors.error('video failed', {
    code: errors.ERROR_CODES.ASSET_LOAD,
    source: 'loader',
    details: { key: 'video1' },
  });
  controller.show(record, { details: ['retry exhausted'] });

  const detailLines = controller.element
    .querySelector('.error-overlay__details')
    .children.map((item) => item.textContent);
  assert.deepEqual(detailLines, [
    'retry exhausted',
    'code: asset-load',
    'source: loader',
    'key: video1',
  ]);
  assert.equal(textOf(controller.element, '.error-overlay__message'), 'video failed');

  assert.equal(controller.hide(), true);
  assert.equal(controller.isVisible(), false);
  assert.equal(controller.element.hidden, true);
  assert.equal(controller.getCurrent(), null);

  // Records without details hide the detail list again
  controller.show(record);
  assert.equal(controller.element.querySelector('.error-overlay__details').hidden, false);
  controller.hide();
});

test('dismiss hides the overlay and the retry button runs the handler', () => {
  const retried = [];
  const { controller } = mount({
    onRetry: (record) => {
      retried.push(record ? record.message : null);
    },
  });

  const dismiss = controller.element.querySelector('.error-overlay__button--dismiss');
  const retry = controller.element.querySelector('.error-overlay__button--retry');

  controller.show(new Error('transient failure'));
  assert.equal(retry.hidden, false);
  retry.click();
  assert.deepEqual(retried, ['transient failure']);
  assert.equal(controller.isVisible(), false, 'a successful retry closes the overlay');

  controller.show(new Error('still broken'));
  dismiss.click();
  assert.equal(controller.isVisible(), false);
  assert.deepEqual(retried, ['transient failure']);
});

test('a retry handler may keep the overlay open and its failure is reported', () => {
  let result;
  const { controller } = mount({
    onRetry: () => result,
  });
  const retry = controller.element.querySelector('.error-overlay__button--retry');

  result = false;
  controller.show(new Error('retry refused'));
  retry.click();
  assert.equal(controller.isVisible(), true);
  assert.equal(errors.getLog().length, 0);

  controller.hide();
  result = undefined;
  const { controller: throwingController } = mount({
    onRetry: () => {
      throw new Error('retry handler exploded');
    },
  });
  throwingController.show(new Error('first failure'));
  throwingController.element.querySelector('.error-overlay__button--retry').click();

  assert.equal(throwingController.isVisible(), true);
  assert.equal(textOf(throwingController.element, '.error-overlay__message'), 'retry handler exploded');
  const log = errors.getLog();
  assert.equal(log.length, 1);
  assert.equal(log[0].code, errors.ERROR_CODES.RUNTIME);
  assert.equal(log[0].source, 'error-overlay');
  assert.deepEqual(log[0].details, { action: 'retry' });
});
