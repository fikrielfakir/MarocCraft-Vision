"""Turn downloaded Wikimedia Commons photos into catalog rows (real photos instead of illustrations).

    python scripts/commons_to_catalog.py data/training/commons data/catalog_commons.csv
    # then, inside the API container (or apps/backend):
    python manage.py load_catalog /data/import/catalog_commons.csv --images /data/import/commons --index

Each product is clearly labelled as a reference photo: brand "Photo de référence (Wikimedia Commons)", author and
licence stored on the image and repeated in the description, and the price is an indicative demo value.
"""
from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

LABELS = {"poterie": "Poterie", "tapis": "Tapis", "luminaires": "Luminaire", "maroquinerie": "Maroquinerie",
          "vannerie": "Vannerie", "bijoux": "Bijou"}
DEMO_PRICE = {"poterie": 280, "tapis": 1800, "luminaires": 450, "maroquinerie": 390, "vannerie": 160, "bijoux": 520}
FIELDS = ["sku", "name", "category", "subcategory", "brand", "artisan", "region", "price_mad", "stock", "materials",
          "description", "images", "image_source", "image_license", "image_author"]


def clean_title(title: str) -> str:
    name = re.sub(r"\.(jpe?g|png|webp)$", "", title.removeprefix("File:"), flags=re.I)
    name = re.sub(r"[_]+", " ", name)
    name = re.sub(r"\b(IMG|DSC|DSCN|P\d{4,})[\s-]*\d*\b", "", name, flags=re.I)
    name = re.sub(r"\s*\(\d+\)\s*$|\s+\d{1,3}$", "", name)
    name = re.sub(r"\s{2,}", " ", name).strip(" -–,.")
    return name[:70] or "Sans titre"


def main(src: Path, out: Path) -> int:
    rows, seen = [], set()
    for class_dir in sorted(p for p in src.iterdir() if p.is_dir()):
        meta = class_dir / "commons_metadata.csv"
        if class_dir.name not in LABELS or not meta.exists():
            continue
        with meta.open(encoding="utf-8", newline="") as fh:
            for i, m in enumerate(csv.DictReader(fh), start=1):
                if m["file"] in seen or not (class_dir / m["file"]).exists():
                    continue
                seen.add(m["file"])
                cls = class_dir.name
                title = clean_title(m["title"])
                rows.append({
                    "sku": f"WMC-{cls[:3].upper()}-{len([r for r in rows if r['category'] == cls]) + 1:03d}",
                    "name": f"{LABELS[cls]} — {title}", "category": cls, "subcategory": "",
                    "brand": "Photo de référence (Wikimedia Commons)", "artisan": "", "region": "Maroc",
                    "price_mad": DEMO_PRICE[cls], "stock": 1, "materials": "",
                    "description": (f"Photo réelle de référence « {title} », auteur : {m['author']}, licence "
                                    f"{m['licence']} ({m['page']}). Prix indicatif de démonstration."),
                    "images": f"{cls}/{m['file']}", "image_source": m["page"], "image_license": m["licence"],
                    "image_author": m["author"][:80],
                })
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    counts = {c: sum(r["category"] == c for r in rows) for c in LABELS}
    print(f"{len(rows)} products -> {out}  {counts}")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
