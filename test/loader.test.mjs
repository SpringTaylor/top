import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import assets from '../src/assets.js';
import loader from '../src/loader.js';
import app from '../src/sketch.js';

const { ERROR_CODES, LOAD_STATUS } = loader;
const TOTAL_ASSETS = Object.keys(config.images).length + Object.keys(config.videos).length;

function createVideo(src) {
  return {
    src,
    width: 640,
    height: 360,
    hidden: false,
    playing: false,
    hide() {
      this.hidden = true;
    },
    loop() {
      this.playing = true;
    },
    stop() {
      this.playing = false;
    },
  };
}

function createSyncP5() {
  const images = [];
  const videos = [];
  return {
    images,
    videos,
    loadImage(src) {
      const image = { src };
      images.push(image);
      return image;
    },
    createVideo(src) {
      const video = createVideo(src);
      videos.push(video);
      return video;
    },
  };
}

/** p5 double that only settles through the success/failure callbacks. */
function createCallbackP5() {
  const calls = [];
  return {
    calls,
    loadImage(src, success, failure) {
      calls.push({ method: 'loadImage', kind: 'image', src, success, failure });
    },
    createVideo(src, success, failure) {
      calls.push({ method: 'createVideo', kind: 'video', src, success, failure });
    },
  };
}

function settleCalls(calls, decide) {
  calls.forEach((call) => {
    const outcome = typeof decide === 'function' ? decide(call) : 'success';
    if (outcome === 'success') call.success(call.kind === 'video' ? createVideo(call.src) : { src: call.src });
    else if (outcome instanceof Error) call.failure(outcome);
    else call.failure({ type: 'error', message: String(outcome) });
  });
}

function silenceWarnings(fn) {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    return fn();
  } finally {
    console.warn = originalWarn;
  }
}

function codesOf(state) {
  return state.errors.map((error) => error.code);
}

beforeEach(() => {
  assets.reset();
  loader.reset();
});

// ---------------------------------------------------------------------------
// Manifest validation
// ---------------------------------------------------------------------------

test('validateManifest accepts the shipped manifest and reports counts', () => {
  const result = loader.validateManifest();

  assert.equal(result.valid, true);
  assert.deepEqual(result.problems, []);
  assert.equal(result.counts.images, Object.keys(config.images).length);
  assert.equal(result.counts.videos, Object.keys(config.videos).length);
  assert.equal(result.counts.total, TOTAL_ASSETS);
  assert.equal(result.entries.length, TOTAL_ASSETS);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.entries), true);
  assert.equal(Object.isFrozen(result.counts), true);

  const entry = result.entries.find((item) => item.kind === 'image' && item.key === 'img1');
  assert.equal(entry.id, 'image:img1');
  assert.equal(entry.path, config.images.img1);
  for (const item of result.entries) assert.ok(Object.isFrozen(item));
});

test('validateManifest accepts query strings and absolute URLs', () => {
  const result = loader.validateManifest({
    images: {
      local: 'poster.png?v=2',
      cdn: 'https://cdn.example.com/poster.png',
    },
    videos: {
      clip: 'clip.mp4#t=1',
    },
  });

  assert.equal(result.valid, true);
  assert.equal(result.entries.length, 3);
});

test('validateManifest rejects malformed and empty manifests', () => {
  for (const input of [null, 'nope', 42, []]) {
    const result = loader.validateManifest(input);
    assert.equal(result.valid, false, `${JSON.stringify(input)} should be rejected`);
    assert.equal(codesOf(result)[0], ERROR_CODES.INVALID_MANIFEST);
  }

  const badGroup = loader.validateManifest({ images: 'nope', videos: {} });
  assert.equal(badGroup.valid, false);
  assert.equal(codesOf(badGroup)[0], ERROR_CODES.INVALID_MANIFEST);
  assert.equal(badGroup.problems[0].kind, 'image');

  const empty = loader.validateManifest({ images: {}, videos: {} });
  assert.equal(empty.valid, false);
  assert.equal(codesOf(empty)[0], ERROR_CODES.EMPTY_MANIFEST);
  assert.equal(empty.counts.total, 0);

  const missingGroups = loader.validateManifest({});
  assert.equal(missingGroups.valid, false);
  assert.equal(codesOf(missingGroups)[0], ERROR_CODES.EMPTY_MANIFEST);
});

