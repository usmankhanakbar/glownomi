import json, sys
cat = json.load(open(__import__("pathlib").Path(__file__).resolve().parents[3] / "catalog" / "fixtures" / "catalog.json"))
B = {b["id"]: b for b in cat["brands"]}; C = {c["id"]: c for c in cat["categories"]}
K = {c["id"]: c for c in cat["concerns"]}; I = {i["id"]: i for i in cat["ingredients"]}
catalog = [{"product": p, "brand": B.get(p["brandId"]), "category": C.get(p["categoryId"]),
            "concerns": [K[c] for c in p["concerns"] if c in K], "ingredients": [I[i] for i in p["ingredients"]["ids"] if i in I]} for p in cat["products"]]
catalog.sort(key=lambda d: d["product"]["name"].lower())
step = lambda **k: {"id": "s1", "productId": "p", "period": "AM", "order": 0, "frequency": "daily", "days": [], "createdOn": "2026-01-01", **k}
routine = lambda **k: {"id": "r1", "name": "R", "createdAt": "2026-01-01T00:00:00.000Z", "steps": [], **k}
cases = {
 "catalog": catalog, "curated": cat["curatedComparisons"],
 "shelves": ["__undefined__", None, {}, [], [{"id": "owned", "name": "Mine", "items": []}],
   [{"id": "x", "name": "N" * 50, "description": "d" * 200, "items": [{"productId": "a", "status": "empty", "addedAt": "t"}, {"productId": "a", "status": "in-use", "addedAt": "u"}]}, {"id": "x", "name": "dup", "items": []}],
   [{"id": "x", "name": "N", "items": [{"productId": "a", "status": "bad", "addedAt": "t"}]}],
   [{"id": "x", "name": "N", "items": [{"productId": "a", "status": "empty"}]}], [{"id": 1, "name": "N", "items": []}]],
 "routines": ["__undefined__", None, {"routines": [], "checkins": []},
   {"routines": [routine(isMain=True, createdAt="2026-02-01"), routine(id="r0", createdAt="2026-01-01", isMain=True), routine(id="r1", name="dupe")], "checkins": [], "selectedId": "zz", "reminders": {"enabled": True, "morning": "7:00", "evening": "22:30"}},
   {"routines": [routine(steps=[step(days=[3, 1, 1, 9, 2.0, "4", True], customLabel="c" * 80, notes=5, pairId=""), step(id="s2"), step(id="s3", period="PM", order=1.5, paused=True, pairId="s1")])], "checkins": [{"routineId": "r1", "stepId": "s1", "localDate": "2026-01-02", "kind": "flexible"}], "selectedId": "r1"},
   {"routines": [routine(steps=[step(order=True)])], "checkins": []},
   {"routines": [routine(steps=[step(createdOn="2026-1-1")])], "checkins": []},
   {"routines": [routine()], "checkins": [{"routineId": "r1", "stepId": "s", "localDate": "2026-01-01", "kind": "other"}]},
   {"routines": [routine(), routine(id="r2", createdAt="2025-01-01")], "checkins": []}],
 "recent": ["__undefined__", None, {}, [{"firstId": "a", "secondId": "b", "viewedAt": "t"}, {"firstId": "b", "secondId": "a", "viewedAt": "t"}, {"firstId": "a", "secondId": "a", "viewedAt": "t"}, 5, {"firstId": "", "secondId": "c", "viewedAt": "t"}] + [{"firstId": f"x{i}", "secondId": "y", "viewedAt": "t"} for i in range(9)]],
 "finder": [{"query": q, "concerns": c, "skinTypes": s} for q, c, s in [
   ("", [], []), ("serums", [], []), ("What can help my dry skin?", [], []), ("niacinamide serum", [], []), ("zzz qqq", [], []),
   ("glyc", ["dryness"], []), ("", ["oiliness", "dryness"], ["sensitive"]), ("Crème Ceramide", [], []), ("mask zzz", [], ["oily"]),
   ("a I SPF", [], []), ("gloss", [], []), ("clay masks weekly", [], [])]],
 "passwords": ["", "abc", "abcdefghijkl", "abcdefghij12", "abcdefghi1!x", "1234567890!@", "  "],
 "signups": [["abcdefghi1!x", "abcdefghi1!x"], ["short", "nope"], ["", ""]],
 "contacts": [{"name": " ", "email": "bad", "topic": "x", "message": "short"}, {"name": "A", "email": "a@b.co", "topic": "Accessibility", "message": "m" * 1001}, {"name": "A", "email": "a@b.co", "topic": "Partnerships", "message": "This is a long enough message."}],
 "routineOps": {"base": {"routines": [routine(isMain=True)], "checkins": []}},
 "views": [["a", "b", "1"], ["c", "d", "2"], ["b", "a", "3"], ["e", "f", "4"], ["g", "h", "5"], ["i", "j", "6"], ["k", "l", "7"], ["c", "d", "8"]],
}
json.dump(cases, open(sys.argv[1], "w"))
