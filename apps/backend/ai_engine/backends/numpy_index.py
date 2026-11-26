"""In-memory nearest-neighbour indexes over L2-normalised vectors.

``NumpyIndex`` does an exact cosine search with a matrix product.
``FaissIndex`` exposes the same contract with FAISS ``IndexFlatIP`` (inner
product == cosine on unit vectors) for the pgvector/FAISS comparison.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass
class Hit:
    key: int
    score: float


class NumpyIndex:
    def __init__(self, keys: list[int], vectors: np.ndarray) -> None:
        self.keys = np.asarray(keys, dtype=np.int64)
        self.vectors = (np.asarray(vectors, dtype=np.float32).reshape(len(keys), -1)
                        if len(keys) else np.zeros((0, 1), np.float32))

    def __len__(self) -> int:
        return len(self.keys)

    def search(self, query: np.ndarray, top_k: int, allowed: set[int] | None = None) -> list[Hit]:
        if not len(self.keys):
            return []
        scores = self.vectors @ np.asarray(query, dtype=np.float32)
        order = np.argsort(-scores, kind="stable")
        hits: list[Hit] = []
        for i in order:
            key = int(self.keys[i])
            if allowed is not None and key not in allowed:
                continue
            hits.append(Hit(key, float(scores[i])))
            if len(hits) >= top_k:
                break
        return hits


class FaissIndex:  # pragma: no cover - optional dependency
    def __init__(self, keys: list[int], vectors: np.ndarray) -> None:
        import faiss

        self.keys = np.asarray(keys, dtype=np.int64)
        matrix = np.ascontiguousarray(vectors, dtype=np.float32).reshape(len(keys), -1)
        self.index = faiss.IndexFlatIP(matrix.shape[1])
        if len(keys):
            self.index.add(matrix)

    def __len__(self) -> int:
        return len(self.keys)

    def search(self, query: np.ndarray, top_k: int, allowed: set[int] | None = None) -> list[Hit]:
        if not len(self.keys):
            return []
        k = len(self.keys) if allowed is not None else min(top_k, len(self.keys))
        scores, idx = self.index.search(np.asarray(query, np.float32)[None, :], k)
        hits: list[Hit] = []
        for score, i in zip(scores[0], idx[0]):
            if i < 0:
                continue
            key = int(self.keys[i])
            if allowed is not None and key not in allowed:
                continue
            hits.append(Hit(key, float(score)))
            if len(hits) >= top_k:
                break
        return hits
