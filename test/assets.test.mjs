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
