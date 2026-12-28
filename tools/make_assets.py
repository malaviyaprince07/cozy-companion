"""Generate Cozy Companion assets using the user's exact house & couch references plus high-res 128x128 pets."""

from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

from pets import (
    CREAM,
    EYE_DARK,
    EYE_WHITE,
    FRAME_NAMES,
    NOSE_DARK,
    PET_OUTLINE,
    draw_sleeping_pet_in_door,
    render_dog_face_icon,
    render_sprite_sheet,
)
from pixel import OUTLINE_SOFT, PixelCanvas

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "dist" / "assets"
ICONS_DIR = ROOT / "src-tauri" / "icons"

REF_COUCH = Path("/home/antigravity/upload/458a8bd9-9f05-47c3-a738-1a2691745913/IMG_0278.JPG")
REF_HOUSE = Path("/home/antigravity/upload/458a8bd9-9f05-47c3-a738-1a2691745913/IMG_0262.jpg")

ROOF_BANDS = (
    (168, 108, 66, 255),
    (148, 92, 54, 255),
    (128, 76, 44, 255),
    (108, 62, 34, 255),
    (86, 48, 28, 255),
)
WOOD_POST = (
    (138, 96, 64, 255),
    (108, 72, 46, 255),
    (78, 50, 32, 255),
)
BOWL_RED = (
    (242, 104, 88, 255),
    (216, 66, 56, 255),
    (178, 42, 36, 255),
    (132, 26, 24, 255),
)
BOWL_BLUE = (
    (126, 194, 242, 255),
    (84, 154, 214, 255),
    (52, 114, 178, 255),
    (34, 80, 134, 255),
)
WATER_SURF = (
    (204, 242, 255, 255),
    (146, 212, 246, 255),
    (96, 172, 226, 255),
)
DOOR_GLOW_BOTTOM = (255, 226, 132, 255)
DOOR_GLOW_MID = (248, 186, 84, 255)
DOOR_GLOW_TOP = (176, 106, 48, 255)


def extract_reference_sprite(path: Path, target_width: int, bg_tol: int = 34) -> Image.Image:
    """Flood-fill remove flat outer gray background from a user reference image while preserving inner cream/white pixels."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    px = img.load()

    # Sample background color from the four corners
    samples = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
    bg_r = sum(c[0] for c in samples) // 4
    bg_g = sum(c[1] for c in samples) // 4
    bg_b = sum(c[2] for c in samples) // 4

    def is_bg(c: tuple[int, int, int, int]) -> bool:
        return (
            abs(c[0] - bg_r) <= bg_tol
            and abs(c[1] - bg_g) <= bg_tol
            and abs(c[2] - bg_b) <= bg_tol
        )

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for sx, sy in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if is_bg(px[sx, sy]):
            visited[sy * w + sx] = 1
            q.append((sx, sy))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg(px[nx, ny]):
                    visited[idx] = 1
                    q.append((nx, ny))

    # Slight cleanup of 1px light-gray JPEG halo adjacent to transparent pixels
    to_clear = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_bg = any(
                px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
            )
            if near_bg and abs(r - g) < 12 and abs(g - b) < 12 and r > 140:
                to_clear.append((x, y))
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)

    scale = target_width / img.width
    target_height = max(1, round(img.height * scale))
    return img.resize((target_width, target_height), Image.NEAREST)


def make_house_sleep(base_house: Image.Image, species: str) -> Image.Image:
    """Turn the dark arched doorway inside the user's extracted dog house into a warm glowing door with sleeping pet."""
    out = base_house.copy()
    w, h = out.size
    px = out.load()

    # Locate the dark doorway interior region (right-center lower half)
    # Using luminance threshold so we only repaint the dark charcoal arched opening
    door_pixels = []
    y_start = int(h * 0.45)
    y_end = int(h * 0.96)
    x_start = int(w * 0.62)
    x_end = int(w * 0.90)

    for y in range(y_start, y_end):
        for x in range(x_start, x_end):
            r, g, b, a = px[x, y]
            if a > 200 and r < 82 and g < 82 and b < 82 and max(r, g, b) > 28:
                door_pixels.append((x, y))

    if not door_pixels:
        return out

    min_x = min(x for x, _ in door_pixels)
    max_x = max(x for x, _ in door_pixels)
    min_y = min(y for _, y in door_pixels)
    max_y = max(y for _, y in door_pixels)
    door_h = max(1, max_y - min_y)

    for x, y in door_pixels:
        t = (y - min_y) / door_h
        if t > 0.60:
            px[x, y] = DOOR_GLOW_BOTTOM
        elif t > 0.30:
            px[x, y] = DOOR_GLOW_MID
        else:
            px[x, y] = DOOR_GLOW_TOP

    # Draw curled sleeping pet inside the glowing doorway
    pet_layer = PixelCanvas(w, h)
    cx = (min_x + max_x) // 2 + 1
    cy = max_y - 22
    draw_sleeping_pet_in_door(pet_layer, species, cx, cy)
    pet_layer.auto_outline(PET_OUTLINE)
    out.alpha_composite(pet_layer.to_image())
    return out


