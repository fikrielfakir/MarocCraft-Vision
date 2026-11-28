"""Fine-tune MobileNetV2 / ResNet50 on Moroccan craft photos for image retrieval.

    cd apps/backend
    .venv/Scripts/python ../../ai-research/training/finetune_cnn.py --arch mobilenet_v2
    .venv/Scripts/python ../../ai-research/training/finetune_cnn.py --arch resnet50

Data: every folder data/training/<source>/<class>/ holds images of one catalog category (class = category slug:
poterie, tapis, luminaires, maroquinerie, vannerie, bijoux). Sources used so far: Wikimedia Commons (free licences,
author + licence in commons_metadata.csv) and yassamina/Pottery__Dataset (Hugging Face). MORARTH-1K can be dropped
in as data/training/morarth/<class>/ once access is granted.

Method (metric learning, CPU friendly):
  backbone ImageNet (pooling avg) -> Dropout -> Dense(256) -> L2 norm = embedding used for search
  training head: cosine classifier (NormFace, scale 16) + label smoothing, so embeddings of one category cluster.
  phase 1: backbone frozen; phase 2: last blocks unfrozen with a small learning rate (BatchNorm kept frozen).
Split: stratified 70 / 15 / 15 per class (seeded). Evaluation: test images are queries, train+val images the
gallery; category-level P@1, P@5, P@10, mAP@10 for the fine-tuned embedding vs the ImageNet baseline embedding.

Outputs: apps/backend/var/models/<version>.keras (+ .json) and ai-research/reports/finetune_v1.{json,md}.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "apps" / "backend"))
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

from ai_engine.preprocessing import load_image, pad_to_square  # noqa: E402

ARCHS = {
    "mobilenet_v2": {"app": "MobileNetV2", "module": "mobilenet_v2", "version": "mobilenet_v2_ft_v1", "unfreeze": 30},
    "resnet50": {"app": "ResNet50", "module": "resnet50", "version": "resnet50_ft_v1", "unfreeze": 33},  # conv5 block
}
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
LOAD_SIZE, INPUT_SIZE, EMBED_DIM = 256, 224, 256


def collect(data_dir: Path) -> list[tuple[Path, str]]:
    items, seen = [], set()
    for source in sorted(p for p in data_dir.iterdir() if p.is_dir()):
        for class_dir in sorted(p for p in source.iterdir() if p.is_dir()):
            for f in sorted(class_dir.iterdir()):
                key = f.name.lower()
                if f.suffix.lower() in EXTENSIONS and key not in seen:  # same Commons file in two categories
                    seen.add(key)
                    items.append((f, class_dir.name))
    return items


def load_array(path: Path) -> np.ndarray | None:
    try:
        image = pad_to_square(load_image(path))
    except Exception:
        return None
    return np.asarray(image.resize((LOAD_SIZE, LOAD_SIZE)), dtype=np.uint8)


def split(items, seed: int):
    rng = random.Random(seed)
    by_class: dict[str, list] = {}
    for item in items:
        by_class.setdefault(item[1], []).append(item)
    train, val, test = [], [], []
    for rows in by_class.values():
        rng.shuffle(rows)
        n = len(rows)
        n_test, n_val = max(2, round(n * 0.15)), max(2, round(n * 0.15))
        test += rows[:n_test]
        val += rows[n_test:n_test + n_val]
        train += rows[n_test + n_val:]
    return train, val, test


def retrieval_metrics(query: np.ndarray, q_labels, gallery: np.ndarray, g_labels, ks=(1, 5, 10)) -> dict:
    sims = query @ gallery.T
    order = np.argsort(-sims, axis=1)
    g_labels = np.asarray(g_labels)
    out = {}
    hits = g_labels[order] == np.asarray(q_labels)[:, None]
    for k in ks:
        out[f"p@{k}"] = float(hits[:, :k].mean())
    ap = []
    for row in hits[:, :10]:
        precisions = [row[: i + 1].mean() for i in range(10) if row[i]]
        ap.append(np.mean(precisions) if precisions else 0.0)
    out["map@10"] = float(np.mean(ap))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--arch", choices=ARCHS, required=True)
    parser.add_argument("--data", type=Path, default=ROOT / "data" / "training")
    parser.add_argument("--out", type=Path, default=ROOT / "apps" / "backend" / "var" / "models")
    parser.add_argument("--epochs-head", type=int, default=15)
    parser.add_argument("--epochs-fine", type=int, default=8)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--head", choices=["backbone", "proj256"], default="backbone",
                        help="backbone: embedding = fine-tuned pooled features (starts from the ImageNet baseline); "
                             "proj256: extra 256-d projection learned from scratch")
    parser.add_argument("--no-save", action="store_true", help="evaluate only (used for the multi-split study)")
    args = parser.parse_args()

    import tensorflow as tf
    import keras
    from keras import layers

    cfg = ARCHS[args.arch]
    random.seed(args.seed); np.random.seed(args.seed); tf.random.set_seed(args.seed)

    items = collect(args.data)
    classes = sorted({c for _, c in items})
    print(f"{len(items)} images, classes: {dict(Counter(c for _, c in items))}", flush=True)
    train, val, test = split(items, args.seed)

    def arrays(rows):
        xs, ys = [], []
        for path, label in rows:
            arr = load_array(path)
            if arr is not None:
                xs.append(arr); ys.append(classes.index(label))
        return np.stack(xs), np.asarray(ys)

    t0 = time.time()
    (x_train, y_train), (x_val, y_val), (x_test, y_test) = arrays(train), arrays(val), arrays(test)
    print(f"loaded train {len(x_train)} / val {len(x_val)} / test {len(x_test)} in {time.time() - t0:.0f}s", flush=True)

    preprocess = getattr(keras.applications, cfg["module"]).preprocess_input
    augment = keras.Sequential([
        layers.RandomCrop(INPUT_SIZE, INPUT_SIZE), layers.RandomFlip("horizontal"), layers.RandomRotation(0.06),
        layers.RandomZoom((-0.15, 0.1)), layers.RandomBrightness(0.25), layers.RandomContrast(0.25),
    ])
    center = layers.CenterCrop(INPUT_SIZE, INPUT_SIZE)

    def dataset(x, y, training):
        ds = tf.data.Dataset.from_tensor_slices((x, y))
        if training:
            ds = ds.shuffle(len(x), seed=args.seed)
        ds = ds.batch(args.batch)
        crop = (lambda a: augment(tf.cast(a, tf.float32), training=True)) if training else \
            (lambda a: center(tf.cast(a, tf.float32)))
        return ds.map(lambda a, b: (preprocess(crop(a)), b), num_parallel_calls=tf.data.AUTOTUNE).prefetch(2)

    backbone = getattr(keras.applications, cfg["app"])(include_top=False, weights="imagenet", pooling="avg",
                                                        input_shape=(INPUT_SIZE, INPUT_SIZE, 3))
    inputs = keras.Input((INPUT_SIZE, INPUT_SIZE, 3))
    features = backbone(inputs, training=False)  # BatchNorm stays in inference mode, also when unfrozen
    if args.head == "proj256":
        x = layers.Dropout(0.2)(features)
        x = layers.Dense(EMBED_DIM, use_bias=False, name="projection")(x)
    else:
        x = features
    embedding = layers.UnitNormalization(name="embedding")(x)
    embed_dim = int(embedding.shape[-1])
    embed_model = keras.Model(inputs, embedding, name=cfg["version"])

    class CosineClassifier(layers.Layer):
        def __init__(self, n, scale=16.0, **kw):
            super().__init__(**kw); self.n, self.scale = n, scale

        def build(self, shape):
            self.w = self.add_weight(shape=(shape[-1], self.n), initializer="glorot_uniform", name="w")

        def call(self, e):
            return self.scale * keras.ops.matmul(e, keras.ops.normalize(self.w, axis=0))

    logits = CosineClassifier(len(classes))(layers.Dropout(0.3)(embedding))
    model = keras.Model(inputs, logits)
    counts = Counter(y_train.tolist())
    class_weight = {i: len(y_train) / (len(classes) * counts[i]) for i in range(len(classes))}
    loss = keras.losses.CategoricalCrossentropy(from_logits=True, label_smoothing=0.1)

    def onehot(ds):
        return ds.map(lambda a, b: (a, tf.one_hot(b, len(classes))))

    train_ds, val_ds = onehot(dataset(x_train, y_train, True)), onehot(dataset(x_val, y_val, False))
    stop = keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True)

    backbone.trainable = False
    model.compile(optimizer=keras.optimizers.Adam(1e-3), loss=loss, metrics=["accuracy"])
    print("phase 1: head", flush=True)
    h1 = model.fit(train_ds, validation_data=val_ds, epochs=args.epochs_head, class_weight=class_weight,
                   callbacks=[stop], verbose=2)

    backbone.trainable = True
    for layer in backbone.layers[:-cfg["unfreeze"]]:
        layer.trainable = False
    for layer in backbone.layers:
        if isinstance(layer, layers.BatchNormalization):
            layer.trainable = False
    model.compile(optimizer=keras.optimizers.Adam(3e-5), loss=loss, metrics=["accuracy"])
    print(f"phase 2: last {cfg['unfreeze']} backbone layers", flush=True)
    h2 = model.fit(train_ds, validation_data=val_ds, epochs=args.epochs_fine, class_weight=class_weight,
                   callbacks=[stop], verbose=2)

    # --- evaluation: retrieval by category, fine-tuned vs ImageNet baseline -------------------------------
    def embed(fn, x):
        out = []
        for i in range(0, len(x), 64):
            batch = preprocess(center(tf.cast(x[i:i + 64], tf.float32)))
            out.append(np.asarray(fn(batch, training=False)))
        e = np.concatenate(out).astype(np.float32)
        return e / np.linalg.norm(e, axis=1, keepdims=True)

    gallery_x, gallery_y = np.concatenate([x_train, x_val]), np.concatenate([y_train, y_val])
    baseline = getattr(keras.applications, cfg["app"])(include_top=False, weights="imagenet", pooling="avg",
                                                        input_shape=(INPUT_SIZE, INPUT_SIZE, 3))
    metrics = {
        "imagenet": retrieval_metrics(embed(baseline, x_test), y_test, embed(baseline, gallery_x), gallery_y),
        "finetuned": retrieval_metrics(embed(embed_model, x_test), y_test, embed(embed_model, gallery_x), gallery_y),
    }
    test_acc = float(np.mean(np.argmax(model.predict(dataset(x_test, y_test, False), verbose=0), 1) == y_test))
    print(json.dumps(metrics, indent=1), f"classification test accuracy {test_acc:.3f}", flush=True)

    if args.no_save:
        print("RESULT", json.dumps({"seed": args.seed, "head": args.head, "arch": args.arch, **metrics}), flush=True)
        return 0
    args.out.mkdir(parents=True, exist_ok=True)
    weights = args.out / f"{cfg['version']}.keras"
    embed_model.save(weights)
    info = {
        "version": cfg["version"], "arch": args.arch, "embedding_dimension": embed_dim, "head": args.head, "classes": classes,
        "images": {"train": int(len(x_train)), "val": int(len(x_val)), "test": int(len(x_test))},
        "per_class": dict(Counter(c for _, c in items)), "epochs": {"head": len(h1.history["loss"]),
                                                                  "fine": len(h2.history["loss"])},
        "val_accuracy": float(max(h2.history.get("val_accuracy", [0]) + h1.history.get("val_accuracy", [0]))),
        "test_classification_accuracy": test_acc, "retrieval_test": metrics, "seed": args.seed,
        "sources": sorted({p.parent.parent.name for p, _ in items}), "trained_at": time.strftime("%Y-%m-%d %H:%M"),
    }
    (args.out / f"{cfg['version']}.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
    write_report(info)
    print(f"saved {weights} ({weights.stat().st_size / 1e6:.1f} MB)", flush=True)
    return 0


def write_report(info: dict) -> None:
    reports = ROOT / "ai-research" / "reports"
    reports.mkdir(parents=True, exist_ok=True)
    path = reports / "finetune_v1.json"
    runs = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    runs[info["version"]] = info
    path.write_text(json.dumps(runs, indent=2), encoding="utf-8")
    lines = ["# Fine-tuning sur photos d'artisanat marocain — `finetune_v1`", "",
             "Généré par `ai-research/training/finetune_cnn.py`. Requêtes = images de test (15 % par catégorie, "
             "jamais vues à l'entraînement) ; galerie = images d'entraînement + validation ; pertinent = même "
             "catégorie.", "",
             "| Modèle | Embedding | P@1 | P@5 | P@10 | mAP@10 | Classif. test |", "|---|---|---|---|---|---|---|"]
    for version, run in runs.items():
        for kind in ("imagenet", "finetuned"):
            m = run["retrieval_test"][kind]
            label = f"{run['arch']} ImageNet (base)" if kind == "imagenet" else f"**{version}**"
            dim = "—" if kind == "imagenet" else str(run["embedding_dimension"])
            acc = f"{run['test_classification_accuracy']:.3f}" if kind == "finetuned" else "—"
            lines.append(f"| {label} | {dim} | {m['p@1']:.3f} | {m['p@5']:.3f} | {m['p@10']:.3f} | {m['map@10']:.3f} | {acc} |")
    first = next(iter(runs.values()))
    lines += ["", f"Images par catégorie : {first['per_class']} — sources : {', '.join(first['sources'])}.",
              f"Découpage : {first['images']} (graine {first['seed']}).", ""]
    (reports / "finetune_v1.md").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
