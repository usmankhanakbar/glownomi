"""Compares ts.json (frontend TypeScript) with py.json (backend Python). Exit code 1 on any difference."""
import json
import sys

ts, py = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
problems = []


def diff(a, b, path):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in set(a) | set(b):
            if k not in a or k not in b:
                problems.append(f"missing key {path}.{k}")
            else:
                diff(a[k], b[k], f"{path}.{k}")
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            problems.append(f"length {path}: {len(a)} vs {len(b)}")
        for i, (x, y) in enumerate(zip(a, b)):
            diff(x, y, f"{path}[{i}]")
    elif a != b or isinstance(a, bool) != isinstance(b, bool):
        problems.append(f"value {path}: {a!r} vs {b!r}")


for key in ts:
    diff(ts[key], py.get(key), key)
print(f"{len(ts)} sections compared, {len(problems)} differences")
for p in problems[:50]:
    print(" ", p)
sys.exit(1 if problems else 0)
