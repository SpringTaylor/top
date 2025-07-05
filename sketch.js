/**
 * Thin browser entry point.
 *
 * The sketch implementation lives in `src/`:
 *   src/config.js  -> `SketchConfig`  (canvas, manifest, hotspots, UI config)
 *   src/assets.js  -> `SketchAssets`  (image/video loading and playback)
 *   src/sketch.js  -> `SketchApp`     (state machine, pure helpers, lifecycle)
 *
 * `index.html` loads the modules in dependency order:
 * config -> assets -> sketch -> this file.
 * This file only exposes the p5.js global-mode lifecycle hooks.
 */
(function (global) {
  'use strict';

  const app = global.SketchApp;

  if (!app) {
    if (global.console && typeof global.console.error === 'function') {
      global.console.error(
        '[sketch] SketchApp is unavailable. Load src/config.js, src/assets.js and src/sketch.js before sketch.js.',
      );
    }
  } else if (showImg2) image(img2, 0, 0, width, height);
  else if (showImg4) image(img4, 0, 0, width, height);
  else if (showImg6) image(img6, 0, 0, width, height);
  else if (showImg8) image(img8, 0, 0, width, height);
  else if (showImg10) image(img10, 0, 0, width, height);
  else if (showImg12) image(img12, 0, 0, width, height);
  else if (showImg14) image(img14, 0, 0, width, height);
  else image(img1, 0, 0, width, height);

  drawProgressBar();
  drawEyes(1790, 40);

  if (showPopup) {
    image(imgT, 0, 0, width, height);
  }
}

function displayVideoWithAspect(videoEl, boxX, boxY, boxW, boxH) {
  if (videoEl.width === 0 || videoEl.height === 0) return;
  let vidW = videoEl.width, vidH = videoEl.height;
  let boxRatio = boxW / boxH, vidRatio = vidW / vidH;
  let drawW, drawH;
  if (vidRatio > boxRatio) {
    drawW = boxW; drawH = boxW / vidRatio;
  } else {
    drawH = boxH; drawW = boxH * vidRatio;
  }
  let drawX = boxX + (boxW - drawW) / 2;
  let drawY = boxY + (boxH - drawH) / 2;
  image(videoEl, drawX, drawY, drawW, drawH);
}

function drawProgressBar() {
  let length = map(progress, 0, totalTime, 0, 2 * (width + height));
  stroke(239, 255, 123);
  strokeWeight(20);
  noFill();
  beginShape();
  let remaining = length;
  vertex(960, 0);
  if (remaining > 0) { let step = min(remaining, width - 960); vertex(960 + step, 0); remaining -= step; }
  if (remaining > 0) { let step = min(remaining, height); vertex(width, step); remaining -= step; }
  if (remaining > 0) { let step = min(remaining, width); vertex(width - step, height); remaining -= step; }
  if (remaining > 0) { let step = min(remaining, height); vertex(0, height - step); remaining -= step; }
  if (remaining > 0) { let step = min(remaining, width); vertex(step, 0); remaining -= step; }
  endShape();
  if (progress < totalTime) progress++; else showPopup = true;
}

function mouseMoved() {
  let d = [
    dist(mouseX, mouseY, 1444, 832), dist(mouseX, mouseY, 665, 934),
    dist(mouseX, mouseY, 508, 435), dist(mouseX, mouseY, 1394, 348),
    dist(mouseX, mouseY, 575, 272), dist(mouseX, mouseY, 1164, 967),
    dist(mouseX, mouseY, 371, 868)
  ];
  [showImg2, showImg4, showImg6, showImg8, showImg10, showImg12, showImg14] = d.map(d => d <= 10);
}

function mousePressed() {
  let d = [
    dist(mouseX, mouseY, 1444, 832), dist(mouseX, mouseY, 665, 934),
    dist(mouseX, mouseY, 508, 435), dist(mouseX, mouseY, 1394, 348),
    dist(mouseX, mouseY, 575, 272), dist(mouseX, mouseY, 1164, 967),
    dist(mouseX, mouseY, 371, 868)
  ];
  [showImg3, showImg5, showImg7, showImg9, showImg11, showImg13, showImg15] = d.map(d => d <= 10);

  if (showImg3) video1.loop(); else video1.stop();
  if (showImg5) video8.loop(); else video8.stop(); // 控制 8.mp4
  if (showImg7) video3.loop(); else video3.stop();
  if (showImg9) video4.loop(); else video4.stop();
  if (showImg11) video5.loop(); else video5.stop();
  if (showImg13) video.loop(); else video.stop();
  if (showImg15) video7.loop(); else video7.stop();

  if (showImg3 || showImg5 || showImg7 || showImg9 || showImg11 || showImg13 || showImg15) {
    fading = true;
    overlayY = 0;
  } else {
    fading = false;
  }
}

function drawEyes(x, y) {
  let eyeDistance = 50, eyeRadius = 20, pupilRadius = 8;
  let maxOffset = eyeRadius - pupilRadius;
  let leftEyeX = x - eyeDistance, rightEyeX = x + eyeDistance;
  let eyeY = y + 20;
  let dx = mouseX - x, dy = mouseY - y, angle = atan2(dy, dx);
  let offsetX = cos(angle) * maxOffset;
  let offsetY = sin(angle) * maxOffset;
  fill(255); stroke(0); strokeWeight(2);
  ellipse(leftEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);
  ellipse(rightEyeX, eyeY, eyeRadius * 2, eyeRadius * 2);
  fill(0); noStroke();
  ellipse(leftEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
  ellipse(rightEyeX + offsetX, eyeY + offsetY, pupilRadius * 2, pupilRadius * 2);
}
