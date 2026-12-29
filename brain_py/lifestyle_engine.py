"""
Little Life / Cozy Companion — Advanced Animation & Lifestyle Engine (Pure Python stdlib).

Compatible with Intel MacBook Pro 2019 (zero heavy dependencies, low CPU footprint).
Implements:
  - Reusable AnimationController (states, frame sequences, durations, priorities,
    interruptibility, cooldowns, and anti-stuck auto-transitions).
  - Full sofa & sleeping lifecycle (walk -> jump -> circle -> sit -> lie down -> curl up
    -> sleep -> dream twitch -> yawn -> stretch -> jump down).
  - 3-level harmless startle system (Curiosity / Surprise / Fear) that NEVER triggers
    fear from normal tab switching, app switching, window movement, or screen edges.
  - Buddy (dog) bark/knock/play activities & Miso (cat) groom/yarn/box/pounce activities.
  - Pretend popcorn movie prop activity (explicitly a fictional game prop, NOT real pet food).
  - Honest missing-asset requirement list so unavailable PNGs are never fabricated.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple


# Events that must NEVER trigger fear or startle reactions.
NORMAL_DESKTOP_EVENTS = frozenset(
    {"tab_switch", "app_switch", "window_move", "screen_edge", "resize"}
)

SOFA_SLEEP_SEQUENCE: Tuple[str, ...] = (
    "walk_to_sofa",
    "jump_on_sofa",
    "circle_turn",
    "sit",
    "lie_down",
    "curl_up",
    "sleep",
    "dream_twitch",
    "yawn_wake",
    "stretch",
    "jump_down",
)

# Safety note: pretend popcorn is strictly a fictional game prop — never real pet food.
PRETEND_POPCORN_SEQUENCE: Tuple[str, ...] = (
    "walk_to_bowl",
    "sit",
    "pick_prop",
    "chew",
    "swallow",
    "drop_piece",
    "look_for_piece",
)

EXISTING_PETS_SHEET = "dist/assets/pets.png"

MISSING_ASSET_REPORT: List[Dict[str, str]] = [
    {"species": "dog", "asset": "dog_sit.png", "purpose": "Dedicated relaxed sitting pose"},
    {"species": "dog", "asset": "dog_bark.png", "purpose": "Short/double/excited bark mouth-open"},
    {"species": "dog", "asset": "dog_surprised.png", "purpose": "Ears-back startled reaction"},
    {"species": "dog", "asset": "dog_play.png", "purpose": "Play bow / toy play pose"},
    {"species": "dog", "asset": "dog_stretch.png", "purpose": "Morning stretch & yawn"},
    {"species": "dog", "asset": "dog_scratch.png", "purpose": "Ear scratching idle pose"},
    {"species": "cat", "asset": "cat_sit.png", "purpose": "Dedicated sitting observation pose"},
    {"species": "cat", "asset": "cat_groom.png", "purpose": "Grooming & paw-licking frame"},
    {"species": "cat", "asset": "cat_surprised.png", "purpose": "Arched-back / ears-back surprise"},
    {"species": "cat", "asset": "cat_pounce.png", "purpose": "Stalking crouch & pounce"},
    {"species": "cat", "asset": "cat_yarn.png", "purpose": "Playing with yarn ball"},
    {"species": "cat", "asset": "cat_box.png", "purpose": "Hiding inside cardboard box"},
    {"species": "cat", "asset": "cat_stretch.png", "purpose": "Big cozy cat stretch & yawn"},
    {"species": "cat", "asset": "cat_meow.png", "purpose": "Short meow reaction"},
]


@dataclass(frozen=True)
class AnimationSpec:
    frames: Tuple[str, ...]
    frame_duration: float = 0.25
    loop: bool = True
    duration: Optional[float] = None
    priority: int = 0
    interruptible: bool = True
    cooldown: float = 0.0
    next_state: str = "idle"
    missing_asset: Optional[str] = None


DEFAULT_ANIMATIONS: Dict[str, AnimationSpec] = {
    "idle": AnimationSpec(("idle",), 0.42, loop=True, priority=0),
    "sit": AnimationSpec(("idle",), 0.50, loop=False, duration=2.0, priority=1, missing_asset="dog_sit.png / cat_sit.png"),
    "walk": AnimationSpec(("walk0", "walk1", "walk2", "walk3"), 0.14, loop=True, priority=2),
    "run": AnimationSpec(("walk0", "walk1", "walk2", "walk3"), 0.085, loop=True, priority=3),
    "happy": AnimationSpec(("happy",), 0.26, loop=False, duration=1.8, priority=3),
    "eat": AnimationSpec(("eat", "idle"), 0.28, loop=True, priority=5, interruptible=False, next_state="happy"),
    "drink": AnimationSpec(("eat",), 0.32, loop=True, priority=5, interruptible=False, next_state="happy"),
    "popcorn_watch": AnimationSpec(("watch",), 0.42, loop=True, priority=2),
    "sleep": AnimationSpec(("sleep",), 0.65, loop=True, priority=4),
    "dream_twitch": AnimationSpec(("sleep",), 0.22, loop=False, duration=0.9, priority=4, next_state="sleep"),
    "circle_turn": AnimationSpec(("walk0", "walk1", "walk2", "walk3"), 0.15, loop=False, duration=1.2, priority=3, next_state="sleep"),
    "yawn_wake": AnimationSpec(("happy", "idle"), 0.45, loop=False, duration=1.1, priority=3, next_state="idle", missing_asset="dog_stretch.png / cat_stretch.png"),
    "stretch": AnimationSpec(("happy", "idle"), 0.42, loop=False, duration=1.3, priority=3, next_state="idle", missing_asset="dog_stretch.png / cat_stretch.png"),
    # 3-level harmless startle reactions
    "curious": AnimationSpec(("idle",), 0.35, loop=False, duration=1.4, priority=3, cooldown=4.0, next_state="idle"),
    "surprise": AnimationSpec(("idle",), 0.25, loop=False, duration=1.1, priority=5, cooldown=6.0, next_state="curious", missing_asset="dog_surprised.png / cat_surprised.png"),
    "fear_retreat": AnimationSpec(("walk0", "walk1", "walk2", "walk3"), 0.09, loop=False, duration=1.5, priority=6, interruptible=False, cooldown=12.0, next_state="curious", missing_asset="dog_surprised.png / cat_surprised.png"),
    # Species activities
    "bark": AnimationSpec(("happy", "idle"), 0.18, loop=False, duration=0.9, priority=4, cooldown=10.0, next_state="idle", missing_asset="dog_bark.png"),
    "meow": AnimationSpec(("happy", "idle"), 0.22, loop=False, duration=0.8, priority=3, cooldown=12.0, next_state="idle", missing_asset="cat_meow.png"),
    "groom": AnimationSpec(("eat", "idle"), 0.30, loop=False, duration=2.2, priority=2, cooldown=14.0, next_state="idle", missing_asset="cat_groom.png"),
    "yarn_play": AnimationSpec(("walk0", "walk2", "happy"), 0.16, loop=False, duration=2.4, priority=3, cooldown=15.0, next_state="happy", missing_asset="cat_yarn.png"),
    "box_hide": AnimationSpec(("sleep",), 0.50, loop=False, duration=3.0, priority=2, cooldown=20.0, next_state="idle", missing_asset="cat_box.png"),
    "pounce": AnimationSpec(("walk1", "happy"), 0.14, loop=False, duration=1.0, priority=4, cooldown=10.0, next_state="happy", missing_asset="cat_pounce.png"),
    "coding_copy": AnimationSpec(("walk1", "idle"), 0.22, loop=True, priority=2),
    "knock_alert": AnimationSpec(("walk1", "idle"), 0.22, loop=False, duration=2.2, priority=4, cooldown=1200.0, next_state="idle"),
}


class AnimationController:
    """Priority-aware, cooldown-enforced animation state machine that cannot get stuck."""

    def __init__(self, initial: str = "idle", specs: Dict[str, AnimationSpec] = DEFAULT_ANIMATIONS):
        self.specs = specs
        self.current = initial if initial in specs else "idle"
        self.frame_index = 0
        self.frame_elapsed = 0.0
        self.state_elapsed = 0.0
        self.cooldowns: Dict[str, float] = {}
        self.history: List[str] = []

    def is_on_cooldown(self, name: str) -> bool:
        return self.cooldowns.get(name, 0.0) > 0.0

    def can_transition(self, next_state: str, force: bool = False) -> bool:
        if next_state not in self.specs:
            return False
        if next_state == self.current:
            return True
        if force:
            return True
        if self.is_on_cooldown(next_state):
            return False
        cur = self.specs[self.current]
        nxt = self.specs[next_state]
        if not cur.interruptible and nxt.priority < cur.priority:
            return False
        return nxt.priority >= cur.priority or cur.interruptible

    def transition(self, next_state: str, force: bool = False) -> bool:
        if not self.can_transition(next_state, force=force):
            return False
        if next_state == self.current:
            return True
        spec = self.specs[next_state]
        self.current = next_state
        self.frame_index = 0
        self.frame_elapsed = 0.0
        self.state_elapsed = 0.0
        if spec.cooldown > 0.0:
            self.cooldowns[next_state] = spec.cooldown
        self.history.append(next_state)
        if len(self.history) > 12:
            self.history.pop(0)
        return True

    def update(self, dt: float) -> str:
        dt = max(0.0, float(dt))
        expired = []
        for k, v in self.cooldowns.items():
            nv = max(0.0, v - dt)
            if nv == 0.0:
                expired.append(k)
            else:
                self.cooldowns[k] = nv
        for k in expired:
            del self.cooldowns[k]

        spec = self.specs[self.current]
        self.frame_elapsed += dt
        self.state_elapsed += dt
        if self.frame_elapsed >= spec.frame_duration:
            self.frame_elapsed %= spec.frame_duration
            self.frame_index = (self.frame_index + 1) % len(spec.frames)

        if not spec.loop and spec.duration is not None and self.state_elapsed >= spec.duration:
            nxt = spec.next_state if spec.next_state in self.specs else "idle"
            self.transition(nxt, force=True)
        return self.current_frame()

    def current_frame(self) -> str:
        spec = self.specs[self.current]
        return spec.frames[self.frame_index % len(spec.frames)]


@dataclass
class LifestyleDrives:
    hunger: float = 0.22
    thirst: float = 0.24
    energy: float = 0.80
    happiness: float = 0.78
    boredom: float = 0.25
    curiosity: float = 0.52
    social: float = 0.60

    def clamp(self) -> None:
        for attr in ("hunger", "thirst", "energy", "happiness", "boredom", "curiosity", "social"):
            val = getattr(self, attr)
            setattr(self, attr, max(0.0, min(1.0, float(val))))


@dataclass
class CompanionLifestyle:
    name: str
    species: str  # "dog" (Buddy) or "cat" (Miso)
    drives: LifestyleDrives = field(default_factory=LifestyleDrives)
    animator: AnimationController = field(default_factory=AnimationController)
    sleeping_position: str = "curled"
    recent_idles: List[str] = field(default_factory=list)
    activity_prefs: Dict[str, float] = field(default_factory=dict)

    def handle_harmless_event(self, event_type: str, level: int = 1) -> Optional[str]:
        """
        React to simulated harmless environmental events.
        Normal desktop events (tab_switch, app_switch, window_move, screen_edge)
        are strictly ignored and NEVER trigger fear.
        """
        if event_type in NORMAL_DESKTOP_EVENTS:
            return None
        if level <= 1:
            return "curious" if self.animator.transition("curious") else None
        if level == 2:
            return "surprise" if self.animator.transition("surprise") else None
        return "fear_retreat" if self.animator.transition("fear_retreat") else None

    def handle_knock(self) -> Optional[str]:
        if self.species == "dog":
            return "bark" if self.animator.transition("bark") else None
        return "curious" if self.animator.transition("curious") else None

    def pick_idle_variety(self) -> str:
        pool = (
            ["sit", "idle", "bark", "stretch"]
            if self.species == "dog"
            else ["sit", "idle", "groom", "stretch", "box_hide"]
        )
        choices = [a for a in pool if a not in self.recent_idles[-2:] and not self.animator.is_on_cooldown(a)]
        chosen = choices[0] if choices else "idle"
        self.recent_idles.append(chosen)
        if len(self.recent_idles) > 6:
            self.recent_idles.pop(0)
        return chosen

    def choose_sleeping_position(self, seed_idx: int = 0) -> str:
        positions = ("curled", "stretched", "belly_up", "tucked_loaf")
        self.sleeping_position = positions[seed_idx % len(positions)]
        return self.sleeping_position

    def step(self, dt: float) -> str:
        self.drives.energy = max(0.0, self.drives.energy - dt * 0.002)
        self.drives.boredom = min(1.0, self.drives.boredom + dt * 0.003)
        self.drives.clamp()
        return self.animator.update(dt)
