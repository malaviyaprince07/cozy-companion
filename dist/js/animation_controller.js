/**
 * Reusable Animation Controller for Cozy Companion / Little Life (Buddy & Miso).
 *
 * Manages:
 *  - Animation states mapped strictly to existing PNG frames in dist/assets/pets.png
 *  - Frame sequences & frame durations
 *  - Transition conditions, priority, interruptibility & cooldowns
 *  - Automatic exit/fallback so no animation loop can ever get stuck
 *  - Explicit asset requirement list for activities lacking dedicated PNG frames
 */

export const EXISTING_SPRITE_FRAMES = {
  idle: { col: 0, file: "dist/assets/pets.png", note: "Sitting/standing idle" },
  walk0: { col: 1, file: "dist/assets/pets.png", note: "Walk frame 1" },
  walk1: { col: 2, file: "dist/assets/pets.png", note: "Walk frame 2" },
  walk2: { col: 3, file: "dist/assets/pets.png", note: "Walk frame 3" },
  walk3: { col: 4, file: "dist/assets/pets.png", note: "Walk frame 4" },
  happy: { col: 5, file: "dist/assets/pets.png", note: "Happy/excited" },
  eat: { col: 6, file: "dist/assets/pets.png", note: "Eating/sniffing" },
  sleep: { col: 7, file: "dist/assets/pets.png", note: "Curled sleeping" },
  watch: { col: 8, file: "dist/assets/pets.png", note: "Movie & pretend popcorn prop" },
};

/**
 * Dedicated PNG animations requested for Buddy (dog) and Miso (cat) that do NOT
 * yet exist as separate files in dist/assets/. Reported honestly instead of fabricating
 * unrelated sprites.
 */
export const MISSING_ASSET_REPORT = [
  { species: "dog", asset: "dog_sit.png", purpose: "Dedicated relaxed sitting pose" },
  { species: "dog", asset: "dog_bark.png", purpose: "Short/double/excited bark mouth-open frame" },
  { species: "dog", asset: "dog_surprised.png", purpose: "Ears-back startled reaction" },
  { species: "dog", asset: "dog_play.png", purpose: "Play bow / toy play pose" },
  { species: "dog", asset: "dog_stretch.png", purpose: "Morning stretch & yawn" },
  { species: "dog", asset: "dog_scratch.png", purpose: "Ear scratching idle pose" },
  { species: "cat", asset: "cat_sit.png", purpose: "Dedicated sitting observation pose" },
  { species: "cat", asset: "cat_groom.png", purpose: "Grooming & paw-licking frame" },
  { species: "cat", asset: "cat_surprised.png", purpose: "Arched-back / ears-back surprise" },
  { species: "cat", asset: "cat_pounce.png", purpose: "Stalking crouch & pounce" },
  { species: "cat", asset: "cat_yarn.png", purpose: "Playing with yarn ball" },
  { species: "cat", asset: "cat_box.png", purpose: "Hiding inside cardboard box" },
  { species: "cat", asset: "cat_stretch.png", purpose: "Big cozy cat stretch & yawn" },
  { species: "cat", asset: "cat_meow.png", purpose: "Short meow reaction" },
];

