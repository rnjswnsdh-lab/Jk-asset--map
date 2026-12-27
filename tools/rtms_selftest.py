#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""rtms 파이프라인 자체검증 — 샘플 10건(실제 2026-06~11 신고분)이 매칭/미매칭으로
   규칙대로 갈라지는지 확인한다. (인증키 없이 돌아간다)
   + 2026-12-19 확장분: 실제 API 응답 필드 모양으로 7개 유형(상업업무용·공장창고·토지·아파트·오피스텔·
   연립다세대·단독다가구) 수집→매칭을 검증한다(시도 보충, 마스킹 거부, 레벨·면적종류·유형 표기).

  python3 tools/rtms_selftest.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rtms_match as M
import rtms_collect as C

FIXTURE = json.loads(r'''{"assets": [{"id": "off-077", "sector": "office", "sub_type": "매각 철회", "name": "마곡 KG스퀘어(구. 메이플레이스", "address": "서울특별시 강서구 마곡동 759-5", "region": "기타 권역"}, {"id": "off-rst-015", "sector": "office", "sub_type": "오피스", "name": "중앙유통단지 제업무비동", "address": "서울특별시 구로구 구로동 1258", "region": "서울"}, {"id": "off-fnd-009", "sector": "office", "sub_type": "오피스", "name": "서부금융센터", "address": "서울특별시 구로구 구로동 3-25", "region": "서울"}, {"id": "off-fnd-043", "sector": "office", "sub_type": "오피스", "name": "국제전자센터", "address": "서울특별시 서초구 서초동 1445-3", "region": "서울"}, {"id": "ret-fnd-032", "sector": "retail", "sub_type": "리테일", "name": "엔터식스 강변테크노마트점", "address": "서울특별시 광진구 구의동 546-4", "region": "서울"}, {"id": "off-fnd-104", "sector": "office", "sub_type": "오피스", "name": "로즈데일빌딩", "address": "서울특별시 강남구 수서동 724", "region": "서울"}, {"id": "auc-crt-B0002112025013000047311", "sector": "retail", "sub_type": "법원경매", "name": "서울특별시 광진구 구의동 546-4 테크노-마트21 지하1층02호 근린시설", "address": "서울특별시 광진구 구의동 546-4 테크노-마트21 지하1층02호", "region": "서울"}], "deals": [{"sgg": "서울특별시 강남구 수서동", "type": "집합", "jibun": "724", "road": "광평로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 39.55, "land": null, "amt_man": 22400, "floor": 13, "buyer": "개인", "seller": "개인", "ym": "202611", "day": "25", "share": "", "built": 2000, "cancel": "", "deal_type": "중개거래", "agency": "서울 강남구", "key": "rtms-b639375af34c5059"}, {"sgg": "서울특별시 서초구 서초동", "type": "집합", "jibun": "1445-3", "road": "효령로", "zone": "일반상업", "use": "판매", "road_cond": "25m이상", "area": 20.46, "land": null, "amt_man": 10000, "floor": null, "buyer": "개인", "seller": "개인", "ym": "202611", "day": "20", "share": "", "built": 1997, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-4b29f378a27b212c"}, {"sgg": "서울특별시 구로구 구로동", "type": "집합", "jibun": "3-25", "road": "새말로", "zone": "일반상업", "use": "판매", "road_cond": "25m이상", "area": 8.42, "land": null, "amt_man": 600, "floor": null, "buyer": "개인", "seller": "법인", "ym": "202611", "day": "19", "share": "", "built": 2007, "cancel": "", "deal_type": "중개거래", "agency": "서울 구로구", "key": "rtms-2b33a60f09a0ffab"}, {"sgg": "서울특별시 구로구 구로동", "type": "집합", "jibun": "1258", "road": "경인로53길", "zone": "준공업", "use": "판매", "road_cond": "25m이상", "area": 22.68, "land": null, "amt_man": 21000, "floor": null, "buyer": "법인", "seller": "개인", "ym": "202611", "day": "18", "share": "", "built": 1996, "cancel": "", "deal_type": "중개거래", "agency": "서울 구로구", "key": "rtms-6b92fe1fcb6a00aa"}, {"sgg": "서울특별시 종로구 중학동", "type": "일반", "jibun": "1*", "road": "종로1길", "zone": "일반상업", "use": "판매", "road_cond": "25m미만", "area": 41760.7, "land": 6720.1, "amt_man": 96120860, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202610", "day": "23", "share": "", "built": 2012, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-ca5842eea995fcd6"}, {"sgg": "서울특별시 영등포구 여의도동", "type": "일반", "jibun": "2*", "road": "의사당대로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 69826.48, "land": 7570.0, "amt_man": 81120000, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202606", "day": "09", "share": "", "built": 1994, "cancel": "", "deal_type": "직거래", "agency": "-", "key": "rtms-5c662bd68d5ad0f8"}, {"sgg": "서울특별시 광진구 구의동", "type": "집합", "jibun": "546-4", "road": "광나루로56길", "zone": "준주거", "use": "판매", "road_cond": "25m이상", "area": 9.99, "land": null, "amt_man": 500, "floor": null, "buyer": "개인", "seller": "개인", "ym": "202608", "day": "07", "share": "", "built": null, "cancel": "", "deal_type": "중개거래", "agency": "서울 광진구", "key": "rtms-f20987d4ccda9d71"}, {"sgg": "서울특별시 광진구 구의동", "type": "집합", "jibun": "546-4", "road": "광나루로56길", "zone": "준주거", "use": "업무", "road_cond": "25m이상", "area": 31.32, "land": null, "amt_man": 18750, "floor": null, "buyer": "법인", "seller": "개인", "ym": "202611", "day": "11", "share": "", "built": 1998, "cancel": "", "deal_type": "중개거래", "agency": "서울 광진구", "key": "rtms-af50bfe05f450a22"}, {"sgg": "서울특별시 강서구 마곡동", "type": "집합", "jibun": "799-2", "road": "공항대로", "zone": "일반상업", "use": "업무", "road_cond": "25m이상", "area": 30.93, "land": null, "amt_man": 20500, "floor": 11, "buyer": "법인", "seller": "개인", "ym": "202609", "day": "16", "share": "", "built": 2019, "cancel": "", "deal_type": "중개거래", "agency": "서울 강서구", "key": "rtms-4a6c30f20c929731"}, {"sgg": "서울특별시 종로구 당주동", "type": "집합", "jibun": "160", "road": "새문안로5길", "zone": "일반상업", "use": "판매", "road_cond": "25m미만", "area": 5.88, "land": null, "amt_man": 5300, "floor": null, "buyer": "법인", "seller": "법인", "ym": "202608", "day": "20", "share": "지분", "built": 1985, "cancel": "", "deal_type": "중개거래", "agency": "서울 종로구", "key": "rtms-d327c39d519d164c"}], "expect": [{"tag": "matched", "id": "rtms-b639375af34c5059", "assetId": "off-fnd-104", "candidates": null}, {"tag": "matched", "id": "rtms-4b29f378a27b212c", "assetId": "off-fnd-043", "candidates": null}, {"tag": "matched", "id": "rtms-2b33a60f09a0ffab", "assetId": "off-fnd-009", "candidates": null}, {"tag": "matched", "id": "rtms-6b92fe1fcb6a00aa", "assetId": "off-rst-015", "candidates": null}, {"tag": "masked", "id": "rtms-ca5842eea995fcd6", "assetId": null, "candidates": null}, {"tag": "masked", "id": "rtms-5c662bd68d5ad0f8", "assetId": null, "candidates": null}, {"tag": "ambiguous", "id": "rtms-f20987d4ccda9d71", "assetId": null, "candidates": ["ret-fnd-032", "auc-crt-B0002112025013000047311"]}, {"tag": "ambiguous", "id": "rtms-af50bfe05f450a22", "assetId": null, "candidates": ["ret-fnd-032", "auc-crt-B0002112025013000047311"]}, {"tag": "samedong", "id": "rtms-4a6c30f20c929731", "assetId": null, "candidates": null}, {"tag": "nodong", "id": "rtms-d327c39d519d164c", "assetId": null, "candidates": null}]}''')


