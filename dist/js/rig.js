/**
 * Cozy Companion Live 30 fps Multi-Joint Skeletal Rig (Pure Canvas 2D, Zero Dependencies).
 *
 * Draws both Golden Pup ("dog") and Tabby Cat ("cat") as genuinely articulated, living characters:
 *  - 4 independent 2-bone legs (FL, FR, BL, BR) stepping along real parabolic foot arcs
 *  - Far-side vs near-side depth shading
 *  - Multi-segment swaying tail reacting to mood, walk speed & music beat
 *  - Breathing torso with chest fluff, collar & swaying golden bell
 *  - Nodding head, springy ears (floppy dog / pointed cat), blinking eyelids & cursor-tracking pupils
 *  - State-specific live limb acting: typing on mini laptop, knocking glass, dipping to eat/drink,
 *    eating popcorn on the couch, belly flop, tail chase, morning stretch-bow, and boop!
 *
 * Local rig coordinates:
 *   Origin (0, 0) = center of feet on the ground line.
 *   Character naturally faces RIGHT (+X). Caller flips X when facing left.
 */

const PALETTES = {
  dog: {
    outline: "#301b12",
    fur: "#e6b462",
    furLight: "#f6d48a",
    furDark: "#c68d3e",
    furFar: "#b67e34",
    cream: "#fff3da",
    ear: "#b87a40",
    earDark: "#8c5628",
    earInner: "#d49a64",
    nose: "#3a2218",
    blush: "rgba(244, 146, 142, 0.45)",
    tongue: "#ee6e7e",
    collar: "#d94e4a",
    bell: "#ffd45e",
    stripe: null,
    eyeIris: "#563220",
  },
  cat: {
    outline: "#301b12",
    fur: "#eb9446",
    furLight: "#f9ba76",
    furDark: "#c86f28",
    furFar: "#b36020",
    cream: "#fff4e0",
    ear: "#eb9446",
    earDark: "#c86f28",
    earInner: "#f4a8b0",
    nose: "#e07e86",
    blush: "rgba(244, 138, 146, 0.42)",
    tongue: "#ee7a86",
    collar: "#4a96d6",
    bell: "#ffd45e",
    stripe: "#b3581e",
    eyeIris: "#98a842",
  },
};

