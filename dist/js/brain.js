/**
 * Cozy Companion Utility AI Brain (dog vs cat ethology model).
 *
 * How it works:
 *  1. Tracks gentle internal drives (energy, hunger, thirst, playfulness, curiosity, social).
 *  2. Applies species-specific temperament weights (loyal social Golden Pup vs curious cozy Tabby Cat).
 *  3. Scores candidate behaviors with smooth utility curves + anti-loop recency decay.
 *  4. Picks naturally via temperature-scaled softmax over the top valid choices so behavior
 *     feels alive, cozy, and spontaneous — never a rigid repeating loop.
 */

export const TEMPERAMENTS = {
  dog: {
    label: "Golden Pup",
    socialWeight: 1.25,     // loves checking in on the user
    playWeight: 1.3,        // eager for fetch & playful hops
    curiosityWeight: 0.9,
    autonomyWeight: 0.72,   // tends to stay near user/center
    cozyRestWeight: 0.9,
    zoomieChance: 0.08,
    walkSpeedMul: 1.06,
    runSpeedMul: 1.1,
    hopMul: 1.08,
    breathRate: 2.5,
    pauseBias: 0.75,        // shorter pauses between explorations
    preferredSpot: 0.48,    // center-left near user & bowls
  },
  cat: {
    label: "Tabby Cat",
    socialWeight: 0.8,      // affectionate on its own schedule
    playWeight: 0.95,
    curiosityWeight: 1.35,  // loves watching & gentle exploring
    autonomyWeight: 1.32,   // comfortable doing its own thing
    cozyRestWeight: 1.28,   // drawn to warm couch & house doorway
    zoomieChance: 0.14,     // occasional playful cat zoomies!
    walkSpeedMul: 0.88,     // calm deliberate prowl
    runSpeedMul: 1.04,
    hopMul: 0.92,
    breathRate: 1.9,        // slower relaxed purr-breathing
    pauseBias: 1.35,        // longer serene sitting/observing moments
    preferredSpot: 0.72,    // leans toward the warm couch side
  },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function softmaxPick(scored, temperature, rng) {
  if (scored.length === 0) return { action: "rest_idle", score: 0 };
  const top = scored.slice(0, 3);
  const maxS = Math.max(...top.map((s) => s.score));
  const exps = top.map((s) => Math.exp((s.score - maxS) / Math.max(0.05, temperature)));
  const sum = exps.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < top.length; i++) {
    r -= exps[i];
    if (r <= 0) return top[i];
  }
  return top[0];
}

