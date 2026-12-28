"""High-resolution 128x128 pixel-art sprites for Golden Pup (dog) and Tabby Cat (cat).

Includes realistic 3-phase walk cycle, interactions, popcorn back-views, and expressive emotions.
"""

from PIL import Image
from pixel import PixelCanvas

FRAME_SIZE = 128
# Crisp near-black warm outline matching the user's house & couch references
PET_OUTLINE = (28, 16, 12, 255)
PET_OUTLINE_SOFT = (74, 44, 30, 255)

FRAME_NAMES = (
    "idle",
    "blink",
    "walkA",
    "walkB",
    "walkC",
    "eat",
    "happy",
    "knockA",
    "knockB",
    "watch0",
    "watch1",
    "watch2",
    "love",
    "sleepy",
    "curious",
    "sad",
)

# Rich 6-tone fur ramps (0=specular highlight .. 5=deep shadow)
DOG_FUR = (
    (255, 232, 168, 255),
    (248, 206, 122, 255),
    (234, 178, 86, 255),
    (212, 150, 62, 255),
    (180, 118, 44, 255),
    (144, 88, 30, 255),
)
DOG_EAR = (
    (194, 128, 68, 255),
    (168, 104, 52, 255),
    (142, 84, 40, 255),
    (116, 66, 30, 255),
    (90, 48, 22, 255),
    (66, 34, 16, 255),
)
CREAM = (
    (255, 251, 240, 255),
    (250, 240, 218, 255),
    (238, 222, 192, 255),
    (220, 198, 162, 255),
    (196, 170, 134, 255),
)
CAT_FUR = (
    (255, 206, 138, 255),
    (248, 174, 92, 255),
    (236, 144, 60, 255),
    (212, 116, 42, 255),
    (178, 88, 28, 255),
    (142, 64, 18, 255),
)
CAT_STRIPE = (
    (176, 86, 28, 255),
    (144, 66, 20, 255),
    (110, 46, 14, 255),
)
CAT_INNER_EAR = (246, 168, 172, 255)
CAT_INNER_EAR_SHADE = (224, 132, 140, 255)

BLUSH = (246, 138, 138, 185)
BLUSH_STRONG = (246, 112, 122, 215)
EYE_DARK = (32, 18, 14, 255)
EYE_MID = (78, 48, 34, 255)
EYE_WARM = (128, 84, 54, 255)
EYE_WHITE = (255, 253, 248, 255)
HEART_EYE = (238, 82, 108, 255)
HEART_EYE_HI = (255, 192, 204, 255)
NOSE_DARK = (54, 30, 24, 255)
NOSE_SHINE = (146, 108, 96, 255)
PAW_PAD = (228, 152, 150, 255)
TONGUE = (238, 108, 120, 255)
TONGUE_LIGHT = (252, 158, 166, 255)
TEAR_BLUE = (146, 208, 248, 235)

COLLAR_DOG = (
    (232, 82, 74, 255),
    (204, 56, 52, 255),
    (158, 38, 36, 255),
)
COLLAR_CAT = (
    (84, 164, 224, 255),
    (56, 130, 192, 255),
    (36, 94, 150, 255),
)
BELL = (255, 224, 104, 255)
BELL_DARK = (206, 152, 42, 255)
BUCKET_RED = (
    (232, 78, 72, 255),
    (202, 52, 48, 255),
    (158, 34, 32, 255),
)
BUCKET_CREAM = (255, 248, 232, 255)
POPCORN = (255, 240, 174, 255)
POPCORN_SHADE = (228, 192, 108, 255)


def render_sprite_sheet() -> Image.Image:
    """Build the 16x2 sprite sheet (row 0 = dog, row 1 = cat), 128x128 per frame."""
    sheet = Image.new("RGBA", (FRAME_SIZE * len(FRAME_NAMES), FRAME_SIZE * 2), (0, 0, 0, 0))
    for row, species in enumerate(("dog", "cat")):
        for col, frame in enumerate(FRAME_NAMES):
            img = render_pet_frame(species, frame)
            sheet.paste(img, (col * FRAME_SIZE, row * FRAME_SIZE))
    return sheet


