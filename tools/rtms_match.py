#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""국토부 상업업무용 매매 실거래(rtms) → assets 지번 매칭기 (rtms_match)

원칙 (2026-12-19 준오님 지시)
  · 지번을 정규화(시도·시군구·동·번지, '산' 여부)한 뒤 assets 의 주소에서 뽑은 지번과
    '완전 일치'할 때만 매칭한다. 추정으로 매칭하지 않는다.
  · 같은 지번에 자산이 2건 이상이면(동일치) 자동 반영하지 않고 unmatched 로 남긴다.
  · 같은 동에 자산이 있지만 번지가 다르면 unmatched(같은 동·다른 번지)로 센다.
  · 지번이 마스킹된 거래(일반건축물 전량, '1**' 등)는 지번을 확정할 수 없으므로
    절대 매칭하지 않고 unmatched(지번 마스킹)로 남긴다.
  · 각 거래 레코드에 source(원본 API/URL), asOf(기준일), grade(확정(신고))를 붙인다.

출력 파일(추가·갱신 전용, 기존 comps 를 덮어쓰지 않음):
  data/rtms_deals_{YYYY}.json  — meta, deals(매칭), unmatched(미매칭), assets(자산별 요약)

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
    """assets 스냅샷 읽기 — list[dict] 또는 gog 시트값([[id,sector,sub_type,name,address,region],...]) 모두 지원."""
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
            })
        elif isinstance(a, (list, tuple)) and len(a) >= 5:
            out.append({"id": str(a[0]).strip(), "sector": str(a[1]).strip(), "sub_type": str(a[2]).strip(),
                        "name": str(a[3]).strip(), "address": str(a[4]).strip(),
                        "region": str(a[5]).strip() if len(a) > 5 else ""})
    return [a for a in out if a["id"]]


def build_index(assets):
    by_key = collections.defaultdict(list)   # (sido, sgg, dong, jibun) → [asset]
    dongs = collections.defaultdict(set)      # (sido, sgg, dong) → {jibun}
    parsed = 0
    for a in assets:
        p = parse_asset(a.get("address"))
        if not p:
            continue
        parsed += 1
        by_key[p].append(a)
        dongs[p[:3]].add(p[3])
    return by_key, dongs, parsed


def eok(v):
    try:
        return round(float(v) / 10000.0, 2)
    except Exception:
        return None


