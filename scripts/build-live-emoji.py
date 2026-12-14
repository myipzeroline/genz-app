"""Build the animated emoji in public/emoji/live from Microsoft Fluent Emoji Animated (MIT).

Source: https://github.com/microsoft/fluentui-emoji-animated (256px animated PNGs, Git LFS).
Needs Python 3 with Pillow >= 11.3 (AVIF support). Run from the project root:

    python3 scripts/build-live-emoji.py

- Each character -> public/emoji/live/<name>.avif (256px; smaller sizes encode larger with this encoder)
- Every loop is rotated to start and end on the frame closest to the static PNG in public/emoji,
  so the page can swap between the two without a pop.

Afterwards, copy the printed loop lengths into src/lib/live-emoji.ts.
"""
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageSequence, ImageStat

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "public" / "emoji"
OUT = STATIC / "live"
MEDIA = "https://media.githubusercontent.com/media/microsoft/fluentui-emoji-animated/main/"

# Promo banner art (each needs a static twin in public/emoji)
SOURCES = {
    "ferris-wheel": "assets/Ferris wheel/animated/ferris_wheel_animated.png",
    "handshake": "assets/Handshake/Default/animated/handshake_animated_default.png",
}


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


def rotate_to_rest(static_name, frames, durs):
    """Start (and therefore end) the loop on the frame that best matches the static PNG."""
    diffs = [rest_diff(static_name, f) for f in frames]
    k = min(range(len(frames)), key=diffs.__getitem__)
    rot = lambda xs: xs[k:] + xs[:k]  # noqa: E731
    return rot(frames), rot(durs), k, diffs[k]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp)
        download(src)
        for name in SOURCES:
            frames, durs = load(src, name)
            frames, durs, k, diff = rotate_to_rest(name, frames, durs)
            size = save_avif(frames, durs, OUT / f"{name}.avif", 256)
            print(f"{name:16} loop {sum(durs):5}ms  {size / 1024:6.1f}KB  rest-diff {diff:4.1f}")


if __name__ == "__main__":
    main()
