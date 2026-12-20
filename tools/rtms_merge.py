#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""rtms_collect.py 를 유형별로 나눠 돌린 결과(part_<type>.json)를 한 파일로 합친다 (GitHub Actions 병렬 수집용)

  python3 tools/rtms_merge.py --end YYYY-MM-DD --out deals_all.json part_nrg.json part_aptrent.json ...

  · 합치는 순서는 rtms_collect.py --types all 이 도는 유형 순서(TYPE_KEYS) 그대로다.
    (그래서 한 번에 돌린 수집 결과와 같은 순서가 된다.)
  · 중복 제거 규칙도 rtms_collect.py 와 같다: r["key"] 기준, 먼저 나온 것 유지.
  · meta.source · meta.months · meta.types 는 rtms_match.py 가 읽는 값이다.
"""
import argparse
import collections
import importlib.util
import json
import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def load_collect_module():
    spec = importlib.util.spec_from_file_location("rtms_collect", os.path.join(BASE_DIR, "rtms_collect.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def main():
    ap = argparse.ArgumentParser(description="rtms_collect 유형별 결과 합치기")
    ap.add_argument("--end", required=True, help="기준일 YYYY-MM-DD (asof)")
    ap.add_argument("--out", required=True, help="합친 deals JSON 경로")
    ap.add_argument("parts", nargs="+", help="part_<type>.json 파일들")
    a = ap.parse_args()

    rc = load_collect_module()
    order = {k: i for i, k in enumerate(rc.TYPE_KEYS)}

    loaded = []
    for p in a.parts:
        d = json.load(open(p, encoding="utf-8"))
        meta = d.get("meta", {})
        ts = meta.get("types") or []
        tk = ts[0] if ts else ""
        if tk not in order:
            raise SystemExit("알 수 없는 유형의 part: %s (%s)" % (p, tk))
        loaded.append((order[tk], tk, meta, d.get("deals", [])))
    loaded.sort(key=lambda x: x[0])

    months = loaded[0][2].get("months", []) if loaded else []
    recs = []
    for _, _, _, deals in loaded:
        recs.extend(deals)

    seen, uniq = set(), []
    for r in recs:
        k = r.get("key")
        if k in seen:
            continue
        seen.add(k)
        uniq.append(r)

    id2label = {v["id"]: v["label"] for v in rc.API_TYPES.values()}
    by_type = {}
    by_cat = {"sale": 0, "rent": 0}
    for r in uniq:
        api_id = r.get("api") or "NrgTrade"
        lbl = id2label.get(api_id, "상업업무용")
        s = by_type.setdefault(lbl, {"count": 0, "masked": 0, "canceled": 0})
        s["count"] += 1
        if "*" in str(r.get("jibun", "")):
            s["masked"] += 1
        if r.get("cancel"):
            s["canceled"] += 1
        cat = "rent" if (r.get("deal_category") == "rent" or api_id in rc.RENT_IDS) else "sale"
        by_cat[cat] += 1

    types = [tk for _, tk, _, _ in loaded]
    first = rc.API_TYPES[types[0]]
    meta = {
        "source": "api",
        "months": months,
        "collectedAt": loaded[-1][2].get("collectedAt") if loaded else None,
        "api": first["url"], "apiDoc": first["doc"], "csvDoc": rc.CSV_DOC,
        "lawdDoc": rc.LAWD_PATH, "lawdCount": len(rc.LAWD), "types": types,
        "apis": {rc.API_TYPES[t]["label"]: {"id": rc.API_TYPES[t]["id"], "name": rc.API_TYPES[t]["name"],
                                            "url": rc.API_TYPES[t]["url"], "doc": rc.API_TYPES[t]["doc"]}
                 for t in types},
        "asOf": a.end,
        "byType": by_type, "byCategory": by_cat,
        "count": len(uniq),
        "canceled": sum(1 for r in uniq if r.get("cancel")),
        "errors": [e for _, _, m, _ in loaded for e in (m.get("errors") or [])][:20],
        "errorCount": sum(m.get("errorCount") or 0 for _, _, m, _ in loaded),
        "calls": sum(m.get("calls") or 0 for _, _, m, _ in loaded),
    }
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump({"meta": meta, "deals": uniq}, f, ensure_ascii=False)
    print(json.dumps({"ok": True, "out": os.path.basename(a.out), "types": types, "months": months,
                      "count": len(uniq), "errors": meta["errorCount"], "byType": by_type},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
