/**
 * Cozy Companion Live 30 fps 24-Bit High-Resolution Pixel-Art Rig (Pure Canvas 2D, Zero Deps).
 *
 * Features:
 *  - High-res 136x112 24-bit RGBA offscreen pixel buffer blitted nearest-neighbor
 *    for crisp, rich hi-bit pixel art where ALL 4 legs, tail, ears, eyes, mouth,
 *    and acting paws genuinely move fluidly at 30 fps!
 *  - 8 handcrafted coat color palettes (4 dogs + 4 cats) with rich 4-tone fur shading,
 *    tabby stripes, calico patches, shiba urajiro markings, toe lines & glossy 2-highlight eyes.
 *  - Species-authentic behaviors: dog bouncy trot, wagging tongue & eyebrows;
 *    cat graceful prowl, forehead M-stripes, happy paw-kneading & calm slow-blink.
 */

const BUF_W = 136;
const BUF_H = 112;
const FOOT_X = 68;
const FOOT_Y = 102;
const PIXEL_SCALE = 1.38;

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

export const COAT_OPTIONS = {
  dog: ["golden", "cream", "cocoa", "shiba"],
  cat: ["tabby", "calico", "tuxedo", "lavender"],
};

export const COAT_PALETTES = {
  // --- DOG COATS ---
  golden: {
    label: "Golden Honey",
    outline: "#2e1a12",
    fur: "#e6b35e",
    furLight: "#f8dc9a",
    furRim: "#ffefc2",
    furDark: "#c08434",
    furFar: "#a96f28",
    cream: "#fff5e0",
    ear: "#b47438",
    earDark: "#824c20",
    nose: "#361f16",
    blush: "rgba(246, 144, 142, 0.50)",
    tongue: "#ef6c7e",
    collar: "#d94d48",
    bell: "#ffd55c",
    stripe: null,
    patchA: null,
    patchB: null,
    eyeIris: "#5d3520",
    brow: "#b47430",
    whiskers: null,
  },
  cream: {
    label: "Cream Cloud",
    outline: "#3b2c24",
    fur: "#f2e6d0",
    furLight: "#fcf6eb",
    furRim: "#ffffff",
    furDark: "#d8c4a6",
    furFar: "#c6b092",
    cream: "#fffcf6",
    ear: "#d4b48c",
    earDark: "#ae8c66",
    nose: "#6e4842",
    blush: "rgba(244, 162, 168, 0.52)",
    tongue: "#f28496",
    collar: "#68a888",
    bell: "#f4c85c",
    stripe: null,
    patchA: null,
    patchB: null,
    eyeIris: "#563b2a",
    brow: "#c8a882",
    whiskers: null,
  },
  cocoa: {
    label: "Cocoa Mocha",
    outline: "#22140e",
    fur: "#7a4e36",
    furLight: "#98684c",
    furRim: "#b68666",
    furDark: "#583422",
    furFar: "#482a1a",
    cream: "#e8ccb0",
    ear: "#4f2e1d",
    earDark: "#381e12",
    nose: "#261610",
    blush: "rgba(232, 128, 134, 0.44)",
    tongue: "#ec7284",
    collar: "#cc5674",
    bell: "#ffd664",
    stripe: null,
    patchA: null,
    patchB: null,
    eyeIris: "#8c5828",
    brow: "#d9ab80",
    whiskers: null,
  },
  shiba: {
    label: "Cinnamon Fox",
    outline: "#2c1810",
    fur: "#d97834",
    furLight: "#ee9852",
    furRim: "#fbbc7e",
    furDark: "#b05620",
    furFar: "#964618",
    cream: "#fff4df",
    ear: "#c66224",
    earDark: "#8e4014",
    nose: "#2a1812",
    blush: "rgba(246, 138, 130, 0.48)",
    tongue: "#ef6c7e",
    collar: "#3c5288",
    bell: "#ffd45c",
    stripe: null,
    patchA: null,
    patchB: null,
    eyeIris: "#4c2c1a",
    brow: "#fff0d0",
    whiskers: null,
  },

  // --- CAT COATS ---
  tabby: {
    label: "Ginger Tabby",
    outline: "#301b12",
    fur: "#ee9544",
    furLight: "#fbbd78",
    furRim: "#ffe0ad",
    furDark: "#c66c26",
    furFar: "#aa561a",
    cream: "#fff5e2",
    ear: "#ee9544",
    earDark: "#c26822",
    earInner: "#f5a8b0",
    nose: "#e07c86",
    blush: "rgba(244, 138, 146, 0.45)",
    tongue: "#ee7884",
    collar: "#4c96d8",
    bell: "#ffd55c",
    stripe: "#a84e18",
    patchA: null,
    patchB: null,
    eyeIris: "#8ea83e",
    brow: null,
    whiskers: "rgba(255, 252, 246, 0.90)",
  },
  calico: {
    label: "Cozy Calico",
    outline: "#2b1c16",
    fur: "#f8efe0",
    furLight: "#fffaf2",
    furRim: "#ffffff",
    furDark: "#dfd0bc",
    furFar: "#c8b8a2",
    cream: "#fffdf8",
    ear: "#e28d46",
    earDark: "#4a3228",
    earInner: "#f6acb4",
    nose: "#e48a92",
    blush: "rgba(246, 152, 160, 0.48)",
    tongue: "#ee7e8c",
    collar: "#4ba69c",
    bell: "#ffd55c",
    stripe: null,
    patchA: "#e28d46",
    patchB: "#423028",
    eyeIris: "#c89634",
    brow: null,
    whiskers: "rgba(255, 255, 255, 0.92)",
  },
  tuxedo: {
    label: "Midnight Tux",
    outline: "#12101a",
    fur: "#2e3144",
    furLight: "#444862",
    furRim: "#606684",
    furDark: "#202230",
    furFar: "#1a1c28",
    cream: "#f8f6f2",
    ear: "#2e3144",
    earDark: "#1c1e2a",
    earInner: "#e6a4b0",
    nose: "#e4909a",
    blush: "rgba(244, 150, 168, 0.40)",
    tongue: "#ee7c8e",
    collar: "#d94e52",
    bell: "#ffd664",
    stripe: null,
    patchA: null,
    patchB: null,
    eyeIris: "#e8be42",
    brow: null,
    whiskers: "rgba(248, 248, 252, 0.92)",
  },
  lavender: {
    label: "Dreamy Lilac",
    outline: "#2c2234",
    fur: "#b8a6cc",
    furLight: "#d2c4e2",
    furRim: "#ece4f4",
    furDark: "#9682ae",
    furFar: "#7e6b96",
    cream: "#faf6ff",
    ear: "#b8a6cc",
    earDark: "#8c78a4",
    earInner: "#f2b4c8",
    nose: "#dc8ca6",
    blush: "rgba(246, 158, 186, 0.46)",
    tongue: "#ec84a0",
    collar: "#d87a98",
    bell: "#ffe07a",
    stripe: "#7e6896",
    patchA: null,
    patchB: null,
    eyeIris: "#78c2b2",
    brow: null,
    whiskers: "rgba(255, 250, 255, 0.90)",
  },
};

