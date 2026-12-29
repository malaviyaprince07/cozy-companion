/** Overlay renderer, cozy browser preview atmosphere, and Tauri 2 IPC bridge for Cozy Companion. */

import { CONFIG } from "./config.js";
import { loadAssets } from "./assets.js?v=cozy2";
import { createAudio } from "./audio.js";
import { createPetSimulation } from "./pet.js?v=cozy2";
import { COAT_PALETTES } from "./rig.js";

const tauriCore = window.__TAURI__?.core || null;
const tauriEvent = window.__TAURI__?.event || null;
const isPreview = !tauriCore;

if (isPreview) {
  document.body.classList.add("cozy-preview");
}

async function invoke(cmd, args = {}) {
  if (tauriCore?.invoke) return tauriCore.invoke(cmd, args);
  return null;
}

function listen(event, handler) {
  if (tauriEvent?.listen) {
    tauriEvent.listen(event, (e) => handler(e.payload));
  }
}

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
const LOW_END =
  (typeof navigator !== "undefined" &&
    ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4))) ||
  (typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) ||
  false;
const previewHud = document.getElementById("preview-hud");
const houseMenu = document.getElementById("house-menu");
const foodMenu = document.getElementById("food-menu");
const btnQuiet = document.getElementById("btn-quiet");

const hudName = document.getElementById("hud-name");
const hudMood = document.getElementById("hud-mood");
const hudAffFill = document.getElementById("hud-affection-fill");
const hudAffVal = document.getElementById("hud-affection-val");
const hudBrain = document.getElementById("hud-brain");
const btnSleep = document.getElementById("btn-sleep");
const btnClimb = document.getElementById("btn-climb");
const btnSpecies = document.getElementById("btn-species");
const btnCoat = document.getElementById("btn-coat");
const btnQuickQuiet = document.getElementById("btn-quick-quiet");
const modeBtns = [...document.querySelectorAll(".mode-btn")];

if (isPreview && previewHud) {
  previewHud.classList.remove("hidden");
}

let dpr = 1;
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let assets = {};
let sim = null;
let hoverTip = null; // { text, x, y }
let activeCtxBtn = null;

// Cozy floating ambient motes for the dusk room preview (8 on low-end, 14 normal)
const moteCount = LOW_END ? 8 : 14;
const motes = Array.from({ length: moteCount }, (_, i) => ({
  x: (i * 97) % 1400,
  y: (i * 53) % 520,
  r: 1.5 + (i % 3) * 0.8,
  speed: 6 + (i % 5) * 3,
  phase: i * 0.9,
}));

const STATE_THOUGHTS = {
  idle: "Keeping you company quietly",
  walk: "Wandering over to say hi",
  chase: "Chasing your cursor!",
  fetch: "Running to grab the toy!",
  carry: "Bringing the toy back proudly",
  eat: "Munching happily on Pedigree",
  drink: "Taking a refreshing sip",
  couch: "Cozy movie time with popcorn",
  sleep: "Curled up dreaming warmly",
  happy: "So glad you're here!",
  knock: "Gentle tap — water break?",
  copy: "Coding on its own little laptop",
  watch: "Quietly watching you build",
  music: "Vibing softly to your music",
  spin: "Chasing its own tail!",
  flop: "Dramatically melted on the floor",
  climb: "Leaping onto the window edge!",
  perch: "Hanging paws off the window ledge",
  perch_sleep: "Curled up napping on the tab!",
  freeze: "Frozen solid — a bit too high!",
  scared: "Startled! Gripping the ledge!",
  drag: "Wheee! Careful where you drop me!",
  drop: "Hopping smoothly back down",
};

function syncCanvasSize() {
  // Force 1x backing store: cuts Retina GPU fill-rate, VRAM & WindowServer compositing by 75%
  // while keeping nearest-neighbor pixel art crisp.
  dpr = 1;
  viewW = window.innerWidth || window.screen?.availWidth || 1280;
  viewH = window.innerHeight || window.screen?.availHeight || 800;
  canvas.width = Math.round(viewW);
  canvas.height = Math.round(viewH);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (sim) sim.resize(viewW, viewH);
}

