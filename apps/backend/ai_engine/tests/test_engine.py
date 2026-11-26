import io

import numpy as np
import pytest
from PIL import Image

from ai_engine import metrics
from ai_engine.augment import PERTURBATIONS, perturb
from ai_engine.backends.numpy_index import NumpyIndex
from ai_engine.errors import InvalidImage, UnsupportedFormat
from ai_engine.extractors.color_histogram import ColorHistogramExtractor
from ai_engine.preprocessing import l2_normalize, load_image
from ai_engine.registry import MODEL_SPECS, ModelRegistry


def _encoded(color=(10, 40, 160), size=(64, 48), mode="RGB", fmt="PNG") -> bytes:
    buf = io.BytesIO()
    Image.new(mode, size, color).save(buf, fmt)
    return buf.getvalue()


def test_load_image_flattens_alpha_and_validates():
    im = load_image(_encoded((0, 0, 0, 0), mode="RGBA"))
    assert im.mode == "RGB" and im.getpixel((0, 0)) == (255, 255, 255)
    with pytest.raises(InvalidImage):
        load_image(b"not an image")
    with pytest.raises(UnsupportedFormat):
        load_image(_encoded(fmt="GIF", mode="P", color=1))


def test_color_hist_embedding_is_unit_norm_and_discriminative():
    ext = ColorHistogramExtractor()
    blue, blue2, red = (load_image(_encoded(c)) for c in [(20, 40, 170), (25, 45, 160), (180, 30, 30)])
    vb, vb2, vr = ext.extract_batch([blue, blue2, red])
    assert vb.shape == (ext.embedding_dimension,) == (MODEL_SPECS["color_hist_v1"].embedding_dimension,)
    assert np.isclose(np.linalg.norm(vb), 1.0, atol=1e-5)
    assert vb @ vb2 > vb @ vr


def test_numpy_index_ranks_by_cosine_and_filters():
    vectors = l2_normalize(np.array([[1, 0], [0.9, 0.1], [0, 1]], dtype=np.float32))
    index = NumpyIndex([10, 11, 12], vectors)
    hits = index.search(np.array([1, 0], np.float32), top_k=2)
    assert [h.key for h in hits] == [10, 11]
    assert [h.key for h in index.search(np.array([1, 0], np.float32), 5, allowed={12})] == [12]


def test_metrics():
    ranked = [3, 1, 7, 2]
    assert metrics.precision_at_k(ranked, {1, 2}, 2) == 0.5
    assert metrics.recall_at_k(ranked, {1, 2}, 4) == 1.0
    assert metrics.reciprocal_rank(ranked, {7}) == pytest.approx(1 / 3)
    assert metrics.ndcg_at_k([1, 2], {1: 2, 2: 1}, 2) == pytest.approx(1.0)


@pytest.mark.parametrize("name", list(PERTURBATIONS))
def test_perturbations_are_deterministic(name):
    im = Image.new("RGB", (120, 90), (30, 60, 200))
    a, b = perturb(im, name, seed=1), perturb(im, name, seed=1)
    assert a.tobytes() == b.tobytes()


@pytest.mark.cnn
@pytest.mark.parametrize("version", ["mobilenet_v2_v1", "resnet50_v1"])
def test_cnn_extractors_shape_and_norm(version):
    pytest.importorskip("tensorflow")
    ext = ModelRegistry.get(version)
    vec = ext.extract(Image.new("RGB", (300, 200), (200, 120, 40)))
    assert vec.shape == (MODEL_SPECS[version].embedding_dimension,)
    assert np.isclose(np.linalg.norm(vec), 1.0, atol=1e-4)
