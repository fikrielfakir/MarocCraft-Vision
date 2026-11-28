"""Versioned model registry with cached, lazily loaded extractor instances."""
from __future__ import annotations

import importlib
import threading
from dataclasses import dataclass

from .errors import ModelUnavailable
from .extractors.base import BaseImageExtractor


@dataclass(frozen=True)
class ModelSpec:
    version: str
    name: str
    embedding_dimension: int
    import_path: str
    description: str


MODEL_SPECS: dict[str, ModelSpec] = {
    spec.version: spec
    for spec in [
        ModelSpec("mobilenet_v2_v1", "MobileNetV2", 1280, "ai_engine.extractors.keras_cnn.MobileNetV2Extractor",
                  "CNN léger pré-entraîné sur ImageNet — modèle CBIR principal."),
        ModelSpec("resnet50_v1", "ResNet50", 2048, "ai_engine.extractors.keras_cnn.ResNet50Extractor",
                  "CNN résiduel profond pré-entraîné sur ImageNet — modèle de comparaison."),
        ModelSpec("mobilenet_v2_ft_v1", "MobileNetV2 affiné", 256,
                  "ai_engine.extractors.keras_cnn.MobileNetV2FineTunedExtractor",
                  "MobileNetV2 affiné sur des photos d'artisanat marocain (apprentissage métrique)."),
        ModelSpec("resnet50_ft_v1", "ResNet50 affiné", 256, "ai_engine.extractors.keras_cnn.ResNet50FineTunedExtractor",
                  "ResNet50 affiné sur des photos d'artisanat marocain (apprentissage métrique)."),
        ModelSpec("siglip_vit_b16_v1", "SigLIP ViT-B/16", 768, "ai_engine.extractors.torch_models.SigLIPExtractor",
                  "Transformer image/texte (Google, WebLI) — extension, meilleure précision attendue."),
        ModelSpec("clip_vit_b32_v1", "CLIP ViT-B/32", 512, "ai_engine.extractors.torch_models.CLIPExtractor",
                  "Transformer image/texte (OpenCLIP, LAION-2B) — alternative légère à SigLIP."),
        ModelSpec("dinov2_vit_b14_v1", "DINOv2 ViT-B/14", 768, "ai_engine.extractors.torch_models.DINOv2Extractor",
                  "Transformer auto-supervisé (Meta) — expérience, fort sur les quasi-doublons."),
        ModelSpec("color_hist_v1", "Histogramme couleur", 360,
                  "ai_engine.extractors.color_histogram.ColorHistogramExtractor",
                  "Baseline NumPy sans apprentissage profond."),
    ]
}


class ModelRegistry:
    _instances: dict[str, BaseImageExtractor] = {}
    _lock = threading.Lock()

    @classmethod
    def spec(cls, version: str) -> ModelSpec:
        try:
            return MODEL_SPECS[version]
        except KeyError as exc:
            raise ModelUnavailable(f"Modèle inconnu : {version}") from exc

    @classmethod
    def get(cls, version: str) -> BaseImageExtractor:
        spec = cls.spec(version)
        instance = cls._instances.get(version)
        if instance is not None:
            return instance
        with cls._lock:
            if version not in cls._instances:
                module_name, class_name = spec.import_path.rsplit(".", 1)
                extractor_cls = getattr(importlib.import_module(module_name), class_name)
                cls._instances[version] = extractor_cls()
        return cls._instances[version]

    @classmethod
    def is_loaded(cls, version: str) -> bool:
        return version in cls._instances

    @classmethod
    def clear(cls) -> None:
        with cls._lock:
            cls._instances.clear()
