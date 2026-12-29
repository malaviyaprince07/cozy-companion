/** Headless smoke test for Cozy Companion simulation logic and edge cases. */

import assert from "node:assert/strict";
import { CONFIG, computeLayout } from "../dist/js/config.js";
import { createPetSimulation } from "../dist/js/pet.js";

function stepSeconds(sim, seconds) {
  const dt = 1000 / CONFIG.tickHz;
  const ticks = Math.round((seconds * 1000) / dt);
  for (let i = 0; i < ticks; i++) sim.tick(dt);
}

let fakeNow = 1_000_000;
let savedProfiles = [];
let sounds = [];

const audio = {
  doorCreak: () => sounds.push("doorCreak"),
  happyChirp: () => sounds.push("happyChirp"),
  squeak: () => sounds.push("squeak"),
  pop: () => sounds.push("pop"),
  knock: () => sounds.push("knock"),
};

const sim = createPetSimulation({
  profile: { pet_type: "dog", name: "Buddy", affection: 98 },
  width: 1280,
  height: 800,
  now: () => fakeNow,
  rng: () => 0.1, // deterministic low roll for testing knock branch
  audio,
  onProfileChange: (p) => savedProfiles.push(p),
});

// 1. Layout never overlaps Dock
const layout = computeLayout(1280, 800);
assert.equal(layout.floorY, 800 - CONFIG.dockOffsetPx);
assert.ok(layout.house.x + layout.house.w < layout.couch.x, "House and couch must leave free space");

// 2. Greeting on launch
sim.greetOnLaunch(true);
assert.equal(sim.state.bubble, "Hi! I'm Buddy!");
assert.equal(sim.state.state, "happy");
stepSeconds(sim, 3);
assert.equal(sim.state.state, "idle", "Happy returns to idle automatically");

// 3. Water bowl interaction
sim.clickWaterBowl();
stepSeconds(sim, 2.2);
assert.equal(sim.state.state, "drink");
stepSeconds(sim, 3.2);
assert.equal(sim.state.state, "happy");
assert.equal(sim.state.bubble, "Fresh water!");

// 4. Rapid repeated Drop Pedigree clicks never exceed kibble cap
sim.dropPedigree();
sim.dropPedigree();
sim.dropPedigree();
sim.dropPedigree();
assert.ok(
  sim.state.kibble.length + sim.state.pendingKibbleDrops <= CONFIG.limits.maxKibble,
  "Kibble queue must be capped"
);
stepSeconds(sim, 7.5);
assert.ok(sim.state.spilledKibble > 0, "Spilled crumbs appear after eating");
assert.equal(sim.state.bubble, "Yum! Thank you!");

// 5. Petting affection gain, cap at 100, and 15s cooldown
stepSeconds(sim, 3);
sim.clickPet();
assert.equal(sim.state.profile.affection, 100, "Affection increases by 2 and caps at 100");
assert.equal(savedProfiles.length, 1);
fakeNow += 5_000;
sim.clickPet();
assert.equal(savedProfiles.length, 1, "Cooldown prevents saving again inside 15s");

// 6. Toy fetch & carry lifecycle
sim.pickToy("bone");
assert.equal(sim.state.heldToy, "bone");
assert.equal(sim.state.state, "chase");
sim.updateCursor(900, 500);
stepSeconds(sim, 1);
assert.equal(sim.throwHeldToy(920, 480), true);
assert.equal(sim.state.heldToy, null);
assert.equal(sim.state.state, "fetch");
stepSeconds(sim, 2.0);
assert.equal(sim.state.state, "carry", "Pet picks up and carries toy");
assert.ok(sounds.includes("squeak"), "Squeak plays on toy pickup");
stepSeconds(sim, 2.5);
assert.ok(sim.state.bubble.length > 0, "Catch message appears after carrying toy");

// 7. Sleep & wake (lamp turns on while sleeping, off when awake)
sim.clickHouseRight();
stepSeconds(sim, 8);
assert.equal(sim.state.state, "sleep");
assert.equal(sim.state.lampOn, true);
assert.ok(sim.getHitboxes().every((b) => b.id !== "pet"), "Pet hitbox hidden while inside house");
sim.clickHouseLeft();
assert.equal(sim.state.bubble, "Good morning!");
assert.equal(sim.state.lampOn, false);

