"""Automated tests for Cozy Companion's Python AI/ML brain and PetWorld simulation."""

from pathlib import Path
import tempfile

from brain_py.ai_brain import PetBrain
from brain_py.pet_sim import PetWorld


def test_species_temperament_differs() -> None:
    dog = PetBrain(species="dog", seed=1)
    cat = PetBrain(species="cat", seed=1)
    assert dog.temperament.social_weight > cat.temperament.social_weight
    assert cat.temperament.curiosity_weight > dog.temperament.curiosity_weight


def test_contextual_bandit_learns_positive_preference() -> None:
    brain = PetBrain(species="dog", seed=7)
    before = brain.get_q("coding:content", "code_watch")
    for _ in range(12):
        brain.learn(+1.0, state_key="coding:content", action="code_watch")
        brain.learn(-0.5, state_key="coding:content", action="code_knock")
    after = brain.get_q("coding:content", "code_watch")
    knock_q = brain.get_q("coding:content", "code_knock")
    assert after > before + 0.5
    assert knock_q < -0.2


def test_memory_save_and_load_roundtrip() -> None:
    brain = PetBrain(species="cat", seed=3)
    brain.learn(+0.9, state_key="idle:content", action="visit_couch")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "mem.json"
        brain.save_memory(path)
        reloaded = PetBrain(species="dog", seed=9)
        assert reloaded.load_memory(path) is True
        assert reloaded.species == "cat"
        assert abs(reloaded.get_q("idle:content", "visit_couch") - brain.get_q("idle:content", "visit_couch")) < 1e-6


def test_pet_world_interactions_and_context() -> None:
    w = PetWorld(name="Buddy", species="dog", seed=5)
    w.interact("pet")
    assert w.affection == 2
    assert w.state == "happy"

    w.interact("feed")
    for _ in range(165):
        w.tick(1.0 / 30.0)
    assert w.spilled_kibble == 3
    assert w.bubble == "Yum! Thank you!"

    w.set_context("meeting")
    for _ in range(250):
        w.tick(1.0 / 30.0)
    assert w.state == "sleep"
    assert w.lamp_on is True

    w.set_context("idle")
    assert w.state == "happy"
    assert w.bubble == "Good morning!"


if __name__ == "__main__":
    test_species_temperament_differs()
    test_contextual_bandit_learns_positive_preference()
    test_memory_save_and_load_roundtrip()
    test_pet_world_interactions_and_context()
    print("All 4 Python AI/ML test suites passed.")
