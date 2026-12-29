/** Single source of truth for Cozy Companion constants, timings, layout, and messages. */

export const CONFIG = {
  dockOffsetPx: 36,
  tickHz: 30,
  awakeFps: 30,
  sleepFps: 10,

  // Sprite sheet layout (dist/assets/pets.png: 1440x320, 9 cols x 2 rows)
  sprite: {
    cell: 160,
    rows: { dog: 0, cat: 1 },
    cols: {
      idle: 0,
      walk0: 1,
      walk1: 2,
      walk2: 3,
      walk3: 4,
      happy: 5,
      eat: 6,
      sleep: 7,
      watch: 8,
    },
  },

  // World object dimensions matching our generated assets
  world: {
    house: { x: 186, w: 196, h: 173 },
    waterBowl: { offsetLeft: -74, w: 64, h: 40 },
    foodBowl: { offsetRight: 18, w: 64, h: 40 },
    couch: { marginRight: 88, w: 164, h: 97 },
    lamp: { offsetRight: 4, w: 48, h: 124 },
  },

  // Movement & animation tuning (lifelike dog & cat motion)
  physics: {
    walkSpeed: 108,        // px/s gentle trot
    runSpeed: 235,         // px/s excited fetch chase
    accel: 680,            // px/s^2 smooth start/stop
    gravity: 980,          // px/s^2 toy throw fall
    bounceDamp: 0.42,
    jumpImpulse: -310,
    petGroundYOffset: 6,
  },

  // Timers & caps (no unbounded lists!)
  limits: {
    maxHearts: 18,
    maxSparkles: 20,
    maxKibble: 16,
    maxZzz: 6,
    kibblePerDrop: 8,
    maxAffection: 100,
    affectionGain: 2,
    affectionCooldownMs: 15_000,
    knockCooldownMs: 1_200_000, // 20 min: gentle reminder without breaking flow
    idleWalkMinMs: 12_000,
    idleWalkMaxMs: 26_000,
    carryDurationMs: 2_200,
    drinkDurationMs: 3_000,
    happyDurationMs: 2_200,
    knockDurationMs: 2_600,
    copyDurationMs: 5_000,
    watchDurationMs: 5_500,
    bubbleDurationMs: 3_400,
  },

  defaults: {
    dogName: "Buddy",
    catName: "Mochi",
    maxNameLen: 16,
  },

  petMessages: [
    "You are doing great, keep going!",
    "One bug at a time. I am right here.",
    "Have you had a sip of water?",
    "Drop your shoulders and take a breath.",
    "I believe in you!",
    "Proud of you for showing up today.",
    "Need a tiny stretch? I'll wait right here.",
  ],

  codingApps: [
    "visual studio code",
    "code",
    "cursor",
    "xcode",
    "terminal",
    "iterm",
    "warp",
    "ghostty",
    "intellij",
    "webstorm",
    "pycharm",
    "clion",
    "goland",
    "rider",
    "sublime",
    "android studio",
  ],

  videoApps: ["iina", "vlc", "quicktime", "plex", "netflix"],
  videoTitleKeywords: ["youtube", "netflix", "twitch", "prime video", "hotstar", "disney+"],

  meetingApps: ["zoom", "teams", "facetime", "webex"],
  meetingTitleKeywords: ["google meet"],

  musicApps: ["spotify", "music", "apple music", "tidal", "soundcloud", "vlc"],
  musicTitleKeywords: ["spotify", "youtube music", "soundcloud", "apple music", "lofi"],
};

/** Compute layout coordinates for any viewport width/height, leaving Dock space clear. */
export function computeLayout(width, height, dockOffset = CONFIG.dockOffsetPx) {
  const safeH = Math.max(240, height);
  const safeW = Math.max(640, width);
  const floorY = safeH - dockOffset;

  const houseX = Math.min(CONFIG.world.house.x, Math.max(92, safeW * 0.14));
  const house = {
    x: Math.round(houseX),
    y: Math.round(floorY - CONFIG.world.house.h),
    w: CONFIG.world.house.w,
    h: CONFIG.world.house.h,
  };

  const waterBowl = {
    x: Math.round(house.x + CONFIG.world.waterBowl.offsetLeft),
    y: Math.round(floorY - CONFIG.world.waterBowl.h),
    w: CONFIG.world.waterBowl.w,
    h: CONFIG.world.waterBowl.h,
  };

  const foodBowl = {
    x: Math.round(house.x + house.w + CONFIG.world.foodBowl.offsetRight),
    y: Math.round(floorY - CONFIG.world.foodBowl.h),
    w: CONFIG.world.foodBowl.w,
    h: CONFIG.world.foodBowl.h,
  };

  const couchX = Math.max(
    foodBowl.x + foodBowl.w + 80,
    safeW - CONFIG.world.couch.w - CONFIG.world.couch.marginRight
  );
  const couch = {
    x: Math.round(couchX),
    y: Math.round(floorY - CONFIG.world.couch.h + 6),
    w: CONFIG.world.couch.w,
    h: CONFIG.world.couch.h,
  };

  const lamp = {
    x: Math.round(couch.x + couch.w + CONFIG.world.lamp.offsetRight),
    y: Math.round(floorY - CONFIG.world.lamp.h),
    w: CONFIG.world.lamp.w,
    h: CONFIG.world.lamp.h,
  };

  return { width: safeW, height: safeH, floorY, house, waterBowl, foodBowl, couch, lamp };
}
