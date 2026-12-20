import unittest

from domain import importing as imp


class ImportingTests(unittest.TestCase):
    def test_ingredients_are_cleaned_and_limited(self):
        text = ("Ingredients: AQUA/WATER/EAU, GLYCERIN*, CETEARYL ALCOHOL (AND) CETEARETH-20, Ceramide NP; "
                "Sodium Hyaluronate [nano], *organic, may contain CI 77491")
        self.assertEqual(imp.parse_ingredients(text),
                         ["Aqua/Water/Eau", "Glycerin", "Cetearyl Alcohol (and) Ceteareth-20", "Ceramide NP", "Sodium Hyaluronate", "Organic"])
        many = ", ".join(f"Ingredient {i}" for i in range(40))
        self.assertEqual(len(imp.parse_ingredients(many)), imp.MAX_INGREDIENTS)
        self.assertEqual(imp.parse_ingredients(""), [])

    def test_names_and_brands(self):
        self.assertEqual(imp.tidy_name("  HYDRATING   FACIAL CLEANSER "), "Hydrating Facial Cleanser")
        self.assertEqual(imp.tidy_name("CeraVe Moisturising Cream"), "CeraVe Moisturising Cream")
        self.assertEqual(imp.first_brand("La Roche-Posay, L'Oréal"), "La Roche-Posay")
        self.assertEqual(imp.slugify("L'Oréal Paris — Revitalift!"), "l-oreal-paris-revitalift")

    def test_category_uses_the_search_hint_then_the_name(self):
        self.assertEqual(imp.category_for("Anything", [], "serums"), "serums")
        self.assertEqual(imp.category_for("Anything", [], "serum"), "serums")  # ids from older scrapes
        self.assertEqual(imp.category_for("Invisible Fluid SPF 50+", []), "sunscreens")
        self.assertEqual(imp.category_for("Micellar Water", []), "makeup-removers")
        self.assertEqual(imp.category_for("Anything", ["en:shampoos"]), "shampoos")  # an exact OBF tag
        self.assertEqual(imp.category_for("Volume Mascara", []), "mascaras")
        self.assertIsNone(imp.category_for("Mystery thing", []))

    def test_profile_rules_match_whole_word_starts(self):
        p = imp.infer_profile("Moisturising Cream for dry to very dry skin", ["Aqua", "Ceramide NP", "Sodium Hyaluronate"],
                              ["en:fragrance-free", "en:vegan"], [])
        self.assertEqual(p["concerns"], ["dryness", "sensitivity"])  # a fragrance-free label also suits sensitive skin
        self.assertIn("dry", p["skinTypes"])
        self.assertEqual(p["tags"], ["fragrance-free", "vegan"])
        coat = imp.infer_profile("Top coat", ["Nitrocellulose"], [], [])
        self.assertNotIn("sensitivity", coat["concerns"])  # "oat" must not match inside "coat"
        acne = imp.infer_profile("Clarifying gel", ["Salicylic Acid", "Zinc PCA"], [], [])
        self.assertEqual(acne["concerns"], ["oiliness", "acne-breakouts"])
        self.assertEqual(acne["skinTypes"], ["oily"])  # inferred from the concerns when no skin type is named

    def test_row_to_product(self):
        row = {"code": "3337875597197", "name": "MOISTURISING CREAM", "brand": "CeraVe,L'Oréal", "category": "moisturizer",
               "quantity": "340 g", "ingredients_text": "Aqua, Glycerin, Ceramide NP, Sodium Hyaluronate",
               "image_url": "https://images.openbeautyfacts.org/images/products/333/787/559/7197/front_en.3.400.jpg",
               "labels": ["en:fragrance-free"], "categories_tags": ["en:face-creams"], "source_url": ""}
        p = imp.to_catalog_product(row)
        self.assertEqual(p["id"], "obf-3337875597197")
        self.assertEqual(p["slug"], "cerave-moisturising-cream-597197")
        self.assertEqual(p["brand"], {"id": "cerave", "name": "CeraVe"})
        self.assertEqual(p["category"]["id"], "general-moisturizers")
        self.assertEqual([i["id"] for i in p["ingredients"]][:2], ["aqua", "glycerin"])
        self.assertIn("dryness", p["concerns"])
        self.assertEqual(p["summary"], "A moisturizer from CeraVe (340 g). Its ingredient list starts with Glycerin, Ceramide NP, Sodium Hyaluronate.")
        lipstick = imp.to_catalog_product({**row, "category": "lipsticks", "name": "Hydrating Lipstick"})
        self.assertEqual((lipstick["concerns"], lipstick["skinTypes"]), ([], []))  # no skin concerns on colour makeup
        self.assertTrue(lipstick["summary"].startswith("A lipstick from CeraVe"))
        self.assertIsNone(imp.to_catalog_product({**row, "image_url": ""}))  # no photo, not imported
        self.assertIsNone(imp.to_catalog_product({**row, "image_url": "http://insecure.example/x.jpg"}))


if __name__ == "__main__":
    unittest.main()
