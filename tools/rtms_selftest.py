#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""rtms 파이프라인 자체검증 — 샘플 10건(실제 2026-06~11 신고분)이 매칭/미매칭으로
   규칙대로 갈라지는지 확인한다. (인증키 없이 돌아간다)

  python3 tools/rtms_selftest.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rtms_match as M

FIXTURE = json.loads(r'''{"assets": [{"id": "off-077", "sector": "office", "sub_type": "매각 철회", "name": "마곡 KG스퀘어(구. 메이플레이스", "address": "서울특별시 강서구 마곡동 759-5", "region": "기타 권역"}, {"id": "off-rst-015", "sector": "office", "sub_type": "오피스", "name": "중앙유통단지 제업무비동", "address": "서울특별시 구로구 구로동 1258", "region": "서울"}, {"id": "off-fnd-009", "sector": "office", "sub_type": "오피스", "name": "서부금융센터", "address": "서울특별시 구로구 구로동 3-25", "region": "서울"}, {"id": "off-fnd-043", "sector": "office", "sub_type": "오피스", "name": "국제전자센터", "address": "서울특별시 서초구 서초동 1445-3", "region": "서울"}, {"id": "ret-fnd-032", "sector": "retail", "sub_type": "리테일", "name": "엔터식스 강변테크노마트점", "address": "서울특별시 광진구 구의동 546-4", "region": "서울"}, {"id": "off-fnd-104", "sector": "office", "sub_type": "오피스", "name": "로즈데일빌딩", "address": "서울특별시 강남구 수서동 724", "region": "서울"}, {"id": "auc-crt-B0002112025013000047311", "sector": "retail", "sub_type": "법원경매", "name": "서울특별시 광진구 구의동 546-4 테크노-마트21 지하1층02호 근린시설", "address": "서울특별시 광진구 구의동 546-4 테크노-마트21 지하1층02호", "region": "서울"}], "deals": [{"sgg": "서울특별시 강남구 수서동", "type": "집합", "jibun": "724", "road": "광평로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 39.55, "land": null, "amt_man": 22400, "floor": 13, "buyer": "개인", "seller": "개인", "ym": "202611", "day": "25", "share": "", "built": 2000, "cancel": "", "deal_type": "중개거래", "agency": "서울 강남구", "key": "rtms-b639375af34c5059"}, {"sgg": "서울특별시 서초구 서초동", "type": "집합", "jibun": "1445-3", "road": "효령로", "zone": "일반상업", "use": "판매", "road_cond": "25m이상", "area": 20.46, "land": null, "amt_man": 10000, "floor": null, "buyer": "개인", "seller": "개인", "ym": "202611", "day": "20", "share": "", "built": 1997, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-4b29f378a27b212c"}, {"sgg": "서울특별시 구로구 구로동", "type": "집합", "jibun": "3-25", "road": "새말로", "zone": "일반상업", "use": "판매", "road_cond": "25m이상", "area": 8.42, "land": null, "amt_man": 600, "floor": null, "buyer": "개인", "seller": "법인", "ym": "202611", "day": "19", "share": "", "built": 2007, "cancel": "", "deal_type": "중개거래", "agency": "서울 구로구", "key": "rtms-2b33a60f09a0ffab"}, {"sgg": "서울특별시 구로구 구로동", "type": "집합", "jibun": "1258", "road": "경인로53길", "zone": "준공업", "use": "판매", "road_cond": "25m이상", "area": 22.68, "land": null, "amt_man": 21000, "floor": null, "buyer": "법인", "seller": "개인", "ym": "202611", "day": "18", "share": "", "built": 1996, "cancel": "", "deal_type": "중개거래", "agency": "서울 구로구", "key": "rtms-6b92fe1fcb6a00aa"}, {"sgg": "서울특별시 종로구 중학동", "type": "일반", "jibun": "1*", "road": "종로1길", "zone": "일반상업", "use": "판매", "road_cond": "25m미만", "area": 41760.7, "land": 6720.1, "amt_man": 96120860, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202610", "day": "23", "share": "", "built": 2012, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-ca5842eea995fcd6"}, {"sgg": "서울특별시 영등포구 여의도동", "type": "일반", "jibun": "2*", "road": "의사당대로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 69826.48, "land": 7570.0, "amt_man": 81120000, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202606", "day": "09", "share": "", "built": 1994, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-5c662bd68d5ad0f8"}, {"sgg": "서울특별시 광진구 구의동", "type": "집합", "jibun": "546-4", "road": "광나루로56길", "zone": "준주거", "use": "판매", "road_cond": "25m이상", "area": 9.99, "land": null, "amt_man": 500, "floor": null, "buyer": "개인", "seller": "개인", "ym": "202608", "day": "07", "share": "", "built": null, "cancel": "", "deal_type": "중개거래", "agency": "서울 광진구", "key": "rtms-f20987d4ccda9d71"}, {"sgg": "서울특별시 광진구 구의동", "type": "집합", "jibun": "546-4", "road": "광나루로56길", "zone": "준주거", "use": "업무", "road_cond": "25m이상", "area": 31.32, "land": null, "amt_man": 18750, "floor": null, "buyer": "법인", "seller": "개인", "ym": "202611", "day": "11", "share": "", "built": 1998, "cancel": "", "deal_type": "중개거래", "agency": "서울 광진구", "key": "rtms-af50bfe05f450a22"}, {"sgg": "서울특별시 강서구 마곡동", "type": "집합", "jibun": "799-2", "road": "공항대로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 30.93, "land": null, "amt_man": 20500, "floor": 11, "buyer": "법인", "seller": "개인", "ym": "202609", "day": "16", "share": "", "built": 2019, "cancel": "", "deal_type": "중개거래", "agency": "서울 강서구", "key": "rtms-4a6c30f20c929731"}, {"sgg": "서울특별시 종로구 당주동", "type": "집합", "jibun": "160", "road": "새문안로5길", "zone": "일반상업", "use": "판매", "road_cond": "25m미만", "area": 5.88, "land": null, "amt_man": 5300, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202608", "day": "20", "share": "지분", "built": 1985, "cancel": "", "deal_type": "중개거래", "agency": "서울 종로구", "key": "rtms-d327c39d519d164c"}], "expect": [{"tag": "matched", "id": "rtms-b639375af34c5059", "assetId": "off-fnd-104", "candidates": null}, {"tag": "matched", "id": "rtms-4b29f378a27b212c", "assetId": "off-fnd-043", "candidates": null}, {"tag": "matched", "id": "rtms-2b33a60f09a0ffab", "assetId": "off-fnd-009", "candidates": null}, {"tag": "matched", "id": "rtms-6b92fe1fcb6a00aa", "assetId": "off-rst-015", "candidates": null}, {"tag": "masked", "id": "rtms-ca5842eea995fcd6", "assetId": null, "candidates": null}, {"tag": "masked", "id": "rtms-5c662bd68d5ad0f8", "assetId": null, "candidates": null}, {"tag": "ambiguous", "id": "rtms-f20987d4ccda9d71", "assetId": null, "candidates": ["ret-fnd-032", "auc-crt-B0002112025013000047311"]}, {"tag": "ambiguous", "id": "rtms-af50bfe05f450a22", "assetId": null, "candidates": ["ret-fnd-032", "auc-crt-B0002112025013000047311"]}, {"tag": "samedong", "id": "rtms-4a6c30f20c929731", "assetId": null, "candidates": null}, {"tag": "nodong", "id": "rtms-d327c39d519d164c", "assetId": null, "candidates": null}]}''')


