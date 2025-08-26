import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import config from '../src/config.js';
import assets from '../src/assets.js';
import app from '../src/sketch.js';

const FAKE_KEYS = [
  'width', 'height', 'mouseX', 'mouseY',
  'createCanvas', 'background', 'image',
  'stroke', 'strokeWeight', 'noFill',
  'beginShape', 'vertex', 'endShape',
  'fill', 'noStroke', 'ellipse',
  'loadImage', 'createVideo',
];

const p5 = installFakeP5();

function installFakeP5() {
  const calls = [];
  const record = (name) => (...args) => {
    calls.push({ name, args });
  };
  return {
    calls,
    width: config.canvas.width,
    height: config.canvas.height,
    mouseX: 0,
    mouseY: 0,
    createCanvas: record('createCanvas'),
    background: record('background'),
    image: record('image'),
    stroke: record('stroke'),
    strokeWeight: record('strokeWeight'),
    noFill: record('noFill'),
    beginShape: record('beginShape'),
    vertex: record('vertex'),
    endShape: record('endShape'),
    fill: record('fill'),
    noStroke: record('noStroke'),
    ellipse: record('ellipse'),
    loadImage: (src) => ({ src }),
    createVideo: (src) => ({
      src,
      width: 640,
      height: 360,
      hidden: false,
      playing: false,
      hide() { this.hidden = true; },
      loop() { this.playing = true; },
      stop() { this.playing = false; },
    }),
  };
}
