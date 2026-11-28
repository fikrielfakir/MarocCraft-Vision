"""ImageNet-pretrained CNN feature extractors (TensorFlow / Keras).

The classification head is removed and global average pooling turns the last
convolutional feature map into a fixed-length embedding:
MobileNetV2 -> 1280 dims, ResNet50 -> 2048 dims.
"""
from __future__ import annotations

import os
import threading
from typing import Sequence

import numpy as np
from PIL import Image

from ..errors import ModelUnavailable
from ..preprocessing import to_array
from .base import BaseImageExtractor

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")

_tf_lock = threading.Lock()


def _tensorflow():
    try:
        import tensorflow as tf
    except ImportError as exc:  # pragma: no cover - depends on environment
        raise ModelUnavailable("TensorFlow n'est pas installé (pip install -r requirements/ai.txt).") from exc
    return tf


class KerasCNNExtractor(BaseImageExtractor):
    application: str  # constructor name in tf.keras.applications
    module: str  # preprocessing module in tf.keras.applications

    def __init__(self) -> None:
        tf = _tensorflow()
        with _tf_lock:
            constructor = getattr(tf.keras.applications, self.application)
            try:
                self._model = constructor(include_top=False, weights="imagenet", pooling="avg",
                                          input_shape=(self.input_size, self.input_size, 3))
            except Exception as exc:  # weights download failure, corrupted cache...
                raise ModelUnavailable(f"Impossible de charger {self.name} : {exc}") from exc
        self._preprocess_input = getattr(tf.keras.applications, self.module).preprocess_input

    @property
    def preprocessing_config(self) -> dict:
        return {**super().preprocessing_config, "weights": "imagenet", "pooling": "global_average",
                "keras_preprocess": f"{self.module}.preprocess_input"}

    def preprocess(self, images: Sequence[Image.Image]) -> np.ndarray:
        batch = np.stack([to_array(im, self.input_size) for im in images])
        return self._preprocess_input(batch)

    def _forward(self, batch: np.ndarray) -> np.ndarray:
        with _tf_lock:
            return np.asarray(self._model(batch, training=False))


class MobileNetV2Extractor(KerasCNNExtractor):
    name = "MobileNetV2"
    version = "mobilenet_v2_v1"
    embedding_dimension = 1280
    application = "MobileNetV2"
    module = "mobilenet_v2"


class ResNet50Extractor(KerasCNNExtractor):
    name = "ResNet50"
    version = "resnet50_v1"
    embedding_dimension = 2048
    application = "ResNet50"
    module = "resnet50"


# --- Fine-tuned on Moroccan craft photos (ai-research/training/finetune_cnn.py) -------------------------------

def finetuned_dir():
    from pathlib import Path
    return Path(os.environ.get("CBIR_FINETUNED_DIR", Path(__file__).resolve().parents[2] / "var" / "models"))


class FineTunedCNNExtractor(KerasCNNExtractor):
    """ImageNet backbone fine-tuned by metric learning on craft photos (L2-normalised embedding)."""

    embedding_dimension = 0  # read from the saved model

    def __init__(self) -> None:  # noqa: D107 - loads a saved Keras model instead of keras.applications
        tf = _tensorflow()
        path = finetuned_dir() / f"{self.version}.keras"
        if not path.exists():
            raise ModelUnavailable(f"{self.name} : poids introuvables ({path}). Lancez ai-research/training/finetune_cnn.py.")
        import hashlib
        self._weights_sha = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
        with _tf_lock:
            try:
                self._model = tf.keras.models.load_model(path, compile=False)
            except Exception as exc:
                raise ModelUnavailable(f"Impossible de charger {self.name} : {exc}") from exc
        self._preprocess_input = getattr(tf.keras.applications, self.module).preprocess_input
        self.embedding_dimension = int(self._model.output_shape[-1])  # 256 (projection) or backbone width

    @property
    def preprocessing_config(self) -> dict:
        # the weights hash is part of the config, so re-training triggers a re-index of the catalog
        return {**super().preprocessing_config, "weights": f"finetuned:{self._weights_sha}", "pooling": f"finetuned_{self.embedding_dimension}"}


class MobileNetV2FineTunedExtractor(FineTunedCNNExtractor):
    name = "MobileNetV2 affiné"
    version = "mobilenet_v2_ft_v1"
    application = "MobileNetV2"
    module = "mobilenet_v2"


class ResNet50FineTunedExtractor(FineTunedCNNExtractor):
    name = "ResNet50 affiné"
    version = "resnet50_ft_v1"
    application = "ResNet50"
    module = "resnet50"
