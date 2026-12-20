from django.contrib import admin

from .models import (Brand, Category, Concern, CuratedComparison, Ingredient, Product, ProductConcern, ProductImage,
                     ProductIngredient)


class ProductIngredientInline(admin.TabularInline):
    model = ProductIngredient
    extra = 0
    autocomplete_fields = ["ingredient"]
    ordering = ["position"]


class ProductConcernInline(admin.TabularInline):
    model = ProductConcern
    extra = 0
    ordering = ["position"]


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 0
    ordering = ["position"]


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["name", "brand", "category", "price_amount", "rating_value", "is_published", "is_example", "position"]
    list_filter = ["is_published", "is_example", "category", "brand", "ingredients_completeness"]
    list_editable = ["is_published", "position"]
    search_fields = ["id", "name", "slug", "summary", "brand__name"]
    prepopulated_fields = {"slug": ("name",)}
    inlines = [ProductImageInline, ProductIngredientInline, ProductConcernInline]
    fieldsets = (
        (None, {"fields": ("id", "slug", "name", "brand", "category", "summary", "is_published", "position")}),
        ("Ingredients", {"fields": ("ingredients_completeness",),
                         "description": "Partial lists name at least one ingredient; an unknown list names none."}),
        ("Matching", {"fields": ("skin_types", "tags")}),
        ("Price and rating", {"fields": ("price_amount", "rating_value", "rating_count", "is_example")}),
        ("Notes", {"fields": ("benefits", "cautions")}),
    )

    def get_readonly_fields(self, request, obj=None):
        return ["id"] if obj else []  # ids are stored in people's shelves and routines


@admin.register(Ingredient)
class IngredientAdmin(admin.ModelAdmin):
    list_display = ["name", "id", "mock_role"]
    search_fields = ["name", "id"]


admin.site.register(Brand, list_display=["name", "id"], search_fields=["name"])
admin.site.register(Category, list_display=["name", "id", "position"])
admin.site.register(Concern, list_display=["label", "id", "position"])


@admin.register(CuratedComparison)
class CuratedComparisonAdmin(admin.ModelAdmin):
    list_display = ["title", "first", "second", "position"]
    autocomplete_fields = ["first", "second"]
