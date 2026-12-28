"""
Cozy Companion (Pix Buddy) — AI & ML Brain in Pure Python (zero external dependencies).

Two-layer architecture:
  1. AI Layer (Utility AI + Ethology):
     - Tracks gentle internal drives: energy, hunger, thirst, playfulness, curiosity, social.
     - Applies species temperament weights (social/playful Golden Pup vs curious/cozy Tabby Cat).
     - Uses 6-slot short-term memory with recency penalty to prevent robotic loops.
     - Chooses probabilistically via temperature-scaled softmax over the top 3 candidates.

  2. ML Layer (On-Device Contextual Bandit / Tabular Q-Learning):
     - Context state key: (context_mode, mood) e.g. "coding:content", "idle:playful".
     - Action space: autonomous behaviors (stroll, look_around, visit_couch, playful_hop, zoomies,
       sniff_bowl, rest_idle, code_watch, code_copy, code_knock, cozy_nap).
     - Incremental update: Q(s, a) <- Q(s, a) + alpha * (reward - Q(s, a)).
     - Epsilon-greedy exploration bonus blended smoothly with Utility AI scores.
     - Saves/loads the learned Q-table to JSON locally (100% private, no cloud calls).
"""

from __future__ import annotations

import json
import math
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class Temperament:
    label: str
    social_weight: float
    play_weight: float
    curiosity_weight: float
    autonomy_weight: float
    cozy_rest_weight: float
    zoomie_chance: float
    walk_speed_mul: float
    run_speed_mul: float
    hop_mul: float
    breath_rate: float
    pause_bias: float
    preferred_spot: float


TEMPERAMENTS: dict[str, Temperament] = {
    "dog": Temperament(
        label="Golden Pup",
        social_weight=1.25,
        play_weight=1.30,
        curiosity_weight=0.90,
        autonomy_weight=0.72,
        cozy_rest_weight=0.90,
        zoomie_chance=0.08,
        walk_speed_mul=1.06,
        run_speed_mul=1.10,
        hop_mul=1.08,
        breath_rate=2.5,
        pause_bias=0.75,
        preferred_spot=0.48,
    ),
    "cat": Temperament(
        label="Tabby Cat",
        social_weight=0.80,
        play_weight=0.95,
        curiosity_weight=1.35,
        autonomy_weight=1.32,
        cozy_rest_weight=1.28,
        zoomie_chance=0.14,
        walk_speed_mul=0.88,
        run_speed_mul=1.04,
        hop_mul=0.92,
        breath_rate=1.9,
        pause_bias=1.35,
        preferred_spot=0.72,
    ),
}


def clamp(value: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, value))


def softmax_pick(
    scored: list[dict[str, Any]],
    temperature: float,
    rng: random.Random,
    top_k: int = 3,
) -> dict[str, Any]:
    if not scored:
        return {"action": "rest_idle", "score": 0.0, "utility": 0.0, "q_bonus": 0.0}
    top = scored[:top_k]
    max_s = max(item["score"] for item in top)
    temp = max(0.05, temperature)
    exps = [math.exp((item["score"] - max_s) / temp) for item in top]
    total = sum(exps)
    r = rng.random() * total
    for item, weight in zip(top, exps):
        r -= weight
        if r <= 0:
            return item
    return top[0]


@dataclass
class PetDrives:
    energy: float = 0.82
    hunger: float = 0.22
    thirst: float = 0.24
    playfulness: float = 0.56
    curiosity: float = 0.52
    social: float = 0.62
    novelty: float = 0.70  # drives seeking fresh actions instead of repeating loops

    def as_dict(self) -> dict[str, float]:
        return {
            "energy": round(self.energy, 3),
            "hunger": round(self.hunger, 3),
            "thirst": round(self.thirst, 3),
            "playfulness": round(self.playfulness, 3),
            "curiosity": round(self.curiosity, 3),
            "social": round(self.social, 3),
            "novelty": round(self.novelty, 3),
        }


def day_period_from_hour(hour: int | None) -> str:
    """Map hour (0-23) to a gentle circadian period."""
    if hour is None:
        return "afternoon"
    if 6 <= hour < 12:
        return "morning"
    if 12 <= hour < 18:
        return "afternoon"
    if 18 <= hour < 22:
        return "evening"
    return "night"


