#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""국토교통부 상업업무용 부동산 매매 실거래 신고분 수집기 (rtms_collect)

출처
  ① (기본) 공공데이터포털 「국토교통부_상업업무용 부동산 매매 실거래가 자료」
     문서   https://www.data.go.kr/data/15126463/openapi.do
     요청   https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade
     인증키 serviceKey 필요(활용신청 자동승인). 개발계정 일 10,000회.
     값은 환경변수 RTMS_SERVICE_KEY 또는 ~/.config/rtms/service_key 파일에서 읽는다.
     (공개 저장소·코드에 키를 넣지 않는다.)
  ② (키 없이) 국토교통부 실거래가 공개시스템 자료제공 CSV
     POST https://rt.molit.go.kr/pt/xls/ptXlsCSVDown.do  (시도별 1년 범위·일 100회)
     이 환경의 셸에서는 2026-12-19 현재 접속이 막혀 있다(타임아웃). 브라우저로는 받힌다.
  ③ (백필) 이미 받아 둔 5년치 원본 CSV(work/rtms/rtms_all.csv)를 읽어 같은 형식으로 변환.

출력(중간 산출물, 작업 폴더 전용):
  {"meta": {...}, "deals": [{sgg,type,jibun,road,zone,use,road_cond,area,land,
                              amt_man,floor,buyer,seller,ym,day,share,built,
                              cancel,deal_type,agency,key}, ...]}
  · 매수/매도는 공개된 '개인/법인/공공기관/기타' 구분만 둔다(실명 없음).
  · 해제(취소) 신고 건은 cancel 값이 채워져 있고, 매처에서 제외한다.

사용 예
  python3 tools/rtms_collect.py --source api --months 6 --out work/deals.json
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
    """같은 거래를 두 번 세지 않기 위한 결정적 키(원천에 거래ID가 없음)."""
    parts = [
        str(r.get("sgg", "")).strip(), str(r.get("type", "")).strip(),
        norm_jibun(r.get("jibun", "")), str(r.get("ym", "")).strip(),
        str(r.get("day", "")).strip(), str(r.get("amt_man", "")).strip(),
        str(r.get("area", "")).strip(), str(r.get("floor", "")).strip(),
        str(r.get("share", "")).strip(), str(r.get("built", "")).strip(),
        str(r.get("use", "")).strip(),
    ]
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
def _api_get(params, timeout=40, retries=3):
    qs = urllib.parse.urlencode(params, safe="")
    url = API_URL + "?" + qs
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
            # 401/403: 키 문제는 재시도하지 않는다
            if e.code in (401, 403):
                return body or last
        except Exception as e:  # 네트워크 오류는 백오프 후 재시도
            last = "%s: %s" % (type(e).__name__, e)
        time.sleep(1.5 * (i + 1))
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


def api_item_to_rec(d, lawd=None):
    """API item(영문 필드) → 표준 레코드. sgg 는 lawd 코드의 정식 시도+시군구명으로 만든다."""
    ym = "%04d%02d" % (int_or_none(d.get("dealYear")) or 0, int_or_none(d.get("dealMonth")) or 0)
    day = str(d.get("dealDay") or "").strip()
    cdeal = (d.get("cdealType") or "").strip()
    sgg = (sgg_with_lawd(lawd, d.get("umdNm")) if (lawd and LAWD.get(lawd))
           else ((d.get("sggNm") or "").strip() + " " + (d.get("umdNm") or "").strip()).strip())
    return normalize_record({
        "sgg": sgg,
        "type": d.get("buildingType"),
        "jibun": d.get("jibun"),
        "zone": d.get("landUse"),
        "use": d.get("buildingUse"),
        "area": d.get("buildingAr"),
        "land": d.get("plottageAr"),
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
    })


def collect_api(service_key, lawds, months, cache_dir, refresh=False, pause=0.08):
    """LAWD_CD × 월별로 API를 호출(페이지네이션)해 표준 레코드를 모은다."""
    os.makedirs(cache_dir, exist_ok=True)
    out, calls, errors = [], 0, []
    for lawd in lawds:
        for ym in months:
            cf = os.path.join(cache_dir, "%s_%s.json" % (lawd, ym))
            if os.path.isfile(cf) and not refresh:
                try:
                    c = json.load(open(cf, encoding="utf-8"))
                    cached = c.get("deals", [])
                    for r in cached:
                        fixed = fix_cached_sgg(r.get("sgg", ""), lawd)
                        if fixed != r.get("sgg"):
                            r["sgg"] = fixed
                            r["key"] = deal_key(r)   # 키에 sgg 가 들어가므로 함께 다시 계산
                    out.extend(cached)
                    continue
                except Exception:
                    pass
            page, total, recs = 1, None, []
            while True:
                try:
                    body = _api_get({
                        "serviceKey": service_key, "LAWD_CD": lawd, "DEAL_YMD": ym,
                        "numOfRows": 1000, "pageNo": page,
                    })
                    calls += 1
                    items, total = _xml_items(body)
                except Exception as e:
                    errors.append({"lawd": lawd, "ym": ym, "page": page, "error": str(e)[:300]})
                    break
                recs.extend(api_item_to_rec(x, lawd) for x in items)
                if not items or page * 1000 >= (total or 0) or page >= 50:
                    break
                page += 1
                time.sleep(pause)
            if not errors or errors[-1].get("lawd") != lawd or errors[-1].get("ym") != ym:
                json.dump({"lawd": lawd, "ym": ym, "total": total, "fetchedAt": dt.datetime.now().isoformat(timespec="seconds"),
                           "deals": recs}, open(cf, "w", encoding="utf-8"), ensure_ascii=False)
                out.extend(recs)
            time.sleep(pause)
    return out, {"calls": calls, "errors": errors}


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
    ap = argparse.ArgumentParser(description="국토부 상업업무용 매매 실거래(rtms) 수집")
    ap.add_argument("--source", choices=["api", "csv", "archive"], default="api")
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
    a = ap.parse_args()

    end = dt.date.fromisoformat(a.end) if a.end else dt.date.today()
    months = month_list(end, a.months)
    meta = {"source": a.source, "months": months, "collectedAt": dt.datetime.now().isoformat(timespec="seconds"),
            "api": API_URL, "apiDoc": API_DOC, "csvDoc": CSV_DOC, "lawdDoc": LAWD_PATH,
            "lawdCount": len(LAWD)}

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
        recs, info = collect_api(key, lawds, months, a.cache, refresh=a.refresh)
        meta.update({"keySource": key_src, "lawdCount": len(lawds), "calls": info["calls"],
                     "errors": info["errors"][:20], "errorCount": len(info["errors"])})
        if not recs and info["errors"]:
            print(json.dumps({"ok": False, "code": "api_failed", "message": "API 호출 실패",
                              "errors": info["errors"][:3]}, ensure_ascii=False))
            return 3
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
    # 해제 건은 남겨 두되(감사용) 개수만 meta 에 표기
    meta["count"] = len(uniq)
    meta["canceled"] = sum(1 for r in uniq if r.get("cancel"))
    json.dump({"meta": meta, "deals": uniq}, open(a.out, "w", encoding="utf-8"), ensure_ascii=False)
    print(json.dumps({"ok": True, "source": a.source, "months": months, "count": len(uniq),
                      "canceled": meta["canceled"], "errors": len(meta.get("errors", []))},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
