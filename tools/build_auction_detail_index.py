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



DATE_RX = r'(\d{4})[.\s년]{1,2}\s?(\d{1,2})[.\s월]{1,2}\s?(\d{1,2})'


def norm_date(txt):
    m = re.search(DATE_RX, txt or '')
    if not m:
        return ''
    return '%s-%02d-%02d' % (m.group(1), int(m.group(2)), int(m.group(3)))


def parse_docs(docid):
    """원문 JSON 에서 공적자료 요약(docs)을 뽑습니다 — 수집된 원문에 있는 값만."""
    p = os.path.join(SRC_DIR, 'raw', 'detail', str(docid) + '.json')
    if not os.path.exists(p):
        return None
    try:
        rec = json.load(open(p, encoding='utf-8'))
    except Exception:
        return None
    t = rec.get('detail_text', '') or ''
    out = {'detail': bool(t), 'curst': False, 'pdf': False}
    # 토지이용계획 및 제한상태 (법원경매정보 물건상세 = 감정평가서 요약 발췌)
    m = re.search(r'8\)\s*토지이용계획 및 제한상태\s*\n?([\s\S]{1,900}?)(?:\n\s*9\)\s*공부와의 차이|\n\s*9\))', t)
    if m:
        out['landUse'] = ' '.join(m.group(1).split())[:500]
    m2 = re.search(r'9\)\s*공부와의 차이\s*\n?([\s\S]{1,240}?)(?:\n\s*10\)|\n\s*10\s|[가-힣]{2,}\n)', t)
    if m2:
        v = ' '.join(m2.group(1).split())[:200]
        if v and v not in ('없음.', '없 음.', '없음'):
            out['publicDiff'] = v
    m3 = re.search(r'10\)\s*기타참고사항[^\n]*\n?([\s\S]{1,400}?)(?:\n\s*인근매각물건사례|\n\s*유의사항)', t)
    if m3:
        out['rentNote'] = ' '.join(m3.group(1).split())[:300]
    # 매각물건명세서 PDF 텍스트 — caseNo 검증(이전 팝업 잔상 방지)
    case_no = ''
    mc = re.search(r'사건번호\s*\n?[\t ]*(\d{4}[가-힣]{2}\d+)', t)
    if mc:
        case_no = mc.group(1)
    pdf = rec.get('pdf') or {}
    ptxt = pdf.get('text') or ''
    if len(ptxt) > 60 and (not case_no or case_no.replace(' ', '') in ptxt.replace(' ', '')):
        out['pdf'] = True
        head = ptxt[:1600].replace('\u00a0', ' ')
        # 최선순위 설정일 — '최선순위' 블록에서 가장 이른 날짜와 권리 종류
        cands = []
        for mm in re.finditer(r'(\d{4})\.\s?(\d{1,2})\.\s?(\d{1,2})\.?\s*(근저당권?|가압류|압류|강제경매개시결정|임의경매개시결정|경매개시결정|가등기|전세권|지상권)', head):
            cands.append(('%s-%02d-%02d' % (mm.group(1), int(mm.group(2)), int(mm.group(3))), mm.group(4)))
        if cands:
            cands.sort()
            out['malsoDate'], out['malsoKind'] = cands[0]
        md = re.search(r'배당요구\s*종기\s*(\d{4})\.\s?(\d{1,2})\.\s?(\d{1,2})', ptxt.replace('\u00a0', ' '))
        if md:
            out['div'] = '%s-%02d-%02d' % (md.group(1), int(md.group(2)), int(md.group(3)))
    # 현황조사서 — caseNo 검증
    curst = rec.get('curst') or {}
    ctxt = curst.get('text') or ''
    if len(ctxt) > 80 and (not case_no or case_no.replace(' ', '') in ctxt.replace(' ', '')):
        out['curst'] = True
        out['curstCount'] = sum(int(x) for x in re.findall(r'(\d+)\s*명', ctxt))
    out['asOf'] = '2026-11-29 수집' if not str(rec.get('fetched_at', '')).startswith('2026-12-21') else '2026-12-21 수집'
    return out