@dataclass
class PetBrain:
    species: str = "dog"
    alpha: float = 0.22       # learning rate for Q-value updates
    epsilon: float = 0.14     # exploration probability (decays gently as it learns)
    q_weight: float = 0.72    # how strongly learned preferences shape Utility AI
    temperature: float = 0.24
    seed: int | None = None
    drives: PetDrives = field(default_factory=PetDrives)
    recent: list[str] = field(default_factory=list)
    cooldowns: dict[str, float] = field(default_factory=dict)
    q_table: dict[str, dict[str, float]] = field(default_factory=dict)
    counts: dict[str, dict[str, int]] = field(default_factory=dict)
    last_context_key: str = "idle:content"
    last_action: str = "rest_idle"
    total_decisions: int = 0
    total_rewards: float = 0.0
    mood: str = "content"
    hour: int | None = None
    personality: dict[str, float] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.species = "cat" if self.species == "cat" else "dog"
        self.rng = random.Random(self.seed)
        if not self.personality:
            self.personality = {
                "curiosity": round(0.92 + self.rng.random() * 0.22, 3),
                "cuddle": round(0.92 + self.rng.random() * 0.22, 3),
                "play": round(0.92 + self.rng.random() * 0.22, 3),
            }

    @property
    def temperament(self) -> Temperament:
        return TEMPERAMENTS[self.species]

    @property
    def day_period(self) -> str:
        return day_period_from_hour(self.hour)

    def set_species(self, species: str) -> None:
        self.species = "cat" if species == "cat" else "dog"

    def context_key(self, context_mode: str = "idle") -> str:
        return f"{context_mode}:{self.mood}"

    def compute_mood(self) -> str:
        d = self.drives
        if d.energy < 0.28:
            return "sleepy"
        if d.playfulness > 0.70 and d.energy > 0.50:
            return "playful"
        if d.curiosity > 0.68:
            return "curious"
        if d.energy < 0.50 and d.social < 0.55:
            return "cozy"
        return "content"

    def update_drives(self, dt_sec: float, current_state: str) -> None:
        d = self.drives
        t = self.temperament
        if current_state == "sleep":
            d.energy = clamp(d.energy + dt_sec * 0.032)
            d.playfulness = clamp(d.playfulness - dt_sec * 0.004)
            d.hunger = clamp(d.hunger + dt_sec * 0.002)
            d.thirst = clamp(d.thirst + dt_sec * 0.002)
        elif current_state == "couch":
            d.energy = clamp(d.energy + dt_sec * 0.012)
            d.curiosity = clamp(d.curiosity - dt_sec * 0.006)
            d.social = clamp(d.social + dt_sec * 0.003)
        elif current_state == "eat":
            d.hunger = clamp(d.hunger - dt_sec * 0.28)
            d.energy = clamp(d.energy + dt_sec * 0.018)
            d.social = clamp(d.social - dt_sec * 0.02)
        elif current_state == "drink":
            d.thirst = clamp(d.thirst - dt_sec * 0.32)
            d.energy = clamp(d.energy + dt_sec * 0.01)
        elif current_state in ("chase", "fetch", "carry"):
            d.energy = clamp(d.energy - dt_sec * 0.026)
            d.playfulness = clamp(d.playfulness - dt_sec * 0.055)
            d.thirst = clamp(d.thirst + dt_sec * 0.012)
            d.hunger = clamp(d.hunger + dt_sec * 0.008)
            d.social = clamp(d.social - dt_sec * 0.025)
        elif current_state == "happy":
            d.social = clamp(d.social - dt_sec * 0.03)
            d.playfulness = clamp(d.playfulness - dt_sec * 0.015)
        else:
            d.energy = clamp(d.energy - dt_sec * 0.0035)
            d.hunger = clamp(d.hunger + dt_sec * 0.0028)
            d.thirst = clamp(d.thirst + dt_sec * 0.0034)
            d.playfulness = clamp(d.playfulness + dt_sec * 0.0055 * t.play_weight)
            d.curiosity = clamp(d.curiosity + dt_sec * 0.0048 * t.curiosity_weight)
            d.social = clamp(d.social + dt_sec * 0.0042 * t.social_weight)

        # Decay action cooldowns
        for key in list(self.cooldowns.keys()):
            self.cooldowns[key] = max(0.0, self.cooldowns[key] - dt_sec)
            if self.cooldowns[key] == 0.0:
                del self.cooldowns[key]

        self.mood = self.compute_mood()

    def record_action(self, action: str, cooldown_sec: float = 14.0) -> None:
        self.last_action = action
        self.recent.append(action)
        if len(self.recent) > 6:
            self.recent.pop(0)
        self.cooldowns[action] = cooldown_sec
        self.total_decisions += 1

    def recency_penalty(self, action: str) -> float:
        penalty = 0.0
        n = len(self.recent)
        for i, prev in enumerate(self.recent):
            if prev == action:
                penalty += 0.28 * ((i + 1) / max(1, n))
        if self.cooldowns.get(action, 0.0) > 0.0:
            penalty += 0.65
        return penalty

    def get_q(self, state_key: str, action: str) -> float:
        return self.q_table.get(state_key, {}).get(action, 0.0)

    def learn(
        self,
        reward: float,
        state_key: str | None = None,
        action: str | None = None,
    ) -> float:
        """
        On-device Contextual Bandit update:
            Q(s, a) <- Q(s, a) + alpha * (reward - Q(s, a))
        """
        s_key = state_key or self.last_context_key
        act = action or self.last_action
        r = max(-1.0, min(1.0, float(reward)))

        row = self.q_table.setdefault(s_key, {})
        c_row = self.counts.setdefault(s_key, {})
        old_q = row.get(act, 0.0)
        new_q = old_q + self.alpha * (r - old_q)
        row[act] = round(new_q, 5)
        c_row[act] = c_row.get(act, 0) + 1
        self.total_rewards += r
        # Gentle epsilon decay so it explores early and personalizes over time
        self.epsilon = max(0.05, self.epsilon * 0.996)
        return new_q

    def notify_interaction(self, interaction_type: str) -> float | None:
        """Map user actions to gentle drives updates + positive/negative ML feedback."""
        d = self.drives
        if interaction_type == "pet":
            d.social = clamp(d.social - 0.35)
            d.curiosity = clamp(d.curiosity + 0.14)
            d.energy = clamp(d.energy + 0.05)
            return self.learn(+1.0)
        if interaction_type == "feed":
            d.hunger = clamp(d.hunger - 0.45)
            d.social = clamp(d.social - 0.12)
            return self.learn(+0.85)
        if interaction_type == "drink":
            d.thirst = clamp(d.thirst - 0.50)
            return self.learn(+0.80)
        if interaction_type == "play":
            d.playfulness = clamp(d.playfulness - 0.38)
            d.energy = clamp(d.energy - 0.12)
            return self.learn(+1.0)
        if interaction_type == "quiet_on":
            # Mild negative signal if user silenced right after a knock
            if self.last_action == "code_knock":
                return self.learn(-0.55)
            return self.learn(-0.15)
        if interaction_type == "ignored":
            return self.learn(-0.25)
        return None

    def score_candidates(
        self,
        context_mode: str = "idle",
        quiet_mode: bool = False,
        can_knock: bool = False,
    ) -> list[dict[str, Any]]:
        d = self.drives
        t = self.temperament
        s_key = self.context_key(context_mode)

        p_cur = self.personality.get("curiosity", 1.0)
        p_cud = self.personality.get("cuddle", 1.0)
        p_ply = self.personality.get("play", 1.0)
        period = self.day_period

        # Gentle circadian rhythm (morning lively, evening cozy, night quiet)
        night_calm = 1.35 if period in ("evening", "night") else 1.0
        morning_pep = 1.24 if period == "morning" else (0.78 if period == "night" else 1.0)

        raw = [
            ("rest_idle", (0.42 + (1.0 - d.energy) * 0.25) * t.autonomy_weight * night_calm - self.recency_penalty("rest_idle") * 0.6),
            ("stroll", (0.36 + d.curiosity * 0.46) * p_cur * (0.9 + 0.1 * t.walk_speed_mul) - self.recency_penalty("stroll")),
            ("look_around", (0.28 + d.curiosity * 0.50) * t.curiosity_weight * p_cur - self.recency_penalty("look_around")),
            ("stretch", (0.30 + d.novelty * 0.34) * t.cozy_rest_weight - self.recency_penalty("stretch")),
            ("visit_couch", (0.16 + (1.0 - d.energy) * 0.58) * t.cozy_rest_weight * p_cud * night_calm - self.recency_penalty("visit_couch")),
            ("playful_hop", (d.playfulness * 0.62 + d.energy * 0.25) * t.play_weight * p_ply * morning_pep - self.recency_penalty("playful_hop")),
            ("zoomies", ((0.52 + t.zoomie_chance) if (d.playfulness > 0.62 and d.energy > 0.55) else 0.05) * t.play_weight * p_ply * morning_pep - self.recency_penalty("zoomies") * 1.4),
            ("sniff_bowl", max(d.hunger, d.thirst) * 0.68 - self.recency_penalty("sniff_bowl")),
        ]

        if context_mode == "coding":
            raw.append(("code_watch", (0.46 + d.social * 0.34) * t.social_weight - self.recency_penalty("code_watch")))
            raw.append(("code_copy", (0.42 + d.curiosity * 0.38) * t.curiosity_weight - self.recency_penalty("code_copy")))
            if not quiet_mode and can_knock:
                raw.append(("code_knock", (0.38 + d.social * 0.38) * t.social_weight - self.recency_penalty("code_knock")))

        if d.energy < 0.22:
            raw.append(("cozy_nap", (0.85 - d.energy) * t.cozy_rest_weight - self.recency_penalty("cozy_nap")))

        scored: list[dict[str, Any]] = []
        for action, utility in raw:
            q_val = self.get_q(s_key, action)
            q_bonus = self.q_weight * q_val
            scored.append({
                "action": action,
                "score": round(utility + q_bonus, 4),
                "utility": round(utility, 4),
                "q_value": round(q_val, 4),
                "q_bonus": round(q_bonus, 4),
            })

        scored.sort(key=lambda x: x["score"], reverse=True)
        return scored

    def decide(
        self,
        context_mode: str = "idle",
        quiet_mode: bool = False,
        can_knock: bool = False,
        use_ml: bool = True,
    ) -> dict[str, Any]:
        s_key = self.context_key(context_mode)
        scored = self.score_candidates(context_mode, quiet_mode, can_knock)

        if use_ml and self.rng.random() < self.epsilon:
            picked = self.rng.choice(scored)
            policy = "explore"
        else:
            if not use_ml:
                # Pure Utility AI baseline without Q-bonus
                base = sorted(scored, key=lambda x: x["utility"], reverse=True)
                picked = softmax_pick(
                    [{**item, "score": item["utility"]} for item in base],
                    self.temperature,
                    self.rng,
                )
                policy = "utility_only"
            else:
                picked = softmax_pick(scored, self.temperature, self.rng)
                policy = "utility+ml"

        cooldown = 45.0 if picked["action"] == "zoomies" else (
            120.0 if picked["action"] == "code_knock" else (
                30.0 if picked["action"] == "visit_couch" else 11.0
            )
        )
        self.last_context_key = s_key
        self.record_action(picked["action"], cooldown)
        return {
            "action": picked["action"],
            "context_key": s_key,
            "policy": policy,
            "mood": self.mood,
            "score": picked["score"],
            "utility": picked["utility"],
            "q_value": picked["q_value"],
            "top": scored[:3],
        }

    def explain(self, context_mode: str = "idle", quiet_mode: bool = False, can_knock: bool = False) -> dict[str, Any]:
        return {
            "species": self.species,
            "temperament": self.temperament.label,
            "mood": self.mood,
            "epsilon": round(self.epsilon, 4),
            "total_decisions": self.total_decisions,
            "total_rewards": round(self.total_rewards, 3),
            "drives": self.drives.as_dict(),
            "recent": list(self.recent),
            "top_candidates": self.score_candidates(context_mode, quiet_mode, can_knock)[:4],
            "q_table": self.q_table,
        }

    def save_memory(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "species": self.species,
            "epsilon": self.epsilon,
            "total_decisions": self.total_decisions,
            "total_rewards": self.total_rewards,
            "q_table": self.q_table,
            "counts": self.counts,
        }
        target.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def load_memory(self, path: str | Path) -> bool:
        target = Path(path)
        if not target.exists():
            return False
        try:
            data = json.loads(target.read_text(encoding="utf-8"))
            self.set_species(data.get("species", self.species))
            self.epsilon = float(data.get("epsilon", self.epsilon))
            self.total_decisions = int(data.get("total_decisions", 0))
            self.total_rewards = float(data.get("total_rewards", 0.0))
            self.q_table = dict(data.get("q_table", {}))
            self.counts = dict(data.get("counts", {}))
            return True
        except Exception:
            return False
