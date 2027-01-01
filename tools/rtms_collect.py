#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""국토교통부 부동산 매매·전월세 실거래 신고분 수집기 (rtms_collect)

출처 (2026-12-19 활용승인 9종 전체 — 매매 7종 + 전월세 2종)
  ① (기본) 공공데이터포털 국토교통부 실거래가 OpenAPI — serviceKey 필요, 개발계정 일 10,000회/API
     nrg  상업업무용   RTMSDataSvcNrgTrade /getRTMSDataSvcNrgTrade   (15126463)
     indu 공장·창고 등  RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade  (15126470)
     land 토지         RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade  (15126466)
     apt  아파트       RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev (15126468, 상세 — 지번 완전 공개)
     offi 오피스텔     RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade  (15126464)
     rh   연립다세대   RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2    (15126467 — 2026-10 개편판 "...2")
     sh   단독/다가구  RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade      (15126465)
     aptrent  아파트 전월세   RTMSDataSvcAptRent/getRTMSDataSvcAptRent   (15126474)
     offirent 오피스텔 전월세 RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent (15126475)
     값은 환경변수 RTMS_SERVICE_KEY 또는 ~/.config/rtms/service_key 파일에서 읽는다.
     (공개 저장소·코드에 키를 넣지 않는다.)
  ② (키 없이, 상업업무용만) 국토교통부 실거래가 공개시스템 자료제공 CSV
     POST https://rt.molit.go.kr/pt/xls/ptXlsCSVDown.do  (시도별 1년 범위·일 100회)
     이 환경의 셸에서는 2026-12-19 현재 접속이 막혀 있다(타임아웃). 브라우저로는 받힌다.
  ③ (백필, 상업업무용만) 이미 받아 둔 5년치 원본 CSV(work/rtms/rtms_all.csv)를 읽어 같은 형식으로 변환.

출력(중간 산출물, 작업 폴더 전용):
  {"meta": {...}, "deals": [{sgg,type,jibun,road,zone,use,road_cond,area,land,
                              amt_man,floor,buyer,seller,ym,day,share,built,
                              cancel,deal_type,agency,api,name,house_type,jimok,...}, ...]}
  · 매수/매도는 공개된 '개인/법인/공공기관/기타' 구분만 둔다(실명 없음).
  · 해제(취소) 신고 건은 cancel 값이 채워져 있고, 매처에서 제외한다.
  · api: 원천 API 코드(NrgTrade·InduTrade·LandTrade·AptTradeDev·OffiTrade·RHTrade2·SHTrade·AptRent·OffiRent).
    기존 시드/CSV 레코드는 api 없음(= NrgTrade 취급).
  · 전월세 2종(AptRent·OffiRent)은 deal_category="rent" · deposit(보증금 만원) · monthly_rent(월세 만원)로
    구분하고 amt_man(매매가)은 비운다. 매매 레코드는 deal_category="sale".

사용 예
  python3 tools/rtms_collect.py --source api --types all --months 2 --out work/deals.json
  python3 tools/rtms_collect.py --source api --types aptrent offirent --months 1 --end 2026-11-30 --out work/deals.json
  python3 tools/rtms_collect.py --source api --types indu land apt offi rh sh --months 1 --out work/deals.json
  python3 tools/rtms_collect.py --source api --types nrg --months 6 --out work/deals.json
  python3 tools/rtms_collect.py --source api --months 2 --only 서울특별시 경기도
  python3 tools/rtms_collect.py --source archive --archive /workspace/work/rtms/rtms_all.csv --months 6 --out work/deals.json
