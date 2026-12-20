"""The product catalog, shaped like ``frontend/src/data/types.ts``.

Ids are the stable public ids the frontend already uses in URLs and in saved shelves/routines ("daily-dew"), so
nothing breaks when a product is renamed. Everything seeded from the frontend fixtures is fictional and flagged
``is_example`` (the frontend's ``isMock``).
"""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from domain.profile import SKIN_TYPE_IDS

public_id = RegexValidator(r"^[a-z0-9]+(?:-[a-z0-9]+)*$", "Use lowercase letters, numbers and single hyphens.")
hex_tone = RegexValidator(r"^#[0-9a-fA-F]{6}$", "Use a colour like #e8d5cc.")


class Brand(models.Model):
    id = models.CharField(primary_key=True, max_length=64, validators=[public_id])
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Category(models.Model):
    id = models.CharField(primary_key=True, max_length=64, validators=[public_id])
    name = models.CharField(max_length=120, unique=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Concern(models.Model):
    id = models.CharField(primary_key=True, max_length=64, validators=[public_id])
    label = models.CharField(max_length=120, unique=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "label"]

    def __str__(self):
        return self.label


class Ingredient(models.Model):
    id = models.CharField(primary_key=True, max_length=64, validators=[public_id])
    name = models.CharField(max_length=160, unique=True)
    mock_role = models.CharField("example role", max_length=120, blank=True)
    mock_description = models.TextField("example description", blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ProductQuerySet(models.QuerySet):
    def published(self):
        return self.filter(is_published=True)

    def with_relations(self):
        return self.select_related("brand", "category").prefetch_related("images", "product_concerns", "product_ingredients")


class Product(models.Model):
    COMPLETENESS = [("partial", "Partial list"), ("unknown", "Unknown")]

    id = models.CharField(primary_key=True, max_length=64, validators=[public_id], help_text="Stable id used in links and saved data.")
    slug = models.SlugField(max_length=120, unique=True)
    brand = models.ForeignKey(Brand, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=200)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    summary = models.TextField()
    ingredients_completeness = models.CharField(max_length=10, choices=COMPLETENESS, default="unknown",
                                                help_text="No ingredient list is ever claimed to be complete.")
    ingredients = models.ManyToManyField(Ingredient, through="ProductIngredient", related_name="products", blank=True)
    skin_types = models.JSONField(default=list, blank=True, help_text=f"Any of: {', '.join(SKIN_TYPE_IDS)}")
    concerns = models.ManyToManyField(Concern, through="ProductConcern", related_name="products", blank=True)
    price_amount = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True,
                                       validators=[MinValueValidator(Decimal("0"))])
    currency = models.CharField(max_length=3, default="USD", editable=False)
    rating_value = models.DecimalField(max_digits=2, decimal_places=1, null=True, blank=True,
                                       validators=[MinValueValidator(0), MaxValueValidator(5)])
    rating_count = models.PositiveIntegerField(null=True, blank=True)
    is_example = models.BooleanField(default=True, help_text="Fictional example data (shown as “mock” in the app).")
    benefits = models.JSONField(default=list, blank=True)
    cautions = models.JSONField(default=list, blank=True)
    tags = models.JSONField(default=list, blank=True)
    is_published = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0, help_text="Catalog order (used for “Often compared with”).")
    source_name = models.CharField(max_length=80, blank=True, help_text="Where real product data came from (credited in the app).")
    source_url = models.URLField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = ProductQuerySet.as_manager()

    class Meta:
        ordering = ["position", "name"]

    def __str__(self):
        return self.name

    def clean(self):
        errors = {}
        bad = [s for s in (self.skin_types or []) if s not in SKIN_TYPE_IDS]
        if not isinstance(self.skin_types, list) or bad:
            errors["skin_types"] = f"Use only: {', '.join(SKIN_TYPE_IDS)}."
        for field in ("benefits", "cautions", "tags"):
            value = getattr(self, field)
            if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
                errors[field] = "Use a list of short texts."
        if (self.rating_value is None) != (self.rating_count is None):
            errors["rating_count"] = "Give both a rating and its count, or neither."
        if errors:
            raise ValidationError(errors)


class ProductIngredient(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="product_ingredients")
    ingredient = models.ForeignKey(Ingredient, on_delete=models.PROTECT, related_name="ingredient_products")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["product", "ingredient"], name="uniq_product_ingredient")]


class ProductConcern(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="product_concerns")
    concern = models.ForeignKey(Concern, on_delete=models.PROTECT, related_name="concern_products")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["product", "concern"], name="uniq_product_concern")]


class ProductImage(models.Model):
    """A product image: an illustration (``MockImage``) or a real photo by URL. Position 0 is the main image."""

    KINDS = [("illustration", "Illustration"), ("photo", "Photo")]
    SHAPES = [("jar", "Jar"), ("tube", "Tube"), ("bottle", "Bottle"), ("pump", "Pump")]
    VIEWS = [("", "Front"), ("back", "Back"), ("texture", "Texture")]

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    position = models.PositiveSmallIntegerField(default=0)
    kind = models.CharField(max_length=20, choices=KINDS, default="illustration")
    url = models.URLField(max_length=500, blank=True, help_text="Photo address (photos only).")
    shape = models.CharField(max_length=10, choices=SHAPES, blank=True, help_text="Illustrations only.")
    tone = models.CharField(max_length=7, validators=[hex_tone], default="#f4efe9", help_text="Background colour.")
    view = models.CharField(max_length=10, choices=VIEWS, blank=True)

    class Meta:
        ordering = ["position", "id"]


class CuratedComparison(models.Model):
    first = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="+")
    second = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="+")
    title = models.CharField(max_length=160)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(fields=["first", "second"], name="uniq_curated_pair"),
            models.CheckConstraint(condition=~models.Q(first=models.F("second")), name="curated_pair_differs"),
        ]

    def __str__(self):
        return self.title

    def clean(self):
        if self.first_id and self.first_id == self.second_id:
            raise ValidationError("Choose two different products.")
        if CuratedComparison.objects.exclude(pk=self.pk).filter(
            models.Q(first_id=self.first_id, second_id=self.second_id) | models.Q(first_id=self.second_id, second_id=self.first_id)
        ).exists():
            raise ValidationError("That pair is already curated (in either order).")