function drawCapsule(ctx, x0, y0, x1, y1, r, fill, stroke, lw = 2.4) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (stroke) {
    ctx.strokeStyle = stroke;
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
  // Simple analytic 2-bone IK solver so knees/elbows bend naturally!
  const dx = footX - hx;
  const dy = footY - hy;
  const dist = Math.max(4, Math.min(upperLen + lowerLen - 0.5, Math.hypot(dx, dy)));
  const baseAng = Math.atan2(dy, dx);
  const cosA = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist);
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const kneeAng = baseAng + bendDir * a;
  const kx = hx + Math.cos(kneeAng) * upperLen;
  const ky = hy + Math.sin(kneeAng) * upperLen;

  // Outline pass
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = outline;
  ctx.lineWidth = radius * 2 + 4.8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Fill pass
  ctx.strokeStyle = fill;
  ctx.lineWidth = radius * 2;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Cute rounded paw at foot
  ctx.fillStyle = pawFill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(footX + 3, footY + 1, radius + 3.2, radius * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMultiSegmentTail(ctx, species, p, baseX, baseY, phase, energy = 1, isHappy = false) {
  const segs = species === "cat" ? 6 : 4;
  const segLen = species === "cat" ? 10.5 : 8.5;
  const baseR = species === "cat" ? 5.6 : 6.4;
  let px = baseX;
  let py = baseY;
  let ang = species === "cat" ? -2.25 : -2.35; // pointing up-left behind body
  const pts = [{ x: px, y: py }];

  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const wave = Math.sin(phase * (isHappy ? 1.8 : 1.0) - i * 0.58) * (0.22 + 0.14 * t) * energy;
    const curl = species === "cat" ? 0.18 * t : 0.08 * t;
    ang += wave + curl;
    px += Math.cos(ang) * segLen;
    py += Math.sin(ang) * segLen;
    pts.push({ x: px, y: py });
  }

  // Outline pass
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = (baseR - i * 0.25) * 2 + 4.8;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  // Fill pass + cream tip or tabby stripes
  for (let i = 0; i < pts.length - 1; i++) {
    const isTip = i === pts.length - 2;
    let col = p.fur;
    if (species === "dog" && isTip) col = p.cream;
    if (species === "cat" && i % 2 === 1) col = p.stripe;
    ctx.strokeStyle = col;
    ctx.lineWidth = (baseR - i * 0.25) * 2;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackPopcornView(ctx, s, p, tSec, species) {
  // Cozy back view on the couch watching a movie/YouTube with a striped popcorn bucket!
  const breath = Math.sin(s.breathPhase) * 1.6;
  const chew = Math.floor(tSec * 2.2) % 3; // 0=rest, 1=dip into bucket, 2=lift kernel to mouth

  // Striped popcorn bucket beside right paw
  const bx = 36;
  const by = -2;
  ctx.save();
  ctx.fillStyle = "#d94e4a";
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(bx - 16, by - 28);
  ctx.lineTo(bx + 16, by - 28);
  ctx.lineTo(bx + 12, by + 2);
  ctx.lineTo(bx - 12, by + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cream stripes
  ctx.fillStyle = "#fff8e8";
  for (const sx of [-9, -1, 7]) {
    ctx.fillRect(bx + sx, by - 26, 4.5, 26);
  }
  // Fluffy popcorn mound
  for (const [px, py, r] of [[-10, -30, 6], [-2, -34, 7], [8, -31, 6.2], [2, -28, 5.8], [-6, -27, 5.2]]) {
    ctx.fillStyle = "#ffe896";
    ctx.beginPath();
    ctx.arc(bx + px, by + py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();

  // Swaying tail peeking out left
  drawMultiSegmentTail(ctx, species, p, -16, -12, tSec * 2.2, 0.7, false);

  // Seated rounded back torso
  ctx.save();
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, -26 - breath * 0.4, 27, 25 + breath * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const dy of [-34, -24, -14]) {
      ctx.beginPath();
      ctx.ellipse(0, dy, 13, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Right arm scooping popcorn
  let pawX = 24;
  let pawY = -18;
  if (chew === 1) {
    pawX = bx - 2;
    pawY = by - 31;
  } else if (chew === 2) {
    pawX = 18;
    pawY = -58;
  }
  drawCapsule(ctx, 18, -32, pawX, pawY, 6.8, species === "dog" ? p.cream : p.fur, p.outline, 2.2);
  if (chew === 2) {
    ctx.fillStyle = "#ffe896";
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pawX, pawY - 6, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head (back view)
  const headY = -62 - breath * 0.6;
  // Ears
  if (species === "dog") {
    for (const side of [-1, 1]) {
      ctx.fillStyle = p.ear;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(side * 27, headY + 4, 10, 17, side * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = p.fur;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(side * 26, headY - 8);
      ctx.lineTo(side * 29, headY - 34);
      ctx.lineTo(side * 8, headY - 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, headY, 29, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const dy of [-12, -2, 7]) {
      ctx.beginPath();
      ctx.ellipse(0, headY + dy, 10, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Collar peeking from back
  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-18, -44, 36, 8, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawArticulatedPet(ctx, s, nowMs) {
  const species = s.profile?.pet_type === "cat" ? "cat" : "dog";
  const p = PALETTES[species];
  const tSec = nowMs * 0.001;
  const st = s.state;

  // Back view with popcorn bucket on the couch!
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

  const breath = Math.sin(s.breathPhase);
  const stridePhase = s.walkPhase;

  // Torso geometry
  let torsoX = 0;
  let torsoY = -36 - breath * 1.4;
  let torsoRx = 31;
  let torsoRy = 20 + breath * 0.6;
  let torsoTilt = 0;

  if (isMoving) {
    torsoY = -38 + Math.abs(Math.sin(stridePhase)) * (isFast ? -4.5 : -2.5);
    torsoTilt = Math.sin(stridePhase) * (isFast ? 0.06 : 0.03);
  } else if (isEatOrDrink) {
    torsoY = -32 + Math.sin(tSec * 9) * 1.5;
    torsoTilt = 0.22;
  } else if (isFlop) {
    torsoY = -18;
    torsoRx = 35;
    torsoRy = 17;
    torsoTilt = -0.1;
  } else if (st === "music") {
    torsoY = -37 + Math.abs(Math.sin(s.vibePhase)) * -5;
    torsoTilt = Math.sin(s.vibePhase) * 0.08;
  }

  // Compute 4 independent 2-bone leg foot targets (parabolic lift during stride!)
  const hipBackX = torsoX - 20;
  const hipBackY = torsoY + 6;
  const shFrontX = torsoX + 18;
  const shFrontY = torsoY + 7;

  const strideAmp = isFast ? 21 : 14;
  const liftAmp = isFast ? 14 : 9;

  function strideFoot(baseX, phaseOffset) {
    if (!isMoving) {
      if (isFlop) return { x: baseX + 10, y: -4 };
      return { x: baseX, y: -2 };
    }
    const ph = stridePhase + phaseOffset;
    const fx = baseX + Math.cos(ph) * strideAmp;
    const fy = -2 - Math.max(0, Math.sin(ph)) * liftAmp;
    return { x: fx, y: fy };
  }

  // Diagonal quadruped gait phase offsets: (FL, BR) paired opposite (FR, BL)
  const fBL = strideFoot(hipBackX - 2, Math.PI);
  const fFL = strideFoot(shFrontX - 2, 0);
  const fBR = strideFoot(hipBackX + 2, 0);
  const fFR = strideFoot(shFrontX + 4, Math.PI);

  // Expressive action overrides for near front paw (FR)!
  if (isTyping) {
    const tap = Math.sin(tSec * 16) * 5;
    fFR.x = 34;
    fFR.y = -20 + tap;
  } else if (isKnocking) {
    const tap = Math.sin(tSec * 13);
    fFR.x = 40 + tap * 6;
    fFR.y = -48 - Math.abs(tap) * 6;
  } else if (st === "happy") {
    fFR.x = shFrontX + 12;
    fFR.y = -18 + Math.sin(tSec * 10) * 6;
  }

  // 1. Far-side legs behind body (depth shading)
  drawLeg2Bone(ctx, hipBackX - 3, hipBackY, fBL.x, fBL.y, 17, 17, -1, 6.2, p.furFar, p.furFar, p.outline);
  drawLeg2Bone(ctx, shFrontX - 3, shFrontY, fFL.x, fFL.y, 16, 17, 1, 6.0, p.furFar, p.furFar, p.outline);

  // 2. Multi-segment swaying tail
  const tailEnergy = isHappy ? 1.55 : isMoving ? 1.25 : 0.72;
  const tailPhase = st === "music" ? s.vibePhase : tSec * (isFast ? 6.5 : 3.2);
  drawMultiSegmentTail(ctx, species, p, torsoX - torsoRx + 5, torsoY - 4, tailPhase, tailEnergy, isHappy);

  // 3. Breathing torso
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoTilt);
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, torsoRx, torsoRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm soft highlight along back
  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-2, -torsoRy * 0.52, torsoRx * 0.62, torsoRy * 0.28, -0.04, 0, Math.PI * 2);
  ctx.fill();

  // Cream belly fluff
  ctx.fillStyle = p.cream;
  ctx.beginPath();
  ctx.ellipse(8, torsoRy * 0.44, torsoRx * 0.52, torsoRy * 0.44, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Tabby flank stripes for cat
  if (species === "cat") {
    ctx.fillStyle = p.stripe;
    for (const sx of [-16, -6, 4]) {
      ctx.beginPath();
      ctx.ellipse(sx, -6, 3.2, 8.5, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Near-side legs in front of body
  const pawCol = species === "dog" ? p.cream : p.fur;
  drawLeg2Bone(ctx, hipBackX + 2, hipBackY, fBR.x, fBR.y, 17, 17, -1, 6.8, p.fur, pawCol, p.outline);
  drawLeg2Bone(ctx, shFrontX + 2, shFrontY, fFR.x, fFR.y, 17, 18, 1, 6.6, p.fur, pawCol, p.outline);
  // Seamless fur caps at hip & shoulder so legs flow organically out of the torso
  ctx.fillStyle = p.fur;
  ctx.beginPath();
  ctx.ellipse(hipBackX + 2, hipBackY - 1, 9.5, 8.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(shFrontX + 2, shFrontY - 1, 9.2, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Collar + swaying golden bell
  const colX = torsoX + 22;
  const colY = torsoY - 11;
  ctx.save();
  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(colX, colY, 13, 6.5, 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const bellSwing = Math.sin(tSec * (isMoving ? 10 : 3)) * 2.5;
  ctx.fillStyle = p.bell;
  ctx.beginPath();
  ctx.arc(colX + 9 + bellSwing * 0.4, colY + 9, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffbe6";
  ctx.fillRect(colX + 7, colY + 6, 2.2, 2.2);
  ctx.restore();

  // 6. Articulated Expressive Head
  let headX = torsoX + 26;
  let headY = torsoY - 29 - breath * 0.9;
  let headTilt = Math.sin(tSec * 1.4) * 0.03;

  if (isEatOrDrink) {
    headX = torsoX + 37;
    headY = torsoY + 12 + Math.abs(Math.sin(tSec * 9.5)) * 6;
    headTilt = 0.56;
  } else if (isTyping) {
    headY = torsoY - 23 + Math.sin(tSec * 10) * 1.8;
    headTilt = 0.22;
  } else if (isKnocking) {
    headY = torsoY - 30;
    headTilt = 0.08;
  } else if (st === "music") {
    headTilt = Math.sin(s.vibePhase) * 0.14;
    headY = torsoY - 28 + Math.abs(Math.sin(s.vibePhase)) * -3;
  } else if (isFlop) {
    headX = torsoX + 30;
    headY = torsoY - 12;
    headTilt = 0.32;
  } else if (st === "happy") {
    headTilt = Math.sin(tSec * 6.5) * 0.08;
  }

  // Smooth ear bounce
  const earBounce = isMoving ? Math.sin(stridePhase * 2) * 0.18 : Math.sin(tSec * 2) * 0.04;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headTilt);

  // Far ear behind head
  if (species === "cat") {
    ctx.save();
    ctx.translate(10, -18);
    ctx.rotate(0.24 - earBounce * 0.6);
    ctx.fillStyle = p.furDark;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-9, 6);
    ctx.lineTo(2, -19);
    ctx.lineTo(11, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Head main skull
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft crown highlight
  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-2, -12, 14, 7, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Dog fluffy crown tuft / Cat tabby forehead stripes
  if (species === "dog") {
    ctx.fillStyle = p.fur;
    ctx.beginPath();
    ctx.ellipse(-2, -21, 7, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = p.stripe;
    for (const sx of [-7, 0, 7]) {
      ctx.fillRect(sx - 1.5, -20, 3, sx === 0 ? 10 : 7);
    }
  }

  // Soft cream muzzle protruding forward (+X)
  ctx.fillStyle = p.cream;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(15, 7, species === "dog" ? 13 : 9.5, species === "dog" ? 9.5 : 7.5, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Near ear (bouncy!)
  if (species === "dog") {
    ctx.save();
    ctx.translate(-14, -4);
    ctx.rotate(0.28 + earBounce);
    ctx.fillStyle = p.ear;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-2, 13, 10.5, 19, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(-11, -17);
    ctx.rotate(-0.2 + earBounce);
    ctx.fillStyle = p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, 7);
    ctx.lineTo(-2, -19);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.earInner;
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(-1, -12);
    ctx.lineTo(6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Blush cheeks
  ctx.fillStyle = p.blush;
  ctx.beginPath();
  ctx.ellipse(3, 8, 5.8, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tracking pupil offset toward cursor!
  const lookDx = Math.max(-2.2, Math.min(2.2, ((s.cursorX - s.x) * s.facing) * 0.01));
  const lookDy = Math.max(-1.8, Math.min(1.8, (s.cursorY - (s.y - 68)) * 0.01));

  // Eyes (blink, happy arcs, or big glossy tracking eyes!)
  const eyePositions = [[2, -3], [17, -2]];
  for (const [ex, ey] of eyePositions) {
    if (s.blinking || isEatOrDrink) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 4.5, ey + 1);
      ctx.lineTo(ex + 4.5, ey + 1);
      ctx.stroke();
    } else if (st === "happy" || st === "music" || isFlop) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 2.5, 4.8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.outline;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 5.4, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Iris tint
      ctx.fillStyle = p.eyeIris;
      ctx.beginPath();
      ctx.ellipse(ex + lookDx * 0.6, ey + lookDy * 0.6 + 1, 3.4, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy pupil + 2 crisp catchlights
      ctx.fillStyle = "#180e0a";
      ctx.beginPath();
      ctx.arc(ex + lookDx, ey + lookDy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf6";
      ctx.beginPath();
      ctx.arc(ex - 1.8, ey - 2.4, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 1.8, ey + 1.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute wet nose
  ctx.fillStyle = p.nose;
  ctx.beginPath();
  ctx.ellipse(22, 4, species === "dog" ? 4.4 : 3.2, species === "dog" ? 3.2 : 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(20, 2, 2.2, 1.6);

  // Expressive mouth & panting happy tongue
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 2.0;
  ctx.lineCap = "round";
  if (isHappy && !isEatOrDrink) {
    const pant = Math.sin(tSec * 12) * 1.4;
    ctx.beginPath();
    ctx.arc(18, 9, 4.5, 0, Math.PI);
    ctx.stroke();
    // Cute wagging pink tongue
    ctx.fillStyle = p.tongue;
    ctx.beginPath();
    ctx.ellipse(19, 13.5 + pant * 0.5, 3.8, 5.0, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.quadraticCurveTo(18, 13.5, 22, 10);
    ctx.stroke();
  }

  // Delicate cat whiskers
  if (species === "cat") {
    ctx.strokeStyle = "rgba(255, 252, 246, 0.85)";
    ctx.lineWidth = 1.3;
    for (const wy of [4, 7.5, 11]) {
      ctx.beginPath();
      ctx.moveTo(22, wy);
      ctx.lineTo(35, wy + (wy - 7.5) * 0.45);
      ctx.stroke();
    }
  }

  ctx.restore();
}
