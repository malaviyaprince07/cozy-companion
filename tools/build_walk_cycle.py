"""Build a real 4-frame diagonal-gait quadruped walk cycle (all 4 legs moving + tail sway)
directly from the high-resolution Golden Pup and Tabby Cat sprites in dist/assets/pets.png.

Output sprite sheet layout (9 cols x 2 rows = 1440x320, 160x160 per cell):
  0: idle, 1: walk0, 2: walk1, 3: walk2, 4: walk3, 5: happy, 6: eat, 7: sleep, 8: watch
"""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SHEET_PATH = ROOT / "dist" / "assets" / "pets.png"
CELL = 160

# Exact leg/tail pivot boxes measured from dog_walk_grid.png and cat_walk_grid.png
RIGS = {
    "dog": {
        "row": 0,
        "legs": {
            "FL": {"box": (8, 106, 54, 154), "pivot": (40, 108)},
            "FR": {"box": (58, 110, 86, 158), "pivot": (72, 110)},
            "BL": {"box": (84, 112, 112, 150), "pivot": (98, 114)},
            "BR": {"box": (118, 108, 150, 150), "pivot": (132, 110)},
        },
        "tail": {"box": (120, 24, 156, 76), "pivot": (122, 68)},
    },
    "cat": {
        "row": 1,
        "legs": {
            "FL": {"box": (14, 108, 52, 156), "pivot": (36, 110)},
            "FR": {"box": (56, 110, 82, 160), "pivot": (70, 112)},
            "BL": {"box": (86, 114, 114, 152), "pivot": (100, 116)},
            "BR": {"box": (122, 110, 152, 156), "pivot": (134, 112)},
        },
        "tail": {"box": (118, 10, 156, 80), "pivot": (124, 72)},
    },
}

# Realistic 4-beat diagonal quadruped gait (angles in degrees, positive = swing forward/left, negative = push back/right)
# Diagonal pairs: (FL, BR) move opposite to (FR, BL)
GAIT_FRAMES = [
    # walk0: original crisp stride (FL & BR forward, FR & BL back)
    {"FL": (0, 0, 0), "FR": (0, 0, 0), "BL": (0, 0, 0), "BR": (0, 0, 0), "tail": 4, "body_dy": 0},
    # walk1: passing mid-stride (FL pulls back, FR steps forward, BL forward, BR back)
    {"FL": (-8, 2, 1), "FR": (7, -2, -2), "BL": (7, -2, -2), "BR": (-7, 2, 1), "tail": 0, "body_dy": -2},
    # walk2: opposite diagonal stride (smooth natural angles, no tearing!)
    {"FL": (-13, 4, 2), "FR": (12, -3, -3), "BL": (12, -3, -2), "BR": (-12, 4, 2), "tail": -6, "body_dy": 0},
    # walk3: return passing mid-stride
    {"FL": (-5, 1, 0), "FR": (5, -1, -1), "BL": (5, -1, -1), "BR": (-5, 1, 0), "tail": -1, "body_dy": -1},
]


def remove_dog_gray_pocket(cell: Image.Image) -> Image.Image:
    """Clean the small trapped light-gray JPEG pocket between the dog's belly and back-left leg."""
    px = cell.load()
    for y in range(118, 140):
        for x in range(84, 100):
            r, g, b, a = px[x, y]
            if a > 0 and abs(r - g) < 10 and abs(g - b) < 10 and r > 175:
                px[x, y] = (0, 0, 0, 0)
    return cell


def rotate_part(img: Image.Image, box: tuple[int, int, int, int], pivot: tuple[int, int], angle: float, dx: int = 0, dy: int = 0) -> tuple[Image.Image, tuple[int, int]]:
    """Extract a leg/tail region and rotate cleanly around its hip/shoulder pivot with crisp edges."""
    x0, y0, x1, y1 = box
    part = img.crop(box)
    pad = 40
    pw = (x1 - x0) + pad * 2
    ph = (y1 - y0) + pad * 2
    tmp = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    tmp.alpha_composite(part, (pad, pad))

    piv_x = (pivot[0] - x0) + pad
    piv_y = (pivot[1] - y0) + pad
    rotated = tmp.rotate(angle, resample=Image.BICUBIC, center=(piv_x, piv_y), expand=False)

    rpx = rotated.load()
    for yy in range(rotated.height):
        for xx in range(rotated.width):
            r, g, b, a = rpx[xx, yy]
            rpx[xx, yy] = (0, 0, 0, 0) if a < 120 else (r, g, b, 255)

    paste_x = x0 - pad + dx
    paste_y = y0 - pad + dy
    return rotated, (paste_x, paste_y)


