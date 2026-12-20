"""Unit tests for the framework-free domain layer. Run: ``python -m unittest discover -s domain -t .``

Line-by-line agreement with the frontend's TypeScript is checked separately by ``domain/tests/parity/run.sh``.
"""

import unittest

from domain import MISSING
from domain import admin, envelope, routines as rt, shelves as sh, validation as val
from domain.envelope import EnvelopeError

CONCERNS = ["dryness", "oiliness", "acne-breakouts", "sensitivity", "dark-spots", "dullness"]
INGREDIENTS = ["water", "glycerin", "panthenol", "ceramide-np"]


def parse(value):
    return envelope.parse_envelope(value, concern_ids=CONCERNS, ingredient_ids=INGREDIENTS)


class EnvelopeTests(unittest.TestCase):
    def test_empty_data_is_accepted_and_slices_stay_absent(self):
        self.assertEqual(parse({"version": 1, "data": {}}), {"version": 1, "data": {}})

    def test_integer_valued_float_version_counts_as_integer(self):
        self.assertEqual(parse({"version": 1.0, "data": {}})["version"], 1)

    def test_newer_version_is_reported_not_overwritten(self):
        with self.assertRaises(EnvelopeError) as ctx:
            parse({"version": 2, "data": {}})
        self.assertEqual(ctx.exception.code, "newer")

    def test_bad_shapes_are_invalid(self):
        for bad in (None, [], {"version": "1", "data": {}}, {"version": 0, "data": {}}, {"version": 1, "data": []},
                    {"version": 1.5, "data": {}}, {"version": True, "data": {}}):
            with self.subTest(bad=bad), self.assertRaises(EnvelopeError) as ctx:
                parse(bad)
            self.assertEqual(ctx.exception.code, "invalid")

    def test_one_unreadable_slice_rejects_the_whole_envelope(self):
        with self.assertRaises(EnvelopeError) as ctx:
            parse({"version": 1, "data": {"shelves": [], "routine": {"routines": "nope"}}})
        self.assertEqual(ctx.exception.slice, "routine")

    def test_unknown_slices_are_kept_as_they_are(self):
        out = parse({"version": 1, "data": {"futureThing": {"a": 1}}})
        self.assertEqual(out["data"]["futureThing"], {"a": 1})

    def test_beauty_profile_drops_unknown_choices_in_option_order(self):
        out = parse({"version": 1, "data": {"beautyProfile": {"skinType": "alien", "concerns": ["dullness", "x", "dryness"],
                                                              "avoid": ["glycerin"], "interests": ["masks", "sun-care"]}}})
        self.assertEqual(out["data"]["beautyProfile"],
                         {"concerns": ["dryness", "dullness"], "avoid": ["glycerin"], "interests": ["sun-care", "masks"]})

    def test_slice_or_default(self):
        self.assertEqual(len(envelope.slice_or_default({}, "shelves")), 4)
        self.assertEqual(envelope.slice_or_default({}, "routine")["selectedId"], "main")


class ShelfTests(unittest.TestCase):
    def test_default_shelves_cannot_be_deleted_but_custom_can(self):
        shelves = sh.create_shelf(sh.parse_shelves(MISSING), "trip", "Trip", "")
        self.assertEqual(sh.delete_shelf(shelves, "owned")[1], "default-shelf")
        left, error = sh.delete_shelf(shelves, "trip")
        self.assertIsNone(error)
        self.assertNotIn("trip", [s["id"] for s in left])

    def test_unknown_status_is_refused(self):
        with self.assertRaises(ValueError):
            sh.set_item_status(sh.parse_shelves(MISSING), "owned", "p", "lost")


class RoutineTests(unittest.TestCase):
    def test_clean_patch(self):
        clean, errors = rt.clean_patch({"frequency": "specific-days", "days": [], "notes": "n" * 400, "id": "hack"})
        self.assertEqual(errors, {"days": "Choose at least one day."})
        self.assertNotIn("id", clean)
        self.assertEqual(len(clean["notes"]), rt.MAX_TEXT)

    def test_alternate_days_is_anchored_across_dst(self):
        step = {"frequency": "alternate-days", "createdOn": "2026-03-07", "paused": False, "days": []}
        self.assertTrue(rt.is_due(step, "2026-03-09"))  # US DST starts 2026-03-08
        self.assertFalse(rt.is_due(step, "2026-03-08"))
        self.assertFalse(rt.is_due(step, "2026-03-05"))

    def test_reminders(self):
        data = rt.default_routine_data()
        _, errors = rt.set_reminders(data, True, "24:00", "21:00")
        self.assertIn("morning", errors)
        data, errors = rt.set_reminders(data, True, "07:30", "22:00")
        self.assertEqual(errors, {})
        self.assertEqual(data["reminders"], {"enabled": True, "morning": "07:30", "evening": "22:00"})

    def test_today_view(self):
        data = rt.add_to_routine(rt.default_routine_data(), "main", "p1", ["AM"], "2026-12-01", lambda: "s1")["data"]
        view = rt.today_view(data, "main", "2026-12-02")
        self.assertEqual([s["id"] for s in view["due"]], ["s1"])


