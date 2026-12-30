# -*- coding: utf-8 -*-
"""One-time export of the initial point database for seeding Cloudflare KV.

Reads src/points.js (window.MAP_POINTS = {...}) and writes a JSON file in the
`wrangler kv bulk put` format:

    [ { "key": "points", "value": "<full JSON object as a string>" } ]

Usage:
    python tools/export_kv_bulk.py
    wrangler kv bulk put --binding=POINTS_KV ./dist/kv_points_bulk.json

Only the single "points" key is written, because the hosted app stores the whole
store object under one key (same as the local points.js).
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POINTS_JS = os.path.join(ROOT, "src", "points.js")
OUT_DIR = os.path.join(ROOT, "dist")
OUT = os.path.join(OUT_DIR, "kv_points_bulk.json")
KV_KEY = "points"


def main():
    if not os.path.isfile(POINTS_JS):
        raise SystemExit("missing %s" % POINTS_JS)
    text = open(POINTS_JS, encoding="utf-8").read()
    match = re.search(r"window\.MAP_POINTS\s*=\s*(\{.*\});", text, re.S)
    if not match:
        raise SystemExit("could not parse points.js payload")
    data = json.loads(match.group(1))

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump([{"key": KV_KEY, "value": json.dumps(data, ensure_ascii=False)}],
                  f, ensure_ascii=False, indent=1)

    n = sum(len(v) for k, v in data.items() if isinstance(v, list))
    print("Wrote %s  (single key '%s', %d points)" % (OUT, KV_KEY, n))


if __name__ == "__main__":
    main()