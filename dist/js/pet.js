/** Cozy Companion core pet simulation engine (pure JS, DOM-free, testable in Node).
 *
 * Driven by a real Utility AI brain (dist/js/brain.js) with species temperaments,
 * anti-loop memory, smooth spring/easing motion, and squash-and-stretch physics.
 */

import { CONFIG, computeLayout } from "./config.js";
import { createPetBrain } from "./brain.js";
import { COAT_OPTIONS, COAT_PALETTES } from "./rig.js";
import { createAnimationController } from "./animation_controller.js";

const PROTECTED_FROM_CONTEXT = new Set([
  "eat",
  "drink",
  "chase",
  "fetch",
  "carry",
  "climb",
  "perch",
  "perch_sleep",
  "freeze",
  "scared",
  "drag",
  "drop",
]);

export function createPetSimulation({
  profile = { pet_type: "dog", name: "Buddy", affection: 0 },
  width = 1280,
  height = 800,
  now = Date.now,
  rng = Math.random,
  audio = null,
  onProfileChange = null,
  onMemoryChange = null,
} = {}) {
  const cleanProfile = sanitizeProfile(profile);
  const layout = computeLayout(width, height);
  const brain = createPetBrain({ species: cleanProfile.pet_type, rng, onMemoryChange });
  const animator = createAnimationController({ initialState: "idle" });
  const sfx = audio || {
    doorCreak() {},
    happyChirp() {},
    squeak() {},
    pop() {},
    knock() {},
  };

  function sanitizeProfile(p) {
    const type = p?.pet_type === "cat" ? "cat" : "dog";
    const fallbackName = type === "cat" ? CONFIG.defaults.catName : CONFIG.defaults.dogName;
    const rawName = String(p?.name ?? fallbackName).trim().slice(0, CONFIG.defaults.maxNameLen);
    const affection = Math.max(0, Math.min(CONFIG.limits.maxAffection, Number(p?.affection) || 0));
    const quiet_mode = Boolean(p?.quiet_mode);
    const allowedCoats = COAT_OPTIONS[type];
    const coat = allowedCoats.includes(p?.coat) ? p.coat : allowedCoats[0];
    return { pet_type: type, name: rawName || fallbackName, affection, quiet_mode, coat };
  }

  const state = {
    profile: cleanProfile,
    layout,

    // Pet transform & butter-smooth spring physics
    x: layout.house.x + layout.house.w * 0.52,
    y: layout.floorY + CONFIG.physics.petGroundYOffset,
    vx: 0,
    vy: 0,
    facing: 1,              // 1 = right, -1 = left
    visualFacing: 1,        // smoothly interpolated turn-around flip
    isTurning: false,       // 3-phase real-life pivot turn (slow -> front pivot -> launch)
    turnProgress: 0,
    turnDurationMs: 280,
    turnFromFacing: 1,
    turnToFacing: 1,
    turnPhase: "idle",      // "idle" | "slow" | "pivot" | "launch"
    scaleX: 1,              // squash-and-stretch spring X
    scaleY: 1,              // squash-and-stretch spring Y
    scaleVx: 0,
    scaleVy: 0,
    tilt: 0,                // smooth interpolated body tilt (radians)
    headTilt: 0,            // independent head tilt toward cursor / mood (radians)
    headNod: 0,             // independent head bob/nod (px)
    headShiftX: 0,          // subtle horizontal head peek toward cursor (px)
    tailPhase: 0,           // tail wag / body sway phase
    tailSway: 0,            // smooth horizontal body/tail shear
    shadowScale: 1,         // ground shadow shrinks naturally during hops
    petAlpha: 1,            // fades smoothly when entering/exiting house
    seatOffsetY: 0,         // smoothly settles onto couch cushion (-38) vs floor (0)
    visualSize: 154,        // smoothly scales between floor (154) and couch (132)
    lampGlowAlpha: 0,       // smooth warm lamp light pool fade
    sleepGlowAlpha: 0,      // smooth doorway lantern glow fade
    vibeAmp: 0,             // smooth ramp in/out of music bounce
    targetX: null,
    onArrive: null,
    moveSpeedOverride: null,

    // Core state machine
    state: "idle", // idle|walk|chase|fetch|carry|eat|drink|couch|sleep|happy|knock|copy|watch|music|spin|flop|climb|perch|perch_sleep|freeze|scared|drag|drop
    stateTimerMs: 0,
    walkPhase: 0,
    breathPhase: 0,
    blinkTimerMs: 2800 + rng() * 2400,
    blinking: false,
    brainDecisionTimerMs: brain.nextDecisionDelayMs(false),
    mood: "content",
    lastDecision: null,
    lookTurnTimerMs: 0,
    isZooming: false,

    // Window climbing, drag-drop, & startle/shake reactions
    activeWindow: null,     // { x, y, w, h } | null
    climbArc: null,         // { startX, startY, endX, endY, progress, durationMs, peakLift, napOnLand, freezeOnLand }
    perch: null,            // { minX, maxX, y, patrolDir, phase, moodHopTimerMs, zzzTimerMs }
    dragSwing: 0,           // pendulum tilt while carried/dragged
    lastDragX: 0,
    shiverAmp: 0,           // trembles smoothly when scared/freezing/window shaken
    shakeCount: 0,          // consecutive jolts on the active window
    lastShakeMs: -Infinity,
    alertIcon: null,        // null | "!" | "?" | "sweat"
    alertTimerMs: 0,
    shockPulse: 0,          // expanding startle ring alpha/progress

    // Sleep & lamp & quiet (quietMode now persists in profile.json!)
    sleepByUser: false,
    sleepByContext: false,
    quietMode: Boolean(cleanProfile.quiet_mode),
    lampOn: false,
    isFullscreen: false,
    houseEnvAlpha: 1,       // 1 on desktop/normal, fades smoothly to 0 in fullscreen (only couch remains)

    // Context awareness (with smart coding + music blending!)
    contextMode: "idle", // idle|coding|video|meeting|music
    contextApp: "",
    lastCodingMs: -Infinity,
    codingWithMusic: false,
    lastKnockMs: -Infinity,

    // Affection cooldown
    lastAffectionMs: -Infinity,

    // Menus & speech bubble (with smooth pop-in animation state)
    openMenu: null, // null | "house" | "food"
    bubble: "",
    bubbleTimerMs: 0,
    bubbleAgeMs: 0,
    msgIdx: 0,

    // Toys & fetch physics
    heldToy: null, // null | "bone" | "ball" | "bear"
    thrownToy: null, // { kind, x, y, vx, vy, onFloor, rot }
    carryingToy: null,
    cursorX: layout.width * 0.5,
    cursorY: layout.floorY - 120,

    // Capped particle & kibble lists
    kibble: [],
    spilledKibble: 0,
    pendingKibbleDrops: 0,
    kibbleDropTimerMs: 0,
    hearts: [],
    sparkles: [],
    dust: [], // { x, y, vx, vy, life, maxLife, r }
    notes: [], // { x, y, vy, phase, glyph, life, maxLife }
    splashes: [], // { x, y, vx, vy, life, maxLife }
    boopRings: [], // { x, y, life, maxLife }
    zzz: [],
    treat: null, // { x, y, vy, settled }
    zzzSpawnTimerMs: 0,
    noteSpawnTimerMs: 0,
    vibePhase: 0,
    spinPhase: 0,
    eatBiteTimerMs: 0,
    pawDustTimerMs: 0,
    lastKnockBeat: 0,
    lastMessages: {}, // category -> last picked string (no immediate repeats!)
  };

  const FUN_LINES = {
    sleep: ["*yaaawn...* nap time.", "*curl curl* goodnight.", "Do not disturb, dreaming of snacks.", "Zzz mode activated."],
    wake: ["Good morning!", "*biiig stretch* Ready!", "I dreamed of giant bones!", "Oh hi! What did I miss?"],
    eat: ["Yum! Thank you!", "Cronch cronch cronch!", "Chef's kiss!", "Best kibble ever!"],
    drink: ["Fresh water!", "*slurp slurp* Ahh!", "Hydration check!", "So crisp!"],
    catch: ["Good catch!", "I'm basically a pro athlete.", "Look what I got!", "Zoom-caught it!"],
    spin: ["Where'd my tail go?!", "Almost got it!", "SPEEEEN!", "Tail: 1, Me: 0."],
    flop: ["Belly tax is due.", "I have melted.", "Gravity wins today.", "Too cozy to stand."],
    boop: ["BOOP!", "Hey! My snoot!", "*sneeze* Bless me!", "Boop received!"],
  };

  function pickLine(category) {
    const pool = FUN_LINES[category];
    if (!pool || pool.length === 0) return "";
    if (pool.length === 1) return pool[0];
    const prev = state.lastMessages[category];
    const choices = pool.filter((m) => m !== prev);
    const chosen = choices[Math.floor(rng() * choices.length)] || pool[0];
    state.lastMessages[category] = chosen;
    return chosen;
  }

  function triggerSquash(sx, sy) {
    state.scaleX = sx;
    state.scaleY = sy;
  }

  function say(text, durationMs = CONFIG.limits.bubbleDurationMs) {
    state.bubble = text;
    state.bubbleTimerMs = durationMs;
    state.bubbleAgeMs = 0;
  }

  function setState(next, durationMs = 0) {
    state.state = next;
    state.stateTimerMs = durationMs;
    if (next !== "walk" && next !== "chase" && next !== "fetch") {
      state.targetX = null;
      state.onArrive = null;
      state.moveSpeedOverride = null;
      state.isZooming = false;
    }
  }

  function spawnHeart(ox = 0, oy = -112) {
    if (state.hearts.length >= CONFIG.limits.maxHearts) state.hearts.shift();
    state.hearts.push({
      x: state.x + ox + (rng() - 0.5) * 28,
      y: state.y + oy,
      phase: rng() * Math.PI * 2,
      vy: -34 - rng() * 18,
      life: 0,
      maxLife: 1350 + rng() * 450,
    });
  }

  function spawnSparkle(ox = 0, oy = -88) {
    if (state.sparkles.length >= CONFIG.limits.maxSparkles) state.sparkles.shift();
    state.sparkles.push({
      x: state.x + ox + (rng() - 0.5) * 56,
      y: state.y + oy + (rng() - 0.5) * 28,
      life: 0,
      maxLife: 720 + rng() * 350,
      size: rng() > 0.5 ? 5 : 3,
    });
  }

  function spawnZzz() {
    if (state.zzz.length >= CONFIG.limits.maxZzz) state.zzz.shift();
    state.zzz.push({
      x: state.layout.house.x + state.layout.house.w * 0.64 + (rng() - 0.5) * 14,
      y: state.layout.house.y + state.layout.house.h * 0.34,
      vy: -24,
      life: 0,
      maxLife: 1950,
    });
  }

  function spawnDust(ox = 0, count = 2) {
    for (let i = 0; i < count; i++) {
      if (state.dust.length >= 16) state.dust.shift();
      state.dust.push({
        x: state.x + ox + (rng() - 0.5) * 18,
        y: state.layout.floorY - 2,
        vx: (rng() - 0.5) * 42 - state.facing * 18,
        vy: -14 - rng() * 18,
        life: 0,
        maxLife: 420 + rng() * 200,
        r: 4 + rng() * 4,
      });
    }
  }

  function spawnSplash(ox = -16) {
    for (let i = 0; i < 2; i++) {
      if (state.splashes.length >= 12) state.splashes.shift();
      state.splashes.push({
        x: state.x + ox + (rng() - 0.5) * 12,
        y: state.layout.waterBowl.y + 10,
        vx: (rng() - 0.5) * 46,
        vy: -65 - rng() * 30,
        life: 0,
        maxLife: 420,
      });
    }
  }

  function spawnBoopRing(ox = 0, oy = -88) {
    if (state.boopRings.length >= 4) state.boopRings.shift();
    state.boopRings.push({ x: state.x + ox, y: state.y + oy, life: 0, maxLife: 440 });
  }

  function requestFacing(newFacing) {
    const dir = newFacing >= 0 ? 1 : -1;
    if (state.isTurning && state.turnToFacing === dir) return;
    if (!state.isTurning && state.facing === dir) return;
    state.isTurning = true;
    state.turnProgress = 0;
    state.turnFromFacing = state.facing;
    state.turnToFacing = dir;
    state.turnPhase = "slow";
    state.turnDurationMs = Math.abs(state.vx) > 90 ? 310 : 250;
    // Brief anticipation crouch into the turn
    triggerSquash(0.95, 0.93);
    if (Math.abs(state.vx) > 75) {
      spawnDust(-state.facing * 14, 2);
    }
  }

  function hop(power = 1) {
    const temp = brain.getTemperament();
    if (state.y >= state.layout.floorY + CONFIG.physics.petGroundYOffset - 2) {
      state.vy = CONFIG.physics.jumpImpulse * temp.hopMul * power;
      // Playful anticipation stretch upward on takeoff
      triggerSquash(0.86, 1.16);
      spawnDust(0, 2);
    }
  }

  function walkTo(tx, onArrive = null, speedOverride = null) {
    if (
      state.state === "climb" ||
      state.state === "perch" ||
      state.state === "perch_sleep" ||
      state.state === "freeze" ||
      state.state === "scared" ||
      state.state === "drag" ||
      state.state === "drop"
    ) {
      state.climbArc = null;
      state.perch = null;
      state.shiverAmp = 0;
      state.y = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    }
    const minX = 64;
    const maxX = state.layout.width - 64;
    state.targetX = Math.max(minX, Math.min(maxX, tx));
    state.onArrive = onArrive;
    state.moveSpeedOverride = speedOverride;
    state.state = "walk";
    state.stateTimerMs = 0;
  }

  function updateLamp() {
    state.lampOn = state.state === "sleep" || state.state === "couch";
  }

  // --- Organic Autonomous Brain Execution ---

  function executeBrainDecision() {
    const canKnock =
      !state.quietMode && now() - state.lastKnockMs >= CONFIG.limits.knockCooldownMs;
    const decision = brain.decide({
      contextMode: state.contextMode,
      quietMode: state.quietMode,
      canKnock,
      hasWindow: Boolean(state.activeWindow),
    });
    state.lastDecision = decision;
    state.mood = decision.mood;

    const minFreeX = state.layout.foodBowl.x + state.layout.foodBowl.w + 46;
    const maxFreeX = state.layout.couch.x - 56;
    const span = Math.max(0, maxFreeX - minFreeX);
    const temp = brain.getTemperament();

    switch (decision.action) {
      case "stroll": {
        if (span > 40) {
          // Bias toward the species' cozy preferred zone with smooth organic variance
          const bias = temp.preferredSpot + (rng() - 0.5) * 0.55;
          const clamped = Math.max(0.05, Math.min(0.95, bias));
          walkTo(minFreeX + clamped * span);
        }
        break;
      }
      case "look_around": {
        state.facing *= -1;
        state.lookTurnTimerMs = 1100 + rng() * 900;
        triggerSquash(1.03, 0.97);
        break;
      }
      case "playful_hop": {
        hop(0.72);
        spawnSparkle(0, -104);
        if (rng() < 0.45) spawnHeart(0, -118);
        setState("happy", 1200);
        break;
      }
      case "zoomies": {
        if (span > 120) {
          state.isZooming = true;
          const farX =
            state.x < (minFreeX + maxFreeX) * 0.5 ? maxFreeX - 18 : minFreeX + 18;
          hop(0.65);
          walkTo(
            farX,
            () => {
              state.isZooming = false;
              triggerSquash(1.14, 0.88);
              setState("happy", 1100);
              spawnSparkle(0, -92);
            },
            CONFIG.physics.runSpeed * temp.runSpeedMul
          );
        }
        break;
      }
      case "sniff_bowl": {
        if (state.isFullscreen) {
          walkTo(84 + rng() * Math.max(80, state.layout.couch.x - 140));
          break;
        }
        const goFood = brain.drives.hunger >= brain.drives.thirst;
        const target = goFood
          ? state.layout.foodBowl.x + state.layout.foodBowl.w * 0.5 + 38
          : state.layout.waterBowl.x + state.layout.waterBowl.w * 0.5 + 34;
        walkTo(target, () => {
          state.facing = -1;
          setState("watch", 1800);
          triggerSquash(1.04, 0.96);
        });
        break;
      }
      case "visit_couch": {
        walkTo(state.layout.couch.x + state.layout.couch.w * 0.48, () => {
          setState("couch", 0);
          updateLamp();
        });
        break;
      }
      case "climb_window": {
        // Stay roaming along the bottom floor automatically; window climb is manual-only.
        walkTo(84 + rng() * Math.max(80, state.layout.couch.x - 140));
        break;
      }
      case "code_knock": {
        if (canKnock) {
          state.lastKnockMs = now();
          state.lastKnockBeat = 0;
          setState("knock", CONFIG.limits.knockDurationMs);
          sfx.knock();
          say("Knock knock! Water break?", 4000);
        }
        break;
      }
      case "code_copy": {
        setState("copy", CONFIG.limits.copyDurationMs);
        break;
      }
      case "code_watch": {
        setState("watch", CONFIG.limits.watchDurationMs);
        break;
      }
      case "cozy_nap": {
        goToSleep(false);
        break;
      }
      default:
        // rest_idle: stay serene and breathe naturally
        break;
    }

    state.brainDecisionTimerMs = brain.nextDecisionDelayMs(decision.action === "rest_idle");
  }

  // --- Public User Actions ---

  function greetOnLaunch(isFirstAdopt = false) {
    state.x = state.layout.house.x + state.layout.house.w * 0.52;
    state.y = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    setState("happy", CONFIG.limits.happyDurationMs);
    hop(0.95);
    sfx.happyChirp(state.profile.pet_type);
    spawnHeart(0, -120);
    spawnSparkle(0, -90);
    say(
      isFirstAdopt
        ? `Hi! I'm ${state.profile.name}!`
        : `Welcome back! ${state.profile.name} missed you.`
    );
  }

  function clickWaterBowl() {
    state.openMenu = null;
    if (state.heldToy) return;
    if (state.state === "sleep") wakeUp();
    brain.notifyInteraction("drink");
    const tx = state.layout.waterBowl.x + state.layout.waterBowl.w * 0.5 + 34;
    walkTo(tx, () => {
      state.facing = -1;
      setState("drink", CONFIG.limits.drinkDurationMs);
      triggerSquash(1.06, 0.94);
    });
  }

  function clickFoodBowl() {
    if (state.heldToy) return;
    if (state.state === "sleep") {
      state.openMenu = null;
      wakeUp();
      return;
    }
    state.openMenu = state.openMenu === "food" ? null : "food";
  }

  function dropPedigree() {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    brain.notifyInteraction("feed");
    const room = CONFIG.limits.maxKibble - state.kibble.length - state.pendingKibbleDrops;
    const toAdd = Math.max(0, Math.min(CONFIG.limits.kibblePerDrop, room));
    state.pendingKibbleDrops += toAdd;
    state.kibbleDropTimerMs = 0;
    const tx = state.layout.foodBowl.x + state.layout.foodBowl.w * 0.5 + 38;
    walkTo(tx, () => {
      state.facing = -1;
      setState("eat", 3400);
      state.eatBiteTimerMs = 380;
      triggerSquash(1.07, 0.93);
    });
  }

  function pickToy(kind = "bone") {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    brain.notifyInteraction("play");
    state.thrownToy = null;
    state.carryingToy = null;
    state.heldToy = kind;
    hop(0.55);
    setState("chase", 0);
    say("Move your cursor, click to throw!", 4200);
  }

  let lastCursorTurnMs = 0;
  function updateCursor(x, y) {
    const nx = Math.max(0, Math.min(state.layout.width, x));
    const ny = Math.max(0, Math.min(state.layout.height, y));
    const moved = Math.abs(nx - state.cursorX) >= 4 || Math.abs(ny - state.cursorY) >= 4;
    state.cursorX = nx;
    state.cursorY = ny;

    // Gentle cursor tracking when idle or watching: look toward the cursor without jittering
    if (
      moved &&
      !state.heldToy &&
      !state.isTurning &&
      (state.state === "idle" || state.state === "watch")
    ) {
      const now = Date.now();
      const dx = nx - state.x;
      if (Math.abs(dx) >= 65 && now - lastCursorTurnMs >= 650) {
        const wantFacing = dx > 0 ? 1 : -1;
        if (wantFacing !== state.facing) {
          lastCursorTurnMs = now;
          requestFacing(wantFacing);
        }
      }
    }
  }

  function throwHeldToy(x = state.cursorX, y = state.cursorY) {
    if (!state.heldToy) return false;
    const kind = state.heldToy;
    state.heldToy = null;
    const targetX = Math.max(48, Math.min(state.layout.width - 48, x));
    const throwVx = Math.max(-280, Math.min(280, (targetX - state.x) * 0.55));
    state.thrownToy = {
      kind,
      x: targetX,
      y: Math.min(y, state.layout.floorY - 24),
      vx: throwVx * 0.35,
      vy: -145,
      rot: 0,
      onFloor: false,
    };
    sfx.pop();
    setState("fetch", 0);
    say("");
    return true;
  }

  function clickHouseLeft() {
    if (state.heldToy) return;
    if (state.state === "sleep") {
      wakeUp();
      return;
    }
    state.openMenu = state.openMenu === "house" ? null : "house";
  }

  function clickHouseRight() {
    state.openMenu = null;
    if (state.heldToy) return;
    if (state.state === "sleep") {
      wakeUp();
    } else {
      goToSleep(true);
    }
  }

  function goToSleep(byUser = true) {
    state.openMenu = null;
    state.sleepByUser = byUser;
    state.sleepByContext = !byUser;
    brain.notifyInteraction("sleep");
    say(pickLine("sleep"), 2400);
    const tx = state.layout.house.x + state.layout.house.w * 0.52;
    walkTo(tx, () => {
      setState("sleep", 0);
      state.zzzSpawnTimerMs = 450;
      triggerSquash(1.12, 0.88);
      updateLamp();
    });
  }

  function wakeUp() {
    state.sleepByUser = false;
    state.sleepByContext = false;
    state.zzz.length = 0;
    setState("happy", CONFIG.limits.happyDurationMs);
    triggerSquash(1.22, 0.78); // cozy morning stretch-bow!
    hop(0.9);
    sfx.happyChirp(state.profile.pet_type);
    spawnHeart(0, -118);
    spawnSparkle(-14, -96);
    spawnSparkle(16, -92);
    say("Good morning!");
    updateLamp();
  }

  function clickPet() {
    state.openMenu = null;
    if (state.heldToy) return;
    if (state.state === "sleep") return;
    const t = now();
    brain.notifyInteraction("pet");
    if (state.state === "perch") {
      brain.learn(0.65, state.contextMode, "climb_window");
    } else if (state.state === "copy" || state.state === "watch") {
      brain.learn(0.35, state.contextMode, state.state === "copy" ? "code_copy" : "code_watch");
    }
    sfx.happyChirp(state.profile.pet_type);
    spawnHeart(-10, -116);
    spawnHeart(14, -108);
    spawnSparkle(0, -96);
    hop(0.8);

    const msg = CONFIG.petMessages[state.msgIdx % CONFIG.petMessages.length];
    state.msgIdx += 1;
    say(msg);

    if (t - state.lastAffectionMs >= CONFIG.limits.affectionCooldownMs) {
      state.lastAffectionMs = t;
      if (state.profile.affection < CONFIG.limits.maxAffection) {
        state.profile.affection = Math.min(
          CONFIG.limits.maxAffection,
          state.profile.affection + CONFIG.limits.affectionGain
        );
        if (onProfileChange) onProfileChange({ ...state.profile });
      }
    }
    if (state.state === "idle" || state.state === "watch" || state.state === "copy") {
      setState("happy", CONFIG.limits.happyDurationMs);
    }
  }

  function clickCouch() {
    state.openMenu = null;
    if (state.heldToy) return;
    if (state.state === "sleep") wakeUp();
    const tx = state.layout.couch.x + state.layout.couch.w * 0.48;
    walkTo(tx, () => {
      setState("couch", 0);
      triggerSquash(1.08, 0.92);
      updateLamp();
    });
  }

  function toggleQuietMode() {
    state.openMenu = null;
    state.quietMode = !state.quietMode;
    state.profile.quiet_mode = state.quietMode;
    if (state.quietMode && state.state === "knock") {
      brain.learn(-0.55, state.contextMode, "code_knock");
    }
    if (onProfileChange) onProfileChange({ ...state.profile });
    say(state.quietMode ? "Quiet mode on" : "Sounds on", 2400);
  }

  function cycleCoat() {
    state.openMenu = null;
    const list = COAT_OPTIONS[state.profile.pet_type] || COAT_OPTIONS.dog;
    const idx = Math.max(0, list.indexOf(state.profile.coat));
    const next = list[(idx + 1) % list.length];
    state.profile.coat = next;
    hop(0.6);
    spawnSparkle(0, -96);
    if (onProfileChange) onProfileChange({ ...state.profile });
    say(`${COAT_PALETTES[next].label} coat!`, 2200);
    return next;
  }

  function tossTreat(targetX = null) {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    const minX = state.layout.foodBowl.x + 20;
    const maxX = state.layout.couch.x - 40;
    const tx =
      typeof targetX === "number"
        ? Math.max(80, Math.min(state.layout.width - 80, targetX))
        : minX + rng() * Math.max(60, maxX - minX);
    state.treat = {
      x: tx,
      y: state.layout.floorY - 120,
      vy: -60,
      settled: false,
    };
    sfx.pop();
    walkTo(tx, () => {
      state.treat = null;
      triggerSquash(1.12, 0.88);
      spawnSparkle(0, -76);
      spawnHeart(0, -110);
      sfx.happyChirp(state.profile.pet_type);
      setState("happy", 1600);
      say("Ooh, yummy treat!");
      brain.notifyInteraction("feed");
    }, CONFIG.physics.runSpeed * 0.72);
  }

  function triggerZoomies() {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    const minFreeX = state.layout.foodBowl.x + state.layout.foodBowl.w + 46;
    const maxFreeX = state.layout.couch.x - 56;
    const farX = state.x < (minFreeX + maxFreeX) * 0.5 ? maxFreeX - 18 : minFreeX + 18;
    const temp = brain.getTemperament();
    state.isZooming = true;
    hop(0.75);
    say(state.profile.pet_type === "cat" ? "Zoomies!" : "Wheee!");
    walkTo(
      farX,
      () => {
        state.isZooming = false;
        triggerSquash(1.16, 0.86);
        spawnDust(0, 4);
        spawnSparkle(0, -94);
        setState("happy", 1200);
      },
      CONFIG.physics.runSpeed * temp.runSpeedMul * 1.15
    );
  }

  function doStretch() {
    state.openMenu = null;
    if (state.state === "sleep") return;
    triggerSquash(1.22, 0.78);
    spawnSparkle(0, -86);
    setState("happy", 1100);
    say(state.profile.pet_type === "cat" ? "Biiig stretch..." : "Nice stretch!", 2200);
  }

  function bellyRub() {
    state.openMenu = null;
    if (state.state === "sleep") return;
    hop(0.95);
    triggerSquash(1.12, 0.9);
    sfx.happyChirp(state.profile.pet_type);
    for (let i = 0; i < 4; i++) spawnHeart((i - 1.5) * 14, -108 - i * 4);
    for (let i = 0; i < 5; i++) spawnSparkle((i - 2) * 12, -88);
    setState("happy", 2200);
    say(state.profile.pet_type === "cat" ? "Purrrrr... bliss!" : "Best belly rub ever!");
    brain.notifyInteraction("pet");
  }

  let lastRubMs = 0;
  function rubPet() {
    if (state.state === "sleep" || state.heldToy) return;
    const t = now();
    if (t - lastRubMs < 240) return;
    lastRubMs = t;
    spawnSparkle((rng() - 0.5) * 28, -98);
    triggerSquash(1.04, 0.96);
    if (rng() < 0.35) spawnHeart(0, -116);
  }

  function tailChase() {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    state.spinPhase = 0;
    setState("spin", 1900);
    hop(0.6);
    spawnDust(0, 3);
    sfx.happyChirp(state.profile.pet_type);
    say(pickLine("spin"), 2400);
  }

  function bellyFlop() {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    setState("flop", 2300);
    triggerSquash(1.24, 0.72);
    spawnDust(0, 3);
    say(pickLine("flop"), 2500);
  }

  function boopNose() {
    state.openMenu = null;
    if (state.state === "sleep") return;
    hop(0.55);
    triggerSquash(0.9, 1.12);
    spawnBoopRing(state.facing * 12, -88);
    spawnHeart(0, -120);
    sfx.squeak();
    setState("happy", 1200);
    say(pickLine("boop"), 2100);
  }

  function sanitizeWindowBounds(bounds) {
    if (!bounds || typeof bounds !== "object") return null;
    const x = Number(bounds.x);
    const y = Number(bounds.y);
    const w = Number(bounds.w);
    const h = Number(bounds.h);
    if (![x, y, w, h].every(Number.isFinite)) return null;
    if (w < 180 || h < 80) return null;
    const minY = 90;
    const maxY = state.layout.floorY - 72;
    if (y > maxY) return null;
    const cx = Math.max(20, Math.min(state.layout.width - 180, x));
    const cy = Math.max(minY, Math.min(maxY, y));
    const cw = Math.max(160, Math.min(state.layout.width - cx - 20, w));
    return { x: cx, y: cy, w: cw, h };
  }

  function showAlert(icon, durationMs = 1200) {
    state.alertIcon = icon;
    state.alertTimerMs = durationMs;
  }

  function isOnWindow() {
    return (
      state.state === "perch" ||
      state.state === "perch_sleep" ||
      state.state === "freeze" ||
      state.state === "scared"
    );
  }

  function startleOnWindow(intensity = 1, reason = "move") {
    if (!isOnWindow()) return false;
    const t = now();
    if (t - state.lastShakeMs < 3500) {
      state.shakeCount += 1;
    } else {
      state.shakeCount = 1;
    }
    state.lastShakeMs = t;
    state.shiverAmp = Math.min(1.2, Math.max(state.shiverAmp, intensity));
    state.shockPulse = 1.0;

    if (intensity >= 0.85 || state.shakeCount >= 2) {
      showAlert("!", 1350);
      sfx.squeak();
      triggerSquash(0.84, 1.18);
      spawnDust(0, 2);
      setState("scared", 1150);
      const lines =
        reason === "shake"
          ? ["Whoa! Earthquake!", "Hold still, hold still!", "Eek! Tab is shaking!"]
          : ["Whoa! Hey, we moved!", "Eek! Don't slide my perch!"];
      say(lines[Math.floor(rng() * lines.length)], 2200);
      if (state.shakeCount >= 3 || intensity >= 1.25) {
        state.shakeCount = 0;
        dropFromWindow(true);
      }
      return true;
    }

    // Mild nudge: brief balance wobble without full panic
    showAlert("?", 900);
    triggerSquash(1.08, 0.92);
    if (state.state === "perch_sleep") {
      setState("perch", 0);
      say("Mmm? Did the tab move?", 1800);
    } else {
      say("Whoa, steady!", 1600);
    }
    return true;
  }

  function triggerHarmlessEvent(level = 1) {
    if (state.state === "sleep") return false;
    if (level <= 1) {
      animator.transition("curious", { force: true });
      showAlert("?", 1000);
      state.facing *= -1;
      say(state.profile.pet_type === "cat" ? "*ear twitch* Huh?" : "*head tilt* What's that?", 1800);
      return "curious";
    }
    if (level === 2) {
      animator.transition("surprise", { force: true });
      showAlert("!", 1000);
      triggerSquash(0.88, 1.14);
      hop(0.55);
      say("Whoa! A surprise!", 1800);
      return "surprise";
    }
    animator.transition("fear_retreat", { force: true });
    showAlert("sweat", 1400);
    state.shiverAmp = 0.6;
    say("Eek! Hiding for a sec...", 2200);
    if (isOnWindow()) dropFromWindow(true);
    return "fear_retreat";
  }

  function setActiveWindow(bounds) {
    const prev = state.activeWindow;
    const clean = sanitizeWindowBounds(bounds);
    state.activeWindow = clean;
    if (!isOnWindow()) return;

    if (!clean) {
      // Window closed: glide calmly down to the floor without triggering fear
      dropFromWindow(false);
      return;
    }
    if (state.perch) {
      const dx = prev ? clean.x - prev.x : 0;
      state.perch.minX = clean.x + 56;
      state.perch.maxX = Math.max(state.perch.minX, clean.x + clean.w - 56);
      state.perch.y = clean.y;
      state.x = Math.max(state.perch.minX, Math.min(state.perch.maxX, state.x + dx));
      // Normal window movement NEVER triggers fear — pet calmly rides along!
    }
  }

  function triggerWindowShake() {
    if (!isOnWindow()) {
      say("Climb onto a window first!", 1800);
      return false;
    }
    return startleOnWindow(0.95, "shake");
  }

  function perchMoodLine(mood, type) {
    if (mood === "playful") return type === "cat" ? "High-ground zoomies!" : "Ooh, best seat in town!";
    if (mood === "curious") return "Watching your tabs!";
    if (mood === "sleepy" || mood === "cozy") return "Cozy window perch...";
    return "Nice view up here!";
  }

  function climbWindow(customBounds = null, options = {}) {
    state.openMenu = null;
    if (state.state === "sleep") wakeUp();
    if (isOnWindow()) {
      dropFromWindow(false);
      return false;
    }
    const targetWin = sanitizeWindowBounds(customBounds) || state.activeWindow;
    if (!targetWin) {
      say("No window edge to climb!", 2000);
      return false;
    }
    state.activeWindow = targetWin;
    const landMinX = targetWin.x + 56;
    const landMaxX = Math.max(landMinX, targetWin.x + targetWin.w - 56);
    const landX = Math.max(
      landMinX,
      Math.min(
        landMaxX,
        typeof options.landX === "number"
          ? options.landX
          : state.x < landMinX
          ? landMinX + 24
          : state.x > landMaxX
          ? landMaxX - 24
          : state.x
      )
    );
    const landY = targetWin.y;
    const dist = Math.hypot(landX - state.x, landY - state.y);
    const roll = rng();
    const napOnLand =
      options.forceNap === true ||
      ((state.mood === "sleepy" || state.mood === "cozy") && roll < 0.55) ||
      (options.allowRandomNap !== false && roll < 0.22);
    const freezeOnLand =
      options.forceFreeze === true || (!napOnLand && options.allowRandomFreeze === true && roll > 0.62);

    state.facing = landX >= state.x ? 1 : -1;
    state.climbArc = {
      startX: state.x,
      startY: state.y,
      endX: landX,
      endY: landY,
      progress: 0,
      durationMs: Math.max(540, Math.min(920, 420 + dist * 0.62)),
      peakLift: Math.max(56, Math.min(130, Math.abs(state.y - landY) * 0.28 + 48)),
      napOnLand,
      freezeOnLand,
    };
    state.perch = {
      minX: landMinX,
      maxX: landMaxX,
      y: landY,
      patrolDir: rng() > 0.5 ? 1 : -1,
      phase: 0,
      moodHopTimerMs: 2600 + rng() * 1800,
      zzzTimerMs: 1400,
    };
    state.vx = 0;
    state.vy = 0;
    state.shiverAmp = 0;
    // Playful anticipation crouch before launch!
    triggerSquash(1.16, 0.84);
    spawnDust(0, 3);
    sfx.pop();
    setState("climb", 0);
    return true;
  }

  function dropFromWindow(scared = false) {
    if (state.state !== "climb" && !isOnWindow()) return false;
    const groundY = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    const landX = Math.max(84, Math.min(state.layout.width - 84, state.x));
    state.climbArc = {
      startX: state.x,
      startY: state.y,
      endX: landX,
      endY: groundY,
      progress: 0,
      durationMs: Math.max(440, Math.min(720, (scared ? 320 : 360) + Math.abs(groundY - state.y) * 0.45)),
      peakLift: scared ? 52 : 36,
      scared,
    };
    state.perch = null;
    if (scared) {
      state.shiverAmp = 0.8;
      showAlert("!", 900);
    } else {
      state.shiverAmp = 0;
    }
    triggerSquash(0.86, 1.16);
    sfx.pop();
    setState("drop", 0);
    return true;
  }

  function startDrag(x, y) {
    if (state.state === "sleep") wakeUp();
    state.openMenu = null;
    state.climbArc = null;
    state.perch = null;
    state.vx = 0;
    state.vy = 0;
    state.lastDragX = x;
    state.dragSwing = 0;
    state.shiverAmp = 0.25;
    showAlert("?", 800);
    triggerSquash(0.92, 1.12);
    sfx.squeak();
    setState("drag", 0);
    state.x = Math.max(40, Math.min(state.layout.width - 40, x));
    state.y = Math.max(72, Math.min(state.layout.floorY + CONFIG.physics.petGroundYOffset, y + 36));
  }

  function moveDrag(x, y) {
    if (state.state !== "drag") return;
    const dx = x - state.lastDragX;
    state.lastDragX = x;
    state.dragSwing = Math.max(-0.42, Math.min(0.42, dx * 0.032));
    if (Math.abs(dx) > 1.2) state.facing = Math.sign(dx);
    state.x = Math.max(40, Math.min(state.layout.width - 40, x));
    state.y = Math.max(72, Math.min(state.layout.floorY + CONFIG.physics.petGroundYOffset, y + 36));
  }

  function endDrag(x, y, windowBounds = state.activeWindow) {
    if (state.state !== "drag") return false;
    state.dragSwing = 0;
    const cleanWin = sanitizeWindowBounds(windowBounds);
    const nearWindowTop =
      cleanWin &&
      x >= cleanWin.x - 24 &&
      x <= cleanWin.x + cleanWin.w + 24 &&
      y >= cleanWin.y - 90 &&
      y <= cleanWin.y + 110;

    if (nearWindowTop) {
      state.activeWindow = cleanWin;
      const landMinX = cleanWin.x + 56;
      const landMaxX = Math.max(landMinX, cleanWin.x + cleanWin.w - 56);
      const landX = Math.max(landMinX, Math.min(landMaxX, x));
      state.perch = {
        minX: landMinX,
        maxX: landMaxX,
        y: cleanWin.y,
        patrolDir: rng() > 0.5 ? 1 : -1,
        phase: 0,
        moodHopTimerMs: 2600 + rng() * 1800,
        zzzTimerMs: 1400,
      };
      state.x = landX;
      state.y = cleanWin.y;
      const roll = rng();
      // Real-animal randomized reaction when placed on a tab/window edge!
      if (roll < 0.34) {
        // Scared freeze! Wide eyes, tiny shiver, cautious pause before relaxing.
        state.shiverAmp = 0.85;
        state.shockPulse = 0.9;
        showAlert("sweat", 1450);
        triggerSquash(1.16, 0.84);
        sfx.squeak();
        setState("freeze", 1450);
        say("Eek! Too high... freezing!", 2200);
      } else if (roll < 0.64 || state.mood === "sleepy" || state.mood === "cozy") {
        // Cozy tab-bar nap!
        state.shiverAmp = 0;
        triggerSquash(1.14, 0.86);
        spawnSparkle(0, -82);
        setState("perch_sleep", 0);
        say("*yaaawn* Oh, warm tab...", 2400);
      } else {
        // Confident perch!
        state.shiverAmp = 0;
        triggerSquash(1.18, 0.82);
        spawnSparkle(0, -88);
        setState("perch", 0);
        say(perchMoodLine(state.mood, state.profile.pet_type), 2400);
      }
      return true;
    }

    // Released in open air: drop smoothly down to the floor
    dropFromWindowOrAir();
    return false;
  }

  function dropFromWindowOrAir() {
    const groundY = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    state.climbArc = {
      startX: state.x,
      startY: state.y,
      endX: Math.max(84, Math.min(state.layout.width - 84, state.x)),
      endY: groundY,
      progress: 0,
      durationMs: Math.max(380, Math.min(680, 280 + Math.abs(groundY - state.y) * 0.5)),
      peakLift: 22,
      scared: Math.abs(groundY - state.y) > 180,
    };
    state.perch = null;
    if (state.climbArc.scared) showAlert("!", 700);
    setState("drop", 0);
  }

  function closeMenus() {
    state.openMenu = null;
  }

  function setProfile(next) {
    state.profile = sanitizeProfile(next);
    brain.setSpecies(state.profile.pet_type);
  }

  function resize(width, height) {
    state.layout = computeLayout(width, height);
    const groundY = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    if (state.state !== "perch" && state.state !== "climb" && state.state !== "drop") {
      state.y = Math.min(state.y, groundY);
    }
    state.x = Math.max(64, Math.min(state.layout.width - 64, state.x));
    if (state.state === "couch") {
      state.x = state.layout.couch.x + state.layout.couch.w * 0.48;
    }
    if (state.state === "sleep") {
      state.x = state.layout.house.x + state.layout.house.w * 0.52;
    }
    if (state.activeWindow) {
      setActiveWindow(state.activeWindow);
    }
  }

  // --- Context Awareness ---

  function setFullscreen(flag) {
    state.isFullscreen = Boolean(flag);
    if (state.isFullscreen && state.openMenu) {
      state.openMenu = null;
    }
  }

  function applyOsContext(mode, appName = "", windowBounds = undefined, isFullscreen = undefined) {
    const prevMode = state.contextMode;
    state.contextMode = mode || "idle";
    state.contextApp = appName;
    if (windowBounds !== undefined) {
      setActiveWindow(windowBounds);
    }
    if (isFullscreen !== undefined) {
      setFullscreen(isFullscreen);
    }

    if (state.contextMode === "meeting" && (state.state === "perch" || state.state === "climb")) {
      dropFromWindow();
      return;
    }
    if (PROTECTED_FROM_CONTEXT.has(state.state)) return;
    if (state.sleepByUser) return;

    if (state.contextMode === "meeting") {
      if (state.state !== "sleep") goToSleep(false);
      return;
    }
    if (prevMode === "meeting" && state.sleepByContext) {
      wakeUp();
      return;
    }

    if (state.contextMode === "video") {
      if (state.state !== "couch") clickCouch();
      return;
    }
    if (prevMode === "video" && state.state === "couch") {
      setState("idle", 0);
      updateLamp();
      return;
    }

    if (state.contextMode === "coding") {
      state.lastCodingMs = now();
      state.codingWithMusic = false;
    }

    if (state.contextMode === "music") {
      // Smart coding+music blend: if you briefly clicked Spotify while coding,
      // stay at the mini laptop and just vibe softly with music notes!
      const recentlyCoding = now() - state.lastCodingMs < 20_000;
      if (recentlyCoding && (state.state === "copy" || state.state === "watch")) {
        state.codingWithMusic = true;
        return;
      }
      if (state.state !== "music") {
        setState("music", 0);
        state.noteSpawnTimerMs = 250;
        say("Vibing with your music!", 2600);
      }
      return;
    }
    if (prevMode === "music" && state.state === "music") {
      state.codingWithMusic = false;
      setState("idle", 0);
      return;
    }

    if (state.contextMode === "coding" && state.state === "idle") {
      const r = rng();
      const canKnock =
        !state.quietMode && now() - state.lastKnockMs >= CONFIG.limits.knockCooldownMs;
      if (r < 0.28 && canKnock) {
        state.lastKnockMs = now();
        state.lastKnockBeat = 0;
        setState("knock", CONFIG.limits.knockDurationMs);
        sfx.knock();
        say("Knock knock! Water break?", 4000);
      } else if (r < 0.64) {
        setState("copy", CONFIG.limits.copyDurationMs);
      } else {
        setState("watch", CONFIG.limits.watchDurationMs);
      }
    }
  }

  // --- Fixed-timestep Butter-Smooth Simulation Tick ---

  function tick(dtMs = 1000 / CONFIG.tickHz) {
    const dt = Math.min(0.08, dtMs / 1000);
    const groundY = state.layout.floorY + CONFIG.physics.petGroundYOffset;
    const temp = brain.getTemperament();

    // Update internal biological drives, mood & reusable animation controller
    brain.updateDrives(dt, state.state);
    state.mood = brain.memory.mood;
    animator.update(dtMs);

    // Dual-harmonic breathing for organic living chest rise
    state.breathPhase += dt * (state.state === "sleep" ? 1.35 : temp.breathRate);

    // Bubble spring pop-in & timer
    if (state.bubbleTimerMs > 0) {
      state.bubbleAgeMs += dtMs;
      state.bubbleTimerMs -= dtMs;
      if (state.bubbleTimerMs <= 0) state.bubble = "";
    }

    // Critically damped squash-and-stretch spring returning smoothly to (1, 1)
    const k = 190;
    const damp = 16;
    state.scaleVx += ((1 - state.scaleX) * k - state.scaleVx * damp) * dt;
    state.scaleVy += ((1 - state.scaleY) * k - state.scaleVy * damp) * dt;
    state.scaleX += state.scaleVx * dt;
    state.scaleY += state.scaleVy * dt;

    // Gentle turn-around look timer
    if (state.lookTurnTimerMs > 0) {
      state.lookTurnTimerMs -= dtMs;
      if (state.lookTurnTimerMs <= 0 && state.state === "idle") {
        state.facing *= -1;
      }
    }

    // Natural blinking
    state.blinkTimerMs -= dtMs;
    if (state.blinkTimerMs <= 0) {
      if (state.blinking) {
        state.blinking = false;
        state.blinkTimerMs = 2400 + rng() * 3400;
      } else {
        state.blinking = true;
        state.blinkTimerMs = 135;
      }
    }

    // Alert & startle pulse decay
    if (state.alertTimerMs > 0) {
      state.alertTimerMs -= dtMs;
      if (state.alertTimerMs <= 0) state.alertIcon = null;
    }
    if (state.shockPulse > 0) {
      state.shockPulse = Math.max(0, state.shockPulse - dt * 1.9);
    }
    if (state.state !== "freeze" && state.state !== "scared" && state.state !== "drag") {
      state.shiverAmp = Math.max(0, state.shiverAmp - dt * 1.4);
    }

    // Vertical hop gravity + soft landing squash (skip while following window climb/perch/drag/drop arc)
    const onWindowArc =
      state.state === "climb" ||
      state.state === "perch" ||
      state.state === "perch_sleep" ||
      state.state === "freeze" ||
      state.state === "scared" ||
      state.state === "drag" ||
      state.state === "drop";
    if (!onWindowArc && (state.y < groundY || state.vy < 0)) {
      state.vy += CONFIG.physics.gravity * dt;
      state.y += state.vy * dt;
      if (state.y >= groundY) {
        const impact = Math.min(1, Math.abs(state.vy) / 360);
        state.y = groundY;
        state.vy = 0;
        triggerSquash(1 + impact * 0.14, 1 - impact * 0.13);
      }
    }
    const heightAboveFloor = Math.max(0, groundY - state.y);
    state.shadowScale = onWindowArc
      ? Math.max(0.28, 0.72 - heightAboveFloor / 500)
      : Math.max(0.55, 1 - heightAboveFloor / 220);

    // Falling kibble pieces
    if (state.pendingKibbleDrops > 0) {
      state.kibbleDropTimerMs -= dtMs;
      if (state.kibbleDropTimerMs <= 0) {
        state.pendingKibbleDrops -= 1;
        state.kibbleDropTimerMs = 110;
        if (state.kibble.length < CONFIG.limits.maxKibble) {
          state.kibble.push({
            x: state.layout.foodBowl.x + 18 + rng() * 28,
            y: state.layout.foodBowl.y - 68 - rng() * 14,
            vy: 40,
            settled: false,
            size: 5,
          });
        }
      }
    }
    const bowlSurfaceY = state.layout.foodBowl.y + 11;
    for (const kItem of state.kibble) {
      if (!kItem.settled) {
        kItem.vy += CONFIG.physics.gravity * dt;
        kItem.y += kItem.vy * dt;
        if (kItem.y >= bowlSurfaceY) {
          kItem.y = bowlSurfaceY;
          kItem.vy = 0;
          kItem.settled = true;
        }
      }
    }

    // Smooth particles
    for (let i = state.hearts.length - 1; i >= 0; i--) {
      const p = state.hearts[i];
      p.life += dtMs;
      p.y += p.vy * dt;
      p.x += Math.sin(p.life * 0.005 + p.phase) * 16 * dt;
      if (p.life >= p.maxLife) state.hearts.splice(i, 1);
    }
    for (let i = state.sparkles.length - 1; i >= 0; i--) {
      const s = state.sparkles[i];
      s.life += dtMs;
      if (s.life >= s.maxLife) state.sparkles.splice(i, 1);
    }
    for (let i = state.zzz.length - 1; i >= 0; i--) {
      const z = state.zzz[i];
      z.life += dtMs;
      z.y += z.vy * dt;
      z.x += Math.sin(z.life * 0.0038) * 16 * dt;
      if (z.life >= z.maxLife) state.zzz.splice(i, 1);
    }

    // Dust particles (paw puffs on hops & zoomies!)
    for (let i = state.dust.length - 1; i >= 0; i--) {
      const p = state.dust[i];
      p.life += dtMs;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 7 * dt;
      if (p.life >= p.maxLife) state.dust.splice(i, 1);
    }

    // Floating music notes while vibing
    for (let i = state.notes.length - 1; i >= 0; i--) {
      const n = state.notes[i];
      n.life += dtMs;
      n.y += n.vy * dt;
      n.x += Math.sin(n.life * 0.005 + n.phase) * 18 * dt;
      if (n.life >= n.maxLife) state.notes.splice(i, 1);
    }

    // Water bowl splash droplets
    for (let i = state.splashes.length - 1; i >= 0; i--) {
      const sp = state.splashes[i];
      sp.life += dtMs;
      sp.vy += 280 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (sp.life >= sp.maxLife) state.splashes.splice(i, 1);
    }

    // Expanding pink boop rings
    for (let i = state.boopRings.length - 1; i >= 0; i--) {
      const br = state.boopRings[i];
      br.life += dtMs;
      if (br.life >= br.maxLife) state.boopRings.splice(i, 1);
    }

    // Bouncing tossed treat
    if (state.treat && !state.treat.settled) {
      state.treat.vy += CONFIG.physics.gravity * dt;
      state.treat.y += state.treat.vy * dt;
      if (state.treat.y >= state.layout.floorY - 6) {
        state.treat.y = state.layout.floorY - 6;
        if (Math.abs(state.treat.vy) > 90) {
          state.treat.vy = -state.treat.vy * 0.42;
        } else {
          state.treat.vy = 0;
          state.treat.settled = true;
        }
      }
    }

    // Running zoomies paw-dust trail
    if (state.isZooming && state.state === "walk") {
      state.pawDustTimerMs -= dtMs;
      if (state.pawDustTimerMs <= 0) {
        state.pawDustTimerMs = 120;
        spawnDust(-state.facing * 20, 1);
      }
    }

    // Advance 3-phase real-life pivot turn (slow -> front-facing pivot -> launch)
    if (state.isTurning) {
      state.turnProgress = Math.min(1, state.turnProgress + dtMs / state.turnDurationMs);
      if (state.turnProgress < 0.34) {
        state.turnPhase = "slow";
        state.vx = moveToward(state.vx, 0, CONFIG.physics.accel * 1.9 * dt);
      } else if (state.turnProgress < 0.68) {
        state.turnPhase = "pivot";
        state.vx = moveToward(state.vx, 0, CONFIG.physics.accel * 2.4 * dt);
        state.facing = state.turnToFacing;
      } else {
        state.turnPhase = "launch";
        state.facing = state.turnToFacing;
        if (state.turnProgress >= 1) {
          state.isTurning = false;
          state.turnPhase = "idle";
          triggerSquash(1.06, 0.95);
        }
      }
    }

    // State machine with smooth easing & velocity damping
    let targetTilt = 0;

    if (state.state === "walk" && state.targetX !== null) {
      const dx = state.targetX - state.x;
      const dist = Math.abs(dx);
      if (dist <= 5) {
        state.x = state.targetX;
        state.vx = 0;
        triggerSquash(1.06, 0.94);
        const cb = state.onArrive;
        state.targetX = null;
        state.onArrive = null;
        state.moveSpeedOverride = null;
        state.isZooming = false;
        if (cb) cb();
        else setState("idle", 0);
      } else {
        const dir = Math.sign(dx);
        requestFacing(dir);
        if (!state.isTurning || state.turnPhase === "launch") {
          const maxSpeed = state.moveSpeedOverride || CONFIG.physics.walkSpeed * temp.walkSpeedMul;
          // Smooth ease-out slowdown as pet approaches its goal!
          const arriveRamp = Math.min(1, dist / 64);
          const desiredVx = dir * Math.max(36, maxSpeed * arriveRamp);
          state.vx = moveToward(state.vx, desiredVx, CONFIG.physics.accel * (state.isZooming ? 1.8 : 1) * dt);
        }
        state.x += state.vx * dt;
        // Velocity-matched stride prevents foot sliding
        state.walkPhase += dt * Math.max(0.4, Math.abs(state.vx) * 0.068);
        targetTilt = state.isTurning
          ? state.turnFromFacing * 0.06 * Math.sin(state.turnProgress * Math.PI)
          : Math.sin(state.walkPhase) * (state.isZooming ? 0.065 : 0.036);
      }
    } else if (state.state === "chase" && state.heldToy) {
      const dx = state.cursorX - state.x;
      if (Math.abs(dx) > 12) {
        const dir = Math.sign(dx);
        requestFacing(dir);
        if (!state.isTurning || state.turnPhase === "launch") {
          const desiredVx = dir * CONFIG.physics.runSpeed * temp.runSpeedMul;
          state.vx = moveToward(state.vx, desiredVx, CONFIG.physics.accel * 1.5 * dt);
        }
        state.x = Math.max(48, Math.min(state.layout.width - 48, state.x + state.vx * dt));
        state.walkPhase += dt * Math.max(0.5, Math.abs(state.vx) * 0.056);
        targetTilt = state.isTurning
          ? state.turnFromFacing * 0.08 * Math.sin(state.turnProgress * Math.PI)
          : Math.sin(state.walkPhase) * 0.055;
      } else {
        state.vx = moveToward(state.vx, 0, CONFIG.physics.accel * dt);
      }
      if (state.cursorY < state.y - 170 && Math.abs(dx) < 90 && state.y >= groundY - 1) {
        hop(1.0);
      }
    } else if (state.state === "fetch" && state.thrownToy) {
      const toy = state.thrownToy;
      if (!toy.onFloor) {
        toy.vy += CONFIG.physics.gravity * dt;
        toy.x = Math.max(40, Math.min(state.layout.width - 40, toy.x + toy.vx * dt));
        toy.y += toy.vy * dt;
        toy.rot = (toy.rot || 0) + toy.vx * 0.025 * dt;
        if (toy.y >= state.layout.floorY - 16) {
          toy.y = state.layout.floorY - 16;
          if (Math.abs(toy.vy) > 95) {
            toy.vy = -toy.vy * CONFIG.physics.bounceDamp;
            toy.vx *= 0.62;
          } else {
            toy.vy = 0;
            toy.vx = 0;
            toy.onFloor = true;
          }
        }
      }
      const dx = toy.x - state.x;
      if (Math.abs(dx) > 22) {
        const dir = Math.sign(dx);
        requestFacing(dir);
        if (!state.isTurning || state.turnPhase === "launch") {
          const desiredVx = dir * CONFIG.physics.runSpeed * temp.runSpeedMul;
          state.vx = moveToward(state.vx, desiredVx, CONFIG.physics.accel * 1.55 * dt);
        }
        state.x += state.vx * dt;
        state.walkPhase += dt * Math.max(0.5, Math.abs(state.vx) * 0.056);
        targetTilt = Math.sin(state.walkPhase) * 0.06;
      } else if (toy.onFloor) {
        state.carryingToy = toy.kind;
        state.thrownToy = null;
        state.vx = 0;
        sfx.squeak();
        hop(0.9);
        setState("carry", CONFIG.limits.carryDurationMs);
      }
    } else if (state.state === "eat") {
      state.eatBiteTimerMs -= dtMs;
      if (state.eatBiteTimerMs <= 0) {
        state.eatBiteTimerMs = 420;
        if (state.kibble.length > 0) state.kibble.pop();
        triggerSquash(1.05, 0.94);
        spawnSparkle(-18, -76);
      }
      state.stateTimerMs -= dtMs;
      if (state.stateTimerMs <= 0) {
        state.kibble.length = 0;
        state.spilledKibble = 3;
        spawnHeart(0, -110);
        spawnSparkle(0, -90);
        sfx.happyChirp(state.profile.pet_type);
        setState("happy", CONFIG.limits.happyDurationMs);
        say("Yum! Thank you!");
      }
    } else if (state.state === "drink") {
      state.stateTimerMs -= dtMs;
      if (rng() < 0.08) {
        spawnSparkle(-18, -68);
        spawnSplash(-18);
        triggerSquash(1.03, 0.97);
      }
      if (state.stateTimerMs <= 0) {
        spawnHeart(0, -112);
        sfx.happyChirp(state.profile.pet_type);
        setState("happy", CONFIG.limits.happyDurationMs);
        say("Fresh water!");
      }
    } else if (state.state === "carry") {
      state.stateTimerMs -= dtMs;
      state.walkPhase += dt * 5.2;
      targetTilt = Math.sin(state.walkPhase) * 0.04;
      if (state.stateTimerMs <= 0) {
        state.carryingToy = null;
        spawnHeart(0, -116);
        spawnSparkle(0, -92);
        sfx.happyChirp(state.profile.pet_type);
        setState("happy", CONFIG.limits.happyDurationMs);
        say(pickLine("catch"));
      }
    } else if (state.state === "spin") {
      state.stateTimerMs -= dtMs;
      state.spinPhase += dt * 15;
      state.facing = Math.sin(state.spinPhase) >= 0 ? 1 : -1;
      targetTilt = Math.sin(state.spinPhase) * 0.14;
      if (rng() < 0.18) spawnDust(0, 1);
      if (state.stateTimerMs <= 0) {
        triggerSquash(1.12, 0.88);
        setState("happy", 1000);
        spawnSparkle(0, -98);
      }
    } else if (state.state === "flop") {
      state.stateTimerMs -= dtMs;
      targetTilt = 0.28;
      if (state.stateTimerMs <= 0) {
        triggerSquash(0.92, 1.12);
        setState("happy", 900);
      }
    } else if (state.state === "happy" || state.state === "copy" || state.state === "watch") {
      state.stateTimerMs -= dtMs;
      if (state.state === "happy") targetTilt = Math.sin(state.breathPhase * 2.2) * 0.025;
      if (state.codingWithMusic && (state.state === "copy" || state.state === "watch")) {
        state.noteSpawnTimerMs -= dtMs;
        if (state.noteSpawnTimerMs <= 0) {
          state.noteSpawnTimerMs = 900 + rng() * 350;
          if (state.notes.length >= 10) state.notes.shift();
          state.notes.push({
            x: state.x + (rng() - 0.5) * 44,
            y: state.y - 118,
            vy: -32 - rng() * 14,
            phase: rng() * Math.PI * 2,
            glyph: rng() > 0.45 ? "♪" : "♫",
            life: 0,
            maxLife: 1550,
          });
        }
      }
      if (state.stateTimerMs <= 0) {
        state.codingWithMusic = false;
        setState("idle", 0);
      }
    } else if (state.state === "knock") {
      state.stateTimerMs -= dtMs;
      state.lastKnockBeat += dtMs;
      targetTilt = Math.sin(state.lastKnockBeat * 0.022) * 0.06;
      if (state.stateTimerMs <= 0) setState("idle", 0);
    } else if (state.state === "music") {
      state.vibePhase += dt * 7.2;
      targetTilt = Math.sin(state.vibePhase) * 0.075;
      state.noteSpawnTimerMs -= dtMs;
      if (state.noteSpawnTimerMs <= 0) {
        state.noteSpawnTimerMs = 680 + rng() * 260;
        if (state.notes.length >= 10) state.notes.shift();
        state.notes.push({
          x: state.x + (rng() - 0.5) * 44,
          y: state.y - 118,
          vy: -36 - rng() * 14,
          phase: rng() * Math.PI * 2,
          glyph: rng() > 0.45 ? "♪" : "♫",
          life: 0,
          maxLife: 1550,
        });
      }
    } else if (state.state === "sleep") {
      state.zzzSpawnTimerMs -= dtMs;
      if (state.zzzSpawnTimerMs <= 0) {
        state.zzzSpawnTimerMs = 1150;
        spawnZzz();
      }
    } else if (state.state === "climb" && state.climbArc) {
      const arc = state.climbArc;
      arc.progress = Math.min(1, arc.progress + dtMs / arc.durationMs);
      // Anticipation crouch (0..0.14) -> smooth ease-out parabolic leap (0.14..1.0)
      if (arc.progress < 0.14) {
        const c = arc.progress / 0.14;
        state.y = arc.startY + Math.sin(c * Math.PI) * 5;
        targetTilt = 0.08 * c * state.facing;
      } else {
        const t = (arc.progress - 0.14) / 0.86;
        const ease = 1 - Math.pow(1 - t, 3);
        state.x = arc.startX + (arc.endX - arc.startX) * ease;
        const baseLine = arc.startY + (arc.endY - arc.startY) * ease;
        state.y = baseLine - Math.sin(t * Math.PI) * arc.peakLift;
        state.walkPhase += dt * 11;
        targetTilt = (t < 0.5 ? -0.14 : 0.06) * Math.sin(t * Math.PI);
        if (Math.abs(t - 0.22) < 0.05) triggerSquash(0.86, 1.16);
      }
      if (arc.progress >= 1) {
        state.x = arc.endX;
        state.y = arc.endY;
        const napOnLand = arc.napOnLand;
        const freezeOnLand = arc.freezeOnLand;
        state.climbArc = null;
        if (napOnLand) {
          triggerSquash(1.15, 0.85);
          spawnSparkle(0, -82);
          setState("perch_sleep", 0);
          say("*yaaawn* Nap on the tab...", 2600);
        } else if (freezeOnLand) {
          state.shiverAmp = 0.8;
          state.shockPulse = 0.9;
          showAlert("sweat", 1400);
          triggerSquash(1.16, 0.84);
          sfx.squeak();
          setState("freeze", 1400);
          say("Eek! Too high... freezing!", 2200);
        } else {
          triggerSquash(1.18, 0.82);
          spawnSparkle(0, -88);
          setState("perch", 0);
          say(perchMoodLine(state.mood, state.profile.pet_type), 2600);
        }
      }
    } else if (state.state === "perch" && state.perch) {
      const p = state.perch;
      p.phase += dt * (state.mood === "playful" ? 4.4 : state.mood === "sleepy" ? 1.5 : 2.6);
      // Smoothly follow updated window edge Y if window moved
      state.y += (p.y - state.y) * Math.min(1, dt * 10);
      const span = p.maxX - p.minX;
      if (span > 40 && state.mood !== "sleepy" && state.mood !== "cozy") {
        const patrolSpeed = state.mood === "playful" ? 42 : state.mood === "curious" ? 28 : 16;
        state.x += p.patrolDir * patrolSpeed * dt;
        state.facing = p.patrolDir;
        state.walkPhase += dt * (patrolSpeed * 0.14);
        if (state.x >= p.maxX) {
          state.x = p.maxX;
          p.patrolDir = -1;
        } else if (state.x <= p.minX) {
          state.x = p.minX;
          p.patrolDir = 1;
        }
        targetTilt = Math.sin(p.phase) * (state.mood === "playful" ? 0.06 : 0.03);
      } else {
        targetTilt = Math.sin(p.phase) * 0.02;
      }
      if (state.mood === "playful") {
        p.moodHopTimerMs -= dtMs;
        if (p.moodHopTimerMs <= 0) {
          p.moodHopTimerMs = 3000 + rng() * 2000;
          triggerSquash(0.9, 1.12);
          spawnSparkle(0, -96);
        }
      } else if (state.mood === "sleepy" || state.mood === "cozy") {
        p.zzzTimerMs -= dtMs;
        if (p.zzzTimerMs <= 0) {
          p.zzzTimerMs = 2400;
          setState("perch_sleep", 0);
          say("*curl curl* Cozy ledge...", 2200);
        }
      }
    } else if (state.state === "perch_sleep" && state.perch) {
      const p = state.perch;
      state.y += (p.y - state.y) * Math.min(1, dt * 10);
      state.breathPhase += dt * 1.3;
      p.zzzTimerMs -= dtMs;
      if (p.zzzTimerMs <= 0) {
        p.zzzTimerMs = 1550;
        if (state.zzz.length < 5) {
          state.zzz.push({
            x: state.x + state.facing * 20,
            y: state.y - 84,
            vy: -22,
            life: 0,
            maxLife: 1950,
          });
        }
      }
    } else if (state.state === "freeze") {
      if (state.perch) state.y += (state.perch.y - state.y) * Math.min(1, dt * 10);
      state.stateTimerMs -= dtMs;
      state.shiverAmp = Math.max(0.35, state.shiverAmp * (1 - dt * 0.35));
      targetTilt = Math.sin(now() * 0.045) * 0.03 * state.shiverAmp;
      if (state.stateTimerMs <= 0) {
        state.shiverAmp = 0;
        setState("perch", 0);
        say("Okay... actually kinda cozy!", 2000);
      }
    } else if (state.state === "scared") {
      if (state.perch) state.y += (state.perch.y - state.y) * Math.min(1, dt * 10);
      state.stateTimerMs -= dtMs;
      state.shiverAmp = Math.max(0.55, state.shiverAmp * (1 - dt * 0.4));
      targetTilt = Math.sin(now() * 0.06) * 0.08 * state.shiverAmp;
      if (state.stateTimerMs <= 0) {
        state.shiverAmp = 0;
        setState("perch", 0);
        say("Phew... steady again.", 1800);
      }
    } else if (state.state === "drag") {
      state.dragSwing += (0 - state.dragSwing) * Math.min(1, dt * 7);
      targetTilt = state.dragSwing;
      state.walkPhase += dt * 7.5;
    } else if (state.state === "drop" && state.climbArc) {
      const arc = state.climbArc;
      arc.progress = Math.min(1, arc.progress + dtMs / arc.durationMs);
      const t = arc.progress;
      const easeIn = t * t;
      state.x = arc.startX + (arc.endX - arc.startX) * t;
      const baseLine = arc.startY + (arc.endY - arc.startY) * easeIn;
      state.y = baseLine - Math.sin(t * Math.PI) * arc.peakLift;
      targetTilt = Math.sin(t * Math.PI) * (arc.scared ? 0.22 : 0.12);
      if (arc.progress >= 1) {
        state.x = arc.endX;
        state.y = arc.endY;
        const wasScared = arc.scared;
        state.climbArc = null;
        state.shiverAmp = 0;
        triggerSquash(1.22, 0.78);
        spawnDust(0, 4);
        setState("happy", 900);
        if (wasScared) say("Phew! Safe floor!", 1800);
      }
    } else if (state.state === "idle") {
      state.vx = moveToward(state.vx, 0, CONFIG.physics.accel * dt);
      state.brainDecisionTimerMs -= dtMs;
      if (state.brainDecisionTimerMs <= 0) {
        executeBrainDecision();
      }
    }

    updateLamp();

    // Smooth exponential transitions for butter-smooth animations (never snap!)
    const fFast = Math.min(1, dt * 14);
    const fMed = Math.min(1, dt * 8);
    const fSoft = Math.min(1, dt * 5);

    state.tilt += (targetTilt - state.tilt) * Math.min(1, dt * 12);
    state.visualFacing += (state.facing - state.visualFacing) * fFast;

    // Secondary full-body motion: independent head tilt/nod/peek + tail/torso sway
    const curDx = state.cursorX - state.x;
    const curDy = state.cursorY - (state.y - 78);
    const curDist = Math.hypot(curDx, curDy) || 1;
    const lookX = Math.max(-1, Math.min(1, curDx / 280));
    const lookY = Math.max(-1, Math.min(1, curDy / 220));
    const isCalmLook =
      state.state === "idle" ||
      state.state === "watch" ||
      state.state === "perch" ||
      state.state === "copy" ||
      state.state === "couch";
    const isExcited =
      state.state === "happy" ||
      state.state === "fetch" ||
      state.state === "carry" ||
      state.state === "chase" ||
      state.state === "spin";
    const isScared = state.state === "scared" || state.state === "freeze";
    const isAsleep = state.state === "sleep" || state.state === "perch_sleep";

    const wagSpeed = isAsleep
      ? 1.1
      : isScared
      ? 0.0
      : isExcited
      ? 11.5
      : state.state === "music"
      ? 7.2
      : state.state === "walk" || state.state === "climb"
      ? 6.5
      : state.mood === "playful"
      ? 6.2
      : 2.8;
    const wagAmp = isAsleep
      ? 0.006
      : isScared
      ? 0.0
      : isExcited
      ? 0.058
      : state.state === "music"
      ? 0.048 * Math.max(0.4, state.vibeAmp)
      : state.state === "happy"
      ? 0.055
      : state.state === "walk"
      ? 0.036
      : 0.022;
    state.tailPhase += dt * wagSpeed;
    const speedLean = Math.max(-0.045, Math.min(0.045, state.vx * 0.00022)) * state.facing;
    const targetTailSway = Math.sin(state.tailPhase) * wagAmp + speedLean;
    state.tailSway += (targetTailSway - state.tailSway) * fFast;

    let targetHeadTilt = 0;
    let targetHeadNod = Math.sin(state.breathPhase) * 1.1;
    let targetHeadShiftX = 0;

    if (isCalmLook && !isAsleep) {
      targetHeadTilt = lookY * 0.055 * state.facing + Math.sin(state.breathPhase * 0.7) * 0.018;
      targetHeadNod += lookY * 2.4;
      targetHeadShiftX = Math.max(-2.6, Math.min(2.6, lookX * state.facing * 2.6));
      if (state.state === "copy") {
        targetHeadNod += Math.abs(Math.sin(state.breathPhase * 5.2)) * 2.2;
      }
      if (curDist < 190 && state.state === "idle") {
        targetHeadTilt += (curDy < 0 ? -0.04 : 0.035);
      }
    } else if (state.state === "music") {
      targetHeadTilt = Math.sin(state.vibePhase) * 0.075;
      targetHeadNod = Math.abs(Math.sin(state.vibePhase)) * 3.4;
    } else if (state.state === "happy") {
      targetHeadTilt = Math.sin(state.tailPhase * 0.65) * 0.06;
      targetHeadNod = -Math.abs(Math.sin(state.tailPhase * 0.85)) * 2.6;
    } else if (state.state === "knock") {
      targetHeadTilt = Math.sin(state.lastKnockBeat * 0.018) * 0.07;
      targetHeadNod = Math.sin(state.lastKnockBeat * 0.03) * 2.2;
    } else if (state.state === "eat" || state.state === "drink") {
      targetHeadNod = Math.abs(Math.sin(state.breathPhase * 4.6)) * 2.8;
    } else if (isScared) {
      targetHeadTilt = -0.04;
      targetHeadNod = -1.6;
    }

    state.headTilt += (targetHeadTilt - state.headTilt) * Math.min(1, dt * 10);
    state.headNod += (targetHeadNod - state.headNod) * Math.min(1, dt * 10);
    state.headShiftX += (targetHeadShiftX - state.headShiftX) * Math.min(1, dt * 10);
    // Avoid zero-width collapse mid-flip while still feeling like a smooth pivot
    const targetAlpha = state.state === "sleep" ? 0 : 1;
    state.petAlpha += (targetAlpha - state.petAlpha) * fMed;
    const targetSeatY = state.state === "couch" ? -38 : 0;
    state.seatOffsetY += (targetSeatY - state.seatOffsetY) * fMed;
    const targetSize =
      state.state === "couch"
        ? 132
        : isOnWindow()
        ? 140
        : 154;
    state.visualSize += (targetSize - state.visualSize) * fMed;
    const targetLamp = state.lampOn ? 1 : 0;
    state.lampGlowAlpha += (targetLamp - state.lampGlowAlpha) * fSoft;
    const targetSleep = state.state === "sleep" ? 1 : 0;
    state.sleepGlowAlpha += (targetSleep - state.sleepGlowAlpha) * fSoft;
    const targetVibe = state.state === "music" ? 1 : 0;
    state.vibeAmp += (targetVibe - state.vibeAmp) * fMed;
    const targetHouseEnv = state.isFullscreen ? 0 : 1;
    state.houseEnvAlpha += (targetHouseEnv - state.houseEnvAlpha) * fMed;
  }

  function getHitboxes() {
    const boxes = [];
    const { house, waterBowl, foodBowl, couch } = state.layout;
    if (state.houseEnvAlpha >= 0.2) {
      boxes.push({ id: "house", ...house });
      boxes.push({ id: "water", ...waterBowl });
      boxes.push({ id: "food", ...foodBowl });
    }
    boxes.push({ id: "couch", ...couch });

    if (state.state !== "sleep") {
      boxes.push({
        id: "pet",
        x: Math.round(state.x - 58),
        y: Math.round(state.y - 144),
        w: 116,
        h: 144,
      });
    }
    return boxes;
  }

  return {
    state,
    brain,
    animator,
    tick,
    resize,
    setProfile,
    setFullscreen,
    requestFacing,
    setActiveWindow,
    climbWindow,
    dropFromWindow,
    triggerWindowShake,
    triggerHarmlessEvent,
    startDrag,
    moveDrag,
    endDrag,
    greetOnLaunch,
    clickWaterBowl,
    clickFoodBowl,
    dropPedigree,
    pickToy,
    updateCursor,
    throwHeldToy,
    clickHouseLeft,
    clickHouseRight,
    goToSleep,
    wakeUp,
    clickPet,
    bellyRub,
    rubPet,
    tailChase,
    bellyFlop,
    boopNose,
    clickCouch,
    tossTreat,
    triggerZoomies,
    doStretch,
    toggleQuietMode,
    cycleCoat,
    closeMenus,
    applyOsContext,
    getHitboxes,
  };
}

function moveToward(cur, target, maxDelta) {
  if (cur < target) return Math.min(target, cur + maxDelta);
  if (cur > target) return Math.max(target, cur - maxDelta);
  return target;
}
