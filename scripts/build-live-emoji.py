"""Build the animated emoji in public/emoji/live from Microsoft Fluent Emoji Animated (MIT).

Source: https://github.com/microsoft/fluentui-emoji-animated (256px animated PNGs, Git LFS).
Needs Python 3 with Pillow >= 11.3 (AVIF support). Run from the project root:

    python3 scripts/build-live-emoji.py

- Plain characters -> public/emoji/live/<name>.avif (256px; smaller sizes encode larger with this encoder)
- Host cat moods   -> public/emoji/live/host-<mood>.avif, the showman hat baked into every frame and
  tracked to the ears so it tilts with the head; love and joy open with the hat tip.
- Every loop is rotated to start and end on the frame closest to the static PNG in public/emoji,
  so the page can swap between the two without a pop.

Afterwards, copy the printed loop lengths into src/lib/live-emoji.ts (plain) and
src/components/mascot.tsx (host). The hat rest pose below must match mascot.tsx.
"""
import math
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageSequence, ImageStat

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "public" / "emoji"
OUT = STATIC / "live"
MEDIA = "https://media.githubusercontent.com/media/microsoft/fluentui-emoji-animated/main/"

SOURCES = {
    "ferris-wheel": "assets/Ferris wheel/animated/ferris_wheel_animated.png",
    "handshake": "assets/Handshake/Default/animated/handshake_animated_default.png",
    "grinning-cat-with-smiling-eyes": "assets/Grinning cat with smiling eyes/animated/grinning_cat_with_smiling_eyes_animated.png",
    "weary-cat": "assets/Weary cat/animated/weary_cat_animated.png",
    "smiling-cat-with-heart-eyes": "assets/Smiling cat with heart-eyes/animated/smiling_cat_with_heart-eyes_animated.png",
    "cat-with-tears-of-joy": "assets/Cat with tears of joy/animated/cat_with_tears_of_joy_animated.png",
    "crying-cat": "assets/Crying cat/animated/crying_cat_animated.png",
}

# Promo banner art (each needs a static twin in public/emoji and an entry in SOURCES)
PLAIN = ["ferris-wheel", "handshake"]
HOST = {
    # mood: (source emoji, loops baked into the file, hat tip on the first loop)
    "happy": ("grinning-cat-with-smiling-eyes", 1, False),
    "wow": ("weary-cat", 1, False),
    "love": ("smiling-cat-with-heart-eyes", 1, True),
    "joy": ("cat-with-tears-of-joy", 2, True),
    "sad": ("crying-cat", 1, False),
}

S = 256
# Hat rest pose, shared with src/components/mascot.tsx (face coordinates, fraction of face width)
HAT_W = S * 0.62
HAT_C = (0.696 * S, 0.113 * S)
HAT_ANGLE = -14.0  # CSS degrees, negative = counter-clockwise
PAD_TOP = round(S * 0.45)  # headroom for the hat and its tip (HOST_PAD_TOP in mascot.tsx)
PAD_RIGHT = round(S * 0.14)  # the brim overhangs the right edge (HOST_PAD_RIGHT in mascot.tsx)


def download(dest: Path):
    for name, path in SOURCES.items():
        url = MEDIA + urllib.parse.quote(path)
        with urllib.request.urlopen(url) as response:
            (dest / f"{name}.png").write_bytes(response.read())


def load(src: Path, name):
    im = Image.open(src / f"{name}.png")
    frames, durs = [], []
    for f in ImageSequence.Iterator(im):
        frames.append(f.convert("RGBA").copy())
        durs.append(int(round(f.info.get("duration", 42))))
    return frames, durs


def save_avif(frames, durs, path, width, quality=55):
    h = round(frames[0].height * width / frames[0].width)
    fr = [f.resize((width, h), Image.LANCZOS) for f in frames]
    fr[0].save(path, "AVIF", save_all=True, append_images=fr[1:], duration=durs, quality=quality, speed=4)
    return path.stat().st_size


def rest_diff(static_name, frame):
    """Mean absolute RGBA difference between the static PNG and an animation frame (0-255)."""
    st = Image.open(STATIC / f"{static_name}.png").convert("RGBA")
    return sum(ImageStat.Stat(ImageChops.difference(st, frame)).mean) / 4


def rotate_to_rest(static_name, frames, durs, extra=None):
    """Start (and therefore end) the loop on the frame that best matches the static PNG."""
    diffs = [rest_diff(static_name, f) for f in frames]
    k = min(range(len(frames)), key=diffs.__getitem__)
    rot = lambda xs: xs[k:] + xs[:k]  # noqa: E731
    return rot(frames), rot(durs), (rot(extra) if extra is not None else None), k, diffs[k]