def render_pet_frame(species: str, frame: str) -> Image.Image:
    canvas = PixelCanvas(FRAME_SIZE, FRAME_SIZE)
    if frame.startswith("watch"):
        step = int(frame[-1])
        _draw_back_watch(canvas, species, step)
    else:
        _draw_front(canvas, species, frame)
    canvas.auto_outline(PET_OUTLINE)
    return canvas.to_image()


def _draw_tail(canvas: PixelCanvas, species: str, frame: str, cx: float, by: float) -> None:
    if species == "dog":
        wag_y = 0
        wag_x = 0
        if frame == "walkA":
            wag_y = -7
            wag_x = 3
        elif frame == "walkB":
            wag_y = -1
        elif frame == "walkC":
            wag_y = 6
            wag_x = -2
        elif frame in ("happy", "love"):
            wag_y = -10
            wag_x = 5
        elif frame == "sad":
            wag_y = 14
            wag_x = -4
        elif frame == "sleepy":
            wag_y = 6
        elif frame == "curious":
            wag_y = -6
        canvas.fill_capsule(cx + 15, by - 4, cx + 32 + wag_x, by - 18 + wag_y, 7.0, DOG_FUR)
        canvas.fill_ellipse_shaded(cx + 34 + wag_x, by - 20 + wag_y, 6.2, 5.4, CREAM)
    else:
        sway = 0
        if frame in ("walkA", "happy", "love"):
            sway = -6
        elif frame == "walkC":
            sway = 6
        elif frame == "sad":
            sway = 14
        elif frame == "curious":
            sway = -8
        pts = [
            (cx + 16, by - 2),
            (cx + 30, by - 8 + sway * 0.2),
            (cx + 40, by - 22 + sway * 0.5),
            (cx + 38, by - 40 + sway * 0.8),
            (cx + 31, by - 49 + sway),
        ]
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            canvas.fill_capsule(x0, y0, x1, y1, 6.2, CAT_FUR)
        for tx, ty in (
            (cx + 32, by - 12 + sway * 0.3),
            (cx + 40, by - 28 + sway * 0.6),
            (cx + 35, by - 43 + sway * 0.9),
        ):
            canvas.fill_ellipse(tx, ty, 5.0, 2.4, CAT_STRIPE[1])


