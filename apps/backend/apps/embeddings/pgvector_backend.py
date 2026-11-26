"""PostgreSQL + pgvector retrieval backend (optional).

Enabled when ``CBIR_SEARCH_BACKEND=pgvector`` and the database is PostgreSQL.
Each model version gets its own table so incompatible embedding spaces never
mix. pgvector's HNSW index supports up to 2,000 dimensions for ``vector``; for
ResNet50 (2,048 dims) the column uses ``halfvec`` which supports HNSW up to
4,000 dimensions.
"""
from __future__ import annotations

import re

import numpy as np
from django.conf import settings
from django.db import connection

from ai_engine.backends.numpy_index import Hit
from ai_engine.registry import ModelRegistry

_ready: set[str] = set()


def enabled() -> bool:
    return settings.CBIR["SEARCH_BACKEND"] == "pgvector" and connection.vendor == "postgresql"


def _table(version: str) -> str:
    if not re.fullmatch(r"[a-z0-9_]+", version):
        raise ValueError(f"Invalid model version for table name: {version}")
    return f"cbir_vec_{version}"


def _column_type(version: str) -> tuple[str, str]:
    dim = ModelRegistry.spec(version).embedding_dimension
    if dim <= 2000:
        return f"vector({dim})", "vector_cosine_ops"
    return f"halfvec({dim})", "halfvec_cosine_ops"


def ensure_table(version: str) -> None:
    if version in _ready:
        return
    table = _table(version)
    col_type, ops = _column_type(version)
    with connection.cursor() as cursor:
        cursor.execute("CREATE EXTENSION IF NOT EXISTS vector")
        cursor.execute(
            f"CREATE TABLE IF NOT EXISTS {table} ("
            f" image_id BIGINT PRIMARY KEY REFERENCES catalog_productimage(id) ON DELETE CASCADE,"
            f" embedding {col_type} NOT NULL)"
        )
        cursor.execute(f"CREATE INDEX IF NOT EXISTS {table}_hnsw ON {table} USING hnsw (embedding {ops})")
    _ready.add(version)


def _literal(vector: np.ndarray) -> str:
    return "[" + ",".join(f"{x:.7g}" for x in np.asarray(vector, dtype=np.float32)) + "]"


def upsert(version: str, items: list[tuple[int, np.ndarray]]) -> None:
    ensure_table(version)
    table = _table(version)
    cast = _column_type(version)[0]
    with connection.cursor() as cursor:
        for image_id, vector in items:
            cursor.execute(
                f"INSERT INTO {table} (image_id, embedding) VALUES (%s, %s::{cast}) "
                f"ON CONFLICT (image_id) DO UPDATE SET embedding = EXCLUDED.embedding",
                [image_id, _literal(vector)],
            )


def search(version: str, query: np.ndarray, top_k: int, allowed_images: set[int] | None) -> list[Hit]:
    ensure_table(version)
    table = _table(version)
    cast = _column_type(version)[0]
    literal = _literal(query)
    where, params = "", [literal]
    if allowed_images is not None:
        if not allowed_images:
            return []
        where = "WHERE image_id = ANY(%s)"
        params.append(list(allowed_images))
    params += [literal, top_k]
    sql = (f"SELECT image_id, 1 - (embedding <=> %s::{cast}) AS score FROM {table} {where} "
           f"ORDER BY embedding <=> %s::{cast} LIMIT %s")
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return [Hit(int(r[0]), float(r[1])) for r in cursor.fetchall()]
