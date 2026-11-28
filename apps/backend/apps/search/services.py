"""Pipeline B — visual search orchestration.

1. validate + decode the uploaded image
2. extract and L2-normalise the query vector (selected model only)
3. retrieve nearest catalog *images* among products allowed by the filters
4. group images by product, keep each product's best score
5. threshold, rank, persist the query log and return product records
"""
from __future__ import annotations

import time
from collections import defaultdict
from dataclasses import dataclass

import numpy as np
from django.conf import settings
from PIL import Image

from ai_engine.errors import ImageTooLarge
from ai_engine.preprocessing import load_image
from ai_engine.registry import ModelRegistry
from apps.catalog.filters import ProductFilter
from apps.catalog.models import Category, Product, ProductImage
from apps.catalog.views import published_products
from apps.embeddings.models import ImageEmbedding
from apps.embeddings.services import VectorStore, get_or_create_model

from .models import SearchQuery, SearchResult

CANDIDATE_MULTIPLIER = 4


@dataclass
class RankedProduct:
    product: Product
    score: float | None
    matched_image_id: int | None


def filtered_products(filters: dict):
    qs = published_products()
    clean = {k: v for k, v in (filters or {}).items() if v not in (None, "", [])}
    if clean:
        qs = ProductFilter(data=clean, queryset=qs).qs
    text = (filters or {}).get("q")
    if text:
        from django.db.models import Q

        qs = qs.filter(Q(name__icontains=text) | Q(description__icontains=text) | Q(category__name__icontains=text)
                       | Q(subcategory__icontains=text) | Q(brand__icontains=text)
                       | Q(materials__icontains=text) | Q(artisan__name__icontains=text))
    return qs


def rank_products(model_version: str, query: np.ndarray, top_k: int, filters: dict | None = None,
                  exclude_product: int | None = None, min_similarity: float | None = None) -> list[RankedProduct]:
    products_qs = filtered_products(filters or {})
    if exclude_product:
        products_qs = products_qs.exclude(pk=exclude_product)
    allowed = set(ProductImage.objects.filter(product__in=products_qs.values("pk")).values_list("pk", flat=True))
    hits, image_to_product = VectorStore.search(model_version, query, top_k * CANDIDATE_MULTIPLIER, allowed)

    best: dict[int, tuple[float, int]] = {}
    for hit in hits:
        product_id = image_to_product.get(hit.key)
        if product_id is None:
            continue
        if product_id not in best or hit.score > best[product_id][0]:
            best[product_id] = (hit.score, hit.key)

    if min_similarity is None:
        threshold = settings.CBIR.get("MIN_SIMILARITY_BY_MODEL", {}).get(model_version, settings.CBIR["MIN_SIMILARITY"])
    else:
        threshold = min_similarity
    ordered = sorted(((pid, s, img) for pid, (s, img) in best.items() if s >= threshold), key=lambda t: -t[1])[:top_k]
    products = products_qs.in_bulk([pid for pid, _, _ in ordered])
    return [RankedProduct(products[pid], score, img) for pid, score, img in ordered if pid in products]


def _dominant_colors(image: Image.Image, n: int = 4) -> list[str]:
    small = image.copy()
    small.thumbnail((96, 96))
    quantized = small.quantize(colors=n + 2, method=Image.Quantize.MEDIANCUT)
    palette = quantized.getpalette()
    counts = sorted(quantized.getcolors() or [], reverse=True)
    colours = []
    for _, idx in counts:
        r, g, b = palette[idx * 3: idx * 3 + 3]
        if min(r, g, b) > 232:  # skip white background
            continue
        colours.append(f"#{r:02X}{g:02X}{b:02X}")
        if len(colours) == n:
            break
    return colours


def _predict_category(ranked: list[RankedProduct], k: int = 5) -> dict | None:
    """Similarity-weighted vote of the k nearest products' categories."""
    votes: dict[int, float] = defaultdict(float)
    for item in ranked[:k]:
        votes[item.product.category_id] += max(item.score, 0.0)
    if not votes:
        return None
    total = sum(votes.values()) or 1.0
    category_id, weight = max(votes.items(), key=lambda kv: kv[1])
    category = Category.objects.get(pk=category_id)
    return {"id": category.pk, "name": category.name, "slug": category.slug, "confidence": round(weight / total, 3)}


REASON_NO_RELEVANT = "no_relevant_result"
REASON_EMPTY_CATALOG = "empty_catalog"
NEAREST_COUNT = 6


