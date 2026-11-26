"""Safe image decoding shared by indexing and search.

The same function is used for catalog images and query images so that the
model always sees identically prepared inputs.
"""
from __future__ import annotations

import io
from pathlib import Path
from typing import BinaryIO

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from .errors import ImageTooLarge, InvalidImage, UnsupportedFormat

SUPPORTED_FORMATS = {"JPEG", "PNG", "WEBP"}
DEFAULT_MAX_PIXELS = 40_000_000
BACKGROUND_RGB = (255, 255, 255)


def load_image(source: bytes | str | Path | BinaryIO, max_pixels: int = DEFAULT_MAX_PIXELS) -> Image.Image:
    """Decode ``source`` into an RGB PIL image.

    * checks the real file content (not the extension) is JPEG/PNG/WebP;
    * rejects decompression bombs;
    * applies EXIF orientation and drops metadata;
    * flattens transparency on a white background.
    """
    if isinstance(source, (str, Path)):
        data = Path(source).read_bytes()
    elif isinstance(source, bytes):
        data = source
    else:
        data = source.read()
    if not data:
        raise InvalidImage("Fichier image vide.")

    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            width, height = probe.size
            probe.verify()
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise InvalidImage("Le fichier n'est pas une image valide.") from exc

    if fmt not in SUPPORTED_FORMATS:
        raise UnsupportedFormat(f"Format {fmt} non supporté (JPEG, PNG ou WebP).")
    if width * height > max_pixels:
        raise ImageTooLarge("Image trop grande en pixels.")

    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (OSError, Image.DecompressionBombError) as exc:
        raise InvalidImage("Impossible de décoder l'image.") from exc

    image = ImageOps.exif_transpose(image)
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        canvas = Image.new("RGB", rgba.size, BACKGROUND_RGB)
        canvas.paste(rgba, mask=rgba.split()[-1])
        image = canvas
    else:
        image = image.convert("RGB")
    return image


def pad_to_square(image: Image.Image, fill: tuple[int, int, int] = BACKGROUND_RGB) -> Image.Image:
    """Letterbox to a square so the object is not distorted by resizing."""
    w, h = image.size
    if w == h:
        return image
    side = max(w, h)
    canvas = Image.new("RGB", (side, side), fill)
    canvas.paste(image, ((side - w) // 2, (side - h) // 2))
    return canvas


def to_array(image: Image.Image, size: int) -> np.ndarray:
    """Square-pad, resize and return a float32 HxWx3 array in [0, 255]."""
    square = pad_to_square(image).resize((size, size), Image.Resampling.BICUBIC)
    return np.asarray(square, dtype=np.float32)


def l2_normalize(vectors: np.ndarray) -> np.ndarray:
    vectors = np.array(vectors, dtype=np.float32)
    norms = np.linalg.norm(vectors, axis=-1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms
