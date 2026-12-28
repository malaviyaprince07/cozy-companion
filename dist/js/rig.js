/**
 * Cozy Companion Live 30 fps Cozy Pixel-Art Rig (Pure Canvas 2D, Zero Dependencies).
 *
 * Renders a real articulated multi-joint skeleton onto a crisp low-res offscreen pixel
 * buffer (104x88) and blits it with nearest-neighbor scaling onto the main overlay.
 * Result: 100% authentic, consistent-pixel-size hi-bit pixel art whose 4 legs, tail,
 * ears, eyes, mouth, and acting paws ALL move fluidly at 30 fps!
 *
 * Species-authentic behaviors:
 *  - Golden Pup (dog): eager bouncy trot, wagging cream-tipped tail, floppy bouncing ears,
 *    happy panting tongue, soft eyebrow expressions, loyal cursor tracking.
 *  - Tabby Cat (cat): graceful low prowl, slow hypnotic striped tail sway, forehead M-stripes,
 *    happy paw-kneading ("making biscuits"), calm slow-blink, delicate whiskers.
 *
 * Local rig coordinates:
 *   Origin (0, 0) = center of feet on the floor line.
 *   Character faces RIGHT (+X). Caller flips X when facing left.
 */

const BUF_W = 112;
const BUF_H = 92;
const FOOT_X = 56;
const FOOT_Y = 84;
const PIXEL_SCALE = 1.65; // ~185x152 logical screen footprint at crisp pixel density

let bufCanvas = null;
let bufCtx = null;

function ensureBuffer() {
  if (bufCanvas) return;
  if (typeof document === "undefined") return;
  bufCanvas = document.createElement("canvas");
  bufCanvas.width = BUF_W;
  bufCanvas.height = BUF_H;
  bufCtx = bufCanvas.getContext("2d");
  bufCtx.imageSmoothingEnabled = false;
}

const PALETTES = {
  dog: {
    outline: "#321d14",
    fur: "#e6b35e",
    furLight: "#f7d894",
    furDark: "#c28638",
    furFar: "#b0742c",
    cream: "#fff4de",
    ear: "#b8783c",
    earDark: "#875022",
    nose: "#382016",
    blush: "rgba(244, 144, 142, 0.50)",
    tongue: "#ef6c7e",
    collar: "#d94d48",
    bell: "#ffd55c",
    stripe: null,
    eyeIris: "#5c3420",
    brow: "#b47430",
  },
  cat: {
    outline: "#321d14",
    fur: "#ee9544",
    furLight: "#fbbd78",
    furDark: "#c86c26",
    furFar: "#ae591a",
    cream: "#fff5e2",
    ear: "#ee9544",
    earDark: "#c26822",
    earInner: "#f5a8b0",
    nose: "#e07c86",
    blush: "rgba(244, 138, 146, 0.45)",
    tongue: "#ee7884",
    collar: "#4c96d8",
    bell: "#ffd55c",
    stripe: "#ab521a",
    eyeIris: "#8ea83e",
    brow: null,
  },
};

function drawCapsule(ctx, x0, y0, x1, y1, r, fill, outline, lw = 1.6) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = r * 2 + lw * 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.strokeStyle = fill;
  ctx.lineWidth = r * 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawLeg2Bone(ctx, hx, hy, footX, footY, upperLen, lowerLen, bendDir, radius, fill, pawFill, outline) {
  const dx = footX - hx;
  const dy = footY - hy;
  const dist = Math.max(3, Math.min(upperLen + lowerLen - 0.3, Math.hypot(dx, dy)));
  const baseAng = Math.atan2(dy, dx);
  const cosA = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist);
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const kneeAng = baseAng + bendDir * a;
  const kx = hx + Math.cos(kneeAng) * upperLen;
  const ky = hy + Math.sin(kneeAng) * upperLen;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = outline;
  ctx.lineWidth = radius * 2 + 2.8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  ctx.strokeStyle = fill;
  ctx.lineWidth = radius * 2;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Cozy rounded paw
  ctx.fillStyle = pawFill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(footX + 1.8, footY + 0.5, radius + 2.2, radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMultiSegmentTail(ctx, species, p, baseX, baseY, phase, energy = 1, isHappy = false) {
  const segs = species === "cat" ? 6 : 4;
  const segLen = species === "cat" ? 6.6 : 5.4;
  const baseR = species === "cat" ? 3.5 : 4.2;
  let px = baseX;
  let py = baseY;
  let ang = species === "cat" ? -2.28 : -2.35;
  const pts = [{ x: px, y: py }];

  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const wave = Math.sin(phase * (isHappy ? 1.85 : 1.0) - i * 0.56) * (0.20 + 0.14 * t) * energy;
    const curl = species === "cat" ? 0.22 * t : 0.08 * t;
    ang += wave + curl;
    px += Math.cos(ang) * segLen;
    py += Math.sin(ang) * segLen;
    pts.push({ x: px, y: py });
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = (baseR - i * 0.15) * 2 + 2.8;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const isTip = i === pts.length - 2;
    let col = p.fur;
    if (species === "dog" && isTip) col = p.cream;
    if (species === "cat" && i % 2 === 1) col = p.stripe;
    ctx.strokeStyle = col;
    ctx.lineWidth = (baseR - i * 0.15) * 2;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackPopcornView(ctx, s, p, tSec, species) {
  const breath = Math.sin(s.breathPhase) * 1.1;
  const chew = Math.floor(tSec * 2.2) % 3;

  // Striped popcorn bucket beside right paw
  const bx = 22;
  const by = -1;
  ctx.save();
  ctx.fillStyle = "#d94d48";
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bx - 10, by - 18);
  ctx.lineTo(bx + 10, by - 18);
  ctx.lineTo(bx + 8, by + 1);
  ctx.lineTo(bx - 8, by + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff8e8";
  for (const sx of [-6, -1, 4]) {
    ctx.fillRect(bx + sx, by - 17, 3, 17);
  }
  for (const [px, py, r] of [[-6, -19, 3.8], [-1, -22, 4.4], [5, -20, 3.8], [1, -18, 3.6], [-4, -17, 3.2]]) {
    ctx.fillStyle = "#ffe896";
    ctx.beginPath();
    ctx.arc(bx + px, by + py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }
  ctx.restore();

  // Swaying tail peeking out left
  drawMultiSegmentTail(ctx, species, p, -10, -8, tSec * 2.1, 0.72, false);

  // Back torso
  ctx.save();
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -16 - breath * 0.3, 17, 15.5 + breath * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const dy of [-21, -15, -9]) {
      ctx.beginPath();
      ctx.ellipse(0, dy, 8.5, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Right arm scooping popcorn
  let pawX = 15;
  let pawY = -12;
  if (chew === 1) {
    pawX = bx - 1;
    pawY = by - 20;
  } else if (chew === 2) {
    pawX = 11;
    pawY = -36;
  }
  drawCapsule(ctx, 11, -20, pawX, pawY, 4.2, species === "dog" ? p.cream : p.fur, p.outline, 1.4);
  if (chew === 2) {
    ctx.fillStyle = "#ffe896";
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(pawX, pawY - 4, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head (back view)
  const headY = -39 - breath * 0.4;
  if (species === "dog") {
    for (const side of [-1, 1]) {
      ctx.fillStyle = p.ear;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(side * 17, headY + 2.5, 6.2, 10.5, side * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = p.fur;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * 16, headY - 5);
      ctx.lineTo(side * 18, headY - 21);
      ctx.lineTo(side * 5, headY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, headY, 18.5, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const dy of [-8, -2, 4]) {
      ctx.beginPath();
      ctx.ellipse(0, headY + dy, 6.5, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Collar peeking from back
  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.3;
  ctx.fillRect(-11, -28, 22, 5);
  ctx.strokeRect(-11, -28, 22, 5);
  ctx.restore();
}

function drawSkeleton(ctx, s, nowMs) {
  const species = s.profile?.pet_type === "cat" ? "cat" : "dog";
  const p = PALETTES[species];
  const tSec = nowMs * 0.001;
  const st = s.state;

  if (st === "couch") {
    drawBackPopcornView(ctx, s, p, tSec, species);
    return;
  }

  const isMoving = st === "walk" || st === "chase" || st === "fetch" || st === "carry" || st === "spin";
  const isFast = st === "chase" || st === "fetch" || s.isZooming || st === "spin";
  const isHappy = st === "happy" || st === "music" || isFast;
  const isFlop = st === "flop";
  const isEatOrDrink = st === "eat" || st === "drink";
  const isTyping = st === "copy";
  const isKnocking = st === "knock";
  const isCatKnead = species === "cat" && (st === "happy" || s.mood === "cozy");

  const breath = Math.sin(s.breathPhase);
  const stridePhase = s.walkPhase;

  // Compact cozy proportions (in pixel-buffer units)
  let torsoX = 0;
  let torsoY = (species === "cat" ? -21 : -22) - breath * 0.9;
  let torsoRx = species === "cat" ? 19 : 20;
  let torsoRy = species === "cat" ? 12 : 13 + breath * 0.35;
  let torsoTilt = 0;

  if (isMoving) {
    torsoY = -23 + Math.abs(Math.sin(stridePhase)) * (isFast ? -3.0 : -1.6);
    torsoTilt = Math.sin(stridePhase) * (isFast ? 0.065 : 0.032);
  } else if (isEatOrDrink) {
    torsoY = -19 + Math.sin(tSec * 9) * 0.9;
    torsoTilt = 0.24;
  } else if (isFlop) {
    torsoY = -11;
    torsoRx = 22;
    torsoRy = 10.5;
    torsoTilt = -0.09;
  } else if (st === "music") {
    torsoY = -22 + Math.abs(Math.sin(s.vibePhase)) * -3.2;
    torsoTilt = Math.sin(s.vibePhase) * 0.085;
  }

  const hipBackX = torsoX - 12.5;
  const hipBackY = torsoY + 3.5;
  const shFrontX = torsoX + 11.5;
  const shFrontY = torsoY + 4.0;

  const strideAmp = isFast ? 13.5 : 9.0;
  const liftAmp = isFast ? 9.0 : 5.5;

  function strideFoot(baseX, phaseOffset) {
    if (!isMoving) {
      if (isFlop) return { x: baseX + 6, y: -2 };
      return { x: baseX, y: -1 };
    }
    const ph = stridePhase + phaseOffset;
    return {
      x: baseX + Math.cos(ph) * strideAmp,
      y: -1 - Math.max(0, Math.sin(ph)) * liftAmp,
    };
  }

  const fBL = strideFoot(hipBackX - 1.5, Math.PI);
  const fFL = strideFoot(shFrontX - 1.5, 0);
  const fBR = strideFoot(hipBackX + 1.5, 0);
  const fFR = strideFoot(shFrontX + 2.5, Math.PI);

  // Species & action limb overrides!
  if (isTyping) {
    fFR.x = 22;
    fFR.y = -12 + Math.sin(tSec * 16) * 3.2;
    fFL.x = 18;
    fFL.y = -10 + Math.cos(tSec * 16) * 2.8;
  } else if (isKnocking) {
    const tap = Math.sin(tSec * 13);
    fFR.x = 26 + tap * 3.8;
    fFR.y = -30 - Math.abs(tap) * 3.8;
  } else if (isCatKnead) {
    // Authentic happy cat "making biscuits" kneading paws!
    fFR.y = -2 - Math.max(0, Math.sin(tSec * 7.5)) * 6;
    fFL.y = -2 - Math.max(0, Math.sin(tSec * 7.5 + Math.PI)) * 6;
  } else if (st === "happy" && species === "dog") {
    // Eager dog happy front paw bounce!
    fFR.x = shFrontX + 8;
    fFR.y = -11 + Math.sin(tSec * 10) * 3.5;
  }

  // 1. Far-side legs (depth-shaded)
  drawLeg2Bone(ctx, hipBackX - 2, hipBackY, fBL.x, fBL.y, 10.5, 10.5, -1, 3.8, p.furFar, p.furFar, p.outline);
  drawLeg2Bone(ctx, shFrontX - 2, shFrontY, fFL.x, fFL.y, 10.0, 10.5, 1, 3.7, p.furFar, p.furFar, p.outline);

  // 2. Multi-segment swaying tail
  const tailEnergy = isHappy ? 1.55 : isMoving ? 1.25 : 0.72;
  const tailPhase = st === "music" ? s.vibePhase : tSec * (isFast ? 6.5 : species === "cat" ? 2.4 : 3.8);
  drawMultiSegmentTail(ctx, species, p, torsoX - torsoRx + 3, torsoY - 2, tailPhase, tailEnergy, isHappy);

  // 3. Breathing torso
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoTilt);
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, torsoRx, torsoRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back highlight + cream belly fluff
  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-1, -torsoRy * 0.50, torsoRx * 0.62, torsoRy * 0.28, -0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = p.cream;
  ctx.beginPath();
  ctx.ellipse(5, torsoRy * 0.44, torsoRx * 0.52, torsoRy * 0.44, 0.1, 0, Math.PI * 2);
  ctx.fill();

  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const sx of [-10, -4, 3]) {
      ctx.beginPath();
      ctx.ellipse(sx, -4, 2.0, 5.2, 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Near-side legs + seamless fur joint caps
  const pawCol = species === "dog" ? p.cream : p.fur;
  drawLeg2Bone(ctx, hipBackX + 1.5, hipBackY, fBR.x, fBR.y, 10.5, 10.5, -1, 4.2, p.fur, pawCol, p.outline);
  drawLeg2Bone(ctx, shFrontX + 1.5, shFrontY, fFR.x, fFR.y, 10.5, 11.0, 1, 4.0, p.fur, pawCol, p.outline);
  ctx.fillStyle = p.fur;
  ctx.beginPath();
  ctx.ellipse(hipBackX + 1.5, hipBackY - 0.5, 6.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(shFrontX + 1.5, shFrontY - 0.5, 5.8, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Collar + swaying golden bell
  const colX = torsoX + 13.5;
  const colY = torsoY - 7;
  ctx.save();
  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(colX, colY, 8.2, 4.0, 0.30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const bellSwing = Math.sin(tSec * (isMoving ? 10 : 3)) * 1.6;
  ctx.fillStyle = p.bell;
  ctx.beginPath();
  ctx.arc(colX + 6 + bellSwing * 0.35, colY + 5.8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffbe6";
  ctx.fillRect(Math.round(colX + 5), Math.round(colY + 4), 1.5, 1.5);
  ctx.restore();

  // 6. Articulated Expressive Head
  let headX = torsoX + 16;
  let headY = torsoY - 19 - breath * 0.6;
  let headTilt = Math.sin(tSec * 1.4) * 0.03;

  if (isEatOrDrink) {
    headX = torsoX + 23;
    headY = torsoY + 8 + Math.abs(Math.sin(tSec * 9.5)) * 3.8;
    headTilt = 0.54;
  } else if (isTyping) {
    headY = torsoY - 15 + Math.sin(tSec * 10) * 1.1;
    headTilt = 0.22;
  } else if (st === "music") {
    headTilt = Math.sin(s.vibePhase) * 0.14;
    headY = torsoY - 18 + Math.abs(Math.sin(s.vibePhase)) * -2;
  } else if (isFlop) {
    headX = torsoX + 19;
    headY = torsoY - 7;
    headTilt = 0.32;
  } else if (st === "happy") {
    headTilt = Math.sin(tSec * 6.5) * 0.08;
  }

  const earBounce = isMoving ? Math.sin(stridePhase * 2) * 0.20 : Math.sin(tSec * 2) * 0.04;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headTilt);

  // Far pointed ear for cat
  if (species === "cat") {
    ctx.save();
    ctx.translate(6.5, -11);
    ctx.rotate(0.24 - earBounce * 0.6);
    ctx.fillStyle = p.furDark;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.5, 4);
    ctx.lineTo(1.5, -12);
    ctx.lineTo(7, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Head main shape
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17.5, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crown highlight
  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-1.5, -7.8, 9.5, 4.4, -0.1, 0, Math.PI * 2);
  ctx.fill();

  if (species === "dog") {
    // Cozy puppy tuft
    ctx.fillStyle = p.fur;
    ctx.beginPath();
    ctx.ellipse(-1, -13.5, 4.5, 2.8, -0.12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic tabby forehead M-stripes
    ctx.fillStyle = p.stripe;
    for (const sx of [-4.5, 0, 4.5]) {
      ctx.fillRect(sx - 1, -12.8, 2, sx === 0 ? 6.5 : 4.5);
    }
  }

  // Soft cream muzzle
  ctx.fillStyle = p.cream;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(10, 4.6, species === "dog" ? 8.5 : 6.4, species === "dog" ? 6.2 : 4.8, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Near ear (bouncy!)
  if (species === "dog") {
    ctx.save();
    ctx.translate(-9.5, -2.5);
    ctx.rotate(0.28 + earBounce);
    ctx.fillStyle = p.ear;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-1, 8.5, 6.8, 12.2, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(-7.5, -11);
    ctx.rotate(-0.20 + earBounce);
    ctx.fillStyle = p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6.5, 4.5);
    ctx.lineTo(-1, -12.5);
    ctx.lineTo(6.5, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.earInner;
    ctx.beginPath();
    ctx.moveTo(-4, 2.8);
    ctx.lineTo(-0.5, -8);
    ctx.lineTo(4, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Blush
  ctx.fillStyle = p.blush;
  ctx.beginPath();
  ctx.ellipse(2, 5.2, 3.8, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dog soft expressive eyebrows
  if (species === "dog" && p.brow) {
    ctx.strokeStyle = p.brow;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-1, -7.2);
    ctx.lineTo(3.5, isHappy ? -8.5 : -7.5);
    ctx.moveTo(9, -7.0);
    ctx.lineTo(13, isHappy ? -8.0 : -6.8);
    ctx.stroke();
  }

  // Smooth cursor-tracking pupils
  const lookDx = Math.max(-1.4, Math.min(1.4, ((s.cursorX - s.x) * s.facing) * 0.006));
  const lookDy = Math.max(-1.2, Math.min(1.2, (s.cursorY - (s.y - 68)) * 0.006));

  // Eyes (glossy tracking, blink / cat slow-blink, or happy arcs!)
  const catSlowBlink = species === "cat" && s.mood === "cozy" && Math.sin(tSec * 0.8) > 0.92;
  for (const [ex, ey] of [[1.5, -2.0], [11.2, -1.4]]) {
    if (s.blinking || isEatOrDrink || catSlowBlink) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 2.8, ey + 0.8);
      ctx.lineTo(ex + 2.8, ey + 0.8);
      ctx.stroke();
    } else if (st === "happy" || st === "music" || isFlop) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 1.8, 3.0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.outline;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 3.4, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.eyeIris;
      ctx.beginPath();
      ctx.ellipse(ex + lookDx * 0.5, ey + lookDy * 0.5 + 0.6, 2.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#180e0a";
      ctx.beginPath();
      ctx.arc(ex + lookDx, ey + lookDy, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf6";
      ctx.fillRect(Math.round(ex - 1.6), Math.round(ey - 2.2), 1.6, 1.6);
      ctx.fillRect(Math.round(ex + 0.8), Math.round(ey + 0.6), 1.0, 1.0);
    }
  }

  // Cute wet nose
  ctx.fillStyle = p.nose;
  ctx.beginPath();
  ctx.ellipse(14.5, 2.6, species === "dog" ? 2.9 : 2.1, species === "dog" ? 2.1 : 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillRect(13, 1.3, 1.5, 1.1);

  // Expressive mouth & panting pink tongue
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  if (isHappy && !isEatOrDrink) {
    const pant = Math.sin(tSec * 12) * 0.9;
    ctx.beginPath();
    ctx.arc(11.8, 5.8, 2.8, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = p.tongue;
    ctx.beginPath();
    ctx.ellipse(12.2, 8.8 + pant * 0.4, 2.5, 3.3, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(9.2, 6.4);
    ctx.quadraticCurveTo(11.8, 8.6, 14.2, 6.4);
    ctx.stroke();
  }

  // Delicate cat whiskers
  if (species === "cat") {
    ctx.strokeStyle = "rgba(255, 252, 246, 0.88)";
    ctx.lineWidth = 0.9;
    for (const wy of [2.6, 4.9, 7.2]) {
      ctx.beginPath();
      ctx.moveTo(14.5, wy);
      ctx.lineTo(23.5, wy + (wy - 4.9) * 0.45);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawArticulatedPet(ctx, s, nowMs) {
  ensureBuffer();
  if (!bufCtx) {
    // Headless fallback
    drawSkeleton(ctx, s, nowMs);
    return;
  }

  bufCtx.clearRect(0, 0, BUF_W, BUF_H);
  bufCtx.save();
  bufCtx.translate(FOOT_X, FOOT_Y);
  drawSkeleton(bufCtx, s, nowMs);
  bufCtx.restore();

  // Blit with crisp nearest-neighbor scaling so EVERY moving joint is authentic pixel art!
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const dw = Math.round(BUF_W * PIXEL_SCALE);
  const dh = Math.round(BUF_H * PIXEL_SCALE);
  const dx = Math.round(-FOOT_X * PIXEL_SCALE);
  const dy = Math.round(-FOOT_Y * PIXEL_SCALE);
  ctx.drawImage(bufCanvas, 0, 0, BUF_W, BUF_H, dx, dy, dw, dh);
  ctx.restore();
}