test('validateManifest rejects invalid keys, paths, extensions and mismatched kinds', () => {
  const cases = [
    [{ images: { '   ': 'poster.png' } }, ERROR_CODES.INVALID_KEY],
    [{ images: { a: '' } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: '   ' } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: 42 } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: null } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: '../secret.png' } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: 'folder/../poster.png' } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: 'folder\\poster.png' } }, ERROR_CODES.INVALID_PATH],
    [{ images: { a: 'poster.txt' } }, ERROR_CODES.INVALID_EXTENSION],
    [{ images: { a: 'no-extension' } }, ERROR_CODES.INVALID_EXTENSION],
    [{ images: { a: 'clip.mp4' } }, ERROR_CODES.TYPE_MISMATCH],
    [{ videos: { v: 'poster.png' } }, ERROR_CODES.TYPE_MISMATCH],
    [{ videos: { v: 'clip.avi' } }, ERROR_CODES.INVALID_EXTENSION],
  ];

  for (const [manifest, expectedCode] of cases) {
    const result = loader.validateManifest(manifest);
    assert.equal(result.valid, false, `expected failure for ${JSON.stringify(manifest)}`);
    assert.equal(result.entries.length, 0, `${expectedCode}: no entry should be accepted`);
    assert.ok(
      result.problems.some((problem) => problem.code === expectedCode),
      `expected ${expectedCode}, got ${codesOf(result).join(', ')}`,
    );
  }
});

test('validateManifest rejects duplicate resolved paths', () => {
  const result = loader.validateManifest({
    images: { a: 'poster.png', b: ' poster.png ' },
    videos: { v: 'clip.mp4', w: 'clip.mp4' },
  });

  const duplicates = result.problems.filter((problem) => problem.code === ERROR_CODES.DUPLICATE_PATH);
  assert.equal(duplicates.length, 2);
  assert.equal(duplicates[0].key, 'b');
  assert.equal(result.entries.length, 2);
  assert.equal(result.valid, false);
});

test('validateManifest enforces the per-kind count limit', () => {
  const images = {};
  const limit = config.assetLimits.maxPerKind;
  for (let i = 0; i < limit + 3; i += 1) images[`img${i}`] = `img${i}.png`;

  const result = loader.validateManifest({ images, videos: { clip: 'clip.mp4' } });

  assert.equal(result.valid, false);
  assert.equal(result.counts.images, limit);
  assert.equal(result.counts.videos, 1);
  assert.equal(result.counts.total, limit + 1);
  const overflow = result.problems.filter((problem) => problem.code === ERROR_CODES.TOO_MANY_ASSETS);
  assert.equal(overflow.length, 3);
  for (const problem of overflow) {
    assert.equal(problem.kind, 'image');
    assert.match(problem.message, /skipped/);
  }
});

// ---------------------------------------------------------------------------
// Preload pipeline
// ---------------------------------------------------------------------------

test('preloadAssets loads every manifest asset synchronously', () => {
  const p5 = createSyncP5();
  const state = silenceWarnings(() => loader.preloadAssets(p5));

  assert.equal(state.status, LOAD_STATUS.COMPLETE);
  assert.equal(state.complete, true);
  assert.equal(state.hasErrors, false);
  assert.equal(state.counts.total, TOTAL_ASSETS);
  assert.equal(state.counts.loaded, TOTAL_ASSETS);
  assert.equal(state.counts.failed, 0);
  assert.equal(state.counts.pending, 0);
  assert.equal(state.counts.placeholders, 0);
  assert.deepEqual(state.errors, []);
  assert.deepEqual(state.retryable, []);
  assert.equal(p5.images.length, Object.keys(config.images).length);
  assert.equal(p5.videos.length, Object.keys(config.videos).length);

  for (const entry of state.entries) {
    assert.equal(entry.status, 'loaded');
    assert.equal(entry.attempts, 1);
    assert.equal(entry.hasPlaceholder, false);
  }
  for (const video of p5.videos) assert.equal(video.hidden, true);

  assert.equal(assets.isLoaded(), true);
  assert.equal(assets.getImage('img1').src, config.images.img1);
  assert.equal(assets.getVideo('video1').src, config.videos.video1);
  assert.equal(loader.isComplete(), true);
  assert.equal(loader.getStatus(), LOAD_STATUS.COMPLETE);
  assert.equal(loader.getPlaceholder('img1'), null);
});

