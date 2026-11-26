"""NumPy colour-histogram baseline (no deep learning).

A joint HSV histogram computed on the whole image plus a 2x2 spatial grid.
It is the non-CNN baseline in the evaluation laboratory and the fast extractor
used by unit tests.
"""
from __future__ import annotations

from typing import Sequence

import numpy as np
from PIL import Image

from ..preprocessing import pad_to_square
from .base import BaseImageExtractor

H_BINS, S_BINS, V_BINS = 8, 3, 3
CELLS = 5  # whole image + 2x2 grid


class ColorHistogramExtractor(BaseImageExtractor):
    name = "Histogramme couleur"
    version = "color_hist_v1"
    input_size = 128
    embedding_dimension = H_BINS * S_BINS * V_BINS * CELLS

    @property
    def preprocessing_config(self) -> dict:
        return {**super().preprocessing_config, "color_space": "HSV", "bins": [H_BINS, S_BINS, V_BINS],
                "grid": "1x1+2x2", "ignore_near_white": True, "hellinger": True}

    def preprocess(self, images: Sequence[Image.Image]) -> np.ndarray:
        size = self.input_size
        return np.stack([
            np.asarray(pad_to_square(im).resize((size, size), Image.Resampling.BILINEAR).convert("HSV"), dtype=np.uint8)
            for im in images
        ])

    @staticmethod
    def _histogram(hsv: np.ndarray) -> np.ndarray:
        h = (hsv[..., 0].astype(np.int32) * H_BINS) // 256
        s = (hsv[..., 1].astype(np.int32) * S_BINS) // 256
        v = (hsv[..., 2].astype(np.int32) * V_BINS) // 256
        idx = (h * S_BINS + s) * V_BINS + v
        # Ignore the (near-)white background so the object drives the signature.
        mask = ~((hsv[..., 1] < 25) & (hsv[..., 2] > 235))
        hist = np.bincount(idx[mask].ravel(), minlength=H_BINS * S_BINS * V_BINS).astype(np.float32)
        total = hist.sum()
        return hist / total if total else hist

    def _forward(self, batch: np.ndarray) -> np.ndarray:
        out = []
        for hsv in batch:
            n = hsv.shape[0] // 2
            parts = [hsv, hsv[:n, :n], hsv[:n, n:], hsv[n:, :n], hsv[n:, n:]]
            vec = np.concatenate([self._histogram(p) for p in parts])
            out.append(np.sqrt(vec))  # Hellinger mapping so cosine behaves well
        return np.stack(out)
