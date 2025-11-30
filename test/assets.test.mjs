import test from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import assets from '../src/assets.js';

function createFakeP5() {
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
      const video = {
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
      videos.push(video);
      return video;
    },
  };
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

test('loadAll loads every image and video from the manifest', () => {
  assets.reset();
  const p5 = createFakeP5();

  const loaded = assets.loadAll(p5);

  assert.equal(assets.isLoaded(), true);
  assert.equal(Object.keys(loaded.images).length, Object.keys(config.images).length);
  assert.equal(Object.keys(loaded.videos).length, Object.keys(config.videos).length);
  assert.equal(p5.images.length, Object.keys(config.images).length);
  assert.equal(p5.videos.length, Object.keys(config.videos).length);

  for (const image of p5.images) assert.ok(image.src.endsWith('.png'), `unexpected image: ${image.src}`);
  for (const video of p5.videos) {
    assert.ok(video.src.endsWith('.mp4'), `unexpected video: ${video.src}`);
    assert.equal(video.hidden, true, `${video.src} should be hidden`);
  }

  assert.equal(assets.getImage('img1').src, config.images.img1);
  assert.equal(assets.getVideo('video1').src, config.videos.video1);
});

test('loadAll tolerates a p5 object without loader APIs', () => {
  assets.reset();
  const loaded = silenceWarnings(() => assets.loadAll({}));

  assert.deepEqual(Object.keys(loaded.images), []);
  assert.deepEqual(Object.keys(loaded.videos), []);
  assert.equal(assets.isLoaded(), true);
});

test('getImage and getVideo return null for unknown keys', () => {
  assets.reset();
  assets.loadAll(createFakeP5());

  silenceWarnings(() => {
    assert.equal(assets.getImage('nope'), null);
    assert.equal(assets.getVideo('nope'), null);
  });
});

test('syncPlayback loops the active hotspot video and stops the rest', () => {
  assets.reset();
  assets.loadAll(createFakeP5());

  const firstHotspot = config.hotspots[0];
  const secondHotspot = config.hotspots[1];

  assets.syncPlayback(firstHotspot.id);
  assert.equal(assets.getVideo(firstHotspot.videoKey).playing, true);
  assert.equal(assets.getVideo(secondHotspot.videoKey).playing, false);

  assets.syncPlayback(secondHotspot.id);
  assert.equal(assets.getVideo(firstHotspot.videoKey).playing, false);
  assert.equal(assets.getVideo(secondHotspot.videoKey).playing, true);

  assets.syncPlayback(null);
  for (const key of Object.keys(config.videos)) {
    assert.equal(assets.getVideo(key).playing, false, `${key} should be stopped`);
  }
});

test('syncPlayback treats unknown hotspot ids as "stop everything"', () => {
  assets.reset();
  assets.loadAll(createFakeP5());

  const hotspot = config.hotspots[0];
  assets.syncPlayback(hotspot.id);
  assets.syncPlayback('does-not-exist');

  for (const key of Object.keys(config.videos)) {
    assert.equal(assets.getVideo(key).playing, false, `${key} should be stopped`);
  }
});

test('reset clears loaded assets', () => {
  assets.reset();
  assets.loadAll(createFakeP5());
  assert.equal(assets.isLoaded(), true);

  assets.reset();
  assert.equal(assets.isLoaded(), false);
  silenceWarnings(() => {
    assert.equal(assets.getImage('img1'), null);
    assert.equal(assets.getVideo('video1'), null);
  });
});

test('normalizeBasePath yields an empty or slash-terminated prefix', () => {
  assert.equal(assets.normalizeBasePath(''), '');
  assert.equal(assets.normalizeBasePath('   '), '');
  assert.equal(assets.normalizeBasePath(null), '');
  assert.equal(assets.normalizeBasePath(42), '');
  assert.equal(assets.normalizeBasePath('assets'), 'assets/');
  assert.equal(assets.normalizeBasePath('assets/'), 'assets/');
  assert.equal(assets.normalizeBasePath(' assets// '), 'assets/');
  assert.equal(assets.normalizeBasePath('/'), '/');
});

