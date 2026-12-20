#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Google Sheets 'NAI Korea 통합 물건 DB' assets!A:W 스냅샷 읽기 — GitHub Actions 용 (gog 대체)

  python3 tools/rtms_assets_fetch.py --sa <service_account.json> --out <assets.json>

  · 시트는 비공개다. 서비스 계정 키(JSON)는 GitHub Actions 시크릿 GOOGLE_SERVICE_ACCOUNT_JSON 으로만 넣는다.
    (키·시트 내용을 로그에 찍지 않는다. 출력 파일은 러너 임시 경로에만 두고 커밋하지 않는다.)
  · 읽는 범위(assets!A2:W, 1000행 청크, 23열)와 레코드 형식은 tools/rtms_sync.py 의 fetch_assets() 와 같다.
  · 시트 ID 와 컬럼은 rtms_sync.py 와 같은 값이다.
"""
import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request

SHEET_ID = "15Uj21xebFdcnvlRK9dZYCFq7fsD70YCXmWepSzOtPX4"   # NAI Korea 통합 물건 DB (비공개 시트, 읽기만)
ASSET_COLS = ["id", "sector", "sub_type", "name", "address", "region", "lat", "lng", "coord_precision",
              "owner_amc", "fund_vehicle", "scale_info", "price_info", "status", "status_group", "tenants",
              "maturity_schedule", "notes", "source", "updated_at", "im_url", "im_label", "facts"]
CHUNK = 1000
MAX_ROW = 20000
API = "https://sheets.googleapis.com/v4/spreadsheets/%s/values/%s?majorDimension=ROWS"


def get_token(sa_path):
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    creds = service_account.Credentials.from_service_account_file(
        sa_path, scopes=["https://www.googleapis.com/auth/spreadsheets.readonly"])
    creds.refresh(Request())
    return creds.token


def values_get(token, rng, retries=3):
    url = API % (SHEET_ID, urllib.parse.quote(rng, safe="!:"))
    last = None
    for i in range(retries):
        req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode("utf-8")).get("values", [])
        except Exception as e:          # 429·5xx 는 잠시 쉬었다 다시 (키·토큰은 메시지에 없다)
            last = e
            time.sleep(5 * (i + 1))
    raise RuntimeError("sheets values.get 실패: %s (%s)" % (rng, str(last)[:200]))


def main():
    ap = argparse.ArgumentParser(description="assets!A:W 스냅샷 읽기 (서비스 계정)")
    ap.add_argument("--sa", required=True, help="서비스 계정 JSON 경로")
    ap.add_argument("--out", required=True, help="출력 JSON (러너 임시 경로)")
    a = ap.parse_args()

    token = get_token(a.sa)
    rows, start = [], 2
    while start <= MAX_ROW:
        end = min(start + CHUNK - 1, MAX_ROW)
        vals = values_get(token, "assets!A%d:W%d" % (start, end))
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
        recs.append({k: (str(v[i]).strip() if v[i] is not None else "") for i, k in enumerate(ASSET_COLS)})

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(recs, f, ensure_ascii=False)
    print("assets rows: %d → %s" % (len(recs), os.path.basename(a.out)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