export function resolveCoatPalette(profile) {
  const species = profile?.pet_type === "cat" ? "cat" : "dog";
  const allowed = COAT_OPTIONS[species];
  const coatKey = allowed.includes(profile?.coat) ? profile.coat : allowed[0];
  return { species, coatKey, palette: COAT_PALETTES[coatKey] };
}

function drawCapsule(ctx, x0, y0, x1, y1, r, fill, stroke, lw = 1.6) {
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
  ctx.lineWidth = radius * 2 + 3.2;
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

  // Rounded cozy paw + crisp toe ticks
  ctx.fillStyle = pawFill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(footX + 2.2, footY + 0.6, radius + 2.6, radius * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = outline;
  ctx.fillRect(Math.round(footX + 2), Math.round(footY + 1), 1, 2.2);
  ctx.fillRect(Math.round(footX + 4.4), Math.round(footY + 1), 1, 2.0);
  ctx.restore();
}

function drawMultiSegmentTail(ctx, species, p, baseX, baseY, phase, energy = 1, isHappy = false) {
  const segs = species === "cat" ? 6 : 4;
  const segLen = species === "cat" ? 8.2 : 6.4;
  const baseR = species === "cat" ? 6.2 : 5.0;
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

  // Medium-high fluff plume profile: fuller in middle, gently rounded tip
  function tailWidth(i) {
    if (species !== "cat") return baseR - i * 0.18;
    const u = i / Math.max(1, segs - 1);
    return baseR * (0.88 + Math.sin(u * Math.PI) * 0.30) - u * 0.7;
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = tailWidth(i) * 2 + 3.4;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const isTip = i === pts.length - 2;
    let col = p.fur;
    if ((species === "dog" || p.patchA) && isTip) col = p.patchB || p.cream;
    if (p.stripe && i % 2 === 1) col = p.stripe;
    if (p.patchA && i === 2) col = p.patchA;
    ctx.strokeStyle = col;
    ctx.lineWidth = tailWidth(i) * 2;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  // Soft warm highlight along the fluffy cat tail spine
  if (species === "cat") {
    ctx.strokeStyle = p.furRim;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(pts[0].x + 1.5, pts[0].y - 1.5);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.lineTo(pts[i].x + 1.5, pts[i].y - 1.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawBackPopcornView(ctx, s, p, tSec, species) {
  const breath = Math.sin(s.breathPhase) * 1.3;
  const chew = Math.floor(tSec * 2.2) % 3;

  // Striped popcorn bucket beside right paw
  const bx = 27;
  const by = -1;
  ctx.save();
  ctx.fillStyle = "#d94d48";
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx - 12, by - 22);
  ctx.lineTo(bx + 12, by - 22);
  ctx.lineTo(bx + 9.5, by + 1);
  ctx.lineTo(bx - 9.5, by + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff8e8";
  for (const sx of [-7.5, -1.5, 4.5]) {
    ctx.fillRect(bx + sx, by - 20.5, 3.5, 20);
  }
  for (const [px, py, r] of [[-7.5, -23, 4.6], [-1, -27, 5.2], [6, -24, 4.6], [1.5, -21, 4.2], [-4.5, -20.5, 3.8]]) {
    ctx.fillStyle = "#ffe896";
    ctx.beginPath();
    ctx.arc(bx + px, by + py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();

  drawMultiSegmentTail(ctx, species, p, -12, -10, tSec * 2.1, 0.72, false);

  // Back torso
  ctx.save();
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, -19 - breath * 0.4, 21, 19 + breath * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Calico patches or tabby stripes
  if (p.patchA) {
    ctx.fillStyle = p.patchA;
    ctx.beginPath();
    ctx.ellipse(-9, -22, 8, 9, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.patchB;
    ctx.beginPath();
    ctx.ellipse(10, -17, 7, 8, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.stripe) {
    ctx.fillStyle = p.stripe;
    for (const dy of [-25, -18, -11]) {
      ctx.beginPath();
      ctx.ellipse(0, dy, 10, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Right arm scooping popcorn
  let pawX = 18;
  let pawY = -14;
  if (chew === 1) {
    pawX = bx - 1;
    pawY = by - 25;
  } else if (chew === 2) {
    pawX = 14;
    pawY = -44;
  }
  drawCapsule(ctx, 13, -24, pawX, pawY, 5.2, species === "dog" ? p.cream : p.fur, p.outline, 1.7);
  if (chew === 2) {
    ctx.fillStyle = "#ffe896";
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(pawX, pawY - 4.8, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head (back view)
  const headY = -47 - breath * 0.5;
  if (species === "dog") {
    for (const side of [-1, 1]) {
      ctx.fillStyle = p.ear;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(side * 21, headY + 3, 7.6, 13, side * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = side === -1 && p.patchA ? p.patchA : side === 1 && p.patchB ? p.patchB : p.fur;
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(side * 19, headY - 6);
      ctx.lineTo(side * 22, headY - 26);
      ctx.lineTo(side * 6, headY - 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, headY, 22.5, 19.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.stripe) {
    ctx.fillStyle = p.stripe;
    for (const dy of [-10, -2, 5]) {
      ctx.beginPath();
      ctx.ellipse(0, headY + dy, 8, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-14, -34, 28, 6);
  ctx.strokeRect(-14, -34, 28, 6);
  ctx.restore();
}

function drawSkeleton(ctx, s, nowMs) {
  const { species, palette: p } = resolveCoatPalette(s.profile);
  const tSec = nowMs * 0.001;
  const st = s.state;

  if (st === "couch") {
    drawBackPopcornView(ctx, s, p, tSec, species);
    return;
  }

  const isClimb = st === "climb";
  const isPerch = st === "perch";
  const isPerchSleep = st === "perch_sleep";
  const isFreeze = st === "freeze";
  const isScared = st === "scared";
  const isDrag = st === "drag";
  const isDrop = st === "drop";
  const isMoving =
    st === "walk" ||
    st === "chase" ||
    st === "fetch" ||
    st === "carry" ||
    st === "spin";
  const isFast = st === "chase" || st === "fetch" || s.isZooming || st === "spin";
  const isHappy = st === "happy" || st === "music" || isFast;
  const isFlop = st === "flop";
  const isEatOrDrink = st === "eat" || st === "drink" || isPerchSleep;
  const isTyping = st === "copy";
  const isKnocking = st === "knock";
  const isCatKnead = species === "cat" && (st === "happy" || s.mood === "cozy");

  const breath = Math.sin(s.breathPhase);
  const stridePhase = s.walkPhase;
  const shiver = s.shiverAmp > 0.02 ? Math.sin(tSec * 46) * 2.2 * s.shiverAmp : 0;

  let torsoX = shiver;
  let torsoY = (species === "cat" ? -25.5 : -27) - breath * 1.1;
  let torsoRx = species === "cat" ? 25.5 : 24.5;
  let torsoRy = species === "cat" ? 16.8 : 15.8 + breath * 0.4;
  let torsoTilt = 0;

  if (isClimb) {
    torsoY = -31 + Math.sin(tSec * 12) * 1.8;
    torsoTilt = -0.32;
    torsoRx = 22.5;
    torsoRy = 14;
  } else if (isPerchSleep) {
    torsoY = -14.5 - breath * 0.9;
    torsoRx = 25.5;
    torsoRy = 13.0 + breath * 0.5;
    torsoTilt = 0.04;
  } else if (isFreeze) {
    torsoY = -17.5;
    torsoRx = 25.5;
    torsoRy = 12.6;
    torsoTilt = 0;
  } else if (isScared) {
    torsoY = -30 + Math.abs(Math.sin(tSec * 24)) * -3.0;
    torsoRx = 22.5;
    torsoRy = 16.5;
    torsoTilt = Math.sin(tSec * 36) * 0.09;
  } else if (isDrag) {
    torsoY = -28;
    torsoRx = 20.5;
    torsoRy = 16.5;
    torsoTilt = 0.14;
  } else if (isPerch) {
    const moodBounce = s.mood === "playful" ? Math.abs(Math.sin(tSec * 5.6)) * -2.2 : 0;
    torsoY = -18.5 + moodBounce - breath * 0.8;
    torsoRx = species === "cat" ? 24.5 : 25.5;
    torsoRy = 13.6;
    torsoTilt = Math.sin(tSec * 2.2) * (s.mood === "playful" ? 0.05 : 0.02);
  } else if (isDrop) {
    torsoY = -28;
    torsoTilt = 0.24;
  } else if (isMoving) {
    torsoY = -28 + Math.abs(Math.sin(stridePhase)) * (isFast ? -3.6 : -2.0);
    torsoTilt = Math.sin(stridePhase) * (isFast ? 0.065 : 0.032);
  } else if (isEatOrDrink) {
    torsoY = -23 + Math.sin(tSec * 9) * 1.1;
    torsoTilt = 0.24;
  } else if (isFlop) {
    torsoY = -13.5;
    torsoRx = 27;
    torsoRy = 12.8;
    torsoTilt = -0.09;
  } else if (st === "music") {
    torsoY = -27 + Math.abs(Math.sin(s.vibePhase)) * -3.8;
    torsoTilt = Math.sin(s.vibePhase) * 0.085;
  }

  const hipBackX = torsoX - 15;
  const hipBackY = torsoY + 4.4;
  const shFrontX = torsoX + 14;
  const shFrontY = torsoY + 5.0;

  const strideAmp = isFast ? 16.5 : 11.0;
  const liftAmp = isFast ? 11.0 : 6.8;

  function strideFoot(baseX, phaseOffset) {
    if (!isMoving) {
      if (isFlop) return { x: baseX + 7.5, y: -2.4 };
      return { x: baseX, y: -1.4 };
    }
    const ph = stridePhase + phaseOffset;
    return {
      x: baseX + Math.cos(ph) * strideAmp,
      y: -1.4 - Math.max(0, Math.sin(ph)) * liftAmp,
    };
  }

  const fBL = strideFoot(hipBackX - 2, Math.PI);
  const fFL = strideFoot(shFrontX - 2, 0);
  const fBR = strideFoot(hipBackX + 2, 0);
  const fFR = strideFoot(shFrontX + 3, Math.PI);

  if (isClimb) {
    fFR.x = shFrontX + 12;
    fFR.y = -32 + Math.sin(tSec * 14) * 3.5;
    fFL.x = shFrontX + 8;
    fFL.y = -28 + Math.cos(tSec * 14) * 3.5;
    fBR.x = hipBackX - 8;
    fBR.y = -2;
    fBL.x = hipBackX - 12;
    fBL.y = -6;
  } else if (isPerchSleep) {
    // Cozy tucked loaf paws on the tab bar
    fFR.x = shFrontX + 4;
    fFR.y = -1.2;
    fFL.x = shFrontX - 4;
    fFL.y = -1.4;
    fBR.x = hipBackX + 4;
    fBR.y = -1.4;
    fBL.x = hipBackX - 2;
    fBL.y = -1.4;
  } else if (isFreeze) {
    // Low gripping crouch
    fFR.x = shFrontX + 6;
    fFR.y = -1.0;
    fFL.x = shFrontX - 2;
    fFL.y = -1.0;
    fBR.x = hipBackX + 2;
    fBR.y = -1.0;
    fBL.x = hipBackX - 5;
    fBL.y = -1.0;
  } else if (isScared) {
    // Wide startled gripping/slipping paws!
    const jig = Math.sin(tSec * 36) * 2.5;
    fFR.x = shFrontX + 10 + jig;
    fFR.y = -6;
    fFL.x = shFrontX - 1 - jig;
    fFL.y = -1;
    fBR.x = hipBackX + 1 - jig;
    fBR.y = -1;
    fBL.x = hipBackX - 10 + jig;
    fBL.y = -6;
  } else if (isDrag) {
    // Adorable dangling pickup paws gently kicking in air!
    const kick = Math.sin(tSec * 10);
    fFR.x = shFrontX + 4 + kick * 3;
    fFR.y = 8.5 + Math.abs(kick) * 2.5;
    fFL.x = shFrontX - 2 - kick * 3;
    fFL.y = 9.0 + Math.abs(kick) * 2.0;
    fBR.x = hipBackX + 3 - kick * 3.5;
    fBR.y = 10.0 + Math.max(0, -kick) * 3.0;
    fBL.x = hipBackX - 4 + kick * 3.5;
    fBL.y = 9.5 + Math.max(0, kick) * 3.0;
  } else if (isPerch) {
    const swing = Math.sin(tSec * (s.mood === "playful" ? 6.4 : 2.8));
    // Front paws gently dangle over the window's top edge!
    fFR.x = shFrontX + 5 + swing * 2.5;
    fFR.y = 8.0 + Math.max(0, swing) * 2.2;
    fFL.x = shFrontX - 1 - swing * 2.5;
    fFL.y = 7.4 + Math.max(0, -swing) * 2.2;
    // Hind paws tucked comfortably on top of the ledge
    fBR.x = hipBackX + 3;
    fBR.y = -1.6;
    fBL.x = hipBackX - 2;
    fBL.y = -1.6;
  } else if (isDrop) {
    fFR.x = shFrontX + 13;
    fFR.y = -4;
    fFL.x = shFrontX + 8;
    fFL.y = -2;
    fBR.x = hipBackX - 10;
    fBR.y = -6;
    fBL.x = hipBackX - 13;
    fBL.y = -4;
  } else if (isTyping) {
    fFR.x = 27;
    fFR.y = -14 + Math.sin(tSec * 16) * 3.8;
    fFL.x = 22;
    fFL.y = -12 + Math.cos(tSec * 16) * 3.4;
  } else if (isKnocking) {
    const tap = Math.sin(tSec * 13);
    fFR.x = 32 + tap * 4.5;
    fFR.y = -36 - Math.abs(tap) * 4.6;
  } else if (isCatKnead) {
    fFR.y = -2.4 - Math.max(0, Math.sin(tSec * 7.5)) * 7;
    fFL.y = -2.4 - Math.max(0, Math.sin(tSec * 7.5 + Math.PI)) * 7;
  } else if (st === "happy" && species === "dog") {
    fFR.x = shFrontX + 9.5;
    fFR.y = -13 + Math.sin(tSec * 10) * 4.2;
  }

  // 1. Far-side legs (depth shaded, plush thicker legs for the fluffy cat!)
  const legFarR = species === "cat" ? 5.2 : 4.5;
  drawLeg2Bone(ctx, hipBackX - 2.4, hipBackY, fBL.x, fBL.y, 12.8, 12.8, -1, legFarR, p.furFar, p.furFar, p.outline);
  drawLeg2Bone(ctx, shFrontX - 2.4, shFrontY, fFL.x, fFL.y, 12.2, 12.8, 1, legFarR - 0.1, p.furFar, p.furFar, p.outline);

  // 2. Multi-segment swaying tail
  const tailEnergy = isScared ? 1.8 : isHappy || isClimb ? 1.55 : isPerchSleep ? 0.35 : isPerch ? (s.mood === "playful" ? 1.35 : 0.85) : isMoving ? 1.25 : 0.72;
  const tailPhase = st === "music" ? s.vibePhase : tSec * (isScared ? 12 : isFast || isClimb ? 6.5 : isPerchSleep ? 1.0 : species === "cat" ? 2.4 : 3.8);
  drawMultiSegmentTail(ctx, species, p, torsoX - torsoRx + 3.6, torsoY - 2.5, tailPhase, tailEnergy, isHappy);

  // 3. Breathing torso with 4-tone 24-bit fur shading + seamless medium-high layered fluff
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoTilt);
  if (species === "cat") {
    const fluffPuffs = [
      [-15.5, -2.5, 11.2, 10.6],
      [-6.0, 5.5, 10.0, 7.6],
      [6.5, 6.2, 10.5, 7.4],
      [-3.5, -6.5, 9.8, 6.6],
      [12.5, -3.0, 9.5, 9.6],
    ];
    // Pass 1: unified outer dark-brown outline (no internal seams!)
    ctx.fillStyle = p.outline;
    ctx.beginPath();
    ctx.ellipse(0, 0, torsoRx + 1.9, torsoRy + 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [fx, fy, rx, ry] of fluffPuffs) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx + 1.8, ry + 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pass 2: seamless solid fur fill
    ctx.fillStyle = p.fur;
    ctx.beginPath();
    ctx.ellipse(0, 0, torsoRx, torsoRy, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [fx, fy, rx, ry] of fluffPuffs) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lower fluffy belly scalloped cream fur
    ctx.fillStyle = p.cream;
    for (const [bx, by, brx, bry] of [[-4, 8.8, 7.2, 4.8], [5.5, 9.0, 8.4, 5.4], [13.5, 6.5, 7.0, 5.2]]) {
      ctx.beginPath();
      ctx.ellipse(bx, by, brx, bry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, torsoRx, torsoRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Warm upper highlight + bright top rim
  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-1.5, -torsoRy * 0.48, torsoRx * 0.68, torsoRy * 0.34, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.furRim;
  ctx.beginPath();
  ctx.ellipse(-3, -torsoRy * 0.64, torsoRx * 0.42, torsoRy * 0.16, -0.04, 0, Math.PI * 2);
  ctx.fill();

  // Soft cream belly / tuxedo bib
  ctx.fillStyle = p.cream;
  ctx.beginPath();
  ctx.ellipse(6.5, torsoRy * 0.46, torsoRx * 0.56, torsoRy * 0.46, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Calico patches or tabby flank stripes
  if (p.patchA) {
    ctx.fillStyle = p.patchA;
    ctx.beginPath();
    ctx.ellipse(-10, -4, 8.4, 6.8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.patchB;
    ctx.beginPath();
    ctx.ellipse(1.5, -7.2, 6.6, 5.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.stripe) {
    ctx.fillStyle = p.stripe;
    for (const sx of [-12, -4.5, 3.5]) {
      ctx.beginPath();
      ctx.ellipse(sx, -5, 2.5, 6.8, 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Near-side legs + seamless plush fur joint caps
  const pawCol = species === "dog" || s.profile?.coat === "tuxedo" ? p.cream : p.fur;
  const legNearR = species === "cat" ? 5.8 : 5.0;
  drawLeg2Bone(ctx, hipBackX + 1.8, hipBackY, fBR.x, fBR.y, 12.8, 12.8, -1, legNearR, p.fur, pawCol, p.outline);
  drawLeg2Bone(ctx, shFrontX + 1.8, shFrontY, fFR.x, fFR.y, 12.8, 13.4, 1, legNearR - 0.2, p.fur, pawCol, p.outline);
  ctx.fillStyle = p.fur;
  ctx.beginPath();
  ctx.ellipse(hipBackX + 1.8, hipBackY - 0.6, species === "cat" ? 9.4 : 7.6, species === "cat" ? 7.8 : 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(shFrontX + 1.8, shFrontY - 0.6, species === "cat" ? 8.6 : 7.0, species === "cat" ? 7.2 : 5.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4b. Cozy plush cream chest ruff (layered neck fluff for the cat!)
  if (species === "cat") {
    const rx = torsoX + 17.5;
    const ry = torsoY - 3.5;
    const ruffPuffs = [
      [rx - 3, ry + 1.5, 7.6, 6.2],
      [rx + 4.5, ry + 3.2, 7.4, 6.0],
      [rx + 9.2, ry - 0.5, 6.6, 5.4],
      [rx + 1.8, ry + 6.8, 6.2, 4.6],
    ];
    ctx.save();
    ctx.fillStyle = p.outline;
    for (const [cx, cy, a, b] of ruffPuffs) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, a + 1.6, b + 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.cream;
    for (const [cx, cy, a, b] of ruffPuffs) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, a, b, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Collar + swaying golden bell
  const colX = torsoX + 16.5;
  const colY = torsoY - 8.5;
  ctx.save();
  ctx.fillStyle = p.collar;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(colX, colY, 10.0, 4.8, 0.30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const bellSwing = Math.sin(tSec * (isMoving ? 10 : 3)) * 1.9;
  ctx.fillStyle = p.bell;
  ctx.beginPath();
  ctx.arc(colX + 7.2 + bellSwing * 0.38, colY + 7.0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffbe6";
  ctx.fillRect(Math.round(colX + 6), Math.round(colY + 5), 1.8, 1.8);
  ctx.restore();

  // 6. Articulated Expressive Head
  let headX = torsoX + 19.5;
  let headY = torsoY - 23 - breath * 0.7;
  let headTilt = Math.sin(tSec * 1.4) * 0.03;

  if (isEatOrDrink) {
    headX = torsoX + 28;
    headY = torsoY + 10 + Math.abs(Math.sin(tSec * 9.5)) * 4.5;
    headTilt = 0.54;
  } else if (isTyping) {
    headY = torsoY - 18 + Math.sin(tSec * 10) * 1.4;
    headTilt = 0.22;
  } else if (st === "music") {
    headTilt = Math.sin(s.vibePhase) * 0.14;
    headY = torsoY - 22 + Math.abs(Math.sin(s.vibePhase)) * -2.4;
  } else if (isFlop) {
    headX = torsoX + 23;
    headY = torsoY - 8.5;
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
    ctx.translate(8, -13.5);
    ctx.rotate(0.24 - earBounce * 0.6);
    ctx.fillStyle = p.patchB || p.furDark;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6.8, 4.8);
    ctx.lineTo(1.8, -14.8);
    ctx.lineTo(8.5, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Main head skull + 4-tone highlight (seamless chubby fluffy cheeks for the cat!)
  if (species === "cat") {
    const cheekTufts = [
      [-18.8, 4.5, 7.6, 6.2],
      [-16.2, 9.2, 6.6, 5.2],
      [18.2, 5.5, 6.8, 5.6],
      [-1.0, -17.2, 5.2, 3.6],
    ];
    // Pass 1: unified outer outline
    ctx.fillStyle = p.outline;
    ctx.beginPath();
    ctx.ellipse(0, 0, 23.0 + 1.9, 18.8 + 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [cx, cy, rx, ry] of cheekTufts) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx + 1.6, ry + 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pass 2: seamless solid fur fill (zero internal rings!)
    ctx.fillStyle = p.fur;
    ctx.beginPath();
    ctx.ellipse(0, 0, 23.0, 18.8, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [cx, cy, rx, ry] of cheekTufts) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21.5, 17.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = p.furLight;
  ctx.beginPath();
  ctx.ellipse(-2, -9.5, 11.8, 5.4, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.furRim;
  ctx.beginPath();
  ctx.ellipse(-3, -11.5, 6.8, 2.4, -0.1, 0, Math.PI * 2);
  ctx.fill();

  if (species === "dog") {
    ctx.fillStyle = p.fur;
    ctx.beginPath();
    ctx.ellipse(-1.2, -16.6, 5.5, 3.4, -0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.patchA) {
    // Calico cute asymmetric brow patch
    ctx.fillStyle = p.patchA;
    ctx.beginPath();
    ctx.ellipse(-7, -7, 7.6, 6.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.stripe) {
    ctx.fillStyle = p.stripe;
    for (const sx of [-5.5, 0, 5.5]) {
      ctx.fillRect(sx - 1.2, -15.6, 2.4, sx === 0 ? 8 : 5.5);
    }
  }

  // Soft cream muzzle
  ctx.fillStyle = p.cream;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(12.2, 5.6, species === "dog" ? 10.4 : 8.2, species === "dog" ? 7.6 : 6.0, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Near ear (bouncy + plush inner ear floof for cat!)
  if (species === "dog") {
    ctx.save();
    ctx.translate(-11.5, -3);
    ctx.rotate(0.28 + earBounce);
    ctx.fillStyle = p.ear;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-1.2, 10.5, 8.2, 15.0, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.earDark;
    ctx.beginPath();
    ctx.ellipse(-3, 12, 3.0, 9.0, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(-9.4, -13.8);
    ctx.rotate(-0.20 + earBounce);
    ctx.fillStyle = p.patchA || p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-8.8, 5.8);
    ctx.quadraticCurveTo(-1.2, -17.2, 8.4, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.earInner;
    ctx.beginPath();
    ctx.moveTo(-5.0, 3.6);
    ctx.quadraticCurveTo(-0.6, -10.8, 4.8, 2.8);
    ctx.closePath();
    ctx.fill();
    // Cute soft cream inner-ear floof tufts
    ctx.fillStyle = p.cream;
    ctx.beginPath();
    ctx.ellipse(-2.0, 2.2, 2.8, 1.8, -0.3, 0, Math.PI * 2);
    ctx.ellipse(0.6, 1.0, 2.2, 1.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Blush cheeks
  ctx.fillStyle = p.blush;
  ctx.beginPath();
  ctx.ellipse(2.4, 6.4, 4.6, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dog soft expressive eyebrows
  if (species === "dog" && p.brow) {
    ctx.strokeStyle = p.brow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-1.2, -8.8);
    ctx.lineTo(4.2, isHappy ? -10.5 : -9.2);
    ctx.moveTo(11, -8.5);
    ctx.lineTo(15.8, isHappy ? -9.8 : -8.2);
    ctx.stroke();
  }

  // Cursor-tracking pupils
  const lookDx = Math.max(-1.6, Math.min(1.6, ((s.cursorX - s.x) * s.facing) * 0.006));
  const lookDy = Math.max(-1.4, Math.min(1.4, (s.cursorY - (s.y - 68)) * 0.006));

  const catSlowBlink = species === "cat" && s.mood === "cozy" && Math.sin(tSec * 0.8) > 0.92;
  for (const [ex, ey] of [[1.8, -2.4], [13.8, -1.7]]) {
    if (s.blinking || isEatOrDrink || catSlowBlink) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 3.4, ey + 1.0);
      ctx.lineTo(ex + 3.4, ey + 1.0);
      ctx.stroke();
    } else if (st === "happy" || st === "music" || isFlop) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 2.2, 3.8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.outline;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 4.2, 4.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.eyeIris;
      ctx.beginPath();
      ctx.ellipse(ex + lookDx * 0.5, ey + lookDy * 0.5 + 0.7, 2.7, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#180e0a";
      ctx.beginPath();
      ctx.arc(ex + lookDx, ey + lookDy, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf6";
      ctx.fillRect(Math.round(ex - 2.0), Math.round(ey - 2.6), 2.0, 2.0);
      ctx.fillRect(Math.round(ex + 1.0), Math.round(ey + 0.8), 1.2, 1.2);
    }
  }

  // Cute wet nose
  ctx.fillStyle = p.nose;
  ctx.beginPath();
  ctx.ellipse(17.8, 3.2, species === "dog" ? 3.5 : 2.5, species === "dog" ? 2.5 : 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.fillRect(16, 1.6, 1.8, 1.4);

  // Expressive mouth & panting pink tongue
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  if (isHappy && !isEatOrDrink) {
    const pant = Math.sin(tSec * 12) * 1.1;
    ctx.beginPath();
    ctx.arc(14.5, 7.2, 3.4, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = p.tongue;
    ctx.beginPath();
    ctx.ellipse(15.0, 10.8 + pant * 0.5, 3.0, 4.0, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(11.4, 7.8);
    ctx.quadraticCurveTo(14.5, 10.6, 17.4, 7.8);
    ctx.stroke();
  }

  // Delicate whiskers
  if (p.whiskers) {
    ctx.strokeStyle = p.whiskers;
    ctx.lineWidth = 1.0;
    for (const wy of [3.2, 6.0, 8.8]) {
      ctx.beginPath();
      ctx.moveTo(17.8, wy);
      ctx.lineTo(29.0, wy + (wy - 6.0) * 0.45);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawArticulatedPet(ctx, s, nowMs) {
  ensureBuffer();
  if (!bufCtx) {
    drawSkeleton(ctx, s, nowMs);
    return;
  }

  bufCtx.clearRect(0, 0, BUF_W, BUF_H);
  bufCtx.save();
  bufCtx.translate(FOOT_X, FOOT_Y);
  drawSkeleton(bufCtx, s, nowMs);
  bufCtx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const dw = Math.round(BUF_W * PIXEL_SCALE);
  const dh = Math.round(BUF_H * PIXEL_SCALE);
  const dx = Math.round(-FOOT_X * PIXEL_SCALE);
  const dy = Math.round(-FOOT_Y * PIXEL_SCALE);
  ctx.drawImage(bufCanvas, 0, 0, BUF_W, BUF_H, dx, dy, dw, dh);
  ctx.restore();
}
