let img1, img2, img3, img4, img5, img6, img7, img8, img9, img10, img11, img12, img13, img14, img15, img16, imgT;
let showImg2 = false, showImg3 = false, showImg4 = false, showImg5 = false, showImg6 = false;
let showImg7 = false, showImg8 = false, showImg9 = false, showImg10 = false, showImg11 = false;
let showImg12 = false, showImg13 = false, showImg14 = false, showImg15 = false;
let overlayY;
let fading = false;
let progress = 0;
let totalTime = 60 * 60;
let video, video1, video3, video4, video5, video7, video8; // 新增 video8
let showPopup = false;

function preload() {
  img1 = loadImage('2.0.png');
  img2 = loadImage('2gh.png');
  img3 = loadImage('2.1.png');
  img4 = loadImage('2ac.png');
  img5 = loadImage('2.2.png');
  img6 = loadImage('2sg.png');
  img7 = loadImage('2.3.png');
  img8 = loadImage('2ms.png');
  img9 = loadImage('2.4.png');
  img10 = loadImage('2eb.png');
  img11 = loadImage('2.5.png');
  img12 = loadImage('2gs.png');
  img13 = loadImage('2.6.png');
  img14 = loadImage('2e.png');
  img15 = loadImage('2.7.png');
  img16 = loadImage('2d.png');
  imgT = loadImage('2t.png');

  video = createVideo('2dc.mp4'); video.hide();
  video1 = createVideo('1.mp4'); video1.hide();
  video3 = createVideo('3.mp4'); video3.hide();
  video4 = createVideo('4.mp4'); video4.hide();
  video5 = createVideo('5.mp4'); video5.hide();
  video7 = createVideo('7.mp4'); video7.hide();
  video8 = createVideo('8.mp4'); video8.hide(); // 加载新视频
}

function setup() {
  createCanvas(1920, 1080);
  background(255);
}

function draw() {
  background(255);

  if (showImg3 || showImg5 || showImg7 || showImg9 || showImg11 || showImg13 || showImg15) {
    if (showImg3) {
      image(img3, 0, 0, width, height);
      displayVideoWithAspect(video1, 730, 280, 470, 500);
    } else if (showImg5) {
      image(img5, 0, 0, width, height);
      displayVideoWithAspect(video8, 680, 370, 550, 410); // 显示 8.mp4
    } else if (showImg7) {
      image(img7, 0, 0, width, height);
      displayVideoWithAspect(video3, 700, 300, 500, 460);
    } else if (showImg9) {
      image(img9, 0, 0, width, height);
      displayVideoWithAspect(video4, 760, 380, 400, 300);
    } else if (showImg11) {
      image(img11, 0, 0, width, height);
      displayVideoWithAspect(video5, 680, 320, 550, 450);
    } else if (showImg13) {
      image(img13, 0, 0, width, height);
      image(video, 710, 260, 510, 554);
    } else if (showImg15) {
      image(img15, 0, 0, width, height);
      displayVideoWithAspect(video7, 680, 320, 560, 440);
    }

    if (fading) {
      image(img16, 0, overlayY, width, height);
      overlayY += 10;
      if (overlayY > height) fading = false;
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