def main():
    assets = FIXTURE["assets"]
    deals = FIXTURE["deals"]
    expect = FIXTURE["expect"]
    matched, approx_matched, unmatched, stats = M.match(deals, assets, "2026-12-19", source_kind="archive", masked_min_eok=100.0)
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
    typed = run_typed()
    out["typed"] = typed
    ar = run_approx_rent()
    out["approxRent"] = ar
    mm = run_merge_missing_type()
    out["mergeMissingType"] = mm
    out["ok"] = (not errs) and typed["ok"] and ar["ok"] and mm["ok"]
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 0 if out["ok"] else 1


# ───────── 2026-12-19 확장(6개 유형) 자체검증 — probe 실응답 필드 모양 그대로 ─────────
TYPED_ASSETS = [
    {"id": "liv-t-apt", "sector": "living", "sub_type": "법원경매", "name": "무악현대 5층",
     "address": "서울특별시 종로구 무악동 82", "region": "서울"},
    {"id": "liv-t-offi", "sector": "living", "sub_type": "법원경매", "name": "운현궁 SK허브 13층",
     "address": "서울특별시 종로구 경운동 89-4", "region": "서울"},
    {"id": "liv-t-rh", "sector": "living", "sub_type": "법원경매", "name": "드림하이츠 2층",
     "address": "서울특별시 종로구 혜화동 6-20", "region": "서울"},
    {"id": "liv-t-sh", "sector": "living", "sub_type": "법원경매", "name": "옥인동 다가구",
     "address": "서울특별시 종로구 옥인동 124-3", "region": "서울"},
    {"id": "land-t-1", "sector": "land", "sub_type": "공매", "name": "구기동 산12-3 임야",
     "address": "서울특별시 종로구 구기동 산12-3", "region": "서울"},
    {"id": "log-t-1", "sector": "logistics", "sub_type": "운영중", "name": "정왕동 집합공장 2층",
     "address": "경기도 시흥시 정왕동 1288-2", "region": "경기"},
]