// 8. Context awareness: meeting does not override user sleep
stepSeconds(sim, 3);
sim.goToSleep(true);
stepSeconds(sim, 4);
sim.applyOsContext("idle", "Finder");
assert.equal(sim.state.state, "sleep", "User sleep is never interrupted by context");
sim.wakeUp();
stepSeconds(sim, 3);

// 9. Context awareness: coding knock + 20-min cooldown + quiet mode
fakeNow += 1_300_000;
sim.applyOsContext("coding", "Visual Studio Code");
assert.equal(sim.state.state, "knock");
assert.equal(sim.state.bubble, "Knock knock! Water break?");
stepSeconds(sim, 3);
fakeNow += 10_000;
sim.applyOsContext("coding", "Visual Studio Code");
assert.notEqual(sim.state.state, "knock", "Knock must obey 20-minute cooldown");

sim.toggleQuietMode();
assert.equal(sim.state.quietMode, true);
assert.equal(sim.state.bubble, "Quiet mode on");
fakeNow += 300_000;
sim.state.state = "idle";
sim.applyOsContext("coding", "Cursor");
assert.notEqual(sim.state.state, "knock", "Knock must stay disabled in quiet mode");

// 10. Context awareness: video -> couch popcorn -> leave couch
sim.applyOsContext("video", "IINA");
stepSeconds(sim, 8);
assert.equal(sim.state.state, "couch");
assert.equal(sim.state.lampOn, true);
sim.applyOsContext("idle", "Finder");
assert.equal(sim.state.state, "idle");
assert.equal(sim.state.lampOn, false);

// 11. Context awareness: meeting sleeps and auto-wakes when meeting ends
sim.applyOsContext("meeting", "Zoom");
stepSeconds(sim, 9);
assert.equal(sim.state.state, "sleep");
sim.applyOsContext("idle", "Finder");
assert.equal(sim.state.state, "happy");
assert.equal(sim.state.bubble, "Good morning!");

// 12. Utility AI brain: species temperaments differ (dog social/playful vs cat curious/cozy)
const dogBrain = createPetSimulation({ profile: { pet_type: "dog", name: "Buddy" }, rng: () => 0.4 }).brain;
const catBrain = createPetSimulation({ profile: { pet_type: "cat", name: "Mochi" }, rng: () => 0.4 }).brain;
assert.ok(dogBrain.getTemperament().socialWeight > catBrain.getTemperament().socialWeight);
assert.ok(catBrain.getTemperament().curiosityWeight > dogBrain.getTemperament().curiosityWeight);

// 13. Anti-loop recency decay produces varied spontaneous decisions
const picked = new Set();
for (let i = 0; i < 8; i++) {
  picked.add(sim.brain.decide({ contextMode: "idle", quietMode: false, canKnock: false }).action);
  sim.brain.updateDrives(4, "idle");
}
assert.ok(picked.size >= 3, "Anti-loop brain should choose varied actions instead of looping");
const info = sim.brain.explain("coding", false, true);
assert.ok(Array.isArray(info.topCandidates) && info.topCandidates.length > 0);

// 14. Squash-and-stretch spring settles smoothly back to (1, 1)
sim.state.scaleX = 0.85;
sim.state.scaleY = 1.15;
stepSeconds(sim, 1.2);
assert.ok(Math.abs(sim.state.scaleX - 1) < 0.02, "scaleX settles smoothly back to 1");
assert.ok(Math.abs(sim.state.scaleY - 1) < 0.02, "scaleY settles smoothly back to 1");

// 15. Music vibe mode spawns floating notes and returns to idle when music stops
sim.applyOsContext("music", "Spotify");
assert.equal(sim.state.state, "music");
stepSeconds(sim, 1.5);
assert.ok(sim.state.notes.length > 0, "Music vibe mode spawns floating notes");
sim.applyOsContext("idle", "Finder");
assert.equal(sim.state.state, "idle");

// 16. Funny real-pet antics: tailChase, bellyFlop, boopNose
sim.tailChase();
assert.equal(sim.state.state, "spin");
stepSeconds(sim, 3.2);
assert.equal(sim.state.state, "idle", "Tail chase returns smoothly to idle");