function rectHit(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function positionMenus() {
  if (!sim) return;
  const { openMenu, layout } = sim.state;
  btnQuiet.textContent = sim.state.quietMode ? "Sounds on" : "Quiet mode";

  if (openMenu === "house") {
    houseMenu.classList.remove("hidden");
    houseMenu.style.left = `${Math.max(12, layout.house.x + 18)}px`;
    houseMenu.style.top = `${Math.max(12, layout.house.y - 210)}px`;
  } else {
    houseMenu.classList.add("hidden");
  }

  if (openMenu === "food") {
    foodMenu.classList.remove("hidden");
    foodMenu.style.left = `${Math.max(12, layout.foodBowl.x - 18)}px`;
    foodMenu.style.top = `${Math.max(12, layout.foodBowl.y - 88)}px`;
  } else {
    foodMenu.classList.add("hidden");
  }
  cachedMenuKey = "__dirty__";
}

function updateHud() {
  if (!isPreview || !sim) return;
  const s = sim.state;
  hudName.textContent = s.profile.name;
  hudMood.textContent = s.mood || "content";
  hudAffFill.style.width = `${Math.max(4, s.profile.affection)}%`;
  hudAffVal.textContent = String(s.profile.affection);
  hudBrain.textContent = STATE_THOUGHTS[s.state] || "Hanging out with you";
  btnSleep.textContent = s.state === "sleep" ? "Wake" : "Sleep";
  if (btnClimb) {
    const onWin =
      s.state === "perch" ||
      s.state === "perch_sleep" ||
      s.state === "freeze" ||
      s.state === "scared" ||
      s.state === "climb";
    btnClimb.textContent = onWin ? "Drop" : "Climb";
  }
  btnSpecies.textContent = s.profile.pet_type === "dog" ? "Switch to Cat" : "Switch to Dog";
  if (btnCoat) {
    const label = COAT_PALETTES[s.profile.coat]?.label || "Golden Honey";
    const short = label.includes("Calico") ? "Calico" : label.split(" ")[0];
    btnCoat.textContent = `Coat: ${short}`;
  }
  btnQuickQuiet.textContent = s.quietMode ? "Sound: Off" : "Sound: On";
}

let previewShakeMs = 0;
function getPreviewWindowShakeX() {
  if (previewShakeMs <= 0) return 0;
  return Math.round(Math.sin(performance.now() * 0.055) * 14 * (previewShakeMs / 520));
}

function getPreviewWindowBounds() {
  const floorY = sim?.state.layout.floorY ?? viewH - CONFIG.dockOffsetPx;
  const winW = Math.min(460, viewW * 0.42);
  const winH = Math.min(260, floorY * 0.46);
  const wx = Math.round((viewW - winW) / 2) + getPreviewWindowShakeX();
  const wy = Math.round(Math.max(88, floorY - winH - 110));
  return { x: wx, y: wy, w: winW, h: winH };
}

let cachedMenuRects = [];
let cachedMenuKey = null;
function refreshMenuHitboxes() {
  const key = sim?.state?.openMenu || null;
  cachedMenuKey = key;
  cachedMenuRects = [];
  if (!key) return;
  for (const el of [houseMenu, foodMenu]) {
    if (!el.classList.contains("hidden")) {
      const r = el.getBoundingClientRect();
      cachedMenuRects.push({
        id: el.id,
        x: Math.round(r.left),
        y: Math.round(r.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    }
  }
}

function getAllHitboxes() {
  const boxes = sim.getHitboxes();
  const key = sim?.state?.openMenu || null;
  if (key !== cachedMenuKey) refreshMenuHitboxes();
  if (cachedMenuRects.length > 0) {
    boxes.push(...cachedMenuRects);
  }
  return boxes;
}

let lastHitboxPush = 0;
let lastHitboxSig = "";
function pushHitboxes(force = false) {
  if (isPreview) return;
  const now = performance.now();
  if (!force && now - lastHitboxPush < 120) return;
  const hitboxes = getAllHitboxes();
  const captureAll = Boolean(sim.state.heldToy || sim.state.openMenu);
  const trackCursor = Boolean(sim.state.heldToy);
  const sig = `${captureAll ? 1 : 0}${trackCursor ? 1 : 0}|${hitboxes
    .map((b) => `${b.id}:${b.x},${b.y},${b.w},${b.h}`)
    .join(";")}`;
  if (!force && sig === lastHitboxSig) return;
  lastHitboxSig = sig;
  lastHitboxPush = now;
  invoke("update_hitboxes", {
    hitboxes,
    captureAll,
    trackCursor,
  }).catch(() => {});
}

// Offscreen radial glow sprite cache (avoids per-frame createRadialGradient GPU cost on Intel Macs)
const glowCache = new Map();
function getGlowCanvas(key, radius, stops) {
  let c = glowCache.get(key);
  if (c) return c;
  if (typeof document === "undefined") return null;
  c = document.createElement("canvas");
  const size = radius * 2;
  c.width = size;
  c.height = size;
  const gctx = c.getContext("2d");
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(radius, radius, Math.max(2, radius * 0.06), radius, radius, radius);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  glowCache.set(key, c);
  return c;
}

// --- Rendering Helpers ---

function roundRect(x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCozyRoomBackdrop(floorY, nowMs) {
  if (!isPreview) return;

  // Soft arched dusk window glow in the center background
  const winW = Math.min(460, viewW * 0.42);
  const winH = Math.min(260, floorY * 0.46);
  const wx = Math.round((viewW - winW) / 2) + getPreviewWindowShakeX();
  const wy = Math.round(Math.max(88, floorY - winH - 110));

  const sky = ctx.createLinearGradient(wx, wy, wx, wy + winH);
  sky.addColorStop(0, "#1d2642");
  sky.addColorStop(0.55, "#423a5c");
  sky.addColorStop(0.85, "#a66258");
  sky.addColorStop(1, "#e6a46c");
  ctx.save();
  roundRect(wx, wy, winW, winH, 16);
  ctx.fillStyle = sky;
  ctx.fill();
  ctx.strokeStyle = "#3a251c";
  ctx.lineWidth = 8;
  ctx.stroke();

  // Window mullions
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(wx + winW / 2, wy);
  ctx.lineTo(wx + winW / 2, wy + winH);
  ctx.moveTo(wx, wy + winH * 0.56);
  ctx.lineTo(wx + winW, wy + winH * 0.56);
  ctx.stroke();

  // Tiny twinkling stars inside the dusk window
  for (let i = 0; i < 12; i++) {
    const sx = wx + 28 + ((i * 73) % (winW - 56));
    const sy = wy + 22 + ((i * 41) % (winH * 0.45));
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(nowMs * 0.0016 + i * 1.7));
    ctx.fillStyle = `rgba(255, 248, 214, ${tw})`;
    ctx.fillRect(sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
  }

  // Soft crescent moon
  ctx.fillStyle = "#fff4cc";
  ctx.beginPath();
  ctx.arc(wx + winW - 64, wy + 52, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#222b49";
  ctx.beginPath();
  ctx.arc(wx + winW - 56, wy + 47, 15, 0, Math.PI * 2);
  ctx.fill();

  // Wooden window sill
  ctx.fillStyle = "#5c3b28";
  ctx.strokeStyle = "#2b1912";
  ctx.lineWidth = 2.5;
  roundRect(wx - 12, wy + winH - 2, winW + 24, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Warm floating ambient dust motes
  for (const m of motes) {
    const mx = ((m.x + nowMs * 0.006 * (m.speed / 10)) % (viewW + 40)) - 20;
    const my = (m.y + Math.sin(nowMs * 0.0009 + m.phase) * 14) % Math.max(120, floorY - 40);
    const alpha = 0.16 + 0.14 * Math.sin(nowMs * 0.002 + m.phase);
    ctx.fillStyle = `rgba(255, 232, 174, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm wooden baseboard & floorboards right under the pet world!
  ctx.fillStyle = "#4b3022";
  ctx.fillRect(0, floorY - 12, viewW, 12);
  ctx.fillStyle = "#623f2c";
  ctx.fillRect(0, floorY - 12, viewW, 3);

  const floorGrad = ctx.createLinearGradient(0, floorY, 0, viewH);
  floorGrad.addColorStop(0, "#6d4731");
  floorGrad.addColorStop(0.55, "#4c3021");
  floorGrad.addColorStop(1, "#2f1d14");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, viewW, viewH - floorY);

  // Subtle plank seam lines
  ctx.strokeStyle = "rgba(32, 18, 12, 0.35)";
  ctx.lineWidth = 1.5;
  for (let py = floorY + 22; py < viewH; py += 26) {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(viewW, py);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(viewW, floorY);
  ctx.stroke();
}

function drawGroundShadow(cx, cy, rx, ry, alpha = 0.24) {
  ctx.save();
  ctx.fillStyle = `rgba(22, 12, 8, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), Math.round(cy), Math.round(rx), Math.round(ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawToySprite(kind, x, y, size = 34, rot = 0) {
  const key = kind === "ball" ? "toyBall" : kind === "bear" ? "toyBear" : "toyBone";
  const img = assets[key];
  if (!img) return;
  if (!rot) {
    ctx.drawImage(img, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    return;
  }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(rot);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function drawSpeechBubble(cx, bottomY, text, ageMs = 200, remainMs = 1000) {
  if (!text) return;
  const popIn = Math.min(1, ageMs / 160);
  const popScale = 0.85 + 0.15 * (1 - Math.pow(1 - popIn, 3));
  const fadeOut = remainMs < 320 ? Math.max(0, remainMs / 320) : 1;
  ctx.save();
  ctx.globalAlpha = Math.min(popIn, fadeOut);
  ctx.translate(Math.round(cx), Math.round(bottomY));
  ctx.scale(popScale, popScale);
  ctx.translate(-Math.round(cx), -Math.round(bottomY));

  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  const tw = measureTextCached(ctx.font, text);
  const padX = 13;
  const bw = tw + padX * 2;
  const bh = 32;
  const x0 = Math.max(12, Math.min(viewW - bw - 12, Math.round(cx - bw / 2)));
  const y0 = Math.max(82, Math.round(bottomY - bh));

  ctx.fillStyle = "rgba(24, 14, 10, 0.28)";
  roundRect(x0 + 2, y0 + 3, bw, bh, 7);
  ctx.fill();

  ctx.fillStyle = "#fff8e8";
  ctx.strokeStyle = "#301c14";
  ctx.lineWidth = 2;
  roundRect(x0, y0, bw, bh, 7);
  ctx.fill();
  ctx.stroke();

  const tx = Math.max(x0 + 14, Math.min(x0 + bw - 14, Math.round(cx)));
  ctx.beginPath();
  ctx.moveTo(tx - 6, y0 + bh - 1);
  ctx.lineTo(tx + 6, y0 + bh - 1);
  ctx.lineTo(tx, y0 + bh + 7);
  ctx.closePath();
  ctx.fillStyle = "#fff8e8";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tx - 6, y0 + bh);
  ctx.lineTo(tx, y0 + bh + 7);
  ctx.lineTo(tx + 6, y0 + bh);
  ctx.stroke();

  ctx.fillStyle = "#301c14";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x0 + padX, y0 + bh / 2 + 1);
  ctx.restore();
}

const textWidthCache = new Map();
function measureTextCached(font, text) {
  const key = `${font}|${text}`;
  const hit = textWidthCache.get(key);
  if (hit !== undefined) return hit;
  const w = ctx.measureText(text).width;
  if (textWidthCache.size > 80) textWidthCache.clear();
  textWidthCache.set(key, w);
  return w;
}

function drawNamePill(cx, y, name) {
  ctx.save();
  ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  const tw = measureTextCached(ctx.font, name);
  const bw = tw + 14;
  const bh = 18;
  const x0 = Math.round(cx - bw / 2);
  ctx.fillStyle = "rgba(255, 248, 232, 0.94)";
  ctx.strokeStyle = "#301c14";
  ctx.lineWidth = 1.5;
  roundRect(x0, Math.round(y), bw, bh, 999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#301c14";
  ctx.textBaseline = "middle";
  ctx.fillText(name, x0 + 7, Math.round(y) + bh / 2 + 0.5);
  ctx.restore();
}

function drawHoverTip(tip) {
  if (!tip) return;
  ctx.save();
  ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  const tw = measureTextCached(ctx.font, tip.text);
  const bw = tw + 14;
  const bh = 22;
  const x0 = Math.max(8, Math.min(viewW - bw - 8, Math.round(tip.x - bw / 2)));
  const y0 = Math.max(8, Math.round(tip.y - 34));
  ctx.fillStyle = "rgba(32, 20, 14, 0.86)";
  roundRect(x0, y0, bw, bh, 6);
  ctx.fill();
  ctx.fillStyle = "#fff4dc";
  ctx.textBaseline = "middle";
  ctx.fillText(tip.text, x0 + 7, y0 + bh / 2 + 0.5);
  ctx.restore();
}

function drawMiniLaptop(cx, y) {
  const t = performance.now();
  ctx.save();
  // Soft cyan/amber screen glow (cached offscreen bitmap)
  const glowCanvas = getGlowCanvas("laptop", 44, [
    [0, "rgba(130, 224, 255, 0.30)"],
    [1, "rgba(130, 224, 255, 0)"],
  ]);
  if (glowCanvas) {
    ctx.drawImage(glowCanvas, Math.round(cx - 44), Math.round(y - 14 - 44));
  }

  // Laptop screen lid
  ctx.fillStyle = "#3a3430";
  ctx.strokeStyle = "#1c120e";
  ctx.lineWidth = 2;
  roundRect(cx - 26, y - 28, 52, 32, 4);
  ctx.fill();
  ctx.stroke();

  // Dark code editor inside screen
  ctx.fillStyle = "#1e2436";
  roundRect(cx - 22, y - 24, 44, 24, 2);
  ctx.fill();

  // Animated mini code lines typing live!
  const step = Math.floor(t / 180) % 4;
  const lines = [
    { w: 26, col: "#7ae582" },
    { w: 32, col: "#ffd166" },
    { w: 20 + step * 3, col: "#74c0fc" },
    { w: 14 + (3 - step) * 4, col: "#ffadad" },
  ];
  lines.forEach((l, i) => {
    ctx.fillStyle = l.col;
    ctx.fillRect(cx - 19, y - 20 + i * 5, l.w, 2.5);
  });

  // Blinking cursor
  if (Math.floor(t / 320) % 2 === 0) {
    ctx.fillStyle = "#fff8e8";
    ctx.fillRect(cx - 19 + lines[2].w + 2, y - 10, 2.5, 3);
  }

  // Laptop keyboard base
  ctx.fillStyle = "#dcd2c6";
  ctx.strokeStyle = "#1c120e";
  ctx.lineWidth = 1.8;
  roundRect(cx - 32, y + 3, 64, 11, 3);
  ctx.fill();
  ctx.stroke();

  // Tiny animated pressed key
  const activeKey = Math.floor(t / 110) % 7;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i === activeKey ? "#e89a56" : "#6b5d54";
    ctx.fillRect(cx - 25 + i * 7.2, y + 6, 5, 4);
  }
  ctx.restore();
}

function drawKnockRipples(cx, cy, tMs) {
  const phase = (tMs % 900) / 900;
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const p = (phase + i * 0.45) % 1;
    const r = 8 + p * 26;
    ctx.strokeStyle = `rgba(255, 240, 194, ${(1 - p) * 0.78})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(Math.round(cx), Math.round(cy), r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function selectPetFrameCol(s) {
  const { cols } = CONFIG.sprite;
  const walkFrames = [cols.walk0, cols.walk1, cols.walk2, cols.walk3];
  const walkIdx = Math.floor(Math.abs(s.walkPhase) * 0.9) % 4;
  switch (s.state) {
    case "walk":
    case "chase":
    case "fetch":
    case "carry":
    case "spin":
    case "climb":
    case "drop":
      return walkFrames[walkIdx];
    case "eat":
    case "drink":
      return cols.eat;
    case "happy":
    case "music":
      return cols.happy;
    case "couch":
      return cols.watch;
    case "sleep":
    case "perch_sleep":
    case "flop":
      return cols.sleep;
    case "copy":
    case "knock":
      return Math.floor(performance.now() / 220) % 2 === 0 ? cols.walk1 : cols.idle;
    default:
      return cols.idle;
  }
}

function selectBuddyAssetKey(s, nowMs) {
  if (s.isTurning && s.turnPhase === "pivot") return "buddy_idle_0";
  const st = s.state;
  const walkIdx = Math.floor(Math.abs(s.walkPhase) * 0.9) % 4;
  const runIdx = Math.floor(Math.abs(s.walkPhase) * 1.15) % 3;
  // Natural living idle blink/wink/smile cycle (never robotic)
  const idleSlot = Math.floor(nowMs / 1700) % 6;
  const idleKey = s.blinking
    ? "buddy_idle_3"
    : idleSlot === 2
    ? "buddy_idle_2"
    : idleSlot === 4
    ? "buddy_idle_1"
    : idleSlot === 5 && s.mood === "curious"
    ? "buddy_sit_look"
    : idleSlot === 5 && s.mood === "playful"
    ? "buddy_play_0"
    : "buddy_idle_0";

  switch (st) {
    case "walk":
    case "climb":
      return `buddy_walk_${walkIdx}`;
    case "chase":
    case "fetch":
    case "drop":
      return `buddy_run_${runIdx}`;
    case "carry":
    case "spin":
      return `buddy_play_${Math.floor(nowMs / 170) % 3}`;
    case "eat":
      return `buddy_eat_${Math.floor(nowMs / 260) % 2}`;
    case "drink":
      return `buddy_drink_${Math.floor(nowMs / 280) % 2}`;
    case "sleep":
    case "perch_sleep":
      return "buddy_sleep";
    case "flop":
      return "buddy_sad";
    case "happy":
      return Math.floor(nowMs / 520) % 2 === 0 ? "buddy_affection" : "buddy_happy";
    case "music":
      return `buddy_play_${Math.floor(nowMs / 210) % 3}`;
    case "knock":
      return Math.floor(nowMs / 260) % 2 === 0 ? "buddy_bark" : "buddy_sit_look";
    case "copy":
      return Math.floor(nowMs / 280) % 2 === 0 ? "buddy_sit_look" : "buddy_happy";
    case "watch":
    case "couch":
    case "perch":
      return "buddy_sit_look";
    case "scared":
    case "freeze":
      return "buddy_react";
    case "drag":
      return "buddy_alert";
    default:
      if (s.alertIcon === "!") return "buddy_react";
      if (s.alertIcon === "?") return "buddy_sit_look";
      if (s.mood === "sleepy") return "buddy_idle_1";
      return idleKey;
  }
}

let prevFullFrame = true;
function render(nowMs = performance.now()) {
  const s = sim.state;
  const { house, waterBowl, foodBowl, couch, lamp, floorY } = s.layout;
  const needsFullFrame =
    isPreview ||
    Boolean(s.heldToy) ||
    Boolean(s.thrownToy) ||
    Boolean(s.treat) ||
    s.state === "climb" ||
    s.state === "perch" ||
    s.state === "perch_sleep" ||
    s.state === "drag" ||
    s.state === "drop" ||
    s.state === "freeze" ||
    s.state === "scared" ||
    s.y < floorY - 90;

  if (needsFullFrame || prevFullFrame) {
    ctx.clearRect(0, 0, viewW, viewH);
  } else {
    // Only clear the active bottom band (house, bowls, couch, lamp glow, pet, speech bubble)
    const bandTop = Math.max(0, Math.round(floorY - 340));
    ctx.clearRect(0, bandTop, viewW, viewH - bandTop);
  }
  prevFullFrame = needsFullFrame;

  drawCozyRoomBackdrop(floorY, nowMs);

  // Warm radial lamp pool fades smoothly ON/OFF (cached offscreen bitmap)
  if (s.lampGlowAlpha > 0.01) {
    const lampGlow = getGlowCanvas("lamp", 210, [
      [0, "rgba(255, 224, 134, 0.34)"],
      [0.55, "rgba(255, 200, 110, 0.12)"],
      [1, "rgba(255, 200, 110, 0)"],
    ]);
    if (lampGlow) {
      const lx = lamp.x + lamp.w * 0.5;
      const ly = lamp.y + 74;
      ctx.save();
      ctx.globalAlpha = s.lampGlowAlpha;
      ctx.drawImage(lampGlow, Math.round(lx - 210), Math.round(ly - 210));
      ctx.restore();
    }
  }

  // Desktop-only house & bowls smoothly disappear in fullscreen, leaving only the couch!
  if (s.houseEnvAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = s.houseEnvAlpha;

    // Pulsing warm glow behind sleeping house fades smoothly IN/OUT (cached offscreen bitmap)
    if (s.sleepGlowAlpha > 0.01) {
      const houseGlow = getGlowCanvas("house_sleep", 115, [
        [0, "rgba(255, 224, 128, 0.38)"],
        [1, "rgba(255, 224, 128, 0)"],
      ]);
      if (houseGlow) {
        const pulse = (0.74 + 0.26 * Math.sin(nowMs * 0.003)) * s.sleepGlowAlpha;
        const gx = house.x + house.w * 0.76;
        const gy = house.y + house.h * 0.72;
        ctx.save();
        ctx.globalAlpha = s.houseEnvAlpha * pulse;
        ctx.drawImage(houseGlow, Math.round(gx - 115), Math.round(gy - 115));
        ctx.restore();
      }
    }

    // Grounded contact shadows aligned to visual sprite centers
    drawGroundShadow(waterBowl.x + waterBowl.w / 2, floorY + 2, 30, 5, 0.30);
    drawGroundShadow(house.x + 118, floorY + 2, 82, 9, 0.36);
    drawGroundShadow(foodBowl.x + foodBowl.w / 2, floorY + 2, 30, 5, 0.30);

    // Water bowl, House, Food bowl (flush with floorY!)
    if (assets.bowlWater) ctx.drawImage(assets.bowlWater, waterBowl.x, waterBowl.y + 5);

    const houseKey =
      s.state === "sleep"
        ? s.profile.pet_type === "cat"
          ? "houseSleepCat"
          : "houseSleepDog"
        : "house";
    if (assets[houseKey]) ctx.drawImage(assets[houseKey], house.x, house.y + 16);

    if (assets.bowlFood) ctx.drawImage(assets.bowlFood, foodBowl.x, foodBowl.y + 5);

    // Kibble inside bowl + spilled crumbs beside bowl
    ctx.fillStyle = "#7a4a2a";
    for (const k of s.kibble) {
      ctx.fillRect(Math.round(k.x), Math.round(k.y) + 5, k.size, k.size);
      ctx.fillStyle = "#9b643c";
      ctx.fillRect(Math.round(k.x), Math.round(k.y) + 5, 2, 2);
      ctx.fillStyle = "#7a4a2a";
    }
    if (s.spilledKibble > 0) {
      const spots = [
        [foodBowl.x - 10, floorY - 2],
        [foodBowl.x - 20, floorY],
        [foodBowl.x + foodBowl.w + 5, floorY - 1],
      ];
      for (let i = 0; i < Math.min(s.spilledKibble, spots.length); i++) {
        const [sx, sy] = spots[i];
        ctx.fillStyle = "#5c341c";
        ctx.fillRect(sx, sy, 5, 4);
        ctx.fillStyle = "#8a5432";
        ctx.fillRect(sx + 1, sy, 3, 2);
      }
    }
    ctx.restore();
  }

  // Couch & Floor Lamp always stay at the bottom-right corner!
  drawGroundShadow(couch.x + couch.w / 2, floorY + 3, 82, 10, 0.34);
  drawGroundShadow(lamp.x + lamp.w / 2, floorY + 2, 20, 5, 0.30);

  // Couch & Floor Lamp (flush with floorY!)
  if (assets.couch) ctx.drawImage(assets.couch, couch.x, couch.y);
  const lampImg = s.lampOn ? assets.lampOn : assets.lampOff;
  if (lampImg) ctx.drawImage(lampImg, lamp.x, lamp.y + 4);

  // Actual uploaded Little Life PNG sprites (nearest-neighbor crisp pixel art!)
  if (s.petAlpha > 0.02) {
    const drawYBase = s.y + s.seatOffsetY;
    const rigScale = s.visualSize / 138;
    // Smooth horizontal pivot without ever collapsing to a thin paper flip
    const turnScaleX =
      s.isTurning && s.turnPhase === "pivot"
        ? Math.sign(s.turnToFacing) * (0.76 + 0.24 * Math.abs((s.turnProgress - 0.5) / 0.18))
        : Math.abs(s.visualFacing) < 0.72
        ? Math.sign(s.facing || 1) * 0.72
        : s.visualFacing;
    const safeFacing = Math.sign(turnScaleX || 1) * Math.min(1, Math.max(0.72, Math.abs(turnScaleX)));

    const shadowFade = Math.max(0, 1 + s.seatOffsetY / 38) * s.petAlpha;
    if (shadowFade > 0.02) {
      drawGroundShadow(
        s.x,
        floorY + 8,
        48 * s.shadowScale,
        8 * s.shadowScale,
        0.36 * s.shadowScale * shadowFade
      );
    }

    ctx.save();
    ctx.globalAlpha = s.petAlpha;
    ctx.imageSmoothingEnabled = false;
    // Gentle living breathing + happy/music bob (subtle so pixels stay crisp!)
    const isResting =
      s.state === "idle" ||
      s.state === "sleep" ||
      s.state === "perch_sleep" ||
      s.state === "couch" ||
      s.state === "watch";
    const breathAmt = isResting ? Math.sin(s.breathPhase) * 0.022 : 0;
    const breathSx = 1 - breathAmt * 0.45;
    const breathSy = 1 + breathAmt;
    const joyBob =
      s.state === "music"
        ? -Math.abs(Math.sin(s.vibePhase)) * 6 * s.vibeAmp
        : s.state === "happy"
        ? -Math.abs(Math.sin(nowMs * 0.0085)) * 4
        : 0;
    ctx.translate(Math.round(s.x), Math.round(drawYBase + joyBob));
    ctx.rotate(s.tilt * 0.55);

    // Apply gentle horizontal torso/tail shear anchored at the planted paws
    const shearX = Math.max(-0.075, Math.min(0.075, s.tailSway || 0));
    const hasHeadMotion =
      Math.abs(s.headTilt || 0) >= 0.008 ||
      Math.abs(s.headNod || 0) >= 0.4 ||
      Math.abs(s.headShiftX || 0) >= 0.4;
    const useArticulatedHead =
      hasHeadMotion &&
      s.state !== "sleep" &&
      s.state !== "perch_sleep" &&
      s.state !== "flop" &&
      s.state !== "drag";

    const drawArticulatedSprite = (img, dw, dh, footAnchorY, splitRatio, neckXRatio) => {
      const dx = Math.round(-dw / 2);
      const dy = -footAnchorY;
      if (!useArticulatedHead) {
        ctx.drawImage(img, dx, dy, dw, dh);
        return;
      }
      const ih = img.height;
      const iw = img.width;
      const headEndRatio = Math.min(0.68, splitRatio + 0.08);
      const bodyStartRatio = Math.max(0.32, splitRatio - 0.04);

      // 1. Grounded lower body / legs / tail (with subtle tail wag shear)
      const bodySy = Math.floor(ih * bodyStartRatio);
      const bodySh = ih - bodySy;
      const bodyDy = Math.round(dy + dh * (bodySy / ih));
      const bodyDh = Math.round(dh * (bodySh / ih));
      ctx.drawImage(img, 0, bodySy, iw, bodySh, dx, bodyDy, dw, bodyDh);

      // 2. Articulated upper head / ears (same original PNG, zero gaps, pivots at neck)
      const headSh = Math.ceil(ih * headEndRatio);
      const headDh = Math.round(dh * (headSh / ih));
      const neckX = dx + dw * neckXRatio;
      const neckY = dy + dh * splitRatio;
      ctx.save();
      ctx.translate(Math.round(neckX + (s.headShiftX || 0)), Math.round(neckY + (s.headNod || 0)));
      ctx.rotate(s.headTilt || 0);
      ctx.drawImage(
        img,
        0,
        0,
        iw,
        headSh,
        Math.round(-dw * neckXRatio),
        Math.round(-dh * splitRatio),
        dw,
        headDh
      );
      ctx.restore();
    };

    if (s.profile.pet_type === "cat") {
      // Little Life — Miso (48x36 original transparent PNGs scaled cleanly 2x nearest-neighbor)
      const isSleepingCat = s.state === "sleep" || s.state === "perch_sleep" || s.state === "flop";
      const misoImg = isSleepingCat ? assets.miso_sleep : assets.miso_idle;
      if (misoImg) {
        const scale = 2.0 * (s.visualSize / 154);
        const dw = Math.round(misoImg.width * scale);
        const dh = Math.round(misoImg.height * scale);
        const padBottom = isSleepingCat ? 6 : 0; // measured bbox bottom padding on 48x36 PNGs
        const footAnchorY = Math.round(((misoImg.height - padBottom) / misoImg.height) * dh);
        ctx.scale(safeFacing * s.scaleX * breathSx, s.scaleY * breathSy);
        ctx.transform(1, 0, shearX, 1, 0, 0);
        drawArticulatedSprite(misoImg, dw, dh, footAnchorY, 0.48, 0.56);
      }
    } else {
      // Little Life — Buddy (290x210 clean sliced transparent PNGs with FOOT_Y=198, facing RIGHT natively)
      const key = selectBuddyAssetKey(s, nowMs);
      const buddyImg = assets[key] || assets.buddy_idle_0;
      if (buddyImg) {
        const dh = Math.round(s.visualSize * 0.90);
        const dw = Math.round(dh * (buddyImg.width / buddyImg.height));
        const footAnchorY = Math.round((198 / 210) * dh);
        ctx.scale(safeFacing * s.scaleX * breathSx, s.scaleY * breathSy);
        ctx.transform(1, 0, shearX, 1, 0, 0);
        drawArticulatedSprite(buddyImg, dw, dh, footAnchorY, 0.46, 0.58);
      }
    }
    ctx.restore();

    if (s.state === "carry" && s.carryingToy) {
      drawToySprite(s.carryingToy, s.x + s.facing * 52, drawYBase - 58, 36);
    }
    if (s.state === "copy") {
      // Laptop rests solidly right on the wooden floor with its own contact shadow!
      const lx = s.x + s.facing * 58;
      const ly = floorY - 12;
      drawGroundShadow(lx, floorY + 3, 36, 5, 0.36);
      drawMiniLaptop(lx, ly);
    }
    if (s.state === "knock") {
      drawKnockRipples(s.x + s.facing * 56, drawYBase - 54, nowMs);
    }

    // Startle shock ring when frightened or when tab shakes!
    if (s.shockPulse > 0.02) {
      const p = 1 - s.shockPulse;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 198, 108, ${s.shockPulse * 0.85})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(Math.round(s.x), Math.round(drawYBase - 52), 26 + p * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Cute pixel alert badge (!, ?, or blue sweat drop) floating cleanly beside head
    if (s.alertIcon) {
      const ax = Math.round(s.x + s.facing * 52);
      const ay = Math.round(drawYBase - 116 * rigScale + Math.sin(nowMs * 0.014) * 3);
      ctx.save();
      if (s.alertIcon === "sweat") {
        ctx.fillStyle = "#8fd4ff";
        ctx.strokeStyle = "#1c120e";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay - 9);
        ctx.quadraticCurveTo(ax + 7, ay + 1, ax, ay + 6);
        ctx.quadraticCurveTo(ax - 7, ay + 1, ax, ay - 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e8f8ff";
        ctx.fillRect(ax - 2, ay - 2, 2, 3);
      } else {
        ctx.fillStyle = s.alertIcon === "!" ? "#ff6b6b" : "#ffd166";
        ctx.strokeStyle = "#2b1912";
        ctx.lineWidth = 2;
        roundRect(ax - 11, ay - 13, 22, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#2b1912";
        ctx.font = "900 14px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(s.alertIcon, ax, ay - 1);
      }
      ctx.restore();
    }

    // Clean pill name tag follows the pet smoothly onto window perches & drags
    const onWindow =
      s.state === "perch" ||
      s.state === "perch_sleep" ||
      s.state === "freeze" ||
      s.state === "scared" ||
      s.state === "drag" ||
      s.state === "climb" ||
      s.state === "drop";
    if (shadowFade > 0.05) {
      const pillY = onWindow ? drawYBase + 24 : floorY + 14;
      ctx.save();
      ctx.globalAlpha = shadowFade;
      drawNamePill(s.x, pillY, s.profile.name);
      ctx.restore();
    }

    if (s.bubble) {
      // Keep speech bubble clear of top toolbar when perched high in preview
      const highPerch = isPreview && onWindow && drawYBase < 320;
      const bubbleCx = highPerch ? s.x - 138 : s.x;
      const bubbleY = highPerch ? drawYBase - 24 : drawYBase - 122 * rigScale;
      drawSpeechBubble(bubbleCx, bubbleY, s.bubble, s.bubbleAgeMs, s.bubbleTimerMs);
    }
  } else if (s.bubble) {
    drawSpeechBubble(house.x + house.w * 0.5, house.y - 6, s.bubble, s.bubbleAgeMs, s.bubbleTimerMs);
  }

  // Tossed treat snack
  if (s.treat) {
    ctx.save();
    ctx.fillStyle = "#8a5228";
    ctx.strokeStyle = "#301c14";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(Math.round(s.treat.x), Math.round(s.treat.y), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f2c680";
    ctx.fillRect(Math.round(s.treat.x - 2), Math.round(s.treat.y - 3), 3, 2);
    ctx.restore();
  }

  // Soft paw dust puffs on hops & zoomies
  for (const d of s.dust) {
    const alpha = Math.max(0, 0.45 * (1 - d.life / d.maxLife));
    ctx.fillStyle = `rgba(244, 224, 192, ${alpha})`;
    ctx.beginPath();
    ctx.arc(Math.round(d.x), Math.round(d.y), d.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thrown toy (with spin!) or toy attached to cursor
  if (s.thrownToy) {
    drawToySprite(s.thrownToy.kind, s.thrownToy.x, s.thrownToy.y, 34, s.thrownToy.rot || 0);
  }
  if (s.heldToy) {
    drawToySprite(s.heldToy, s.cursorX, s.cursorY, 34);
  }

  // Floating pixel hearts, sparkles, Zzz
  if (assets.heart) {
    for (const h of s.hearts) {
      const alpha = Math.max(0, 1 - h.life / h.maxLife);
      ctx.globalAlpha = alpha;
      ctx.drawImage(assets.heart, Math.round(h.x - 10), Math.round(h.y - 10), 20, 20);
    }
    ctx.globalAlpha = 1;
  }

  for (const sp of s.sparkles) {
    const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
    ctx.fillStyle = `rgba(255, 232, 138, ${alpha})`;
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
  }

  if (s.zzz && s.zzz.length > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const z of s.zzz) {
      const p = z.life / z.maxLife;
      const alpha = p < 0.15 ? p / 0.15 : Math.max(0, 1 - (p - 0.15) / 0.85);
      const pxSize = Math.round(13 + p * 9);
      const swayX = Math.sin(z.life * 0.004 + (z.phase || 0)) * 6;
      const zx = Math.round(z.x + swayX);
      const zy = Math.round(z.y);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${pxSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#301c14";
      ctx.strokeText(p > 0.45 ? "Z" : "z", zx, zy);
      ctx.fillStyle = "#fff5d2";
      ctx.fillText(p > 0.45 ? "Z" : "z", zx, zy);
    }
    ctx.restore();
  }

  if (s.notes && s.notes.length > 0) {
    ctx.save();
    ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    for (const n of s.notes) {
      const alpha = Math.max(0, 1 - n.life / n.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#301c14";
      ctx.fillText(n.glyph, Math.round(n.x) + 1, Math.round(n.y) + 1);
      ctx.fillStyle = "#ffe28a";
      ctx.fillText(n.glyph, Math.round(n.x), Math.round(n.y));
    }
    ctx.restore();
  }

  // Blue water splash droplets when drinking
  if (s.splashes && s.splashes.length > 0) {
    for (const sp of s.splashes) {
      const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.fillStyle = `rgba(148, 222, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(Math.round(sp.x), Math.round(sp.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Expanding pink snoot-boop rings
  if (s.boopRings && s.boopRings.length > 0) {
    ctx.save();
    for (const br of s.boopRings) {
      const p = br.life / br.maxLife;
      ctx.strokeStyle = `rgba(255, 138, 172, ${(1 - p) * 0.9})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(Math.round(br.x), Math.round(br.y), 8 + p * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (isPreview) drawHoverTip(hoverTip);
}

// --- Input & Quick Controls ---

function getPetBox() {
  return {
    x: sim.state.x - 58,
    y: sim.state.y - 148,
    w: 116,
    h: 148,
  };
}

let dragCandidate = null; // { startX, startY, active }
let suppressNextClick = false;

canvas.addEventListener("pointerdown", (e) => {
  if (!sim || e.button !== 0 || sim.state.heldToy || sim.state.state === "sleep") return;
  if (rectHit(e.clientX, e.clientY, getPetBox())) {
    dragCandidate = { startX: e.clientX, startY: e.clientY, active: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture
    }
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (!sim) return;
  const x = e.clientX;
  const y = e.clientY;
  sim.updateCursor(x, y);

  if (dragCandidate) {
    const dist = Math.hypot(x - dragCandidate.startX, y - dragCandidate.startY);
    if (!dragCandidate.active && dist >= 10) {
      dragCandidate.active = true;
      sim.startDrag(x, y);
      canvas.style.cursor = "grabbing";
    } else if (dragCandidate.active) {
      sim.moveDrag(x, y);
      canvas.style.cursor = "grabbing";
      if (isPreview) hoverTip = { text: "Drop on the window edge!", x, y };
      return;
    }
  }

  if (!isPreview) return;

  const { house, waterBowl, foodBowl, couch } = sim.state.layout;
  const petBox = getPetBox();
  if (sim.state.heldToy) {
    canvas.style.cursor = "grabbing";
    hoverTip = { text: "Click anywhere to throw!", x, y };
  } else if (sim.state.state !== "sleep" && rectHit(x, y, petBox)) {
    canvas.style.cursor = "grab";
    hoverTip = { text: `Click to pet · Drag onto window edge!`, x, y };
  } else if (rectHit(x, y, waterBowl)) {
    canvas.style.cursor = "pointer";
    hoverTip = { text: "Give fresh water", x, y };
  } else if (rectHit(x, y, foodBowl)) {
    canvas.style.cursor = "pointer";
    hoverTip = { text: "Food & Pedigree menu", x, y };
  } else if (rectHit(x, y, house)) {
    canvas.style.cursor = "pointer";
    hoverTip = { text: sim.state.state === "sleep" ? "Wake up" : "Toys & menu (Right-click: Sleep)", x, y };
  } else if (rectHit(x, y, couch)) {
    canvas.style.cursor = "pointer";
    hoverTip = { text: "Couch & popcorn", x, y };
  } else {
    canvas.style.cursor = "default";
    hoverTip = null;
    // Gentle real-animal curiosity: glance toward nearby cursor when idle
    if (sim.state.state === "idle") {
      const dx = x - sim.state.x;
      if (Math.abs(dx) > 40 && Math.abs(dx) < 280) {
        sim.state.facing = Math.sign(dx);
      }
    }
  }
});

canvas.addEventListener("pointerup", (e) => {
  if (!dragCandidate || !sim) return;
  const wasActive = dragCandidate.active;
  dragCandidate = null;
  if (wasActive) {
    suppressNextClick = true;
    sim.endDrag(e.clientX, e.clientY, isPreview ? getPreviewWindowBounds() : sim.state.activeWindow);
    canvas.style.cursor = "default";
    positionMenus();
    updateHud();
    pushHitboxes(true);
  }
});

canvas.addEventListener("dblclick", (e) => {
  if (!sim || sim.state.state === "sleep") return;
  if (rectHit(e.clientX, e.clientY, getPetBox())) {
    sim.bellyRub();
    positionMenus();
    updateHud();
  }
});

canvas.addEventListener("click", (e) => {
  if (!sim) return;
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  const x = e.clientX;
  const y = e.clientY;

  if (sim.state.heldToy) {
    sim.throwHeldToy(x, y);
    positionMenus();
    updateHud();
    pushHitboxes(true);
    return;
  }

  const { house, waterBowl, foodBowl, couch, floorY } = sim.state.layout;
  const petBox = getPetBox();

  const houseVisible = sim.state.houseEnvAlpha >= 0.2;
  // Pet priority: petting Buddy wins even when he stands in front of his house!
  if (sim.state.state !== "sleep" && rectHit(x, y, petBox)) sim.clickPet();
  else if (houseVisible && rectHit(x, y, waterBowl)) sim.clickWaterBowl();
  else if (houseVisible && rectHit(x, y, foodBowl)) sim.clickFoodBowl();
  else if (houseVisible && rectHit(x, y, house)) sim.clickHouseLeft();
  else if (rectHit(x, y, couch)) sim.clickCouch();
  else {
    sim.closeMenus();
    // In browser preview, clicking empty floor calls Buddy playfully over!
    if (isPreview && sim.state.state !== "sleep" && y > floorY - 120) {
      sim.updateCursor(x, y);
      sim.state.targetX = Math.max(80, Math.min(viewW - 80, x));
      sim.state.onArrive = null;
      sim.state.state = "walk";
    }
  }

  positionMenus();
  updateHud();
  pushHitboxes(true);
});

canvas.addEventListener("contextmenu", (e) => {
  if (!sim) return;
  e.preventDefault();
  if (rectHit(e.clientX, e.clientY, sim.state.layout.house)) {
    sim.clickHouseRight();
    positionMenus();
    updateHud();
    pushHitboxes(true);
  }
});

houseMenu.addEventListener("click", (e) => {
  const action = e.target?.dataset?.action;
  if (!action || !sim) return;
  if (action === "ball") sim.pickToy("ball");
  else if (action === "bear") sim.pickToy("bear");
  else if (action === "bone") sim.pickToy("bone");
  else if (action === "climb") sim.climbWindow(isPreview ? getPreviewWindowBounds() : null);
  else if (action === "coat") sim.cycleCoat();
  else if (action === "quiet") sim.toggleQuietMode();
  else if (action === "replay") {
    if (tauriCore) invoke("reset_onboarding").catch(() => {});
    else window.location.href = "onboarding.html";
  } else if (action === "quit") {
    if (tauriCore) invoke("quit_app").catch(() => {});
    else sim.goToSleep(true);
  }
  positionMenus();
  updateHud();
  pushHitboxes(true);
});

foodMenu.addEventListener("click", (e) => {
  const action = e.target?.dataset?.action;
  if (!action || !sim) return;
  if (action === "pedigree") sim.dropPedigree();
  else if (action === "bone") sim.pickToy("bone");
  positionMenus();
  updateHud();
  pushHitboxes(true);
});

if (previewHud) {
  previewHud.addEventListener("click", (e) => {
    const q = e.target?.dataset?.quick;
    if (!q || !sim) return;

    if (q === "pet") sim.clickPet();
    else if (q === "feed") sim.dropPedigree();
    else if (q === "treat") sim.tossTreat();
    else if (q === "water") sim.clickWaterBowl();
    else if (q === "bone") sim.pickToy("bone");
    else if (q === "zoomies") sim.triggerZoomies();
    else if (q === "stretch") sim.doStretch();
    else if (q === "boop") sim.boopNose();
    else if (q === "spin") sim.tailChase();
    else if (q === "flop") sim.bellyFlop();
    else if (q === "couch") sim.clickCouch();
    else if (q === "climb") sim.climbWindow(isPreview ? getPreviewWindowBounds() : null);
    else if (q === "shake") {
      if (sim.triggerWindowShake()) {
        previewShakeMs = 520;
      }
    } else if (q === "sleep") {
      if (sim.state.state === "sleep") sim.wakeUp();
      else sim.goToSleep(true);
    } else if (q === "fullscreen") {
      sim.setFullscreen(!sim.state.isFullscreen);
      e.target.classList.toggle("active", sim.state.isFullscreen);
    } else if (q === "coat") sim.cycleCoat();
    else if (q === "quiet") sim.toggleQuietMode();
    else if (q === "switch-pet") {
      const nextType = sim.state.profile.pet_type === "dog" ? "cat" : "dog";
      const nextName = nextType === "cat" ? "Mochi" : "Buddy";
      sim.setProfile({ pet_type: nextType, name: nextName, affection: sim.state.profile.affection });
      sim.greetOnLaunch(true);
    } else if (q.startsWith("ctx-")) {
      const mode = q.replace("ctx-", "");
      const toggleOff = activeCtxBtn === mode;
      activeCtxBtn = toggleOff ? null : mode;
      modeBtns.forEach((b) => b.classList.toggle("active", b.dataset.quick === `ctx-${activeCtxBtn}`));
      sim.applyOsContext(toggleOff ? "idle" : mode, toggleOff ? "Finder" : mode);
    }

    positionMenus();
    updateHud();
  });
}

// --- Adaptive Fixed-Timestep Loop (24 fps active / 10 fps idle / 4 fps sleeping) ---
// Using setTimeout instead of a continuous 60-120 Hz requestAnimationFrame loop lets WebKit
// and macOS WindowServer truly sleep between frames, dramatically lowering GPU/CPU usage.

let lastFrameMs = performance.now();
let accumulatorMs = 0;
let lastHudMs = 0;
let loopTimer = null;

function nextFrameDelayMs(s) {
  if (!s) return 100;
  if (s.state === "sleep" || s.state === "perch_sleep") {
    return Math.round(1000 / CONFIG.sleepFps); // ~250 ms (4 fps)
  }
  const hasDynamicFx =
    s.isTurning ||
    Boolean(s.heldToy) ||
    Boolean(s.thrownToy) ||
    Boolean(s.treat) ||
    Boolean(s.shockPulse > 0.02) ||
    s.hearts.length > 0 ||
    s.sparkles.length > 0 ||
    s.dust.length > 0 ||
    previewShakeMs > 0 ||
    Math.abs(s.vx) > 0.5 ||
    Math.abs(s.vy) > 0.5 ||
    Math.abs((s.houseEnvAlpha ?? 1) - (s.targetHouseEnvAlpha ?? 1)) > 0.02;

  const isCalmState =
    s.state === "idle" || s.state === "watch" || s.state === "couch" || s.state === "perch";

  if (isCalmState && !hasDynamicFx) {
    return LOW_END ? 167 : 125; // 6 fps low-end / 8 fps normal calm idle
  }
  const activeFps = LOW_END ? 15 : CONFIG.awakeFps;
  return Math.round(1000 / activeFps); // 67 ms low-end / 50 ms normal
}

function scheduleNextLoop() {
  if (loopTimer) clearTimeout(loopTimer);
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    loopTimer = null;
    return;
  }
  const delayMs =
    sim?.state?.state === "sleep" || sim?.state?.state === "perch_sleep"
      ? LOW_END
        ? 500 // 2 fps low-end sleeping
        : Math.round(1000 / CONFIG.sleepFps) // ~333 ms (3 fps) sleeping
      : nextFrameDelayMs(sim?.state);
  loopTimer = setTimeout(loop, delayMs);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (loopTimer) {
        clearTimeout(loopTimer);
        loopTimer = null;
      }
    } else if (sim && !loopTimer) {
      lastFrameMs = performance.now();
      scheduleNextLoop();
    }
  });
}

function loop() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    loopTimer = null;
    return;
  }
  const nowMs = performance.now();
  const elapsed = Math.min(500, Math.max(0, nowMs - lastFrameMs));
  lastFrameMs = nowMs;

  if (previewShakeMs > 0) {
    previewShakeMs = Math.max(0, previewShakeMs - elapsed);
  }
  accumulatorMs += elapsed;
  const stepMs = 1000 / CONFIG.tickHz;
  while (accumulatorMs >= stepMs) {
    sim.tick(stepMs);
    accumulatorMs -= stepMs;
  }
  try {
    render(nowMs);
  } catch (err) {
    console.error("Cozy Companion render error:", err);
  }
  pushHitboxes(false);
  if (isPreview && nowMs - lastHudMs > (LOW_END ? 500 : 350)) {
    lastHudMs = nowMs;
    updateHud();
  }
  scheduleNextLoop();
}

// --- Boot ---

async function boot() {
  syncCanvasSize();
  window.addEventListener("resize", () => {
    syncCanvasSize();
    positionMenus();
    pushHitboxes(true);
  });

  // Never hang startup indefinitely if one asset stalls
  assets = await Promise.race([
    loadAssets(),
    new Promise((resolve) => setTimeout(() => resolve({}), 2500)),
  ]);
  let saved = null;
  try {
    saved = await invoke("load_profile");
  } catch (err) {
    console.warn("load_profile failed, using default Buddy:", err);
  }
  if (!saved) {
    saved = {
      pet_type: "dog",
      name: "Buddy",
      affection: 12,
    };
  }
  syncCanvasSize();

  const BRAIN_STORAGE_KEY = "cozy_brain_memory_v2";
  let brainSaveTimer = null;
  function scheduleSaveBrainMemory(mem) {
    if (brainSaveTimer) clearTimeout(brainSaveTimer);
    brainSaveTimer = setTimeout(() => {
      brainSaveTimer = null;
      if (tauriCore) {
        invoke("save_brain_memory", { memory: mem }).catch(() => {});
      } else {
        try {
          localStorage.setItem(BRAIN_STORAGE_KEY, JSON.stringify(mem));
        } catch {
          // Ignore storage quota or private-mode errors
        }
      }
    }, 600);
  }

  const audio = createAudio(() => sim?.state.quietMode);
  sim = createPetSimulation({
    profile: saved,
    width: viewW,
    height: viewH,
    audio,
    onProfileChange: (p) => invoke("save_profile", { profile: p }).catch(() => {}),
    onMemoryChange: scheduleSaveBrainMemory,
  });

  // Load the Python-trained Contextual Bandit Q-table into the live pet brain
  try {
    const res = await fetch("assets/brain_memory.json");
    if (res.ok) {
      const mem = await res.json();
      sim.brain.loadMemory(mem);
    }
  } catch {
    // Runs smoothly with pure Utility AI if memory file is absent
  }

  // Merge user-persisted Q-table & drives from disk (Tauri) or localStorage (preview)
  try {
    let persisted = null;
    if (tauriCore) {
      persisted = await invoke("load_brain_memory");
    } else {
      const raw = localStorage.getItem(BRAIN_STORAGE_KEY);
      if (raw) persisted = JSON.parse(raw);
    }
    if (persisted) {
      sim.brain.loadMemory(persisted, { merge: true });
    }
  } catch {
    // Corrupted saved memory never crashes the app
  }

  // Save gentle drive progression periodically every 30s
  setInterval(() => {
    if (sim) scheduleSaveBrainMemory(sim.brain.getMemory());
  }, 30_000);

  if (isPreview) {
    sim.setActiveWindow(getPreviewWindowBounds());
    window.addEventListener("keydown", (e) => {
      if (!sim || sim.state.state === "sleep") return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const dir = e.key === "ArrowLeft" ? -1 : 1;
        sim.requestFacing(dir);
        sim.state.targetX = Math.max(84, Math.min(viewW - 84, sim.state.x + dir * 130));
        sim.state.onArrive = null;
        sim.state.state = "walk";
      }
    });
    document.addEventListener("fullscreenchange", () => {
      sim?.setFullscreen(Boolean(document.fullscreenElement));
    });
  }

  window.__COZY_DEBUG__ = () =>
    sim.brain.explain(sim.state.contextMode, sim.state.quietMode, true);

  listen("pet-adopted", (profile) => {
    sim.setProfile(profile);
    sim.greetOnLaunch(true);
    pushHitboxes(true);
  });
  listen("os-snapshot", (snap) => {
    if (snap?.mode) {
      sim.applyOsContext(
        snap.mode,
        snap.app_name || "",
        snap.window_bounds,
        snap.is_fullscreen
      );
    }
  });
  listen("cursor-pos", (pos) => {
    if (pos) sim.updateCursor(pos.x, pos.y);
  });

  sim.greetOnLaunch(false);
  positionMenus();
  updateHud();
  pushHitboxes(true);
  try {
    render(performance.now());
  } catch (err) {
    console.error("Cozy Companion initial render error:", err);
  }
  lastFrameMs = performance.now();
  scheduleNextLoop();
}

boot().catch((err) => console.error("Cozy Companion boot error:", err));