def parse_extra_item(docid, rec):
    """2026-12-21 이후 새로 수집한 물건 → 상세 인덱스 레코드 (없는 값은 비워 둠)"""
    t = rec.get('detail_text', '') or ''
    if len(t) < 500:
        return None
    def grab(rx):
        m = re.search(rx, t)
        return m.group(1).strip() if m else ''
    court_dept = grab(r'\n담당\s*\n[\t ]*([^\n]+)')
    court = court_dept.split('|')[0].strip() if court_dept else grab(r'법원\s*([^\n]+)')
    dept = court_dept.split('|')[1].strip() if '|' in court_dept else ''
    case_no = grab(r'\n사건번호\s*\n[\t ]*([^\n\t]+)')
    _cm = re.search(r'(\d{4}[가-힣]{1,2}\d+)', case_no or '')
    case_no = _cm.group(1) if _cm else ''
    if not case_no:
        m = re.search(r'(\d{4}[가-힣]{2}\d+)', t[:700])
        case_no = m.group(1) if m else rec.get('cs', '')
    item_no = grab(r'\n물건번호\s*\n[\t ]*([^\n\t]+)')
    item_no = re.sub(r'[^0-9]', '', item_no)[:3] if item_no else ''
    usage = grab(r'\n물건종류\s*\n[\t ]*([^\n\t]+)')
    def eok_from(label):
        m = re.search(label + r'[^\n]*\n?[\t ]*([0-9,]+)\s*원', t)
        return eok(m.group(1).replace(',', '')) if m else None
    appr = eok_from('감정평가액')
    minb = eok_from(r'최저매각가격\n\(매수신청보증금\)')
    if minb is None:
        m = re.search(r'최저매각가격\s*\n?\(매수신청보증금\)\s*\n?[\t ]*([0-9,]+)\s*원', t)
        if m:
            minb = eok(m.group(1).replace(',', ''))
    mdate = re.search(r'매각기일\s*\n?[\t ]*(\d{4})\.(\d{1,2})\.(\d{1,2})\s*(\d{1,2}):(\d{2})\s*([^\n\t]*)', t)
    sale_date = sale_time = place = ''
    if mdate:
        sale_date = '%s-%02d-%02d' % (mdate.group(1), int(mdate.group(2)), int(mdate.group(3)))
        sale_time = '%02d%s' % (int(mdate.group(4)), mdate.group(5))
        place = mdate.group(6).strip()
    note = ''
    mn = re.search(r'물건비고\s*\n?\t?\n?([\s\S]{1,160}?)\n\s*\n', t)
    if mn:
        note = ' '.join(mn.group(1).split())[:90]
    extra = parse_raw(docid) or {}
    docs = parse_docs(docid) or {}
    if docs.get('div') and not extra.get('div'):
        extra['div'] = docs['div']
    # 권리 요약 — 매각물건명세서 PDF 가 유효하게 수집된 경우에만 만듭니다(추정 없음).
    rights = None
    if docs.get('pdf'):
        alltxt = t + ' ' + ((rec.get('pdf') or {}).get('text') or '')
        keys = [('유치권', '유치권'), ('법정지상권', '법정지상권'), ('제시외', '제시외건물'), ('위반건축물', '위반건축물'),
                ('전세사기피해', '전세사기피해'), ('분묘', '분묘기지권'), ('대지권미등기', '대지권미등기')]
        terms = [lb for kw, lb in keys if kw in alltxt]
        hug = '미확인'
        if '우선매수' in alltxt:
            hug = '있음 (우선매수권 기재)'
        cnt = docs.get('curstCount')
        no_tenant = ('조사된 임차내역없음' in ((rec.get('pdf') or {}).get('text') or '')) and not cnt
        rights = {
            'tenant_cnt': (0 if no_tenant else (cnt if cnt is not None else None)),
            'deposit_sum': 0 if no_tenant else None,
            'senior_deposit_sum': 0 if no_tenant else None,
            'inherit_risk': ('명세서상 특이 인수 위험 미검출' if (no_tenant and not terms) else '매각물건명세서 수집 — 원문 대조 필요'),
            'special_terms': ', '.join(terms),
            'hug_priority': hug,
            'malso_date': docs.get('malsoDate', ''),
            'myeongse_available': True,
            'rights_source': '매각물건명세서' + (' + 현황조사서' if docs.get('curst') else '') + ' (2026-12-21 수집)',
        }
        rights = {k: v for k, v in rights.items() if v not in (None, '')}
        if not rights.get('special_terms'):
            rights.pop('special_terms', None)
        if not rights.get('malso_date'):
            rights.pop('malso_date', None)
    hist = []
    for mm in re.finditer(r'(\d{4}\.\d{2}\.\d{2})\s*\((\d{2}:\d{2})\)\s*매각기일\s*[^\t\n]*\t([^\t\n]*)\t([\d,]*원)?\t([^\t\n]*)', t):
        hist.append([mm.group(1).replace('.', '-'), mm.group(2), '매각기일', eok(mm.group(4).replace(',', '').replace('원', '')) if mm.group(4) else 0, mm.group(5).strip()])
    rec_l = [court, dept, case_no, item_no, usage, '', '', appr, minb, None, None,
             sale_date, sale_time, place, note, 0, 0, extra, hist or None, rights, docs or None]
    while rec_l and rec_l[-1] in (None, '', 0, []):
        rec_l.pop()
    return rec_l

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
        docs = parse_docs(docid)
        if rights and docs and docs.get('malsoDate') and not rights.get('malso_date'):
            rights['malso_date'] = docs['malsoDate']
        if rights and docs and docs.get('div') and not (extra or {}).get('div'):
            extra = extra or {}
            extra['div'] = docs['div']
        rec = [
            x.get('court', ''), x.get('court_dept', ''), x.get('case_no', ''), str(x.get('item_no', '')),
            x.get('usage', ''), x.get('jimok', ''), x.get('area', ''),
            eok(x.get('appraisal')), eok(x.get('min_price')), x.get('rate'), x.get('yuchal'),
            x.get('sale_date', ''), str(x.get('sale_time', '')), x.get('sale_place', ''),
            note, 1 if x.get('multi_item') else 0, 1 if x.get('share_item') else 0,
            extra, hist, rights, docs
        ]
        # 비어 있는 뒤쪽 항목은 잘라 크기를 줄입니다.
        while rec and (rec[-1] in (None, '', 0)):
            rec.pop()
        idx[aid] = rec
    # 2026-12-21 이후 새로 수집한 물건(원 수집 인덱스에 없던 docid) 추가
    extra_n = 0
    det_dir = os.path.join(SRC_DIR, 'raw', 'detail')
    for fn in sorted(os.listdir(det_dir)) if os.path.isdir(det_dir) else []:
        if not fn.endswith('.json'):
            continue
        docid = fn[:-5]
        aid = 'auc-crt-' + docid
        if aid in idx:
            continue
        try:
            raw = json.load(open(os.path.join(det_dir, fn), encoding='utf-8'))
        except Exception:
            continue
        if not str(raw.get('fetched_at', '')).startswith('2026-12-21'):
            continue
        rec2 = parse_extra_item(docid, raw)
        if rec2:
            idx[aid] = rec2
            extra_n += 1

    head = ('/* 딜브릿지 — 경·공매 물건 상세 인덱스 (자동 생성: tools/build_auction_detail_index.py)\n'
            '   출처: 대법원 법원경매정보 물건상세검색 + 현황조사서 · 매각물건명세서 수집분(2026-11-29)\n'
            '   원칙: 수집 원문 값 그대로 · 추정 없음 · 임차인 실명 등은 원 수집본의 마스킹 값만 사용\n'
            '   공개(비회원) 응답에 facts(§RIGHTS 포함)가 없어 이 인덱스가 상세의 공개 원천이 됩니다.\n'
            '   items[id] = [' + ', '.join(FIELDS) + ']\n'
            '   extra = {recv, start, div, claim, deposit, bidMethod} · history = [[date,time,kind,price(억),result]] */\n')
    body = json.dumps({'asof': '2026-12-21', 'source': '대법원 법원경매정보 수집분(2026-11-29 + 2026-12-21 증분)',
                       'fields': FIELDS, 'count': len(idx), 'items': idx},
                      ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(head)
        f.write('window.NAI_AUC_DETAIL = ')
        f.write(body)
        f.write(';\n')
    # 진행률 파일 — 화면·보고에서 같은 숫자를 쓰기 위한 정적 요약
    def _d(v):
        return v[20] if len(v) >= 21 and isinstance(v[20], dict) else {}
    prog = {
        'asOf': '2026-12-21',
        'indexed': len(idx),
        'rights': sum(1 for v in idx.values() if len(v) >= 20 and v[19]),
        'myeongse': sum(1 for v in idx.values() if _d(v).get('pdf')),
        'curst': sum(1 for v in idx.values() if _d(v).get('curst')),
        'detail': sum(1 for v in idx.values() if _d(v).get('detail')),
        'landUse': sum(1 for v in idx.values() if _d(v).get('landUse')),
        'buildingLedger': sum(1 for v in idx.values() if _d(v).get('building')),
        'note': '건축물대장 0건 — 국토교통부 건축물대장정보 API 키 승인 필요',
    }
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    json.dump(prog, open(os.path.join(ROOT, 'data', 'auction_docs_progress.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', OUT, os.path.getsize(OUT), 'bytes · items', len(idx),
          '· rights', sum(1 for v in idx.values() if len(v) >= 20 and v[19]),
          '· extra', sum(1 for v in idx.values() if len(v) >= 18 and v[17]),
          '· history', sum(1 for v in idx.values() if len(v) >= 19 and v[18]),
          '· docs', sum(1 for v in idx.values() if len(v) >= 21 and v[20]),
          '· landUse', sum(1 for v in idx.values() if len(v) >= 21 and isinstance(v[20], dict) and v[20].get('landUse')),
          '· new', extra_n)


if __name__ == '__main__':
    sys.exit(main())
