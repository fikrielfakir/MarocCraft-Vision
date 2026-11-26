"""Deterministic photo-like perturbations used to build evaluation queries.

Each catalog image is turned into simulated customer photos (cropped, rotated,
darker, on a coloured background, blurred + JPEG-compressed) so retrieval can
be measured reproducibly. The perturbation name is stored with each query so
robustness can be analysed per condition.
"""
from __future__ import annotations

import io
import random

from PIL import Image, ImageEnhance, ImageFilter

from .preprocessing import pad_to_square


def _crop(im: Image.Image, rng: random.Random) -> Image.Image:
    w, h = im.size
    f = rng.uniform(0.70, 0.85)
    cw, ch = int(w * f), int(h * f)
    x, y = rng.randint(0, w - cw), rng.randint(0, h - ch)
    return im.crop((x, y, x + cw, y + ch))


def _rotate(im: Image.Image, rng: random.Random) -> Image.Image:
    angle = rng.choice([-1, 1]) * rng.uniform(8, 20)
    return im.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(255, 255, 255))


def _lighting(im: Image.Image, rng: random.Random) -> Image.Image:
    im = ImageEnhance.Brightness(im).enhance(rng.uniform(0.55, 0.75))
    return ImageEnhance.Color(im).enhance(rng.uniform(0.7, 0.9))


def _background(im: Image.Image, rng: random.Random) -> Image.Image:
    """Place the object, smaller, on a beige / wood / grey background."""
    square = pad_to_square(im)
    side = square.size[0]
    colour = rng.choice([(214, 190, 160), (150, 110, 80), (200, 205, 200)])
    canvas = Image.new("RGB", (int(side * 1.4), int(side * 1.4)), colour)
    mask = square.convert("L").point(lambda p: 0 if p > 245 else 255).filter(ImageFilter.MaxFilter(3))
    offset = (rng.randint(0, canvas.size[0] - side), rng.randint(0, canvas.size[1] - side))
    canvas.paste(square, offset, mask)
    return canvas


def _blur_jpeg(im: Image.Image, rng: random.Random) -> Image.Image:
    small = im.resize((max(64, im.width // 3), max(64, im.height // 3)), Image.Resampling.BILINEAR)
    small = small.filter(ImageFilter.GaussianBlur(rng.uniform(0.8, 1.6)))
    buffer = io.BytesIO()
    small.save(buffer, "JPEG", quality=rng.randint(30, 50))
    return Image.open(io.BytesIO(buffer.getvalue())).convert("RGB")


PERTURBATIONS = {
    "crop": _crop,
    "rotation": _rotate,
    "low_light": _lighting,
    "background": _background,
    "blur_jpeg": _blur_jpeg,
}


def perturb(image: Image.Image, name: str, seed: int) -> Image.Image:
    return PERTURBATIONS[name](image.convert("RGB"), random.Random(seed))
