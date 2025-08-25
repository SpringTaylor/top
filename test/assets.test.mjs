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
