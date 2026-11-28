"""Transformer image encoders (PyTorch): SigLIP, CLIP (open_clip) and DINOv2 (timm).

These are *extension* models compared with the cahier's CNN baseline (ResNet50) in the evaluation
laboratory. Weights are downloaded from the Hugging Face Hub on first use:

* SigLIP ViT-B/16  — ``hf-hub:timm/ViT-B-16-SigLIP`` (WebLI, Apache-2.0)
* CLIP ViT-B/32    — open_clip ``ViT-B-32`` / ``laion2b_s34b_b79k`` (LAION-2B, MIT)
* DINOv2 ViT-B/14  — timm ``vit_base_patch14_dinov2.lvd142m`` (Meta, Apache-2.0), self-supervised

All return L2-normalised image embeddings, like the CNN extractors.
"""
from __future__ import annotations

import threading
from typing import Sequence

import numpy as np
from PIL import Image

from ..errors import ModelUnavailable
from ..preprocessing import pad_to_square
from .base import BaseImageExtractor

_lock = threading.Lock()


def _torch():
    try:
        import torch
    except ImportError as exc:  # pragma: no cover - depends on environment
        raise ModelUnavailable("PyTorch n'est pas installé (pip install -r requirements/ai-extra.txt).") from exc
    torch.set_num_threads(max(1, min(4, torch.get_num_threads())))
    return torch


class _TorchExtractor(BaseImageExtractor):
    def preprocess(self, images: Sequence[Image.Image]):
        torch = self._torch
        return torch.stack([self._transform(pad_to_square(im)) for im in images])

    def _forward(self, batch) -> np.ndarray:
        torch = self._torch
        with _lock, torch.inference_mode():
            feats = self._encode(batch)
        return feats.float().cpu().numpy()

    def _encode(self, batch):  # pragma: no cover - overridden
        raise NotImplementedError


class OpenCLIPExtractor(_TorchExtractor):
    model_name: str
    pretrained: str | None

    def __init__(self) -> None:
        self._torch = _torch()
        try:
            import open_clip
        except ImportError as exc:  # pragma: no cover
            raise ModelUnavailable("open_clip_torch n'est pas installé.") from exc
        try:
            model, _, preprocess = open_clip.create_model_and_transforms(self.model_name, pretrained=self.pretrained)
        except Exception as exc:  # download / hub errors
            raise ModelUnavailable(f"Impossible de charger {self.name} : {exc}") from exc
        self._model = model.eval()
        self._transform = preprocess
        self.input_size = int(getattr(model.visual, "image_size", (224, 224))[0]
                              if isinstance(getattr(model.visual, "image_size", 224), (tuple, list))
                              else getattr(model.visual, "image_size", 224))

    @property
    def preprocessing_config(self) -> dict:
        return {**super().preprocessing_config, "library": "open_clip", "model": self.model_name,
                "pretrained": self.pretrained, "transform": "model-specific (resize+center-crop+normalize)"}

    def _encode(self, batch):
        return self._model.encode_image(batch)


class SigLIPExtractor(OpenCLIPExtractor):
    name = "SigLIP ViT-B/16"
    version = "siglip_vit_b16_v1"
    embedding_dimension = 768
    model_name = "hf-hub:timm/ViT-B-16-SigLIP"
    pretrained = None


class CLIPExtractor(OpenCLIPExtractor):
    name = "CLIP ViT-B/32"
    version = "clip_vit_b32_v1"
    embedding_dimension = 512
    model_name = "ViT-B-32"
    pretrained = "laion2b_s34b_b79k"


class DINOv2Extractor(_TorchExtractor):
    name = "DINOv2 ViT-B/14"
    version = "dinov2_vit_b14_v1"
    embedding_dimension = 768
    timm_name = "vit_base_patch14_dinov2.lvd142m"

    def __init__(self) -> None:
        self._torch = _torch()
        try:
            import timm
            from timm.data import create_transform, resolve_data_config
        except ImportError as exc:  # pragma: no cover
            raise ModelUnavailable("timm n'est pas installé.") from exc
        try:
            # 224 px input (positional embeddings are interpolated) keeps CPU latency reasonable.
            model = timm.create_model(self.timm_name, pretrained=True, num_classes=0, img_size=224)
        except Exception as exc:
            raise ModelUnavailable(f"Impossible de charger {self.name} : {exc}") from exc
        self._model = model.eval()
        # Override the checkpoint's 518 px default so the transform matches the 224 px model above.
        config = resolve_data_config({"input_size": (3, 224, 224)}, model=model)
        self._transform = create_transform(**config)
        self.input_size = 224

    @property
    def preprocessing_config(self) -> dict:
        return {**super().preprocessing_config, "library": "timm", "model": self.timm_name, "pooling": "CLS token"}

    def _encode(self, batch):
        return self._model(batch)