def make_bowl(kind: str) -> Image.Image:
    """Crisp 64x40 ceramic pet bowl matching the user's dark-outlined pixel-art style."""
    c = PixelCanvas(64, 40)
    cx = 32
    ramp = BOWL_RED if kind == "food" else BOWL_BLUE
    # Wide sturdy ceramic base
    pts = [(cx - 24, 15), (cx + 24, 15), (cx + 28, 34), (cx - 28, 34)]
    c.fill_polygon_shaded(pts, ramp, dither=True)
    # Glossy vertical reflection stripe
    c.fill_rect(cx - 19, 19, cx - 14, 30, ramp[0])
    c.fill_rect(cx - 12, 21, cx - 10, 28, (255, 250, 245, 190))
    # Subtle dark lip under rim
    c.fill_ellipse(cx, 17, 24, 6.2, ramp[3])
    # Top oval rim
    c.fill_ellipse_shaded(cx, 14, 24, 7.6, ramp, dither=False)
    if kind == "water":
        c.fill_ellipse_shaded(cx, 14, 19, 5.2, WATER_SURF, dither=False)
        # Water shimmer highlights
        c.fill_rect(cx - 11, 12, cx - 4, 14, (242, 252, 255, 255))
        c.fill_rect(cx + 3, 15, cx + 8, 16, (242, 252, 255, 255))
        c.set(cx - 1, 12, (242, 252, 255, 255))
    else:
        # Cozy deep empty interior
        c.fill_ellipse(cx, 14, 19, 5.2, (82, 38, 30, 255))
        c.fill_ellipse(cx, 15, 15, 3.2, (62, 28, 22, 255))
        # Crisp white bone badge on front matching the house gable bone!
        c.fill_rect(cx - 6, 25, cx + 7, 29, CREAM[0])
        for kx, ky in ((cx - 7, 24), (cx - 7, 29), (cx + 7, 24), (cx + 7, 29)):
            c.fill_ellipse(kx, ky, 2.3, 2.2, CREAM[0])
    c.auto_outline(PET_OUTLINE)
    return c.to_image()


def make_toy_bone() -> Image.Image:
    """Clean, chunky, tilted classic ivory dog bone with crisp outline."""
    c = PixelCanvas(40, 40)
    # Draw centered diagonal bone
    c.fill_capsule(11, 27, 29, 13, 4.6, CREAM[:4])
    # Knuckles at each end
    for kx, ky in ((8, 24), (14, 30), (26, 10), (32, 16)):
        c.fill_ellipse_shaded(kx, ky, 5.2, 4.8, CREAM[:4], dither=False)
    # Soft top highlight
    c.line(13, 24, 26, 14, (255, 254, 248, 255))
    c.auto_outline(PET_OUTLINE)
    return c.to_image()


def make_toy_ball() -> Image.Image:
    c = PixelCanvas(40, 40)
    ball_ramp = (
        (252, 130, 108, 255),
        (232, 82, 68, 255),
        (192, 50, 44, 255),
        (146, 32, 30, 255),
    )
    c.fill_ellipse_shaded(20, 20, 13.5, 13.5, ball_ramp, dither=True)
    c.fill_ellipse(20, 20, 12.8, 2.8, CREAM[0])
    c.fill_rect(12, 11, 16, 15, (255, 238, 226, 255))
    c.auto_outline(PET_OUTLINE)
    return c.to_image()


