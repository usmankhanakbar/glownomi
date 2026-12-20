"""End-to-end API tests. Run with ``python manage.py test`` (also runs the domain unit tests).

The client enforces CSRF like a browser would, so these also prove the Next.js flow (GET /auth/csrf/, then send
X-CSRFToken) works.
"""

import io
import re
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from staff.models import StaffMember

PASSWORD = "glow-Nomi-2026!"


class Api(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_catalog", verbosity=0)

    def setUp(self):
        cache.clear()  # throttle counters and the catalog snapshot live in the cache
        self.client = APIClient(enforce_csrf_checks=True)
        self.token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]

    def send(self, method, url, data=None, **kw):
        return getattr(self.client, method)(url, data, format=kw.pop("format", "json"), HTTP_X_CSRFTOKEN=self.token, **kw)

    def sign_up(self, email="ana@example.com", name="Ana"):
        r = self.send("post", "/api/v1/auth/sign-up/", {"name": name, "email": email, "password": PASSWORD, "confirm": PASSWORD})
        self.assertEqual(r.status_code, 201, r.content)
        self.token = self.client.cookies["csrftoken"].value  # login rotates the token
        return r.json()


class AuthTests(Api):
    def test_post_without_csrf_is_refused(self):
        r = self.client.post("/api/v1/auth/sign-in/", {"email": "a@b.co", "password": "x"}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_sign_up_session_sign_out_sign_in(self):
        body = self.sign_up()
        self.assertEqual(body["user"]["email"], "ana@example.com")
        self.assertEqual(body["user"]["plan"], "free")
        self.assertTrue(self.client.get("/api/v1/auth/session/").json()["authenticated"])
        self.send("post", "/api/v1/auth/sign-out/")
        self.assertFalse(self.client.get("/api/v1/auth/session/").json()["authenticated"])
        bad = self.send("post", "/api/v1/auth/sign-in/", {"email": "ANA@example.com", "password": "wrong"})
        self.assertEqual(bad.status_code, 400)
        self.assertIn("password", bad.json()["errors"])
        ok = self.send("post", "/api/v1/auth/sign-in/", {"email": "ANA@example.com", "password": PASSWORD})
        self.assertEqual(ok.status_code, 200)

    def test_sign_up_uses_frontend_rules_and_wording(self):
        r = self.send("post", "/api/v1/auth/sign-up/", {"name": "", "email": "nope", "password": "short", "confirm": "x"})
        errors = r.json()["errors"]
        self.assertEqual(errors["email"], "Enter an email address like name@example.com.")
        self.assertTrue(errors["password"].startswith("Your password still needs:"))
        self.assertEqual(errors["confirm"], "The two passwords don’t match.")

    def test_duplicate_email(self):
        self.sign_up()
        self.send("post", "/api/v1/auth/sign-out/")
        r = self.send("post", "/api/v1/auth/sign-up/", {"name": "B", "email": "Ana@Example.com", "password": PASSWORD, "confirm": PASSWORD})
        self.assertIn("email", r.json()["errors"])

    def test_password_reset_with_emailed_code(self):
        User.objects.create_user("reset@example.com", PASSWORD, name="R")
        r = self.send("post", "/api/v1/auth/password-reset/", {"email": "reset@example.com"})
        self.assertEqual(r.status_code, 200)
        code = re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)
        new = "another-Glow-2026#"
        wrong = self.send("post", "/api/v1/auth/password-reset/confirm/",
                          {"email": "reset@example.com", "code": "000000" if code != "000000" else "111111", "password": new, "confirm": new})
        self.assertIn("code", wrong.json()["errors"])
        ok = self.send("post", "/api/v1/auth/password-reset/confirm/", {"email": "reset@example.com", "code": code, "password": new, "confirm": new})
        self.assertEqual(ok.status_code, 200, ok.content)
        again = self.send("post", "/api/v1/auth/password-reset/confirm/", {"email": "reset@example.com", "code": code, "password": new, "confirm": new})
        self.assertEqual(again.status_code, 400)  # single use
        self.assertTrue(User.objects.get(email="reset@example.com").check_password(new))

    def test_reset_request_doesnt_reveal_accounts(self):
        r = self.send("post", "/api/v1/auth/password-reset/", {"email": "nobody@example.com"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_delete_account(self):
        self.sign_up()
        r = self.send("delete", "/api/v1/auth/account/", {"password": PASSWORD})
        self.assertEqual(r.status_code, 204)
        self.assertFalse(User.objects.exists())


class CatalogTests(Api):
    def test_catalog_matches_frontend_fixture(self):
        r = self.client.get("/api/v1/catalog/")
        data = r.json()
        self.assertEqual(len(data["products"]), 10)
        dew = next(p for p in data["products"] if p["id"] == "daily-dew")
        self.assertEqual(dew["ingredients"], {"completeness": "partial", "ids": ["water", "glycerin", "ceramide-np"]})
        self.assertEqual(dew["price"], {"amount": 24, "currency": "USD", "isMock": True})
        self.assertEqual(len(dew["additionalImages"]), 2)
        spf = next(p for p in data["products"] if p["id"] == "everyday-mineral-spf")
        self.assertEqual(spf["ingredients"], {"completeness": "unknown", "ids": []})
        balm = next(p for p in data["products"] if p["id"] == "calm-barrier")
        self.assertIsNone(balm["image"])
        self.assertNotIn("additionalImages", balm)
        self.assertEqual(self.client.get("/api/v1/catalog/", HTTP_IF_NONE_MATCH=r["ETag"]).status_code, 304)

    def test_finder_search(self):
        r = self.client.get("/api/v1/products/", {"q": "What can help my dry skin?", "sort": "suggested"}).json()
        self.assertEqual([d["product"]["id"] for d in r["items"]], ["calm-barrier", "cloud-comfort", "daily-dew", "overnight-cushion"])
        self.assertIn("skin", r["commonWords"])

    def test_detail_compare_and_tools(self):
        self.assertEqual(self.client.get("/api/v1/products/daily-dew-moisturizer/").json()["brand"]["name"], "Kindred Botanics")
        self.assertEqual(self.client.get("/api/v1/products/nope/").status_code, 404)
        cmp = self.client.get("/api/v1/compare/daily-dew/featherlight-gel/").json()
        self.assertEqual(cmp["state"], "ok")
        self.assertEqual(self.client.get("/api/v1/compare/daily-dew/daily-dew/").json()["state"], "same")
        flags = self.client.get("/api/v1/tools/flags/", {"ingredient": "kaolin"}).json()
        self.assertEqual([f["detail"]["product"]["id"] for f in flags["flagged"]], ["quiet-clay"])

    def test_catalog_cache_refreshes_on_change(self):
        from catalog.models import Product
        self.client.get("/api/v1/catalog/")
        Product.objects.filter(id="balance-serum").update(is_published=False)  # .update() skips signals …
        from catalog import services
        services.invalidate()  # … so invalidate by hand here; admin edits trigger it automatically
        ids = [p["id"] for p in self.client.get("/api/v1/catalog/").json()["products"]]
        self.assertNotIn("balance-serum", ids)


class SavedDataTests(Api):
    def setUp(self):
        super().setUp()
        self.sign_up()

    def test_requires_sign_in(self):
        self.send("post", "/api/v1/auth/sign-out/")
        self.assertEqual(self.client.get("/api/v1/me/saved-data/").status_code, 401)

    def test_envelope_round_trip_and_conflict(self):
        empty = self.client.get("/api/v1/me/saved-data/").json()
        self.assertEqual(empty["data"], {})
        data = {"shelves": [{"id": "owned", "name": "Owned", "items": [{"productId": "daily-dew", "status": "in-use", "addedAt": "2026-12-01T00:00:00.000Z"}]}],
                "beautyProfile": {"skinType": "dry", "concerns": ["dryness", "unknown"], "avoid": [], "interests": []},
                "somethingNew": {"kept": True}}
        r = self.send("put", "/api/v1/me/saved-data/", {"version": 1, "data": data, "baseRevision": empty["revision"]})
        self.assertEqual(r.status_code, 200, r.content)
        saved = r.json()
        self.assertEqual(len(saved["data"]["shelves"]), 4)  # defaults filled in, like the app's parser
        self.assertEqual(saved["data"]["beautyProfile"]["concerns"], ["dryness"])
        self.assertEqual(saved["data"]["somethingNew"], {"kept": True})
        self.assertNotIn("routine", saved["data"])  # never saved, so not invented
        stale = self.send("put", "/api/v1/me/saved-data/", {"version": 1, "data": {}, "baseRevision": empty["revision"]})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["current"]["revision"], saved["revision"])

    def test_unreadable_slice_is_refused_whole(self):
        r = self.send("put", "/api/v1/me/saved-data/", {"version": 1, "data": {"shelves": [], "routine": {"routines": []}}})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["slice"], "routine")
        self.assertEqual(self.send("put", "/api/v1/me/saved-data/", {"version": 2, "data": {}}).status_code, 409)

    def test_shelf_endpoints(self):
        r = self.send("post", "/api/v1/me/shelves/", {"name": "Travel kit", "description": "Bag"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["id"], "travel-kit")
        dup = self.send("post", "/api/v1/me/shelves/", {"name": "travel KIT"})
        self.assertEqual(dup.json()["errors"]["name"], "You already have a shelf with that name.")
        self.assertEqual(self.send("post", "/api/v1/me/shelves/owned/items/", {"productId": "nope"}).status_code, 404)
        self.assertTrue(self.send("post", "/api/v1/me/shelves/owned/items/", {"productId": "daily-dew"}).json()["added"])
        moved = self.send("post", "/api/v1/me/shelves/owned/move/", {"to": "travel-kit", "productIds": ["daily-dew"]}).json()
        self.assertEqual(moved["moved"], 1)
        self.assertEqual(self.send("patch", "/api/v1/me/shelves/owned/", {"name": "Mine"}).status_code, 409)

    def test_routine_endpoints(self):
        both = self.send("post", "/api/v1/me/routines/main/steps/", {"productId": "daily-dew", "periods": ["AM", "PM"], "today": "2026-12-01"}).json()
        self.assertEqual(both["added"], ["AM", "PM"])
        steps = both["routine"]["routines"][0]["steps"]
        self.assertEqual(steps[0]["pairId"], steps[1]["pairId"])
        am = both["stepIds"]["AM"]
        r = self.send("patch", f"/api/v1/me/routines/main/steps/{am}/", {"frequency": "specific-days", "days": [], "applyToBoth": True})
        self.assertEqual(r.status_code, 400)
        r = self.send("patch", f"/api/v1/me/routines/main/steps/{am}/", {"notes": "Pea-sized", "applyToBoth": True}).json()
        self.assertEqual({s["notes"] for s in r["routine"]["routines"][0]["steps"]}, {"Pea-sized"})
        checked = self.send("post", "/api/v1/me/routines/main/check-ins/", {"stepId": am, "localDate": "2026-12-02"}).json()
        self.assertTrue(checked["checked"])
        progress = self.client.get("/api/v1/me/routines/main/progress/", {"today": "2026-12-02"}).json()["days"]
        self.assertEqual(progress[-1], {"date": "2026-12-02", "scheduled": 1, "flexible": 0})
        self.assertEqual(self.send("delete", "/api/v1/me/routines/main/").status_code, 409)  # last routine
        created = self.send("post", "/api/v1/me/routines/", {"name": "Night", "makeMain": True}).json()
        r = self.send("delete", "/api/v1/me/routines/" + created["id"] + "/").json()
        self.assertTrue(r["routine"]["routines"][0]["isMain"])

    def test_recent_comparisons(self):
        for a, b in [("daily-dew", "balance-serum"), ("balance-serum", "daily-dew")]:
            self.send("post", "/api/v1/me/recent-comparisons/", {"firstId": a, "secondId": b})
        recent = self.client.get("/api/v1/me/recent-comparisons/").json()["recentComparisons"]
        self.assertEqual([(r["firstId"], r["secondId"]) for r in recent], [("balance-serum", "daily-dew")])


AI_ANSWER = {
    "analysis": "Your skin sounds dry and a little tight.", "ingredients_to_look_for": ["ceramides"],
    "ingredients_to_avoid": ["fragrance"], "product_categories": ["moisturizer"],
    "routine_steps": [{"step": 1, "name": "Moisturize", "description": "Twice a day", "when": "both"}],
    "natural_care_ideas": [{"title": "Lukewarm water", "description": "Hot water dries skin.", "caution": ""}],
    "search_keywords": ["ceramide moisturizer"], "youtube_search_query": "dry skin routine", "safety_note": "",
}


@override_settings(FINDER_RUN_INLINE=True, AI_PROVIDER="ollama", FREE_ANALYSES=1)
class FinderTests(Api):
    def test_analysis_flow_and_free_limit(self):
        self.sign_up()
        from finder.services.ai_schema import normalize
        answer = {**normalize(AI_ANSWER, 0), "_photos_analyzed": 0}
        with mock.patch("finder.services.orchestrator.OllamaService.analyze", return_value=answer), \
             mock.patch("finder.services.orchestrator._fan_out"):
            r = self.send("post", "/api/v1/finder/analyses/", {"query": "My cheeks feel tight", "concerns": ["dryness"], "bodyArea": "Face"})
        self.assertEqual(r.status_code, 202, r.content)
        body = self.client.get(f"/api/v1/finder/analyses/{r.json()['id']}/").json()
        self.assertEqual(body["status"], "complete")
        self.assertEqual(body["result"]["routineSteps"][0]["period"], "both")
        top = [m["productId"] for m in body["catalogMatches"][:2]]
        self.assertIn("daily-dew", top)  # ceramide + moisturizer + dryness (ties with Calm Barrier Balm)
        again = self.send("post", "/api/v1/finder/analyses/", {"query": "And my forehead?"})
        self.assertEqual(again.status_code, 402)

    def test_question_words_count_as_concerns_and_guide_fills_empty_ideas(self):
        self.sign_up()
        from finder.services.ai_schema import normalize
        answer = {**normalize({**AI_ANSWER, "natural_care_ideas": []}, 0), "_photos_analyzed": 0}
        with mock.patch("finder.services.orchestrator.OllamaService.analyze", return_value=answer), \
             mock.patch("finder.services.orchestrator._fan_out"):
            r = self.send("post", "/api/v1/finder/analyses/", {"query": "What can help with dry skin?"})  # no chips ticked
        body = self.client.get(f"/api/v1/finder/analyses/{r.json()['id']}/").json()
        reasons = [reason for m in body["catalogMatches"] for reason in m["reasons"]]
        self.assertTrue(any("Tagged for dryness" in x for x in reasons), reasons)  # "dry" in the question
        self.assertEqual(body["result"]["naturalCareSource"], "guide")
        self.assertEqual(body["result"]["naturalCareIdeas"][0]["title"], "Short, lukewarm washes")

    def test_no_guide_ideas_when_urgent_care_is_needed(self):
        self.sign_up()
        from finder.services.ai_schema import normalize
        urgent = {**AI_ANSWER, "natural_care_ideas": [], "urgent_care": {"needed": True, "reason": "Deep burn"}}
        answer = {**normalize(urgent, 0), "_photos_analyzed": 0}
        with mock.patch("finder.services.orchestrator.OllamaService.analyze", return_value=answer), \
             mock.patch("finder.services.orchestrator._fan_out"):
            r = self.send("post", "/api/v1/finder/analyses/", {"query": "I burned my dry hand"})
        result = self.client.get(f"/api/v1/finder/analyses/{r.json()['id']}/").json()["result"]
        self.assertEqual((result["naturalCareIdeas"], result["naturalCareSource"]), ([], "ai"))

    def test_bad_context_value(self):
        self.sign_up()
        r = self.send("post", "/api/v1/finder/analyses/", {"query": "Help", "bodyArea": "Elbow"})
        self.assertIn("bodyArea", r.json()["errors"])
        nested = self.send("post", "/api/v1/finder/analyses/", {"query": "Help", "context": {"duration": "Forever"}})
        self.assertIn("duration", nested.json()["errors"])  # the Next.js client nests context like this


class ContactAndStaffTests(Api):
    def test_contact(self):
        bad = self.send("post", "/api/v1/contact/", {"name": "", "email": "x", "topic": "Nope", "message": "hi"})
        self.assertEqual(set(bad.json()["errors"]), {"name", "email", "topic", "message"})
        ok = self.send("post", "/api/v1/contact/", {"name": "Ana", "email": "a@b.co", "topic": "Accessibility",
                                                    "message": "The focus ring is hard to see."})
        self.assertEqual(ok.status_code, 201)

    def test_staff_roles_are_enforced(self):
        self.sign_up()
        self.assertEqual(self.client.get("/api/v1/admin/state/").status_code, 403)
        user = User.objects.get(email="ana@example.com")
        user.is_staff = True
        user.save()
        StaffMember.objects.create(user=user, role="content")
        call_command("seed_workspace", verbosity=0)
        state = self.client.get("/api/v1/admin/state/").json()
        self.assertEqual(state["role"], "content")
        self.assertEqual(len(state["records"]["brands"]), 3)
        refused = self.send("post", "/api/v1/admin/records/brands/", {"values": {"name": "New", "status": "Active"}})
        self.assertEqual(refused.status_code, 403)
        ok = self.send("post", "/api/v1/admin/records/content/", {"values": {"title": "Hello", "type": "Guide", "status": "Draft"}})
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(ok.json()["activity"]["who"], "Content manager")
        self.assertEqual(self.send("put", "/api/v1/admin/settings/", {"siteName": "G", "supportEmail": "a@b.co",
                                                                     "announcement": "", "maintenance": "Off"}).status_code, 403)

    def test_plans(self):
        data = self.client.get("/api/v1/billing/plans/").json()
        self.assertEqual([p["id"] for p in data["plans"]], ["free", "premium"])
        self.sign_up()
        r = self.send("post", "/api/v1/billing/checkout/", {"interval": "monthly"})
        self.assertEqual(r.status_code, 503)  # no Stripe keys in tests


class PremiumTests(Api):
    def test_superusers_are_premium_and_grant_command(self):
        boss = User.objects.create_superuser("boss@example.com", PASSWORD)
        from billing.plans import analyses_left, is_premium
        self.assertTrue(is_premium(boss))
        self.assertIsNone(analyses_left(boss))
        with override_settings(SUPERUSERS_ARE_PREMIUM=False):
            self.assertFalse(is_premium(boss))
        call_command("grant_premium", "new@example.com", "--create", "--password", PASSWORD, verbosity=0, stdout=io.StringIO())
        self.assertTrue(is_premium(User.objects.get(email="new@example.com")))
        call_command("grant_premium", "new@example.com", "--revoke", stdout=io.StringIO())
        self.assertFalse(is_premium(User.objects.get(email="new@example.com")))


@override_settings(FINDER_RUN_INLINE=True, AI_PROVIDER="ollama", FREE_ANALYSES=5, FINDER_MAX_FOLLOW_UPS=2)
class FollowUpTests(Api):
    def test_conversation(self):
        from finder.models import Analysis
        from finder.services.ai_schema import normalize, user_text
        self.sign_up()
        first = {**normalize({**AI_ANSWER, "reply": "Here's a gentle routine."}, 0), "_photos_analyzed": 0}
        second = {**normalize({**AI_ANSWER, "reply": "Here's a simpler two-step version."}, 0), "_photos_analyzed": 0}
        with mock.patch("finder.services.orchestrator.OllamaService.analyze", side_effect=[first, second]), \
             mock.patch("finder.services.orchestrator._fan_out"):
            root = self.send("post", "/api/v1/finder/analyses/", {"query": "My cheeks feel tight"}).json()
            r = self.send("post", f"/api/v1/finder/analyses/{root['id']}/follow-ups/", {"message": "Make it simpler"})
        self.assertEqual(r.status_code, 202, r.content)
        body = self.client.get(f"/api/v1/finder/analyses/{r.json()['id']}/").json()
        self.assertTrue(body["isFollowUp"])
        self.assertEqual(body["threadId"], root["id"])
        self.assertEqual(body["result"]["reply"], "Here's a simpler two-step version.")

        prompt = user_text(Analysis.objects.get(pk=body["id"]), [])
        self.assertIn("My cheeks feel tight", prompt)          # the earlier question
        self.assertIn("Here's a gentle routine.", prompt)      # a recap of the earlier answer
        self.assertIn("Make it simpler", prompt)               # the follow-up itself

        self.assertEqual(self.send("post", f"/api/v1/finder/analyses/{root['id']}/follow-ups/", {"message": ""}).status_code, 400)
        Analysis.objects.create(user=User.objects.get(email="ana@example.com"), thread_id=root["id"], query="x", status="complete")
        full = self.send("post", f"/api/v1/finder/analyses/{root['id']}/follow-ups/", {"message": "One more?"})
        self.assertEqual(full.json()["code"], "thread_full")
        self.assertEqual(len(self.client.get("/api/v1/finder/analyses/").json()["analyses"]), 1)  # conversations, not turns