test('preloadAssets waits for p5 callbacks and aggregates async failures', () => {
  const p5 = createCallbackP5();
  const initial = loader.preloadAssets(p5);

  assert.equal(initial.status, LOAD_STATUS.LOADING);
  assert.equal(initial.complete, false);
  assert.equal(initial.counts.pending, TOTAL_ASSETS);
  assert.equal(p5.calls.length, TOTAL_ASSETS);

  silenceWarnings(() => {
    settleCalls(p5.calls, (call) => {
      if (call.src === config.images.img1) return { type: 'error', message: 'not found' };
      return 'success';
    });
  });

  const state = loader.getLoadState();
  assert.equal(state.status, LOAD_STATUS.PARTIAL);
  assert.equal(state.complete, false);
  assert.equal(state.hasErrors, true);
  assert.equal(state.counts.loaded, TOTAL_ASSETS - 1);
  assert.equal(state.counts.failed, 1);
  assert.equal(state.counts.pending, 0);
  assert.equal(state.counts.placeholders, 1);
  assert.equal(state.errors.length, 1);

  const [error] = state.errors;
  assert.equal(error.code, ERROR_CODES.LOAD_ERROR);
  assert.equal(error.kind, 'image');
  assert.equal(error.key, 'img1');
  assert.equal(error.path, config.images.img1);
  assert.match(error.message, /error/);

  assert.deepEqual(state.retryable, ['img1']);
  const failed = state.entries.find((entry) => entry.key === 'img1');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.retryable, true);
  assert.equal(failed.hasPlaceholder, true);

  assert.equal(assets.getImage('img1'), null);
  assert.ok(assets.getImage('img2'));
  const placeholder = assets.getPlaceholder('img1');
  assert.equal(placeholder.isPlaceholder, true);
  assert.equal(placeholder.kind, 'image');
  assert.equal(placeholder.path, config.images.img1);
  assert.equal(assets.getImageOrPlaceholder('img1'), placeholder);
  assert.equal(loader.getPlaceholder('img1'), placeholder);
});

test('retryFailed reloads failed entries and clears their placeholders', () => {
  const p5 = createCallbackP5();
  loader.preloadAssets(p5);
  silenceWarnings(() => {
    settleCalls(p5.calls, (call) => (call.src === config.images.img2 ? 'network down' : 'success'));
  });

  assert.equal(loader.getLoadState().status, LOAD_STATUS.PARTIAL);
  assert.equal(loader.getLoadState().counts.failed, 1);

  const fixed = createSyncP5();
  const retried = silenceWarnings(() => loader.retryFailed(fixed));

  assert.equal(retried.status, LOAD_STATUS.COMPLETE);
  assert.equal(retried.complete, true);
  assert.equal(retried.hasErrors, false);
  assert.equal(retried.counts.loaded, TOTAL_ASSETS);
  assert.equal(retried.counts.failed, 0);
  assert.equal(retried.counts.placeholders, 0);
  assert.deepEqual(retried.errors, []);
  assert.deepEqual(retried.retryable, []);

  const entry = retried.entries.find((item) => item.key === 'img2');
  assert.equal(entry.status, 'loaded');
  assert.equal(entry.attempts, 2);
  assert.equal(entry.hasPlaceholder, false);
  assert.equal(assets.getPlaceholder('img2'), null);
  assert.equal(assets.getImage('img2').src, config.images.img2);

  // A second retry with nothing failed must be a no-op.
  const again = loader.retryFailed(fixed);
  assert.equal(again.status, LOAD_STATUS.COMPLETE);
  assert.equal(again.entries.find((item) => item.key === 'img2').attempts, 2);
});

test('retryEntry retries a single failed asset only', () => {
  const p5 = createCallbackP5();
  loader.preloadAssets(p5);
  silenceWarnings(() => {
    settleCalls(p5.calls, (call) => {
      if (call.src === config.images.img1 || call.src === config.videos.video1) return 'broken';
      return 'success';
    });
  });

  assert.equal(loader.getLoadState().counts.failed, 2);

  const fixed = createSyncP5();
  const afterImage = silenceWarnings(() => loader.retryEntry('image', 'img1', fixed));

  assert.equal(afterImage.status, LOAD_STATUS.PARTIAL);
  assert.equal(afterImage.counts.failed, 1);
  assert.equal(afterImage.counts.loaded, TOTAL_ASSETS - 1);
  assert.deepEqual(afterImage.retryable, ['video1']);
  assert.ok(assets.getImage('img1'));
  assert.equal(assets.getPlaceholder('img1'), null);
  assert.equal(assets.getVideo('video1'), null);
  assert.ok(assets.getPlaceholder('video1'));

  const afterVideo = silenceWarnings(() => loader.retryEntry('video', 'video1', fixed));
  assert.equal(afterVideo.status, LOAD_STATUS.COMPLETE);
  assert.ok(assets.getVideo('video1'));
  assert.equal(assets.getVideo('video1').hidden, true);

  // Unknown or already-loaded entries are ignored.
  const noop = loader.retryEntry('video', 'does-not-exist', fixed);
  assert.equal(noop.status, LOAD_STATUS.COMPLETE);
  assert.equal(loader.retryEntry('video', 'video1', fixed).entries.find((e) => e.key === 'video1').attempts, 2);
});

