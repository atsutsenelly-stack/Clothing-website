"""Build backend/data/catalog.json from the legacy Nellora site — no invented data.

Sources (both from the original project):
  * legacy/backend-express/products.js  → product ID, name, category, price (the trusted catalogue)
  * legacy/{women,men,kids}.html         → the image used for each product card, in page order

Every product's name and price must match between the two sources or the script aborts.

Usage:  python scripts/extract_legacy_catalog.py
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LEGACY = ROOT / "legacy"
OUT = Path(__file__).resolve().parents[1] / "data" / "catalog.json"

# Department and sub-category names shown on the legacy site's section headings.
CATEGORY_MAP = {
    ("women", "basic-tops"): ("women-basic-tops", "Basic Tops"),
    ("women", "dress"): ("women-dresses", "Dresses"),
    ("women", "african-prints"): ("women-african-prints", "African Prints"),
    ("men", "suit"): ("men-suits", "Suits"),
    ("men", "trousers"): ("men-trousers", "Trousers"),
    ("men", "2piece"): ("men-two-piece", "Two-Piece Sets"),
    ("kids", "girls"): ("kids-girls", "Girls"),
    ("kids", "boys"): ("kids-boys", "Boys"),
}
LEGACY_SIZES = ["S", "M", "L", "XL", "XXL"]  # the sizes offered by the legacy site (script.js)
# Corrections confirmed by the store owner (3 Dec 2026). Everything else is copied from the legacy site.
KIDS_SIZES = ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-12Y"]  # kids' items were listed with adult sizes
NAME_FIXES = {"kids-017": "Kids two piece"}  # legacy name: "kids two piecw"


def parse_products_js() -> list[dict]:
    text = (LEGACY / "backend-express" / "products.js").read_text(encoding="utf-8")
    rows = re.findall(
        r'\{\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*category:\s*"([^"]+)",\s*priceGHS:\s*(\d+(?:\.\d+)?)\s*\}', text
    )
    return [{"sku": i, "name": n, "legacy_category": c, "price_ghs": float(p)} for i, n, c, p in rows]


def _clean(fragment: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def parse_page(page: str) -> list[dict]:
    """Return [{image, name, price}] for each product card, in document order.

    Robust to the legacy markup errors (a nested card around women-011 and a broken
    <h3> on one men's card) because it walks img → name → price triples.
    """
    text = (LEGACY / f"{page}.html").read_text(encoding="utf-8")
    pattern = re.compile(
        r'<img src="(?:\.\./)?(assets/[^"]+)"[^>]*>\s*'
        r'<h3 class="name">(.*?)<div class="dollar">\s*<h4 class="price">(.*?)</h4>',
        re.DOTALL,
    )
    cards = []
    for img, name_frag, price_frag in pattern.findall(text):
        price = float(re.sub(r"[^0-9.]", "", _clean(price_frag)))
        cards.append({"image": img, "name": _clean(name_frag), "price_ghs": price})
    return cards


def main() -> int:
    products = parse_products_js()
    if len(products) != 84:
        print(f"Expected 84 products in products.js, found {len(products)}", file=sys.stderr)
        return 1

    out, problems = [], []
    for page in ("women", "men", "kids"):
        cards = parse_page(page)
        expected = [p for p in products if p["sku"].startswith(page + "-")]
        if len(cards) != len(expected):
            problems.append(f"{page}.html has {len(cards)} cards but products.js lists {len(expected)}")
            continue
        for prod, card in zip(expected, cards, strict=True):
            if prod["name"].strip().lower() != card["name"].strip().lower():
                problems.append(f"{prod['sku']}: name mismatch {prod['name']!r} vs page {card['name']!r}")
            if prod["price_ghs"] != card["price_ghs"]:
                problems.append(f"{prod['sku']}: price mismatch {prod['price_ghs']} vs page {card['price_ghs']}")
            if not (ROOT / card["image"]).is_file():
                problems.append(f"{prod['sku']}: image not found {card['image']}")
            cat_slug, cat_name = CATEGORY_MAP[(page, prod["legacy_category"])]
            out.append(
                {
                    "sku": prod["sku"],
                    "name": NAME_FIXES.get(prod["sku"], prod["name"]),
                    "department": page,
                    "category_slug": cat_slug,
                    "category_name": cat_name,
                    "price_ghs": prod["price_ghs"],
                    "image": card["image"],
                    "sizes": KIDS_SIZES if page == "kids" else LEGACY_SIZES,
                }
            )

    if problems:
        print("Catalogue extraction failed:\n  " + "\n  ".join(problems), file=sys.stderr)
        return 1

    shared: dict[str, list[str]] = {}
    for p in out:
        shared.setdefault(p["image"], []).append(p["sku"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"source": "legacy NellyShop site", "products": out}, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")
    print(f"Wrote {len(out)} products to {OUT}")
    for img, skus in shared.items():
        if len(skus) > 1:
            print(f"  note: {', '.join(skus)} share the image {img}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