sim.bellyFlop();
assert.equal(sim.state.state, "flop");
stepSeconds(sim, 3.5);
assert.equal(sim.state.state, "idle", "Belly flop returns smoothly to idle");

sim.boopNose();
assert.ok(sim.state.boopRings.length > 0, "Boop spawns expanding pink ring");
stepSeconds(sim, 1.5);
assert.equal(sim.state.state, "idle", "Boop returns smoothly to idle");

// 17. Smarter pet: quiet_mode persists, live brain.learn(), and coding+music stays at mini laptop
const smartSim = createPetSimulation({
  profile: { pet_type: "cat", name: "Mochi", affection: 10, quiet_mode: true },
  now: () => fakeNow,
  rng: () => 0.45,
});
assert.equal(smartSim.state.quietMode, true, "quiet_mode restores from saved profile");
const learnedQ = smartSim.brain.learn(1.0, "coding", "code_copy");
assert.ok(learnedQ > 0, "Live on-device Q-learning updates preference weight");
smartSim.applyOsContext("coding", "VS Code");
assert.equal(smartSim.state.state, "copy");
fakeNow += 2_000;
smartSim.applyOsContext("music", "Spotify");
assert.equal(smartSim.state.state, "copy", "Smart blend keeps mini laptop while skipping a song");
assert.equal(smartSim.state.codingWithMusic, true);

// 18. 24-bit coat palettes cycle cleanly per species and reset validly on switch
const dogCoats = new Set();
for (let i = 0; i < 4; i++) dogCoats.add(sim.cycleCoat());
assert.equal(dogCoats.size, 4, "All 4 dog coat palettes should be reachable");
assert.equal(sim.state.profile.coat, "golden", "Dog coat cycle wraps back to golden");

sim.setProfile({ pet_type: "cat", name: "Mochi", affection: 20 });
assert.equal(sim.state.profile.coat, "tabby", "Switching to cat defaults to tabby coat");
const catCoats = new Set();
for (let i = 0; i < 4; i++) catCoats.add(sim.cycleCoat());
assert.equal(catCoats.size, 4, "All 4 cat coat palettes should be reachable");
assert.equal(sim.state.profile.coat, "tabby", "Cat coat cycle wraps back to tabby");

// 19. Persistent AI brain memory merges saved Q-values + drives & emits onMemoryChange
let persistedSnap = null;
const memSim = createPetSimulation({
  profile: { pet_type: "cat", name: "Mochi", affection: 30 },
  now: () => fakeNow,
  rng: () => 0.4,
  onMemoryChange: (m) => {
    persistedSnap = m;
  },
});
memSim.brain.loadMemory({ q_table: { "coding:content": { code_watch: 0.4 } } });
memSim.brain.learn(0.9, "idle", "climb_window");
assert.ok(persistedSnap && persistedSnap.version === 2, "onMemoryChange emits v2 memory snapshot");
const restoredSim = createPetSimulation({ profile: { pet_type: "cat", name: "Mochi" }, rng: () => 0.4 });
restoredSim.brain.loadMemory({ q_table: { "coding:content": { code_watch: 0.4 } } });
restoredSim.brain.loadMemory(persistedSnap, { merge: true });
const mergedMem = restoredSim.brain.getMemory();
assert.equal(mergedMem.q_table["coding:content"].code_watch, 0.4, "Baseline Python Q-values stay intact");
assert.ok(mergedMem.q_table["idle:content"].climb_window > 0, "User-learned Q-values persist across reload");

// 20. Window climbing & mood-aware perch + safe meeting drop
const winBounds = { x: 400, y: 260, w: 460, h: 260 };
assert.equal(sim.climbWindow(winBounds, { allowRandomNap: false }), true);
assert.equal(sim.state.state, "climb");
stepSeconds(sim, 1.4);
assert.equal(sim.state.state, "perch", "Pet lands smoothly onto window top edge");
assert.equal(Math.round(sim.state.y), 260, "Perched pet rests cleanly on window top edge");
const perchHitbox = sim.getHitboxes().find((b) => b.id === "pet");
assert.ok(perchHitbox && perchHitbox.y < 260, "Pet hitbox moves up to window perch");
sim.dropFromWindow();
assert.equal(sim.state.state, "drop");
stepSeconds(sim, 1.2);
assert.equal(Math.round(sim.state.y), sim.state.layout.floorY + CONFIG.physics.petGroundYOffset);

