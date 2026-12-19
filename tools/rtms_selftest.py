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
    typed = run_typed()
    out["typed"] = typed
    out["ok"] = (not errs) and typed["ok"]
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
    matched, unmatched, stats = M.match(deals, TYPED_ASSETS, "2026-12-19", source_kind="api", masked_min_eok=100.0)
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


if __name__ == "__main__":
    sys.exit(main())