export function createPetBrain({ species = "dog", rng = Math.random, onMemoryChange = null } = {}) {
  let activeSpecies = species === "cat" ? "cat" : "dog";

  // Gentle internal drives (never harsh or guilt-tripping)
  const drives = {
    energy: 0.82,
    hunger: 0.22,
    thirst: 0.24,
    playfulness: 0.56,
    curiosity: 0.52,
    social: 0.62,
  };

  // Short-term anti-loop memory
  const memory = {
    lastAction: "rest_idle",
    recent: [],           // ring buffer of last 6 actions
    actionCooldowns: {},  // action -> remaining ms
    lastDecisionMs: 0,
    totalDecisions: 0,
    mood: "content",      // content | playful | cozy | curious | sleepy
  };

  function getTemperament() {
    return TEMPERAMENTS[activeSpecies];
  }

  function setSpecies(next) {
    activeSpecies = next === "cat" ? "cat" : "dog";
  }

  function recordAction(action, cooldownMs = 14_000) {
    memory.lastAction = action;
    memory.recent.push(action);
    if (memory.recent.length > 6) memory.recent.shift();
    memory.actionCooldowns[action] = cooldownMs;
    memory.totalDecisions += 1;
  }

  function recencyPenalty(action) {
    let penalty = 0;
    for (let i = 0; i < memory.recent.length; i++) {
      if (memory.recent[i] === action) {
        // More recent repetitions get a stronger penalty to break loops!
        const recency = (i + 1) / memory.recent.length;
        penalty += 0.28 * recency;
      }
    }
    if (memory.actionCooldowns[action] > 0) penalty += 0.65;
    return penalty;
  }

  function computeMood() {
    if (drives.energy < 0.28) return "sleepy";
    if (drives.playfulness > 0.7 && drives.energy > 0.5) return "playful";
    if (drives.curiosity > 0.68) return "curious";
    if (drives.energy < 0.5 && drives.social < 0.55) return "cozy";
    return "content";
  }

  /** Slowly evolve drives every simulation tick based on what the pet is doing. */
  function updateDrives(dtSec, currentState) {
    const temp = getTemperament();
    if (currentState === "sleep") {
      drives.energy = clamp01(drives.energy + dtSec * 0.032);
      drives.playfulness = clamp01(drives.playfulness - dtSec * 0.004);
      drives.hunger = clamp01(drives.hunger + dtSec * 0.002);
      drives.thirst = clamp01(drives.thirst + dtSec * 0.002);
    } else if (currentState === "couch") {
      drives.energy = clamp01(drives.energy + dtSec * 0.012);
      drives.curiosity = clamp01(drives.curiosity - dtSec * 0.006);
      drives.social = clamp01(drives.social + dtSec * 0.003);
    } else if (currentState === "eat") {
      drives.hunger = clamp01(drives.hunger - dtSec * 0.28);
      drives.energy = clamp01(drives.energy + dtSec * 0.018);
      drives.social = clamp01(drives.social - dtSec * 0.02);
    } else if (currentState === "drink") {
      drives.thirst = clamp01(drives.thirst - dtSec * 0.32);
      drives.energy = clamp01(drives.energy + dtSec * 0.01);
    } else if (currentState === "chase" || currentState === "fetch" || currentState === "carry") {
      drives.energy = clamp01(drives.energy - dtSec * 0.026);
      drives.playfulness = clamp01(drives.playfulness - dtSec * 0.055);
      drives.thirst = clamp01(drives.thirst + dtSec * 0.012);
      drives.hunger = clamp01(drives.hunger + dtSec * 0.008);
      drives.social = clamp01(drives.social - dtSec * 0.025);
    } else if (currentState === "happy") {
      drives.social = clamp01(drives.social - dtSec * 0.03);
      drives.playfulness = clamp01(drives.playfulness - dtSec * 0.015);
    } else {
      // Gentle living baseline drift
      drives.energy = clamp01(drives.energy - dtSec * 0.0035);
      drives.hunger = clamp01(drives.hunger + dtSec * 0.0028);
      drives.thirst = clamp01(drives.thirst + dtSec * 0.0034);
      drives.playfulness = clamp01(drives.playfulness + dtSec * 0.0055 * temp.playWeight);
      drives.curiosity = clamp01(drives.curiosity + dtSec * 0.0048 * temp.curiosityWeight);
      drives.social = clamp01(drives.social + dtSec * 0.0042 * temp.socialWeight);
    }

    // Decay action cooldowns
    const dtMs = dtSec * 1000;
    for (const key of Object.keys(memory.actionCooldowns)) {
      memory.actionCooldowns[key] = Math.max(0, memory.actionCooldowns[key] - dtMs);
      if (memory.actionCooldowns[key] === 0) delete memory.actionCooldowns[key];
    }

    memory.mood = computeMood();
  }

  /** Notify the brain of a user interaction so drives react immediately. */
  function notifyInteraction(type) {
    if (type === "pet") {
      drives.social = clamp01(drives.social - 0.35);
      drives.curiosity = clamp01(drives.curiosity + 0.14);
      drives.energy = clamp01(drives.energy + 0.05);
      recordAction("pet_joy", 6_000);
    } else if (type === "feed") {
      drives.hunger = clamp01(drives.hunger - 0.45);
      drives.social = clamp01(drives.social - 0.12);
      recordAction("eat", 20_000);
    } else if (type === "drink") {
      drives.thirst = clamp01(drives.thirst - 0.5);
      recordAction("drink", 18_000);
    } else if (type === "play") {
      drives.playfulness = clamp01(drives.playfulness - 0.38);
      drives.energy = clamp01(drives.energy - 0.12);
      recordAction("play_fetch", 12_000);
    } else if (type === "sleep") {
      recordAction("nap", 25_000);
    }
  }

  /** Score every spontaneous idle behavior using smooth utility curves + species weights. */
  function scoreCandidates(contextMode = "idle", quietMode = false, canKnock = false, hasWindow = false) {
    const t = getTemperament();
    const candidates = [
      {
        action: "rest_idle",
        score: (0.42 + (1 - drives.energy) * 0.25) * t.autonomyWeight - recencyPenalty("rest_idle") * 0.6,
      },
      {
        action: "stroll",
        score: (0.36 + drives.curiosity * 0.46) * (0.9 + 0.1 * t.walkSpeedMul) - recencyPenalty("stroll"),
      },
      {
        action: "look_around",
        score: (0.28 + drives.curiosity * 0.5) * t.curiosityWeight - recencyPenalty("look_around"),
      },
      {
        action: "visit_couch",
        score: (0.16 + (1 - drives.energy) * 0.58) * t.cozyRestWeight - recencyPenalty("visit_couch"),
      },
      {
        action: "playful_hop",
        score: (drives.playfulness * 0.62 + drives.energy * 0.25) * t.playWeight - recencyPenalty("playful_hop"),
      },
      {
        action: "zoomies",
        score:
          (drives.playfulness > 0.62 && drives.energy > 0.55 ? 0.52 + t.zoomieChance : 0.05) *
            t.playWeight -
          recencyPenalty("zoomies") * 1.4,
      },
      {
        action: "sniff_bowl",
        score: Math.max(drives.hunger, drives.thirst) * 0.68 - recencyPenalty("sniff_bowl"),
      },
    ];

    if (contextMode === "coding") {
      candidates.push({
        action: "code_watch",
        score: (0.46 + drives.social * 0.34) * t.socialWeight - recencyPenalty("code_watch"),
      });
      candidates.push({
        action: "code_copy",
        score: (0.42 + drives.curiosity * 0.38) * t.curiosityWeight - recencyPenalty("code_copy"),
      });
      if (!quietMode && canKnock) {
        candidates.push({
          action: "code_knock",
          score: (0.38 + drives.social * 0.38) * t.socialWeight - recencyPenalty("code_knock"),
        });
      }
    }

    if (drives.energy < 0.22) {
      candidates.push({
        action: "cozy_nap",
        score: (0.85 - drives.energy) * t.cozyRestWeight - recencyPenalty("cozy_nap"),
      });
    }

    if (hasWindow && drives.energy > 0.3) {
      const catPerchBonus = activeSpecies === "cat" ? 0.16 : 0.04;
      candidates.push({
        action: "climb_window",
        score:
          (0.28 + catPerchBonus + drives.curiosity * 0.42 + drives.playfulness * 0.14) *
            t.curiosityWeight -
          recencyPenalty("climb_window") * 1.15,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
  }

  // Learned Q-table synced from Python brain_py/train_eval.py (dist/assets/brain_memory.json)
  // and merged with user-persisted memory across restarts!
  let qTable = {};

  function loadMemory(data, { merge = false } = {}) {
    if (!data || typeof data !== "object") return false;
    let loaded = false;
    if (data.q_table && typeof data.q_table === "object") {
      if (merge) {
        for (const [ctxKey, actions] of Object.entries(data.q_table)) {
          if (!actions || typeof actions !== "object") continue;
          if (!qTable[ctxKey]) qTable[ctxKey] = {};
          for (const [act, val] of Object.entries(actions)) {
            if (typeof val === "number" && Number.isFinite(val)) {
              qTable[ctxKey][act] = Math.max(-1, Math.min(1, val));
            }
          }
        }
      } else {
        qTable = {};
        for (const [ctxKey, actions] of Object.entries(data.q_table)) {
          if (actions && typeof actions === "object") {
            qTable[ctxKey] = { ...actions };
          }
        }
      }
      loaded = true;
    }
    if (data.drives && typeof data.drives === "object") {
      for (const k of Object.keys(drives)) {
        if (typeof data.drives[k] === "number" && Number.isFinite(data.drives[k])) {
          drives[k] = clamp01(data.drives[k]);
        }
      }
      memory.mood = computeMood();
      loaded = true;
    }
    if (typeof data.totalDecisions === "number" && Number.isFinite(data.totalDecisions)) {
      memory.totalDecisions = Math.max(memory.totalDecisions, Math.floor(data.totalDecisions));
      loaded = true;
    }
    return loaded;
  }

  function getQBonus(contextMode, action) {
    const key = `${contextMode}:${memory.mood}`;
    const val = qTable[key]?.[action];
    return typeof val === "number" ? val * 0.72 : 0;
  }

  /** Live on-device Q-learning update so the pet adapts to your real habits over time. */
  function learn(reward, contextMode = "idle", action = memory.lastAction, alpha = 0.22) {
    if (!action) return 0;
    const key = `${contextMode}:${memory.mood}`;
    if (!qTable[key]) qTable[key] = {};
    const oldQ = typeof qTable[key][action] === "number" ? qTable[key][action] : 0;
    const r = Math.max(-1, Math.min(1, Number(reward) || 0));
    const nextQ = Number((oldQ + alpha * (r - oldQ)).toFixed(4));
    qTable[key][action] = nextQ;
    if (onMemoryChange) onMemoryChange(getMemory());
    return nextQ;
  }

  function getMemory() {
    const qCopy = {};
    for (const [k, row] of Object.entries(qTable)) {
      qCopy[k] = { ...row };
    }
    return {
      version: 2,
      q_table: qCopy,
      drives: Object.fromEntries(
        Object.entries(drives).map(([k, v]) => [k, Number(v.toFixed(4))])
      ),
      mood: memory.mood,
      totalDecisions: memory.totalDecisions,
      savedAt: Date.now(),
    };
  }

  /** Choose the next organic behavior (never a rigid loop!). */
  function decide({ contextMode = "idle", quietMode = false, canKnock = false, hasWindow = false } = {}) {
    const scored = scoreCandidates(contextMode, quietMode, canKnock, hasWindow).map((item) => {
      const qBonus = getQBonus(contextMode, item.action);
      return { ...item, score: item.score + qBonus };
    });
    scored.sort((a, b) => b.score - a.score);
    // Temperature 0.24 balances personality consistency with natural spontaneity
    const picked = softmaxPick(scored, 0.24, rng);
    const cooldown =
      picked.action === "zoomies"
        ? 45_000
        : picked.action === "code_knock"
        ? 1_200_000
        : picked.action === "climb_window"
        ? 38_000
        : picked.action === "visit_couch"
        ? 30_000
        : 11_000;
    recordAction(picked.action, cooldown);
    return {
      action: picked.action,
      score: Number(picked.score.toFixed(3)),
      mood: memory.mood,
      top: scored.slice(0, 3).map((s) => ({ action: s.action, score: Number(s.score.toFixed(3)) })),
    };
  }

  /** Natural randomized wait duration scaled by species rhythm & energy. */
  function nextDecisionDelayMs(isResting = false) {
    const t = getTemperament();
    const base = isResting ? 9_000 : 5_500;
    const spread = isResting ? 11_000 : 7_500;
    const energyFactor = 0.8 + (1 - drives.energy) * 0.45;
    return (base + rng() * spread) * t.pauseBias * energyFactor;
  }

  /** Transparent snapshot so you can inspect and learn how the AI brain scores decisions. */
  function explain(contextMode = "idle", quietMode = false, canKnock = false) {
    return {
      species: activeSpecies,
      mood: memory.mood,
      loadedPythonContexts: Object.keys(qTable).length,
      drives: Object.fromEntries(
        Object.entries(drives).map(([k, v]) => [k, Number(v.toFixed(2))])
      ),
      recent: [...memory.recent],
      totalDecisions: memory.totalDecisions,
      topCandidates: scoreCandidates(contextMode, quietMode, canKnock)
        .slice(0, 4)
        .map((s) => ({ action: s.action, score: Number(s.score.toFixed(3)) })),
    };
  }

  return {
    drives,
    memory,
    loadMemory,
    getMemory,
    learn,
    getTemperament,
    setSpecies,
    updateDrives,
    notifyInteraction,
    scoreCandidates,
    decide,
    nextDecisionDelayMs,
    explain,
  };
}