def make_deal(deal, asset, asof, source_kind):
    """매칭된 1건 → comps 호환 필드 + source/asOf/grade."""
    sqm = deal.get("area")
    price = eok(deal.get("amt_man"))
    py = round(sqm / PY, 1) if sqm else None
    ppp = round(price * 10000.0 / py, 0) if (py and price) else None
    is_unit = deal.get("type") == "집합"
    addr = (deal.get("sgg", "") + " " + deal.get("jibun", "")).strip()
    rec = {
        "id": deal.get("key"),
        "assetId": asset["id"],
        "sector": asset["sector"],
        "name": asset["name"],
        "region": asset.get("region", ""),
        "sub": deal.get("sgg", "").split()[-1] if deal.get("sgg") else "",
        "addr": addr,
        "jibun": deal.get("jibun", ""),
        "py": py,
        "sqm": sqm,
        "price": price,
        "ppp": ppp,
        "date": ym_to_date(deal.get("ym", ""), deal.get("day", "")),
        "status": "실거래신고",
        "src": SRC_LABEL,
        "grade": "확정(신고)",
        "source": API_URL if source_kind == "api" else (CSV_DOC if source_kind == "csv" else CSV_DOC),
        "sourceDoc": API_DOC,
        "asOf": asof,
        "level": "집합(호별)" if is_unit else "일반(건물)",
        "isPartial": bool(is_unit),   # 집합건물 호별 거래 — 건물 전체 연면적·가격이 아니다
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
    return rec


def make_unmatched(deal, reason, asof, source_kind="api", assets_hit=None):
    rec = {
        "id": deal.get("key"),
        "reason": reason,
        "sgg": deal.get("sgg", ""),
        "jibun": deal.get("jibun", ""),
        "type": deal.get("type", ""),
        "use": deal.get("use", ""),
        "zone": deal.get("zone", ""),
        "area": deal.get("area"),
        "land": deal.get("land"),
        "amt": eok(deal.get("amt_man")),
        "date": ym_to_date(deal.get("ym", ""), deal.get("day", "")),
        "dealType": deal.get("deal_type", ""),
        "source": API_URL if source_kind == "api" else CSV_DOC,
        "asOf": asof,
        "grade": "미매칭",
    }
    if assets_hit:
        rec["candidates"] = assets_hit
    return rec


def match(deals, assets, asof, source_kind="api", masked_min_eok=100.0, ambiguous_max_amt=None):
    by_key, dongs, parsed = build_index(assets)
    deals = [d for d in deals if not d.get("cancel")]   # 해제 신고 건 제외

    matched, unmatched = [], []
    counts = collections.Counter()
    for d in deals:
        jib = d.get("jibun", "")
        if "*" in jib:
            counts["지번 마스킹"] += 1
            amt = (d.get("amt_man") or 0) / 10000.0
            if amt >= masked_min_eok:
                unmatched.append(make_unmatched(d, "지번 마스킹(일반건축물 — 지번 확정 불가)", asof, source_kind))
            continue
        k = parse_rt(d.get("sgg", ""), jib)
        if not k:
            counts["주소 파싱 불가"] += 1
            continue
        hits = by_key.get(k)
        if hits:
            if len(hits) == 1:
                matched.append(make_deal(d, hits[0], asof, source_kind))
                counts["매칭(지번 일치)"] += 1
            else:
                counts["동일 지번 복수 자산"] += 1
                ids = [a["id"] for a in hits]
                amt = (d.get("amt_man") or 0) / 10000.0
                if ambiguous_max_amt is None or amt >= ambiguous_max_amt:
                    unmatched.append(make_unmatched(d, "동일 지번 복수 자산(모호)", asof, source_kind, ids))
        elif k[:3] in dongs:
            counts["같은 동·다른 번지"] += 1
        else:
            counts["해당 동 자산 없음"] += 1

    matched.sort(key=lambda r: (r["date"], r["id"]), reverse=True)
    unmatched.sort(key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)
    stats = {
        "deals": len(deals),
        "matched": len(matched),
        "matchedAssets": len({r["assetId"] for r in matched}),
        "unmatchedStored": len(unmatched),
        "reasons": dict(counts),
        "assetsWithJibun": parsed,
    }
    return matched, unmatched, stats


def asset_digest(matched, assets_by_id):
    """자산별 실거래 요약 + price_info/updated_at 보강 '제안'(시트에 쓰지는 않는다)."""
    by = collections.defaultdict(list)
    for r in matched:
        by[r["assetId"]].append(r)
    out = {}
    for aid, rows in by.items():
        rows.sort(key=lambda x: x["date"], reverse=True)
        latest = rows[0]
        a = assets_by_id.get(aid, {})
        out[aid] = {
            "name": a.get("name", latest.get("name", "")),
            "sector": a.get("sector", latest.get("sector", "")),
            "dealCount": len(rows),
            "latest": {"date": latest["date"], "price": latest["price"], "ppp": latest["ppp"],
                       "sqm": latest["sqm"], "level": latest["level"], "use": latest["use"]},
            "suggest": {
                "updated_at": latest["date"],
                "price_info": "실거래 신고 %s · %s억 · 평당 %s만원 · %s %s㎡ · 국토부(%s)" % (
                    latest["date"], latest["price"], ("%d" % latest["ppp"]) if latest["ppp"] else "-",
                    latest["level"], latest["sqm"], latest["id"]),
                "note": "집합(호별) 거래면 건물 전체 가격이 아님 — 시트 반영은 사람 확인 후",
            },
        }
    return out


def merge(existing_path, new_doc):
    """기존 파일에 append/upsert(지우지 않음). 파일이 없으면 새로 쓴다."""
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
    unmatched = sorted(u_by_id.values(), key=lambda r: (r.get("date") or "", r.get("id") or ""), reverse=True)

    meta_old = old.get("meta", {})
    meta_new = new_doc.get("meta", {})
    asof = max([x for x in (meta_old.get("asOf"), meta_new.get("asOf")) if x] or [""])
    win_from = min([x for x in (meta_old.get("window", {}).get("from"), meta_new.get("window", {}).get("from")) if x] or [""])
    win_to = max([x for x in (meta_old.get("window", {}).get("to"), meta_new.get("window", {}).get("to")) if x] or [""])

    assets = dict(meta_old.get("assets", {}))
    assets.update(new_doc.get("meta", {}).get("assets", {}))

    meta = {
        "schema": SCHEMA,
        "title": "국토부 상업업무용 부동산 매매 실거래 신고분 — 자동 누적(追加 전용, comps 원본과 별도 파일)",
        "updatedAt": dt.datetime.now().isoformat(timespec="seconds"),
        "asOf": asof,
        "window": {"from": win_from, "to": win_to},
        "source": {"name": SRC_LABEL, "apiDoc": API_DOC, "apiUrl": API_URL, "csvDoc": CSV_DOC},
        "rules": {
            "match": "지번 완전일치(시도·시군구·동·번지, 산 포함) 1건일 때만 매칭 — 추정 매칭 없음",
            "grade": "확정(신고) = 국토부 신고 자료 + 지번 일치. 추정 등급으로는 채우지 않음",
            "unmatched": "지번 마스킹(일반건축물, 100억 이상만 수록) · 동일 지번 복수 자산은 unmatched 에 남김",
            "isPartial": "집합(호별) 거래는 건물 전체 거래가 아님 — comps 표에 그대로 섞지 말 것",
            "personal": "매수·매도는 공개된 개인/법인/공공기관/기타 구분만 저장(실명 없음)",
        },
        "counts": {
            "deals": len(deals),
            "assets": len({d.get("assetId") for d in deals if d.get("assetId")}),
            "unmatched": len(unmatched),
            "generalMatched": sum(1 for d in deals if d.get("level") == "일반(건물)"),
            "unitMatched": sum(1 for d in deals if d.get("level") == "집합(호별)"),
            "lastRun": meta_new.get("lastRun", {}),
        },
        "assets": assets,
    }
    return {"meta": meta, "deals": deals, "unmatched": unmatched}


def main():
    ap = argparse.ArgumentParser(description="rtms 실거래 ↔ assets 지번 매칭")
    ap.add_argument("--deals", required=True)
    ap.add_argument("--assets", required=True)
    ap.add_argument("--out", required=True, help="data/rtms_deals_{YYYY}.json")
    ap.add_argument("--asof", default="")
    ap.add_argument("--source-kind", choices=["api", "csv", "archive"], default="")
    ap.add_argument("--masked-min-eok", type=float, default=100.0,
                    help="unmatched 에 남길 지번 마스킹 거래의 최소 금액(억). 기본 100")
    ap.add_argument("--force", action="store_true", help="내용이 같아도 다시 쓴다")
    a = ap.parse_args()

    asof = a.asof or dt.date.today().isoformat()
    dd = json.load(open(a.deals, encoding="utf-8"))
    deals = dd["deals"] if isinstance(dd, dict) else dd
    dmeta = dd.get("meta", {}) if isinstance(dd, dict) else {}
    kind = a.source_kind or dmeta.get("source") or "api"
    assets = load_assets(a.assets)
    assets_by_id = {x["id"]: x for x in assets}

    matched, unmatched, stats = match(deals, assets, asof, source_kind=kind,
                                      masked_min_eok=a.masked_min_eok)
    months = dmeta.get("months") or []
    span = {"from": (months[0][:4] + "-" + months[0][4:6]) if months else "",
            "to": (months[-1][:4] + "-" + months[-1][4:6]) if months else ""}
    doc = {
        "meta": {
            "asOf": asof,
            "window": span,
            "lastRun": {"at": dt.datetime.now().isoformat(timespec="seconds"), "dealsRead": len(deals),
                        "stats": stats, "source": kind},
            "assets": asset_digest(matched, assets_by_id),
        },
        "deals": matched,
        "unmatched": unmatched,
    }
    merged = merge(a.out, doc)

    # 내용이 그대로면 파일을 건드리지 않는다(매일 커밋 소음 방지)
    changed = True
    if os.path.isfile(a.out) and not a.force:
        try:
            old = json.load(open(a.out, encoding="utf-8"))
            if (old.get("deals") == merged["deals"] and old.get("unmatched") == merged["unmatched"]):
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
                      "unmatchedStored": len(unmatched), "counts": merged["meta"]["counts"],
                      "stats": stats}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