def _draw_front(canvas: PixelCanvas, species: str, frame: str) -> None:
    is_dog = species == "dog"
    fur = DOG_FUR if is_dog else CAT_FUR
    cx = 64
    head_y = 53
    body_y = 88

    # Natural vertical body motion & posture
    head_dx = 0
    bob = 0
    if frame == "walkA":
        bob = -3
    elif frame == "walkB":
        bob = 0
    elif frame == "walkC":
        bob = -3
    elif frame == "happy":
        bob = -6
    elif frame == "love":
        bob = -2
    elif frame == "eat":
        head_y += 14
        body_y += 4
    elif frame == "sleepy":
        head_y += 4
        body_y += 2
    elif frame == "sad":
        head_y += 5
        body_y += 2
    elif frame == "curious":
        head_dx = 3
        bob = -1

    head_y += bob
    body_y += bob

    # Tail behind body
    _draw_tail(canvas, species, frame, cx, body_y + 5)

    # Realistic 3-phase hind/front paws
    lfx, lfy = cx - 13, body_y + 20
    rfx, rfy = cx + 13, body_y + 20
    if frame == "walkA":
        lfx -= 6
        lfy -= 6
        rfx += 5
        rfy += 3
    elif frame == "walkB":
        lfx -= 1
        lfy += 1
        rfx += 1
        rfy -= 2
    elif frame == "walkC":
        lfx += 5
        lfy += 3
        rfx -= 6
        rfy -= 6
    elif frame == "happy":
        lfy -= 4
        rfy -= 4

    # Paws with soft shading + toe ticks
    canvas.fill_ellipse_shaded(lfx, lfy, 9.2, 6.8, CREAM if is_dog else fur)
    canvas.fill_ellipse_shaded(rfx, rfy, 9.2, 6.8, CREAM if is_dog else fur)
    for fx, fy in ((lfx, lfy), (rfx, rfy)):
        canvas.fill_rect(int(fx) - 3, int(fy) + 3, int(fx) - 2, int(fy) + 6, PET_OUTLINE_SOFT)
        canvas.fill_rect(int(fx) + 2, int(fy) + 3, int(fx) + 3, int(fy) + 6, PET_OUTLINE_SOFT)

    # Plump natural torso with subtle breathing width
    body_rx = 23.5 if frame != "happy" else 22.5
    body_ry = 19.5 if frame != "sleepy" else 18.5
    canvas.fill_ellipse_shaded(cx, body_y, body_rx, body_ry, fur)
    # Soft cream chest/belly fluff
    canvas.fill_ellipse_shaded(cx, body_y + 3, 14.2, 13.0, CREAM)

    # Tabby flank stripes for cat
    if not is_dog:
        for dy in (-4, 3, 10):
            canvas.fill_ellipse(cx - 19, body_y + dy, 5.2, 2.2, CAT_STRIPE[1])
            canvas.fill_ellipse(cx + 19, body_y + dy, 5.2, 2.2, CAT_STRIPE[1])

    # Collar with golden bell & specular highlight
    collar = COLLAR_DOG if is_dog else COLLAR_CAT
    canvas.fill_rounded_rect_shaded(cx - 19, body_y - 15, cx + 19, body_y - 7, 4, collar, dither=False)
    canvas.fill_ellipse_shaded(cx, body_y - 5, 5.6, 5.6, (BELL, BELL, BELL_DARK))
    canvas.fill_rect(cx - 2, body_y - 8, cx, body_y - 6, EYE_WHITE)
    canvas.fill_rect(cx - 1, body_y - 3, cx + 2, body_y - 2, PET_OUTLINE_SOFT)

    # Front arms / paws
    if frame == "knockA":
        canvas.fill_capsule(cx - 15, body_y - 2, cx - 13, body_y + 16, 6.2, CREAM if is_dog else fur)
        canvas.fill_capsule(cx + 16, body_y - 4, cx + 29, body_y - 22, 6.6, CREAM if is_dog else fur)
        canvas.fill_ellipse_shaded(cx + 31, body_y - 24, 7.6, 6.8, CREAM if is_dog else fur)
        canvas.fill_ellipse(cx + 31, body_y - 23, 3.2, 2.6, PAW_PAD)
    elif frame == "knockB":
        canvas.fill_capsule(cx - 15, body_y - 2, cx - 13, body_y + 16, 6.2, CREAM if is_dog else fur)
        canvas.fill_capsule(cx + 16, body_y - 3, cx + 36, body_y - 10, 6.6, CREAM if is_dog else fur)
        canvas.fill_ellipse_shaded(cx + 38, body_y - 10, 7.8, 6.8, CREAM if is_dog else fur)
        canvas.fill_ellipse(cx + 38, body_y - 9, 3.2, 2.6, PAW_PAD)
    else:
        lp_y = body_y + 14 - (4 if frame == "walkA" else 0)
        rp_y = body_y + 14 - (4 if frame == "walkC" else 0)
        canvas.fill_capsule(cx - 13, body_y - 1, cx - 13, lp_y, 6.0, CREAM if is_dog else fur)
        canvas.fill_capsule(cx + 13, body_y - 1, cx + 13, rp_y, 6.0, CREAM if is_dog else fur)

    # Ears (react realistically to every emotion!)
    hx = cx + head_dx
    if is_dog:
        l_lift, r_lift = 0, 0
        if frame in ("happy", "love"):
            l_lift = r_lift = -5
        elif frame in ("eat", "sleepy"):
            l_lift = r_lift = 4
        elif frame == "sad":
            l_lift = r_lift = 8
        elif frame == "curious":
            l_lift = -7
            r_lift = 3
        canvas.fill_ellipse_shaded(hx - 33, head_y + 4 + l_lift, 12.8, 22.0, DOG_EAR)
        canvas.fill_ellipse_shaded(hx + 33, head_y + 4 + r_lift, 12.8, 22.0, DOG_EAR)
    else:
        l_lift, r_lift = 0, 0
        if frame in ("happy", "love"):
            l_lift = r_lift = -4
        elif frame in ("eat", "sleepy", "sad"):
            l_lift = r_lift = 5
        elif frame == "curious":
            l_lift = -5
            r_lift = 3
        left_ear = [
            (hx - 32, head_y - 10 + l_lift),
            (hx - 36, head_y - 39 + l_lift),
            (hx - 9, head_y - 24 + l_lift),
        ]
        right_ear = [
            (hx + 32, head_y - 10 + r_lift),
            (hx + 36, head_y - 39 + r_lift),
            (hx + 9, head_y - 24 + r_lift),
        ]
        canvas.fill_polygon_shaded(left_ear, CAT_FUR)
        canvas.fill_polygon_shaded(right_ear, CAT_FUR)
        left_inner = [
            (hx - 28, head_y - 14 + l_lift),
            (hx - 31, head_y - 31 + l_lift),
            (hx - 15, head_y - 21 + l_lift),
        ]
        right_inner = [
            (hx + 28, head_y - 14 + r_lift),
            (hx + 31, head_y - 31 + r_lift),
            (hx + 15, head_y - 21 + r_lift),
        ]
        canvas.fill_polygon(left_inner, CAT_INNER_EAR)
        canvas.fill_polygon(right_inner, CAT_INNER_EAR)
        canvas.fill_ellipse(hx - 24, head_y - 19 + l_lift, 3.2, 3.2, CAT_INNER_EAR_SHADE)
        canvas.fill_ellipse(hx + 24, head_y - 19 + r_lift, 3.2, 3.2, CAT_INNER_EAR_SHADE)

    # Big expressive chibi head
    canvas.fill_ellipse_shaded(hx, head_y, 35.5, 29.5, fur)

    if is_dog:
        # Crown fluff tuft
        canvas.fill_ellipse_shaded(hx - 3, head_y - 28, 7.5, 5.2, DOG_FUR)
        canvas.fill_ellipse_shaded(hx + 5, head_y - 26, 5.8, 4.0, DOG_FUR)
        # Soft eyebrow spots
        canvas.fill_ellipse(hx - 14, head_y - 12, 4.5, 2.2, DOG_FUR[0])
        canvas.fill_ellipse(hx + 14, head_y - 12, 4.5, 2.2, DOG_FUR[0])
    else:
        # Tabby forehead M-markings & cheek stripes
        for sx in (-8, 0, 8):
            h = 10 if sx == 0 else 7
            canvas.fill_rounded_rect_shaded(hx + sx - 2, head_y - 27, hx + sx + 2, head_y - 27 + h, 1, CAT_STRIPE, dither=False)
        for side in (-1, 1):
            canvas.fill_ellipse(hx + side * 26, head_y + 2, 6.0, 2.0, CAT_STRIPE[1])
            canvas.fill_ellipse(hx + side * 25, head_y + 8, 5.2, 2.0, CAT_STRIPE[1])

    # Cream muzzle
    if is_dog:
        canvas.fill_ellipse_shaded(hx, head_y + 12, 18.0, 12.6, CREAM)
    else:
        canvas.fill_ellipse_shaded(hx, head_y + 11, 13.0, 9.2, CREAM)

    # Blush cheeks (stronger on happy & love!)
    blush_col = BLUSH_STRONG if frame in ("happy", "love") else BLUSH
    canvas.fill_ellipse(hx - 20, head_y + 9, 6.4, 3.8, blush_col)
    canvas.fill_ellipse(hx + 20, head_y + 9, 6.4, 3.8, blush_col)

    # Expressive Eyes
    eye_y = head_y - 2
    eye_dx = 15
    if frame in ("blink", "eat"):
        for side in (-1, 1):
            ex = hx + side * eye_dx
            canvas.fill_rect(ex - 6, eye_y + 1, ex + 6, eye_y + 4, EYE_DARK)
            canvas.fill_rect(ex - 8, eye_y - 1, ex - 6, eye_y + 2, EYE_DARK)
            canvas.fill_rect(ex + 6, eye_y - 1, ex + 8, eye_y + 2, EYE_DARK)
    elif frame == "happy":
        for side in (-1, 1):
            ex = hx + side * eye_dx
            for d in range(3):
                canvas.line(ex - 7, eye_y + 3 + d, ex - 3, eye_y - 3 + d, EYE_DARK)
                canvas.line(ex - 3, eye_y - 3 + d, ex + 3, eye_y - 3 + d, EYE_DARK)
                canvas.line(ex + 3, eye_y - 3 + d, ex + 7, eye_y + 3 + d, EYE_DARK)
    elif frame == "love":
        # Cute pixel heart eyes!
        for side in (-1, 1):
            ex = hx + side * eye_dx
            canvas.fill_ellipse(ex - 3, eye_y - 2, 4.2, 4.0, HEART_EYE)
            canvas.fill_ellipse(ex + 3, eye_y - 2, 4.2, 4.0, HEART_EYE)
            canvas.fill_polygon([(ex - 7, eye_y - 1), (ex + 7, eye_y - 1), (ex, eye_y + 8)], HEART_EYE)
            canvas.fill_rect(ex - 5, eye_y - 4, ex - 2, eye_y - 2, HEART_EYE_HI)
    elif frame == "sleepy":
        for side in (-1, 1):
            ex = hx + side * eye_dx
            # Half-closed heavy eyelids
            canvas.fill_ellipse(ex, eye_y + 2, 6.6, 4.4, EYE_DARK)
            canvas.fill_rect(ex - 4, eye_y + 1, ex - 1, eye_y + 3, EYE_WHITE)
            canvas.fill_rect(ex - 8, eye_y - 1, ex + 8, eye_y + 2, fur[2])
            canvas.fill_rect(ex - 7, eye_y + 1, ex + 7, eye_y + 2, EYE_DARK)
    elif frame == "sad":
        for side in (-1, 1):
            ex = hx + side * eye_dx
            canvas.fill_ellipse(ex, eye_y + 1, 6.8, 7.6, EYE_DARK)
            canvas.fill_ellipse(ex, eye_y + 3, 4.8, 4.0, EYE_MID)
            canvas.fill_rect(ex - 4, eye_y - 4, ex, eye_y, EYE_WHITE)
            canvas.fill_rect(ex + 2, eye_y + 2, ex + 4, eye_y + 4, EYE_WHITE)
            # Soft worried eyebrow slope
            canvas.line(ex - side * 5, eye_y - 8, ex + side * 5, eye_y - 11, PET_OUTLINE_SOFT)
            # Tiny glassy tear glint
            canvas.fill_ellipse(ex + side * 4, eye_y + 6, 2.2, 1.8, TEAR_BLUE)
    else:
        # Big glossy expressive eyes with iris gradient & dual highlights
        for side in (-1, 1):
            ex = hx + side * eye_dx
            r_y = 8.4 if frame == "curious" else 7.8
            canvas.fill_ellipse(ex, eye_y, 7.0, r_y, EYE_DARK)
            canvas.fill_ellipse(ex, eye_y + 2.2, 5.2, 4.2, EYE_MID)
            canvas.fill_ellipse(ex, eye_y + 3.4, 3.6, 2.2, EYE_WARM)
            # Dual glossy highlights
            canvas.fill_rect(ex - 4, eye_y - 5, ex, eye_y - 1, EYE_WHITE)
            canvas.fill_rect(ex + 2, eye_y + 1, ex + 4, eye_y + 4, EYE_WHITE)

    # Nose
    ny = head_y + 7
    if is_dog:
        canvas.fill_ellipse(hx, ny, 5.6, 3.8, NOSE_DARK)
        canvas.fill_rect(hx - 3, ny - 2, hx, ny, NOSE_SHINE)
    else:
        canvas.fill_polygon([(hx - 4, ny - 1), (hx + 4, ny - 1), (hx, ny + 3)], (218, 114, 120, 255))
        canvas.fill_rect(hx - 2, ny - 1, hx, ny, (252, 186, 190, 255))

    # Mouth & tongue
    my = head_y + 13
    if frame in ("happy", "love"):
        canvas.line(hx - 6, my, hx, my + 3, PET_OUTLINE_SOFT)
        canvas.line(hx + 6, my, hx, my + 3, PET_OUTLINE_SOFT)
        canvas.fill_ellipse(hx, my + 7, 5.2, 6.0, TONGUE)
        canvas.fill_rect(hx - 1, my + 4, hx + 1, my + 8, TONGUE_LIGHT)
    elif frame == "sleepy":
        # Tiny cozy yawn 'o'
        canvas.fill_ellipse(hx, my + 3, 3.6, 4.2, TONGUE)
        canvas.stroke_rect(hx - 3, my, hx + 3, my + 6, PET_OUTLINE_SOFT)
    elif frame == "sad":
        canvas.line(hx - 5, my + 3, hx, my, PET_OUTLINE_SOFT)
        canvas.line(hx, my, hx + 5, my + 3, PET_OUTLINE_SOFT)
    elif frame == "eat":
        canvas.fill_ellipse(hx, my + 3, 3.4, 2.8, TONGUE)
        canvas.line(hx - 5, my, hx, my + 3, PET_OUTLINE_SOFT)
        canvas.line(hx + 5, my, hx, my + 3, PET_OUTLINE_SOFT)
    else:
        canvas.line(hx - 6, my, hx - 3, my + 3, PET_OUTLINE_SOFT)
        canvas.line(hx - 3, my + 3, hx, my, PET_OUTLINE_SOFT)
        canvas.line(hx, my, hx + 3, my + 3, PET_OUTLINE_SOFT)
        canvas.line(hx + 3, my + 3, hx + 6, my, PET_OUTLINE_SOFT)

    # Cat whiskers
    if not is_dog:
        for side in (-1, 1):
            wx = hx + side * 16
            canvas.line(wx, my - 3, wx + side * 18, my - 6, PET_OUTLINE_SOFT)
            canvas.line(wx, my + 1, wx + side * 20, my + 1, PET_OUTLINE_SOFT)
            canvas.line(wx, my + 5, wx + side * 17, my + 8, PET_OUTLINE_SOFT)


