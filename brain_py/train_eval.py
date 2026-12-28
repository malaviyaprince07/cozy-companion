"""
Train & evaluate Cozy Companion's Python AI + ML brain across 600 multi-context episodes.

Simulates morning / afternoon / evening / night developer routines across coding,
idle break, and video relaxation contexts, comparing:
  1. Pure Utility AI (no learning)
  2. Utility AI + On-Device Contextual Bandit (Q-learning)

Saves the trained Q-table to dist/assets/brain_memory.json so the live desktop/browser
pet boots directly with its Python-trained brain!
"""

from __future__ import annotations

from pathlib import Path

from .ai_brain import PetBrain

USER_REWARDS = {
    "coding": {
        "code_watch": +0.92,
        "code_copy": +0.78,
        "code_knock": -0.40,
        "stretch": +0.55,
        "rest_idle": +0.42,
        "stroll": +0.18,
        "zoomies": -0.25,
    },
    "idle": {
        "playful_hop": +0.95,
        "zoomies": +0.86,
        "stretch": +0.72,
        "look_around": +0.58,
        "visit_couch": +0.44,
        "stroll": +0.42,
        "rest_idle": +0.12,
    },
    "video": {
        "visit_couch": +0.96,
        "rest_idle": +0.55,
        "stretch": +0.35,
        "playful_hop": -0.15,
        "zoomies": -0.35,
    },
}

HOURS = (9, 14, 19, 23)


def run_episodes(brain: PetBrain, episodes: int, use_ml: bool) -> float:
    total = 0.0
    ctxs = ("coding", "idle", "video")
    for ep in range(episodes):
        ctx = ctxs[ep % len(ctxs)]
        brain.hour = HOURS[ep % len(HOURS)]
        brain.update_drives(3.5, "idle")
        decision = brain.decide(context_mode=ctx, quiet_mode=False, can_knock=True, use_ml=use_ml)
        reward = USER_REWARDS[ctx].get(decision["action"], 0.0)
        total += reward
        if use_ml:
            brain.learn(reward, state_key=decision["context_key"], action=decision["action"])
    return total / max(1, episodes)


def main() -> None:
    baseline_brain = PetBrain(species="dog", seed=42)
    ml_brain = PetBrain(species="dog", seed=42)

    base_avg = run_episodes(baseline_brain, 600, use_ml=False)
    ml_early = run_episodes(ml_brain, 100, use_ml=True)
    ml_late = run_episodes(ml_brain, 500, use_ml=True)

    mem_path = Path(__file__).resolve().parent.parent / "dist" / "assets" / "brain_memory.json"
    ml_brain.save_memory(mem_path)

    print("=== Cozy Companion Python AI + ML Evaluation (600 Episodes) ===")
    print(f"Utility AI Baseline (no ML):      avg reward = {base_avg:+.3f}")
    print(f"Contextual Bandit (first 100 ep): avg reward = {ml_early:+.3f}")
    print(f"Contextual Bandit (next 500 ep):  avg reward = {ml_late:+.3f}")
    print(f"Improvement over baseline:        {ml_late - base_avg:+.3f}")
    print(f"Contexts learned:                 {len(ml_brain.q_table)}")
    print(f"Saved learned Q-table to:         {mem_path}")

    for ctx_key in sorted(ml_brain.q_table.keys())[:4]:
        row = ml_brain.q_table[ctx_key]
        best = sorted(row.items(), key=lambda kv: kv[1], reverse=True)[:3]
        summary = ", ".join(f"{a}={v:+.2f}" for a, v in best)
        print(f"  [{ctx_key:<18}] -> {summary}")


if __name__ == "__main__":
    main()
