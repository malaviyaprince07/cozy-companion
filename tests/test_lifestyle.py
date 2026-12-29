"""Tests for brain_py.lifestyle_engine (AnimationController, fear safety, cooldowns, stability)."""

from brain_py.lifestyle_engine import (
    MISSING_ASSET_REPORT,
    NORMAL_DESKTOP_EVENTS,
    PRETEND_POPCORN_SEQUENCE,
    SOFA_SLEEP_SEQUENCE,
    AnimationController,
    CompanionLifestyle,
)


def test_animation_controller_priority_and_cooldown():
    ac = AnimationController()
    assert ac.transition("eat") is True
    # Lower priority idle cannot interrupt uninterruptible eating
    assert ac.transition("idle") is False
    # Force reset works
    assert ac.transition("idle", force=True) is True
    # Bark enters cooldown immediately
    assert ac.transition("bark") is True
    assert ac.is_on_cooldown("bark") is True
    # Wait past bark duration (0.9s) -> auto-returns to idle (never stuck)
    for _ in range(15):
        ac.update(0.1)
    assert ac.current == "idle"
    assert ac.is_on_cooldown("bark") is True
    assert ac.transition("bark") is False


def test_normal_desktop_events_never_trigger_fear():
    buddy = CompanionLifestyle(name="Buddy", species="dog")
    miso = CompanionLifestyle(name="Miso", species="cat")
    for pet in (buddy, miso):
        for ev in NORMAL_DESKTOP_EVENTS:
            assert pet.handle_harmless_event(ev, level=3) is None
            assert pet.animator.current == "idle"
    # Harmless explicit events DO trigger graded reactions
    assert buddy.handle_harmless_event("toy_squeak", level=1) == "curious"
    assert miso.handle_harmless_event("doorbell_sim", level=2) == "surprise"
    for _ in range(28):
        miso.step(0.1)
    assert miso.animator.current == "idle"


def test_species_knock_and_idle_variety():
    buddy = CompanionLifestyle(name="Buddy", species="dog")
    miso = CompanionLifestyle(name="Miso", species="cat")
    assert buddy.handle_knock() == "bark"
    assert miso.handle_knock() == "curious"
    # Variety avoids repeating same idle consecutively
    seen = [miso.pick_idle_variety() for _ in range(4)]
    assert seen[0] != seen[1]


def test_long_running_stability_and_asset_report():
    buddy = CompanionLifestyle(name="Buddy", species="dog")
    miso = CompanionLifestyle(name="Miso", species="cat")
    assert len(SOFA_SLEEP_SEQUENCE) >= 8
    assert "chew" in PRETEND_POPCORN_SEQUENCE
    assert len(MISSING_ASSET_REPORT) >= 10
    for i in range(5000):
        buddy.step(1.0 / 30.0)
        miso.step(1.0 / 30.0)
        if i % 600 == 0:
            buddy.choose_sleeping_position(i // 600)
            miso.choose_sleeping_position(i // 600 + 1)
    assert 0.0 <= buddy.drives.energy <= 1.0
    assert 0.0 <= miso.drives.boredom <= 1.0
    assert len(buddy.animator.history) <= 12
    assert len(miso.animator.history) <= 12


if __name__ == "__main__":
    test_animation_controller_priority_and_cooldown()
    test_normal_desktop_events_never_trigger_fear()
    test_species_knock_and_idle_variety()
    test_long_running_stability_and_asset_report()
    print("All 4 Python lifestyle engine tests passed.")
