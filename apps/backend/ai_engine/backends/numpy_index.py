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


def faiss_available() -> bool:
    try:
        import faiss  # noqa: F401
    except ImportError:
        return False
    return True


class FaissIndex:
    """FAISS ``IndexIDMap(IndexFlatIP)``: exact inner product (= cosine on unit vectors) keyed by image id.

    The cahier asks for this exact structure plus a saved ``.faiss`` file, loaded at startup.
    """

    def __init__(self, keys: list[int], vectors: np.ndarray, index=None) -> None:
        import faiss

        self.keys = np.asarray(keys, dtype=np.int64)
        if index is not None:
            self.index = index
            return
        matrix = np.ascontiguousarray(vectors, dtype=np.float32).reshape(len(keys), -1)
        dim = matrix.shape[1] if len(keys) else 1
        self.index = faiss.IndexIDMap(faiss.IndexFlatIP(dim))
        if len(keys):
            self.index.add_with_ids(matrix, self.keys)

    def __len__(self) -> int:
        return int(self.index.ntotal)

    def save(self, path) -> None:
        import faiss

        faiss.write_index(self.index, str(path))

    @classmethod
    def load(cls, path, keys: list[int]) -> "FaissIndex":
        import faiss

        return cls(keys, np.zeros((0, 1), np.float32), index=faiss.read_index(str(path)))

    def search(self, query: np.ndarray, top_k: int, allowed: set[int] | None = None) -> list[Hit]:
        total = len(self)
        if not total:
            return []
        # With a filter, search the whole index and keep allowed ids (exact, catalog-sized).
        k = total if allowed is not None else min(top_k, total)
        scores, ids = self.index.search(np.asarray(query, np.float32)[None, :], k)
        hits: list[Hit] = []
        for score, key in zip(scores[0], ids[0]):
            if key < 0 or (allowed is not None and int(key) not in allowed):
                continue
            hits.append(Hit(int(key), float(score)))
            if len(hits) >= top_k:
                break
        return hits
