/**
 * Sketch configuration and asset manifest.
 *
 * Kept free of p5.js dependencies so it can be loaded in the browser (as a
 * classic script) and required from Node for unit tests.
 *
 * Sections:
 *   - CANVAS / SESSION_FRAMES: canvas size and timing defaults
 *   - VIDEO_FIT / SCENE_STATES / KEYS: shared enums and interaction bindings
 *   - IMAGES / VIDEOS: resource manifest (logical key -> file name)
 *   - HOTSPOTS: clickable regions and the assets they reference
 *   - CONFIG: frozen, validated aggregate exposed as `SketchConfig`
 */
(function (global) {
  'use strict';

  const CANVAS = Object.freeze({ width: 1920, height: 1080 });

  // Duration of a full progress-bar loop, in frames (~60s at 60fps).
  const SESSION_FRAMES = 60 * 60;

  // How a video is mapped into its `videoBox`.
  const VIDEO_FIT = Object.freeze({
    ASPECT: 'aspect', // keep the source ratio and center it inside the box
    STRETCH: 'stretch', // fill the box exactly
  });

  // Scene currently rendered by the sketch (see `SketchApp.getSceneState`).
  const SCENE_STATES = Object.freeze({
    BASE: 'base',
    HOVER: 'hover',
    ACTIVE: 'active',
    POPUP: 'popup',
  });

  // Keyboard bindings handled by `SketchApp.keyPressed`.
  const KEYS = Object.freeze({
    activate: 'Enter',
    clear: 'Escape',
    reset: 'r',
  });

  // Optional prefix applied to every manifest file name (e.g. `'assets/'`).
  const ASSET_BASE_PATH = '';

  // Image key -> file name relative to `assetBasePath`.
  const IMAGES = Object.freeze({
    img1: '2.0.png',
    img2: '2gh.png',
    img3: '2.1.png',
    img4: '2ac.png',
    img5: '2.2.png',
    img6: '2sg.png',
    img7: '2.3.png',
    img8: '2ms.png',
    img9: '2.4.png',
    img10: '2eb.png',
    img11: '2.5.png',
    img12: '2gs.png',
    img13: '2.6.png',
    img14: '2e.png',
    img15: '2.7.png',
    img16: '2d.png',
    imgT: '2t.png',
  });

  // Video key -> file name relative to `assetBasePath`.
  const VIDEOS = Object.freeze({
    video: '2dc.mp4',
    video1: '1.mp4',
    video3: '3.mp4',
    video4: '4.mp4',
    video5: '5.mp4',
    video7: '7.mp4',
    video8: '8.mp4',
  });

  /** Freezes a hotspot definition together with its nested video box. */
  function freezeHotspot(hotspot) {
    return Object.freeze({
      ...hotspot,
      videoBox: Object.freeze({ ...hotspot.videoBox }),
    });
  }

  /**
   * Interactive hotspots.
   *
   * - `x`, `y`: clickable center in canvas coordinates.
   * - `hoverImageKey`: artwork shown while the pointer hovers the hotspot.
   * - `activeImageKey`: artwork shown after the hotspot is clicked.
   * - `videoKey`, `videoBox`: video drawn on top of the active artwork.
   * - `videoFit`: one of `VIDEO_FIT` (`ASPECT` keeps the source ratio inside
   *   the box, `STRETCH` fills the box exactly).
   */
  const HOTSPOTS = Object.freeze([
    {
      id: 'gh',
      x: 1444,
      y: 832,
      hoverImageKey: 'img2',
      activeImageKey: 'img3',
      videoKey: 'video1',
      videoBox: { x: 730, y: 280, width: 470, height: 500 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'ac',
      x: 665,
      y: 934,
      hoverImageKey: 'img4',
      activeImageKey: 'img5',
      videoKey: 'video8',
      videoBox: { x: 680, y: 370, width: 550, height: 410 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'sg',
      x: 508,
      y: 435,
      hoverImageKey: 'img6',
      activeImageKey: 'img7',
      videoKey: 'video3',
      videoBox: { x: 700, y: 300, width: 500, height: 460 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'ms',
      x: 1394,
      y: 348,
      hoverImageKey: 'img8',
      activeImageKey: 'img9',
      videoKey: 'video4',
      videoBox: { x: 760, y: 380, width: 400, height: 300 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'eb',
      x: 575,
      y: 272,
      hoverImageKey: 'img10',
      activeImageKey: 'img11',
      videoKey: 'video5',
      videoBox: { x: 680, y: 320, width: 550, height: 450 },
      videoFit: VIDEO_FIT.ASPECT,
    },
    {
      id: 'gs',
      x: 1164,
      y: 967,
      hoverImageKey: 'img12',
      activeImageKey: 'img13',
      videoKey: 'video',
      videoBox: { x: 710, y: 260, width: 510, height: 554 },
      videoFit: VIDEO_FIT.STRETCH,
    },
    {
      id: 'e',
      x: 371,
      y: 868,
      hoverImageKey: 'img14',
      activeImageKey: 'img15',
      videoKey: 'video7',
      videoBox: { x: 680, y: 320, width: 560, height: 440 },
      videoFit: 'aspect',
    },
  ]);

  const CONFIG = Object.freeze({
    canvas: CANVAS,
    sessionFrames: SESSION_FRAMES,
    hotspotRadius: 10,
    fadeStep: 10,
    baseImageKey: 'img1',
    overlayImageKey: 'img16',
    popupImageKey: 'imgT',
    colors: Object.freeze({ background: 255 }),
    progressBar: Object.freeze({
      originX: 960,
      strokeColor: Object.freeze([239, 255, 123]),
      strokeWeight: 20,
    }),
    eyes: Object.freeze({
      x: 1790,
      y: 40,
      eyeDistance: 50,
      eyeRadius: 20,
      pupilRadius: 8,
      verticalOffset: 20,
    }),
    images: IMAGES,
    videos: VIDEOS,
    hotspots: HOTSPOTS,
  });

  global.SketchConfig = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : window);
