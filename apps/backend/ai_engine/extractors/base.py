from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Sequence

import numpy as np
from PIL import Image

from ..preprocessing import l2_normalize


class BaseImageExtractor(ABC):
    """Common interface for every feature extractor.

    ``version`` identifies an embedding space. Vectors produced by different
    versions are never compared with each other.
    """

    name: str
    version: str
    embedding_dimension: int
    input_size: int = 224

    @property
    def preprocessing_config(self) -> dict:
        return {"input_size": self.input_size, "pad_to_square": True, "background": "white", "l2_normalized": True}

    @abstractmethod
    def preprocess(self, images: Sequence[Image.Image]):
        """Turn RGB PIL images into the model's input batch."""

    @abstractmethod
    def _forward(self, batch) -> np.ndarray:
        """Run the model on a preprocessed batch, returning raw features."""

    def extract_batch(self, images: Sequence[Image.Image]) -> np.ndarray:
        if not images:
            return np.zeros((0, self.embedding_dimension), dtype=np.float32)
        features = self._forward(self.preprocess(images))
        features = np.asarray(features, dtype=np.float32).reshape(len(images), -1)
        if features.shape[1] != self.embedding_dimension:
            raise ValueError(f"{self.version}: expected {self.embedding_dimension} dims, got {features.shape[1]}")
        return l2_normalize(features)

    def extract(self, image: Image.Image) -> np.ndarray:
        return self.extract_batch([image])[0]
