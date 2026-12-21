#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""국토부 부동산 매매·전월세 실거래 신고분 자동 반영 파이프라인 한 번 돌리기 (rtms_sync)

  ① 수집(rtms_collect) → ② assets 스냅샷(Google 시트 'assets' 탭 A:W, gog 읽기 전용)
  → ③ 지번 완전일치 매칭 + 지번 마스킹 추정 매칭(rtms_match)
  → ④ data/rtms_deals_{YYYY}.json 갱신(추가·upsert · deals 확정 / approx 추정 / unmatched 분리)

유형: --types all 또는 nrg indu land apt offi rh sh aptrent(아파트전월세) offirent(오피스텔전월세) — all 은 9종 전체.
  기본값은 기존 동작과 같은 상업업무용(nrg)만 — 매일 자동 반영에서 전 유형을 받으려면 --types all 을 적는다.

인증키가 없으면 수집을 건너뛰고 `{"ok": false, "code": "no_service_key", ...}` 를 인쇄한다.
키: 환경변수 RTMS_SERVICE_KEY 또는 /workspace/.config/rtms/service_key (둘 다 공개 저장소 밖).

사용 예
  python3 tools/rtms_sync.py --months 2                      # 매일: 최근 2개월(당월·전월), 상업업무용만
  python3 tools/rtms_sync.py --types all --months 2          # 매일: 최근 2개월, 7개 유형 전부
  python3 tools/rtms_sync.py --types all --months 6 --end 2026-12-19    # 백필: 최근 6개월
  python3 tools/rtms_sync.py --types all --lawd 11110 41390 --months 1 --end 2026-12-19 --assets …   # 특정 구만
  python3 tools/rtms_sync.py --months 6 --deals work/deals.json --assets work/assets.json   # 수집 없이 매칭만
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import sys
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(BASE_DIR)
WORK_DIR = os.environ.get("RTMS_WORK", "/workspace/work/rtms_pipeline")
SHEET_ID = "15Uj21xebFdcnvlRK9dZYCFq7fsD70YCXmWepSzOtPX4"   # NAI Korea 통합 물건 DB (비공개 시트, 읽기만)
ASSET_RANGE_COLS = "A:W"   # id..facts 23열 — A:F(기본정보) + L(scale_info)·R(notes)·W(facts) 를 추정 매칭에 쓴다
ASSET_COLS = ["id", "sector", "sub_type", "name", "address", "region", "lat", "lng", "coord_precision",
              "owner_amc", "fund_vehicle", "scale_info", "price_info", "status", "status_group", "tenants",
              "maturity_schedule", "notes", "source", "updated_at", "im_url", "im_label", "facts"]
ASSET_CHUNK = 1000   # 23열×1000행이 gog 출력 한도(≈1.3MB) 안 — 2000행은 capture limit 초과로 실패


def log(msg):
    print(msg, file=sys.stderr)


# ───────────────────── assets 스냅샷 (gog, 읽기 전용) ─────────────────────
def gog_read_chunk(rng, retries=4):
    for i in range(retries):
        r = subprocess.run(["gog", "--readonly", "sheets", "get", SHEET_ID, rng, "--json"],
                           capture_output=True, text=True, timeout=110)
        try:
            j = json.loads(r.stdout)
        except Exception:
            j = None
        if j and j.get("ok"):
            d = j.get("data", {})
            vals = d.get("values")
            # 큰 결과는 values 가 {"omitted": "list", ...} 로 오고 전체는 saved_to 파일에 있다
            if not isinstance(vals, list):
                if d.get("saved_to"):
                    p = d["saved_to"]
                    if not os.path.isabs(p):
                        p = os.path.join("/workspace", p)
                    with open(p, encoding="utf-8") as f:
                        vals = json.load(f)["data"]["values"]
                else:
                    vals = []
            return vals or []
        code = (j or {}).get("code", "")
        if code == "rate_limited":
            time.sleep(45)
        else:
            time.sleep(4 * (i + 1))
    raise RuntimeError("gog sheets get 실패: %s" % rng)


def fetch_assets(out_path, max_row=20000, chunk=ASSET_CHUNK):
    """assets!A:W 를 1000행씩 읽어 [{id,sector,sub_type,name,address,region,...,scale_info,notes,facts}] 로 저장."""
    rows, start = [], 2
    while start <= max_row:
        end = min(start + chunk - 1, max_row)
        vals = gog_read_chunk("assets!%s%d:%s%d" % (ASSET_RANGE_COLS[0], start, ASSET_RANGE_COLS[-1], end))
        rows.extend(vals)
        if len(vals) < (end - start + 1):
            break
        start = end + 1
        time.sleep(0.4)
    recs = []
    for v in rows:
        if not v or not str(v[0]).strip():
            continue
        v = list(v) + [""] * (len(ASSET_COLS) - len(v))
        rec = {k: (str(v[i]).strip() if v[i] is not None else "") for i, k in enumerate(ASSET_COLS)}
        recs.append(rec)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    json.dump(recs, open(out_path, "w", encoding="utf-8"), ensure_ascii=False)
    return len(recs)