def ear_tips(img):
    """Top-most solid pixels in the left and right thirds of a cat face: the ear tips."""
    a = img.getchannel("A").load()
    pts = []
    for x0, x1 in ((0, int(S * 0.42)), (int(S * 0.58), S)):
        for y in range(S):
            if any(a[x, y] > 200 for x in range(x0, x1)):
                rows = []
                for yy in (y, y + 1, y + 2):
                    rr = [x for x in range(x0, x1) if a[x, yy] > 200]
                    if rr:
                        rows.append((yy, rr))
                px = sum(sum(r) / len(r) for _, r in rows) / len(rows)
                py = sum(yy for yy, _ in rows) / len(rows)
                pts.append((px, py))
                break
    return pts


def similarity(ref, cur):
    """Scale, rotation and hat centre that carry the rest pose's ears onto this frame's ears."""
    (l0, r0), (l1, r1) = ref, cur
    v0 = (r0[0] - l0[0], r0[1] - l0[1])
    v1 = (r1[0] - l1[0], r1[1] - l1[1])
    s = math.hypot(*v1) / math.hypot(*v0)
    phi = math.atan2(v1[1], v1[0]) - math.atan2(v0[1], v0[0])
    c, si = math.cos(phi), math.sin(phi)
    dx, dy = HAT_C[0] - l0[0], HAT_C[1] - l0[1]
    return s, math.degrees(phi), l1[0] + s * (c * dx - si * dy), l1[1] + s * (si * dx + c * dy)


def smooth_loop(vals, k=2):
    n = len(vals)
    return [sum(vals[(i + j) % n] for j in range(-k, k + 1)) / (2 * k + 1) for i in range(n)]


def tip(t_ms):
    """Hat tip, same as the .mascot-hat.is-tipping keyframes: 150ms delay, 800ms, lift to 40%, hold to 62%."""
    keys = [(0.0, (0.0, 0.0, 0.0)), (0.40, (0.30, -22.0, -0.06)), (0.62, (0.26, -18.0, -0.06)), (1.0, (0.0, 0.0, 0.0))]
    p = (t_ms - 150) / 800
    if p <= 0 or p >= 1:
        return 0.0, 0.0, 0.0
    for (p0, v0), (p1, v1) in zip(keys, keys[1:]):
        if p0 <= p <= p1:
            u = 1 - (1 - (p - p0) / (p1 - p0)) ** 4  # ease-out-quart
            return tuple(a + (b - a) * u for a, b in zip(v0, v1))
    return 0.0, 0.0, 0.0


def bake_host(src: Path, source, loops, with_tip):
    frames, durs = load(src, source)
    ref = ear_tips(Image.open(STATIC / f"{source}.png").convert("RGBA"))
    params = [similarity(ref, ear_tips(f)) for f in frames]
    params = list(zip(*[smooth_loop(list(c)) for c in zip(*params)]))
    frames, durs, params, k, diff = rotate_to_rest(source, frames, durs, params)
    hat_src = Image.open(STATIC / "top-hat.png").convert("RGBA")
    seq, seq_durs, t = [], [], 0
    for loop in range(loops):
        for f, d, (s, deg, cx, cy) in zip(frames, durs, params):
            lift, extra, dxf = tip(t) if (with_tip and loop == 0) else (0.0, 0.0, 0.0)
            canvas = Image.new("RGBA", (S + PAD_RIGHT, S + PAD_TOP), (0, 0, 0, 0))
            canvas.alpha_composite(f, (0, PAD_TOP))
            w = HAT_W * s
            hat = hat_src.resize((round(w), round(w)), Image.LANCZOS)
            hat = hat.rotate(-(HAT_ANGLE + deg + extra), resample=Image.BICUBIC, expand=True)
            px = cx + dxf * w - hat.width / 2
            py = cy + PAD_TOP - lift * w - hat.height / 2
            canvas.alpha_composite(hat, (round(px), round(py)))
            seq.append(canvas)
            seq_durs.append(d)
            t += d
    # Clipping guard: nothing solid may touch the top or right edge of the canvas
    edge = max(
        max(max(c.getchannel("A").crop((0, 0, c.width, 1)).getdata()) for c in seq),
        max(max(c.getchannel("A").crop((c.width - 1, 0, c.width, c.height)).getdata()) for c in seq),
    )
    assert edge == 0, f"host-{source}: the hat is clipped by the canvas edge"
    return seq, seq_durs, k, diff


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp)
        download(src)
        for name in PLAIN:
            frames, durs = load(src, name)
            frames, durs, _, k, diff = rotate_to_rest(name, frames, durs)
            size = save_avif(frames, durs, OUT / f"{name}.avif", 256)
            print(f"{name:16} loop {sum(durs):5}ms  {size / 1024:6.1f}KB  rest-diff {diff:4.1f}")
        for mood, (source, loops, with_tip) in HOST.items():
            seq, durs, k, diff = bake_host(src, source, loops, with_tip)
            size = save_avif(seq, durs, OUT / f"host-{mood}.avif", round(192 * (S + PAD_RIGHT) / S))
            print(f"host-{mood:11} run  {sum(durs):5}ms  {size / 1024:6.1f}KB  rest-diff {diff:4.1f}")


if __name__ == "__main__":
    main()
