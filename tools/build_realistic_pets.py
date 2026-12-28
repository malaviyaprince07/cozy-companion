"""Extract the high-resolution realistic pixel-art dog & cat sprites, assemble pets.png,
build glowing house sleep variants with the real curled-up pets, and generate a cohesive preview.
"""

from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "dist" / "assets"
ICONS_DIR = ROOT / "src-tauri" / "icons"
ART_DIR = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/219d266f-e6b5-4664-9b57-058fc81a5ea7")

DOG_SOURCES = {
    "idle": ART_DIR / "golden_pup_idle_1798297777094.jpg",
    "walk": ART_DIR / "golden_pup_walk_1798297870824.jpg",
    "happy": ART_DIR / "golden_pup_happy_1798297809402.jpg",
    "eat": ART_DIR / "golden_pup_eat_1798298004813.jpg",
    "sleep": ART_DIR / "golden_pup_sleep_1798297815509.jpg",
    "watch": ART_DIR / "golden_pup_watch_1798297933710.jpg",
}

CAT_SOURCES = {
    "idle": ART_DIR / "tabby_cat_idle_1798297777776.jpg",
    "walk": ART_DIR / "tabby_cat_walk_1798298049840.jpg",
    "sleep": ART_DIR / "tabby_cat_sleep_1798298048977.jpg",
}

COLS = ("idle", "walk", "happy", "eat", "sleep", "watch")
CELL = 160
DOOR_GLOW_BOTTOM = (255, 226, 132, 255)
DOOR_GLOW_MID = (248, 186, 84, 255)
DOOR_GLOW_TOP = (176, 106, 48, 255)


def extract_sprite(path: Path, bg_tol: int = 24, keep_halo_cleanup: bool = True) -> Image.Image:
    """Flood-fill remove flat outer light-gray background while preserving white whiskers/fur/popcorn."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    px = img.load()

    # Sample background RGB from corners
    corners = [px[4, 4], px[w - 5, 4], px[4, h - 5], px[w - 5, h - 5]]
    br = sum(c[0] for c in corners) // 4
    bg = sum(c[1] for c in corners) // 4
    bb = sum(c[2] for c in corners) // 4

    def is_bg(c: tuple[int, int, int, int]) -> bool:
        return (
            abs(c[0] - br) <= bg_tol
            and abs(c[1] - bg) <= bg_tol
            and abs(c[2] - bb) <= bg_tol
        )

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(px[x, y]):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg(px[x, y]):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg(px[nx, ny]):
                    visited[idx] = 1
                    q.append((nx, ny))

    # Gentle 1px JPEG fringe cleanup on neutral gray pixels touching transparency
    if keep_halo_cleanup:
        to_clear = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if abs(r - g) < 10 and abs(g - b) < 10 and 165 < r < 228:
                    if any(
                        px[nx, ny][3] == 0
                        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                    ):
                        to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    return img


def fit_to_cell(sprite: Image.Image, max_w: int = 148, max_h: int = 142, bottom_pad: int = 6) -> Image.Image:
    """Fit sprite cleanly inside a CELL x CELL frame, aligned to the shared floor baseline."""
    scale = min(max_w / sprite.width, max_h / sprite.height)
    nw = max(1, round(sprite.width * scale))
    nh = max(1, round(sprite.height * scale))
    resized = sprite.resize((nw, nh), Image.LANCZOS)
    # Sharpen alpha edge slightly so pixel art stays crisp
    rpx = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rpx[x, y]
            if a < 110:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                rpx[x, y] = (r, g, b, 255)
    cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    dx = (CELL - nw) // 2
    dy = CELL - bottom_pad - nh
    cell.alpha_composite(resized, (dx, dy))
    return cell


def make_cat_fallback_variants(cat_idle: Image.Image, cat_walk: Image.Image, dog_watch_raw: Image.Image) -> dict[str, Image.Image]:
    """Temporary cohesive variants for the 3 cat poses whose image-gen hit quota."""
    # Happy: slightly brighter warm cheerful bounce with subtle rosy blush tint
    happy = cat_idle.copy()
    happy = ImageEnhance.Brightness(happy).enhance(1.06)
    happy = ImageEnhance.Color(happy).enhance(1.08)

    # Eat: gently tilted forward posture from walk sprite
    eat = cat_walk.rotate(14, resample=Image.BICUBIC, expand=True)

    # Watch: cat idle facing slightly away + crisp cropped popcorn bucket from dog watch
    watch = Image.new("RGBA", (cat_idle.width + 180, cat_idle.height), (0, 0, 0, 0))
    watch.alpha_composite(cat_idle, (0, 0))
    # Crop popcorn bucket region (bottom-right quadrant) from the generated dog watch sprite
    dw, dh = dog_watch_raw.size
    bucket_crop = dog_watch_raw.crop((int(dw * 0.77), int(dh * 0.62), dw, dh))
    bb = bucket_crop.getbbox()
    if bb:
        bucket_crop = bucket_crop.crop(bb)
    bh = int(cat_idle.height * 0.36)
    bw = max(1, round(bucket_crop.width * (bh / bucket_crop.height)))
    bucket_crop = bucket_crop.resize((bw, bh), Image.LANCZOS)
    watch.alpha_composite(bucket_crop, (cat_idle.width - 40, cat_idle.height - bh))
    wbb = watch.getbbox()
    if wbb:
        watch = watch.crop(wbb)
    return {"happy": happy, "eat": eat, "watch": watch}


def update_house_sleep(base_house: Image.Image, sleeping_pet_raw: Image.Image) -> Image.Image:
    """Place the realistic curled-up sleeping pet inside the warm glowing doorway of the user's house."""
    out = base_house.copy()
    w, h = out.size
    px = out.load()

    door_pixels = []
    for y in range(int(h * 0.45), int(h * 0.96)):
        for x in range(int(w * 0.62), int(w * 0.90)):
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

    door_w = max_x - min_x
    pet_w = max(1, int(door_w * 1.18))
    pet_h = max(1, round(sleeping_pet_raw.height * (pet_w / sleeping_pet_raw.width)))
    pet_resized = sleeping_pet_raw.resize((pet_w, pet_h), Image.LANCZOS)
    # Crisp edge cleanup
    ppx = pet_resized.load()
    for y in range(pet_h):
        for x in range(pet_w):
            r, g, b, a = ppx[x, y]
            ppx[x, y] = (0, 0, 0, 0) if a < 110 else (r, g, b, 255)

    dx = (min_x + max_x - pet_w) // 2 + 1
    dy = max_y - pet_h + 1
    out.alpha_composite(pet_resized, (dx, dy))
    return out


