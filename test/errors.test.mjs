import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import errors from '../src/errors.js';
import { createWindowStub } from './helpers/domStub.mjs';

const { ERROR_CODES, LEVELS } = errors;

let originalConsole;
let consoleLines;

function captureConsole(fn) {
  consoleLines = [];
  originalConsole = { error: console.error, warn: console.warn, info: console.info, debug: console.debug };
  ['error', 'warn', 'info', 'debug'].forEach((method) => {
    console[method] = (...args) => consoleLines.push({ method, text: args.join(' ') });
  });
  try {
    return fn();
  } finally {
    Object.assign(console, originalConsole);
  }
}

beforeEach(() => {
  errors.reset();
});

afterEach(() => {
  if (originalConsole) {
    Object.assign(console, originalConsole);
    originalConsole = null;
  }
});

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

test('normalizeError converts every supported input shape', () => {
  const fromString = errors.normalizeError('  boom  ');
  assert.deepEqual(fromString, { name: 'Error', message: 'boom', stack: null });

  const fromEmpty = errors.normalizeError('   ');
  assert.equal(fromEmpty.message, 'unknown error');

  const fromError = errors.normalizeError(new TypeError('bad type'));
  assert.equal(fromError.name, 'TypeError');
  assert.equal(fromError.message, 'bad type');
  assert.equal(typeof fromError.stack, 'string');

  const fromEvent = errors.normalizeError({ type: 'error' });
  assert.equal(fromEvent.message, 'event "error"');

  const fromNull = errors.normalizeError(null);
  assert.equal(fromNull.message, 'unknown error');

  const fromUndefined = errors.normalizeError(undefined);
  assert.equal(fromUndefined.message, 'unknown error');

  const fromNumber = errors.normalizeError(42);
  assert.equal(fromNumber.message, '42');
});
