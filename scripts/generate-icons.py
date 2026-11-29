import math
import os
import struct
import zlib

ICON_DIR = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "icons")


def clamp(val: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, val))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def blend(bg: tuple[int, int, int, int], fg: tuple[int, int, int, int], alpha: float):
    a = clamp(alpha) * (fg[3] / 255.0)
    inv = 1.0 - a
    r = int(round(bg[0] * inv + fg[0] * a))
    g = int(round(bg[1] * inv + fg[1] * a))
    b = int(round(bg[2] * inv + fg[2] * a))
    out_a = int(round(clamp(bg[3] / 255.0 + a * (1.0 - bg[3] / 255.0)) * 255))
    return (r, g, b, out_a)


def point_in_poly(x: float, y: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def sdf_rounded_rect(x: float, y: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    dx = abs(x - cx) - hw + r
    dy = abs(y - cy) - hh + r
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def render_icon(size: int) -> bytes:
    """Render an RGBA bitmap for the Soundbolt lightning + soundwave badge."""
    pixels = bytearray(size * size * 4)
    # Normalized coordinates [-1, 1]
    bolt = [
        (0.08, -0.56),
        (-0.34, 0.06),
        (-0.04, 0.06),
        (-0.14, 0.56),
        (0.36, -0.06),
        (0.04, -0.06),
    ]

    for py in range(size):
        for px in range(size):
            # 2x2 supersampling for crisp anti-aliased edges
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in (0.25, 0.75):
                for sx in (0.25, 0.75):
                    nx = ((px + sx) / size) * 2.0 - 1.0
                    ny = ((py + sy) / size) * 2.0 - 1.0

                    d_box = sdf_rounded_rect(nx, ny, 0.0, 0.0, 0.90, 0.90, 0.34)
                    if d_box > 0.02:
                        continue

                    box_alpha = clamp(1.0 - max(d_box, 0.0) / 0.02)
                    # Subtle obsidian vertical gradient
                    bg_t = (ny + 1.0) * 0.5
                    col = (
                        int(lerp(18, 10, bg_t)),
                        int(lerp(19, 10, bg_t)),
                        int(lerp(27, 15, bg_t)),
                        int(255 * box_alpha),
                    )

                    # Crimson ambient glow behind bolt
                    dist_center = math.hypot(nx, ny)
                    if dist_center < 0.78:
                        glow = (1.0 - dist_center / 0.78) ** 2.2 * 0.42
                        col = blend(col, (225, 29, 72, 255), glow)

                    # Inner crimson hairline border
                    if -0.06 < d_box < -0.008:
                        col = blend(col, (225, 29, 72, 255), 0.72)

                    # Sound wave arcs on right & left
                    ang = math.atan2(ny, nx)
                    if abs(ang) < 0.68 or abs(abs(ang) - math.pi) < 0.68:
                        for radius in (0.56, 0.72):
                            ring_d = abs(dist_center - radius)
                            if ring_d < 0.036:
                                fade = clamp(1.0 - ring_d / 0.036) * 0.65
                                col = blend(col, (244, 63, 94, 255), fade)

                    # Lightning bolt core
                    if point_in_poly(nx, ny, bolt):
                        bolt_col = (
                            255,
                            int(lerp(245, 72, (ny + 0.56) / 1.12)),
                            int(lerp(248, 110, (ny + 0.56) / 1.12)),
                            255,
                        )
                        col = blend(col, bolt_col, 1.0)

                    for c in range(4):
                        acc[c] += col[c] * 0.25

            idx = (py * size + px) * 4
            pixels[idx] = int(acc[0])
            pixels[idx + 1] = int(acc[1])
            pixels[idx + 2] = int(acc[2])
            pixels[idx + 3] = int(acc[3])
    return bytes(pixels)


def encode_png(width: int, height: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", idat)
        + chunk(b"IEND", b"")
    )


def encode_ico(images: list[tuple[int, bytes]]) -> bytes:
    """Create a multi-resolution PNG-compressed Windows .ico file."""
    header = struct.pack("<HHH", 0, 1, len(images))
    entries = bytearray()
    payloads = bytearray()
    offset = 6 + 16 * len(images)

    for size, png_bytes in images:
        w = 0 if size >= 256 else size
        h = 0 if size >= 256 else size
        entries.extend(struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(png_bytes), offset))
        payloads.extend(png_bytes)
        offset += len(png_bytes)

    return header + bytes(entries) + bytes(payloads)


def main() -> None:
    os.makedirs(ICON_DIR, exist_ok=True)
    sizes = [16, 32, 48, 128, 256]
    png_map: dict[int, bytes] = {}
    for s in sizes:
        rgba = render_icon(s)
        png_map[s] = encode_png(s, s, rgba)

    with open(os.path.join(ICON_DIR, "32x32.png"), "wb") as f:
        f.write(png_map[32])
    with open(os.path.join(ICON_DIR, "128x128.png"), "wb") as f:
        f.write(png_map[128])
    with open(os.path.join(ICON_DIR, "128x128@2x.png"), "wb") as f:
        f.write(png_map[256])
    with open(os.path.join(ICON_DIR, "icon.png"), "wb") as f:
        f.write(png_map[256])
    with open(os.path.join(ICON_DIR, "icon.ico"), "wb") as f:
        f.write(encode_ico([(s, png_map[s]) for s in [16, 32, 48, 256]]))
    print(f"Generated Soundbolt icons in {os.path.abspath(ICON_DIR)}")


if __name__ == "__main__":
    main()