// 21. Drag-and-drop onto window triggers realistic reaction (freeze / perch_sleep / perch)
sim.startDrag(240, 500);
assert.equal(sim.state.state, "drag");
sim.moveDrag(520, 260);
assert.equal(sim.state.state, "drag");
assert.equal(sim.endDrag(520, 260, winBounds), true);
assert.ok(
  ["freeze", "perch_sleep", "perch"].includes(sim.state.state),
  "Dropping onto window edge produces freeze, perch_sleep, or perch"
);
sim.dropFromWindow();
stepSeconds(sim, 1.0);

// 22. Climb-to-nap variant curls up on window ledge and spawns Zzz
assert.equal(sim.climbWindow(winBounds, { forceNap: true }), true);
stepSeconds(sim, 1.5);
assert.equal(sim.state.state, "perch_sleep", "Climb-to-nap settles into curled perch_sleep");
stepSeconds(sim, 1.8);
assert.ok(sim.state.zzz.length > 0, "Window nap spawns floating Zzz glyphs");

// 23. Manual window shake startles, while normal window movement NEVER triggers fear
assert.equal(sim.triggerWindowShake(), true);
assert.equal(sim.state.state, "scared");
assert.ok(sim.state.shiverAmp > 0, "Shaking window causes trembling");
assert.equal(sim.state.alertIcon, "!", "Startled pet shows ! alert icon");
sim.setActiveWindow({ x: 580, y: 260, w: 460, h: 260 }); // normal move keeps pet riding calmly
assert.notEqual(sim.state.state, "drop", "Normal window movement never triggers fear drop");
sim.setActiveWindow(null); // window closed -> calm glide down
assert.equal(sim.state.state, "drop");
stepSeconds(sim, 1.0);
assert.equal(Math.round(sim.state.y), sim.state.layout.floorY + CONFIG.physics.petGroundYOffset);

// 24. Reusable AnimationController enforces priority, cooldown, auto-exit & 3-level harmless events
assert.equal(sim.triggerHarmlessEvent(1), "curious");
assert.equal(sim.animator.getStateInfo().state, "curious");
stepSeconds(sim, 1.8);
assert.equal(sim.animator.getStateInfo().state, "idle", "Curious auto-returns to idle");
assert.equal(sim.animator.transition("bark"), true);
assert.equal(sim.animator.isOnCooldown("bark"), true, "Bark enforces cooldown to prevent spam");
assert.ok(sim.animator.getMissingAssets().length >= 10, "Missing dedicated PNGs are reported honestly");

// 25. Real-life 3-phase pivot turn (slow -> front-facing pivot -> launch -> idle)
sim.state.facing = -1;
sim.state.isTurning = false;
sim.requestFacing(1);
assert.equal(sim.state.isTurning, true);
assert.equal(sim.state.turnPhase, "slow");
stepSeconds(sim, 0.12);
assert.equal(sim.state.turnPhase, "pivot", "Mid-turn shows front-facing pivot phase");
assert.equal(sim.state.facing, 1);
stepSeconds(sim, 0.08);
assert.equal(sim.state.turnPhase, "launch", "Launches smoothly into new direction");
stepSeconds(sim, 0.12);
assert.equal(sim.state.isTurning, false, "Turn finishes cleanly without getting stuck");

// 26. Fullscreen fades out house & bowls (only couch stays); desktop restores them
sim.setFullscreen(true);
stepSeconds(sim, 1.5);
assert.ok(sim.state.houseEnvAlpha < 0.05, "House fades out in fullscreen");
const fsIds = sim.getHitboxes().map((b) => b.id);
assert.ok(!fsIds.includes("house") && !fsIds.includes("water") && !fsIds.includes("food"), "Hidden house/bowls drop hitboxes in fullscreen");
assert.ok(fsIds.includes("couch"), "Couch stays visible & clickable in fullscreen");
sim.setFullscreen(false);
stepSeconds(sim, 1.5);
assert.ok(sim.state.houseEnvAlpha > 0.95, "House fades back in on desktop");
assert.ok(sim.getHitboxes().some((b) => b.id === "house"), "House hitbox returns on desktop");

console.log("All 26 Cozy Companion smoke checks passed.");
