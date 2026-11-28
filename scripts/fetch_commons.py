"""Find and download openly licensed photos from Wikimedia Commons, with author + licence.

Run it yourself (it downloads files):

    python scripts/fetch_commons.py --list "Moroccan pottery"              # find real category names
    python scripts/fetch_commons.py --category "Pottery in Morocco" --limit 60 --out data/commons/poterie

Only files whose licence is CC0 / Public domain / CC BY / CC BY-SA are kept. Every download is recorded in
<out>/commons_metadata.csv (file, title, author, licence, licence URL, page URL) — copy those lines into
data/catalog.csv (image_source / image_license / image_author) and data/SOURCES.md.

Uses only the public MediaWiki API (no key). Be polite: a short pause between requests and a descriptive
User-Agent, as Wikimedia requires.
"""
from __future__ import annotations

import argparse
import csv
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "MarocCraftVision-student-project/1.0 (educational CBIR dataset builder)"
WIDTH = 500  # standard thumbnail width (cached by Wikimedia); enough for 224 px training
FREE = re.compile(r"^(cc0|public domain|pd|cc[- ]by(-sa)?([- ]\d(\.\d)?)?)", re.I)


def fetch(url: str, timeout: int = 60, tries: int = 6) -> bytes:
    """GET with polite retries: honours Retry-After on HTTP 429/503 (Wikimedia rate limits)."""
    for attempt in range(tries):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 503) or attempt == tries - 1:
                raise
            wait = int(exc.headers.get("Retry-After") or 0) or min(120, 10 * 2 ** attempt)
            print(f"    rate limited ({exc.code}), waiting {wait}s", flush=True)
            time.sleep(wait)
    raise RuntimeError("unreachable")


def api(params: dict) -> dict:
    query = urllib.parse.urlencode({**params, "format": "json"})
    return json.loads(fetch(f"{API}?{query}", timeout=30))


def strip_html(value: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", value or "")).strip()


def list_categories(term: str) -> None:
    data = api({"action": "query", "list": "search", "srsearch": term, "srnamespace": 14, "srlimit": 30})
    for hit in data["query"]["search"]:
        print(hit["title"].removeprefix("Category:"))


def subcategories(category: str) -> list[str]:
    data = api({"action": "query", "list": "categorymembers", "cmtitle": f"Category:{category}", "cmtype": "subcat",
                "cmlimit": 50})
    return [m["title"].removeprefix("Category:") for m in data.get("query", {}).get("categorymembers", [])]


def category_files(category: str, limit: int, depth: int = 0):
    """Files of the category, then of its subcategories (down to ``depth`` levels)."""
    found = 0
    for item in _direct_files(category, limit):
        yield item
        found += 1
    if depth > 0 and found < limit:
        for sub in subcategories(category):
            for item in category_files(sub, limit - found, depth - 1):
                yield item
                found += 1
                if found >= limit:
                    return


def _direct_files(category: str, limit: int):
    params = {"action": "query", "generator": "categorymembers", "gcmtitle": f"Category:{category}",
              "gcmtype": "file", "gcmlimit": 50, "prop": "imageinfo",
              "iiprop": "url|extmetadata|mime|size", "iiurlwidth": WIDTH}
    found = 0
    while True:
        data = api(params)
        for page in data.get("query", {}).get("pages", {}).values():
            info = (page.get("imageinfo") or [{}])[0]
            if info.get("mime") not in {"image/jpeg", "image/png", "image/webp"}:
                continue
            meta = info.get("extmetadata", {})
            licence = strip_html(meta.get("LicenseShortName", {}).get("value", ""))
            if not FREE.match(licence):
                continue
            yield {
                "title": page["title"], "url": info.get("thumburl") or info.get("url"),
                "page": info.get("descriptionurl", ""), "licence": licence,
                "licence_url": meta.get("LicenseUrl", {}).get("value", ""),
                "author": strip_html(meta.get("Artist", {}).get("value", "")) or "inconnu",
            }
            found += 1
            if found >= limit:
                return
        if "continue" not in data:
            return
        params.update(data["continue"])
        time.sleep(0.5)


def download(category: str, limit: int, out: Path, depth: int = 0) -> None:
    out.mkdir(parents=True, exist_ok=True)
    meta_path = out / "commons_metadata.csv"
    new_file = not meta_path.exists()
    with meta_path.open("a", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        if new_file:
            writer.writerow(["file", "title", "author", "licence", "licence_url", "page"])
        for i, item in enumerate(category_files(category, limit, depth), start=1):
            name = re.sub(r"[^\w.-]+", "_", item["title"].removeprefix("File:"))[:120]
            if not name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                name += ".jpg"
            target = out / name
            if not target.exists():
                try:
                    target.write_bytes(fetch(item["url"]))
                except Exception as exc:  # one bad file must not stop the category
                    print(f"    skip {name}: {exc}")
                    continue
                time.sleep(1.5)
            writer.writerow([name, item["title"], item["author"], item["licence"], item["licence_url"], item["page"]])
            print(f"{i:3d}  {name}  [{item['licence']}]  {item['author']}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--list", metavar="TERM", help="search category names")
    parser.add_argument("--category", help="exact category name (without 'Category:')")
    parser.add_argument("--limit", type=int, default=50)
    parser.add_argument("--depth", type=int, default=0, help="also read subcategories (1 = one level down)")
    parser.add_argument("--out", type=Path, default=Path("data/commons"))
    args = parser.parse_args()
    if args.list:
        list_categories(args.list)
    elif args.category:
        download(args.category, args.limit, args.out, args.depth)
    else:
        parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