# (유형키, LAWD_CD, API 원본 item) — 2026-12-19 probe 실응답에서 필드 모양만 따왔다
TYPED_RAW = [
    ("apt", "11110", {"aptDong": "", "aptNm": "현대", "aptSeq": "11110-90", "bonbun": "0082", "bubun": "0000",
                      "buildYear": "2000", "buyerGbn": "개인", "cdealDay": "", "cdealType": "",
                      "dealAmount": "128,990", "dealDay": "20", "dealMonth": "11", "dealYear": "2026",
                      "dealingGbn": "중개거래", "estateAgentSggNm": "서울 종로구", "excluUseAr": "84.92",
                      "floor": "5", "jibun": "82", "rgstDate": "", "roadNm": "통일로", "sggCd": "11110",
                      "slerGbn": "개인", "umdNm": "무악동"}),
    ("offi", "11110", {"buildYear": "2005", "buyerGbn": "개인", "cdealDay": "", "cdealType": "",
                       "dealAmount": "43,700", "dealDay": "18", "dealMonth": "11", "dealYear": "2026",
                       "dealingGbn": "중개거래", "estateAgentSggNm": "서울 종로구", "excluUseAr": "49.68",
                       "floor": "13", "jibun": "89-4", "offiNm": "운현궁 에스케이 허브", "sggCd": "11110",
                       "sggNm": "종로구", "slerGbn": "개인", "umdNm": "경운동"}),
    ("rh", "11110", {"buildYear": "1994", "buyerGbn": "개인", "cdealDay": "", "cdealType": "",
                     "dealAmount": "35,500", "dealDay": "27", "dealMonth": "11", "dealYear": "2026",
                     "dealingGbn": "중개거래", "estateAgentSggNm": "서울 성북구, 서울 종로구",
                     "excluUseAr": "54.63", "floor": "2", "houseType": "연립", "jibun": "6-20",
                     "landAr": "45.833", "mhouseNm": "드림하이츠", "rgstDate": "", "sggCd": "11110",
                     "slerGbn": "개인", "umdNm": "혜화동"}),
    ("sh", "11110", {"buildYear": "1998", "buyerGbn": "개인", "cdealDay": "", "cdealType": "",
                     "dealAmount": "170,000", "dealDay": "16", "dealMonth": "11", "dealYear": "2026",
                     "dealingGbn": "중개거래", "estateAgentSggNm": "서울 종로구", "houseType": "다가구",
                     "jibun": "124-3", "plottageAr": "124.3", "sggCd": "11110", "slerGbn": "개인",
                     "totalFloorAr": "269.4", "umdNm": "옥인동"}),
    ("sh", "11110", {"buildYear": "1994", "buyerGbn": "법인", "cdealDay": "", "cdealType": "",
                     "dealAmount": "2,200,000", "dealDay": "20", "dealMonth": "11", "dealYear": "2026",
                     "dealingGbn": "중개거래", "estateAgentSggNm": "서울 용산구, 서울 중구", "houseType": "다가구",
                     "jibun": "1**", "plottageAr": "293.2", "sggCd": "11110", "slerGbn": "개인",
                     "totalFloorAr": "880.67", "umdNm": "재동"}),   # 지번 마스킹 → 절대 매칭 금지
    ("land", "11110", {"cdealDay": "", "cdealType": "", "dealAmount": "5,050", "dealArea": "1360.07",
                       "dealDay": "20", "dealMonth": "11", "dealYear": "2026", "dealingGbn": "직거래",
                       "estateAgentSggNm": "", "jibun": "산12-3", "jimok": "임야", "landUse": "자연녹지지역",
                       "sggCd": "11110", "sggNm": "종로구", "shareDealingType": "지분", "umdNm": "구기동"}),
    ("land", "11110", {"cdealDay": "", "cdealType": "", "dealAmount": "1,500,000", "dealArea": "990.0",
                       "dealDay": "11", "dealMonth": "11", "dealYear": "2026", "dealingGbn": "직거래",
                       "estateAgentSggNm": "", "jibun": "산*", "jimok": "임야", "landUse": "자연녹지지역",
                       "sggCd": "11110", "sggNm": "종로구", "shareDealingType": "", "umdNm": "구기동"}),
    ("indu", "41390", {"buildYear": "2003", "buildingAr": "216.49", "buildingType": "집합",
                       "buildingUse": "공장", "buyerGbn": "개인", "cdealDay": "", "cdealType": "",
                       "dealAmount": "27,000", "dealDay": "23", "dealMonth": "11", "dealYear": "2026",
                       "dealingGbn": "중개거래", "estateAgentSggNm": "경기 시흥시", "floor": "2",
                       "jibun": "1288-2", "landUse": "일반공업", "plottageAr": "", "sggCd": "41390",
                       "sggNm": "시흥시", "shareDealingType": "", "slerGbn": "법인", "umdNm": "정왕동"}),
    ("indu", "41390", {"buildYear": "", "buildingAr": "1499.96", "buildingType": "일반",
                       "buildingUse": "공장", "buyerGbn": "법인", "cdealDay": "", "cdealType": "",
                       "dealAmount": "385,500", "dealDay": "17", "dealMonth": "11", "dealYear": "2026",
                       "dealingGbn": "중개거래", "estateAgentSggNm": "경기 시흥시", "floor": "",
                       "jibun": "1***", "landUse": "일반공업", "plottageAr": "1717.5", "sggCd": "41390",
                       "sggNm": "시흥시", "shareDealingType": "", "slerGbn": "법인", "umdNm": "정왕동"}),
]