def make_toy_bear() -> Image.Image:
    """Fuller, super-cute stitched plush teddy bear."""
    c = PixelCanvas(44, 44)
    bear_ramp = (
        (216, 160, 110, 255),
        (184, 126, 78, 255),
        (150, 96, 56, 255),
        (114, 68, 38, 255),
    )
    inner_ear = (238, 198, 162, 255)
    # Round ears
    c.fill_ellipse_shaded(13, 9, 5.0, 4.6, bear_ramp, dither=False)
    c.fill_ellipse_shaded(31, 9, 5.0, 4.6, bear_ramp, dither=False)
    c.fill_ellipse(13, 9, 2.6, 2.4, inner_ear)
    c.fill_ellipse(31, 9, 2.6, 2.4, inner_ear)
    # Arms & legs
    c.fill_ellipse_shaded(10, 27, 4.8, 4.2, bear_ramp, dither=False)
    c.fill_ellipse_shaded(34, 27, 4.8, 4.2, bear_ramp, dither=False)
    c.fill_ellipse_shaded(14, 35, 5.0, 4.4, bear_ramp, dither=False)
    c.fill_ellipse_shaded(30, 35, 5.0, 4.4, bear_ramp, dither=False)
    # Plump body + stitched cream belly
    c.fill_ellipse_shaded(22, 29, 10.2, 9.2, bear_ramp, dither=True)
    c.fill_ellipse(22, 30, 6.2, 5.4, CREAM[1])
    # Cute head
    c.fill_ellipse_shaded(22, 15, 10.4, 8.8, bear_ramp, dither=True)
    c.fill_ellipse(22, 18, 5.2, 3.6, CREAM[0])
    # Glossy eyes & nose
    c.fill_rect(16, 13, 19, 16, EYE_DARK)
    c.fill_rect(25, 13, 28, 16, EYE_DARK)
    c.set(17, 13, EYE_WHITE)
    c.set(26, 13, EYE_WHITE)
    c.fill_ellipse(22, 17, 2.4, 1.8, NOSE_DARK)
    # Tiny red bow tie
    c.fill_polygon([(18, 23), (22, 25), (18, 27)], (218, 72, 68, 255))
    c.fill_polygon([(26, 23), (22, 25), (26, 27)], (218, 72, 68, 255))
    c.fill_rect(21, 24, 23, 26, (252, 132, 118, 255))
    c.auto_outline(PET_OUTLINE)
    return c.to_image()


