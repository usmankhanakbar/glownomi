from django.urls import path

from . import views

urlpatterns = [
    path("catalog/", views.CatalogView.as_view(), name="catalog"),
    path("products/", views.ProductListView.as_view(), name="products"),
    path("products/<slug:slug>/", views.ProductDetailView.as_view(), name="product-detail"),
    path("products/<slug:product_id>/related/", views.RelatedProductsView.as_view(), name="product-related"),
    path("compare/<str:first>/<str:second>/", views.CompareView.as_view(), name="compare"),
    path("tools/", views.ToolsIndexView.as_view(), name="tools"),
    path("tools/ingredients/", views.IngredientToolView.as_view(), name="tool-ingredients"),
    path("tools/alternatives/", views.AlternativesToolView.as_view(), name="tool-alternatives"),
    path("tools/flags/", views.FlagsToolView.as_view(), name="tool-flags"),
]