def _draw_back_watch(canvas: PixelCanvas, species: str, step: int) -> None:
    """High-res back view sitting with striped popcorn bucket (step 0=rest, 1=reach, 2=eat kernel)."""
    is_dog = species == "dog"
    fur = DOG_FUR if is_dog else CAT_FUR
    cx = 60
    head_y = 50
    body_y = 88

    # Striped popcorn bucket on the right
    bx, by = 92, 80
    bucket_pts = [(bx - 14, by - 2), (bx + 14, by - 2), (bx + 11, by + 27), (bx - 11, by + 27)]
    canvas.fill_polygon_shaded(bucket_pts, BUCKET_RED, dither=False)
    for sx in (-7, 0, 7):
        canvas.fill_rect(bx + sx - 2, by - 1, bx + sx + 2, by + 26, BUCKET_CREAM)
    # Fluffy popcorn mound
    for px, py, r in ((-8, -5, 4.8), (-2, -9, 5.6), (6, -6, 5.0), (3, -2, 4.6), (-4, -1, 4.4)):
        canvas.fill_ellipse(bx + px, by + py, r, r - 0.8, POPCORN)
        canvas.fill_rect(int(bx + px + 1), int(by + py + 1), int(bx + px + 3), int(by + py + 3), POPCORN_SHADE)

    # Sitting body
    canvas.fill_ellipse_shaded(cx, body_y, 23.5, 19.5, fur)
    if not is_dog:
        for dy in (-6, 2, 10):
            canvas.fill_ellipse(cx, body_y + dy, 12.5, 2.4, CAT_STRIPE[1])

    # Tail peeking out left
    if is_dog:
        canvas.fill_capsule(cx - 16, body_y + 10, cx - 30, body_y + 2, 6.4, DOG_FUR)
        canvas.fill_ellipse_shaded(cx - 32, body_y + 1, 5.6, 5.0, CREAM)
    else:
        canvas.fill_capsule(cx - 16, body_y + 13, cx - 32, body_y + 8, 6.0, CAT_FUR)
        canvas.fill_capsule(cx - 32, body_y + 8, cx - 35, body_y - 14, 5.8, CAT_FUR)
        canvas.fill_ellipse(cx - 34, body_y + 2, 4.6, 2.4, CAT_STRIPE[1])
        canvas.fill_ellipse(cx - 35, body_y - 8, 4.6, 2.4, CAT_STRIPE[1])

    # Ears
    if is_dog:
        canvas.fill_ellipse_shaded(cx - 31, head_y + 5, 12.0, 21.0, DOG_EAR)
        canvas.fill_ellipse_shaded(cx + 31, head_y + 5, 12.0, 21.0, DOG_EAR)
    else:
        left_ear = [(cx - 30, head_y - 10), (cx - 35, head_y - 38), (cx - 9, head_y - 24)]
        right_ear = [(cx + 30, head_y - 10), (cx + 35, head_y - 38), (cx + 9, head_y - 24)]
        canvas.fill_polygon_shaded(left_ear, CAT_FUR)
        canvas.fill_polygon_shaded(right_ear, CAT_FUR)

    # Back of head
    canvas.fill_ellipse_shaded(cx, head_y, 34.0, 29.0, fur)
    if not is_dog:
        for dy in (-14, -3, 8):
            canvas.fill_ellipse(cx, head_y + dy, 10.5, 2.4, CAT_STRIPE[1])

    collar = COLLAR_DOG if is_dog else COLLAR_CAT
    canvas.fill_rounded_rect_shaded(cx - 18, body_y - 15, cx + 18, body_y - 8, 3, collar, dither=False)

    # Animated popcorn-eating paw
    if step == 0:
        canvas.fill_capsule(cx + 20, body_y - 3, cx + 24, body_y + 14, 6.2, CREAM if is_dog else fur)
    elif step == 1:
        canvas.fill_capsule(cx + 19, body_y - 3, bx - 1, by - 7, 6.2, CREAM if is_dog else fur)
        canvas.fill_ellipse_shaded(bx - 1, by - 8, 6.4, 5.8, CREAM if is_dog else fur)
    else:
        canvas.fill_capsule(cx + 19, body_y - 4, cx + 30, head_y + 8, 6.2, CREAM if is_dog else fur)
        canvas.fill_ellipse_shaded(cx + 30, head_y + 5, 6.0, 5.6, CREAM if is_dog else fur)
        canvas.fill_ellipse(cx + 30, head_y - 2, 5.0, 4.4, POPCORN)
        canvas.fill_rect(cx + 31, head_y - 1, cx + 33, head_y + 1, POPCORN_SHADE)