def run_typed():
    import tempfile, shutil
    errs = []
    deals = []
    for tk, lawd, raw in TYPED_RAW:
        deals.append(C.api_item_to_rec(tk, raw, lawd))
    # sgg 보충(시도) — API sggNm 은 시도가 없다
    sggs = [d["sgg"] for d in deals]
    if not all(s.startswith(("서울특별시", "경기도")) for s in sggs):
        errs.append({"check": "sgg_sido", "found": sggs})
    matched, approx_matched, unmatched, stats = M.match(deals, TYPED_ASSETS, "2026-12-19", source_kind="api", masked_min_eok=100.0)
    ma = {r["assetId"]: r for r in matched}
    uu = {r["id"]: r for r in unmatched}

    def chk(cond, name, extra=None):
        if not cond:
            errs.append({"check": name, **(extra or {})})

    # 아파트
    a = ma.get("liv-t-apt")
    chk(bool(a), "apt_matched")
    if a:
        chk(a["type"] == "아파트" and a["api"] == "AptTradeDev", "apt_type", a)
        chk(a["level"] == "집합(호별)" and a["isPartial"] is True, "apt_level")
        chk(a["areaKind"] == "전용면적" and a["sqm"] == 84.92, "apt_area")
        chk(a["bldgNm"] == "현대" and a.get("aptSeq") == "11110-90", "apt_name")
        chk(a["grade"] == "확정(신고)" and a["asOf"] == "2026-12-19" and "RTMSDataSvcAptTradeDev" in a["source"], "apt_source")
        chk(a["date"] == "2026-11-20" and a["price"] == 12.9, "apt_price")
    # 오피스텔
    o = ma.get("liv-t-offi")
    chk(bool(o) and o["type"] == "오피스텔" and o["level"] == "집합(호별)" and o["bldgNm"] == "운현궁 에스케이 허브", "offi")
    # 연립다세대
    r = ma.get("liv-t-rh")
    chk(bool(r) and r["type"] == "연립다세대" and r["houseType"] == "연립" and r["sqm"] == 54.63 and r["land"] == 45.833, "rh")
    # 단독다가구(지번 비마스킹 1건은 매칭 · 마스킹 1건은 불매칭)
    s = ma.get("liv-t-sh")
    chk(bool(s) and s["type"] == "단독다가구" and s["level"] == "일반(건물)" and s["isPartial"] is False, "sh")
    chk(bool(s) and s["areaKind"] == "연면적" and s["sqm"] == 269.4 and s["land"] == 124.3, "sh_area")
    # 토지(비마스킹 1건 매칭 · 마스킹 1건은 unmatched 저장(150억))
    l = ma.get("land-t-1")
    chk(bool(l) and l["type"] == "토지" and l["level"] == "토지(필지)" and l["isPartial"] is False, "land")
    chk(bool(l) and l["areaKind"] == "토지면적" and l["sqm"] == 1360.07 and l["jimok"] == "임야", "land_area")
    # 공장창고(집합 비마스킹 매칭 · 일반 마스킹 불매칭)
    i = ma.get("log-t-1")
    chk(bool(i) and i["type"] == "공장창고" and i["level"] == "집합(호별)" and i["areaKind"] == "건물면적" and i["sqm"] == 216.49, "indu")
    # 마스킹 거래는 매칭 0 — 단독다가구 마스킹(220억)·토지 마스킹(150억)은 100억 이상이라 unmatched 에 남고,
    # 공장창고 마스킹(38.55억)은 100억 미만이라 미매칭 목록에도 안 남는다(건수는 byType.reasons 에만).
    chk(len(matched) == 6, "matched_count", {"matched": len(matched), "ids": [x["assetId"] for x in matched]})
    land_unm = [u for u in unmatched if u.get("type") == "토지"]
    chk(len(land_unm) == 1 and land_unm[0]["reason"].startswith("지번 마스킹") and land_unm[0]["jibun"] == "산*", "land_masked_unmatched", land_unm)
    sh_unm = [u for u in unmatched if u.get("type") == "단독다가구"]
    chk(len(sh_unm) == 1 and sh_unm[0]["reason"].startswith("지번 마스킹") and sh_unm[0]["jibun"] == "1**", "sh_masked_unmatched", sh_unm)
    chk(all(u.get("type") != "공장창고" for u in unmatched), "indu_masked_not_stored")
    chk(stats["byType"].get("아파트", {}).get("matched") == 1 and stats["byType"].get("토지", {}).get("reasons", {}).get("지번 마스킹") == 1, "byType_stats")

    # 키 안정성: 상업업무용(NrgTrade)은 api 필드가 있어도 기존 키와 같고, 새 유형은 유형 코드가 키에 들어간다
    k1 = C.deal_key({"sgg": "서울특별시 종로구 경운동", "type": "집합", "jibun": "89-4", "ym": "202611", "day": "18",
                     "amt_man": 43700, "area": 49.68, "floor": 13, "built": 2005, "use": "-", "api": "NrgTrade"})
    k2 = C.deal_key({"sgg": "서울특별시 종로구 경운동", "type": "집합", "jibun": "89-4", "ym": "202611", "day": "18",
                     "amt_man": 43700, "area": 49.68, "floor": 13, "built": 2005, "use": "-"})
    k3 = C.deal_key({"sgg": "서울특별시 종로구 경운동", "type": "집합", "jibun": "89-4", "ym": "202611", "day": "18",
                     "amt_man": 43700, "area": 49.68, "floor": 13, "built": 2005, "use": "오피스텔", "api": "OffiTrade"})
    chk(k1 == k2 and k1 != k3, "key_stability", {"k1": k1, "k2": k2, "k3": k3})

    # 구버전 캐시(시도 없는 sgg "종로구 낙원동", api 없음)를 읽을 때 보정되는지 — 네트워크 없는 캐시 히트 경로
    tmp = tempfile.mkdtemp(prefix="rtms_selftest_")
    try:
        old = {"lawd": "11110", "ym": "202611", "total": 1, "deals": [
            {"sgg": "종로구 낙원동", "type": "일반", "jibun": "1**", "use": "판매", "area": 100.0, "land": 50.0,
             "amt_man": 1000, "ym": "202611", "day": "3", "api": "", "key": "rtms-old"}]}
        json.dump(old, open(os.path.join(tmp, "11110_202611.json"), "w", encoding="utf-8"), ensure_ascii=False)
        out, info = C.collect_api("dummy", ["11110"], ["202611"], tmp, types=["nrg"])
        ok_fix = (info["calls"] == 0 and bool(out) and out[0]["sgg"] == "서울특별시 종로구 낙원동"
                  and out[0]["api"] == "NrgTrade" and out[0]["key"] != "rtms-old" and out[0]["key"].startswith("rtms-"))
        chk(ok_fix, "old_cache_fix", out[:1])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    return {"ok": not errs, "sample": len(deals), "matched": len(matched), "unmatchedStored": len(unmatched),
            "byType": stats["byType"], "errors": errs}