test('resolveAssetPath joins relative files and preserves absolute paths', () => {
  assert.equal(assets.resolveAssetPath('2.0.png'), '2.0.png');
  assert.equal(assets.resolveAssetPath('2.0.png', ''), '2.0.png');
  assert.equal(assets.resolveAssetPath('2.0.png', 'assets'), 'assets/2.0.png');
  assert.equal(assets.resolveAssetPath('2.0.png', ' assets/ '), 'assets/2.0.png');
  assert.equal(assets.resolveAssetPath(' 2.0.png ', 'assets//'), 'assets/2.0.png');
  assert.equal(assets.resolveAssetPath('https://cdn.example.com/2.0.png', 'assets/'), 'https://cdn.example.com/2.0.png');
  assert.equal(assets.resolveAssetPath('//cdn.example.com/2.0.png', 'assets/'), '//cdn.example.com/2.0.png');
  assert.equal(assets.resolveAssetPath('/static/2.0.png', 'assets/'), '/static/2.0.png');
  assert.equal(assets.resolveAssetPath('', 'assets/'), null);
  assert.equal(assets.resolveAssetPath('   '), null);
  assert.equal(assets.resolveAssetPath(null), null);
  assert.equal(assets.resolveAssetPath(42), null);
});

test('manifest helpers resolve keys and detect unknown entries', () => {
  assets.reset();

  assert.equal(assets.getImagePath('img1'), config.images.img1);
  assert.equal(assets.getVideoPath('video1'), config.videos.video1);
  assert.equal(assets.getImagePath('img1'), assets.resolveAssetPath(config.images.img1));
  assert.equal(assets.hasImage('img1'), true);
  assert.equal(assets.hasImage('video1'), false);
  assert.equal(assets.hasVideo('video1'), true);
  assert.equal(assets.hasVideo('img1'), false);
  assert.equal(assets.hasImage(null), false);
  assert.equal(assets.hasVideo(undefined), false);

  const manifest = assets.getManifest();
  assert.equal(Object.isFrozen(manifest), true);
  assert.equal(Object.isFrozen(manifest.images), true);
  assert.equal(Object.isFrozen(manifest.videos), true);
  assert.equal(Object.keys(manifest.images).length, Object.keys(config.images).length);
  assert.equal(Object.keys(manifest.videos).length, Object.keys(config.videos).length);
  assert.equal(manifest.images.img1, assets.resolveAssetPath(config.images.img1));
  assert.equal(manifest.videos.video1, assets.resolveAssetPath(config.videos.video1));
  assert.equal(assets.getManifest(), manifest, 'manifest should be cached');

  silenceWarnings(() => {
    assert.equal(assets.getImagePath('missing'), null);
    assert.equal(assets.getVideoPath('missing'), null);
    assert.equal(assets.getImagePath(undefined), null);
    assert.equal(assets.getVideoPath(42), null);
  });
});

test('loadAll continues after loader errors or empty results', () => {
  assets.reset();

  const failing = {
    loadImage(src) {
      if (src === config.images.img1) throw new Error('boom');
      if (src === config.images.img2) return null;
      return { src };
    },
    createVideo(src) {
      if (src === config.videos.video1) throw new Error('boom');
      if (src === config.videos.video3) return undefined;
      return {
        src,
        hidden: false,
        hide() {
          this.hidden = true;
        },
      };
    },
  };

  const loaded = silenceWarnings(() => assets.loadAll(failing));

  assert.equal(assets.isLoaded(), true);
  assert.equal(loaded.images.img1, undefined);
  assert.equal(loaded.images.img2, undefined);
  assert.ok(loaded.images.img3, 'later images should still load');
  assert.equal(loaded.videos.video1, undefined);
  assert.equal(loaded.videos.video3, undefined);
  assert.ok(loaded.videos.video, 'later videos should still load');
  assert.equal(loaded.videos.video.hidden, true);

  assets.reset();
  const badHide = {
    loadImage: () => null,
    createVideo: (src) => ({
      src,
      hide() {
        throw new Error('cannot hide');
      },
    }),
  };
  const hidden = silenceWarnings(() => assets.loadAll(badHide));
  assert.ok(hidden.videos.video, 'a failing hide() must not drop the video');
});

test('getImage and getVideo reject invalid keys', () => {
  assets.reset();
  assets.loadAll(createFakeP5());

  silenceWarnings(() => {
    for (const key of [null, undefined, 42, '', {}]) {
      assert.equal(assets.getImage(key), null);
      assert.equal(assets.getVideo(key), null);
    }
  });
});

test('syncPlayback tolerates videos with broken playback methods', () => {
  assets.reset();
  assets.loadAll(createFakeP5());

  const activeHotspot = config.hotspots[0];
  const otherHotspot = config.hotspots[1];

  const activeVideo = assets.getVideo(activeHotspot.videoKey);
  activeVideo.loop = () => {
    throw new Error('loop failed');
  };

  const otherVideo = assets.getVideo(otherHotspot.videoKey);
  otherVideo.playing = true;

  silenceWarnings(() => {
    assert.doesNotThrow(() => assets.syncPlayback(activeHotspot.id));
  });
  assert.equal(otherVideo.playing, false, 'other videos must still be stopped');
});

