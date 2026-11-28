"""Pick which Wikimedia photos are good *catalog* entries: one craft object, not a scene.

    cd apps/backend && .venv/Scripts/python ../../ai-research/training/catalog_object_filter.py \
        ../../data/catalog_commons.csv ../../data/training/commons ../../data/catalog_commons_scenes.txt

Training keeps scenes (they still teach what pottery or a rug looks like), but a shopper photographing a vase
expects vases back, not a potter at his wheel. CLIP ViT-B/32 compares "object" prompts with "scene" prompts;
SKUs whose photo is mostly a scene are written to the output file, one per line, to be archived in the catalog
(status "archived": hidden from search, kept in the database, reversible).
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

import open_clip
import torch
from PIL import Image

OBJECT = ["a product photo of a single handmade object", "a close-up photo of a decorated object",
          "a photo of a handicraft item on display in a museum", "a photo of a rug laid flat"]
SCENE = ["a craftsman working in a workshop", "people in a market or a street", "a shop or stall full of goods",
         "the interior of a building or a courtyard", "a person posing or wearing jewellery", "a landscape"]


def main(csv_path: Path, images: Path, out: Path) -> int:
    model, _, preprocess = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k")
    tokenizer = open_clip.get_tokenizer("ViT-B-32")
    model.eval()
    with torch.no_grad():
        text = model.encode_text(tokenizer(OBJECT + SCENE))
        text = text / text.norm(dim=-1, keepdim=True)
    rows = list(csv.DictReader(csv_path.open(encoding="utf-8")))
    scenes, kept = [], {}
    for row in rows:
        with torch.no_grad():
            feat = model.encode_image(preprocess(Image.open(images / row["images"]).convert("RGB")).unsqueeze(0))
            feat = feat / feat.norm(dim=-1, keepdim=True)
            probs = (100 * feat @ text.T).softmax(dim=-1)[0]
        if probs[: len(OBJECT)].sum() < 0.5:
            scenes.append(row["sku"])
        else:
            kept[row["category"]] = kept.get(row["category"], 0) + 1
    out.write_text("\n".join(scenes) + "\n", encoding="utf-8")
    print(f"objects kept per category: {kept}; scenes to archive: {len(scenes)} -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])))
