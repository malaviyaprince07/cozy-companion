"""
Cozy Companion (Pix Buddy) — Full Pet Logic & Physics Simulation in Python.

Mirrors the interactive desktop pet world (house, water bowl, food bowl, couch, toys,
spring squash-and-stretch, anti-loop Utility AI + Contextual Bandit ML brain) so all
core logic can live, be tested, and be demonstrated in Python.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .ai_brain import PetBrain

PET_MESSAGES = [
    "You are doing great, keep going!",
    "One bug at a time. I am right here.",
    "Have you had a sip of water?",
    "Drop your shoulders and take a breath.",
    "I believe in you!",
    "Proud of you for showing up today.",
]


@dataclass
class PetWorld:
    name: str = "Buddy"
    species: str = "dog"
    affection: int = 0
    width: float = 1280.0
    height: float = 800.0
    dock_offset: float = 84.0
    seed: int | None = None

    x: float = 288.0
    y: float = 722.0
    vx: float = 0.0
    vy: float = 0.0
    facing: int = 1
    state: str = "idle"
    state_timer: float = 0.0
    target_x: float | None = None
    on_arrive_state: str | None = None
    context_mode: str = "idle"
    quiet_mode: bool = False
    sleep_by_user: bool = False
    lamp_on: bool = False
    kibble_count: int = 0
    spilled_kibble: int = 0
    held_toy: str | None = None
    bubble: str = ""
    bubble_timer: float = 0.0
    msg_idx: int = 0
    decision_timer: float = 6.0
    last_decision: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.brain = PetBrain(species=self.species, seed=self.seed)
        self.floor_y = self.height - self.dock_offset
        self.y = self.floor_y + 6.0
        self.house_x = 284.0
        self.water_x = 148.0
        self.food_x = 468.0
        self.couch_x = self.width - 170.0

    def say(self, text: str, duration: float = 3.4) -> None:
        self.bubble = text
        self.bubble_timer = duration

    def set_context(self, mode: str) -> None:
        prev = self.context_mode
        self.context_mode = mode
        if self.sleep_by_user or self.state in ("eat", "drink", "chase", "fetch", "carry"):
            return
        if mode == "meeting":
            self.sleep_by_user = False
            self.walk_to(self.house_x, "sleep")
        elif prev == "meeting" and self.state == "sleep":
            self.wake_up()
        elif mode == "video":
            self.walk_to(self.couch_x, "couch")
        elif prev == "video" and self.state == "couch":
            self.state = "idle"
            self.lamp_on = False

    def walk_to(self, tx: float, on_arrive_state: str | None = None) -> None:
        self.target_x = max(64.0, min(self.width - 64.0, tx))
        self.on_arrive_state = on_arrive_state
        self.state = "walk"

    def interact(self, action: str) -> dict[str, Any]:
        if action == "pet":
            if self.state != "sleep":
                self.affection = min(100, self.affection + 2)
                self.say(PET_MESSAGES[self.msg_idx % len(PET_MESSAGES)])
                self.msg_idx += 1
                self.brain.notify_interaction("pet")
                self.state = "happy"
                self.state_timer = 2.0
        elif action == "feed":
            self.kibble_count = min(16, self.kibble_count + 8)
            self.brain.notify_interaction("feed")
            self.walk_to(self.food_x, "eat")
        elif action == "drink":
            self.brain.notify_interaction("drink")
            self.walk_to(self.water_x, "drink")
        elif action == "play":
            self.held_toy = "bone"
            self.brain.notify_interaction("play")
            self.state = "chase"
            self.say("Move your cursor, click to throw!")
        elif action == "throw":
            self.held_toy = None
            self.state = "carry"
            self.state_timer = 2.0
            self.say("Good catch!")
        elif action == "sleep":
            self.sleep_by_user = True
            self.walk_to(self.house_x, "sleep")
        elif action == "wake":
            self.wake_up()
        elif action == "couch":
            self.walk_to(self.couch_x, "couch")
        elif action == "quiet":
            self.quiet_mode = not self.quiet_mode
            if self.quiet_mode:
                self.brain.notify_interaction("quiet_on")
            self.say("Quiet mode on" if self.quiet_mode else "Sounds on")
        return self.snapshot()

    def wake_up(self) -> None:
        self.sleep_by_user = False
        self.state = "happy"
        self.state_timer = 2.0
        self.lamp_on = False
        self.say("Good morning!")

    def tick(self, dt: float = 1.0 / 30.0) -> None:
        self.brain.update_drives(dt, self.state)

        if self.bubble_timer > 0:
            self.bubble_timer -= dt
            if self.bubble_timer <= 0:
                self.bubble = ""

        if self.state == "walk" and self.target_x is not None:
            dx = self.target_x - self.x
            if abs(dx) <= 6:
                self.x = self.target_x
                self.vx = 0.0
                nxt = self.on_arrive_state or "idle"
                self.target_x = None
                self.on_arrive_state = None
                self.state = nxt
                self.state_timer = 3.0 if nxt in ("eat", "drink") else 0.0
            else:
                speed = 108.0 * self.brain.temperament.walk_speed_mul
                self.facing = 1 if dx > 0 else -1
                self.vx = self.facing * speed
                self.x += self.vx * dt
        elif self.state in ("eat", "drink", "happy", "carry", "copy", "watch", "knock"):
            self.state_timer -= dt
            if self.state_timer <= 0:
                if self.state == "eat":
                    self.kibble_count = 0
                    self.spilled_kibble = 3
                    self.say("Yum! Thank you!")
                elif self.state == "drink":
                    self.say("Fresh water!")
                self.state = "idle"
        elif self.state == "idle":
            self.decision_timer -= dt
            if self.decision_timer <= 0:
                decision = self.brain.decide(
                    context_mode=self.context_mode,
                    quiet_mode=self.quiet_mode,
                    can_knock=not self.quiet_mode,
                )
                self.last_decision = decision
                self.decision_timer = 6.5 * self.brain.temperament.pause_bias
                act = decision["action"]
                if act == "visit_couch":
                    self.walk_to(self.couch_x, "couch")
                elif act == "cozy_nap":
                    self.walk_to(self.house_x, "sleep")
                elif act in ("code_copy", "code_watch", "code_knock"):
                    self.state = act.replace("code_", "")
                    self.state_timer = 3.5
                    if act == "code_knock":
                        self.say("Knock knock! Water break?")

        self.lamp_on = self.state in ("sleep", "couch")

    def snapshot(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "species": self.species,
            "affection": self.affection,
            "x": round(self.x, 1),
            "y": round(self.y, 1),
            "facing": self.facing,
            "state": self.state,
            "mood": self.brain.mood,
            "context_mode": self.context_mode,
            "quiet_mode": self.quiet_mode,
            "lamp_on": self.lamp_on,
            "kibble_count": self.kibble_count,
            "spilled_kibble": self.spilled_kibble,
            "bubble": self.bubble,
            "last_decision": self.last_decision,
            "drives": self.brain.drives.as_dict(),
        }
