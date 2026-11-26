"""Optional CLIP image encoder (multimodal extension).

Requires ``torch`` and ``transformers``. When they are not installed the model
is reported as unavailable instead of breaking the engine.
"""
from __future__ import annotations

from typing import Sequence

import numpy as np
from PIL import Image

from ..errors import ModelUnavailable
from ..preprocessing import pad_to_square
from .base import BaseImageExtractor

CHECKPOINT = "openai/clip-vit-base-patch32"


class CLIPExtractor(BaseImageExtractor):
    name = "CLIP"
    version = "clip_vit_b32_v1"
    embedding_dimension = 512

    def __init__(self) -> None:
        try:
            import torch
            from transformers import CLIPModel, CLIPProcessor
        except ImportError as exc:
            raise ModelUnavailable("CLIP nécessite torch et transformers (optionnel).") from exc
        self._torch = torch
        self._model = CLIPModel.from_pretrained(CHECKPOINT).eval()
        self._processor = CLIPProcessor.from_pretrained(CHECKPOINT)

    @property
    def preprocessing_config(self) -> dict:
        return {**super().preprocessing_config, "checkpoint": CHECKPOINT}

    def preprocess(self, images: Sequence[Image.Image]):
        return self._processor(images=[pad_to_square(im) for im in images], return_tensors="pt")

    def _forward(self, batch) -> np.ndarray:
        with self._torch.no_grad():
            return self._model.get_image_features(**batch).cpu().numpy()