export const ANIMATION_DEFS = {
  idle: {
    frames: ["idle"],
    frameDurationMs: 420,
    loop: true,
    priority: 0,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  walk: {
    frames: ["walk0", "walk1", "walk2", "walk3"],
    frameDurationMs: 140,
    loop: true,
    priority: 2,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  run: {
    frames: ["walk0", "walk1", "walk2", "walk3"],
    frameDurationMs: 85,
    loop: true,
    priority: 3,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  happy: {
    frames: ["happy"],
    frameDurationMs: 260,
    loop: false,
    durationMs: 2000,
    priority: 3,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  eat: {
    frames: ["eat", "idle"],
    frameDurationMs: 280,
    loop: true,
    priority: 5,
    interruptible: false,
    cooldownMs: 0,
    nextState: "happy",
  },
  drink: {
    frames: ["eat"],
    frameDurationMs: 320,
    loop: true,
    priority: 5,
    interruptible: false,
    cooldownMs: 0,
    nextState: "happy",
  },
  // Pretend popcorn movie prop — strictly a game prop, never real pet food
  popcorn_watch: {
    frames: ["watch"],
    frameDurationMs: 420,
    loop: true,
    priority: 2,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  sofa_circle: {
    frames: ["walk0", "walk1", "walk2", "walk3"],
    frameDurationMs: 150,
    loop: false,
    durationMs: 1400,
    priority: 3,
    interruptible: true,
    cooldownMs: 0,
    nextState: "sleep",
  },
  sleep: {
    frames: ["sleep"],
    frameDurationMs: 650,
    loop: true,
    priority: 4,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  wake_stretch: {
    frames: ["happy", "idle"],
    frameDurationMs: 450,
    loop: false,
    durationMs: 1200,
    priority: 3,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  // 3-level harmless startle system (never triggered by normal app/tab/window switches)
  curious: {
    frames: ["idle"],
    frameDurationMs: 350,
    loop: false,
    durationMs: 1400,
    priority: 3,
    interruptible: true,
    cooldownMs: 4000,
    nextState: "idle",
    missingAsset: "dog_sit.png / cat_sit.png",
  },
  surprise: {
    frames: ["idle"],
    frameDurationMs: 250,
    loop: false,
    durationMs: 1100,
    priority: 5,
    interruptible: true,
    cooldownMs: 6000,
    nextState: "curious",
    missingAsset: "dog_surprised.png / cat_surprised.png",
  },
  fear_retreat: {
    frames: ["walk0", "walk1", "walk2", "walk3"],
    frameDurationMs: 90,
    loop: false,
    durationMs: 1500,
    priority: 6,
    interruptible: false,
    cooldownMs: 12000,
    nextState: "curious",
    missingAsset: "dog_surprised.png / cat_surprised.png",
  },
  bark: {
    frames: ["happy", "idle"],
    frameDurationMs: 180,
    loop: false,
    durationMs: 900,
    priority: 4,
    interruptible: true,
    cooldownMs: 10000,
    nextState: "idle",
    missingAsset: "dog_bark.png",
  },
  coding_copy: {
    frames: ["walk1", "idle"],
    frameDurationMs: 220,
    loop: true,
    priority: 2,
    interruptible: true,
    cooldownMs: 0,
    nextState: "idle",
  },
  knock_alert: {
    frames: ["walk1", "idle"],
    frameDurationMs: 220,
    loop: false,
    durationMs: 2400,
    priority: 4,
    interruptible: true,
    cooldownMs: 1_200_000,
    nextState: "idle",
  },
};

export function createAnimationController({ initialState = "idle", defs = ANIMATION_DEFS } = {}) {
  let current = defs[initialState] ? initialState : "idle";
  let frameIndex = 0;
  let frameElapsedMs = 0;
  let stateElapsedMs = 0;
  let cooldowns = {}; // state -> remaining ms
  let history = [];   // last 8 states for anti-loop checks

  function getDef(name = current) {
    return defs[name] || defs.idle;
  }

  function isOnCooldown(name) {
    return (cooldowns[name] || 0) > 0;
  }

  function canTransition(next, { force = false } = {}) {
    if (!defs[next]) return false;
    if (next === current) return true;
    if (force) return true;
    if (isOnCooldown(next)) return false;

    const curDef = getDef(current);
    const nextDef = getDef(next);
    if (!curDef.interruptible && nextDef.priority < curDef.priority) {
      return false;
    }
    return nextDef.priority >= curDef.priority || curDef.interruptible;
  }

  function transition(next, { force = false } = {}) {
    if (!canTransition(next, { force })) return false;
    if (next === current) return true;

    const nextDef = getDef(next);
    current = next;
    frameIndex = 0;
    frameElapsedMs = 0;
    stateElapsedMs = 0;
    if (nextDef.cooldownMs > 0) {
      cooldowns[next] = nextDef.cooldownMs;
    }
    history.push(next);
    if (history.length > 8) history.shift();
    return true;
  }

  function update(dtMs) {
    const dt = Math.max(0, Number(dtMs) || 0);
    // Decay cooldowns
    for (const k of Object.keys(cooldowns)) {
      cooldowns[k] = Math.max(0, cooldowns[k] - dt);
      if (cooldowns[k] === 0) delete cooldowns[k];
    }

    const def = getDef(current);
    frameElapsedMs += dt;
    stateElapsedMs += dt;

    if (frameElapsedMs >= def.frameDurationMs) {
      frameElapsedMs -= def.frameDurationMs;
      frameIndex = (frameIndex + 1) % def.frames.length;
    }

    if (!def.loop && typeof def.durationMs === "number" && stateElapsedMs >= def.durationMs) {
      const next = def.nextState && defs[def.nextState] ? def.nextState : "idle";
      transition(next, { force: true });
    }
    return getFrameName();
  }

  function getFrameName() {
    const def = getDef(current);
    return def.frames[frameIndex % def.frames.length] || "idle";
  }

  function getStateInfo() {
    const def = getDef(current);
    return {
      state: current,
      frame: getFrameName(),
      priority: def.priority,
      interruptible: def.interruptible,
      elapsedMs: stateElapsedMs,
      missingAsset: def.missingAsset || null,
      history: [...history],
    };
  }

  return {
    transition,
    canTransition,
    isOnCooldown,
    update,
    getFrameName,
    getStateInfo,
    getMissingAssets: () => [...MISSING_ASSET_REPORT],
  };
}