def update_app_icon(dog_idle_raw: Image.Image) -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    # Crop centered head/chest portrait for the app icon
    w, h = dog_idle_raw.size
    face = dog_idle_raw.crop((int(w * 0.02), 0, int(w * 0.78), int(h * 0.64)))
    bg = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    draw = ImageDraw.Draw(bg)
    draw.rounded_rectangle((16, 16, 496, 496), radius=110, fill=(250, 240, 222, 255), outline=(62, 38, 24, 255), width=14)
    scale = min(400 / face.width, 400 / face.height)
    fw, fh = round(face.width * scale), round(face.height * scale)
    fr = face.resize((fw, fh), Image.LANCZOS)
    bg.alpha_composite(fr, ((512 - fw) // 2, (512 - fh) // 2 + 8))
    bg.save(ICONS_DIR / "icon.png")
    bg.resize((128, 128), Image.LANCZOS).save(ICONS_DIR / "128x128.png")
    bg.resize((256, 256), Image.LANCZOS).save(ICONS_DIR / "128x128@2x.png")
    bg.resize((32, 32), Image.LANCZOS).save(ICONS_DIR / "32x32.png")
    bg.save(ICONS_DIR / "icon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    try:
        bg.save(ICONS_DIR / "icon.icns", format="ICNS")
    except Exception:
        pass


def build_preview(out_path: Path) -> None:
    sheet = Image.open(ASSETS_DIR / "pets.png").convert("RGBA")
    canvas = Image.new("RGBA", (1020, 740), (244, 236, 224, 255))
    draw = ImageDraw.Draw(canvas)

    draw.text((20, 12), "Cozy Companion - High-Resolution Realistic Pixel Pets (160x160 per frame)", fill=(28, 16, 12, 255))
    draw.text((20, 32), "Row 0: Golden Retriever Pup (all 6 generated poses)  |  Row 1: Tabby Cat (idle, walk, sleep generated; 3 temp variants)", fill=(74, 44, 30, 255))
    canvas.alpha_composite(sheet, (20, 56))
    for i, name in enumerate(COLS):
        draw.text((20 + i * CELL + 58, 56 + CELL * 2 + 6), name, fill=(74, 44, 30, 255))

    draw.text((20, 408), "World Scene Objects (Your Exact House & Couch + Sleeping Realistic Pets Inside!):", fill=(28, 16, 12, 255))
    house = Image.open(ASSETS_DIR / "house.png").convert("RGBA")
    hsd = Image.open(ASSETS_DIR / "house_sleep_dog.png").convert("RGBA")
    hsc = Image.open(ASSETS_DIR / "house_sleep_cat.png").convert("RGBA")
    couch = Image.open(ASSETS_DIR / "couch.png").convert("RGBA")
    lamp_off = Image.open(ASSETS_DIR / "lamp_off.png").convert("RGBA")
    lamp_on = Image.open(ASSETS_DIR / "lamp_on.png").convert("RGBA")
    bw = Image.open(ASSETS_DIR / "bowl_water.png").convert("RGBA")
    bf = Image.open(ASSETS_DIR / "bowl_food.png").convert("RGBA")

    canvas.alpha_composite(house, (20, 434))
    draw.text((20, 612), "house (your ref)", fill=(74, 44, 30, 255))
    canvas.alpha_composite(hsd, (230, 434))
    draw.text((230, 612), "house_sleep_dog", fill=(74, 44, 30, 255))
    canvas.alpha_composite(hsc, (440, 434))
    draw.text((440, 612), "house_sleep_cat", fill=(74, 44, 30, 255))
    canvas.alpha_composite(couch, (652, 466))
    draw.text((652, 574), "couch (your ref)", fill=(74, 44, 30, 255))
    canvas.alpha_composite(lamp_off, (834, 444))
    draw.text((834, 574), "lamp_off", fill=(74, 44, 30, 255))
    canvas.alpha_composite(lamp_on, (894, 444))
    draw.text((894, 574), "lamp_on", fill=(74, 44, 30, 255))

    canvas.alpha_composite(bw, (660, 608))
    draw.text((668, 654), "water", fill=(74, 44, 30, 255))
    canvas.alpha_composite(bf, (740, 608))
    draw.text((750, 654), "food", fill=(74, 44, 30, 255))

    sx = 20
    draw.text((20, 646), "Toys, Glyphs & New App Icon:", fill=(28, 16, 12, 255))
    for fname in ("toy_bone.png", "toy_ball.png", "toy_bear.png", "heart.png", "zzz.png"):
        im = Image.open(ASSETS_DIR / fname).convert("RGBA")
        big = im.resize((im.width * 2, im.height * 2), Image.NEAREST) if im.width < 32 else im
        canvas.alpha_composite(big, (sx, 670))
        draw.text((sx, 718), fname.replace(".png", ""), fill=(74, 44, 30, 255))
        sx += max(big.width + 44, 96)

    icon = Image.open(ICONS_DIR / "128x128.png").convert("RGBA").resize((58, 58), Image.LANCZOS)
    canvas.alpha_composite(icon, (sx + 10, 660))
    draw.text((sx + 10, 720), "app icon", fill=(74, 44, 30, 255))

    basket = Image.open(ASSETS_DIR / "basket.png").convert("RGBA").resize((124, 62), Image.NEAREST)
    canvas.alpha_composite(basket, (sx + 100, 660))
    draw.text((sx + 100, 722), "basket (kept)", fill=(74, 44, 30, 255))

    canvas.save(out_path)


def main() -> None:
    print("Extracting Golden Retriever puppy frames...")
    dog_raw = {k: extract_sprite(p) for k, p in DOG_SOURCES.items()}
    print("Extracting Orange Tabby cat frames...")
    cat_raw = {k: extract_sprite(p) for k, p in CAT_SOURCES.items()}
    cat_raw.update(make_cat_fallback_variants(cat_raw["idle"], cat_raw["walk"], dog_raw["watch"]))

    # Save individual high-res portraits for the adoption basket screen
    dog_raw["idle"].resize((240, round(dog_raw["idle"].height * 240 / dog_raw["idle"].width)), Image.LANCZOS).save(ASSETS_DIR / "adopt_dog.png")
    cat_raw["idle"].resize((240, round(cat_raw["idle"].height * 240 / cat_raw["idle"].width)), Image.LANCZOS).save(ASSETS_DIR / "adopt_cat.png")

    # Assemble aligned 160x160x6x2 sprite sheet
    sheet = Image.new("RGBA", (CELL * len(COLS), CELL * 2), (0, 0, 0, 0))
    for col, name in enumerate(COLS):
        # Sleep pose is wider & shorter so allow full width
        max_w = 152 if name == "sleep" else 144
        max_h = 112 if name == "sleep" else 142
        sheet.alpha_composite(fit_to_cell(dog_raw[name], max_w=max_w, max_h=max_h), (col * CELL, 0))
        sheet.alpha_composite(fit_to_cell(cat_raw[name], max_w=max_w, max_h=max_h), (col * CELL, CELL))
    sheet.save(ASSETS_DIR / "pets.png")

    # Update sleeping house variants with the REALISTIC curled-up sleeping pets!
    house = Image.open(ASSETS_DIR / "house.png").convert("RGBA")
    update_house_sleep(house, dog_raw["sleep"]).save(ASSETS_DIR / "house_sleep_dog.png")
    update_house_sleep(house, cat_raw["sleep"]).save(ASSETS_DIR / "house_sleep_cat.png")

    # Update app icon with realistic Golden Pup portrait
    update_app_icon(dog_raw["idle"])

    # Build final preview
    build_preview(ASSETS_DIR / "_preview.png")
    print("Done! Saved realistic pets.png:", sheet.size)


if __name__ == "__main__":
    main()