# ───────── 2026-12-19 추가: 지번 마스킹 추정 매칭(면적·연도 대조) + 전월세 2종(AptRent·OffiRent) ─────────
def run_approx_rent():
    errs = []

    def chk(cond, name, extra=None):
        if not cond:
            errs.append({"check": name, **(extra or {})})

    def A(aid, name, addr, facts):
        return {"id": aid, "sector": "office", "sub_type": "오피스", "name": name,
                "address": addr, "region": "서울", "scale_info": "", "notes": "",
                "facts": json.dumps(facts, ensure_ascii=False)}

    assets = [
        A("apx-1", "낙원빌딩", "서울특별시 종로구 낙원동 123-4",
          [{"label": "대지면적", "value": "499.2㎡(151평)"}, {"label": "연면적", "value": "889.59㎡"},
           {"label": "사용승인일", "value": "1981-04-20"}, {"label": "용도지역", "value": "일반상업지역"}]),
        A("apx-other", "다른번지", "서울특별시 종로구 낙원동 2-1",
          [{"label": "대지면적", "value": "499.2㎡"}, {"label": "연면적", "value": "889.59㎡"}]),
        A("apx-m1", "명륜1", "서울특별시 종로구 명륜동 5-1", [{"label": "대지면적", "value": "200㎡"}]),
        A("apx-m2", "명륜2", "서울특별시 종로구 명륜동 5-2", [{"label": "대지면적", "value": "200㎡"}]),
        A("apx-amb1", "익선1", "서울특별시 종로구 익선동 1-1", [{"label": "대지면적", "value": "100㎡"}]),
        A("apx-amb2", "익선2", "서울특별시 종로구 익선동 1-2", [{"label": "대지면적", "value": "100㎡"}]),
        A("apx-amb3", "익선3", "서울특별시 종로구 익선동 1-3", [{"label": "대지면적", "value": "100㎡"}]),
        A("apx-amb4", "익선4", "서울특별시 종로구 익선동 1-4", [{"label": "대지면적", "value": "100㎡"}]),
        {"id": "liv-aptrent1", "sector": "living", "sub_type": "법원경매", "name": "창신쌍용1",
         "address": "서울특별시 종로구 창신동 702", "region": "서울"},
        {"id": "liv-offirent1", "sector": "living", "sub_type": "법원경매", "name": "휴스턴오피스텔",
         "address": "서울특별시 종로구 원남동 66-60", "region": "서울"},
        {"id": "liv-offirent2", "sector": "living", "sub_type": "법원경매", "name": "리마크빌",
         "address": "서울특별시 종로구 숭인동 200-16", "region": "서울"},
    ]

    # 마스킹 거래 4건: ① 1곳 추정매칭 ② 면적 밖(불매칭) ③ 후보 2곳(2레코드) ④ 후보 4곳(제외)
    sale_deals = [
        {"sgg": "서울특별시 종로구 낙원동", "type": "일반", "jibun": "1**", "zone": "일반상업", "use": "판매",
         "area": 889.59, "land": 499.2, "amt_man": 1600000, "built": 1981, "ym": "202611", "day": "20",
         "api": "NrgTrade", "key": "rtms-apx-hit", "cancel": ""},
        {"sgg": "서울특별시 종로구 낙원동", "type": "일반", "jibun": "1**", "zone": "일반상업", "use": "판매",
         "area": 950.0, "land": 499.2, "amt_man": 1200000, "built": 1981, "ym": "202611", "day": "21",
         "api": "NrgTrade", "key": "rtms-apx-miss", "cancel": ""},
        {"sgg": "서울특별시 종로구 명륜동", "type": "", "jibun": "5**", "zone": "", "use": "대", "jimok": "대",
         "area": 200.0, "land": 200.0, "amt_man": 300000, "built": None, "ym": "202611", "day": "22",
         "api": "LandTrade", "key": "rtms-apx-two", "cancel": ""},
        {"sgg": "서울특별시 종로구 익선동", "type": "", "jibun": "1**", "zone": "", "use": "대", "jimok": "대",
         "area": 100.0, "land": 100.0, "amt_man": 200000, "built": None, "ym": "202611", "day": "23",
         "api": "LandTrade", "key": "rtms-apx-amb", "cancel": ""},
    ]

    # 전월세 2종 — probe XML 실응답 필드 모양 그대로
    rent_deals = [
        C.api_item_to_rec("aptrent", {"aptNm": "창신쌍용1", "aptSeq": "11110-37", "buildYear": "1992",
            "contractTerm": "26.12~28.12", "contractType": "신규", "dealDay": "19", "dealMonth": "11",
            "dealYear": "2026", "deposit": "33,000", "excluUseAr": "79.87", "floor": "4", "jibun": "702",
            "monthlyRent": "0", "preDeposit": " ", "preMonthlyRent": " ", "roadnm": "동망산길 19",
            "sggCd": "11110", "umdNm": "창신동", "useRRRight": " "}, "11110"),
        C.api_item_to_rec("offirent", {"offiNm": "휴스턴오피스텔 창경궁", "buildYear": "2023", "contractTerm": " ",
            "contractType": " ", "dealDay": "10", "dealMonth": "11", "dealYear": "2026", "deposit": "23,000",
            "excluUseAr": "19.33", "floor": "9", "jibun": "66-60", "monthlyRent": "0", "preDeposit": " ",
            "preMonthlyRent": " ", "sggCd": "11110", "sggNm": "종로구", "umdNm": "원남동",
            "useRRRight": " "}, "11110"),
        C.api_item_to_rec("offirent", {"offiNm": "리마크빌 종로", "buildYear": "2026", "contractTerm": "26.12~27.12",
            "contractType": "신규", "dealDay": "9", "dealMonth": "11", "dealYear": "2026", "deposit": "2,000",
            "excluUseAr": "40.83", "floor": "18", "jibun": "200-16", "monthlyRent": "236", "preDeposit": " ",
            "preMonthlyRent": " ", "sggCd": "11110", "sggNm": "종로구", "umdNm": "숭인동",
            "useRRRight": " "}, "11110"),
    ]
    chk(rent_deals[0]["sgg"] == "서울특별시 종로구 창신동" and rent_deals[0]["deal_category"] == "rent", "aptrent_rec", rent_deals[0])
    chk(rent_deals[1]["sgg"] == "서울특별시 종로구 원남동" and rent_deals[1]["deal_category"] == "rent", "offirent_rec", rent_deals[1])
    chk(rent_deals[2]["monthly_rent"] == 236 and rent_deals[2]["deposit"] == 2000, "offirent_values", rent_deals[2])
    chk(rent_deals[0]["key"] != rent_deals[1]["key"] and rent_deals[1]["key"] != rent_deals[2]["key"], "rent_key_unique")

    deals = sale_deals + rent_deals
    matched, approx_matched, unmatched, stats = M.match(deals, assets, "2026-12-19", source_kind="api",
                                                        masked_min_eok=100.0, approx_max_candidates=3)
    m_by_id = {r["id"]: r for r in matched}
    a_by_deal = {}
    for r in approx_matched:
        a_by_deal.setdefault(r["dealId"], []).append(r)

    # ① 추정 매칭 1곳 — grade·matchKind·candidateCount·matchFields
    hit = a_by_deal.get("rtms-apx-hit", [])
    chk(len(hit) == 1 and hit[0]["assetId"] == "apx-1", "approx_hit", hit)
    if hit:
        h = hit[0]
        chk(h["grade"] == "추정(면적·연도 대조)" and h["matchKind"] == "approx", "approx_grade", h)
        chk(h["candidateCount"] == 1 and h["candidateRank"] == 1 and h["matchFields"] == ["지번 앞자리", "대지면적", "건물연면적", "건축년도", "용도지역", "산 아님"], "approx_fields", h)
        chk(h["id"] != "rtms-apx-hit" and h["dealId"] == "rtms-apx-hit" and h["type"] == "상업업무용", "approx_id", h)
        chk(h["price"] == 160.0 and h["sqm"] == 889.59 and h["isPartial"] is False, "approx_values", h)
    chk("rtms-apx-hit" not in m_by_id, "approx_not_in_confirmed")
    chk(all(r.get("matchKind") != "approx" and r.get("grade") == "확정(신고)" for r in matched), "confirmed_clean", matched)

    # ② 면적 밖 → 추정 불매칭, 100억 이상이라 unmatched 저장
    chk(len(a_by_deal.get("rtms-apx-miss", [])) == 0, "approx_miss")
    um = {r["id"]: r for r in unmatched}
    chk("rtms-apx-miss" in um and um["rtms-apx-miss"]["reason"].startswith("지번 마스킹"), "approx_miss_unmatched", um.get("rtms-apx-miss"))

    # ③ 토지 후보 2곳 → 레코드 2건 · candidateCount 2
    two = a_by_deal.get("rtms-apx-two", [])
    chk(len(two) == 2 and all(x["candidateCount"] == 2 for x in two), "approx_two_candidates", two)
    chk(sorted(x["candidateRank"] for x in two) == [1, 2] and sorted(x["assetId"] for x in two) == ["apx-m1", "apx-m2"], "approx_two_ranks", two)

    # ④ 후보 4곳 → 제외(approx 0), 모호 제외 카운트
    chk(len(a_by_deal.get("rtms-apx-amb", [])) == 0, "approx_ambiguous_excluded")
    chk(stats["reasons"].get("추정 후보 다수(제외)") == 1, "approx_ambiguous_count", stats["reasons"])
    chk(stats["approxDeals"] == 2 and stats["approxRecords"] == 3 and stats["approxAssets"] == 3, "approx_stats", stats)

    # 전월세 3건 확정 매칭 + 매매 0건 확정(마스킹)
    chk(len(matched) == 3, "rent_matched_count", {"matched": [(x["id"], x.get("type")) for x in matched]})
    ra = [r for r in matched if r.get("api") == "AptRent"]
    chk(len(ra) == 1 and ra[0]["assetId"] == "liv-aptrent1", "aptrent_match", ra)
    if ra:
        r = ra[0]
        chk(r["type"] == "아파트전월세" and r["dealCategory"] == "rent" and r["level"] == "집합(호별)" and r["isPartial"] is True, "aptrent_type", r)
        chk(r["deposit"] == 3.3 and r["depositMan"] == 33000 and r["monthlyRent"] == 0 and r["rentType"] == "전세", "aptrent_rent", r)
        chk(r["price"] is None and r["ppp"] is None and r["sqm"] == 79.87 and r["bldgNm"] == "창신쌍용1", "aptrent_price", r)
        chk(r["grade"] == "확정(신고)" and r["match"] == "지번 일치" and "RTMSDataSvcAptRent" in r["source"], "aptrent_grade", r)
        chk(r["contractTerm"] == "26.12~28.12" and r["contractType"] == "신규" and r.get("aptSeq") == "11110-37", "aptrent_contract", r)
    oo = [r for r in matched if r.get("api") == "OffiRent"]
    chk(len(oo) == 2, "offirent_match", oo)
    o1 = [r for r in oo if r["assetId"] == "liv-offirent1"]
    o2 = [r for r in oo if r["assetId"] == "liv-offirent2"]
    chk(bool(o1) and o1[0]["type"] == "오피스텔전월세" and o1[0]["dealCategory"] == "rent" and o1[0]["deposit"] == 2.3 and o1[0]["rentType"] == "전세", "offirent_jeonse", o1)
    chk(bool(o2) and o2[0]["deposit"] == 0.2 and o2[0]["monthlyRent"] == 236 and o2[0]["rentType"] == "월세", "offirent_wolse", o2)
    chk(stats["byType"].get("아파트전월세", {}).get("matched") == 1 and stats["byType"].get("오피스텔전월세", {}).get("matched") == 2, "rent_byType", stats["byType"])

    return {"ok": not errs, "matched": len(matched), "approxRecords": len(approx_matched), "unmatchedStored": len(unmatched),
            "approxByType": stats["approxByType"], "errors": errs}


