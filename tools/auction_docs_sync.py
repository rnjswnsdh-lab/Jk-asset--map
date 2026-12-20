#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""경·공매 공적자료(매각물건명세서·현황조사서·물건상세) 분할 수집 → auction_detail_index.js 증분 반영

- 대상: auction_bid_dates.js 의 기일이 오늘~+N일(기본 7일)인 법원경매 물건 중
  아직 상세/명세서 수집분이 없는 물건을 기일 임박·감정가 낮은 순으로 상위 --limit 건.
- 방법: 대법원 법원경매정보(courtauction.go.kr)를 브라우저(Playwright)로 열어
  WebSquare 내부 상세(PGJ15BM01) → 현황조사서 팝업 → 매각물건명세서(StreamDocs) 텍스트를 읽습니다.
  HTTP 직접 호출·우회는 하지 않습니다.
- 원칙: 수집 원문에 있는 값만 저장 · 임차인 실명은 저장하지 않음 · 사건번호가 다른 잔상 데이터는 버림.
- 결과: auction_detail_index.js (items[aid] = [... 'docs']) 와 data/auction_docs_progress.json 갱신.
  GitHub Actions 에서 매 회차 --limit 건씩 며칠에 걸쳐 채우는 배치용입니다.
"""
import argparse, asyncio, json, os, re, sys, time
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build_auction_detail_index as B

CHROME = os.environ.get('CHROME_PATH', '/usr/bin/chromium-browser')
LIB = '/workspace/lib/usr/lib/x86_64-linux-gnu:/workspace/lib/lib/x86_64-linux-gnu'
if os.path.isdir('/workspace/lib'):
    os.environ['LD_LIBRARY_PATH'] = LIB + ':' + os.environ.get('LD_LIBRARY_PATH', '')
SEARCH_URL = 'https://www.courtauction.go.kr/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml'


def load_bid_dates():
    s = open(os.path.join(ROOT, 'auction_bid_dates.js'), encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'"(auc-crt-[^"]+)":\["([^"]+)","([^"]+)","([^"]+)","([^"]+)","([^"]+)",([\d.]+)\]', s):
        out[m.group(1)] = {'date': m.group(2), 'time': m.group(3), 'court': m.group(4), 'caseNo': m.group(5),
                           'itemNo': m.group(6), 'appr': float(m.group(7))}
    return out


def load_index():
    p = os.path.join(ROOT, 'auction_detail_index.js')
    s = open(p, encoding='utf-8').read()
    head, rest = s.split('window.NAI_AUC_DETAIL = ', 1)
    obj = json.loads(rest.strip().rstrip(';'))
    return p, head, obj


def write_index(p, head, obj):
    body = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    with open(p, 'w', encoding='utf-8') as f:
        f.write(head)
        f.write('window.NAI_AUC_DETAIL = ')
        f.write(body)
        f.write(';\n')


def write_progress(obj):
    idx = obj.get('items') or {}
    def d(v):
        return v[20] if len(v) >= 21 and isinstance(v[20], dict) else {}
    prog = {
        'asOf': obj.get('asof', ''),
        'indexed': len(idx),
        'rights': sum(1 for v in idx.values() if len(v) >= 20 and v[19]),
        'myeongse': sum(1 for v in idx.values() if d(v).get('pdf')),
        'curst': sum(1 for v in idx.values() if d(v).get('curst')),
        'detail': sum(1 for v in idx.values() if d(v).get('detail')),
        'landUse': sum(1 for v in idx.values() if d(v).get('landUse')),
        'buildingLedger': sum(1 for v in idx.values() if d(v).get('building')),
        'note': '건축물대장 0건 — 국토교통부 건축물대장정보 API 키 승인 필요',
    }
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    json.dump(prog, open(os.path.join(ROOT, 'data', 'auction_docs_progress.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return prog


PATCH_OPEN = """()=>{ if(window.__wt_patched) return; window.__wt_patched=true; window.__wt_urls=[];
  window.open=function(u){ try{window.__wt_urls.push(String(u));}catch(e){} return {closed:false,focus:function(){},blur:function(){},close:function(){this.closed=true;},postMessage:function(){},document:{write:function(){},close:function(){}},location:{href:''},moveTo:function(){},resizeTo:function(){}}; };
}"""


async def frame_text(pop):
    for f in pop.frames:
        if 'pvo.scourt' in (f.url or ''):
            try:
                return await f.evaluate("()=>document.body.innerText||''")
            except Exception:
                continue
    return ''


async def scroll_viewer(pop):
    for f in pop.frames:
        if 'pvo.scourt' in (f.url or ''):
            try:
                await f.evaluate("""()=>{var sc=document.querySelector('[class*=scroll],[id*=viewer],[id*=document]')||document.body; var b=sc.scrollTop; sc.scrollTop=b+(window.innerHeight||700)*0.9; if(sc.scrollTop===b) window.scrollBy(0,700);}""")
                return
            except Exception:
                pass


def merge_texts(chunks):
    seen, out = set(), []
    for c in chunks:
        for ln in (c or '').split('\n'):
            k = ln.strip()
            if not k or k in seen:
                continue
            seen.add(k); out.append(ln.rstrip())
    return '\n'.join(out)


async def open_detail(pg, it):
    t0 = time.time()
    srch = {'rletDspslSpcCondCd': '', 'bidDvsCd': '000331', 'mvprpRletDvsCd': '00031R', 'cortAuctnSrchCondCd': '0004601',
            'notifyLoc': 'on', 'pgmId': 'PGJ151F01', 'cortStDvs': '2', 'bidBgngYmd': '20260101', 'bidEndYmd': '20261231', 'sideDvsCd': '2'}
    await pg.evaluate("""([cs,bo,seq,si])=>{ var obj={dataObject:{type:'json',name:'param',data:{csNo:cs,cortOfcCd:bo,dspslGdsSeq:seq,pgmId:'PGJ151F01',srchInfo:si,prevInfo:{prevPgmId:'PGJ151M01',pageNum:1}}}};
        $p.main().wfm_mainFrame.setSrc('/pgj/ui/pgj100/PGJ15BM01.xml', obj); }""", [it['cs'], it['bo'], it['seq'], srch])
    t = ''
    for _ in range(60):
        t = await pg.evaluate("()=>{var f=document.getElementById('mf_wfm_mainFrame'); return f? f.innerText:'';}")
        if len(t) > 1500 and (it['cs'] in t or '물건기본정보' in t):
            return t, round(time.time() - t0, 1)
        await pg.wait_for_timeout(250)
    return t, None


async def grab_curst(pg, case_no):
    try:
        await pg.evaluate("""()=>{var e=document.getElementById('mf_wfm_mainFrame_curstExmndcPopUp_content'); if(e) e.innerHTML='<table><tr><td></td></tr></table>';}""")
        ok = await pg.evaluate("()=>{var b=document.getElementById('mf_wfm_mainFrame_btn_curstExmndcTop'); if(!b) return 'nobtn'; b.click(); return 'clicked';}")
        if ok == 'nobtn':
            return {'rows': [], 'text': '', 'note': 'no_btn'}
        for _ in range(40):
            got = await pg.evaluate("()=>{var e=document.getElementById('mf_wfm_mainFrame_curstExmndcPopUp_content'); return !!(e && e.querySelectorAll('tr').length>2);}")
            if got:
                break
            await pg.wait_for_timeout(250)
        d = await pg.evaluate("""()=>{var e=document.getElementById('mf_wfm_mainFrame_curstExmndcPopUp_content')||document.getElementById('mf_wfm_mainFrame_curstExmndcPopUp_body'); var rows=[];
            if(e){e.querySelectorAll('tr').forEach(function(tr){var c=Array.from(tr.children).map(td=>(td.innerText||'').replace(/\\s+/g,' ').trim()); if(c.length) rows.push(c);});}
            return {rows:rows, text:e?(e.innerText||'').slice(0,12000):''};}""")
        # 다른 사건번호의 잔상(이전 팝업)은 버립니다
        if case_no and case_no.replace(' ', '') not in (d.get('text') or '').replace(' ', ''):
            d['stale'] = True
        try:
            await pg.evaluate("""()=>{var b=document.querySelector('[id$="curstExmndcPopUp_header_icon"]'); if(b) b.click();}""")
        except Exception:
            pass
        return d
    except Exception as e:
        return {'rows': [], 'text': '', 'error': str(e)[:200]}


async def grab_pdf(pg, ctx, pdfpage, case_no, screens=3):
    try:
        st = await pg.evaluate("()=>{var b=document.getElementById('mf_wfm_mainFrame_btn_dspslGdsSpcfc1'); if(!b) return 'nobtn'; if(!b.offsetParent) return 'hidden'; return 'ok';}")
        if st != 'ok':
            return {'text': '', 'note': st}
        await pg.evaluate("()=>{window.__wt_urls=[];}")
        await pg.evaluate("()=>document.getElementById('mf_wfm_mainFrame_btn_dspslGdsSpcfc1').click()")
        url = None
        for _ in range(25):
            urls = await pg.evaluate("()=>window.__wt_urls||[]")
            if urls:
                url = urls[-1]; break
            await pg.wait_for_timeout(300)
        if not url:
            try:
                await pg.click('#mf_wfm_mainFrame_btn_dspslGdsSpcfc1', timeout=4000)
            except Exception:
                pass
            for _ in range(25):
                urls = await pg.evaluate("()=>window.__wt_urls||[]")
                if urls:
                    url = urls[-1]; break
                await pg.wait_for_timeout(300)
        if not url:
            return {'text': '', 'note': 'no_url'}
        if pdfpage is None:
            pdfpage = await ctx.new_page()
        await pdfpage.goto(url, wait_until='domcontentloaded', timeout=45000)
        chunks, last = [], ''
        for i in range(screens):
            t = ''
            for _ in range(60):
                t = await frame_text(pdfpage)
                if len(t) > 200:
                    break
                await pdfpage.wait_for_timeout(300)
            if t and t != last:
                chunks.append(t); last = t
            if i < screens - 1:
                await scroll_viewer(pdfpage); await pdfpage.wait_for_timeout(500)
        txt = merge_texts(chunks)
        if case_no and case_no.replace(' ', '') not in (txt or '').replace(' ', ''):
            txt = ''   # 다른 사건 문서·로딩 실패 → 버림
        return {'text': txt, 'url': url, 'page': pdfpage}
    except Exception as e:
        return {'text': '', 'error': str(e)[:200]}


async def collect(items, rawdir, time_budget):
    from playwright.async_api import async_playwright
    os.makedirs(os.path.join(rawdir, 'raw', 'detail'), exist_ok=True)
    done = []
    async with async_playwright() as p:
        exe = CHROME if os.path.exists(CHROME) else None
        b = await p.chromium.launch(executable_path=exe, headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(locale='ko-KR', viewport={'width': 1400, 'height': 900})
        pg = await ctx.new_page()
        await pg.goto(SEARCH_URL, wait_until='domcontentloaded', timeout=60000)
        await pg.wait_for_selector('#mf_wfm_mainFrame_sbx_rletLclLst', timeout=45000)
        await pg.evaluate(PATCH_OPEN)
        pdfpage = None
        t0 = time.time()
        for it in items:
            if time.time() - t0 > time_budget:
                break
            try:
                txt, dt = await open_detail(pg, it)
                if not dt:
                    print('  ! 상세 미로딩', it['docid'], flush=True)
                    continue
                await pg.wait_for_timeout(1000)
                curst = await grab_curst(pg, it['cs'])
                await pg.wait_for_timeout(800)
                pdf = await grab_pdf(pg, ctx, pdfpage, it['cs'])
                pdfpage = pdf.pop('page', pdfpage)
                rec = {'docid': it['docid'], 'cs': it['cs'], 'addr': it.get('addr', ''), 'maeGiil': it.get('maeGiil', ''),
                       'detail_text': txt, 'detail_ok': True, 'fetched_at': time.strftime('%Y-%m-%d %H:%M:%S'),
                       'curst': curst, 'pdf': pdf}
                json.dump(rec, open(os.path.join(rawdir, 'raw', 'detail', it['docid'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
                done.append({'id': it['asset_id'], 'detail': True, 'curst': bool((curst.get('text') or '').strip() and not curst.get('stale')),
                             'pdf': bool((pdf.get('text') or '').strip())})
                print('  +', it['asset_id'], 'pdf', len(pdf.get('text') or ''), 'curst', len(curst.get('text') or ''), flush=True)
            except Exception as e:
                print('  !!', it.get('docid'), str(e)[:160], flush=True)
        await b.close()
    return done


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=10)
    ap.add_argument('--days', type=int, default=7)
    ap.add_argument('--time-budget', type=int, default=840)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    today = date.today()
    end = (today + timedelta(days=a.days)).isoformat()
    start = today.isoformat()
    bids = load_bid_dates()
    p, head, obj = load_index()
    idx = obj['items']
    cand = []
    for aid, v in bids.items():
        if not (start <= v['date'] <= end):
            continue
        docid = aid[len('auc-crt-'):]
        rec = idx.get(aid)
        docs = (rec[20] if rec and len(rec) >= 21 and isinstance(rec[20], dict) else {}) if rec else {}
        if docs.get('pdf') and docs.get('detail'):
            continue
        score = (0 if not rec else 1) * 100 + (0 if not docs.get('detail') else 1) * 10 + v['appr'] / 1000
        cand.append((v['date'], score, aid, docid, v))
    cand.sort(key=lambda x: (x[0], x[1]))
    sel = []
    for d, sc, aid, docid, v in cand[:a.limit]:
        sel.append({'key': 'commercial', 'docid': docid, 'cs': v['caseNo'], 'bo': docid[:7], 'seq': docid[21:22],
                    'mokmulSer': docid[22:23], 'addr': '', 'maeGiil': v['date'].replace('-', ''), 'usage': '',
                    'want_curst': True, 'want_pdf': (v['date'] <= end), 'asset_id': aid, 'appr': v['appr']})
    print(json.dumps({'candidates': len(cand), 'selected': len(sel), 'window': [start, end]}, ensure_ascii=False), flush=True)
    if a.dry_run or not sel:
        return 0
    rawdir = os.environ.get('AUC_SYNC_DIR', '/tmp/auction_docs_sync')
    B.SRC_DIR = rawdir
    done = asyncio.run(collect(sel, rawdir, a.time_budget))
    # 파싱·인덱스 증분 반영
    updated = 0
    for d in done:
        docid = d['id'][len('auc-crt-'):]
        try:
            raw = json.load(open(os.path.join(rawdir, 'raw', 'detail', docid + '.json'), encoding='utf-8'))
        except Exception:
            continue
        rec = B.parse_extra_item(docid, raw) if d['id'] not in idx else None
        if d['id'] in idx:
            # 기존 항목: docs 와 rights(수집된 경우) 만 갱신
            cur = idx[d['id']]
            while len(cur) < 21:
                cur.append(None)
            docs = B.parse_docs(docid) or {}
            cur[20] = docs or None
            if docs.get('pdf') and not cur[19]:
                tmp = B.parse_extra_item(docid, raw)
                if tmp and len(tmp) >= 20:
                    cur[19] = tmp[19]
            updated += 1
        elif rec:
            idx[d['id']] = rec
            updated += 1
    obj['count'] = len(idx)
    obj['asof'] = date.today().isoformat()
    write_index(p, head, obj)
    prog = write_progress(obj)
    print(json.dumps({'ok': True, 'collected': len(done), 'updated': updated, 'progress': prog}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
