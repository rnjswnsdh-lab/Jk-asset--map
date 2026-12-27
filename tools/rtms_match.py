#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""국토부 부동산 매매·전월세 실거래(rtms) → assets 지번 매칭기 (rtms_match)

대상 유형 (상업업무용 + 2026-12-19 확장 6종 + 전월세 2종)
  상업업무용 NrgTrade · 공장창고 InduTrade · 토지 LandTrade · 아파트 AptTradeDev ·
  오피스텔 OffiTrade · 연립다세대 RHTrade2 · 단독다가구 SHTrade ·
  아파트전월세 AptRent · 오피스텔전월세 OffiRent

원칙 (2026-12-19 준오님 지시)
  · 지번을 정규화(시도·시군구·동·번지, '산' 여부)한 뒤 assets 의 주소에서 뽑은 지번과
    '완전 일치'할 때만 확정 매칭한다(grade 확정(신고) · matchKind exact · deals 배열).
  · 같은 지번에 자산이 2건 이상이면(동일치) 자동 반영하지 않고 unmatched 로 남긴다.
  · 같은 동에 자산이 있지만 번지가 다르면 unmatched(같은 동·다른 번지)로 센다.
  · 지번이 마스킹된 거래('1**'·'산*'·'*')는 지번을 확정할 수 없다.
    → 2026-12-19 추가: 면적·건축년도·용도지역/지목이 모두 대조되는 자산이 1~3곳이면
      '추정(면적·연도 대조)' 등급(matchKind approx · candidateCount · matchFields)으로
      별도 approx 배열에만 기록한다. 확정(deals)·comps 에는 절대 섞지 않는다.
      조건: 같은 시도·시군구·법정동 + 지번 앞자리·산 여부 일치 + 대지면적 ±2% +
            건물연면적 ±2%(건물 유형만; 토지는 면적만) + 건축년도 ±1년(양쪽 확인 시) +
            용도지역/지목(양쪽 확인 시). 후보가 approx_max_candidates(기본 3)곳을 넘으면 제외.
  · 각 거래 레코드에 유형(type), 거래구분(dealCategory sale/rent), source, asOf, grade를 붙인다.
  · 전월세 2종(AptRent·OffiRent)은 dealCategory="rent" · deposit(억원) · monthlyRent(만원) · rentType(전세/월세)로
    구분하고 매매가(price·ppp)는 비운다. 매매는 dealCategory="sale".

출력 파일(추가·갱신 전용, 기존 comps 를 덮어쓰지 않음):
  data/rtms_deals_{YYYY}.json  — meta, deals(확정 매칭), approx(추정 매칭), unmatched(미매칭), assets(자산별 요약)

사용 예
  python3 tools/rtms_match.py --deals work/deals.json --assets work/assets.json \
      --out data/rtms_deals_2026.json --asof 2026-12-19
