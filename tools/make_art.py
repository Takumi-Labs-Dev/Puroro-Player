"""Draws every Puroro Player sprite. Run from the repo root: python tools/make_art.py
Needs Pillow (pip install pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "renderer" / "assets" / "art"
OUT.mkdir(parents=True, exist_ok=True)

def c(h, a=255):
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (a,)

INK, COCOA, PLUM, MAUVE = c("2a1b23"), c("3a2832"), c("503a47"), c("73556a")
CREAM, FUR, SHADE = c("fff3da"), c("ffe6bd"), c("eec28f")
PEACH, ROSE, HONEY = c("ffb085"), c("e8788a"), c("ffd173")
SAGE, LEAF, MINT, TEAL = c("a8d0a0"), c("6f9f78"), c("a6e3cf"), c("63ab9e")
SKY, SKY2, WOOD, WOOD2 = c("4b4a7d"), c("6d68a0"), c("a8704f"), c("7d4f3c")

def canvas(w, h):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)

def outline(img, color=INK):
    """1px outline around every opaque pixel."""
    src, out = img.load(), img.copy()
    dst = out.load()
    for y in range(img.height):
        for x in range(img.width):
            if src[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < img.width and 0 <= ny < img.height and src[nx, ny][3]:
                    dst[x, y] = color
                    break
    return out

def stamp(d, x, y, rows, colors):
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in colors:
                d.point((x + i, y + j), fill=colors[ch])

NOTE = ["..##", "..#.#", "..#..", "###..", "###.."]
ZED = ["####", "..#.", ".#..", "####"]

# ── Puroro the cat ───────────────────────────────────────
def cat(bob=0, eyes="open", tail=0, extra=None):
    img, d = canvas(48, 40)
    y = bob
    # tail
    tip = [(41, 27), (42, 25), (41, 24), (42, 26)][tail % 4]
    d.line([(35, 33), (40, 32), (41, 29), tip], fill=SHADE, width=3)
    # body and paws
    d.ellipse([11, 25 + y // 2, 37, 38], fill=FUR)
    d.ellipse([15, 30 + y // 2, 33, 37], fill=CREAM)
    # ears
    d.polygon([(11, 17 + y), (12, 4 + y), (21, 10 + y)], fill=FUR)
    d.polygon([(37, 17 + y), (36, 4 + y), (27, 10 + y)], fill=FUR)
    d.polygon([(13, 13 + y), (14, 7 + y), (18, 10 + y)], fill=ROSE)
    d.polygon([(35, 13 + y), (34, 7 + y), (30, 10 + y)], fill=ROSE)
    # head
    d.ellipse([8, 8 + y, 40, 31 + y], fill=FUR)
    # forehead stripes
    for x, h in ((21, 2), (24, 3), (27, 2)):
        d.line([(x, 10 + y), (x, 10 + y + h)], fill=SHADE)
    # muzzle and cheeks
    d.ellipse([18, 22 + y, 30, 29 + y], fill=CREAM)
    d.rectangle([11, 23 + y, 14, 24 + y], fill=PEACH)
    d.rectangle([34, 23 + y, 37, 24 + y], fill=PEACH)
    d.point([(23, 23 + y), (24, 23 + y), (25, 23 + y)], fill=ROSE)
    d.point([(24, 24 + y), (22, 25 + y), (23, 26 + y), (24, 25 + y), (25, 26 + y), (26, 25 + y)], fill=INK)
    # eyes
    for ex in (16, 30):
        if eyes == "open":
            d.rectangle([ex, 19 + y, ex + 2, 22 + y], fill=INK)
            d.point((ex, 19 + y), fill=CREAM)
        elif eyes == "happy":
            d.point([(ex - 1, 21 + y), (ex, 20 + y), (ex + 1, 19 + y), (ex + 2, 20 + y), (ex + 3, 21 + y)], fill=INK)
        else:  # closed
            d.point([(ex - 1, 20 + y), (ex, 21 + y), (ex + 1, 21 + y), (ex + 2, 21 + y), (ex + 3, 20 + y)], fill=INK)
    # front paws
    d.ellipse([15, 33, 21, 38], fill=CREAM, outline=SHADE)
    d.ellipse([27, 33, 33, 38], fill=CREAM, outline=SHADE)
    # headphones
    d.arc([8, 4 + y, 40, 30 + y], 205, 335, fill=TEAL, width=3)
    for x0 in (5, 37):
        d.rounded_rectangle([x0, 15 + y, x0 + 6, 25 + y], radius=2, fill=MINT)
        d.rectangle([x0 + 2, 17 + y, x0 + 4, 23 + y], fill=TEAL)
    img = outline(img)
    if extra:
        extra(ImageDraw.Draw(img))
    return img

def sheet(name, frames):
    w, h = frames[0].size
    img, _ = canvas(w * len(frames), h)
    for i, f in enumerate(frames):
        img.paste(f, (i * w, 0))
    img.save(OUT / name)

def note_at(x, y, col):
    return lambda d: stamp(d, x, y, NOTE, {"#": col})

sheet("cat-idle.png", [cat(0, "open", 0), cat(0, "open", 1), cat(1, "open", 2), cat(1, "closed", 1)])
sheet("cat-dance.png", [cat(0, "happy", 0, note_at(1, 5, HONEY)), cat(2, "happy", 1, note_at(1, 2, HONEY)),
                        cat(0, "happy", 2, note_at(42, 6, MINT)), cat(2, "happy", 3, note_at(42, 2, MINT))])

def zed(x, y):
    return lambda d: stamp(d, x, y, ZED, {"#": CREAM})

sheet("cat-sleep.png", [cat(1, "closed", 0, zed(41, 9)), cat(2, "closed", 0, zed(43, 5)),
                        cat(2, "closed", 0, zed(41, 2)), cat(1, "closed", 0)])

# ── App icon ─────────────────────────────────────────────
icon, d = canvas(32, 32)
d.rounded_rectangle([0, 0, 31, 31], radius=6, fill=INK)
d.rounded_rectangle([1, 1, 30, 30], radius=5, fill=PEACH)
d.rounded_rectangle([3, 3, 28, 28], radius=4, fill=PLUM)
head = cat(0, "happy").crop((4, 2, 44, 34)).resize((30, 24), Image.NEAREST)
icon.alpha_composite(head, (1, 5))
big = icon.resize((256, 256), Image.NEAREST)
big.save(OUT / "icon.png")
big.save(OUT / "icon.ico", sizes=[(s, s) for s in (16, 32, 48, 64, 128, 256)])

# ── Wordmark ─────────────────────────────────────────────
GLYPHS = {
    "P": ["#####.", "##..##", "##..##", "##..##", "#####.", "##....", "##....", "##....", "......", "......"],
    "u": ["......", "......", "##..##", "##..##", "##..##", "##..##", "##..##", ".#####", "......", "......"],
    "r": ["......", "......", "##.##.", "###.##", "##....", "##....", "##....", "##....", "......", "......"],
    "o": ["......", "......", ".####.", "##..##", "##..##", "##..##", "##..##", ".####.", "......", "......"],
    "l": ["###...", ".##...", ".##...", ".##...", ".##...", ".##...", ".##...", "..###.", "......", "......"],
    "a": ["......", "......", ".####.", "....##", ".#####", "##..##", "##..##", ".#####", "......", "......"],
    "y": ["......", "......", "##..##", "##..##", "##..##", "##..##", ".#####", "....##", "##..##", ".####."],
    "e": ["......", "......", ".####.", "##..##", "######", "##....", "##..##", ".####.", "......", "......"],
}

def word(text, top, bottom):
    img, d = canvas(len(text) * 7 + 3, 14)
    for i, ch in enumerate(text):
        stamp(d, 1 + i * 7, 1, GLYPHS[ch], {"#": top})
        for y in range(6, 11):  # two-tone lower half
            for x in range(6):
                if GLYPHS[ch][y - 1][x] == "#":
                    d.point((1 + i * 7 + x, y), fill=bottom)
    img = outline(img)
    out, _ = canvas(img.width, img.height + 1)
    shadow = Image.new("RGBA", img.size, c("150c12"))
    out.paste(shadow, (0, 1), img)
    out.alpha_composite(img)
    return out

a, b = word("Puroro", CREAM, HONEY), word("Player", PEACH, ROSE)
logo, _ = canvas(max(a.width, b.width), a.height + b.height - 2)
logo.alpha_composite(a, ((logo.width - a.width) // 2, 0))
logo.alpha_composite(b, ((logo.width - b.width) // 2, a.height - 2))
logo.save(OUT / "wordmark.png")
wide, _ = canvas(a.width + b.width + 3, a.height)
wide.alpha_composite(a, (0, 0))
wide.alpha_composite(b, (a.width + 3, 0))
wide.save(OUT / "wordmark-wide.png")

# ── Cozy window scene (welcome screen) ───────────────────
def room(frame):
    img, d = canvas(160, 86)
    # window and dusk sky
    d.rectangle([34, 8, 126, 74], fill=WOOD2)
    d.rectangle([37, 11, 123, 71], fill=SKY)
    d.rectangle([37, 46, 123, 71], fill=SKY2)
    for x in range(37, 124, 2):
        d.point((x, 45), fill=SKY2)
    d.ellipse([96, 17, 110, 31], fill=CREAM)
    d.ellipse([101, 14, 114, 27], fill=SKY)
    for i, (x, y) in enumerate(((45, 18), (58, 27), (69, 15), (86, 38), (50, 39), (116, 40), (77, 24))):
        lit = (i + frame) % 3
        d.point((x, y), fill=CREAM if lit else HONEY)
        if lit == 0:
            d.point([(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)], fill=c("b9b3da"))
    d.ellipse([30, 60, 76, 92], fill=c("454069"))
    d.ellipse([68, 55, 132, 96], fill=c("3b375c"))
    d.rectangle([37, 72, 123, 74], fill=WOOD2)
    for x, y in ((52, 66), (90, 62), (108, 67)):
        d.rectangle([x, y, x + 1, y + 1], fill=HONEY)
    d.rectangle([79, 11, 81, 71], fill=WOOD2)
    d.rectangle([37, 40, 123, 42], fill=WOOD2)
    # curtains
    for side in (0, 1):
        pts = [(24, 4), (50, 4), (44, 30), (36, 52), (42, 76), (24, 76)]
        if side:
            pts = [(159 - x, y) for x, y in pts]
        d.polygon(pts, fill=ROSE)
        for k in (29, 35):
            x = 159 - k if side else k
            d.line([(x, 6), (x, 74)], fill=c("c65f74"))
    d.rectangle([20, 3, 140, 5], fill=WOOD)
    # sill
    d.rectangle([22, 75, 138, 80], fill=WOOD)
    d.rectangle([22, 81, 138, 82], fill=WOOD2)
    # plant
    for box in ([36, 55, 45, 65], [45, 58, 54, 68], [40, 48, 48, 60]):
        d.ellipse(box, fill=LEAF)
        d.line([(box[0] + 3, box[1] + 3), (box[2] - 4, box[3] - 3)], fill=SAGE)
    d.polygon([(38, 65), (52, 65), (49, 75), (41, 75)], fill=PEACH)
    d.rectangle([37, 64, 53, 66], fill=c("d98a65"))
    # mug and steam
    d.rectangle([112, 66, 121, 75], fill=MINT)
    d.arc([118, 68, 125, 73], 270, 90, fill=MINT)
    d.rectangle([112, 69, 121, 70], fill=TEAL)
    for k in range(3):
        y = 62 - k * 3
        x = 115 + ((k + frame) % 2) * 2
        d.line([(x, y), (x, y - 1)], fill=c("fff3da", 190 - k * 50))
    # Puroro on the sill
    pose = cat(1 if frame % 2 else 0, "closed" if frame == 3 else "open", frame)
    img.alpha_composite(pose, (56, 38))
    return img

sheet("room.png", [room(i) for i in range(4)])

# ── Vinyl record (8 spin frames) ─────────────────────────
def record(angle):
    img, d = canvas(32, 32)
    d.ellipse([1, 1, 30, 30], fill=INK)
    for r in (12, 9):
        d.ellipse([16 - r, 16 - r, 15 + r, 15 + r], outline=PLUM)
    for start in (angle, angle + 180):
        d.arc([4, 4, 27, 27], start, start + 35, fill=MAUVE, width=2)
    d.ellipse([10, 10, 21, 21], fill=PEACH)
    d.pieslice([10, 10, 21, 21], angle, angle + 90, fill=HONEY)
    d.rectangle([15, 15, 16, 16], fill=CREAM)
    return outline(img, MAUVE)

sheet("record.png", [record(i * 45) for i in range(8)])

# ── Icons (white masks, tinted by CSS) ───────────────────
ICONS = {
    "play": ["..#.......", "..###.....", "..#####...", "..#######.", "..########", "..#######.", "..#####...", "..###.....", "..#......."],
    "pause": [".###..###."] * 9,
    "prev": ["##......##", "##....####", "##..######", "##########", "##########", "##########", "##..######", "##....####", "##......##"],
    "shuffle": [".......#..", "##.....##.", "###...####", "..##.###..", "...###.#..", "..##.##...", "###...####", "##.....##.", ".......#.."],
    "repeat": [".......#..", ".#########", "##.....##.", "##.....#..", "..........", "..#.....##", ".##.....##", "#########.", "..#......."],
    "repeat-one": [".......#..", ".#########", "##.....##.", "##..##.#..", "....##....", "..#.##..##", ".##.##..##", "#########.", "..#......."],
    "library": ["##########", "##########", "..........", "##########", "##########", "..........", "##########", "##########"],
    "playlists": ["...#######", "...#######", "...#.....#", "...#.....#", "...#.....#", ".###...###", "####..####", ".##....##."],
    "volume": ["....#.....", "...##...#.", "#####.#..#", "#####..#.#", "#####..#.#", "#####.#..#", "...##...#.", "....#....."],
    "sfx": ["....##....", "...####...", "..######..", "..######..", "..######..", ".########.", "##########", "..........", "....##...."],
    "search": ["..####....", ".##..##...", "##....##..", "##....##..", ".##..##...", "..#####...", "......###.", ".......###", "........##"],
    "folder": [".####.....", "######....", "##########", "#........#", "##########", "##########", "##########", "##########"],
    "refresh": ["..#####..#", ".##...##.#", "##.....###", "##....####", "..........", "####....##", "###.....##", "#.##...##.", "#..#####.."],
    "heart": [".###..###.", "##########", "##########", "##########", ".########.", "..######..", "...####...", "....##...."],
}
ICONS["next"] = [row[::-1] for row in ICONS["prev"]]
for name, rows in ICONS.items():
    img, d = canvas(12, 12)
    w = max(map(len, rows))
    stamp(d, (12 - w) // 2, (12 - len(rows)) // 2, rows, {"#": c("ffffff")})
    img.save(OUT / f"icon-{name}.png")

# ── UI chrome ────────────────────────────────────────────
def frame9(name, fill, edge, light):
    """12x12 nine-slice panel with notched pixel corners (slice = 4)."""
    img, d = canvas(12, 12)
    d.rectangle([1, 1, 10, 10], fill=edge)
    d.point([(1, 1), (10, 1), (1, 10), (10, 10)], fill=(0, 0, 0, 0))
    d.rectangle([2, 0, 9, 11], fill=edge)
    d.rectangle([0, 2, 11, 9], fill=edge)
    d.rectangle([2, 2, 9, 9], fill=fill)
    d.line([(3, 2), (8, 2)], fill=light)
    img.save(OUT / name)

frame9("panel.png", COCOA, INK, PLUM)
frame9("button.png", PLUM, INK, MAUVE)
frame9("button-hot.png", PEACH, INK, HONEY)

tile, d = canvas(16, 16)
d.point([(3, 3), (11, 11)], fill=c("fff3da", 16))
d.point([(11, 3), (3, 11)], fill=c("150c12", 40))
tile.save(OUT / "tile.png")
print("art written to", OUT)