class ValidationTests(unittest.TestCase):
    def test_password_rules_match_frontend(self):
        self.assertEqual(val.password_strength("abcdefghi1!x")["label"], "Strong")
        self.assertEqual(val.new_password_errors("abc", "abd")["confirm"], "The two passwords don’t match.")

    def test_contact(self):
        errors = val.contact_errors("", "x", "Nope", "too short")
        self.assertEqual(set(errors), {"name", "email", "topic", "message"})
        self.assertEqual(val.contact_errors("A", "a@b.co", "Accessibility", "A message that is long enough."), {})


class AdminTests(unittest.TestCase):
    def test_record_rules(self):
        existing = [{"id": "1", "values": {"name": "Fern", "status": "Active"}}]
        errors = admin.record_errors("brands", {"name": " fern ", "status": "Gone"}, existing)
        self.assertEqual(errors["name"], "Another brand already uses this name.")
        self.assertEqual(errors["status"], "Choose one of the listed options.")
        self.assertEqual(admin.record_errors("brands", {"name": "Fern", "status": "Active"}, existing, editing_id="1"), {})

    def test_roles(self):
        self.assertTrue(admin.can_edit("catalog", admin.RECORD_MODULES["products"]["editors"]))
        self.assertFalse(admin.can_edit("content", admin.RECORD_MODULES["products"]["editors"]))
        self.assertFalse(admin.can_edit("viewer", admin.SETTINGS_EDITORS))

    def test_settings(self):
        self.assertEqual(admin.settings_errors({"siteName": "G", "supportEmail": "a@b.co", "announcement": "", "maintenance": "Off"}), {})
        self.assertIn("maintenance", admin.settings_errors({"siteName": "G", "supportEmail": "a@b.co", "maintenance": "Maybe"}))


if __name__ == "__main__":
    unittest.main()


class MatchingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import json
        from pathlib import Path
        cat = json.loads((Path(__file__).resolve().parents[2] / "catalog" / "fixtures" / "catalog.json").read_text())
        by = lambda rows: {r["id"]: r for r in rows}  # noqa: E731
        B, C, K, I = by(cat["brands"]), by(cat["categories"]), by(cat["concerns"]), by(cat["ingredients"])
        cls.catalog = [{"product": p, "brand": B[p["brandId"]], "category": C[p["categoryId"]],
                        "concerns": [K[c] for c in p["concerns"]], "ingredients": [I[i] for i in p["ingredients"]["ids"]]}
                       for p in cat["products"]]

    def test_ingredients_categories_and_concerns_score(self):
        from domain.matching import match_catalog
        out = match_catalog(self.catalog, look_for=["ceramides", "hyaluronic acid"], product_types=["gentle moisturizer"],
                            concerns=["dryness"])
        self.assertEqual(out[0]["productId"], "daily-dew")  # ceramide + moisturizer + dryness
        self.assertTrue(any("Ceramide NP" in r for r in out[0]["reasons"]))
        self.assertNotIn("everyday-mineral-spf", [m["productId"] for m in out])

    def test_type_main_word_question_concerns_and_spread_across_types(self):
        from domain.matching import concerns_in, match_catalog

        def product(i, category, concerns=()):
            return {"product": {"id": f"p{i}", "name": f"Thing {i}", "skinTypes": [], "ingredients": {"completeness": "unknown"}},
                    "category": {"name": category}, "concerns": [{"id": c, "label": c.title()} for c in concerns],
                    "ingredients": []}

        big = [product(i, "Face Cleansers") for i in range(10)] + [product(10 + i, "Shampoos", ["dryness"]) for i in range(5)]
        big += [product(20 + i, "General Moisturizers") for i in range(5)]
        out = match_catalog(big, product_types=["gentle cleanser", "ceramide moisturizer"], concerns=["dryness"])
        cats = [next(d["category"]["name"] for d in big if d["product"]["id"] == m["productId"]) for m in out]
        self.assertEqual(cats.count("Face Cleansers"), 3)  # at most three of one type
        self.assertEqual(cats[:6].count("Shampoos"), 0)  # suggested types come before concern-only matches
        self.assertIn("General Moisturizers", cats)
        eyes = [product(30, "Eye Moisturizers"), product(31, "General Moisturizers")]
        self.assertEqual([m["productId"] for m in match_catalog(eyes, product_types=["moisturizer"])], ["p31", "p30"])
        self.assertEqual(match_catalog(eyes, product_types=["moisturizer"], query="puffy eyes")[0]["productId"], "p30")
        concerns = [{"id": "dryness", "label": "Dryness"}, {"id": "acne-breakouts", "label": "Acne & breakouts"}]
        self.assertEqual(concerns_in("What can help with dry skin?", concerns), ["dryness"])
        self.assertEqual(concerns_in("so many breakouts", concerns), ["acne-breakouts"])
        self.assertEqual(concerns_in("what can help", concerns), [])

    def test_avoid_adds_a_caution_but_unknown_lists_are_never_flagged(self):
        from domain.matching import match_catalog
        out = match_catalog(self.catalog, avoid=["glycerin"], product_types=["sunscreen", "cleanser"], limit=20)
        ids = {m["productId"]: m for m in out}
        self.assertIn("everyday-mineral-spf", ids)
        self.assertEqual(ids["everyday-mineral-spf"]["cautions"], [])
        self.assertNotIn("cloud-comfort", ids)  # +2 for cleanser, -2 for glycerin: not suggested