def build_preview(out_path: Path) -> None:
    """Build a crisp contact sheet showing every asset with the exact user couch & house and 128x128 pets."""
    sheet = Image.open(ASSETS_DIR / "pets.png").convert("RGBA")
    # Display sheet scaled to 0.5x on the overview preview so all 16 frames fit side by side cleanly
    sheet_thumb = sheet.resize((sheet.width // 2, sheet.height // 2), Image.NEAREST)

    canvas = Image.new("RGBA", (1120, 710), (242, 234, 220, 255))
    draw = ImageDraw.Draw(canvas)

    draw.text((20, 12), "Cozy Companion - Updated Art Preview (User House + Couch + 128x128 High-Res Pets)", fill=(28, 16, 12, 255))
    draw.text((20, 32), "Sprite Sheet: 16 frames x 2 rows at 128x128 native (shown at 50% width to fit all 16 columns):", fill=(74, 44, 30, 255))
    canvas.alpha_composite(sheet_thumb, (20, 54))
    for i, name in enumerate(FRAME_NAMES):
        draw.text((22 + i * 64, 186), name, fill=(74, 44, 30, 255))

    # Show 4 hero frames at FULL 1:1 128x128 resolution so user can judge pixel crispness!
    draw.text((20, 214), "Native 1:1 128x128 Detail Check (idle, happy, love, sad, curious, walkA):", fill=(28, 16, 12, 255))
    hero_cols = [("idle", 0), ("happy", 6), ("love", 12), ("sad", 15), ("curious", 14), ("walkA", 2)]
    for i, (label, col) in enumerate(hero_cols):
        row = 0 if i < 4 else 1
        crop = sheet.crop((col * 128, row * 128, (col + 1) * 128, (row + 1) * 128))
        x = 20 + i * 144
        canvas.alpha_composite(crop, (x, 236))
        draw.text((x + 36, 368), f"{label} ({'dog' if row == 0 else 'cat'})", fill=(74, 44, 30, 255))

    draw.text((20, 400), "World Objects (User's Exact House & Couch + Upgraded Bowls + Kept Lamp):", fill=(28, 16, 12, 255))
    house = Image.open(ASSETS_DIR / "house.png").convert("RGBA")
    house_sd = Image.open(ASSETS_DIR / "house_sleep_dog.png").convert("RGBA")
    house_sc = Image.open(ASSETS_DIR / "house_sleep_cat.png").convert("RGBA")
    couch = Image.open(ASSETS_DIR / "couch.png").convert("RGBA")
    lamp_off = Image.open(ASSETS_DIR / "lamp_off.png").convert("RGBA")
    lamp_on = Image.open(ASSETS_DIR / "lamp_on.png").convert("RGBA")
    bowl_w = Image.open(ASSETS_DIR / "bowl_water.png").convert("RGBA")
    bowl_f = Image.open(ASSETS_DIR / "bowl_food.png").convert("RGBA")

    canvas.alpha_composite(house, (20, 424))
    draw.text((20, 424 + house.height + 4), "house (your ref)", fill=(74, 44, 30, 255))
    canvas.alpha_composite(house_sd, (232, 424))
    draw.text((232, 424 + house_sd.height + 4), "house_sleep_dog", fill=(74, 44, 30, 255))
    canvas.alpha_composite(house_sc, (444, 424))
    draw.text((444, 424 + house_sc.height + 4), "house_sleep_cat", fill=(74, 44, 30, 255))
    canvas.alpha_composite(couch, (656, 448))
    draw.text((656, 448 + couch.height + 4), "couch (your ref)", fill=(74, 44, 30, 255))
    canvas.alpha_composite(lamp_off, (842, 434))
    draw.text((842, 562), "lamp_off", fill=(74, 44, 30, 255))
    canvas.alpha_composite(lamp_on, (900, 434))
    draw.text((900, 562), "lamp_on", fill=(74, 44, 30, 255))
    canvas.alpha_composite(bowl_w, (966, 514))
    draw.text((966, 562), "water", fill=(74, 44, 30, 255))
    canvas.alpha_composite(bowl_f, (1038, 514))
    draw.text((1038, 562), "food", fill=(74, 44, 30, 255))

    draw.text((20, 622), "Upgraded Toys & Kept Glyphs:", fill=(28, 16, 12, 255))
    sx = 20
    for fname in ("toy_bone.png", "toy_ball.png", "toy_bear.png", "heart.png", "zzz.png"):
        im = Image.open(ASSETS_DIR / fname).convert("RGBA")
        # Scale small glyphs up 2x for readability in preview
        big = im.resize((im.width * 2, im.height * 2), Image.NEAREST) if im.width < 32 else im
        canvas.alpha_composite(big, (sx, 644))
        draw.text((sx, 688), fname.replace(".png", ""), fill=(74, 44, 30, 255))
        sx += max(big.width + 44, 96)

    icon = Image.open(ICONS_DIR / "128x128.png").convert("RGBA").resize((56, 56), Image.NEAREST)
    canvas.alpha_composite(icon, (sx + 20, 636))
    draw.text((sx + 20, 694), "app icon", fill=(74, 44, 30, 255))

    basket = Image.open(ASSETS_DIR / "basket.png").convert("RGBA").resize((120, 60), Image.NEAREST)
    canvas.alpha_composite(basket, (sx + 120, 634))
    draw.text((sx + 120, 694), "basket (kept)", fill=(74, 44, 30, 255))

    canvas.save(out_path)


def generate_icons() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    icon_512 = render_dog_face_icon(512)
    icon_512.save(ICONS_DIR / "icon.png")
    for sz in (32, 128, 256):
        name = "128x128@2x.png" if sz == 256 else f"{sz}x{sz}.png"
        icon_512.resize((sz, sz), Image.NEAREST).save(ICONS_DIR / name)
    icon_512.save(ICONS_DIR / "icon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    try:
        icon_512.save(ICONS_DIR / "icon.icns", format="ICNS")
    except Exception as exc:
        print(f"Note: could not save icon.icns ({exc})")


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    ICONS_DIR.mkdir(parents=True, exist_ok=True)

    # High-resolution 128x128x16x2 sprite sheet
    render_sprite_sheet().save(ASSETS_DIR / "pets.png")

    # Exact user-uploaded couch & house designs with clean background removal
    house = extract_reference_sprite(REF_HOUSE, target_width=196)
    house.save(ASSETS_DIR / "house.png")
    make_house_sleep(house, "dog").save(ASSETS_DIR / "house_sleep_dog.png")
    make_house_sleep(house, "cat").save(ASSETS_DIR / "house_sleep_cat.png")

    couch = extract_reference_sprite(REF_COUCH, target_width=164)
    couch.save(ASSETS_DIR / "couch.png")

    # Upgraded bowls & toys matching the user's crisp dark-outlined pixel-art style
    make_bowl("food").save(ASSETS_DIR / "bowl_food.png")
    make_bowl("water").save(ASSETS_DIR / "bowl_water.png")
    make_toy_bone().save(ASSETS_DIR / "toy_bone.png")
    make_toy_ball().save(ASSETS_DIR / "toy_ball.png")
    make_toy_bear().save(ASSETS_DIR / "toy_bear.png")

    # Note: lamp_off.png, lamp_on.png, heart.png, zzz.png, door_closed.png, basket.png
    # are kept as-is per user approval.

    generate_icons()
    build_preview(ASSETS_DIR / "_preview.png")

    print("Updated assets:")
    for p in sorted(ASSETS_DIR.glob("*.png")):
        im = Image.open(p)
        print(f"  dist/assets/{p.name:<24} {im.size[0]:>4}x{im.size[1]:<4}  {p.stat().st_size:>6} B")


if __name__ == "__main__":
    main()