# ───────── 2026-12-27 추가: 한 유형이 빠진(수집 실패) 실행의 merge 회귀 검증 ─────────
def run_merge_missing_type():
    """아파트전월세(aptrent)가 빠진 실행이 기존 파일에 merge 돼도 meta.assets 가 줄지 않는지.
    ① 아파트 매매 + 아파트전월세가 같은 자산(liv-t-apt)에 매칭된 파일을 만들고
    ② 아파트전월세 없이 새 아파트 매매 1건만 들어온 실행을 돌린 뒤 → meta.assets['liv-t-apt'].types 에
       아파트전월세가 그대로 남아 있어야 한다(수정 전에는 이번 실행 요약이 덮어써 전월세 건수가 사라졌다).
    """
    import shutil, subprocess, tempfile
    errs = []

    def chk(cond, name, extra=None):
        if not cond:
            errs.append({"check": name, **(extra or {})})

    apt_raw = [raw for tk, _, raw in TYPED_RAW if tk == "apt"][0]
    apt_raw2 = dict(apt_raw)
    apt_raw2.update({"dealDay": "21", "dealAmount": "130,000"})
    rent_raw = {"aptNm": "무악현대", "aptSeq": "11110-90", "buildYear": "2000", "contractTerm": "26.12~27.12",
                "contractType": "신규", "dealDay": "22", "dealMonth": "11", "dealYear": "2026",
                "deposit": "45,000", "excluUseAr": "84.92", "floor": "5", "jibun": "82", "monthlyRent": "0",
                "preDeposit": " ", "preMonthlyRent": " ", "roadnm": "통일로", "sggCd": "11110",
                "umdNm": "무악동", "useRRRight": " "}
    apt_deal = C.api_item_to_rec("apt", apt_raw, "11110")
    apt_deal2 = C.api_item_to_rec("apt", apt_raw2, "11110")
    rent_deal = C.api_item_to_rec("aptrent", rent_raw, "11110")

    tmp = tempfile.mkdtemp(prefix="rtms_merge_selftest_")
    try:
        assets_path = os.path.join(tmp, "assets.json")
        json.dump([{k: (a.get(k, "") or "") for k in ("id", "sector", "sub_type", "name", "address", "region",
                                                      "scale_info", "notes", "facts")} for a in TYPED_ASSETS],
                  open(assets_path, "w", encoding="utf-8"), ensure_ascii=False)
        all_path = os.path.join(tmp, "deals_all.json")
        nor_path = os.path.join(tmp, "deals_no_aptrent.json")
        dm = {"source": "api", "months": ["202611", "202612"]}
        json.dump({"meta": dm, "deals": [apt_deal, rent_deal]},
                  open(all_path, "w", encoding="utf-8"), ensure_ascii=False)
        json.dump({"meta": dm, "deals": [apt_deal, apt_deal2]},
                  open(nor_path, "w", encoding="utf-8"), ensure_ascii=False)
        out = os.path.join(tmp, "rtms_deals_2026.json")
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rtms_match.py")

        def run(deals_path):
            r = subprocess.run([sys.executable, script, "--deals", deals_path, "--assets", assets_path,
                                "--out", out, "--asof", "2026-12-27"], capture_output=True, text=True)
            chk(r.returncode == 0, "merge_run_rc", {"rc": r.returncode, "err": (r.stderr or "")[-300:]})
            return json.load(open(out, encoding="utf-8"))

        d1 = run(all_path)
        e1 = d1["meta"]["assets"].get("liv-t-apt", {})
        chk(e1.get("dealCount") == 2 and (e1.get("types") or {}) == {"아파트": 1, "아파트전월세": 1},
            "merge_first_run_assets", {"types": e1.get("types"), "dealCount": e1.get("dealCount")})

        # ② 아파트전월세가 빠지고 새 아파트 매매 1건이 추가된 실행 — deals 배열은 기존 전월세 기록 유지,
        #    meta.assets 요약도 그 유형을 잃지 않아야 한다(수정 전: types == {'아파트': 2} → 전월세 소실).
        d2 = run(nor_path)
        e2 = d2["meta"]["assets"].get("liv-t-apt", {})
        chk((e2.get("types") or {}).get("아파트전월세") == 1, "merge_keeps_missing_type",
            {"types": e2.get("types"), "dealCount": e2.get("dealCount")})
        chk(e2.get("dealCount") == 3 and (e2.get("types") or {}).get("아파트") == 2, "merge_recounts_all_deals",
            {"types": e2.get("types"), "dealCount": e2.get("dealCount")})
        chk(d2["meta"]["counts"]["byType"].get("아파트전월세", {}).get("deals") == 1, "merge_byType_kept",
            d2["meta"]["counts"]["byType"].get("아파트전월세"))
        chk(sum(sum((e.get("types") or {}).values()) for e in d2["meta"]["assets"].values()) == len(d2["deals"]),
            "merge_assets_sum_equals_deals",
            {"sum": sum(sum((e.get("types") or {}).values()) for e in d2["meta"]["assets"].values()),
             "deals": len(d2["deals"])})
        st = d2["meta"]["counts"].get("lastRun", {}).get("stats", {})
        chk(st.get("deals") == 2 and st.get("matched") == 2, "merge_lastRun_this_run",
            {"deals": st.get("deals"), "matched": st.get("matched")})
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return {"ok": not errs, "errors": errs}


if __name__ == "__main__":
    sys.exit(main())