def draw_sleeping_pet_in_door(canvas: PixelCanvas, species: str, cx: int, cy: int) -> None:
    """Draw a curled-up sleeping pet inside the glowing doorway of the user's dog house."""
    is_dog = species == "dog"
    fur = DOG_FUR if is_dog else CAT_FUR
    canvas.fill_ellipse_shaded(cx, cy + 7, 17, 11, fur)
    if not is_dog:
        for dx in (-6, 2, 9):
            canvas.fill_ellipse(cx + dx, cy + 4, 2.2, 4.2, CAT_STRIPE[1])
    canvas.fill_capsule(cx + 12, cy + 9, cx - 2, cy + 14, 3.6, CREAM if is_dog else fur)
    canvas.fill_ellipse_shaded(cx - 8, cy + 2, 11, 9, fur)
    if is_dog:
        canvas.fill_ellipse_shaded(cx - 17, cy + 4, 4.2, 7.2, DOG_EAR)
        canvas.fill_ellipse_shaded(cx - 8, cy + 6, 5.2, 3.8, CREAM)
    else:
        canvas.fill_polygon([(cx - 16, cy - 3), (cx - 17, cy - 11), (cx - 10, cy - 6)], CAT_FUR[2])
        canvas.fill_polygon([(cx - 6, cy - 4), (cx - 3, cy - 11), (cx, cy - 4)], CAT_FUR[2])
        canvas.fill_ellipse(cx - 8, cy + 5, 4.2, 2.8, CREAM[0])
    canvas.fill_rect(cx - 13, cy + 2, cx - 9, cy + 3, EYE_DARK)
    canvas.fill_rect(cx - 6, cy + 2, cx - 2, cy + 3, EYE_DARK)
    canvas.fill_rect(cx - 9, cy + 5, cx - 7, cy + 6, NOSE_DARK)


