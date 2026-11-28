"""Zero-shot cleaning of the scraped training photos with CLIP ViT-B/32 (open_clip, LAION-2B).

    cd apps/backend && .venv/Scripts/python ../../ai-research/training/clean_with_clip.py data/training/commons

Wikimedia categories are noisy (paintings, street scenes, a basketball team in "Baskets of Morocco"...). Each image
is scored against one text prompt per craft class and a few "noise" prompts. It is kept only when its own class is
the most likely craft AND more likely than every noise prompt. Rejected files are moved (never deleted) to
data/training/_rejected/<class>/ with the reason in rejected.csv, so the decision can be reviewed.
"""
from __future__ import annotations

import csv
import shutil
import sys
from pathlib import Path

import numpy as np
import open_clip
import torch
from PIL import Image

CLASSES = {
    "poterie": "a photo of Moroccan pottery: a ceramic vase, jar, tagine or decorated plate",
    "tapis": "a photo of a Moroccan rug or Berber carpet",
    "luminaires": "a photo of a Moroccan metal lantern or lamp",
    "maroquinerie": "a photo of Moroccan leather goods: a leather bag, pouf or babouche slippers",
    "vannerie": "a photo of a woven straw or palm basket",
    "bijoux": "a photo of Moroccan Berber jewellery: necklace, bracelet, earrings or fibula",
}
NOISE = ["a painting or drawing", "a group of people posing for a photo", "a street, building or city view",
         "a landscape or the sky", "a portrait of a person", "a map or a document"]


def main(src: Path) -> int:
    model, _, preprocess = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k")
    tokenizer = open_clip.get_tokenizer("ViT-B-32")
    model.eval()
    labels = list(CLASSES) + [f"noise:{n}" for n in NOISE]
    with torch.no_grad():
        text = model.encode_text(tokenizer(list(CLASSES.values()) + NOISE))
        text = text / text.norm(dim=-1, keepdim=True)

    rejected_root = src.parent / "_rejected"
    log_rows, kept, dropped = [], 0, 0
    for class_dir in sorted(p for p in src.iterdir() if p.is_dir() and p.name in CLASSES):
        files = [f for f in class_dir.iterdir() if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}]
        for f in files:
            try:
                image = preprocess(Image.open(f).convert("RGB")).unsqueeze(0)
            except Exception as exc:
                reason, probs = f"unreadable: {exc}", None
            else:
                with torch.no_grad():
                    feat = model.encode_image(image)
                    feat = feat / feat.norm(dim=-1, keepdim=True)
                    probs = (100 * feat @ text.T).softmax(dim=-1)[0].numpy()
                own = probs[list(CLASSES).index(class_dir.name)]
                best_class = list(CLASSES)[int(np.argmax(probs[: len(CLASSES)]))]
                best_noise = float(probs[len(CLASSES):].max())
                if best_class == class_dir.name and own > best_noise:
                    kept += 1
                    continue
                top = labels[int(np.argmax(probs))]
                reason = f"top={top} ({probs.max():.2f}), own={own:.2f}"
            target = rejected_root / class_dir.name
            target.mkdir(parents=True, exist_ok=True)
            shutil.move(str(f), target / f.name)
            log_rows.append([class_dir.name, f.name, reason])
            dropped += 1
        print(f"{class_dir.name}: kept {len([x for x in class_dir.iterdir() if x.suffix.lower() != '.csv'])}",
              flush=True)
    if log_rows:
        rejected_root.mkdir(parents=True, exist_ok=True)
        with (rejected_root / "rejected.csv").open("a", newline="", encoding="utf-8") as fh:
            csv.writer(fh).writerows(log_rows)
    print(f"kept {kept}, moved {dropped} to {rejected_root}")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