"""
import argparse
import collections
import datetime as dt
import json
import os
import re
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(BASE_DIR)
SCHEMA = "rtms-deals-v1"
PY = 3.305785  # ㎡ → 평

SRC_LABEL = "국토교통부 실거래가 공개시스템 상업업무용 매매 신고"
API_DOC = "https://www.data.go.kr/data/15126463/openapi.do"
API_URL = "https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade"
CSV_DOC = "https://rt.molit.go.kr/pt/xls/xls.do"

# 2026-12-19 확장 — 유형 코드별 라벨·출처·면적 종류 (api 필드가 없는 기존 시드/CSV 레코드는 NrgTrade)
API_INFO = {
    "NrgTrade": {
        "label": "상업업무용", "areaKind": "건물면적",
        "src": "국토교통부 실거래가 공개시스템 상업업무용 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade",
        "doc": "https://www.data.go.kr/data/15126463/openapi.do",
        "name": "국토교통부_상업업무용 부동산 매매 실거래가 자료"},
    "InduTrade": {
        "label": "공장창고", "areaKind": "건물면적",
        "src": "국토교통부 실거래가 공개시스템 공장·창고 등 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade",
        "doc": "https://www.data.go.kr/data/15126470/openapi.do",
        "name": "국토교통부_공장 및 창고 등 부동산 매매 실거래가 자료"},
    "LandTrade": {
        "label": "토지", "areaKind": "토지면적",
        "src": "국토교통부 실거래가 공개시스템 토지 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade",
        "doc": "https://www.data.go.kr/data/15126466/openapi.do",
        "name": "국토교통부_토지 매매 실거래가 자료"},
    "AptTradeDev": {
        "label": "아파트", "areaKind": "전용면적",
        "src": "국토교통부 실거래가 공개시스템 아파트 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev",
        "doc": "https://www.data.go.kr/data/15126468/openapi.do",
        "name": "국토교통부_아파트 매매 실거래가 상세 자료"},
    "OffiTrade": {
        "label": "오피스텔", "areaKind": "전용면적",
        "src": "국토교통부 실거래가 공개시스템 오피스텔 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade",
        "doc": "https://www.data.go.kr/data/15126464/openapi.do",
        "name": "국토교통부_오피스텔 매매 실거래가 자료"},
    "RHTrade2": {
        "label": "연립다세대", "areaKind": "전용면적",
        "src": "국토교통부 실거래가 공개시스템 연립다세대 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2",
        "doc": "https://www.data.go.kr/data/15126467/openapi.do",
        "name": "국토교통부_연립다세대 매매 실거래가 자료"},
    "SHTrade": {
        "label": "단독다가구", "areaKind": "연면적",
        "src": "국토교통부 실거래가 공개시스템 단독/다가구 매매 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade",
        "doc": "https://www.data.go.kr/data/15126465/openapi.do",
        "name": "국토교통부_단독/다가구 매매 실거래가 자료"},
    "AptRent": {
        "label": "아파트전월세", "areaKind": "전용면적", "rent": True,
        "src": "국토교통부 실거래가 공개시스템 아파트 전월세 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent",
        "doc": "https://www.data.go.kr/data/15126474/openapi.do",
        "name": "국토교통부_아파트 전월세 실거래가 자료"},
    "OffiRent": {
        "label": "오피스텔전월세", "areaKind": "전용면적", "rent": True,
        "src": "국토교통부 실거래가 공개시스템 오피스텔 전월세 신고",
        "url": "https://apis.data.go.kr/1613000/RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent",
        "doc": "https://www.data.go.kr/data/15126475/openapi.do",
        "name": "국토교통부_오피스텔 전월세 실거래가 자료"},
}
TYPE_ORDER = ["상업업무용", "공장창고", "토지", "아파트", "오피스텔", "연립다세대", "단독다가구",
              "아파트전월세", "오피스텔전월세"]
APPROX_APIS = ("NrgTrade", "InduTrade", "SHTrade", "LandTrade")   # 지번 마스킹 추정 매칭 대상


def deal_category(deal):
    """거래구분: 전월세(rent) / 매매(sale)."""
    api, info = api_info(deal)
    if info.get("rent") or (deal.get("deal_category") or "").strip() == "rent":
        return "rent"
    return "sale"


def api_info(deal):
    """레코드의 api 코드 → API_INFO. 기존 시드/CSV 레코드(api 없음)는 NrgTrade."""
    api = (deal.get("api") or "").strip() or "NrgTrade"
    return api, API_INFO.get(api, API_INFO["NrgTrade"])


def type_label(deal):
    return api_info(deal)[1]["label"]

# 시도 표기 정규화 — 2026년 개편(강원 51·전북 52·전남광주통합특별시 12)까지 같은 값으로 묶는다.
SIDO = [
    ("전남광주통합특별시", "전남광주"), ("전라남도", "전남광주"), ("전남", "전남광주"),
    ("광주광역시", "전남광주"), ("광주", "전남광주"),
    ("서울특별시", "서울"), ("서울시", "서울"), ("서울", "서울"),
    ("경기도", "경기"), ("경기", "경기"),
    ("인천광역시", "인천"), ("인천", "인천"),
    ("부산광역시", "부산"), ("부산", "부산"),
    ("대구광역시", "대구"), ("대구", "대구"),
    ("대전광역시", "대전"), ("대전", "대전"),
    ("울산광역시", "울산"), ("울산", "울산"),
    ("세종특별자치시", "세종"), ("세종", "세종"),
    ("강원특별자치도", "강원"), ("강원도", "강원"), ("강원", "강원"),
    ("충청북도", "충북"), ("충북", "충북"),
    ("충청남도", "충남"), ("충남", "충남"),
    ("전북특별자치도", "전북"), ("전라북도", "전북"), ("전북", "전북"),
    ("경상북도", "경북"), ("경북", "경북"),
    ("경상남도", "경남"), ("경남", "경남"),
    ("제주특별자치도", "제주"), ("제주도", "제주"), ("제주", "제주"),
]
DONG_JIBUN = re.compile(r"(?P<dong>[가-힣0-9]+(?:동|가|리))\s*(?P<san>산\s*)?(?P<b1>\d+)(?:\s*-\s*(?P<b2>\d+))?")


def norm_sido(s):
    s = (s or "").strip()
    for k, v in SIDO:
        if s.startswith(k):
            return v, s[len(k):].strip()
    tok = s.split()[0] if s else ""
    for k, v in SIDO:
        if k == tok:
            return v, s[len(tok):].strip()
    return tok, s[len(tok):].strip() if tok else ""


def norm_jibun(j):
    s = (j or "").replace(" ", "").strip()
    m = re.match(r"^(산)?(\d+)(?:-(\d+))?$", s)
    if not m:
        return s
    a = str(int(m.group(2)))
    b = str(int(m.group(3))) if m.group(3) else ""
    return (m.group(1) or "") + a + (("-" + b) if b else "")


def parse_asset(addr):
    """'서울특별시 강남구 역삼동 123-4 ...' → (sido, sgg키, 동, 번지). 없으면 None."""
    if not addr:
        return None
    sido, rest = norm_sido(str(addr).replace("\u00a0", " ").replace("\t", " "))
    m = DONG_JIBUN.search(rest)
    if not m:
        return None
    prefix = re.sub(r"\s+", "", rest[:m.start()].strip())
    ji = ("산" if m.group("san") else "") + str(int(m.group("b1")))
    if m.group("b2"):
        ji += "-" + str(int(m.group("b2")))
    return sido, prefix, m.group("dong"), ji


def parse_rt(sgg, jibun):
    """'경기도 성남시 분당구 삼평동' + '670' → (sido, sgg키, 동, 번지)."""
    sido, rest = norm_sido(sgg)
    toks = rest.split()
    if not toks:
        return None
    dong = toks[-1]
    prefix = re.sub(r"\s+", "", " ".join(toks[:-1]))
    return sido, prefix, dong, norm_jibun(jibun)


def ym_to_date(ym, day):
    try:
        return "%s-%s-%s" % (ym[:4], ym[4:6], str(day).zfill(2))
    except Exception:
        return ym or ""


def load_assets(path):
    """assets 스냅샷 읽기 — list[dict] · gog 시트값(A:F 6열 또는 A:W 23열) 모두 지원.
    A:W 스냅샷이면 scale_info·notes·facts 도 함께 읽어 면적·연도·용도지역·지목을 추출한다(추정 매칭용).
    """
    d = json.load(open(path, encoding="utf-8"))
    if isinstance(d, dict) and "assets" in d and isinstance(d["assets"], list):
        d = d["assets"]
    if isinstance(d, dict) and "values" in d:
        d = d["values"]
    out = []
    for a in d:
        if isinstance(a, dict):
            out.append({
                "id": str(a.get("id", "")).strip(), "sector": str(a.get("sector", "")).strip(),
                "sub_type": str(a.get("sub_type", "")).strip(), "name": str(a.get("name", "")).strip(),
                "address": str(a.get("address", "")).strip(), "region": str(a.get("region", "")).strip(),
                "scale_info": str(a.get("scale_info", "") or "").strip(),
                "notes": str(a.get("notes", "") or "").strip(),
                "facts": str(a.get("facts", "") or "").strip(),
            })
        elif isinstance(a, (list, tuple)) and len(a) >= 5:
            row = list(a) + [""] * (23 - len(a))
            out.append({"id": str(row[0]).strip(), "sector": str(row[1]).strip(), "sub_type": str(row[2]).strip(),
                        "name": str(row[3]).strip(), "address": str(row[4]).strip(),
                        "region": str(row[5]).strip() if len(a) > 5 else "",
                        "scale_info": str(row[11] or "").strip(), "notes": str(row[17] or "").strip(),
                        "facts": str(row[22] or "").strip()})
    return [a for a in out if a["id"]]


# ───── 추정 매칭용 자산 속성(대지면적·연면적·건축년도·용도지역·지목) 추출 ─────
_AREA_RE = re.compile(r"([\d.]+)\s*(㎡|m2|m²|평)")
_YEAR_RE = re.compile(r"(19[5-9]\d|20[0-2]\d)")


def _facts_dict(facts):
    try:
        arr = json.loads(facts) if isinstance(facts, str) and facts.strip().startswith("[") else []
    except Exception:
        arr = []
    return {str(x.get("label", "")).strip(): str(x.get("value", "")).strip()
            for x in arr if isinstance(x, dict)}


def _area_sqm(s):
    if not s:
        return None
    m = _AREA_RE.search(str(s).replace(",", ""))
    if not m:
        return None
    try:
        v = float(m.group(1))
    except Exception:
        return None
    return v * PY if m.group(2) == "평" else v


def _norm_zone(z):
    z = (z or "").strip()
    if not z:
        return ""
    return re.sub(r"(지역|지구|구역)$", "", z).replace(" ", "")


def _planned_year_text(v):
    return any(t in v for t in ("예정", "목표", "계획", "변경"))


def asset_attrs(a):
    """assets 레코드(사실 facts·scale_info·notes)에서 대지면적/연면적(㎡)·건축년도·용도지역·지목 추출.
    없으면 None/'' — 추정하지 않는다. 값 해석 규칙은 docs/rtms_pipeline.md §10.
    """
    F = _facts_dict(a.get("facts", ""))
    land = None
    flr = None
    yr = None
    zone = ""
    jimok = ""
    if "대지면적" in F:
        land = _area_sqm(F["대지면적"])
    if "면적(대지/건물)" in F:
        parts = [p.strip() for p in F["면적(대지/건물)"].split("/")]
        if land is None and parts:
            land = _area_sqm(parts[0])
        if flr is None and len(parts) > 1:
            flr = _area_sqm(parts[1])
    if land is None and "부지면적" in F:
        land = _area_sqm(F["부지면적"])
    if "연면적" in F:
        flr = _area_sqm(F["연면적"])
    if flr is None and "연면적(평)" in F:
        flr = _area_sqm(F["연면적(평)"])
    if flr is None and "건물면적" in F:
        flr = _area_sqm(F["건물면적"])
    si = a.get("scale_info") or ""
    if flr is None:
        m = re.search(r"연면적\s*[:：]?\s*([\d,.]+\s*(?:㎡|평|m2))", si)
        if m:
            flr = _area_sqm(m.group(1))
    if land is None:
        m = re.search(r"(?:대지|부지)(?:면적)?\s*[:：]?\s*([\d,.]+\s*(?:㎡|평|m2))", si)
        if m:
            land = _area_sqm(m.group(1))
    notes = a.get("notes") or ""
    if land is None:
        m = re.search(r"대지(?:면적)?\s*[:：]?\s*([\d,.]+\s*(?:㎡|평|m2))", notes)
        if m:
            land = _area_sqm(m.group(1))
    if flr is None:
        m = re.search(r"연면적\s*[:：]?\s*(?:약\s*)?([\d,.]+\s*(?:㎡|평|m2))", notes)
        if m:
            flr = _area_sqm(m.group(1))
    for k in ("사용승인일", "준공일", "준공년도", "건축년도", "사용승인", "사용승인년도", "준공", "준공/개관", "개장연도"):
        if k in F:
            v = F[k]
            if _planned_year_text(v):
                continue
            ym = _YEAR_RE.search(v)
            if ym and int(ym.group(1)) <= 2026:
                yr = int(ym.group(1))
                break
    if yr is None:
        txt = si + " " + notes
        for m in re.finditer(r"(19[5-9]\d|20[0-2]\d)\s*(?:년|\.|-)\s*(?:\d{1,2}\s*(?:월|\.)?\s*)?(?:준공|사용승인|개장|신축)", txt):
            seg = txt[max(0, m.start() - 20):m.end() + 10]
            if any(t in seg for t in ("예정", "목표", "계획")):
                continue
            y = int(m.group(1))
            if y <= 2026:
                yr = y
                break
    if "용도지역" in F:
        zone = _norm_zone(F["용도지역"])
    if not zone and "용도지역·지구" in F:
        zone = _norm_zone(F["용도지역·지구"])
    if "지목" in F:
        jimok = F["지목"].strip()
    return {"land": land, "floor": flr, "year": yr, "zone": zone, "jimok": jimok}


def parse_mask(jibun):
    """마스킹 지번 '1**' / '산1**' / '*'(산* 포함) → (산 여부, 앞자리). 마스킹이 아니면 None."""
    s = str(jibun or "").replace(" ", "")
    san = s.startswith("산")
    body = s[1:] if san else s
    if "*" not in body:
        return None
    return san, body.split("*", 1)[0]


def build_index(assets):
    by_key = collections.defaultdict(list)   # (sido, sgg, dong, jibun) → [asset]
    dongs = collections.defaultdict(set)      # (sido, sgg, dong) → {jibun}
    by_dong = collections.defaultdict(list)   # (sido, sgg, dong) → [{asset + jibun + attrs}] (추정 매칭용)
    parsed = 0
    for a in assets:
        p = parse_asset(a.get("address"))
        if not p:
            continue
        parsed += 1
        by_key[p].append(a)
        dongs[p[:3]].add(p[3])
        attrs = asset_attrs(a)
        by_dong[p[:3]].append({"id": a["id"], "name": a.get("name", ""), "sector": a.get("sector", ""),
                               "region": a.get("region", ""), "address": a.get("address", ""),
                               "jibun": p[3], **attrs})
    return by_key, dongs, parsed, by_dong


def eok(v):
    try:
        return round(float(v) / 10000.0, 2)
    except Exception:
        return None


def make_deal(deal, asset, asof, source_kind):
    """확정 매칭 1건 → comps 호환 필드 + 유형·거래구분·source/asOf/grade."""
    api, info = api_info(deal)
    label = info["label"]
    cat = deal_category(deal)
    sqm = deal.get("area")
    price = eok(deal.get("amt_man")) if cat == "sale" else None
    py = round(sqm / PY, 1) if sqm else None
    ppp = round(price * 10000.0 / py, 0) if (py and price) else None
    is_unit = deal.get("type") == "집합"
    if is_unit:
        level = "집합(호별)"
    elif api == "LandTrade":
        level = "토지(필지)"
    else:
        level = "일반(건물)"
    addr = (deal.get("sgg", "") + " " + deal.get("jibun", "")).strip()
    rec = {
        "id": deal.get("key"),
        "assetId": asset["id"],
        "sector": asset["sector"],
        "type": label,
        "api": api,
        "dealCategory": cat,
        "name": asset["name"],
        "bldgNm": deal.get("name", ""),
        "houseType": deal.get("house_type", ""),
        "jimok": deal.get("jimok", ""),
        "region": asset.get("region", ""),
        "sub": deal.get("sgg", "").split()[-1] if deal.get("sgg") else "",
        "addr": addr,
        "road": deal.get("road", ""),
        "jibun": deal.get("jibun", ""),
        "py": py,
        "sqm": sqm,
        "areaKind": info.get("areaKind", ""),
        "land": deal.get("land"),
        "price": price,
        "ppp": ppp,
        "date": ym_to_date(deal.get("ym", ""), deal.get("day", "")),
        "status": "실거래신고",
        "src": info["src"],
        "grade": "확정(신고)",
        "matchKind": "exact",
        "source": info["url"] if source_kind == "api" else CSV_DOC,
        "sourceDoc": info["doc"],
        "asOf": asof,
        "level": level,
        "isPartial": bool(is_unit),   # 집합(호별) 거래 — 건물 전체 연면적·가격이 아니다
        "buildingType": deal.get("type", ""),
        "use": deal.get("use", ""),
        "zone": deal.get("zone", ""),
        "floor": deal.get("floor"),
        "built": deal.get("built"),
        "share": deal.get("share", ""),
        "dealType": deal.get("deal_type", ""),
        "sellerGbn": deal.get("seller", ""),
        "buyerGbn": deal.get("buyer", ""),
        "match": "지번 일치",
    }
    if cat == "rent":
        mr = deal.get("monthly_rent")
        rec.update({
            "deposit": eok(deal.get("deposit")),               # 보증금(억원)
            "depositMan": deal.get("deposit"),                 # 보증금(만원, 원천값)
            "monthlyRent": mr,                                  # 월세(만원)
            "rentType": "전세" if not mr else "월세",
            "contractTerm": deal.get("contract_term", ""),
            "contractType": deal.get("contract_type", ""),
            "useRRRight": deal.get("use_rr_right", ""),
            "preDeposit": eok(deal.get("pre_deposit")),
            "preMonthlyRent": deal.get("pre_monthly_rent"),
        })
    if deal.get("apt_seq"):
        rec["aptSeq"] = deal["apt_seq"]
    if deal.get("apt_dong"):
        rec["aptDong"] = deal["apt_dong"]
    if deal.get("rgst_date"):
        rec["rgstDate"] = deal["rgst_date"]
    return rec


def make_unmatched(deal, reason, asof, source_kind="api", assets_hit=None):
    api, info = api_info(deal)
    cat = deal_category(deal)
    rec = {
        "id": deal.get("key"),
        "reason": reason,
        "type": info["label"],
        "api": api,
        "dealCategory": cat,
        "sgg": deal.get("sgg", ""),
        "jibun": deal.get("jibun", ""),
        "buildingType": deal.get("type", ""),
        "use": deal.get("use", ""),
        "zone": deal.get("zone", ""),
        "area": deal.get("area"),
        "land": deal.get("land"),
        "amt": eok(deal.get("amt_man")) if cat == "sale" else None,
        "date": ym_to_date(deal.get("ym", ""), deal.get("day", "")),
        "dealType": deal.get("deal_type", ""),
        "source": info["url"] if source_kind == "api" else CSV_DOC,
        "asOf": asof,
        "grade": "미매칭",
    }
    if cat == "rent":
        rec.update({"depositMan": deal.get("deposit"), "monthlyRent": deal.get("monthly_rent"),
                    "rentType": "전세" if not deal.get("monthly_rent") else "월세"})
    if assets_hit:
        rec["candidates"] = assets_hit
    return rec


def make_approx(deal, asset, asof, source_kind, candidate_count, rank, match_fields,
                area_diff_pct=None, year_diff=None, assets_hit=None):
    """지번 마스킹 거래의 추정 매칭 1건(후보 자산 1곳당 1레코드).
    grade='추정(면적·연도 대조)' · matchKind='approx' · candidateCount=동일 조건 후보 자산 수.
    확정 deals·comps 와 절대 섞지 않는다(별도 approx 배열 전용).
    """
    base = make_deal(deal, asset, asof, source_kind)
    did = deal.get("key")
    aid = asset["id"]
    rec = dict(base)
    rec.update({
        "id": "%s@%s" % (did, aid),
        "dealId": did,
        "grade": "추정(면적·연도 대조)",
        "matchKind": "approx",
        "match": "면적·연도 대조",
        "candidateCount": candidate_count,
        "candidateRank": rank,
        "candidateAssetIds": assets_hit or [aid],
        "matchFields": match_fields,
    })
    if area_diff_pct is not None:
        rec["areaDiffPct"] = area_diff_pct
    if year_diff is not None:
        rec["yearDiff"] = year_diff
    return rec


def match(deals, assets, asof, source_kind="api", masked_min_eok=100.0, ambiguous_max_amt=None,
          approx=True, approx_max_candidates=3):
    """확정(지번 완전일치) 매칭 + 지번 마스킹 거래의 추정(면적·연도 대조) 매칭.
    반환: (matched, approx_matched, unmatched, stats) — 확정과 추정은 항상 분리된 목록이다.
    """
    by_key, dongs, parsed, by_dong = build_index(assets)
    deals = [d for d in deals if not d.get("cancel")]   # 해제 신고 건 제외

    matched, approx_matched, unmatched = [], [], []
    counts = collections.Counter()
    per = collections.defaultdict(collections.Counter)      # 유형별 이유 건수
    per_assets = collections.defaultdict(set)                 # 유형별 매칭 물건
    approx_per = collections.defaultdict(collections.Counter)
    approx_assets = collections.defaultdict(set)
    for d in deals:
        label = type_label(d)
        api, info = api_info(d)
        cat = deal_category(d)
        per[label]["deals"] += 1
        jib = str(d.get("jibun", "") or "").strip()
        if not jib:
            counts["지번 없음"] += 1
            per[label]["지번 없음"] += 1
            continue
        if "*" in jib:
            counts["지번 마스킹"] += 1
            per[label]["지번 마스킹"] += 1
            amt = (d.get("amt_man") or 0) / 10000.0
            handled = False
            # 추정 매칭 대상: 매매 · 일반 상업용/공장창고(일반건축물)·단독다가구·토지의 지번 마스킹 거래
            if (approx and cat == "sale" and api in APPROX_APIS
                    and (api == "LandTrade" or d.get("type") == "일반")):
                pm = parse_mask(jib)
                k0 = parse_rt(d.get("sgg", ""), "0")
                if pm and k0:
                    san, prefix = pm
                    pool = []
                    for a in by_dong.get(k0[:3], []):
                        aj = a["jibun"]
                        asan = aj.startswith("산")
                        abody = aj[1:] if asan else aj
                        if asan != san:
                            continue
                        if prefix and not abody.startswith(prefix):
                            continue
                        pool.append(a)
                    dl = d.get("land")
                    da = d.get("area")
                    dy = d.get("built")
                    dz = _norm_zone(d.get("zone"))
                    dj = (d.get("jimok") or "").strip()
                    cands = []
                    for a in pool:
                        if not (dl and a["land"]):
                            continue
                        land_diff = abs(float(dl) - a["land"]) / a["land"] * 100.0
                        if land_diff > 2.0:
                            continue
                        fields = ["지번 앞자리", "대지면적"]
                        if api != "LandTrade":
                            if not (da and a["floor"]):
                                continue
                            flr_diff = abs(float(da) - a["floor"]) / a["floor"] * 100.0
                            if flr_diff > 2.0:
                                continue
                            fields.append("건물연면적")
                        ydiff = None
                        if dy and a["year"]:
                            ydiff = abs(int(dy) - int(a["year"]))
                            if ydiff > 1:
                                continue
                            fields.append("건축년도")
                        if dz and a["zone"]:
                            if not (dz in a["zone"] or a["zone"] in dz):
                                continue
                            fields.append("용도지역")
                        if api == "LandTrade" and dj and a["jimok"]:
                            if dj != a["jimok"]:
                                continue
                            fields.append("지목")
                        fields.append("산 일치" if san else "산 아님")
                        cands.append((a, fields, round(land_diff, 2), ydiff))
                    if cands:
                        cands.sort(key=lambda x: (x[2], x[3] if x[3] is not None else 9, x[0]["id"]))
                        if len(cands) <= approx_max_candidates:
                            ids = [c[0]["id"] for c in cands]
                            for rank, (a, fields, ldiff, ydiff) in enumerate(cands, 1):
                                approx_matched.append(make_approx(d, a, asof, source_kind, len(cands), rank,
                                                                   fields, ldiff, ydiff, ids))
                                approx_assets[label].add(a["id"])
                            approx_per[label]["deals"] += 1
                            approx_per[label]["records"] += len(cands)
                            if len(cands) > 1:
                                approx_per[label]["multiCandidateDeals"] += 1
                            counts["추정 매칭(면적·연도)"] += 1
                            per[label]["추정 매칭(면적·연도)"] += 1
                        else:
                            approx_per[label]["ambiguousExcluded"] += 1
                            counts["추정 후보 다수(제외)"] += 1
                            per[label]["추정 후보 다수(제외)"] += 1
                            if amt >= masked_min_eok:
                                unmatched.append(make_unmatched(d, "지번 마스킹(추정 후보 %d곳 — 모호 제외)" % len(cands),
                                                                asof, source_kind, ids[:10]))
                        handled = True
            if handled:
                continue
            if amt >= masked_min_eok:
                unmatched.append(make_unmatched(d, "지번 마스킹(지번 확정 불가)", asof, source_kind))
            continue
        k = parse_rt(d.get("sgg", ""), jib)
        if not k:
            counts["주소 파싱 불가"] += 1
            per[label]["주소 파싱 불가"] += 1
            continue
        hits = by_key.get(k)
        if hits:
            if len(hits) == 1:
                matched.append(make_deal(d, hits[0], asof, source_kind))
                counts["매칭(지번 일치)"] += 1
                per[label]["매칭(지번 일치)"] += 1
                per_assets[label].add(hits[0]["id"])
            else:
                counts["동일 지번 복수 자산"] += 1
                per[label]["동일 지번 복수 자산"] += 1
                ids = [a["id"] for a in hits]
                amt = (d.get("amt_man") or 0) / 10000.0
                if ambiguous_max_amt is None or amt >= ambiguous_max_amt:
                    unmatched.append(make_unmatched(d, "동일 지번 복수 자산(모호)", asof, source_kind, ids))
        elif k[:3] in dongs:
            counts["같은 동·다른 번지"] += 1
            per[label]["같은 동·다른 번지"] += 1
        else:
            counts["해당 동 자산 없음"] += 1
            per[label]["해당 동 자산 없음"] += 1

    matched.sort(key=lambda r: (r["date"], r["id"]), reverse=True)
    approx_matched.sort(key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)
    unmatched.sort(key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)
    by_type = {}
    for lbl in [x for x in TYPE_ORDER if x in per] + [x for x in per if x not in TYPE_ORDER]:
        c = per[lbl]
        by_type[lbl] = {
            "deals": c.get("deals", 0),
            "matched": c.get("매칭(지번 일치)", 0),
            "matchedAssets": len(per_assets.get(lbl, ())),
            "reasons": {k: v for k, v in c.items() if k not in ("deals", "매칭(지번 일치)")},
        }
    approx_by_type = {}
    for lbl in [x for x in TYPE_ORDER if x in approx_per] + [x for x in approx_per if x not in TYPE_ORDER]:
        c = approx_per[lbl]
        approx_by_type[lbl] = {
            "deals": c.get("deals", 0), "records": c.get("records", 0),
            "assets": len(approx_assets.get(lbl, ())),
            "multiCandidateDeals": c.get("multiCandidateDeals", 0),
            "ambiguousExcluded": c.get("ambiguousExcluded", 0),
        }
    stats = {
        "deals": len(deals),
        "matched": len(matched),
        "matchedAssets": len({r["assetId"] for r in matched}),
        "approxDeals": len({r["dealId"] for r in approx_matched}),
        "approxRecords": len(approx_matched),
        "approxAssets": len({r["assetId"] for r in approx_matched}),
        "approxMultiCandidateDeals": len({r["dealId"] for r in approx_matched if r.get("candidateCount", 1) > 1}),
        "approxByType": approx_by_type,
        "unmatchedStored": len(unmatched),
        "reasons": dict(counts),
        "assetsWithJibun": parsed,
        "byType": by_type,
    }
    return matched, approx_matched, unmatched, stats


def asset_digest(matched, assets_by_id):
    """자산별 확정 실거래 요약 + price_info/updated_at 보강 '제안'(시트에 쓰지는 않는다). 전월세는 deposit·monthlyRent로 표기."""
    by = collections.defaultdict(list)
    for r in matched:
        by[r["assetId"]].append(r)
    out = {}
    for aid, rows in by.items():
        rows.sort(key=lambda x: x["date"], reverse=True)
        latest = rows[0]
        a = assets_by_id.get(aid, {})
        tcount = collections.Counter((r.get("type") or "상업업무용") for r in rows)
        latest_core = {"date": latest["date"], "type": latest.get("type", ""),
                       "dealCategory": latest.get("dealCategory", "sale"),
                       "price": latest["price"], "ppp": latest["ppp"], "sqm": latest["sqm"],
                       "areaKind": latest.get("areaKind", ""), "level": latest["level"],
                       "use": latest["use"], "bldgNm": latest.get("bldgNm", "")}
        if latest.get("dealCategory") == "rent":
            latest_core.update({"deposit": latest.get("deposit"), "monthlyRent": latest.get("monthlyRent"),
                                "rentType": latest.get("rentType")})
            sug = "전월세 신고 %s · %s · 보증금 %s억 · 월세 %s만원 · %s %s㎡ · 국토부(%s)" % (
                latest["date"], (latest.get("type") or "아파트전월세"), latest.get("deposit"),
                latest.get("monthlyRent"), latest["level"], latest["sqm"], latest["id"])
        else:
            sug = "실거래 신고 %s · %s · %s억 · 평당 %s만원 · %s %s㎡ · 국토부(%s)" % (
                latest["date"], (latest.get("type") or "상업업무용"), latest["price"],
                ("%d" % latest["ppp"]) if latest["ppp"] else "-",
                latest["level"], latest["sqm"], latest["id"])
        out[aid] = {
            "name": a.get("name", latest.get("name", "")),
            "sector": a.get("sector", latest.get("sector", "")),
            "dealCount": len(rows),
            "types": dict(tcount),
            "latest": latest_core,
            "suggest": {
                "updated_at": latest["date"],
                "price_info": sug,
                "note": "집합(호별)·주거 전용면적 거래는 건물 전체 가격이 아님 — 시트 반영은 사람 확인 후",
            },
        }
    return out


def approx_digest(approx, assets_by_id):
    """자산별 추정 매칭 요약(확정 meta.assets 와 별도 meta.approxAssets)."""
    by = collections.defaultdict(list)
    for r in approx:
        by[r["assetId"]].append(r)
    out = {}
    for aid, rows in by.items():
        rows.sort(key=lambda x: (x.get("date") or "", x.get("id") or ""), reverse=True)
        latest = rows[0]
        a = assets_by_id.get(aid, {})
        out[aid] = {
            "name": a.get("name", latest.get("name", "")),
            "sector": a.get("sector", latest.get("sector", "")),
            "approxCount": len(rows),
            "grade": "추정(면적·연도 대조)",
            "candidateCount": latest.get("candidateCount"),
            "matchFields": latest.get("matchFields", []),
            "latest": {"date": latest.get("date"), "type": latest.get("type", ""), "price": latest.get("price"),
                       "sqm": latest.get("sqm"), "level": latest.get("level"), "use": latest.get("use")},
        }
    return out


def merge(existing_path, new_doc, assets_by_id=None):
    """기존 파일에 append/upsert(지우지 않음). 파일이 없으면 새로 쓴다.

    assets_by_id(선택): 자산 id→{name, sector, …} 스냅샷 — meta.assets 요약의 이름·섹터를 채우는 데 쓴다.
    """
    if existing_path and os.path.isfile(existing_path):
        try:
            old = json.load(open(existing_path, encoding="utf-8"))
        except Exception:
            old = {}
    else:
        old = {}
    by_id = {}
    for d in old.get("deals", []):
        by_id[d.get("id")] = d
    for d in new_doc.get("deals", []):
        by_id[d["id"]] = d
    deals = sorted(by_id.values(), key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)

    u_by_id = {}
    for u in old.get("unmatched", []):
        u_by_id[u.get("id")] = u
    for u in new_doc.get("unmatched", []):
        u_by_id[u["id"]] = u

    # 추정 매칭(별도 approx 배열) — 확정 deals 와 섞지 않는다. 같은 거래가 추정 매칭됐으면 기존 미매칭 기록은 걷는다.
    a_by_id = {}
    for a in old.get("approx", []):
        a_by_id[a.get("id")] = a
    for a in new_doc.get("approx", []):
        a_by_id[a["id"]] = a
    approx = sorted(a_by_id.values(), key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)
    approx_deal_ids = {a.get("dealId") for a in approx if a.get("dealId")}
    for did in approx_deal_ids:
        u_by_id.pop(did, None)
    unmatched = sorted(u_by_id.values(), key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)

    meta_old = old.get("meta", {})
    meta_new = new_doc.get("meta", {})
    asof = max([x for x in (meta_old.get("asOf"), meta_new.get("asOf")) if x] or [""])
    win_from = min([x for x in (meta_old.get("window", {}).get("from"), meta_new.get("window", {}).get("from")) if x] or [""])
    win_to = max([x for x in (meta_old.get("window", {}).get("to"), meta_new.get("window", {}).get("to")) if x] or [""])

    # 자산별 요약(meta.assets·meta.approxAssets)은 이번 실행 몫을 덧씌우지 않고, 병합이 끝난 최종 배열에서 다시 만든다.
    # 이번 실행에 빠진 유형(수집 실패)이 있어도 그 유형의 기존 요약이 지워지지 않고 deals 와 항상 같은 건수가 된다
    # (2026-12-27 수정 — aptrent 수집 실패 런에서 아파트전월세 합계가 2,331→1,216 으로 줄던 덮어쓰기 버그).
    assets = asset_digest(deals, assets_by_id or {})
    approx_assets_meta = approx_digest(approx, assets_by_id or {})

    # 유형별 집계 (기존 + 새 레코드 전체에서 다시 센다)
    tcount = collections.defaultdict(lambda: {"deals": 0, "assets": set()})
    lcount = collections.Counter()
    catcount = collections.Counter()
    rent_type = collections.Counter()
    for d in deals:
        lbl = d.get("type") or "상업업무용"
        tcount[lbl]["deals"] += 1
        if d.get("assetId"):
            tcount[lbl]["assets"].add(d["assetId"])
        lcount[d.get("level") or ""] += 1
        if d.get("dealCategory") == "rent":
            catcount["rent"] += 1
            rent_type[d.get("rentType") or ("전세" if not d.get("monthlyRent") else "월세")] += 1
        else:
            catcount["sale"] += 1
    acount = collections.defaultdict(lambda: {"deals": 0, "assets": set()})
    for a in approx:
        lbl = a.get("type") or "상업업무용"
        acount[lbl]["deals"] += 1
        if a.get("assetId"):
            acount[lbl]["assets"].add(a["assetId"])
    by_type = {lbl: {"deals": tcount[lbl]["deals"], "assets": len(tcount[lbl]["assets"])}
               for lbl in [x for x in TYPE_ORDER if x in tcount] + [x for x in tcount if x not in TYPE_ORDER]}
    approx_by_type = {lbl: {"records": acount[lbl]["deals"], "assets": len(acount[lbl]["assets"])}
                      for lbl in [x for x in TYPE_ORDER if x in acount] + [x for x in acount if x not in TYPE_ORDER]}
    types_present = list(by_type.keys())
    for lbl in approx_by_type:
        if lbl not in types_present:
            types_present.append(lbl)
    sources = [{"type": API_INFO[a]["label"], "api": a, "name": API_INFO[a]["name"],
                "apiUrl": API_INFO[a]["url"], "apiDoc": API_INFO[a]["doc"],
                **({"rent": True} if API_INFO[a].get("rent") else {})}
               for a in API_INFO if API_INFO[a]["label"] in types_present]

    meta = {
        "schema": SCHEMA,
        "title": "국토부 부동산 매매·전월세 실거래 신고분 — 자동 누적(추가 전용, comps 원본과 별도 파일)",
        "updatedAt": dt.datetime.now().isoformat(timespec="seconds"),
        "asOf": asof,
        "window": {"from": win_from, "to": win_to},
        "types": types_present,
        "source": {"name": SRC_LABEL, "apiDoc": API_DOC, "apiUrl": API_URL, "csvDoc": CSV_DOC},
        "sources": sources,
        "rules": {
            "match": "확정(deals) = 지번 완전일치(시도·시군구·동·번지, 산 포함) 1건. 추정(approx) = 지번 마스킹 거래에 한해 같은 동·지번 앞자리·산 여부 + 대지면적 ±2% + 건물연면적 ±2%(건물만) + 건축년도 ±1년(양쪽 확인 시) + 용도지역/지목(양쪽 확인 시) 대조 후보가 1~3곳일 때만 별도 등급으로 기록",
            "grade": "확정(신고) = 국토부 신고 자료 + 지번 일치. approx 는 grade '추정(면적·연도 대조)' · matchKind approx · candidateCount — deals·comps 에 절대 섞지 않음",
            "approxCandidateLimit": "동일 조건 추정 후보가 3곳을 넘으면 오매칭 방지를 위해 제외(unmatched 에 사유 기록)",
            "dealCategory": "sale = 매매(price 억원·ppp 만원/평) · rent = 전월세(deposit 억원·depositMan 만원·monthlyRent 만원·rentType 전세/월세) — 서로 섞지 않는다",
            "unmatched": "지번 마스킹(일반건축물·단독다가구·토지 등 — 100억 이상만 수록) · 동일 지번 복수 자산은 unmatched 에 남김",
            "isPartial": "집합(호별) 거래는 건물 전체 거래가 아님 — comps 표에 그대로 섞지 말 것",
            "areaKind": "면적 종류: 상업업무용·공장창고=건물면적, 토지=토지면적, 아파트·오피스텔·연립다세대·아파트전월세·오피스텔전월세=전용면적, 단독다가구=연면적",
            "personal": "매수·매도는 공개된 개인/법인/공공기관/기타 구분만 저장(실명 없음)",
        },
        "counts": {
            "deals": len(deals),
            "assets": len({d.get("assetId") for d in deals if d.get("assetId")}),
            "approx": len(approx),
            "approxDeals": len({a.get("dealId") for a in approx if a.get("dealId")}),
            "approxAssets": len({a.get("assetId") for a in approx if a.get("assetId")}),
            "approxByType": approx_by_type,
            "unmatched": len(unmatched),
            "sale": catcount.get("sale", 0),
            "rent": catcount.get("rent", 0),
            "byCategory": {"sale": catcount.get("sale", 0), "rent": catcount.get("rent", 0)},
            "rentTypes": dict(rent_type),
            "generalMatched": sum(1 for d in deals if d.get("level") == "일반(건물)"),
            "unitMatched": sum(1 for d in deals if d.get("isPartial")),
            "landMatched": sum(1 for d in deals if d.get("level") == "토지(필지)"),
            "byType": by_type,
            "byLevel": dict(lcount),
            "lastRun": meta_new.get("lastRun", {}),
        },
        "assets": assets,
        "approxAssets": approx_assets_meta,
    }
    return {"meta": meta, "deals": deals, "approx": approx, "unmatched": unmatched}


def main():
    ap = argparse.ArgumentParser(description="rtms 실거래 ↔ assets 지번 매칭")
    ap.add_argument("--deals", required=True)
    ap.add_argument("--assets", required=True)
    ap.add_argument("--out", required=True, help="data/rtms_deals_{YYYY}.json")
    ap.add_argument("--asof", default="")
    ap.add_argument("--source-kind", choices=["api", "csv", "archive"], default="")
    ap.add_argument("--masked-min-eok", type=float, default=100.0,
                    help="unmatched 에 남길 지번 마스킹 거래의 최소 금액(억). 기본 100")
    ap.add_argument("--approx-max-candidates", type=int, default=3,
                    help="지번 마스킹 추정 매칭을 허용할 최대 후보 자산 수(기본 3 — 그보다 많으면 모호 제외)")
    ap.add_argument("--no-approx", action="store_true", help="지번 마스킹 추정 매칭(면적·연도 대조) 끄기")
    ap.add_argument("--force", action="store_true", help="내용이 같아도 다시 쓴다")
    a = ap.parse_args()

    asof = a.asof or dt.date.today().isoformat()
    dd = json.load(open(a.deals, encoding="utf-8"))
    deals = dd["deals"] if isinstance(dd, dict) else dd
    dmeta = dd.get("meta", {}) if isinstance(dd, dict) else {}
    kind = a.source_kind or dmeta.get("source") or "api"
    assets = load_assets(a.assets)
    assets_by_id = {x["id"]: x for x in assets}

    matched, approx_matched, unmatched, stats = match(
        deals, assets, asof, source_kind=kind, masked_min_eok=a.masked_min_eok,
        approx=(not a.no_approx), approx_max_candidates=a.approx_max_candidates)
    months = dmeta.get("months") or []
    span = {"from": (months[0][:4] + "-" + months[0][4:6]) if months else "",
            "to": (months[-1][:4] + "-" + months[-1][4:6]) if months else ""}
    doc = {
        "meta": {
            "asOf": asof,
            "window": span,
            "lastRun": {"at": dt.datetime.now().isoformat(timespec="seconds"), "dealsRead": len(deals),
                        "stats": stats, "source": kind, "approxMaxCandidates": a.approx_max_candidates},
            "assets": asset_digest(matched, assets_by_id),
            "approxAssets": approx_digest(approx_matched, assets_by_id),
        },
        "deals": matched,
        "approx": approx_matched,
        "unmatched": unmatched,
    }
    merged = merge(a.out, doc, assets_by_id)

    # 내용이 그대로면 파일을 건드리지 않는다(매일 커밋 소음 방지)
    changed = True
    if os.path.isfile(a.out) and not a.force:
        try:
            old = json.load(open(a.out, encoding="utf-8"))
            if (old.get("deals") == merged["deals"] and old.get("approx") == merged["approx"]
                    and old.get("unmatched") == merged["unmatched"]):
                changed = False
                merged = old
        except Exception:
            changed = True

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    if changed:
        tmp = a.out + ".tmp"
        json.dump(merged, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
        os.replace(tmp, a.out)

    print(json.dumps({"ok": True, "out": a.out, "changed": changed, "matched": len(matched),
                      "approxRecords": len(approx_matched),
                      "unmatchedStored": len(unmatched), "counts": merged["meta"]["counts"],
                      "stats": stats}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
