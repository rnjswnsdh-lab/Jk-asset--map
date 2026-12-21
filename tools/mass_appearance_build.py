#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""경·공매 물건 외관·매스 캐시 사전 생성 (배치용 · 2026-12-21)

  python3 tools/mass_appearance_build.py \
      --assets "$RUNNER_TEMP/assets.json" \
      --detail auction_detail_index.js \
      --rules tools/mass_material_rules.json \
      --out data/mass_appearance.json \
      --asof 2026-12-21

· 입력: 공개 자산 스냅샷(assets JSON — 시트 스냅샷이지만 여기서는 공개 필드만 사용) + auction_detail_index.js
· 출력: data/mass_appearance.json — 물건 id 별 [재질, 출처, 층수, 높이m, 풋프린트 한변m]
    재질  office | retail | warehouse | factory | resid | land | mixed
    출처  c = 법원경매 물건상세 수집분(물건의 표시 텍스트에서 구조·층수 추출) · d = 대분류 기본(건축물대장 미수집)
· 건축물대장 API 데이터는 아직 없다 → 모든 항목이 c 또는 d 이며, 없는 값(층수·높이·풋프린트)은 null 로 둔다.
  높이는 층수 × (구조/분류별 기준층고) 로 계산한 값(가정)이고, 풋프린트는 연면적 ÷ 층수 의 제곱근(계산)이다.
