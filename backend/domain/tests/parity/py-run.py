"""Python side of the parity harness: same cases, same operations, same JSON out."""
import json, sys
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[3]))
from domain import MISSING, shelves as sh, routines as rt, comparisons as cmp, finder as fd, tools, validation as val

cases = json.load(open(sys.argv[1]))
und = lambda v: MISSING if v == "__undefined__" else v
out = {}
out["parseShelves"] = [sh.parse_shelves(und(v)) for v in cases["shelves"]]
out["parseRoutine"] = [rt.parse_routine_data(und(v)) for v in cases["routines"]]
out["parseRecent"] = [cmp.parse_recent(und(v)) for v in cases["recent"]]
def find(c):
    r = fd.find_products(cases["catalog"], c["query"], c["concerns"], c["skinTypes"])
    return {**r, "items": [d["product"]["id"] for d in r["items"]]}
out["find"] = [find(c) for c in cases["finder"]]
out["sort"] = [[d["product"]["id"] for d in fd.sort_items(cases["catalog"], s)] for s in fd.SORTS]
out["flags"] = tools.flag_products(cases["catalog"], ["glycerin", "kaolin"])
out["alts"] = [tools.alternatives_to(cases["catalog"], d["product"]["id"]) for d in cases["catalog"]]
out["ingredientsIn"] = tools.ingredients_in(cases["catalog"])
out["strength"] = [val.password_strength(p) for p in cases["passwords"]]
out["signUp"] = [val.new_password_errors(a, b) for a, b in cases["signups"]]
out["contact"] = [val.contact_errors(**c) for c in cases["contacts"]]
n = 0
def new_id():
    global n; n += 1; return f"step-{n}"
ops = []
d = rt.parse_routine_data(cases["routineOps"]["base"])
a1 = rt.add_to_routine(d, "r1", "p1", ["AM", "PM"], "2026-12-01", new_id); ops.append(a1); d = a1["data"]
a2 = rt.add_to_routine(d, "r1", "p1", ["AM", "PM"], "2026-12-02", new_id); ops.append(a2); d = a2["data"]
a3 = rt.add_to_routine(d, "r1", "p2", ["PM"], "2026-12-02", new_id); ops.append(a3); d = a3["data"]
d = rt.update_step(d, "r1", a1["stepIds"]["AM"], {"frequency": "alternate-days", "notes": "x"}, True); ops.append(d)
d = rt.move_step(d, "r1", a3["stepIds"]["PM"], -1); ops.append(d)
step = next(r for r in d["routines"] if r["id"] == "r1")["steps"][0]
d = rt.toggle_check_in(d, "r1", step, "2026-12-03"); ops.append(d)
ops.append(rt.progress_for(d, "r1", "2026-12-05"))
ops.append([[rt.weekday_of(x), rt.is_due({**step, "frequency": "alternate-days", "createdOn": "2026-11-29"}, x)] for x in ["2026-12-01","2026-12-02","2026-12-03","2026-03-08","2026-11-01"]])
d = rt.create_routine(d, "r9", " Night ", "desc", True, "2026-12-04T00:00:00.000Z"); ops.append(d)
res, err = rt.delete_routine(d, "r9"); ops.append({"data": res, **({"error": err} if err else {})})
res, err = rt.delete_routine(rt.parse_routine_data(), "main"); ops.append({"data": res, **({"error": err} if err else {})})
d = rt.remove_step(d, "r1", a1["stepIds"]["AM"]); ops.append(d)
out["routineOps"] = ops
s = sh.parse_shelves()
sops = []
s1, added = sh.add_product(s, "owned", "p1", "2026-01-01T00:00:00.000Z"); s = s1; sops.append({"shelves": s1, "added": added})
s = sh.add_product(s, "owned", "p2", "2026-01-02T00:00:00.000Z")[0]
s = sh.add_product(s, "liked", "p2", "2026-01-03T00:00:00.000Z")[0]
s = sh.set_item_status(s, "liked", "p2", "in-use"); sops.append(s)
sops.append(sh.move_products(s, "owned", "liked", ["p1", "p2"]))
sops += [sh.new_shelf_id(s, "  Travel Kit!! "), sh.new_shelf_id(s, "Owned"), sh.new_shelf_id(s, "???")]
sops += [sh.shelf_name_error(s, "owned"), sh.shelf_name_error(s, "  "), sh.shelf_name_error(s, "x" * 41), sh.shelf_name_error(s, "New")]
s = sh.create_shelf(s, "travel", " Travel ", " bag "); s = sh.edit_shelf(s, "travel", "Trip", "d"); s = sh.edit_shelf(s, "owned", "Nope", "d"); sops.append(s)
out["shelfOps"] = sops
rec = []
for a, b, t in cases["views"]:
    rec = cmp.record_comparison(rec, a, b, t)
out["recent"] = rec
def chk(a, b):
    v = cmp.check_comparison(cases["catalog"], a, b)
    if v["state"] == "ok": return [v["state"], v["first"]["product"]["id"], v["second"]["product"]["id"]]
    if v["state"] == "same": return [v["state"], v["product"]["product"]["id"]]
    return [v["state"], v["unknownIds"], [k["product"]["id"] for k in v["known"]]]
out["check"] = [chk(a, b) for a, b in [["daily-dew","balance-serum"],["daily-dew","daily-dew"],["nope","daily-dew"],["x","y"]]]
out["similar"] = cmp.similar_comparisons(cases["curated"], cases["catalog"], cases["catalog"][1], cases["catalog"][8])
sys.stdout.write(json.dumps(out, ensure_ascii=False))
