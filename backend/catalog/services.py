"""Catalog snapshot in the frontend's JSON shapes, cached until any catalog row changes.

``snapshot()`` returns ``{"brands", "categories", "concerns", "ingredients", "products", "curatedComparisons",
"details", "etag"}``. ``details`` are ``ProductDetail`` dicts (``frontend/src/data/repositories/products.ts``) in
catalog order — the input every rule in ``domain`` expects.
"""

import hashlib
import json
from decimal import Decimal

from django.core.cache import cache

from domain.common import locale_key

from .models import Brand, Category, Concern, CuratedComparison, Ingredient, Product

VERSION_KEY = "catalog:version"
TTL = 5 * 60  # changes invalidate at once in this process; other workers refresh within TTL (use REDIS_URL to share)


def _number(value: Decimal | None):
    if value is None:
        return None
    return int(value) if value == value.to_integral_value() else float(value)


def image_json(image) -> dict:
    if image.kind == "photo":
        return {"kind": "photo", "url": image.url, "tone": image.tone}
    out = {"kind": "illustration", "shape": image.shape or "jar", "tone": image.tone}
    if image.view:
        out["view"] = image.view
    return out


def product_json(p: Product) -> dict:
    images = list(p.images.all())
    ingredient_ids = [pi.ingredient_id for pi in p.product_ingredients.all()]
    completeness = "partial" if p.ingredients_completeness == "partial" and ingredient_ids else "unknown"
    out = {
        "id": p.id,
        "slug": p.slug,
        "brandId": p.brand_id,
        "name": p.name,
        "categoryId": p.category_id,
        "summary": p.summary,
        "image": image_json(images[0]) if images else None,
        "ingredients": {"completeness": completeness, "ids": ingredient_ids if completeness == "partial" else []},
        "skinTypes": list(p.skin_types or []),
        "concerns": [pc.concern_id for pc in p.product_concerns.all()],
        "price": {"amount": _number(p.price_amount), "currency": p.currency, "isMock": True} if p.price_amount is not None else None,
        "rating": ({"value": _number(p.rating_value), "count": p.rating_count, "isMock": True}
                   if p.rating_value is not None and p.rating_count is not None else None),
        "mockBenefits": list(p.benefits or []),
        "mockConcerns": list(p.cautions or []),
        "tags": list(p.tags or []),
    }
    if len(images) > 1:
        out["additionalImages"] = [image_json(i) for i in images[1:]]
    if not p.is_example:
        out["isExample"] = False  # real product: the app drops its "example" labels
    if p.source_name:
        out["source"] = {"name": p.source_name, "url": p.source_url}
    return out


def _version() -> int:
    return cache.get_or_set(VERSION_KEY, 1, None)


def invalidate() -> None:
    try:
        cache.incr(VERSION_KEY)
    except ValueError:
        cache.set(VERSION_KEY, 2, None)


def _build() -> dict:
    brands = [{"id": b.id, "name": b.name} for b in Brand.objects.all()]
    categories = [{"id": c.id, "name": c.name} for c in Category.objects.all()]
    concerns = [{"id": c.id, "label": c.label} for c in Concern.objects.all()]
    ingredients = []
    for i in Ingredient.objects.all():
        item = {"id": i.id, "name": i.name}
        if i.mock_role:
            item["mockRole"] = i.mock_role
        if i.mock_description:
            item["mockDescription"] = i.mock_description
        ingredients.append(item)
    products = [product_json(p) for p in Product.objects.published().with_relations()]
    published = {p["id"] for p in products}
    curated = [{"firstId": c.first_id, "secondId": c.second_id, "title": c.title}
               for c in CuratedComparison.objects.all() if c.first_id in published and c.second_id in published]

    by = lambda rows, key="id": {r[key]: r for r in rows}  # noqa: E731
    brand_by, cat_by, concern_by, ingr_by = by(brands), by(categories), by(concerns), by(ingredients)
    in_catalog_order = [{
        "product": p,
        "brand": brand_by.get(p["brandId"]),
        "category": cat_by.get(p["categoryId"]),
        "concerns": [concern_by[c] for c in p["concerns"] if c in concern_by],
        "ingredients": [ingr_by[i] for i in p["ingredients"]["ids"] if i in ingr_by],
    } for p in products]
    # productRepository.listDetails() sorts by name; listRelated() keeps catalog order. Keep both.
    details = sorted(in_catalog_order, key=lambda d: locale_key(d["product"]["name"]))
    payload = {"brands": brands, "categories": categories, "concerns": concerns, "ingredients": ingredients,
               "products": products, "curatedComparisons": curated}
    etag = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:32]
    return {**payload, "details": details, "catalogOrder": in_catalog_order, "etag": etag}


def snapshot() -> dict:
    key = f"catalog:snapshot:{_version()}"
    data = cache.get(key)
    if data is None:
        data = _build()
        cache.set(key, data, TTL)
    return data


def public_catalog() -> dict:
    data = snapshot()
    return {k: data[k] for k in ("brands", "categories", "concerns", "ingredients", "products", "curatedComparisons")}


def details() -> list[dict]:
    """ProductDetail dicts sorted by name, like ``productRepository.listDetails()``."""
    return snapshot()["details"]


def details_in_catalog_order() -> list[dict]:
    return snapshot()["catalogOrder"]


def detail_by(*, slug: str | None = None, product_id: str | None = None) -> dict | None:
    for d in details():
        if (slug is not None and d["product"]["slug"] == slug) or (product_id is not None and d["product"]["id"] == product_id):
            return d
    return None


def product_ids() -> set[str]:
    return {d["product"]["id"] for d in details()}


def concern_ids() -> list[str]:
    return [c["id"] for c in snapshot()["concerns"]]


def ingredient_ids() -> list[str]:
    return [i["id"] for i in snapshot()["ingredients"]]


def apply_example_visibility() -> int:
    """Publishes or hides the fictional examples as SHOW_EXAMPLE_PRODUCTS says. Returns how many are shown."""
    from django.conf import settings

    from .models import Product

    mode = settings.SHOW_EXAMPLE_PRODUCTS
    if mode == "auto":
        show = not Product.objects.filter(is_example=False, is_published=True).exists()
    else:
        show = mode == "true"
    Product.objects.filter(is_example=True).update(is_published=show)
    invalidate()
    return Product.objects.filter(is_example=True, is_published=True).count()