test('preloadAssets records thrown errors, empty results and missing loader APIs', () => {
  const failing = {
    loadImage(src, success, failure) {
      if (src === config.images.img1) throw new Error('boom');
      if (src === config.images.img2) return null;
      if (src === config.images.img3) {
        failure(new Error('403 forbidden'));
        return undefined;
      }
      return { src };
    },
  };

  const state = silenceWarnings(() => loader.preloadAssets(failing));

  assert.equal(state.status, LOAD_STATUS.PARTIAL);
  assert.equal(state.hasErrors, true);
  assert.equal(state.counts.failed, 3 + Object.keys(config.videos).length);
  assert.equal(state.counts.loaded, Object.keys(config.images).length - 3);
  assert.equal(state.counts.placeholders, state.counts.failed);

  const byKey = new Map(state.errors.map((error) => [`${error.kind}:${error.key}`, error]));
  assert.equal(byKey.get('image:img1').code, ERROR_CODES.LOAD_ERROR);
  assert.equal(byKey.get('image:img1').message, 'boom');
  assert.equal(byKey.get('image:img2').code, ERROR_CODES.EMPTY_RESULT);
  assert.equal(byKey.get('image:img3').code, ERROR_CODES.LOAD_ERROR);
  assert.equal(byKey.get('image:img3').message, '403 forbidden');
  for (const key of Object.keys(config.videos)) {
    const error = byKey.get(`video:${key}`);
    assert.equal(error.code, ERROR_CODES.LOADER_UNAVAILABLE);
    assert.match(error.message, /createVideo is unavailable/);
  }
  for (const key of ['img1', 'img2', 'img3']) {
    assert.ok(state.retryable.includes(key), `${key} should stay retryable`);
    assert.ok(assets.getPlaceholder(key), `${key} should have a placeholder`);
  }
  assert.equal(assets.getPlaceholder('img4'), null);
  assert.ok(assets.getImage('img4'));
});

test('preloadAssets fails gracefully when the p5 object exposes no loaders', () => {
  const state = silenceWarnings(() => loader.preloadAssets({}));

  assert.equal(state.status, LOAD_STATUS.FAILED);
  assert.equal(state.complete, false);
  assert.equal(state.counts.loaded, 0);
  assert.equal(state.counts.failed, TOTAL_ASSETS);
  assert.equal(state.counts.placeholders, TOTAL_ASSETS);
  assert.equal(state.errors.length, TOTAL_ASSETS);
  for (const error of state.errors) assert.equal(error.code, ERROR_CODES.LOADER_UNAVAILABLE);
  assert.equal(state.retryable.length, TOTAL_ASSETS);

  const retried = silenceWarnings(() => loader.retryFailed(createSyncP5()));
  assert.equal(retried.status, LOAD_STATUS.COMPLETE);
  assert.equal(retried.counts.loaded, TOTAL_ASSETS);
});

test('preloadAssets survives a partially broken manifest', () => {
  assets.reset();
  loader.reset();
  const p5 = createSyncP5();
  const manifest = {
    images: {
      good: 'good.png',
      wrongKind: 'clip.mp4',
      badExt: 'poster.txt',
      duplicate: 'good.png',
      badPath: '../escape.png',
    },
    videos: {
      ok: 'ok.mp4',
    },
  };

  const state = silenceWarnings(() => loader.preloadAssets(p5, { manifest }));

  assert.equal(state.status, LOAD_STATUS.PARTIAL);
  assert.equal(state.counts.loaded, 2);
  assert.equal(state.counts.failed, 4);
  assert.equal(state.counts.placeholders, 4);
  assert.equal(state.errors.length, 4);
  assert.deepEqual(state.retryable, [], 'validation failures are not retryable');

  const codes = new Set(state.errors.map((error) => error.code));
  assert.ok(codes.has(ERROR_CODES.TYPE_MISMATCH));
  assert.ok(codes.has(ERROR_CODES.INVALID_EXTENSION));
  assert.ok(codes.has(ERROR_CODES.DUPLICATE_PATH));
  assert.ok(codes.has(ERROR_CODES.INVALID_PATH));

  assert.ok(assets.getImage('good'));
  assert.ok(assets.getVideo('ok'));
  for (const key of ['wrongKind', 'badExt', 'duplicate', 'badPath']) {
    assert.equal(assets.getImage(key), null);
    assert.ok(assets.getPlaceholder(key), `${key} should have a placeholder`);
  }

  // Non-retryable validation failures are left untouched by retryFailed.
  const retried = loader.retryFailed(createSyncP5());
  assert.equal(retried.counts.failed, 4);
  assert.equal(retried.entries.every((entry) => entry.attempts === 1), true);
});
