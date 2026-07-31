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

test('report stores a frozen record with incrementing ids and the configured clock', () => {
  errors.configure({ clock: () => '2026-08-28T00:00:00.000Z' });

  const first = errors.error('first failure', {
    code: ERROR_CODES.ASSET_LOAD,
    source: 'loader',
    details: { key: 'img1', attempts: 2 },
  });
  const second = errors.warn('second failure');

  assert.equal(Object.isFrozen(first), true);
  assert.equal(first.id, 1);
  assert.equal(second.id, 2);
  assert.equal(first.timestamp, '2026-08-28T00:00:00.000Z');
  assert.equal(first.code, ERROR_CODES.ASSET_LOAD);
  assert.equal(first.source, 'loader');
  assert.equal(first.level, LEVELS.ERROR);
  assert.deepEqual(first.details, { key: 'img1', attempts: 2 });
  assert.equal(Object.isFrozen(first.details), true);

  // Defaults when context fields are missing or invalid
  const bare = errors.report('no context', { level: 'loud', code: '', source: 42 });
  assert.equal(bare.level, LEVELS.ERROR);
  assert.equal(bare.code, ERROR_CODES.UNKNOWN);
  assert.equal(bare.source, 'app');
  assert.deepEqual(bare.details, {});

  const debugRecord = errors.debug('trace me');
  const infoRecord = errors.info('fyi');
  const warnRecord = errors.warn('careful');
  assert.equal(debugRecord.level, LEVELS.DEBUG);
  assert.equal(infoRecord.level, LEVELS.INFO);
  assert.equal(warnRecord.level, LEVELS.WARN);

  const log = errors.getLog();
  assert.equal(Object.isFrozen(log), true);
  assert.equal(log.length, 6);
  assert.equal(errors.getLog()[0], first, 'getLog returns the stored records');
});

test('formatRecord renders a readable single line and tolerates junk input', () => {
  const record = errors.error('network down', { code: ERROR_CODES.ASSET_LOAD, source: 'loader' });
  assert.equal(errors.formatRecord(record), '[error] loader (asset-load): network down');
  assert.equal(errors.formatRecord(null), 'unknown error');
  assert.equal(errors.formatRecord({}), '[error] app (unknown-error): unknown error');
});

test('details are sanitized: primitives kept, functions dropped and depth bounded', () => {
  const record = errors.error('with details', {
    details: {
      key: 'img1',
      nested: { attempts: 3, big: 10n },
      list: [1, 'two', () => {}],
      fn: () => {},
      undef: undefined,
      err: new Error('inner'),
    },
  });

  assert.equal(record.details.key, 'img1');
  assert.equal(record.details.nested.attempts, 3);
  assert.equal(record.details.nested.big, '10n');
  assert.equal(Object.prototype.hasOwnProperty.call(record.details, 'fn'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(record.details, 'undef'), false);
  assert.equal(record.details.err, 'inner');
  assert.deepEqual(record.details.list, [1, 'two', null]);

  const nonObjectDetails = errors.error('scalar details', { details: 'plain' });
  assert.deepEqual(nonObjectDetails.details, {});
});
