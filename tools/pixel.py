"""Pixel-art drawing primitives with 5-tone shading, ordered dithering, and dark-brown outlines."""

from PIL import Image

OUTLINE = (58, 34, 24, 255)
OUTLINE_SOFT = (82, 50, 34, 255)
TRANSPARENT = (0, 0, 0, 0)

BAYER_2X2 = (
    (0, 2),
    (3, 1),
)

BAYER_4X4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)


class PixelCanvas:
    """RGBA pixel buffer with crisp integer-coordinate primitives."""

    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.img = Image.new("RGBA", (width, height), TRANSPARENT)
        self.px = self.img.load()

    def in_bounds(self, x: int, y: int) -> bool:
        return 0 <= x < self.width and 0 <= y < self.height

    def get(self, x: int, y: int) -> tuple[int, int, int, int]:
        if not self.in_bounds(x, y):
            return TRANSPARENT
        return self.px[x, y]

    def set(self, x: int, y: int, color: tuple[int, int, int, int]) -> None:
        if not self.in_bounds(x, y):
            return
        if len(color) == 3:
            color = (color[0], color[1], color[2], 255)
        if color[3] == 0:
            return
        if color[3] == 255:
            self.px[x, y] = color
        else:
            self.px[x, y] = blend_over(self.px[x, y], color)

    def clear(self, x: int, y: int) -> None:
        if self.in_bounds(x, y):
            self.px[x, y] = TRANSPARENT

    def fill_rect(
        self, x0: int, y0: int, x1: int, y1: int, color: tuple[int, int, int, int]
    ) -> None:
        for y in range(int(y0), int(y1)):
            for x in range(int(x0), int(x1)):
                self.set(x, y, color)

    def stroke_rect(
        self, x0: int, y0: int, x1: int, y1: int, color: tuple[int, int, int, int]
    ) -> None:
        for x in range(int(x0), int(x1)):
            self.set(x, int(y0), color)
            self.set(x, int(y1) - 1, color)
        for y in range(int(y0), int(y1)):
            self.set(int(x0), y, color)
            self.set(int(x1) - 1, y, color)

    def line(
        self, x0: int, y0: int, x1: int, y1: int, color: tuple[int, int, int, int]
    ) -> None:
        x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
        dx = abs(x1 - x0)
        dy = -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            self.set(x0, y0, color)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def fill_ellipse_shaded(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        ramp: tuple[tuple[int, int, int, int], ...],
        light_dir: tuple[float, float] = (-0.42, -0.58),
        dither: bool = True,
        mask_fn=None,
    ) -> None:
        """Fill an ellipse using a 5-tone ramp (0=highlight .. 4=deep shadow) with ordered dithering."""
        if rx <= 0 or ry <= 0:
            return
        x_min = max(0, int(cx - rx - 1))
        x_max = min(self.width - 1, int(cx + rx + 1))
        y_min = max(0, int(cy - ry - 1))
        y_max = min(self.height - 1, int(cy + ry + 1))
        n = len(ramp)
        lx, ly = light_dir
        for y in range(y_min, y_max + 1):
            ny = (y + 0.5 - cy) / ry
            for x in range(x_min, x_max + 1):
                nx = (x + 0.5 - cx) / rx
                d2 = nx * nx + ny * ny
                if d2 > 1.0:
                    continue
                if mask_fn and not mask_fn(x, y, nx, ny):
                    continue
                nz = max(0.0, 1.0 - d2) ** 0.5
                # Directional Lambert-like term mapped into [0, 1] (0=brightest, 1=darkest)
                dot = nx * lx + ny * ly + nz * 0.72
                shade = max(0.0, min(1.0, 0.78 - dot * 0.85))
                if dither:
                    threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16.0
                    pos = shade * (n - 1)
                    idx = int(pos)
                    frac = pos - idx
                    if idx < n - 1 and frac > threshold * 0.75 + 0.12:
                        idx += 1
                else:
                    idx = min(n - 1, int(shade * n))
                self.set(x, y, ramp[idx])

    def fill_ellipse(
        self, cx: float, cy: float, rx: float, ry: float, color: tuple[int, int, int, int]
    ) -> None:
        self.fill_ellipse_shaded(cx, cy, rx, ry, (color,), dither=False)

    def fill_rounded_rect_shaded(
        self,
        x0: int,
        y0: int,
        x1: int,
        y1: int,
        radius: int,
        ramp: tuple[tuple[int, int, int, int], ...],
        dither: bool = True,
    ) -> None:
        w = max(1, x1 - x0)
        h = max(1, y1 - y0)
        n = len(ramp)
        for y in range(int(y0), int(y1)):
            for x in range(int(x0), int(x1)):
                if not _in_rounded_rect(x, y, x0, y0, x1 - 1, y1 - 1, radius):
                    continue
                ty = (y - y0) / max(1, h - 1)
                tx = (x - x0) / max(1, w - 1)
                shade = max(0.0, min(1.0, ty * 0.72 + tx * 0.22 + 0.04))
                if dither and n > 1:
                    threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16.0
                    pos = shade * (n - 1)
                    idx = int(pos)
                    if idx < n - 1 and (pos - idx) > threshold * 0.72 + 0.14:
                        idx += 1
                else:
                    idx = min(n - 1, int(shade * n))
                self.set(x, y, ramp[idx])

    def fill_capsule(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        radius: float,
        ramp: tuple[tuple[int, int, int, int], ...],
    ) -> None:
        """Fill a shaded capsule segment from (x0,y0) to (x1,y1)."""
        x_min = max(0, int(min(x0, x1) - radius - 1))
        x_max = min(self.width - 1, int(max(x0, x1) + radius + 1))
        y_min = max(0, int(min(y0, y1) - radius - 1))
        y_max = min(self.height - 1, int(max(y0, y1) + radius + 1))
        vx, vy = x1 - x0, y1 - y0
        vv = vx * vx + vy * vy
        n = len(ramp)
        for y in range(y_min, y_max + 1):
            for x in range(x_min, x_max + 1):
                px, py = x + 0.5, y + 0.5
                t = 0.0 if vv == 0 else max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / vv))
                qx = x0 + t * vx
                qy = y0 + t * vy
                dx, dy = px - qx, py - qy
                d2 = dx * dx + dy * dy
                if d2 <= radius * radius:
                    ny = dy / max(0.5, radius)
                    nx = dx / max(0.5, radius)
                    shade = max(0.0, min(1.0, 0.48 + ny * 0.36 + nx * 0.18))
                    idx = min(n - 1, int(shade * n))
                    self.set(x, y, ramp[idx])

    def auto_outline(
        self, color: tuple[int, int, int, int] = OUTLINE, only_below_alpha: int = 16
    ) -> None:
        """Add a crisp 1px 4-connected outline around opaque pixels."""
        src = self.img.copy()
        spx = src.load()
        for y in range(self.height):
            for x in range(self.width):
                if spx[x, y][3] >= only_below_alpha:
                    continue
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < self.width and 0 <= ny < self.height:
                        if spx[nx, ny][3] >= 200:
                            self.px[x, y] = color
                            break

    def composite(self, other: "PixelCanvas", dx: int = 0, dy: int = 0) -> None:
        self.img.alpha_composite(other.img, (int(dx), int(dy)))

    def fill_polygon(
        self, points: list[tuple[float, float]], color: tuple[int, int, int, int]
    ) -> None:
        ys = [p[1] for p in points]
        y_min = max(0, int(min(ys)))
        y_max = min(self.height - 1, int(max(ys)))
        n = len(points)
        for y in range(y_min, y_max + 1):
            py = y + 0.5
            xs = []
            for i in range(n):
                x1, y1 = points[i]
                x2, y2 = points[(i + 1) % n]
                if (y1 <= py < y2) or (y2 <= py < y1):
                    xs.append(x1 + (py - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(max(0, int(xs[i])), min(self.width, int(xs[i + 1] + 0.5))):
                    self.set(x, y, color)

    def fill_polygon_shaded(
        self,
        points: list[tuple[float, float]],
        ramp: tuple[tuple[int, int, int, int], ...],
        dither: bool = True,
    ) -> None:
        ys = [p[1] for p in points]
        y_min = max(0, int(min(ys)))
        y_max = min(self.height - 1, int(max(ys)))
        h = max(1, y_max - y_min)
        n = len(points)
        rn = len(ramp)
        for y in range(y_min, y_max + 1):
            py = y + 0.5
            xs = []
            for i in range(n):
                x1, y1 = points[i]
                x2, y2 = points[(i + 1) % n]
                if (y1 <= py < y2) or (y2 <= py < y1):
                    xs.append(x1 + (py - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            ty = (y - y_min) / max(1, h)
            for i in range(0, len(xs) - 1, 2):
                for x in range(max(0, int(xs[i])), min(self.width, int(xs[i + 1] + 0.5))):
                    shade = max(0.0, min(1.0, ty * 0.85 + 0.08))
                    if dither and rn > 1:
                        t = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16.0
                        pos = shade * (rn - 1)
                        idx = int(pos)
                        if idx < rn - 1 and (pos - idx) > t * 0.72 + 0.14:
                            idx += 1
                    else:
                        idx = min(rn - 1, int(shade * rn))
                    self.set(x, y, ramp[idx])

    def to_image(self) -> Image.Image:
        return self.img


def _in_rounded_rect(x: int, y: int, x0: int, y0: int, x1: int, y1: int, r: int) -> bool:
    if r <= 0:
        return True
    if x < x0 + r and y < y0 + r:
        return (x - (x0 + r)) ** 2 + (y - (y0 + r)) ** 2 <= r * r
    if x > x1 - r and y < y0 + r:
        return (x - (x1 - r)) ** 2 + (y - (y0 + r)) ** 2 <= r * r
    if x < x0 + r and y > y1 - r:
        return (x - (x0 + r)) ** 2 + (y - (y1 - r)) ** 2 <= r * r
    if x > x1 - r and y > y1 - r:
        return (x - (x1 - r)) ** 2 + (y - (y1 - r)) ** 2 <= r * r
    return True


def blend_over(
    dst: tuple[int, int, int, int], src: tuple[int, int, int, int]
) -> tuple[int, int, int, int]:
    sa = src[3] / 255.0
    da = dst[3] / 255.0
    oa = sa + da * (1.0 - sa)
    if oa <= 0:
        return TRANSPARENT
    r = int((src[0] * sa + dst[0] * da * (1.0 - sa)) / oa)
    g = int((src[1] * sa + dst[1] * da * (1.0 - sa)) / oa)
    b = int((src[2] * sa + dst[2] * da * (1.0 - sa)) / oa)
    return (r, g, b, int(oa * 255))