test('applyLoaded replaces the registry and clears placeholders for resolved keys', () => {
  assets.reset();
  assets.setPlaceholder('img1', assets.createPlaceholder('img1', 'image', config.images.img1, 'missing'));
  assets.setPlaceholder('img2', assets.createPlaceholder('img2', 'image', config.images.img2, 'missing'));

  const applied = assets.applyLoaded({
    images: { img1: { src: config.images.img1 }, empty: null },
    videos: { video: { src: config.videos.video }, absent: undefined },
  });

  assert.equal(assets.isLoaded(), true);
  assert.equal(applied.images.img1.src, config.images.img1);
  assert.equal('empty' in applied.images, false);
  assert.equal('absent' in applied.videos, false);
  assert.equal(assets.getImage('img1').src, config.images.img1);
  assert.equal(assets.getVideo('video').src, config.videos.video);
  assert.equal(assets.getPlaceholder('img1'), null, 'resolved key must drop its placeholder');
  assert.ok(assets.getPlaceholder('img2'), 'unresolved key must keep its placeholder');

  assets.reset();
  const cleared = assets.applyLoaded(null);
  assert.deepEqual(Object.keys(cleared.images), []);
  assert.deepEqual(Object.keys(cleared.videos), []);
  assert.equal(assets.isLoaded(), true);
});

test('placeholder registry falls back for missing assets and validates inputs', () => {
  assets.reset();
  assets.applyLoaded({ images: {}, videos: {} });

  silenceWarnings(() => {
    assert.equal(assets.getImageOrPlaceholder('img1'), null);
    assert.equal(assets.getVideoOrPlaceholder('video1'), null);
    assert.equal(assets.getImageOrPlaceholder(''), null);
    assert.equal(assets.getImageOrPlaceholder(42), null);
    assert.equal(assets.getVideoOrPlaceholder(null), null);
  });

  const imagePlaceholder = assets.createPlaceholder('img1', 'image', config.images.img1, 'missing');
  const videoPlaceholder = assets.createPlaceholder('video1', 'video', config.videos.video1, 'missing');

  assert.equal(assets.setPlaceholder('img1', imagePlaceholder), imagePlaceholder);
  assert.equal(assets.setPlaceholder('video1', videoPlaceholder), videoPlaceholder);
  assert.equal(assets.getPlaceholder('img1'), imagePlaceholder);
  assert.equal(assets.getImageOrPlaceholder('img1'), imagePlaceholder);
  assert.equal(assets.getVideoOrPlaceholder('video1'), videoPlaceholder);
  assert.equal(assets.getPlaceholder('nope'), null);
  assert.equal(assets.getPlaceholder(''), null);
  assert.equal(assets.getPlaceholder(42), null);
  assert.equal(assets.getImageOrPlaceholder('video1'), videoPlaceholder, 'placeholder lookup is key-based');

  assert.equal(assets.setPlaceholder('img1', 'not-a-placeholder'), null);
  assert.equal(assets.getPlaceholder('img1'), imagePlaceholder, 'invalid placeholder must be ignored');
  assert.equal(assets.setPlaceholder('', imagePlaceholder), null);
  assert.equal(assets.setPlaceholder('img1', null), null);
  assert.equal(assets.getPlaceholder('img1'), null);

  // A real asset always wins over a placeholder registered for the same key.
  assets.applyLoaded({ images: { img1: { src: config.images.img1 } }, videos: {} });
  assets.setPlaceholder('img1', imagePlaceholder);
  assert.equal(assets.getImageOrPlaceholder('img1').src, config.images.img1);

  assets.clearPlaceholders();
  assert.equal(assets.getPlaceholder('video1'), null);
});

test('reset clears placeholders as well as loaded assets', () => {
  assets.reset();
  assets.setPlaceholder('img1', assets.createPlaceholder('img1', 'image', config.images.img1, 'missing'));
  assets.loadAll(createFakeP5());
  assert.ok(assets.getPlaceholder('img1'));

  assets.reset();
  assert.equal(assets.getPlaceholder('img1'), null);
  assert.equal(assets.isLoaded(), false);
});

test('createPlaceholder draws kind-specific styling', () => {
  const fills = [];
  const p5 = {
    fill(...args) {
      fills.push(args);
    },
    noStroke() {},
    rect() {},
    text() {},
  };

  const placeholder = assets.createPlaceholder('video1', 'video', config.videos.video1, 'missing');
  assert.equal(placeholder.draw(p5, 0, 0, 100, 50), true);
  assert.deepEqual(fills[0], config.placeholder.videoFill);
  assert.deepEqual(fills[1], config.placeholder.videoTextColor);
  assert.equal(placeholder.width, config.placeholder.defaultVideoWidth);
  assert.equal(placeholder.height, config.placeholder.defaultVideoHeight);
});