def main():
    ap = argparse.ArgumentParser(description="rtms 실거래 자동 반영 파이프라인")
    ap.add_argument("--months", type=int, default=2)
    ap.add_argument("--end", default="", help="기준일 YYYY-MM-DD (기본 오늘)")
    ap.add_argument("--deals", default="", help="이미 모은 표준 레코드 JSON (있으면 수집 생략)")
    ap.add_argument("--assets", default="", help="assets 스냅샷 JSON (있으면 gog 읽기 생략)")
    ap.add_argument("--out", default="", help="출력 데이터 파일 (기본 <repo>/data/rtms_deals_{YYYY}.json)")
    ap.add_argument("--masked-min-eok", type=float, default=100.0)
    ap.add_argument("--approx-max-candidates", type=int, default=3,
                    help="지번 마스킹 추정 매칭 최대 후보 수(기본 3 — 넘으면 모호 제외)")
    ap.add_argument("--no-approx", action="store_true", help="지번 마스킹 추정 매칭 끄기")
    ap.add_argument("--refresh", action="store_true", help="API 캐시 무시")
    ap.add_argument("--only", nargs="*", default=None, help="시도 필터(수집 시)")
    ap.add_argument("--types", nargs="*", default=None,
                    help="수집 유형: all 또는 nrg indu land apt offi rh sh aptrent(아파트전월세) offirent(오피스텔전월세) (기본 nrg)")
    ap.add_argument("--lawd", nargs="*", default=None, help="LAWD_CD 직접 지정(수집 시)")
    ap.add_argument("--cache", default="", help="API 캐시 루트(수집 시, 기본은 rtms_collect 기본값)")
    a = ap.parse_args()

    end = dt.date.fromisoformat(a.end) if a.end else dt.date.today()
    asof = end.isoformat()
    os.makedirs(WORK_DIR, exist_ok=True)
    out = a.out or os.path.join(REPO_DIR, "data", "rtms_deals_%d.json" % end.year)
    deals_path = a.deals or os.path.join(WORK_DIR, "deals_%s.json" % end.strftime("%Y%m%d"))

    # ① 수집
    if not os.path.isfile(a.deals):
        cmd = [sys.executable, os.path.join(BASE_DIR, "rtms_collect.py"),
               "--source", "api", "--months", str(a.months), "--end", asof, "--out", deals_path]
        if a.refresh:
            cmd.append("--refresh")
        if a.only:
            cmd += ["--only"] + a.only
        if a.types:
            cmd += ["--types"] + a.types
        if a.lawd:
            cmd += ["--lawd"] + a.lawd
        if a.cache:
            cmd += ["--cache", a.cache]
        r = subprocess.run(cmd, capture_output=True, text=True)
        log(r.stdout.strip()[:1000] + (" " + r.stderr.strip()[:500] if r.stderr.strip() else ""))
        if r.returncode != 0:
            # no_service_key(2) · api_failed(3) — 그대로 알린다
            try:
                j = json.loads(r.stdout.strip().splitlines()[-1])
            except Exception:
                j = {"ok": False, "code": "collect_failed", "raw": r.stdout[-500:]}
            j["returncode"] = r.returncode
            print(json.dumps(j, ensure_ascii=False))
            return r.returncode

    # ② assets 스냅샷
    assets_path = a.assets or os.path.join(WORK_DIR, "assets_%s.json" % end.strftime("%Y%m%d"))
    if not a.assets:
        n = fetch_assets(assets_path)
        log("assets rows: %d → %s" % (n, assets_path))

    # ③④ 매칭 + 병합
    cmd = [sys.executable, os.path.join(BASE_DIR, "rtms_match.py"), "--deals", deals_path,
           "--assets", assets_path, "--out", out, "--asof", asof,
           "--masked-min-eok", str(a.masked_min_eok),
           "--approx-max-candidates", str(a.approx_max_candidates)]
    if a.no_approx:
        cmd.append("--no-approx")
    r = subprocess.run(cmd, capture_output=True, text=True)
    log(r.stdout.strip()[:1000] + (" " + r.stderr.strip()[:500] if r.stderr.strip() else ""))
    if r.returncode != 0:
        print(json.dumps({"ok": False, "code": "match_failed"}, ensure_ascii=False))
        return r.returncode
    try:
        last = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        last = {}
    # ⑤ 🏗️ 경·공매 물건 외관·매스 캐시 사전 생성 (2026-12-21) — 같은 야간 배치에서 함께 갱신합니다.
    #    생성은 배치, 표시는 캐시. 실패해도 실거래 동기화 결과는 그대로 반환합니다(부가 단계).
    try:
        ap = [sys.executable, os.path.join(BASE_DIR, "mass_appearance_build.py"),
              "--assets", assets_path,
              "--detail", os.path.join(REPO_DIR, "auction_detail_index.js"),
              "--rules", os.path.join(BASE_DIR, "mass_material_rules.json"),
              "--out", os.path.join(REPO_DIR, "data", "mass_appearance.json"),
              "--asof", asof]
        ra = subprocess.run(ap, capture_output=True, text=True)
        log(((ra.stdout or "").strip() or "")[-600:] + ((" " + ra.stderr.strip()[:300]) if ra.stderr.strip() else ""))
        if ra.returncode != 0:
            log("mass_appearance_build 실패(계속 진행): rc=%d" % ra.returncode)
    except Exception as e:   # noqa: BLE001
        log("mass_appearance_build 예외(계속 진행): %s" % str(e)[:200])

    # 회차 기록은 작업 폴더에만 남긴다(공개 저장소 밖)
    try:
        with open(os.path.join(WORK_DIR, "runs.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps({"at": dt.datetime.now().isoformat(timespec="seconds"), "asOf": asof,
                                "months": a.months, "changed": last.get("changed"),
                                "matched": last.get("matched"), "counts": last.get("counts")},
                               ensure_ascii=False) + "\n")
    except Exception:
        pass
    print(json.dumps({"ok": True, "out": out, "asOf": asof, "months": a.months,
                      "types": a.types or ["nrg"],
                      "changed": last.get("changed"), "matched": last.get("matched"),
                      "approxRecords": last.get("approxRecords"),
                      "counts": last.get("counts")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