def _text_search(query_text: str, top_k: int, filters: dict, user, started: float) -> dict:
    products = list(filtered_products({**filters, "q": query_text})[:top_k])
    latency_ms = int((time.perf_counter() - started) * 1000)
    log = SearchQuery.objects.create(
        user=user if user and user.is_authenticated else None, kind=SearchQuery.Kind.TEXT,
        query_text=query_text[:200], filters=filters, top_k=top_k, returned_count=len(products), latency_ms=latency_ms,
    )
    ranked = [RankedProduct(p, None, None) for p in products]
    return {"query": log, "model": None, "mode": "text", "ranked": ranked, "analysis": None, "inference_ms": 0,
            "latency_ms": latency_ms, "reason": None if ranked else REASON_NO_RELEVANT}


def visual_search(uploaded_file, model_version: str | None = None, top_k: int | None = None, filters: dict | None = None,
                  user=None, query_text: str = "") -> dict:
    """Visual, text-only or combined search. Returns ranked products and a `reason` when the list is empty."""
    started = time.perf_counter()
    top_k = top_k or settings.CBIR["DEFAULT_TOP_K"]
    filters = {k: v for k, v in (filters or {}).items() if k != "q"}
    if uploaded_file is None:
        return _text_search(query_text, top_k, filters, user, started)
    if query_text:
        filters["q"] = query_text

    model_version = model_version or settings.CBIR["DEFAULT_MODEL"]
    max_bytes = settings.CBIR["MAX_UPLOAD_MB"] * 1024 * 1024
    if uploaded_file.size > max_bytes:
        raise ImageTooLarge(f"L'image dépasse la taille maximale autorisée ({settings.CBIR['MAX_UPLOAD_MB']} Mo).")

    image = load_image(uploaded_file.read(), settings.CBIR["MAX_IMAGE_PIXELS"])
    model = get_or_create_model(model_version)
    if not ImageEmbedding.objects.filter(model=model).exists():
        # Nothing indexed yet for this model: a normal, empty answer (cahier EF-B19), not a server error.
        return {"query": None, "model": model, "mode": "hybrid" if query_text else "visual", "ranked": [],
                "analysis": None, "inference_ms": 0, "latency_ms": int((time.perf_counter() - started) * 1000),
                "reason": REASON_EMPTY_CATALOG}
    extractor = ModelRegistry.get(model_version)

    t0 = time.perf_counter()
    query_vector = extractor.extract(image)
    inference_ms = int((time.perf_counter() - t0) * 1000)

    ranked = rank_products(model_version, query_vector, top_k, filters)
    # Like Google Lens, never answer with a blank page: when nothing passes the similarity threshold, also return
    # the closest products (clearly flagged as "nearest", not as matches).
    nearest = [] if ranked else rank_products(model_version, query_vector, NEAREST_COUNT, filters, min_similarity=-1.0)
    prediction = _predict_category(ranked)
    latency_ms = int((time.perf_counter() - started) * 1000)

    log = SearchQuery.objects.create(
        user=user if user and user.is_authenticated else None,
        kind=SearchQuery.Kind.HYBRID if query_text else SearchQuery.Kind.VISUAL,
        model=model, query_text=query_text[:200], filters=filters or {}, top_k=top_k,
        returned_count=len(ranked), inference_ms=inference_ms, latency_ms=latency_ms,
        predicted_category_id=prediction["id"] if prediction else None,
    )
    SearchResult.objects.bulk_create(
        [SearchResult(query=log, product=r.product, rank=i, score=r.score) for i, r in enumerate(ranked, start=1)]
    )
    return {
        "query": log,
        "model": model,
        "mode": "hybrid" if query_text else "visual",
        "ranked": ranked,
        "analysis": {"predicted_category": prediction, "dominant_colors": _dominant_colors(image)},
        "inference_ms": inference_ms,
        "latency_ms": latency_ms,
        "reason": None if ranked else REASON_NO_RELEVANT,
        "nearest": nearest,
    }


def similar_products(product: Product, model_version: str, top_k: int = 6) -> list[tuple[Product, float]]:
    image = product.primary_image
    if image is None:
        return []
    embedding = ImageEmbedding.objects.filter(image=image, model__version=model_version).first()
    if embedding is None:
        return []
    ranked = rank_products(model_version, embedding.as_array(), top_k, exclude_product=product.pk, min_similarity=0.0)
    return [(r.product, r.score) for r in ranked]
