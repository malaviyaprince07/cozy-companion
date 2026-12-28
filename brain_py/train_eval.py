"""
Train & evaluate Cozy Companion's Python AI + ML brain on a simulated user.

Compares:
  1. Pure Utility AI (no learning)
  2. Utility AI + On-Device Contextual Bandit (Q-learning)

Shows real numerical proof that the pet adapts its choices to the user's preferences!
"""

from __future__ import annotations

from pathlib import Path

from .ai_brain import PetBrain

# Simulated developer preferences (what makes THIS user happy)
USER_REWARDS = {
    "coding": {
        "code_watch": +0.9,    # loves quiet companionship while coding
        "code_copy": +0.75,    # enjoys typing mimic
        "code_knock": -0.45,   # prefers fewer knocks during deep focus
        "stroll": +0.15,
        "rest_idle": +0.35,
    },
    "idle": {
        "playful_hop": +0.95,  # loves playful hops when taking a break
        "zoomies": +0.85,
        "visit_couch": +0.40,
        "stroll": +0.30,
        "rest_idle": +0.10,
    },
}


def run_episodes(brain: PetBrain, episodes: int, use_ml: bool) -> float:
    total = 0.0
    for ep in range(episodes):
        ctx = "coding" if ep % 2 == 0 else "idle"
        brain.update_drives(3.0, "idle")
        decision = brain.decide(context_mode=ctx, quiet_mode=False, can_knock=True, use_ml=use_ml)
        reward = USER_REWARDS[ctx].get(decision["action"], 0.0)
        total += reward
        if use_ml:
            brain.learn(reward, state_key=decision["context_key"], action=decision["action"])
    return total / episodes


def main() -> None:
    episodes = 300
    baseline_brain = PetBrain(species="dog", seed=42)
    ml_brain = PetBrain(species="dog", seed=42)

    base_avg = run_episodes(baseline_brain, episodes, use_ml=False)
    ml_early = run_episodes(ml_brain, 60, use_ml=True)
    ml_late = run_episodes(ml_brain, 240, use_ml=True)

    mem_path = Path(__file__).resolve().parent.parent / "dist" / "assets" / "brain_memory.json"
    ml_brain.save_memory(mem_path)

    print("=== Cozy Companion Python AI + ML Evaluation ===")
    print(f"Utility AI Baseline (no ML):     avg reward = {base_avg:+.3f}")
    print(f"Contextual Bandit (first 60 ep): avg reward = {ml_early:+.3f}")
    print(f"Contextual Bandit (next 240 ep): avg reward = {ml_late:+.3f}")
    print(f"Improvement over baseline:       {ml_late - base_avg:+.3f}")
    print(f"Saved learned Q-table to:        {mem_path}")
    print("\nTop learned Q-values (coding:content):")
    coding_q = ml_brain.q_table.get("coding:content", {})
    for act, val in sorted(coding_q.items(), key=lambda kv: kv[1], reverse=True)[:5]:
        print(f"  {act:<14} Q = {val:+.3f}")


if __name__ == "__main__":
    main()