def build_walk_frame(base_walk: Image.Image, rig: dict, pose: dict) -> Image.Image:
    # Fast-path for original crisp frame (only tail gentle sway!)
    if all(pose[k][0] == 0 for k in ("FL", "FR", "BL", "BR")):
        return base_walk.copy()

    torso = base_walk.copy()
    tpx = torso.load()

    # Clear moving lower legs cleanly starting well below the torso shoulder curve
    for name, info in rig["legs"].items():
        x0, y0, x1, y1 = info["box"]
        joint_y = info["pivot"][1] + 8
        for y in range(joint_y, min(CELL, y1)):
            for x in range(max(0, x0), min(CELL, x1)):
                tpx[x, y] = (0, 0, 0, 0)

    tx0, ty0, tx1, ty1 = rig["tail"]["box"]
    for y in range(max(0, ty0), min(CELL, ty1)):
        for x in range(max(0, tx0), min(CELL, tx1)):
            tpx[x, y] = (0, 0, 0, 0)

    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    body_dy = pose["body_dy"]

    for layer_name in ("BL", "FL"):
        info = rig["legs"][layer_name]
        ang, dx, dy = pose[layer_name]
        part_img, pos = rotate_part(base_walk, info["box"], info["pivot"], ang, dx, dy + body_dy)
        out.alpha_composite(part_img, pos)

    t_info = rig["tail"]
    tail_img, tail_pos = rotate_part(base_walk, t_info["box"], t_info["pivot"], pose["tail"], 0, body_dy)
    out.alpha_composite(tail_img, tail_pos)

    out.alpha_composite(torso, (0, body_dy))

    for layer_name in ("BR", "FR"):
        info = rig["legs"][layer_name]
        ang, dx, dy = pose[layer_name]
        part_img, pos = rotate_part(base_walk, info["box"], info["pivot"], ang, dx, dy + body_dy)
        out.alpha_composite(part_img, pos)

    return out


def main() -> None:
    old = Image.open(SHEET_PATH).convert("RGBA")
    # Check if already upgraded to 9 cols
    if old.width == 9 * CELL:
        # Read existing col 1 as walk0 source? Keep safe: use col 0..8 directly
        print("Sheet already has 9 columns; rebuilding walk0..walk3 from walk0.")
        idle_dog, walk_dog = old.crop((0, 0, CELL, CELL)), old.crop((CELL, 0, 2 * CELL, CELL))
        happy_dog, eat_dog, sleep_dog, watch_dog = [old.crop((c * CELL, 0, (c + 1) * CELL, CELL)) for c in (5, 6, 7, 8)]
        idle_cat, walk_cat = old.crop((0, CELL, CELL, 2 * CELL)), old.crop((CELL, CELL, 2 * CELL, 2 * CELL))
        happy_cat, eat_cat, sleep_cat, watch_cat = [old.crop((c * CELL, CELL, (c + 1) * CELL, 2 * CELL)) for c in (5, 6, 7, 8)]
    else:
        idle_dog, walk_dog = old.crop((0, 0, CELL, CELL)), old.crop((CELL, 0, 2 * CELL, CELL))
        happy_dog, eat_dog, sleep_dog, watch_dog = [old.crop((c * CELL, 0, (c + 1) * CELL, CELL)) for c in (2, 3, 4, 5)]
        idle_cat, walk_cat = old.crop((0, CELL, CELL, 2 * CELL)), old.crop((CELL, CELL, 2 * CELL, 2 * CELL))
        happy_cat, eat_cat, sleep_cat, watch_cat = [old.crop((c * CELL, CELL, (c + 1) * CELL, 2 * CELL)) for c in (2, 3, 4, 5)]

    walk_dog = remove_dog_gray_pocket(walk_dog)

    dog_walks = [build_walk_frame(walk_dog, RIGS["dog"], pose) for pose in GAIT_FRAMES]
    cat_walks = [build_walk_frame(walk_cat, RIGS["cat"], pose) for pose in GAIT_FRAMES]

    new_sheet = Image.new("RGBA", (9 * CELL, 2 * CELL), (0, 0, 0, 0))
    dog_row = [idle_dog, *dog_walks, happy_dog, eat_dog, sleep_dog, watch_dog]
    cat_row = [idle_cat, *cat_walks, happy_cat, eat_cat, sleep_cat, watch_cat]

    for col, frame in enumerate(dog_row):
        new_sheet.alpha_composite(frame, (col * CELL, 0))
    for col, frame in enumerate(cat_row):
        new_sheet.alpha_composite(frame, (col * CELL, CELL))

    new_sheet.save(SHEET_PATH)
    print(f"Saved upgraded 9x2 walk-cycle sprite sheet: {SHEET_PATH} ({new_sheet.size})")

    # Build crisp visual proof sheet of all 4 walk frames for BOTH dog and cat
    proof = Image.new("RGBA", (CELL * 4 + 40, CELL * 2 + 80), (244, 236, 224, 255))
    d = ImageDraw.Draw(proof)
    d.text((16, 12), "4-Frame Quadruped Walk Cycle Proof (All 4 legs + tail articulated)", fill=(48, 28, 20, 255))
    for i in range(4):
        proof.alpha_composite(dog_walks[i], (16 + i * CELL, 40))
        proof.alpha_composite(cat_walks[i], (16 + i * CELL, 40 + CELL))
        d.text((68 + i * CELL, 40 + CELL * 2 + 8), f"walk{i}", fill=(48, 28, 20, 255))
    proof.save("/tmp/walk_cycle_proof.png")
    print("Saved /tmp/walk_cycle_proof.png")


if __name__ == "__main__":
    main()
