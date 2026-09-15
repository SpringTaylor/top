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
    fn();
  } finally {
    Object.assign(console, originalConsole);
  }
  return consoleLines;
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

// ---------------------------------------------------------------------------
// Ring buffer, subscribers and console routing
// ---------------------------------------------------------------------------

test('configure caps the ring buffer and drops the oldest records', () => {
  const settings = errors.configure({ maxRecords: 3 });
  assert.equal(settings.maxRecords, 3);

  for (let i = 0; i < 5; i += 1) errors.error(`failure ${i}`);

  const log = errors.getLog();
  assert.equal(log.length, 3);
  assert.deepEqual(log.map((record) => record.message), ['failure 2', 'failure 3', 'failure 4']);

  errors.configure({ maxRecords: 1 });
  assert.equal(errors.getLog().length, 1);

  // Invalid values keep the previous configuration
  assert.equal(errors.configure({ maxRecords: 0 }).maxRecords, 1);
  assert.equal(errors.configure({ maxRecords: Number.NaN }).maxRecords, 1);
  assert.equal(errors.configure().maxRecords, 1);
});

test('getRecent returns at most the requested number of records and rejects invalid counts', () => {
  for (let i = 0; i < 4; i += 1) errors.info(`note ${i}`);

  assert.deepEqual(errors.getRecent(2).map((record) => record.message), ['note 2', 'note 3']);
  assert.equal(errors.getRecent(99).length, 4);
  assert.deepEqual(errors.getRecent(0), []);
  assert.deepEqual(errors.getRecent(-1), []);
  assert.deepEqual(errors.getRecent('2'), []);
  assert.deepEqual(errors.getRecent(Number.POSITIVE_INFINITY), []);
  assert.equal(Object.isFrozen(errors.getRecent(2)), true);
});

test('subscribers receive every record and a throwing subscriber never breaks reporting', () => {
  const seen = [];
  const unsubscribe = errors.subscribe((record) => seen.push(record.message));
  errors.subscribe(() => {
    throw new Error('broken subscriber');
  });

  captureConsole(() => {
    errors.error('first');
    errors.warn('second');
  });

  assert.deepEqual(seen, ['first', 'second']);

  unsubscribe();
  unsubscribe(); // idempotent
  errors.subscribe(null); // ignored
  captureConsole(() => errors.error('third'));
  assert.deepEqual(seen, ['first', 'second']);

  // A subscriber unsubscribing while a record is broadcast stays safe
  let nested = 0;
  const stop = errors.subscribe(() => {
    nested += 1;
    stop();
  });
  captureConsole(() => {
    errors.error('fourth');
    errors.error('fifth');
  });
  assert.equal(nested, 1);
});

test('records are written to the matching console method and can be silenced', () => {
  const lines = captureConsole(() => {
    errors.debug('d');
    errors.info('i');
    errors.warn('w');
    errors.error('e');
  });

  assert.deepEqual(lines.map((line) => line.method), ['debug', 'info', 'warn', 'error']);
  assert.match(lines[3].text, /\[errors\] \[error\] app \(unknown-error\): e/);

  const settings = errors.configure({ console: false });
  assert.equal(settings.console, false);

  const silent = captureConsole(() => errors.error('muted'));
  assert.deepEqual(silent, []);

  // Records are still stored while the console is silenced
  assert.equal(errors.getLog().length, 5);
});

test('clearLog drops records but keeps ids and subscribers running', () => {
  const seen = [];
  errors.subscribe((record) => seen.push(record.id));

  const first = errors.error('one');
  errors.clearLog();
  assert.equal(errors.getLog().length, 0);

  const second = errors.error('two');
  assert.equal(second.id, first.id + 1);
  assert.deepEqual(seen, [1, 2]);
});

// ---------------------------------------------------------------------------
// Global capture
// ---------------------------------------------------------------------------

test('captureGlobalErrors records error and unhandledrejection events', () => {
  const win = createWindowStub();
  const reported = [];
  const detach = errors.captureGlobalErrors(win, {
    onError: (record) => reported.push(record.message),
  });

  captureConsole(() => {
    win.dispatch('error', { error: new Error('uncaught boom'), filename: 'sketch.js', lineno: 12, colno: 3 });
    win.dispatch('error', { message: 'Script error.' });
    win.dispatch('error', {});
    win.dispatch('unhandledrejection', { reason: new Error('promise failed') });
    win.dispatch('unhandledrejection', {});
  });

  const log = errors.getLog();
  assert.deepEqual(log.map((record) => record.message), [
    'uncaught boom',
    'Script error.',
    'uncaught error',
    'promise failed',
    'unhandled rejection',
  ]);
  assert.equal(log[0].code, ERROR_CODES.GLOBAL);
  assert.equal(log[0].source, 'window');
  assert.equal(log[0].details.filename, 'sketch.js');
  assert.equal(log[0].details.lineno, 12);
  assert.equal(log[3].details.type, 'unhandledrejection');
  assert.equal(reported.length, 5);

  assert.equal(win.listenerCount('error'), 1);
  assert.equal(win.listenerCount('unhandledrejection'), 1);

  detach();
  detach(); // idempotent
  assert.equal(win.listenerCount('error'), 0);
  assert.equal(win.listenerCount('unhandledrejection'), 0);

  captureConsole(() => win.dispatch('error', { message: 'ignored after detach' }));
  assert.equal(errors.getLog().length, 5);
});

test('captureGlobalErrors honours options and degrades without an event target', () => {
  const win = createWindowStub();
  const detach = errors.captureGlobalErrors(win, { code: 'custom-code', source: 'sketch' });
  captureConsole(() => win.dispatch('error', { message: 'boom' }));
  const record = errors.getRecent(1)[0];
  assert.equal(record.code, 'custom-code');
  assert.equal(record.source, 'sketch');
  detach();

  assert.equal(typeof errors.captureGlobalErrors(null), 'function');
  assert.equal(typeof errors.captureGlobalErrors({}), 'function');
  errors.captureGlobalErrors(null)(); // detaching a no-op is safe
});

test('reset restores the default configuration and clears subscribers', () => {
  errors.configure({ maxRecords: 2, console: false, clock: () => 'fixed' });
  const seen = [];
  errors.subscribe((record) => seen.push(record.id));
  errors.error('before reset');
  assert.equal(errors.getLog().length, 1);

  errors.reset();

  assert.equal(errors.getLog().length, 0);
  const after = errors.error('after reset');
  assert.equal(after.id, 1);
  assert.notEqual(after.timestamp, 'fixed');
  assert.equal(errors.configure({}).maxRecords, errors.MAX_RECORDS);
  assert.equal(errors.configure({}).console, true);
  assert.deepEqual(seen, [1]);
});