def main():
    assets = FIXTURE["assets"]
    deals = FIXTURE["deals"]
    expect = FIXTURE["expect"]
    matched, unmatched, stats = M.match(deals, assets, "2026-12-19", source_kind="archive", masked_min_eok=100.0)
    ma = {r["id"]: r for r in matched}
    uu = {r["id"]: r for r in unmatched}
    errs, rows = [], []
    for e in expect:
        tag, did = e["tag"], e["id"]
        m, u = ma.get(did), uu.get(did)
        if tag == "matched":
            ok = bool(m) and m["assetId"] == e["assetId"] and u is None
            if m and (m.get("grade") != "확정(신고)" or not m.get("source") or not m.get("asOf") or m.get("match") != "지번 일치"):
                ok = False
        elif tag == "masked":
            ok = (m is None) and bool(u) and u["reason"].startswith("지번 마스킹")
        elif tag == "ambiguous":
            ok = (m is None) and bool(u) and u["reason"].startswith("동일 지번 복수 자산") and u.get("candidates") == e["candidates"]
        else:  # samedong · nodong — 매칭 안 하고 미매칭 목록에도 넣지 않는다
            ok = (m is None) and (u is None)
        rows.append({"tag": tag, "id": did, "ok": ok,
                     "assetId": (m or {}).get("assetId"), "reason": (u or {}).get("reason")})
        if not ok:
            errs.append(rows[-1])
    out = {"ok": not errs, "sample": len(deals), "matched": len(matched), "unmatchedStored": len(unmatched),
           "stats": stats, "rows": rows, "errors": errs}
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 0 if not errs else 1


if __name__ == "__main__":
    sys.exit(main())
