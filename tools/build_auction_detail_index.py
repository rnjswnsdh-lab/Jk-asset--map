#!/usr/bin/env python3
"""경·공매 물건 상세 인덱스(auction_detail_index.js) 생성기 — 2026-12-20

기존 수집본만 재가공합니다(새 수집 없음).
  입력 1) work/dealbridge_auction_full/courtauction_merged.json
         (대법원 법원경매정보 물건상세검색 + 현황조사서 + 매각물건명세서 수집분, 2026-11-29)
  입력 2) work/dealbridge_auction_full/raw/detail/<docid>.json
         (물건상세검색 원문 텍스트 — 사건접수·경매개시일·배당요구종기·청구금액·매수신청보증금)

공개(비회원) 응답에는 facts(§RIGHTS 포함)가 빠지므로, 화면이 같은 값을 읽을 수 있게
공개 저장소에 정적 인덱스로 둡니다. 값은 모두 수집 원문 그대로이며 추정치를 넣지 않습니다.
개인정보(임차인 실명 등)는 원 수집본에서 이미 마스킹된 값만 옮깁니다.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = os.path.dirname(os.path.dirname(ROOT))          # /workspace
SRC_DIR = os.environ.get('AUC_SRC_DIR', os.path.join(WS, 'work', 'dealbridge_auction_full'))
OUT = os.path.join(ROOT, 'auction_detail_index.js')

FIELDS = ['court', 'dept', 'caseNo', 'itemNo', 'usage', 'jimok', 'area', 'appr', 'minBid',
          'rate', 'fails', 'saleDate', 'saleTime', 'place', 'note', 'multi', 'share',
          'extra', 'history', 'rights']


def eok(won):
    if won is None:
        return None
    try:
        return round(int(won) / 1e8, 2)
    except Exception:
        return None


def parse_raw(docid):
    """원문 detail_text 에서 사건 진행 정보만 뽑습니다(수집 값 그대로)."""
    p = os.path.join(SRC_DIR, 'raw', 'detail', str(docid) + '.json')
    if not os.path.exists(p):
        return None
    try:
        t = json.load(open(p, encoding='utf-8')).get('detail_text', '') or ''
    except Exception:
        return None
    out = {}
    m = re.search(r'사건접수\s*\n?\t?\s*([0-9]{4}[.][0-9]{1,2}[.][0-9]{1,2})', t)
    if m: out['recv'] = m.group(1).replace('.', '-')
    m = re.search(r'경매개시일\s*\n?\t?\s*([0-9]{4}[.][0-9]{1,2}[.][0-9]{1,2})', t)
    if m: out['start'] = m.group(1).replace('.', '-')
    m = re.search(r'배당요구종기\s*\n?\t?\s*([0-9]{4}[.][0-9]{1,2}[.][0-9]{1,2})', t)
    if m: out['div'] = m.group(1).replace('.', '-')
    m = re.search(r'청구금액\s*\n?\t?\s*([0-9,]+)\s*원', t)
    if m:
        out['claim'] = eok(m.group(1).replace(',', ''))
    m = re.search(r'최저매각가격\s*\n?\s*\(매수신청보증금\)\s*\n?\t?\s*([0-9,]+)\s*원\s*\n?\s*\(([0-9,]+)\s*원\)', t)
    if m:
        out['deposit'] = eok(m.group(2).replace(',', ''))
    # 입찰방법 — 줄 머리의 '입찰방법' 값만 봅니다. 표 머리줄(…,입찰방법,매각기일,… 을(를) 나타낸 표)에
    # 걸려 ',매각기일,물건비고,담당 을(를) 나' 같은 머리글 조각이 값으로 들어가던 문제 수정 (2026-12-20)
    m = re.search(r'\n입찰방법\s*\n?[ \t]*([^\n\t,]+)', t)
    if m:
        v = m.group(1).strip()
        if v and v not in ('매각기일', '물건비고', '담당') and '나타낸 표' not in v:
            out['bidMethod'] = v[:20]
    m = re.search(r'물건비고\s*\n?\t?\s*\n?\s*([\s\S]{1,160}?)\n\s*\n', t)
    return out or None


def main():
    merged = json.load(open(os.path.join(SRC_DIR, 'courtauction_merged.json'), encoding='utf-8'))
    items = merged.get('items') or []
    idx = {}
    for x in items:
        docid = (x.get('courtauction') or {}).get('docid')
        if not docid:
            continue
        aid = 'auc-crt-' + str(docid)
        r = x.get('rights')
        rights = None
        if r:
            rights = {k: r.get(k) for k in ('tenant_cnt', 'deposit_sum', 'senior_deposit_sum',
                                             'inherit_risk', 'special_terms', 'hug_priority',
                                             'malso_date', 'myeongse_available', 'rights_source')
                      if r.get(k) not in (None, '')}
            if r.get('tenants'):
                # 확정일자에 표 절 번호 같은 조각('2. 기타')이 섞여 들어온 수집분은 '미상'으로 정리 (2026-12-20)
                ts = []
                for t in r['tenants'][:20]:
                    t = dict(t)
                    fd = str(t.get('fixed_date') or '').strip()
                    if fd and not re.match(r'^\d{4}\.\s?\d{1,2}\.\s?\d{1,2}\.?$', fd):
                        t['fixed_date'] = '미상'
                    ts.append(t)
                rights['tenants'] = ts
        hist = None
        if x.get('next_prices'):
            hist = [[p.get('date'), p.get('time'), p.get('kind'), eok(p.get('price')) if p.get('price') else 0,
                     p.get('result') or ''] for p in x['next_prices']]
        note = ' '.join(str(x.get('note') or '').split())[:90]
        extra = parse_raw(docid)
        rec = [
            x.get('court', ''), x.get('court_dept', ''), x.get('case_no', ''), str(x.get('item_no', '')),
            x.get('usage', ''), x.get('jimok', ''), x.get('area', ''),
            eok(x.get('appraisal')), eok(x.get('min_price')), x.get('rate'), x.get('yuchal'),
            x.get('sale_date', ''), str(x.get('sale_time', '')), x.get('sale_place', ''),
            note, 1 if x.get('multi_item') else 0, 1 if x.get('share_item') else 0,
            extra, hist, rights
        ]
        # 비어 있는 뒤쪽 항목은 잘라 크기를 줄입니다.
        while rec and (rec[-1] in (None, '', 0)):
            rec.pop()
        idx[aid] = rec

    head = ('/* 딜브릿지 — 경·공매 물건 상세 인덱스 (자동 생성: tools/build_auction_detail_index.py)\n'
            '   출처: 대법원 법원경매정보 물건상세검색 + 현황조사서 · 매각물건명세서 수집분(2026-11-29)\n'
            '   원칙: 수집 원문 값 그대로 · 추정 없음 · 임차인 실명 등은 원 수집본의 마스킹 값만 사용\n'
            '   공개(비회원) 응답에 facts(§RIGHTS 포함)가 없어 이 인덱스가 상세의 공개 원천이 됩니다.\n'
            '   items[id] = [' + ', '.join(FIELDS) + ']\n'
            '   extra = {recv, start, div, claim, deposit, bidMethod} · history = [[date,time,kind,price(억),result]] */\n')
    body = json.dumps({'asof': '2026-11-29', 'source': '대법원 법원경매정보 수집분(2026-11-29)',
                       'fields': FIELDS, 'count': len(idx), 'items': idx},
                      ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(head)
        f.write('window.NAI_AUC_DETAIL = ')
        f.write(body)
        f.write(';\n')
    print('wrote', OUT, os.path.getsize(OUT), 'bytes · items', len(idx),
          '· rights', sum(1 for v in idx.values() if len(v) >= 20 and v[19]),
          '· extra', sum(1 for v in idx.values() if len(v) >= 18 and v[17]),
          '· history', sum(1 for v in idx.values() if len(v) >= 19 and v[18]))


if __name__ == '__main__':
    sys.exit(main())