· 비공개 시트 전용 필드(연락처·메모·가격 등)는 읽지도 내보내지도 않는다.
"""
import argparse
import json
import math
import os
import re
import sys


def load_assets(path):
    with open(path, encoding='utf-8') as f:
        j = json.load(f)
    if isinstance(j, dict):
        j = j.get('assets') or []
    return j if isinstance(j, list) else []


def load_detail(path):
    """auction_detail_index.js → {id: [court, dept, caseNo, itemNo, usage, jimok, area, appr, ...]}"""
    if not path or not os.path.exists(path):
        return {}
    s = open(path, encoding='utf-8').read()
    i = s.find('{', s.find('window.NAI_AUC_DETAIL'))
    if i < 0:
        return {}
    body = s[i:].strip().rstrip(';')
    j = json.loads(body)
    return j.get('items') or {}


def main():
    ap = argparse.ArgumentParser(description='경·공매 물건 외관·매스 캐시 생성')
    ap.add_argument('--assets', required=True)
    ap.add_argument('--detail', default='auction_detail_index.js')
    ap.add_argument('--rules', default='tools/mass_material_rules.json')
    ap.add_argument('--out', default='data/mass_appearance.json')
    ap.add_argument('--asof', default='')
    a = ap.parse_args()

    rules = json.load(open(a.rules, encoding='utf-8'))
    version = rules.get('version', '')
    mats = rules['materials']
    order = rules.get('priority') or []
    rm = {r['class']: r.get('match', {}) for r in rules.get('rules', [])}
    reB = rules.get('buildingTextRe', {})
    re_floor = re.compile(reB.get('floor', r'(\d{1,3})\s*층'))
    re_base = re.compile(r'지\s*하?\s*\d{1,2}\s*층')
    re_m2 = re.compile(reB.get('areaM2', r'([\d,]+(?:\.\d+)?)\s*㎡'))
    re_struct = re.compile(reB.get('structure', r'(철근콘크리트|철골|조적|목조)'))
    MAXF = int(rules.get('maxFloors', 60))
    fh_by_struct = rules.get('floorHByStructure', {})
    land_usage = set(rules.get('landUsage', []))

    def num(s):
        try:
            return float(str(s).replace(',', ''))
        except Exception:
            return None

    assets = load_assets(a.assets)
    detail = load_detail(a.detail)

    items = {}
    stats = {'assets': len(assets), 'auc': 0, 'inIndex': 0, 'byClass': {}, 'bySrc': {}, 'floors': 0, 'height': 0, 'gfa': 0}

    for rec in assets:
        aid = str(rec.get('id') or '').strip()
        if not aid or not aid.startswith('auc-'):
            continue
        stats['auc'] += 1
        idx = detail.get(aid) or []
        usage = str(idx[4]) if len(idx) > 4 and idx[4] is not None else ''
        area_text = str(idx[6]) if len(idx) > 6 and idx[6] is not None else ''
        if idx:
            stats['inIndex'] += 1
        sector = str(rec.get('sector') or '')
        name = str(rec.get('name') or '')
        scale = str(rec.get('scale_info') or '')
        text = ' '.join([name, usage, area_text])

        # ── 1) 재질 분류 (규칙표 우선순위) ──────────────────────────────────
        cls = None
        has_bldg_desc = bool(re_struct.search(area_text) or re_floor.search(area_text)) or ('건물' in scale)
        for c in order:
            if c == 'land':
                continue
            m = rm.get(c, {})
            secs = m.get('sector') or []
            kws = m.get('any_text') or []
            nots = m.get('not_text') or []
            if any(n in text for n in nots):
                continue
            if (sector and sector in secs) or any(k in text for k in kws):
                # 토지 지목만 있는 물건(예: usage '대지', sector land)은 건물 설명이 있을 때만 건물 재질
                if sector == 'land' and usage in land_usage and not has_bldg_desc and not any(k in usage for k in ('근린', '상가', '주택', '공장', '창고', '업무')):
                    continue
                cls = c
                break
        if cls is None:
            cls = 'land' if (sector == 'land' and not has_bldg_desc) else 'mixed'

        # ── 2) 법원 물건설명(area 텍스트)에서 층수·구조·면적 추출 ──────────
        floors = None
        if area_text and cls != 'land':
            cleaned = re_base.sub(' ', area_text)
            fl = [int(x) for x in re_floor.findall(cleaned) if x.isdigit()]
            fl = [x for x in fl if 1 <= x <= MAXF]
            if fl:
                floors = max(fl)
        struct = None
        if area_text:
            ms = re_struct.search(area_text)
            if ms:
                struct = ms.group(1)

        # 연면적: scale_info '건물 N평' 우선, 없으면 물건설명의 층별 면적 합
        gfa = None
        mg = re.search(r'건물\s*([\d,]+(?:\.\d+)?)\s*평', scale)
        if mg:
            v = num(mg.group(1))
            if v:
                gfa = round(v * 3.3058, 1)
        if gfa is None and area_text and floors:
            vals = [num(x) for x in re_m2.findall(area_text)]
            vals = [v for v in vals if v and v > 0]
            if len(vals) >= 2:
                gfa = round(sum(vals), 1)
            elif len(vals) == 1 and floors == 1:
                gfa = round(vals[0], 1)

        height = None
        foot = None
        if cls != 'land' and floors:
            fh = None
            if struct:
                for k, v in fh_by_struct.items():
                    if k in struct:
                        fh = float(v)
                        break
            if fh is None:
                fh = float((mats.get(cls) or {}).get('floorH') or 3.8)
            height = round(floors * fh, 1)
            if gfa:
                per = gfa / max(1, floors)
                side = math.sqrt(max(1.0, per))
                foot = round(max(6.0, min(120.0, side)), 1)

        src = 'c' if (floors is not None or (struct is not None)) else 'd'
        items[aid] = [cls, src, floors, height, foot]
        stats['byClass'][cls] = stats['byClass'].get(cls, 0) + 1
        stats['bySrc'][src] = stats['bySrc'].get(src, 0) + 1
        if floors:
            stats['floors'] += 1
        if height:
            stats['height'] += 1
        if gfa:
            stats['gfa'] += 1

    out = {
        'asOf': a.asof or '',
        'rules': version,
        'source': 'assets(공개 필드) + auction_detail_index.js(법원경매 물건상세 2026-11-29 수집분)',
        'note': '항목 = [재질, 출처(c=법원 물건설명·d=대분류 기본), 층수(null=미확인), 높이m(계산), 풋프린트 한변m(계산)] · 건축물대장 미수집',
        'count': len(items),
        'items': items,
    }
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('mass_appearance: %d items (%.1f KB) rules=%s asOf=%s' % (len(items), os.path.getsize(a.out) / 1024.0, version, out['asOf']))
    print(json.dumps(stats, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