def render_dog_face_icon(size: int = 128) -> Image.Image:
    canvas = PixelCanvas(size, size)
    bg_ramp = (
        (255, 248, 234, 255),
        (246, 232, 206, 255),
        (232, 212, 178, 255),
    )
    pad = int(size * 0.06)
    canvas.fill_rounded_rect_shaded(pad, pad, size - pad, size - pad, int(size * 0.22), bg_ramp, dither=False)

    face = PixelCanvas(128, 128)
    cx, cy = 64, 66
    face.fill_ellipse_shaded(cx - 34, cy + 4, 13.5, 23.0, DOG_EAR)
    face.fill_ellipse_shaded(cx + 34, cy + 4, 13.5, 23.0, DOG_EAR)
    face.fill_ellipse_shaded(cx, cy, 36.0, 30.0, DOG_FUR)
    face.fill_ellipse_shaded(cx - 3, cy - 29, 7.5, 5.2, DOG_FUR)
    face.fill_ellipse_shaded(cx, cy + 12, 18.5, 13.0, CREAM)
    face.fill_ellipse(cx - 21, cy + 9, 6.4, 3.8, BLUSH)
    face.fill_ellipse(cx + 21, cy + 9, 6.4, 3.8, BLUSH)
    for side in (-1, 1):
        ex = cx + side * 15
        face.fill_ellipse(ex, cy - 2, 7.0, 8.0, EYE_DARK)
        face.fill_rect(ex - 4, cy - 5, ex, cy - 1, EYE_WHITE)
        face.fill_rect(ex + 2, cy + 1, ex + 4, cy + 4, EYE_WHITE)
    face.fill_ellipse(cx, cy + 7, 5.8, 3.8, NOSE_DARK)
    face.line(cx - 5, cy + 13, cx, cy + 16, PET_OUTLINE_SOFT)
    face.line(cx + 5, cy + 13, cx, cy + 16, PET_OUTLINE_SOFT)
    face.fill_ellipse(cx, cy + 20, 5.0, 5.6, TONGUE)
    face.auto_outline(PET_OUTLINE)

    scaled = face.to_image().resize((int(size * 0.84), int(size * 0.84)), Image.NEAREST)
    out = canvas.to_image()
    offset = (size - scaled.width) // 2
    out.alpha_composite(scaled, (offset, offset))
    return out
