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
