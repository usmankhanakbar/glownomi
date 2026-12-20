from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from . import services
from .models import (Brand, Category, Concern, CuratedComparison, Ingredient, Product, ProductConcern, ProductImage,
                     ProductIngredient)

WATCHED = (Brand, Category, Concern, CuratedComparison, Ingredient, Product, ProductConcern, ProductImage, ProductIngredient)


@receiver(post_save)
@receiver(post_delete)
def _catalog_changed(sender, **kwargs):
    if sender in WATCHED:
        services.invalidate()