"""
import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LAWD_PATH = os.path.join(BASE_DIR, "rtms_lawd_cd.json")
LAWD = json.load(open(LAWD_PATH, encoding="utf-8"))

API_URL = "https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade"
API_DOC = "https://www.data.go.kr/data/15126463/openapi.do"
CSV_URL = "https://rt.molit.go.kr/pt/xls/ptXlsCSVDown.do"
CSV_DOC = "https://rt.molit.go.kr/pt/xls/xls.do"

# 2026-12-19 실호출로 확인한 7종 매매 API (같은 serviceKey 사용)
API_TYPES = {
    "nrg": {"id": "NrgTrade", "label": "상업업무용", "name": "국토교통부_상업업무용 부동산 매매 실거래가 자료",
            "url": "https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade",
            "doc": API_DOC},
    "indu": {"id": "InduTrade", "label": "공장창고", "name": "국토교통부_공장 및 창고 등 부동산 매매 실거래가 자료",
             "url": "https://apis.data.go.kr/1613000/RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade",
             "doc": "https://www.data.go.kr/data/15126470/openapi.do"},
    "land": {"id": "LandTrade", "label": "토지", "name": "국토교통부_토지 매매 실거래가 자료",
             "url": "https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade",
             "doc": "https://www.data.go.kr/data/15126466/openapi.do"},
    "apt": {"id": "AptTradeDev", "label": "아파트", "name": "국토교통부_아파트 매매 실거래가 상세 자료",
            "url": "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev",
            "doc": "https://www.data.go.kr/data/15126468/openapi.do"},
    "offi": {"id": "OffiTrade", "label": "오피스텔", "name": "국토교통부_오피스텔 매매 실거래가 자료",
             "url": "https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade",
             "doc": "https://www.data.go.kr/data/15126464/openapi.do"},
    "rh": {"id": "RHTrade2", "label": "연립다세대", "name": "국토교통부_연립다세대 매매 실거래가 자료",
           "url": "https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2",
           "doc": "https://www.data.go.kr/data/15126467/openapi.do"},
    "sh": {"id": "SHTrade", "label": "단독다가구", "name": "국토교통부_단독/다가구 매매 실거래가 자료",
           "url": "https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade",
           "doc": "https://www.data.go.kr/data/15126465/openapi.do"},
    # 2026-12-19 전월세 2종 추가 (같은 serviceKey · 응답 필드는 probe_all XML 실측)
    "aptrent": {"id": "AptRent", "label": "아파트전월세", "name": "국토교통부_아파트 전월세 실거래가 자료",
                "url": "https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent",
                "doc": "https://www.data.go.kr/data/15126474/openapi.do", "rent": True},
    "offirent": {"id": "OffiRent", "label": "오피스텔전월세", "name": "국토교통부_오피스텔 전월세 실거래가 자료",
                 "url": "https://apis.data.go.kr/1613000/RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent",
                 "doc": "https://www.data.go.kr/data/15126475/openapi.do", "rent": True},
}
RENT_IDS = {v["id"] for v in API_TYPES.values() if v.get("rent")}
TYPE_KEYS = list(API_TYPES.keys())


def resolve_types(values):
    """--types 인자(all · 키 nrg/indu/... · API 코드 · 한글 라벨, 쉼표 구분 허용) → 키 목록."""
    if not values:
        return ["nrg"]
    alias = {}
    for k, v in API_TYPES.items():
        for a in (k, v["id"], v["label"]):
            alias[a.lower()] = k
    out = []
    for raw in values:
        for part in str(raw).split(","):
            s = part.strip()
            if not s:
                continue
            if s.lower() == "all":
                return list(TYPE_KEYS)
            k = alias.get(s) or alias.get(s.lower())
            if not k:
                raise SystemExit("알 수 없는 유형: %s (가능: all, %s)" % (s, ", ".join(TYPE_KEYS)))
            if k not in out:
                out.append(k)
    return out or ["nrg"]


UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

# 공개된 거래주체 구분값만 허용한다(그 밖의 값은 실명일 수 있으므로 버린다).
GBN_OK = {"개인", "법인", "공공기관", "기타", "-", ""}

NUM_RE = re.compile(r"-?[\d,.]+")


# ─────────────────────────── 공통 도우미 ───────────────────────────
def clean_gbn(v):
    v = (v or "").strip()
    return v if v in GBN_OK else "-"


def num(v):
    if v is None:
        return None
    s = str(v).replace(",", "").strip()
    if s in ("", "-"):
        return None
    m = NUM_RE.search(s)
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def int_or_none(v):
    n = num(v)
    return int(n) if n is not None else None


def norm_jibun(j):
    """'123-45', '산 12-3' → 공백·선행 0 제거한 표준형."""
    if j is None:
        return ""
    s = str(j).replace(" ", "").strip()
    if not s:
        return ""
    m = re.match(r"^(산)?(\d+)(?:-(\d+))?$", s)
    if not m:
        return s
    a = str(int(m.group(2)))
    b = str(int(m.group(3))) if m.group(3) else ""
    return (m.group(1) or "") + a + (("-" + b) if b else "")


def deal_key(r):
    """같은 거래를 두 번 세지 않기 위한 결정적 키(원천에 거래ID가 없음).

    기존 상업업무용(NrgTrade)·시드/CSV 레코드의 키는 그대로 유지한다(이미 쌓인 데이터와 중복 방지).
    새 유형만 끝에 API 코드를 붙여 유형 간 해시 충돌을 막는다."""
    parts = [
        str(r.get("sgg", "")).strip(), str(r.get("type", "")).strip(),
        norm_jibun(r.get("jibun", "")), str(r.get("ym", "")).strip(),
        str(r.get("day", "")).strip(), str(r.get("amt_man", "")).strip(),
        str(r.get("area", "")).strip(), str(r.get("floor", "")).strip(),
        str(r.get("share", "")).strip(), str(r.get("built", "")).strip(),
        str(r.get("use", "")).strip(),
    ]
    api = str(r.get("api", "") or "").strip()
    if api and api != "NrgTrade":
        parts.append(api)
    # 전월세는 같은 날 같은 면적·층이라도 보증금·월세·계약조건이 달라 거래가 갈린다 → 키에 포함
    if r.get("deal_category") == "rent" or api in RENT_IDS:
        for k in ("deposit", "monthly_rent", "contract_term", "contract_type", "pre_deposit", "pre_monthly_rent"):
            parts.append(str(r.get(k, "")).strip())
    return "rtms-" + hashlib.sha1("|".join(parts).encode("utf-8")).hexdigest()[:16]


def normalize_record(r):
    """모든 소스(API·CSV·보관본) 레코드를 같은 21필드 사전으로 맞춘다."""
    out = {
        "sgg": (r.get("sgg") or "").strip(),
        "type": (r.get("type") or "").strip(),
        "jibun": norm_jibun(r.get("jibun", "")),
        "road": (r.get("road") or "").strip(),
        "zone": (r.get("zone") or "").strip(),
        "use": (r.get("use") or "").strip(),
        "road_cond": (r.get("road_cond") or "").strip(),
        "area": num(r.get("area")),
        "land": num(r.get("land")),
        "amt_man": int_or_none(r.get("amt_man")),
        "floor": int_or_none(r.get("floor")),
        "buyer": clean_gbn(r.get("buyer")),
        "seller": clean_gbn(r.get("seller")),
        "ym": str(r.get("ym") or "").strip()[:6],
        "day": str(r.get("day") or "").strip().zfill(2) if str(r.get("day") or "").strip() else "",
        "share": (r.get("share") or "").strip(),
        "built": int_or_none(r.get("built")),
        "cancel": (r.get("cancel") or "").strip(),
        "deal_type": (r.get("deal_type") or "").strip(),
        "agency": (r.get("agency") or "").strip(),
        # 2026-12-19 다중 유형 확장 — 원천 API 코드 · 단지/건물명 · 주택유형 · 지목 · 아파트 단지코드/동 · 등기일
        "api": (r.get("api") or "").strip(),
        "name": (r.get("name") or "").strip(),
        "house_type": (r.get("house_type") or "").strip(),
        "jimok": (r.get("jimok") or "").strip(),
        "apt_seq": (r.get("apt_seq") or "").strip(),
        "apt_dong": (r.get("apt_dong") or "").strip(),
        "rgst_date": (r.get("rgst_date") or "").strip(),
        # 2026-12-19 전월세 2종 — 거래구분·보증금/월세(만원)·계약조건. 매매 레코드는 deal_category="sale".
        "deal_category": (r.get("deal_category") or "").strip() or ("rent" if (r.get("api") in RENT_IDS) else "sale"),
        "deposit": int_or_none(r.get("deposit")),
        "monthly_rent": int_or_none(r.get("monthly_rent")),
        "contract_term": (r.get("contract_term") or "").strip(),
        "contract_type": (r.get("contract_type") or "").strip(),
        "use_rr_right": (r.get("use_rr_right") or "").strip(),
        "pre_deposit": int_or_none(r.get("pre_deposit")),
        "pre_monthly_rent": int_or_none(r.get("pre_monthly_rent")),
    }
    out["cancel"] = "" if out["cancel"] in ("-", "N", "n") else out["cancel"]
    out["key"] = deal_key(out)
    return out


def month_list(end, months):
    """end(날짜)가 속한 달부터 months개 월(YYYYMM)을 오래된 순으로."""
    y, m = end.year, end.month
    out = []
    for _ in range(months):
        out.append("%04d%02d" % (y, m))
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return sorted(out)


def load_service_key():
    k = (os.environ.get("RTMS_SERVICE_KEY") or "").strip()
    if k:
        return k, "env:RTMS_SERVICE_KEY"
    for p in [os.environ.get("RTMS_KEY_FILE"),
              os.path.expanduser("~/.config/rtms/service_key"),
              "/workspace/.config/rtms/service_key"]:
        if p and os.path.isfile(p):
            try:
                t = open(p, encoding="utf-8").read().strip()
            except OSError:
                continue
            if t:
                return t, "file:" + p
    return None, None


# ─────────────────────── ① 공공데이터포털 API ───────────────────────
API_TIMEOUT = 35      # 요청 1회 소켓 타임아웃(초) — 정상 응답은 0.5~3초, GitHub 러너에선 수 초~수십 초까지 밀린다
API_RETRIES = 3       # 타임아웃·네트워크 오류 시 재시도 횟수(지수 백오프 2·6·18초 + 지터)
BACKOFF_BASE = 2.0    # 실패 i번째 뒤 대기 = min(30, BASE * 3**i) + 지터(0~1.5초)
BACKOFF_CAP = 30.0


class QuotaError(RuntimeError):
    """공공데이터포털 일일 호출 한도 초과(HTTP 429 · resultCode 22) — 그날 안에는 다시 시도해도 풀리지 않는다."""


class CollectAbort(RuntimeError):
    """한도 초과 · 연속 오류 · 시간 예산 초과 — 남은 시군구를 계속 부르지 않고 수집을 멈춘다."""

    def __init__(self, code, message, errors=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.errors = list(errors or [])


def _api_get(api_url, params, timeout=API_TIMEOUT, retries=API_RETRIES):
    qs = urllib.parse.urlencode(params, safe="")
    url = api_url + "?" + qs
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/xml"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read().decode("utf-8", "replace")
            return body
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")
            except Exception:
                pass
            last = "HTTP %s %s" % (e.code, body[:300].replace("\n", " "))
            # 401/403: 키 문제는 재시도하지 않는다 (오류 봉투 본문을 그대로 돌려 _xml_items 가 코드를 읽는다)
            if e.code in (401, 403, 400):
                return body or last
            # 429: 일일 호출 한도 초과 — 기다려도 그날 안에 풀리지 않으므로 재시도하지 않고 바로 알린다
            if e.code == 429:
                raise QuotaError(last)
        except Exception as e:  # 네트워크 오류·타임아웃은 백오프 후 재시도
            last = "%s: %s" % (type(e).__name__, e)
        if i + 1 < retries:
            time.sleep(min(BACKOFF_CAP, BACKOFF_BASE * (3 ** i)) + random.uniform(0, 1.5))
    raise RuntimeError("API 요청 실패: " + str(last))


def _xml_items(body):
    """(items, totalCount) 또는 예외. 공공데이터포털 오류 봉투도 읽는다."""
    try:
        root = ET.fromstring(body)
    except Exception:
        raise RuntimeError("XML 파싱 실패: " + body[:300].replace("\n", " "))
    if root.tag.endswith("OpenAPI_ServiceResponse"):
        hdr = root.find(".//cmmMsgHeader")
        code = (hdr.findtext("returnReasonCode", "") if hdr is not None else "").strip()
        msg = (hdr.findtext("errMsg", "") if hdr is not None else "").strip()
        raise RuntimeError("공공데이터포털 오류 %s %s" % (code, msg))
    code = (root.findtext(".//header/resultCode") or "").strip()
    msg = (root.findtext(".//header/resultMsg") or "").strip()
    if code not in ("00", "000"):
        raise RuntimeError("API resultCode=%s %s" % (code, msg))
    items = []
    for it in root.findall(".//body/items/item"):
        items.append({c.tag: (c.text or "").strip() for c in it})
    total = int_or_none(root.findtext(".//body/totalCount")) or 0
    return items, total


def sgg_with_lawd(lawd, umd):
    """API 의 sggNm 에는 시도가 없다(예 '종로구') → lawd 코드의 정식 '시도 시군구' + ' ' + 읍면동."""
    base = (LAWD.get(lawd or "", "") or "").strip()
    umd = (umd or "").strip()
    return (base + " " + umd).strip() if base else umd


def fix_cached_sgg(s, lawd):
    """구버전 캐시(sgg='종로구 낙원동')를 파일명의 lawd 코드로 보정. 이미 보정된 값은 그대로 둔다."""
    base = (LAWD.get(lawd or "", "") or "").strip()
    s = (s or "").strip()
    if not base or s == base or s.startswith(base + " "):
        return s
    if " " in base:
        short = base.split(" ", 1)[1]            # 시군구 부분(예 '성남시 분당구')
        if s == short or s.startswith(short + " "):
            return (base + " " + s[len(short):].strip()).strip()
    return (base + " " + s).strip() if s else base


def api_item_to_rec(api_key, d, lawd=""):
    """API item(영문 필드) → 표준 레코드. 유형별 필드 매핑(2026-12-19 실응답 확인).

    유형별 면적·유형 필드
      nrg/indu  buildingAr(건물면적) · plottageAr(대지면적) · buildingUse · landUse · buildingType(일반/집합)
      land      dealArea(토지면적) · jimok(지목) · landUse            — buildingType 없음
      apt       excluUseAr(전용) · aptNm · aptSeq · aptDong · roadNm · bonbun/bubun — sggNm 없음(lawd 코드로 보충)
      offi      excluUseAr(전용) · offiNm                            — sggNm 있음
      rh        excluUseAr(전용) · landAr(대지권면적) · mhouseNm · houseType(연립/다세대) — sggNm 없음
      sh        totalFloorAr(연면적) · plottageAr(대지면적) · houseType(단독/다가구) — sggNm 없음

    sgg 는 lawd 코드의 정식 '시도 시군구' + ' ' + 읍면동 (API 응답의 sggNm 에는 시도가 없다).
    """
    ym = "%04d%02d" % (int_or_none(d.get("dealYear")) or 0, int_or_none(d.get("dealMonth")) or 0)
    day = str(d.get("dealDay") or "").strip()
    cdeal = (d.get("cdealType") or "").strip()
    sgg_nm = (d.get("sggNm") or "").strip()
    umd = (d.get("umdNm") or "").strip()
    sgg = sgg_with_lawd(lawd, umd) if (lawd and LAWD.get(lawd)) else (sgg_nm + " " + umd).strip()
    base = {
        "sgg": sgg,
        "jibun": d.get("jibun"),
        "amt_man": d.get("dealAmount"),
        "floor": d.get("floor"),
        "buyer": d.get("buyerGbn"),
        "seller": d.get("slerGbn"),
        "ym": ym,
        "day": day,
        "share": d.get("shareDealingType"),
        "built": d.get("buildYear"),
        "cancel": (d.get("cdealDay") or "").strip() if cdeal in ("O", "Y", "1") else "",
        "deal_type": d.get("dealingGbn"),
        "agency": d.get("estateAgentSggNm"),
        "api": API_TYPES[api_key]["id"],
    }
    if api_key in ("nrg", "indu"):
        base.update({"type": d.get("buildingType"), "zone": d.get("landUse"), "use": d.get("buildingUse"),
                     "area": d.get("buildingAr"), "land": d.get("plottageAr")})
    elif api_key == "land":
        # 필지 단위 거래: 면적은 dealArea. 건물유형 없음(빈 값). 지목은 use·jimok 양쪽에 둔다.
        base.update({"type": "", "zone": d.get("landUse"), "use": d.get("jimok"),
                     "area": d.get("dealArea"), "land": d.get("dealArea"), "jimok": d.get("jimok")})
    elif api_key == "apt":
        ji = str(d.get("jibun") or "").strip()
        if not ji:  # 지번이 비면 본번/부번으로 복원
            bb = int_or_none(d.get("bonbun")) or 0
            bu = int_or_none(d.get("bubun")) or 0
            if bb:
                ji = str(bb) + (("-" + str(bu)) if bu else "")
        base.update({"jibun": ji, "type": "집합", "use": "아파트", "name": d.get("aptNm"),
                     "house_type": "아파트", "area": d.get("excluUseAr"), "road": d.get("roadNm"),
                     "apt_seq": d.get("aptSeq"), "apt_dong": d.get("aptDong"),
                     "rgst_date": d.get("rgstDate")})
    elif api_key == "offi":
        base.update({"type": "집합", "use": "오피스텔", "name": d.get("offiNm"), "house_type": "오피스텔",
                     "area": d.get("excluUseAr")})
    elif api_key == "rh":
        ht = (d.get("houseType") or "").strip()
        base.update({"type": "집합", "use": ht, "name": d.get("mhouseNm"), "house_type": ht,
                     "area": d.get("excluUseAr"), "land": d.get("landAr"), "rgst_date": d.get("rgstDate")})
    elif api_key == "sh":
        ht = (d.get("houseType") or "").strip()
        base.update({"type": "일반", "use": ht, "house_type": ht,
                     "area": d.get("totalFloorAr"), "land": d.get("plottageAr")})
    elif api_key == "aptrent":
        # 아파트 전월세: sggNm 없음 → lawd 보충. aptNm·aptSeq·roadnm·excluUseAr·deposit·monthlyRent
        # (probe XML 실측 2026-11: contractTerm/contractType·preDeposit·preMonthlyRent·useRRRight 포함, 값은 공백 가능)
        base.update({"type": "집합", "use": "아파트", "name": d.get("aptNm"), "house_type": "아파트",
                     "area": d.get("excluUseAr"), "road": d.get("roadnm"), "apt_seq": d.get("aptSeq"),
                     "deal_category": "rent", "deposit": d.get("deposit"), "monthly_rent": d.get("monthlyRent"),
                     "contract_term": d.get("contractTerm"), "contract_type": d.get("contractType"),
                     "use_rr_right": d.get("useRRRight"), "pre_deposit": d.get("preDeposit"),
                     "pre_monthly_rent": d.get("preMonthlyRent")})
    elif api_key == "offirent":
        # 오피스텔 전월세: sggNm 있음 · offiNm · excluUseAr · deposit · monthlyRent
        base.update({"type": "집합", "use": "오피스텔", "name": d.get("offiNm"), "house_type": "오피스텔",
                     "area": d.get("excluUseAr"), "deal_category": "rent", "deposit": d.get("deposit"),
                     "monthly_rent": d.get("monthlyRent"), "contract_term": d.get("contractTerm"),
                     "contract_type": d.get("contractType"), "use_rr_right": d.get("useRRRight"),
                     "pre_deposit": d.get("preDeposit"), "pre_monthly_rent": d.get("preMonthlyRent")})
    return normalize_record(base)


def _is_quota_msg(msg):
    """본문이 HTTP 200 으로 오는 한도 초과 봉투(returnReasonCode 22 · LIMITED_NUMBER…)인지."""
    m = str(msg or "")
    return "LIMITED_NUMBER" in m or "공공데이터포털 오류 22 " in m


def collect_api(service_key, lawds, months, cache_dir, types=None, refresh=False, pause=0.25,
                max_consecutive_errors=6, deadline=None, progress_every=25, progress=None,
                passes=3, cooldown=60, cooldown_max=300, max_cooldowns=4,
                timeout=None, retries=None):
    """유형 × LAWD_CD × 월별로 API를 호출(페이지네이션)해 표준 레코드를 모은다.

    캐시: 상업업무용(nrg)은 기존 flat 캐시(cache_dir/<lawd>_<ym>.json)를 그대로 쓰고,
          다른 유형은 cache_dir/<API id>/<lawd>_<ym>.json 에 둔다(기존 캐시와 충돌 없음).
          성공한 단위(시군구×월)는 그때그때 파일로 저장하므로, 같은 날 다시 돌리면(--refresh 없이)
          끝난 단위는 건너뛰고 못 받은 단위만 이어서 받는다(resume).

    2027-01-01 보강 — 국토부 API가 GitHub 러너에서 간헐적으로 응답을 끊는다(URLError timed out,
    RemoteDisconnected). 25초×3회씩 끊기면 한 단위에 80초가 걸리고, 8단위 연속 실패로 바로 포기하니
    10분 만에 그 유형 전체가 실패했다(nrg·rh·sh·indu 등 순환이동). 그래서:
      · 요청 timeout 기본 35초, 재시도 지수 백오프(2·6·18초 + 지터)
      · 단위 실패가 연속 max_consecutive_errors건 이어지면 곧바로 중단하지 않고
        cooldown(60→120→240→300초) 쉬었다가 이어서 다시 시도한다(최대 max_cooldowns회).
      · 한 바퀴(pass)를 돈 뒤에도 빠진 단위가 있으면 cooldown 뒤 다시 돈다(기본 3 passes).
      · 요청 간 pause(기본 0.25초)로 같은 인증키에 대한 연속 요청을 늦춘다.
      · 한도 초과(HTTP 429 · 코드 22)만 즉시 중단한다(그날 안에는 안 풀림).
      · 시간 예산·재시도를 다 써서 빠진 단위는 info['failedUnits']에 남기고, 지금까지 모은
        레코드는 그대로 돌려준다(부분 성공 — main 이 파일로 쓰고 exit 3).
    반환: (records, info) — info = {calls, errors, failedUnits, complete, aborted}
    """
    types = list(types or ["nrg"])
    timeout = timeout or API_TIMEOUT
    retries = retries or API_RETRIES
    out, calls, errors, failed_units = [], 0, [], []
    aborted = None
    t0 = time.time()
    emit = progress or (lambda s: print(s, file=sys.stderr, flush=True))
    for tk in types:
        info = API_TYPES[tk]
        api_id = info["id"]
        tdir = cache_dir if tk == "nrg" else os.path.join(cache_dir, api_id)
        os.makedirs(tdir, exist_ok=True)
        units = [(lawd, ym) for lawd in lawds for ym in months]
        total_units = len(units)
        done_units = 0
        n_deals = 0
        pending = []
        for lawd, ym in units:
            cf = os.path.join(tdir, "%s_%s.json" % (lawd, ym))
            if os.path.isfile(cf) and not refresh:
                try:
                    c = json.load(open(cf, encoding="utf-8"))
                    if c.get("api") in (None, api_id):      # 기존 nrg 캐시는 api 필드가 없다
                        lawd0 = c.get("lawd") or lawd
                        deals = c.get("deals", [])
                        for r in deals:
                            ns = fix_cached_sgg(r.get("sgg", ""), lawd0)
                            if ns != r.get("sgg", ""):
                                r["sgg"] = ns
                                r["key"] = deal_key(r)   # 키에 sgg 가 들어가므로 함께 다시 계산
                            if not r.get("api"):
                                r["api"] = api_id      # 구버전 캐시 보정(NrgTrade 는 키에 api 미포함)
                        out.extend(deals)
                        n_deals += len(deals)
                        done_units += 1
                        continue
                except Exception:
                    pass
            pending.append((lawd, ym))
        emit("[%s] 수집 시작 — 시군구 %d × 월 %d = %d건 (캐시 %d · 요청 필요 %d) · timeout=%ds×%d회 · 지연 %.2fs · 패스 %d · 시간예산 %s" % (
            tk, len(lawds), len(months), total_units, done_units, len(pending), timeout, retries, pause, passes,
            ("%d초" % max(0, int(deadline - time.time()))) if deadline else "없음"))
        consec_errors = 0
        cooldowns_used = 0
        for pass_no in range(1, passes + 1):
            if not pending:
                break
            if pass_no > 1:
                if deadline and (deadline - time.time()) < cooldown + 30:
                    emit("[%s] 시간 예산이 부족해 %d차 재시도를 건너뛴다 (남은 %d건)" % (tk, pass_no, len(pending)))
                    break
                emit("[%s] %d건 남음 — %d차 재시도 전 %.0f초 대기" % (tk, len(pending), pass_no, cooldown))
                time.sleep(cooldown)
                consec_errors = 0
            still, stop_type = [], False
            i = 0
            while i < len(pending):
                lawd, ym = pending[i]
                i += 1
                if deadline and time.time() > deadline:
                    still.extend(pending[i - 1:])
                    aborted = aborted or "time_budget_exceeded"
                    emit("[%s] 시간 예산 초과 — %d/%d건 처리 후 중단 (남은 %d건)" % (
                        tk, done_units, total_units, len(still)))
                    break
                cf = os.path.join(tdir, "%s_%s.json" % (lawd, ym))
                page, total, recs, failed = 1, None, [], False
                while True:
                    try:
                        body = _api_get(info["url"], {
                            "serviceKey": service_key, "LAWD_CD": lawd, "DEAL_YMD": ym,
                            "numOfRows": 1000, "pageNo": page,
                        }, timeout=timeout, retries=retries)
                        calls += 1
                        items, total = _xml_items(body)
                    except QuotaError as e:
                        err = {"type": tk, "lawd": lawd, "ym": ym, "page": page, "error": str(e)[:300]}
                        errors.append(err)
                        emit("[%s] 한도 초과 %s/%s: %s" % (tk, lawd, ym, str(e)[:200]))
                        aborted = "api_quota_exceeded"
                        still.extend(pending[i - 1:])
                        failed = True
                        break
                    except Exception as e:
                        err = {"type": tk, "lawd": lawd, "ym": ym, "page": page, "error": str(e)[:300]}
                        errors.append(err)
                        emit("[%s] 오류 %s/%s p%d: %s" % (tk, lawd, ym, page, str(e)[:200]))
                        if _is_quota_msg(e):
                            aborted = "api_quota_exceeded"
                            still.extend(pending[i - 1:])
                        failed = True
                        break
                    recs.extend(api_item_to_rec(tk, x, lawd) for x in items)
                    if not items or page * 1000 >= (total or 0) or page >= 50:
                        break
                    page += 1
                    time.sleep(pause)
                if aborted:
                    break
                if not failed:
                    consec_errors = 0
                    json.dump({"api": api_id, "lawd": lawd, "ym": ym, "total": total,
                               "fetchedAt": dt.datetime.now().isoformat(timespec="seconds"),
                               "deals": recs}, open(cf, "w", encoding="utf-8"), ensure_ascii=False)
                    out.extend(recs)
                    n_deals += len(recs)
                    done_units += 1
                else:
                    still.append((lawd, ym))
                    consec_errors += 1
                    if consec_errors >= max_consecutive_errors:
                        cooldowns_used += 1
                        left = len(still) + len(pending) - i
                        if cooldowns_used > max_cooldowns:
                            emit("[%s] 연속 %d건 실패 — 쿨다운 %d회를 다 써서 남은 %d건을 접는다" % (
                                tk, consec_errors, max_cooldowns, left))
                            still.extend(pending[i:])
                            stop_type = True
                            break
                        cool = min(cooldown_max, cooldown * (2 ** (cooldowns_used - 1)))
                        if deadline and (deadline - time.time()) < cool + 30:
                            emit("[%s] 연속 %d건 실패 — 시간 예산이 부족해 쿨다운을 건너뛴다 (남은 %d건)" % (
                                tk, consec_errors, left))
                            still.extend(pending[i:])
                            stop_type = True
                            break
                        emit("[%s] 연속 %d건 실패 — %.0f초 쉬었다가 이어서 다시 시도 (%d/%d건 완료 · 쿨다운 %d/%d)" % (
                            tk, consec_errors, cool, done_units, total_units, cooldowns_used, max_cooldowns))
                        time.sleep(cool)
                        consec_errors = 0
                if progress_every and (done_units % progress_every == 0 or done_units == total_units):
                    emit("[%s] %d/%d건 완료 — deals=%d calls=%d err=%d 경과 %.0fs%s" % (
                        tk, done_units, total_units, n_deals, calls, len(errors), time.time() - t0,
                        (" 남은예산 %d초" % max(0, int(deadline - time.time()))) if deadline else ""))
                time.sleep(pause)
            pending = still
            if stop_type:
                break
        if pending:
            failed_units.extend({"type": tk, "lawd": lawd, "ym": ym} for lawd, ym in pending)
            emit("[%s] 마침 — %d/%d건 성공, %d건 실패(다음 실행 때 같은 날 캐시로 이어받음)" % (
                tk, done_units, total_units, len(pending)))
        if aborted:
            break
        if deadline and time.time() >= deadline:
            aborted = aborted or "time_budget_exceeded"
            break
    return out, {"calls": calls, "errors": errors, "failedUnits": failed_units,
                 "complete": not failed_units and not aborted, "aborted": aborted}


# ────────────── ② 실거래가 공개시스템 CSV(키 없이) ──────────────
SIDO_CSV = {"서울특별시": "11", "경기도": "41"}  # 2026-11-27 수집 때 실제로 동작한 값


def collect_csv(sidos, date_from, date_to, pause=2.0):
    """rt.molit.go.kr 조건별 자료제공 CSV(POST). 시도당 1회·최대 1년."""
    out, errors = [], []
    for name in sidos:
        code = SIDO_CSV.get(name)
        if not code:
            errors.append({"sido": name, "error": "시도 코드 미등록(셸에서 확인 필요)"})
            continue
        data = urllib.parse.urlencode({
            "srhThingNo": "F", "srhDelngSecd": "1", "srhAddrGbn": "1", "srhLfstsSecd": "1",
            "srhSidoCd": code, "srhSggCd": "", "srhEmdCd": "", "srhLoadCd": "",
            "srhFromDt": date_from, "srhToDt": date_to, "srhNewRonSecd": "", "mobileAt": "",
        }).encode()
        req = urllib.request.Request(CSV_URL, data=data, headers={
            "User-Agent": UA, "Referer": CSV_DOC + "?mobileAt=", "Origin": "https://rt.molit.go.kr",
            "Content-Type": "application/x-www-form-urlencoded", "Accept": "*/*",
        })
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                raw = r.read()
        except Exception as e:
            errors.append({"sido": name, "error": "%s: %s" % (type(e).__name__, e)})
            continue
        out.extend(parse_csv_bytes(raw))
        time.sleep(pause)
    return out, {"errors": errors}


def parse_csv_bytes(raw):
    """공개시스템 CSV(cp949) → 표준 레코드. 머리말 줄에서 헤더를 찾는다."""
    text = raw.decode("cp949", "replace")
    lines = text.splitlines()
    hi = None
    for i, ln in enumerate(lines[:60]):
        if ln.lstrip('"').startswith("NO") and "시군구" in ln:
            hi = i
            break
    if hi is None:
        return []
    rd = csv.DictReader(io.StringIO("\n".join(lines[hi:])))
    out = []
    for row in rd:
        d = {k: (v or "").strip() for k, v in row.items() if k}
        out.append(normalize_record({
            "sgg": d.get("시군구"), "type": d.get("유형"), "jibun": d.get("지번"),
            "road": d.get("도로명"), "zone": d.get("용도지역"), "use": d.get("건축물주용도"),
            "road_cond": d.get("도로조건"), "area": d.get("전용/연면적(㎡)"),
            "land": d.get("대지면적(㎡)"), "amt_man": d.get("거래금액(만원)"),
            "floor": d.get("층"), "buyer": d.get("매수"), "seller": d.get("매도"),
            "ym": d.get("계약년월"), "day": d.get("계약일"), "share": d.get("지분구분"),
            "built": d.get("건축년도"), "cancel": d.get("해제사유발생일"),
            "deal_type": d.get("거래유형"), "agency": d.get("중개사소재지"),
        }))
    return out


# ───────────────── ③ 보관 원본(5년치)에서 꺼내기 ─────────────────
def collect_archive(path, months):
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    want = set(months)
    out = []
    for r in rows:
        if r.get("ym", "") not in want:
            continue
        out.append(normalize_record(r))
    return out, {"archive": path, "rows": len(rows)}


# ───────────────────────────── main ─────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="국토부 부동산 매매 실거래(rtms) 수집 — 상업업무용·공장창고·토지·아파트·오피스텔·연립다세대·단독다가구")
    ap.add_argument("--source", choices=["api", "csv", "archive"], default="api")
    ap.add_argument("--types", nargs="*", default=None,
                    help="수집 유형: all 또는 nrg indu land apt offi rh sh aptrent(아파트전월세) offirent(오피스텔전월세). 기본 nrg")
    ap.add_argument("--months", type=int, default=2, help="최근 몇 개월(당월 포함)")
    ap.add_argument("--end", default="", help="기준일 YYYY-MM-DD(기본 오늘)")
    ap.add_argument("--only", nargs="*", default=None, help="시도 이름 필터 예: 서울특별시 경기도")
    ap.add_argument("--lawd", nargs="*", default=None, help="LAWD_CD 직접 지정")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cache", default="/workspace/work/rtms_pipeline/raw_api")
    ap.add_argument("--refresh", action="store_true", help="API 캐시 무시하고 다시 받기")
    ap.add_argument("--archive", default="", help="--source archive 원본 경로")
    ap.add_argument("--sido", nargs="*", default=None, help="--source csv 시도 이름")
    ap.add_argument("--from", dest="date_from", default="")
    ap.add_argument("--to", dest="date_to", default="")
    ap.add_argument("--max-seconds", type=int, default=0,
                    help="수집 전체 시간 예산(초). 0=제한 없음. 넘으면 멈추고 지금까지 모은 것을 저장한 뒤 exit 3")
    ap.add_argument("--pause", type=float, default=0.25, help="단위(시군구×월)·페이지 요청 사이 지연(초). 기본 0.25")
    ap.add_argument("--timeout", type=int, default=API_TIMEOUT, help="요청 1회 소켓 타임아웃(초). 기본 %d" % API_TIMEOUT)
    ap.add_argument("--retries", type=int, default=API_RETRIES, help="요청 1회당 재시도 횟수(지수 백오프). 기본 %d" % API_RETRIES)
    ap.add_argument("--passes", type=int, default=3, help="빠진 단위를 다시 도는 바퀴 수. 기본 3")
    ap.add_argument("--consecutive-errors", type=int, default=6, help="연속 실패 단위가 이만큼 차면 쿨다운. 기본 6")
    ap.add_argument("--cooldown", type=int, default=60, help="연속 실패 뒤 첫 쿨다운(초). 60→120→240→300(최대 300)")
    ap.add_argument("--max-cooldowns", type=int, default=4, help="한 유형에서 쿨다운 최대 횟수. 기본 4")
    ap.add_argument("--shard", default="", help="지역 분할 실행 'i/n' (0부터) — 시군구 목록을 n조각 내 i번째만 수집")
    a = ap.parse_args()

    types = resolve_types(a.types)
    end = dt.date.fromisoformat(a.end) if a.end else dt.date.today()
    months = month_list(end, a.months)
    meta = {"source": a.source, "months": months, "collectedAt": dt.datetime.now().isoformat(timespec="seconds"),
            "api": API_TYPES[types[0]]["url"], "apiDoc": API_TYPES[types[0]]["doc"], "csvDoc": CSV_DOC,
            "lawdDoc": LAWD_PATH, "lawdCount": len(LAWD), "types": types,
            "apis": {API_TYPES[t]["label"]: {"id": API_TYPES[t]["id"], "name": API_TYPES[t]["name"],
                                             "url": API_TYPES[t]["url"], "doc": API_TYPES[t]["doc"]} for t in types}}

    if a.source == "api":
        key, key_src = load_service_key()
        if not key:
            print(json.dumps({"ok": False, "code": "no_service_key",
                              "message": "공공데이터포털 인증키가 없습니다. RTMS_SERVICE_KEY 환경변수 또는 "
                                         "~/.config/rtms/service_key 파일에 넣으세요. 신청: " + API_DOC},
                             ensure_ascii=False))
            return 2
        lawds = a.lawd or [k for k, v in LAWD.items()
                           if not a.only or any(v.startswith(s) for s in a.only)]
        if a.shard:
            try:
                shard_i, shard_n = [int(x) for x in a.shard.split("/")]
                if shard_n < 1 or shard_i < 0 or shard_i >= shard_n:
                    raise ValueError
            except Exception:
                ap.error("--shard 는 'i/n' 형식이어야 합니다 (예: 0/2)")
            lawds = [k for j, k in enumerate(lawds) if j % shard_n == shard_i]
            meta["shard"] = {"index": shard_i, "of": shard_n}
        deadline = (time.time() + a.max_seconds) if a.max_seconds else None
        t0 = time.time()
        recs, info = collect_api(key, lawds, months, a.cache, types=types, refresh=a.refresh,
                                 pause=a.pause, passes=a.passes, cooldown=a.cooldown,
                                 max_consecutive_errors=a.consecutive_errors,
                                 max_cooldowns=a.max_cooldowns, timeout=a.timeout, retries=a.retries,
                                 deadline=deadline)
        meta.update({"keySource": key_src, "lawdCount": len(lawds), "calls": info["calls"],
                     "errors": info["errors"][:20], "errorCount": len(info["errors"]),
                     "failedUnits": len(info["failedUnits"]), "complete": info["complete"],
                     "aborted": info.get("aborted"), "failedSample": info["failedUnits"][:10]})
    elif a.source == "csv":
        sido = a.sido or ["서울특별시", "경기도"]
        d_from = a.date_from or (end - dt.timedelta(days=365)).isoformat()
        d_to = a.date_to or end.isoformat()
        recs, info = collect_csv(sido, d_from, d_to)
        meta.update({"sidos": sido, "from": d_from, "to": d_to, "errors": info["errors"]})
        meta["count"] = len(recs)
        meta["ok"] = len(recs) > 0
        json.dump({"meta": meta, "deals": recs}, open(a.out, "w", encoding="utf-8"), ensure_ascii=False)
        print(json.dumps({"ok": meta["ok"], "count": len(recs), "errors": info["errors"][:3]}, ensure_ascii=False))
        return 0 if recs else 4
    else:
        if not a.archive:
            ap.error("--source archive 에는 --archive <경로> 가 필요합니다")
        recs, info = collect_archive(a.archive, months)
        meta.update(info)

    # 중복 제거(원천에 거래 ID가 없어 내용 해시로 같은 거래를 한 번만)
    seen, uniq = set(), []
    for r in recs:
        if r["key"] in seen:
            continue
        seen.add(r["key"])
        uniq.append(r)
    # 유형별 건수·지번 마스킹(‘*’) 비율 — 실측 보고용
    id2label = {v["id"]: v["label"] for v in API_TYPES.values()}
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
        cat = "rent" if (r.get("deal_category") == "rent" or api_id in RENT_IDS) else "sale"
        by_cat[cat] += 1
    meta["byType"] = by_type
    meta["byCategory"] = by_cat
    # 해제 건은 남겨 두되(감사용) 개수만 meta 에 표기
    meta["count"] = len(uniq)
    meta["canceled"] = sum(1 for r in uniq if r.get("cancel"))
    if a.source == "api":
        # 부분 성공: 못 받은 단위가 남았거나 한도·시간예산으로 멈췄다 — 모은 레코드는 그대로 파일에 쓴다.
        # (rtms_merge → rtms_match 는 upsert 라, 이 파일로도 받은 만큼은 오늘 바로 반영된다.)
        incomplete = bool(info.get("failedUnits") or info.get("aborted"))
        failed_code = info.get("aborted") or ("units_pending" if info.get("failedUnits") else None)
        if incomplete and not uniq:
            failed_code = failed_code or "api_failed"
    else:
        incomplete, failed_code = False, None
    meta["complete"] = not incomplete
    meta["failedUnits"] = (meta.get("failedUnits") or 0) if a.source == "api" else 0
    json.dump({"meta": meta, "deals": uniq}, open(a.out, "w", encoding="utf-8"), ensure_ascii=False)
    summary = {"ok": not incomplete, "partial": incomplete and bool(uniq),
               "source": a.source, "types": types, "months": months,
               "count": len(uniq), "canceled": meta["canceled"],
               "errors": len(meta.get("errors", [])), "byType": by_type, "byCategory": by_cat,
               "calls": meta.get("calls"),
               "failedUnits": meta.get("failedUnits") if a.source == "api" else 0,
               "failedSample": (meta.get("failedSample") or [])[:5] if a.source == "api" else [],
               "complete": not incomplete,
               "code": failed_code,
               "errorSamples": (meta.get("errors") or [])[:3],
               "elapsedSec": round(time.time() - t0) if a.source == "api" else None}
    if incomplete:
        summary["message"] = ("[%s] 미수집 %d건(%s) — 받은 %d건은 저장했다. 같은 날 다시 돌리면 캐시로 이어받는다" % (
            ",".join(types), meta.get("failedUnits") or 0, failed_code, len(uniq)))
    print(json.dumps(summary, ensure_ascii=False))
    return 3 if incomplete else 0


if __name__ == "__main__":
    sys.exit(main())
