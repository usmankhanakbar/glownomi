"""Read-only catalog endpoints. Every response uses the frontend's own JSON shapes and rules (``domain``)."""

from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import ApiError
from domain import comparisons, finder, tools

from . import services

PRODUCT_SORTS = ("name", "price-low", "price-high")


def _list_param(request, *names) -> list[str]:
    out = []
    for name in names:
        for value in request.query_params.getlist(name):
            out += [v.strip() for v in value.split(",") if v.strip()]
    return list(dict.fromkeys(out))


class CatalogView(APIView):
    """Everything at once (the catalog is small): brands, categories, concerns, ingredients, products, curated pairs."""

    def get(self, request):
        snap = services.snapshot()
        etag = f'"{snap["etag"]}"'
        if request.headers.get("If-None-Match") == etag:
            return Response(status=304, headers={"ETag": etag})
        return Response(services.public_catalog(), headers={"ETag": etag, "Cache-Control": "public, max-age=60"})


class ProductListView(APIView):
    """``?q=&concern=&skinType=&sort=&ids=``. Without filters, the whole catalog sorted by ``sort``.

    ``sort``: ``name`` | ``price-low`` | ``price-high`` (repository sorts) or the Finder's ``suggested`` |
    ``price-asc`` | ``price-desc``. With ``ids``, products come back in the order asked, unknown ids skipped.
    """

    def get(self, request):
        catalog = services.details()
        ids = _list_param(request, "ids", "id")
        if ids:
            by_id = {d["product"]["id"]: d for d in catalog}
            items = [by_id[i] for i in ids if i in by_id]
            return Response({"items": items, "total": len(items)})

        query = request.query_params.get("q", "")[: finder.MAX_QUERY_LENGTH]
        concerns, skin_types = _list_param(request, "concern", "concerns"), _list_param(request, "skinType", "skinTypes")
        sort = request.query_params.get("sort", "name")
        if sort not in PRODUCT_SORTS + finder.SORTS:
            raise ApiError("Unknown sort.", code="bad_sort", errors={"sort": f"Use one of: {', '.join(PRODUCT_SORTS + finder.SORTS)}."})

        result = finder.find_products(catalog, query, concerns, skin_types)
        items = finder.sort_products(result["items"], sort) if sort in PRODUCT_SORTS else finder.sort_items(result["items"], sort)
        return Response({**result, "items": items, "total": len(items),
                         "active": finder.is_search_active(query, concerns, skin_types)})


class ProductDetailView(APIView):
    def get(self, request, slug):
        detail = services.detail_by(slug=slug)
        if not detail:
            raise ApiError("This product isn’t in the catalog.", code="not_found", status=404)
        return Response(detail)


class RelatedProductsView(APIView):
    """Other products in catalog order — "Often compared with" (a simple rule, not a ranking)."""

    def get(self, request, product_id):
        try:
            limit = max(1, min(int(request.query_params.get("limit", 4)), 24))
        except ValueError:
            limit = 4
        items = [d for d in services.details_in_catalog_order() if d["product"]["id"] != product_id][:limit]
        return Response({"items": items})


class CompareView(APIView):
    """A comparison in the given order, plus similar curated pairs and same-category alternatives."""

    def get(self, request, first, second):
        catalog = services.details()
        view = comparisons.check_comparison(catalog, first, second)
        if view["state"] == "unknown":
            view["unknownIds"] = [i[:40] for i in view["unknownIds"]]
        if view["state"] == "ok":
            curated = services.snapshot()["curatedComparisons"]
            view["similar"] = comparisons.similar_comparisons(curated, catalog, view["first"], view["second"])
            view["alternatives"] = {
                "first": comparisons.alternatives_in_category(catalog, first),
                "second": comparisons.alternatives_in_category(catalog, second),
            }
        return Response(view)


class ToolsIndexView(APIView):
    def get(self, request):
        return Response({"tools": [{"id": i, "title": t, "summary": s} for i, t, s in tools.TOOLS],
                         "ingredients": tools.ingredients_in(services.details())})


class IngredientToolView(APIView):
    def get(self, request):
        ingredient = request.query_params.get("id", "")
        if ingredient not in services.ingredient_ids():
            raise ApiError("Choose an ingredient from the list.", code="unknown_ingredient", errors={"id": "Choose an ingredient from the list."})
        return Response(tools.products_listing(services.details(), ingredient))


class AlternativesToolView(APIView):
    def get(self, request):
        product = request.query_params.get("product", "")
        if product not in services.product_ids():
            raise ApiError("Choose a product from the list.", code="unknown_product", errors={"product": "Choose a product from the list."})
        return Response(tools.alternatives_to(services.details(), product))


class FlagsToolView(APIView):
    """``?ingredient=a&ingredient=b``, or ``?fromProfile=1`` to use the signed-in person's "Ingredients to avoid"."""

    def get(self, request):
        ids = _list_param(request, "ingredient", "ingredients")
        if request.query_params.get("fromProfile") in ("1", "true") and request.user.is_authenticated:
            from userdata.store import read_slice
            ids = read_slice(request.user, "beautyProfile")["avoid"]
        known = set(services.ingredient_ids())
        return Response({"ingredients": [i for i in ids if i in known],
                         **tools.flag_products(services.details(), [i for i in ids if i in known])})
