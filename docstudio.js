/* =============================================================================
   딜브릿지 (DealBridge) — docstudio.js  (VDR 룸 · 문서작성, 2026-12-01)
   -----------------------------------------------------------------------------
   무엇을 하나
     자문사 VDR 룸 안에서 [자료 업로드·선택] → [문서 유형·작업지시 프롬프트] →
     [AI 초안 생성] → [미리보기·편집·다운로드(MD/HTML/Word/PDF)] → [VDR 룸 산출물 저장]
     한 흐름으로 제안서 · 검토보고서 · IM 초안을 만듭니다.

   자료(근거) 입력 3가지
     ① 로컬 파일 — PDF · DOCX · PPTX · XLSX/XLS · TXT · MD · CSV · JSON
        · TXT/MD/CSV/JSON  : 그대로 읽기
        · XLSX/XLS         : index.html 의 SheetJS(window.XLSX)로 시트별 CSV 변환(행 상한)
        · DOCX/PPTX        : 브라우저 내장 DecompressionStream 으로 ZIP 해제 후 XML 텍스트 추출
        · PDF              : pdf.js 를 필요할 때만 CDN에서 불러와 텍스트 추출(실패 시 붙여넣기 안내)
     ② VDR 룸 자료 — 딜룸·블라인드 소개서, 등록된 RFP · 렌트롤 · OPEX · CAPEX, 연결된 물건 DB 스펙
     ③ 직접 붙여넣기

   AI 호출
     서버는 기존 Apps Script 프록시(AiProxy.gs)의 'ai_analyze' 하나만 씁니다(키는 서버에만).
     → 클라이언트가 AI 키를 갖지 않고, 접속코드 ACL·역할별 일일 한도·5초 중복 차단을 그대로 탑승.
     → 🤖 **AI 모델 선택(2026-12-02)** — Gemini(기본) / ChatGPT(OpenAI) / Claude(Anthropic). 고른 값이
       provider 로 실려 가고, ai_status 로 키 등록 여부를 확인해 버튼에 '키 없음·재배포 필요'를 표시합니다.
       키가 없는 모델은 Gemini 로 조용히 대체하지 않고 사유와 함께 벌춤니다.
     → 실패(키 미등록·한도·네트워크)하면 프롬프트 복사 / Gemini·ChatGPT·Claude 새 창 / 템플릿 골격으로 폴백.

   문체
     deliverables/NAI_KPMG_문서작성_스타일가이드.md 원칙을 시스템 프롬프트에 넣었습니다.
     (헤드라인 1문장 → 근거 불릿 → 결론바, '~이다/~있다' 금지, 모든 수치에 기준·출처·단위)

   저장
     VDR 룸 산출물은 기존 vdr_docs 시트에 kind = 'DOC:PROPOSAL' | 'DOC:REPORT' | 'DOC:IM' … 로
     쌓입니다(rows = [['MARKDOWN', 본문]]). 저장·삭제는 서버 규칙과 같이 관리자만 가능합니다.

   공개 API
     NAI_DOCSTUDIO.render(room)   VDR 탭이 부르는 HTML 껍데기
     NAI_DOCSTUDIO.attach(host)   껍데기 안에 실제 화면을 그리고 이벤트 연결
     NAI_DOCSTUDIO.state          내부 상태(디버그·검증용)
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var PREFIX = CFG.STORAGE_PREFIX || 'nai-map';
  var TOKEN_KEY = PREFIX + ':token:v1';
  var VDR_LS = PREFIX + ':vdr:v1';

  /* 📧 딜브릿지 연동 메일 — 플러스 주소(같은 Gmail 함으로 들어옵니다) */
  var MAIL_ADDR = 'rnjswnsdh+dealbridge@gmail.com';

  var OUT_KIND = 'DOC:';              /* vdr_docs kind 접두어 */
  var MAX_MATERIAL = 12000;           /* 자료에 쓸 글자 예산 */
  var MAX_PROMPT = 15500;             /* 서버 ai_analyze 한도 16,000자 */
  var DOC_MAX_TOKENS = 8192;
  var TEMP = 0.35;

  /* 🤖 문서작성 AI 모델 — 화면에서 고른 값이 서버(AiProxy.gs)의 provider 로 그대로 갑니다.
     기본 Gemini. 모델명은 서버 스크립트 속성(GEMINI_MODEL · OPENAI_MODEL · ANTHROPIC_MODEL)이 있으면 그 값이 우선입니다.
     여기 적힌 모델명은 '서버 속성이 없을 때의 기본값'을 화면에 보여 주기 위한 것입니다(2026-12-02 확인). */
  var MODELS = [
    { k: 'gemini', t: 'Gemini', by: 'Google', model: 'gemini-4-hydrogen', key: 'GEMINI_API_KEY' },
    { k: 'openai', t: 'ChatGPT', by: 'OpenAI', model: 'gpt-6.2-sol', key: 'OPENAI_API_KEY' },
    { k: 'anthropic', t: 'Claude', by: 'Anthropic', model: 'claude-sonnet-5-5', key: 'ANTHROPIC_API_KEY' }
  ];
  function modelOf(k) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].k === k) return MODELS[i]; return MODELS[0]; }

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ───────────────────────────── 공통 유틸 ───────────────────────────── */
  /** 화면에 그대로 보이지 않게 — 개인 계정 아이디가 화면·화면공유에 노출되지 않도록 (2026-12-02) */
  function maskMail(addr) {
    var a = String(addr || '');
    var at = a.indexOf('@');
    if (at < 1) return a;
    var local = a.slice(0, at), domain = a.slice(at);
    var keep = local.slice(0, 2);
    return keep + '•'.repeat(Math.max(3, local.length - keep.length)) + domain;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function nfmt(n) { var x = Number(n); return isFinite(x) ? x.toLocaleString('ko-KR') : '-'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDT(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function todayStr() { var d = new Date(); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월'; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function role() { try { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; } catch (e) { return 'external'; } }
  function isAdmin() { return role() === 'admin'; }
  function isOperator() { var r = role(); return r === 'admin' || r === 'internal'; }
  function toast(msg, err) {
    if (window.naiToast) { try { window.naiToast(msg, err); return; } catch (e) { /* noop */ } }
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (err ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, 3400);
  }
  function copyText(t) {
    if (!t) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
    }
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  function slug(s) {
    return String(s || '').replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, '_').slice(0, 60) || 'document';
  }

  /* ───────────────────────────── 상태 ───────────────────────────── */
  var S = { roomId: '', host: null, rooms: {}, busy: false, stat: '', statKind: '', err: null, tick: null, abort: null,
    aiSup: null, aiSupTried: false, aiSupAt: 0,   /* aiSup = 서버 ai_status 응답(키 등록 여부·모델명) */
    keyBusy: false, keyMsg: '', keyErr: false,     /* 🔑 내 키 등록 상태 — 키 값 자체는 어디에도 담지 않습니다 */
    /* 🧪 시연·검증용 표시 — 초안이 '실제 고객 자료'가 아님을 화면에 보이게 합니다(2026-12-02). 기본 켜짐, 한 번에 끌 수 있습니다. */
    demo: true };

  function st(roomId) {
    if (!S.rooms[roomId]) {
      S.rooms[roomId] = {
        files: [],            /* [{name, ext, size, chars, text, warn, ok}] */
        srcSel: null,         /* null = 아직 초기화 전(전체 선택) */
        paste: '',
        openPaste: false,
        type: 'REPORT',
        persp: 'advisor',
        provider: 'gemini',   /* 🤖 기본 Gemini — 화면에서 ChatGPT/Claude 로 바꿀 수 있습니다 */
        keyMode: 'free',      /* 🆓 무료(공용 Gemini) | 🔑 내 키로 사용 — 서버가 열어 준 경우에만 화면에 나옵니다 */
        subject: '',
        prompt: '',
        len: 'standard',
        result: null,         /* {text, type, at, model, ms, savedId, mode} */
        view: 'preview'
      };
    }
    return S.rooms[roomId];
  }
  function currentRoom() {
    var stt = window.NAI_VDR && window.NAI_VDR.state;
    var rooms = (stt && stt.rooms) || [];
    for (var i = 0; i < rooms.length; i++) if (String(rooms[i].id) === String(S.roomId)) return rooms[i];
    return null;
  }

  /* ───────────────────────────── 문서 유형 ───────────────────────────── */
  var TYPES = [
    {
      k: 'PROPOSAL', icon: '📑', label: '제안서', sub: '매각·매입 · 매각계획',
      outline: [
        '## 1. 제안 요지',
        '## 2. 대상 자산 이해',
        '## 3. 시장 환경과 포지셔닝',
        '## 4. 제안 가격·거래 조건',
        '## 5. 수행 계획(일정·역할·산출물)',
        '## 6. 리스크와 대응',
        '## 종합 의견'
      ]
    },
    {
      k: 'REPORT', icon: '🧭', label: '검토보고서', sub: '매입·매각·개발 검토',
      outline: [
        '## 1. 검토 요약',
        '## 2. 자산 개요',
        '## 3. 수익·비용 구조',
        '## 4. 가격 적정성',
        '## 5. 리스크와 확인 필요 사항',
        '## 종합 의견'
      ]
    },
    {
      k: 'IM', icon: '📘', label: 'IM', sub: 'Information Memorandum',
      outline: [
        '## Ⅰ. Investment Highlights',
        '## Ⅱ. Property Overview',
        '## Ⅲ. Location Analysis',
        '## Ⅳ. Market Analysis',
        '## Ⅴ. Process & Schedule',
        '## Ⅵ. Disclaimer'
      ]
    },
    {
      k: 'FREE', icon: '✍️', label: '자유 문서', sub: '지시에 따라 구성',
      outline: []
    }
  ];
  function typeOf(k) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].k === k) return TYPES[i]; return TYPES[1]; }

  var PRESETS = {
    PROPOSAL: [
      { t: '매각주관사 선정 제안서', p: '매도인(자산운용사)에게 제출할 매각주관사 선정 제안서를 작성하시오. 우리 쪽 수행 역량·유사 실적·매각 전략·가격 근거·추진 일정을 담고, 마지막에 매각 성공을 위한 3가지 제안을 넣으시오.' },
      { t: '매각계획서(매도인 보고)', p: '매도인 보고용 매각계획서를 작성하시오. 자산 포지셔닝, 예상 매각가 밴드(가정과 근거 명시), 잠재 매수자 유형, 매각 방식(공개입찰·수의계약·제한경쟁) 비교, 월별 일정을 담으시오.' },
      { t: '매입 제안(투자자 제출)', p: '투자자 입장에서 매입 제안서를 작성하시오. 제안가 산정 근거(수익환원·비교사례), 자금조달 구조(LTV·금리 가정), 인수 조건(승계·명도·실사 기간), 유효기간을 명시하시오.' }
    ],
    REPORT: [
      { t: '매입 검토보고서', p: '매입 검토보고서를 작성하시오. 자산 개요 → 수익·비용 구조 → 가격 적정성 → 리스크 → 종합 의견 순으로, 투자자가 실제로 확인해야 할 항목을 표로 정리하시오.' },
      { t: '매각 검토보고서', p: '매도인 관점의 매각 검토보고서를 작성하시오. 매각 시점·방식 판단, 예상 가격, 매수자 풀, 매각 리스크와 대응을 담으시오.' },
      { t: '개발 사업성 검토', p: '개발 사업성 검토보고서를 작성하시오. 용도·규모 가정, 공사비·분양가 가정, 수지 요약, 민감도(공사비·분양가), 인허가 리스크를 담으시오. 자료에 없는 값은 [추정]으로 표시하고 가정을 밝히시오.' },
      { t: 'IM·재무모델 정합성 검토', p: '제공된 자료(IM·렌트롤·OPEX·CAPEX)의 숫자가 서로 맞는지 항목별로 검증하는 표를 만들고, 괴리 항목과 확인 필요 사항을 정리하시오.' }
    ],
    IM: [
      { t: '표준 목차(Ⅰ~Ⅵ)', p: 'NAI형 IM 초안을 작성하시오. Investment Highlights 3~4개 메시지 → Property Overview 표 → Location → Market → Process & Schedule → Disclaimer 순서로 구성하시오.' },
      { t: '투자 하이라이트 중심', p: 'IM 중 Investment Highlights를 4개 메시지로 완성하시오. 각 메시지는 헤드라인 1줄 + 근거 불릿 2~3개(수치 포함)로 쓰고, 각 메시지마다 근거 수치의 출처를 표기하시오.' },
      { t: '리츠·펀드 IC 요약', p: '리츠·펀드 투자위원회(IC) 상정용 요약을 작성하시오. KPI(매입가·LTV·Cap Rate·IRR·CoC·E.Multiple) 요약표, 투자 논리 4개 축, Key Risks & Mitigants 표를 담으시오.' }
    ],
    FREE: [
      { t: '보고용 1장 요약', p: '경영진 보고용 1장 요약을 작성하시오. 결론 1문장 → 근거 3불릿 → 다음 단계 3개.' },
      { t: '비교표 만들기', p: '제시된 자료들을 비교표로 정리하시오. 비교 항목을 먼저 정하고, 각 항목의 기준·출처를 표기하며, 마지막에 비교 결론 1문장을 쓰시오.' }
    ]
  };

  var PERSP = [
    { k: 'advisor', t: '자문사(매각·매입 자문)' },
    { k: 'seller', t: '매도인(자산 보유자)' },
    { k: 'buyer', t: '매수 검토자(투자자)' },
    { k: 'lender', t: '대주·금융기관' }
  ];
  var LENS = [
    { k: 'concise', t: '간결 (약 1,200자)' },
    { k: 'standard', t: '표준 (약 2,400자)' },
    { k: 'detail', t: '상세 (약 4,500자)' }
  ];

  /* ───────────────────────────── 서버 호출 ───────────────────────────── */
  function apiPost(payload) {
    var url = String(CFG.SYNC_URL || '').trim();
    if (!url) return Promise.reject({ code: 'no_server', message: 'config.js 의 SYNC_URL 이 비어 있어 서버를 쓸 수 없습니다.' });
    var t = token();
    if (!t) return Promise.reject({ code: 'no_token', message: '접속 세션이 없습니다. 접속코드로 다시 로그인해 주세요.' });
    var body = Object.assign({ token: t }, payload);
    var opt = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) };
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw { code: 'http_' + r.status, message: '서버 응답 오류(HTTP ' + r.status + ')' };
      return r.json();
    }).then(function (j) {
      if (!j) throw { code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
      if (!j.ok && !j.code && j.error) j.code = String(j.error);
      return j;
    }).catch(function (e) {
      if (e && e.code) throw e;
      throw { code: 'network', message: '서버에 닿지 못했습니다(네트워크·배포 주소 확인).' };
    });
  }

  /* ───────────────────────────── 자료: VDR ───────────────────────────── */
  var DOC_META = {
    RFP: { icon: '📄', label: 'RFP · 매각 조건', cols: ['항목', '내용'] },
    RENTROLL: { icon: '🏢', label: '렌트롤', cols: ['층·구역', '임차인', '면적(평)', '임대료(원/평·월)', '만기', '비고'] },
    OPEX: { icon: '🧾', label: 'OPEX (운영비)', cols: ['항목', '금액(억/년)', '비고'] },
    CAPEX: { icon: '🏗️', label: 'CAPEX (투자비)', cols: ['항목', '금액(억)', '시기', '비고'] }
  };

  function docText(d) {
    var rows = d.rows || [];
    if (!rows.length) return '';
    var meta = DOC_META[String(d.kind || '').toUpperCase()];
    var head = meta ? meta.cols.join(' | ') : '';
    var body = rows.map(function (r) { return (Array.isArray(r) ? r : [r]).join(' | '); }).join('\n');
    return (head ? head + '\n' : '') + body;
  }

  function assetOf(room) {
    var stt = window.naiMap && window.naiMap.state;
    var idx = stt && stt.index;
    if (!idx || !room) return null;
    if (room.asset_id && idx[room.asset_id]) return idx[room.asset_id];
    var want = txt(room.asset_name).replace(/\s*\(.*\)$/, '');
    if (!want) return null;
    var hit = null;
    Object.keys(idx).some(function (k) {
      var a = idx[k];
      if (a && a.name && (want.indexOf(txt(a.name)) >= 0 || txt(a.name).indexOf(want) >= 0)) { hit = a; return true; }
      return false;
    });
    return hit;
  }

  function roomText(room) {
    if (!room) return '';
    var a = assetOf(room);
    var L = [];
    L.push('딜룸 | ' + txt(room.name || ''));
    L.push('자산명 | ' + txt(room.asset_name || (a && a.name) || ''));
    if (room.sector || (a && a.sector)) L.push('섹터 | ' + txt(room.sector || a.sector));
    if (room.region || (a && a.region)) L.push('권역 | ' + txt(room.region || a.region));
    if (room.stage) L.push('진행 단계 | ' + txt(room.stage));
    if (room.price_guide_eok) L.push('가이드가 | ' + nfmt(room.price_guide_eok) + '억원');
    if (room.loi_deadline) L.push('LOI 마감 | ' + txt(room.loi_deadline));
    if (room.bid_deadline) L.push('입찰 마감 | ' + txt(room.bid_deadline));
    if (room.description) L.push('딜 설명 | ' + txt(room.description));
    ['gfa_pyeong', 'site_pyeong', 'occupancy_pct', 'built_year', 'wale_years', 'tenant_profile', 'deal_type', 'timeline', 'ltv_band', 'special_note'].forEach(function (k) {
      if (room[k]) L.push(k + ' | ' + txt(room[k]));
    });
    if (a) {
      var af = [['주소', a.address], ['규모', a.scale_info], ['가격', a.price_info], ['임차인·운영', a.tenants],
        ['운용사·소유주', a.owner_amc], ['펀드·리츠', a.fund_vehicle], ['만기·일정', a.maturity_schedule], ['비고', a.notes]];
      af.forEach(function (r) { if (r[1]) L.push('[물건DB] ' + r[0] + ' | ' + txt(r[1])); });
    }
    return L.join('\n');
  }

  function sources() {
    var room = currentRoom();
    var stt = window.NAI_VDR && window.NAI_VDR.state;
    var out = [];
    if (!room) return out;
    var rt = roomText(room);
    if (rt) out.push({ id: 'room', icon: '🏷️', label: '딜룸 · 블라인드 자산소개서', text: rt, note: room.stage || '' });
    if (stt) {
      var docs = stt.docsByRoom[S.roomId] || [];
      docs.forEach(function (d) {
        if (String(d.kind || '').indexOf(OUT_KIND) === 0) return;   /* 산출물은 근거에서 제외 */
        var t = docText(d);
        if (!t) return;
        var meta = DOC_META[String(d.kind || '').toUpperCase()];
        out.push({
          id: 'doc:' + d.id, icon: (meta && meta.icon) || '📄',
          label: (d.label || d.kind) + '', text: t,
          note: (d.rows || []).length + '행'
        });
      });
    }
    return out;
  }

  /* ───────────────────────────── 파일 텍스트 추출 ───────────────────────────── */
  function extOf(name) {
    var m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }
  function fileIcon(ext) {
    if (ext === 'pdf') return '📕';
    if (ext === 'docx' || ext === 'doc') return '📄';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return '📊';
    if (ext === 'pptx' || ext === 'ppt') return '📽️';
    if (ext === 'json') return '🧾';
    return '📃';
  }

  /* 최소 ZIP 리더 — DOCX·PPTX. DecompressionStream('deflate-raw') 사용(Chrome 80+/Safari 16.4+). */
  function unzipEntries(buf, want) {
    var dv = new DataView(buf);
    var u16 = function (o) { return dv.getUint16(o, true); };
    var u32 = function (o) { return dv.getUint32(o, true); };
    var n = buf.byteLength;
    if (n < 40) throw new Error('파일이 너무 작습니다(ZIP 아님)');
    var eocd = -1;
    for (var i = n - 22; i >= Math.max(0, n - 66000); i--) {
      if (u32(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 구조를 찾지 못했습니다');
    var count = u16(eocd + 10);
    var cdOff = u32(eocd + 16);
    var p = cdOff, found = {};
    for (var c = 0; c < count && p + 46 <= n; c++) {
      if (u32(p) !== 0x02014b50) break;
      var method = u16(p + 10);
      var csize = u32(p + 20);
      var nameLen = u16(p + 28), extraLen = u16(p + 30), cmtLen = u16(p + 32);
      var lho = u32(p + 42);
      var name = new TextDecoder('utf-8').decode(new Uint8Array(buf, p + 46, nameLen));
      p += 46 + nameLen + extraLen + cmtLen;
      var match = null;
      for (var w = 0; w < want.length; w++) if (want[w].test(name)) { match = w; break; }
      if (match === null) continue;
      var lNameLen = u16(lho + 26), lExtra = u16(lho + 28);
      var dataStart = lho + 30 + lNameLen + lExtra;
      var data = new Uint8Array(buf, dataStart, csize);
      found[name] = { method: method, data: data };
    }
    return found;
  }

  function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('이 브라우저는 압축 해제(DecompressionStream)를 지원하지 않습니다'));
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer();
  }

  function xmlToText(xml) {
    var s = String(xml || '');
    s = s.replace(/<\/w:p>/g, '\n').replace(/<\/a:p>/g, '\n');
    s = s.replace(/<w:tab\/>/g, '\t').replace(/<a:br\/>/g, '\n');
    s = s.replace(/<\/w:tc>/g, ' | ');
    s = s.replace(/<[^>]+>/g, '');
    s = s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function readDocx(buf) {
    var ent = unzipEntries(buf, [/^word\/document\.xml$/]);
    var k = Object.keys(ent)[0];
    if (!k) throw new Error('docx 본문(word/document.xml)을 찾지 못했습니다');
    var e = ent[k];
    if (e.method === 0) return Promise.resolve(xmlToText(new TextDecoder('utf-8').decode(e.data)));
    return inflateRaw(e.data).then(function (ab) { return xmlToText(new TextDecoder('utf-8').decode(ab)); });
  }

  function readPptx(buf) {
    var ent = unzipEntries(buf, [/^ppt\/slides\/slide\d+\.xml$/]);
    var names = Object.keys(ent).sort(function (a, b) {
      var na = Number((a.match(/(\d+)\.xml$/) || [])[1] || 0);
      var nb = Number((b.match(/(\d+)\.xml$/) || [])[1] || 0);
      return na - nb;
    }).slice(0, 40);
    if (!names.length) throw new Error('pptx 슬라이드(slideN.xml)를 찾지 못했습니다');
    return names.reduce(function (p, name) {
      return p.then(function (acc) {
        var e = ent[name];
        var num = (name.match(/(\d+)\.xml$/) || [])[1];
        var body = (e.method === 0)
          ? Promise.resolve(new TextDecoder('utf-8').decode(e.data))
          : inflateRaw(e.data);
        return body.then(function (ab) {
          var t = xmlToText(typeof ab === 'string' ? ab : new TextDecoder('utf-8').decode(ab));
          return acc + (t ? '\n[슬라이드 ' + num + ']\n' + t : '');
        });
      });
    }, Promise.resolve('')).then(function (s) { return s.trim(); });
  }

  function readXlsx(buf) {
    if (!window.XLSX) return Promise.reject(new Error('엑셀 변환기(SheetJS)를 불러오지 못했습니다 — 잠시 후 다시 시도하거나 CSV로 저장해 주세요'));
    var wb = window.XLSX.read(new Uint8Array(buf), { type: 'array' });
    var out = [];
    wb.SheetNames.slice(0, 6).forEach(function (nm) {
      var ws = wb.Sheets[nm];
      if (!ws) return;
      var rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false });
      if (!rows.length) return;
      var keep = rows.slice(0, 150).map(function (r) {
        return r.slice(0, 12).map(function (c) { return txt(c); }).filter(function (c, i, arr) { return c !== '' || i < arr.length - 1; }).join(' | ');
      }).filter(function (l) { return l.replace(/\s|\|/g, '') !== ''; });
      out.push('[시트: ' + nm + '] ' + (rows.length > 150 ? '(' + rows.length + '행 중 150행)' : '') + '\n' + keep.join('\n'));
    });
    return out.join('\n\n');
  }

  var pdfLibPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = new Promise(function (resolve, reject) {
      var bases = [
        'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/',
        'https://unpkg.com/pdfjs-dist@3.11.174/build/'
      ];
      var i = 0;
      function tryNext() {
        if (i >= bases.length) { reject(new Error('pdf.js 를 불러오지 못했습니다(네트워크 차단?)')); return; }
        var base = bases[i++];
        var s = document.createElement('script');
        s.src = base + 'pdf.min.js';
        s.onload = function () {
          try {
            if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
              window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
            }
            resolve(window.pdfjsLib);
          } catch (e) { reject(e); }
        };
        s.onerror = function () { s.remove(); tryNext(); };
        document.head.appendChild(s);
      }
      tryNext();
    });
    return pdfLibPromise;
  }

  function readPdf(buf) {
    return loadPdfJs().then(function (lib) {
      return lib.getDocument({ data: new Uint8Array(buf), disableFontFace: true }).promise;
    }).then(function (pdf) {
      var max = Math.min(pdf.numPages, 40);
      var pages = [];
      var chain = Promise.resolve();
      for (var i = 1; i <= max; i++) {
        (function (n) {
          chain = chain.then(function () {
            return pdf.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
              var line = (tc.items || []).map(function (it) { return it.str; }).join(' ').replace(/\s+/g, ' ').trim();
              if (line) pages.push('[p.' + n + '] ' + line);
            }).catch(function () { /* 페이지 실패는 건너뜀 */ });
          });
        })(i);
      }
      return chain.then(function () {
        return { text: pages.join('\n'), pages: pdf.numPages };
      });
    });
  }

  function extractFile(file) {
    var ext = extOf(file.name);
    var base = { name: file.name, ext: ext, size: file.size, chars: 0, text: '', warn: '', ok: false };
    if (file.size > 25 * 1024 * 1024) {
      base.warn = '25MB를 넘어 읽지 않았습니다 — 필요한 페이지만 발췌해 주세요';
      return Promise.resolve(base);
    }
    var textish = ['txt', 'md', 'markdown', 'csv', 'json', 'tsv', 'log'];
    if (textish.indexOf(ext) >= 0) {
      return file.text().then(function (t) {
        base.text = String(t || '').slice(0, 200000);
        base.chars = base.text.length; base.ok = !!base.text;
        if (!base.text) base.warn = '빈 파일입니다';
        return base;
      });
    }
    return file.arrayBuffer().then(function (buf) {
      if (ext === 'docx') return readDocx(buf).then(function (t) { return t; });
      if (ext === 'pptx') return readPptx(buf);
      if (ext === 'xlsx' || ext === 'xls') return readXlsx(buf);
      if (ext === 'pdf') {
        return readPdf(buf).then(function (r) {
          base.warn = r.pages > 40 ? '40페이지까지만 읽었습니다(전체 ' + r.pages + 'p)' : '';
          return r.text;
        });
      }
      if (ext === 'doc' || ext === 'ppt') {
        throw new Error('구형 .' + ext + ' 형식은 읽지 못합니다 — .' + ext + 'x 로 저장해 주세요');
      }
      throw new Error('지원하지 않는 형식(.' + (ext || '?') + ')');
    }).then(function (t) {
      base.text = String(t || '').slice(0, 200000);
      base.chars = base.text.length;
      base.ok = base.text.replace(/\s/g, '').length > 20;
      if (!base.ok) base.warn = (base.warn ? base.warn + ' · ' : '') + '텍스트를 거의 읽지 못했습니다 — 스캔본이면 아래에 붙여넣어 주세요';
      return base;
    }).catch(function (e) {
      base.warn = String((e && e.message) || e);
      return base;
    });
  }

  function addFiles(list) {
    var arr = Array.prototype.slice.call(list || []);
    if (!arr.length) return;
    var s = st(S.roomId);
    S.stat = '파일 ' + arr.length + '건에서 텍스트를 읽는 중…';
    S.statKind = 'busy';
    paint();
    arr.reduce(function (p, f) {
      return p.then(function () { return extractFile(f); }).then(function (r) {
        /* 같은 이름·크기면 교체 */
        var i = -1;
        s.files.forEach(function (x, k) { if (x.name === r.name && x.size === r.size) i = k; });
        if (i >= 0) s.files[i] = r; else s.files.push(r);
      });
    }, Promise.resolve()).then(function () {
      S.stat = '자료 ' + s.files.length + '건 준비 완료';
      S.statKind = '';
      paint();
    });
  }

  /* ───────────────────────────── 프롬프트 ───────────────────────────── */
  var STYLE_SYS = [
    '너는 상업용 부동산(오피스·물류센터·호텔·리테일·데이터센터·개발부지) 매각·매입 자문 문서를 쓰는 실무 작성자다.',
    '출력은 한국어 마크다운 문서 1편이며, 아래 규칙을 반드시 지킨다.',
    '',
    '[문체]',
    "- 평서체 '~이다/~있다'를 쓰지 않는다. '~입니다/~습니다'(헤드라인·도입·맺음말) 또는 명사형 '~임/~음/~예정/~필요/~확보/~전망'(불릿·표)으로 끝낸다.",
    '- 장(章)마다 3층 구조: ① 헤드라인 1문장(핵심 수치 포함) ② 도입 1~2문장(경어체, 배경·산정 전제) ③ 근거 불릿 3~5개(명사형, 1불릿 1사실).',
    "- 금지 표현: '이는 ~', '매우', '다양한', '~할 수 있다', '~라고 볼 수 있다', '것으로 보인다', '결론적으로', '종합하면', '중요하다', '주목할 만하다', '시사하는 바가 크다'.",
    '',
    '[수치·출처]',
    '- 모든 수치에 기준일·출처·단위를 붙인다. 예: 3,500억원(가이드가, *Source: VDR RFP)',
    "- 금액은 '억원' 붙여쓰기, 면적은 '㎡(평)'로 ㎡ 먼저, 임대료는 '원/평', 평당가는 '만원'(예: 평당 2,530만원).",
    "- 표는 제목 옆에 '(단위: …)'를, 표 아래에 '*Source: …'를 단다.",
    '- 자료에 직접 없는 수치를 만들지 않는다. 계산·역산한 값은 [추정]을 붙이고 계산식을 함께 쓴다.',
    '- 자료에 없는 항목은 지어내지 말고 "확인 필요"로 남긴다.',
    '- 확정과 추정을 구분해 표기한다: [확정] / [추정] / [미확인].',
    '',
    '[사실 한정 — 가장 중요]',
    '- [근거 자료]에 적힌 고유명사(임차인·금융기관·운용사·시공사)·수치·일정·층·면적만 쓴다. 자료에 없는 고유명사와 수치는 쓰지 않는다.',
    '- 시장 일반론은 허용하나, 특정 숫자는 반드시 자료에 근거가 있어야 한다. 근거가 없으면 그 숫자를 쓰지 말고 "확인 필요"로 대체한다.',
    '- 작성 기준일은 프롬프트에 적힌 값을 그대로 쓰고, 임의의 날짜·연도를 만들지 않는다.',
    '',
    '[구성]',
    "- 첫 줄은 '# 제목' 한 줄. 바로 아래에 '문서 유형 · 작성 기준일 · 자료 기준' 1줄.",
    "- 장은 '## 1. 제목', 하위는 '### 1.1 제목'. 비교는 마크다운 표(3~6열)를 쓴다.",
    '- 수치가 없는 장은 만들지 않는다. 해당 장이 필요하면 "확인 필요" 1줄로 대체한다.',
    '- 개인 실명·연락처·회사 로고 문구는 쓰지 않는다(운영 주체는 "딜브릿지 (DealBridge)").',
    '- 마지막에 결론 1문장으로 맺는다.'
  ].join('\n');

  var TYPE_SYS = {
    PROPOSAL: [
      '[문서 유형: 제안서]',
      '목차 뼈대를 따르되 자료가 없으면 해당 장을 "확인 필요"로 둔다:',
      '## 1. 제안 요지 (핵심 3문장 + 제안 조건 요약표)',
      '## 2. 대상 자산 이해 (개요·입지·규모)',
      '## 3. 시장 환경과 포지셔닝',
      '## 4. 제안 가격·거래 조건 (산정 근거·가정·민감도)',
      '## 5. 수행 계획 (일정·역할·산출물 표)',
      '## 6. 리스크와 대응',
      '## 종합 의견 (결론 1문장 + 실행 제안 1줄)',
      '설득 순서는 "자산을 이해했고 → 시장을 알고 → 가격을 알고 → 어떻게 팔지 안다" 순으로 둔다.'
    ].join('\n'),
    REPORT: [
      '[문서 유형: 검토보고서]',
      '## 1. 검토 요약 (판단 1문장 + 근거 불릿 3개 + 매입/매각 시 확인할 3가지)',
      '## 2. 자산 개요 (표)',
      '## 3. 수익·비용 구조 (표)',
      '## 4. 가격 적정성 (비교 기준·가정 명시)',
      '## 5. 리스크와 확인 필요 사항 (표: 항목 | 내용 | 확인 방법)',
      '## 종합 의견 (결론 1문장 + 다음 단계 3개)',
      '결론은 "무엇을, 어떤 조건에서, 무엇을 먼저 확인해야 하는가" 순으로 쓴다.'
    ].join('\n'),
    IM: [
      '[문서 유형: IM(Information Memorandum)]',
      '## Ⅰ. Investment Highlights — 3~4개 메시지, 각 메시지는 헤드라인 1줄 + 근거 불릿 2~3개(수치 포함)',
      '## Ⅱ. Property Overview — 소재지·규모·용도·준공·임대율·WALE 등 1개 표',
      '## Ⅲ. Location Analysis — 접근성·배후·개발 호재',
      '## Ⅳ. Market Analysis — 권역 수급·거래 (자료에 있을 때만)',
      '## Ⅴ. Process & Schedule — 단계·기한 표',
      '## Ⅵ. Disclaimer — 3~5개 항목(참고용·보장 없음·자료 변경 가능·비밀유지)',
      '자산을 특정할 수 있는 정보(주소·임차인 실명)는 자료에 있을 때만 쓰고, 없으면 밴드·권역으로 표기한다.'
    ].join('\n'),
    FREE: ['[문서 유형: 자유 문서]', '작업지시의 목적에 맞는 목차를 스스로 세우고, 위 문체 규칙을 지켜 작성한다.'].join('\n')
  };

  function lensRule(k) {
    if (k === 'concise') return '분량: 약 1,200자(표 포함). 각 장 2~3줄.';
    if (k === 'detail') return '분량: 약 4,500자(표 포함). 각 장 근거 불릿 4~6개, 표 2개 이상.';
    return '분량: 약 2,400자(표 포함). 각 장 도입 2문장 + 불릿 3~4개.';
  }

  function selectedSources() {
    var s = st(S.roomId);
    var all = sources();
    return all.filter(function (x) {
      if (!s.srcSel || s.srcSel[x.id] === undefined) return true;   /* 기본 = 전체 선택 */
      return !!s.srcSel[x.id];
    });
  }

  function packedMaterials() {
    var s = st(S.roomId);
    var items = [];
    selectedSources().forEach(function (x) { items.push({ label: x.label, text: x.text, unit: 'VDR' }); });
    (s.files || []).forEach(function (f) {
      if (f && f.ok && f.text) items.push({ label: f.name, text: f.text, unit: '업로드' });
    });
    if (txt(s.paste)) items.push({ label: '직접 붙여넣은 자료', text: String(s.paste), unit: '붙여넣기' });
    var total = items.reduce(function (n, it) { return n + it.text.length; }, 0);
    var budget = MAX_MATERIAL;
    if (total > budget) {
      var floor = 700;
      items.forEach(function (it) {
        var share = Math.max(floor, Math.floor(budget * (it.text.length / total)));
        if (it.text.length > share) {
          it.cut = it.text.length - share;
          it.text = it.text.slice(0, share) + '\n…[이하 생략: 원문 ' + nfmt(it.cut + share) + '자 중 ' + nfmt(share) + '자 사용]';
        }
      });
    }
    return { items: items, total: total };
  }

  function buildPrompt(typeKey, opts) {
    var t = typeOf(typeKey);
    var s = st(S.roomId);
    var room = currentRoom();
    var mats = packedMaterials();
    var head = [];
    head.push('[문서 유형] ' + t.label + (typeKey === 'IM' ? '' : ''));
    head.push('[작성 기준일] ' + todayISO() + ' — 문서의 작성일·기준일은 반드시 이 날짜로 표기한다');
    head.push('[운영 주체] 딜브릿지 (DealBridge)');
    head.push('[문서 관점] ' + ((PERSP.filter(function (p) { return p.k === s.persp; })[0] || PERSP[0]).t));
    head.push('[대상·목적] ' + (txt(s.subject) || (room ? txt(room.name) : '') || '확인 필요'));
    head.push('[분량] ' + lensRule(s.len));
    head.push('');
    head.push('[작업지시]');
    head.push(txt(s.prompt) || (typeKey === 'IM' ? '자료를 근거로 IM 초안을 작성하시오.' : '자료를 근거로 문서 초안을 작성하시오.'));
    head.push('');
    head.push('[근거 자료] (' + mats.items.length + '건, ' + nfmt(mats.total) + '자)');
    if (!mats.items.length) {
      head.push('(제공된 자료 없음 — 자료에 없는 수치는 쓰지 말고 "확인 필요"로 남기시오.)');
    }
    mats.items.forEach(function (it, i) {
      head.push('');
      head.push('--- 자료 ' + (i + 1) + ': ' + it.label + ' [' + it.unit + ']');
      head.push(it.text);
    });
    if (opts && opts.tail) {
      head.push('');
      head.push('[이어 쓸 기존 초안의 끝부분]');
      head.push(opts.tail);
      head.push('');
      head.push('[이어쓰기 지시] 위 초안에 이어서 다음 장 1~2개를 쓰시오. 이미 쓴 내용을 반복하지 말고, 이어지는 장 제목("## N. …")부터 시작해 1,000자 이상으로 작성하시오.');
    }
    var prompt = head.join('\n');
    if (prompt.length > MAX_PROMPT) prompt = prompt.slice(0, MAX_PROMPT) + '\n…[프롬프트 한도로 잘림]';
    return prompt;
  }

  /* 검증용 — 화면에서 만든 프롬프트를 그대로 확인할 수 있게 열어 둡니다 */
  function lastPrompt() { return buildPrompt(st(S.roomId).type, null); }

  /* ───────────────────────────── 생성 ───────────────────────────── */
  function runGenerate(mode) {
    if (S.busy) return;
    var s = st(S.roomId);
    var room = currentRoom();
    if (!room) { toast('딜룸을 먼저 선택해 주세요.', true); return; }
    var typeKey = s.type;
    var tail = '';
    if (mode === 'continue') {
      if (!s.result || !s.result.text) { toast('이어 쓸 초안이 없습니다. 먼저 초안을 생성해 주세요.', true); return; }
      tail = s.result.text.slice(-3500);
    }
    var prompt = buildPrompt(typeKey, tail ? { tail: tail } : null);
    var system = STYLE_SYS + '\n\n' + (TYPE_SYS[typeKey] || TYPE_SYS.FREE);

    /* 🆓 무료 / 🔑 내 키 — 서버가 키 등록을 열어 둔 경우에만 모드를 실어 보냅니다 */
    var uk = ukState();
    var keyMode = uk ? (s.keyMode === 'own' ? 'own' : 'server') : '';
    if (uk && keyMode === 'own' && !myKey(s.provider).set) {
      S.err = { code: 'no_own_key',
        message: modelOf(s.provider).t + ' 키가 등록되지 않았습니다. 모델 선택 아래에 내 키를 등록하거나, 무료(Gemini)로 바꿔 주세요.' };
      S.stat = '생성 불가 — 내 키 등록 필요'; S.statKind = 'err';
      paint();
      return;
    }

    /* 구서버(v18)에는 ChatGPT 분기가 없습니다 — 고른 모델과 다른 모델로 조용히 생성되지 않게 미리 막습니다. */
    if (s.provider === 'openai' && S.aiSup && S.aiSup.text && !Object.prototype.hasOwnProperty.call(S.aiSup.text, 'openai')) {
      S.err = { code: 'server_old',
        message: '지금 서버(AiProxy v18)에는 ChatGPT 모델 분기가 없습니다. Apps Script 를 재배포한 뒤 다시 시도하거나 AI 모델을 Gemini 로 바꿔 주세요.' };
      S.stat = '생성 불가 — 서버 재배포 필요'; S.statKind = 'err';
      paint();
      return;
    }

    S.busy = true; S.err = null; S.stat = 'AI 초안 작성 중… 0초'; S.statKind = 'busy';
    var t0 = Date.now();
    paint();
    clearInterval(S.tick);
    S.tick = setInterval(function () {
      var sec = Math.round((Date.now() - t0) / 1000);
      S.stat = 'AI 초안 작성 중… ' + sec + '초 (보통 20~60초)';
      var el = $('#dscStat');
      if (el) el.textContent = S.stat;
    }, 1000);

    apiPost({
      action: 'ai_analyze', prompt: prompt, system: system, mode: 'general',
      provider: s.provider || 'gemini',
      key_mode: keyMode || undefined,
      maxTokens: DOC_MAX_TOKENS, temperature: TEMP
    }).then(function (j) {
      clearInterval(S.tick);
      S.busy = false; S.statKind = '';
      if (!j || !j.ok) {
        S.err = { code: (j && j.code) || 'error', message: (j && j.message) || 'AI가 응답하지 않았습니다.', need_own_key: !!(j && j.need_own_key) };
        S.stat = '생성 실패 — ' + S.err.code; S.statKind = 'err';
        paint();
        return;
      }
      var text = String(j.text || '').trim();
      if (!text) {
        S.err = { code: 'empty', message: 'AI가 빈 응답을 보냈습니다. 프롬프트를 조금 줄여 다시 시도해 주세요.' };
        S.statKind = 'err'; paint(); return;
      }
      var prev = (mode === 'continue' && s.result) ? s.result.text : '';
      var wantP = s.provider || 'gemini';
      var gotP = String(j.provider || wantP);
      var mismatch = gotP && gotP !== wantP;
      s.result = {
        text: prev ? prev.replace(/\s+$/, '') + '\n\n' + text : text,
        type: typeKey, at: new Date().toISOString(), model: j.model || '',
        provider: gotP, keySource: String(j.key_source || ''),
        warn: mismatch ? ('요청한 모델(' + modelOf(wantP).t + ') 대신 ' + modelOf(gotP).t + '로 생성되었습니다 — 서버가 아직 이 모델을 모릅니다(Apps Script 재배포 필요).') : '',
        ms: j.ms || (Date.now() - t0), savedId: '', mode: mode || 'new',
        sources: selectedSources().length, files: (s.files || []).length,
        chars: (prev ? prev.length : 0) + text.length
      };
      s.view = 'preview';
      S.stat = '초안 완성 — ' + nfmt(s.result.text.length) + '자 · ' + (s.result.model || 'AI');
      if (mismatch) S.stat = '초안 완성 — ' + modelOf(gotP).t + '로 생성됨(요청: ' + modelOf(wantP).t + ')';
      S.statKind = '';
      paint();
      toast('초안을 만들었습니다.');
    }).catch(function (e) {
      clearInterval(S.tick);
      S.busy = false;
      S.err = { code: (e && e.code) || 'network', message: (e && e.message) || '서버에 닿지 못했습니다.' };
      S.stat = '생성 실패 — ' + S.err.code; S.statKind = 'err';
      paint();
    });
  }

  /* 서버 AI가 막혔을 때 최소 골격 — 자료에서 숫자만 뽑아 목차를 채웁니다(지어내지 않음) */
  function skeleton() {
    var s = st(S.roomId);
    var room = currentRoom();
    var t = typeOf(s.type);
    var mats = packedMaterials();
    var nums = [];
    mats.items.forEach(function (it) {
      var rx = /([0-9][0-9,.]*\s*(?:억원|억|만원|㎡|평|%|원\/평|년|개월))/g;
      var m, guard = 0;
      while ((m = rx.exec(it.text)) && guard < 40) { nums.push(m[1] + ' (' + it.label + ')'); guard++; }
    });
    var uniq = [];
    nums.forEach(function (n) { if (uniq.indexOf(n) < 0) uniq.push(n); });
    var L = [];
    L.push('# ' + (txt(s.subject) || (room && (room.asset_name || room.name)) || '문서') + ' ' + t.label);
    L.push('문서 유형: ' + t.label + ' · 작성 기준일: ' + todayStr() + ' · 자료 기준: ' + (mats.items.length ? mats.items.map(function (i) { return i.label; }).join(', ') : '자료 없음'));
    L.push('');
    L.push('> 서버 AI가 응답하지 않아 **자료에서 확인된 값만으로 만든 골격**입니다. 아래 "확인 필요" 항목을 채운 뒤 다시 생성하거나, 프롬프트를 복사해 외부 AI에서 이어 쓰십시오.');
    (t.outline.length ? t.outline : ['## 1. 개요', '## 2. 근거', '## 종합 의견']).forEach(function (h, i) {
      L.push('');
      L.push(h.endsWith('종합 의견') ? '## 종합 의견' : h);
      if (h.indexOf('종합 의견') >= 0) {
        L.push('자료 기준으로 판단 근거를 정리하였으며, 가격·일정의 최종 확정은 추가 실사와 매도인 협의를 전제로 합니다.');
      } else {
        L.push('확인 필요 — 이 장의 헤드라인 1문장과 근거 불릿 3개를 채워 주세요.');
        if (uniq.length) {
          for (var k = 0; k < 3 && uniq.length; k++) {
            var pick = uniq.splice(0, 1)[0];
            L.push('- 확인된 수치: ' + pick);
          }
        }
      }
    });
    if (mats.items.length) {
      L.push('');
      L.push('## 부록 — 입력 자료 요약');
      mats.items.forEach(function (it) {
        L.push('- ' + it.label + ' · ' + nfmt(it.text.length) + '자');
      });
    }
    L.push('');
    L.push('*Source: VDR 딜룸 자료 · 업로드 자료 · 딜브릿지 (DealBridge) 문서작성');
    return L.join('\n');
  }

  /* ───────────────────────────── 출력물 만들기 ───────────────────────────── */
  function mdToHtml(md) {
    if (window.NAI_AI_INLINE && window.NAI_AI_INLINE.mdToHtml) return window.NAI_AI_INLINE.mdToHtml(md);
    return '<pre>' + esc(md) + '</pre>';
  }

  /* 🔎 수치 검증 — 초안의 숫자 중 입력 자료에서 확인되지 않는 것을 골라냅니다.
     (제이 님은 숫자마다 출처를 캐는 방식이라, 화면에서 바로 짚어 줄 수 있게 했습니다) */
  function auditNumbers(text) {
    var mats = packedMaterials().items.map(function (x) { return x.text; }).join('\n').replace(/,/g, '');
    var body = String(text || '').replace(/,/g, '');
    var rx = /(\d+(?:\.\d+)?)\s*(억원|억|조원|만원|원\/평|㎡|평|MW|kV|%|개월|년|실|층|명)/g;
    var seen = {}, out = [], m, guard = 0;
    var thisYear = String(new Date().getFullYear());
    while ((m = rx.exec(body)) && guard < 400) {
      guard++;
      var num = m[1], unit = m[2], key = num + '|' + unit;
      if (seen[key]) continue;
      seen[key] = 1;
      if (unit === '년' && num === thisYear) continue;          /* 작성 기준일 연도는 제외 */
      if (mats.indexOf(num) >= 0) continue;
      out.push(num + unit);
    }
    return out;
  }

  /* 🔎 고유명사 확인 — 자료에 없는 회사·기관명을 골라 냅니다(수치 검증과 별도). */
  function auditNames(text) {
    var mats = packedMaterials().items.map(function (x) { return x.text; }).join('\n');
    var rx = /([가-힣]{2,8}(?:자산운용|투자운용|리츠|운용|증권|은행|화재|생명|건설|그룹|법무법인|회계법인))/g;
    var seen = {}, out = [], m, guard = 0;
    while ((m = rx.exec(String(text || ''))) && guard < 200) {
      guard++;
      var nm = m[1];
      if (seen[nm]) continue;
      seen[nm] = 1;
      if (mats.indexOf(nm) >= 0) continue;
      out.push(nm);
    }
    return out;
  }

  function docTitle() {
    var s = st(S.roomId);
    if (!s.result) return '초안';
    var first = String(s.result.text || '').split('\n').filter(function (l) { return /^#\s+/.test(l); })[0];
    if (first) return txt(first.replace(/^#\s+/, ''));
    var room = currentRoom();
    return (room && (room.asset_name || room.name) || '문서') + ' ' + typeOf(s.result.type).label;
  }

  function paperHtml() {
    var s = st(S.roomId);
    if (!s.result) return '';
    var t = typeOf(s.result.type);
    var room = currentRoom();
    var bodyMd = String(s.result.text || '').replace(/^#\s+.*\n/, '');   /* 종이 머리말과 중복되는 제목 줄 제거 */
    var body = mdToHtml(bodyMd);
    var foot = [];
    foot.push('<span>딜브릿지 (DealBridge) · ' + esc(t.label) + ' 초안</span>');
    foot.push('<span>' + esc(fmtDT(s.result.at)) + ' · ' + esc(s.result.model || 'AI') + '</span>');
    return '<div class="dsc-paper" id="dscPaper">' +
      '<div class="dsc-doc-head">' +
      '<div class="dsc-doc-brand">DEALBRIDGE · DOCUMENT STUDIO</div>' +
      '<h1>' + esc(docTitle()) + '</h1>' +
      '<div class="dsc-doc-sub">' + esc(t.label) + ' · ' + esc(room ? (room.asset_name || room.name) : '') + ' · ' + esc(todayStr()) + '</div>' +
      '</div>' + body +
      '<div class="dsc-doc-foot">' + foot.join('') + '</div></div>';
  }

  function standaloneHtml() {
    var s = st(S.roomId);
    var css = [
      'body{font-family:"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;color:#1b2735;line-height:1.78;font-size:14px;margin:0;background:#fff}',
      '.wrap{max-width:820px;margin:0 auto;padding:48px 44px 60px}',
      'h1{font-size:22px;color:#0b2a4a;border-bottom:2.5px solid #0b2a4a;padding-bottom:10px;margin:0 0 14px}',
      'h2{font-size:16px;color:#0b2a4a;border-bottom:1px solid #dbe4ef;padding-bottom:4px;margin:26px 0 8px}',
      'h3{font-size:14px;color:#123a63;margin:16px 0 6px}',
      'table{width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:12.5px}',
      'th{background:#0b2a4a;color:#fff;padding:6px 8px;text-align:left}',
      'td{border-bottom:1px solid #e6ecf4;padding:5px 8px;vertical-align:top}',
      'blockquote{margin:8px 0;padding:7px 12px;border-left:3px solid #b9cfe8;background:#f7fafd;color:#3c4b5f}',
      '.sub{color:#5b6b80;font-size:12px;margin-bottom:18px}',
      '.foot{margin-top:28px;padding-top:10px;border-top:1px solid #e4ebf3;font-size:11px;color:#7d8da1}',
      '@media print{body{margin:0}.wrap{padding:0 8mm}}'
    ].join('\n');
    return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(docTitle()) + '</title><style>' + css + '</style></head>' +
      '<body><div class="wrap">' + mdToHtml(s.result.text) +
      '<div class="foot">딜브릿지 (DealBridge) · ' + esc(typeOf(s.result.type).label) + ' 초안 · ' + esc(fmtDT(s.result.at)) + '</div>' +
      '</div></body></html>';
  }

  function printDoc() {
    var w = window.open('', '_blank');
    if (!w) { toast('팝업이 차단되었습니다 — 팝업을 허용하고 다시 눌러 주세요.', true); return; }
    w.document.open();
    w.document.write(standaloneHtml().replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print();},250);}<\/script></body>'));
    w.document.close();
  }

  function saveToVdr() {
    var s = st(S.roomId);
    if (!s.result) { toast('저장할 초안이 없습니다.', true); return; }
    if (!isAdmin()) {
      S.err = { code: 'readonly', message: 'VDR 룸 저장은 관리자 계정에서만 됩니다. 관리자 접속코드로 다시 로그인하거나, 아래 MD·HTML·PDF로 내려받아 주세요.' };
      paint();
      return;
    }
    var room = currentRoom();
    var t = typeOf(s.result.type);
    var doc = {
      id: s.result.savedId || ('vd-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36)),
      room_id: S.roomId,
      kind: OUT_KIND + s.result.type,
      label: '✍️ ' + t.label + ' 초안 · ' + fmtDT(s.result.at).slice(5),
      rows: [['MARKDOWN', s.result.text]],
      note: '문서작성 AI 초안 · ' + (s.result.model || 'AI') + ' · 근거 ' + (s.result.sources || 0) + '건 + 파일 ' + (s.result.files || 0) + '건 · ' + fmtDT(s.result.at),
      updated_at: new Date().toISOString()
    };
    S.stat = 'VDR 룸에 저장 중…'; S.statKind = 'busy'; paint();
    var mode = (window.NAI_VDR && window.NAI_VDR.state && window.NAI_VDR.state.mode) || 'server';
    var p;
    if (mode === 'local') {
      p = new Promise(function (resolve) {
        try {
          var db = JSON.parse(localStorage.getItem(VDR_LS) || '{}') || {};
          db.docs = db.docs || [];
          var i = -1;
          db.docs.forEach(function (d, k) { if (d.id === doc.id) i = k; });
          doc.rows = doc.rows; doc.text = s.result.text;
          if (i >= 0) db.docs[i] = doc; else db.docs.push(doc);
          localStorage.setItem(VDR_LS, JSON.stringify(db));
          resolve({ ok: true, local: true, id: doc.id });
        } catch (e) { resolve({ ok: false, error: String(e) }); }
      });
    } else {
      p = apiPost({ action: 'vdr_doc_save', doc: doc });
    }
    p.then(function (j) {
      if (!j || !j.ok) {
        S.stat = '저장 실패';
        S.statKind = 'err';
        S.err = { code: (j && (j.error || j.code)) || 'error', message: 'VDR 저장이 거부되었습니다(' + ((j && (j.error || j.code)) || '') + '). 관리자 권한 여부를 확인해 주세요.' };
        paint();
        return;
      }
      s.result.savedId = (j && j.id) || doc.id;
      mergeDocLocal(doc);
      S.stat = 'VDR 룸에 저장했습니다 — ' + doc.label;
      S.statKind = '';
      paint();
      toast('VDR 룸 산출물로 저장했습니다.');
    }).catch(function (e) {
      S.stat = '저장 실패'; S.statKind = 'err';
      S.err = { code: (e && e.code) || 'network', message: (e && e.message) || '저장하지 못했습니다.' };
      paint();
    });
  }

  function mergeDocLocal(doc) {
    var stt = window.NAI_VDR && window.NAI_VDR.state;
    if (!stt) return;
    stt.docsByRoom = stt.docsByRoom || {};
    var list = (stt.docsByRoom[doc.room_id] || []).slice();
    var hit = false;
    for (var i = 0; i < list.length; i++) if (list[i].id === doc.id) { list[i] = Object.assign({}, list[i], doc); hit = true; break; }
    if (!hit) list.push(Object.assign({ rows: doc.rows }, doc));
    stt.docsByRoom[doc.room_id] = list;
  }

  function deleteSaved(id) {
    if (!isAdmin()) { toast('산출물 삭제는 관리자만 가능합니다.', true); return; }
    if (!window.confirm('이 초안을 VDR 룸에서 삭제할까요? (되돌릴 수 없습니다)')) return;
    var mode = (window.NAI_VDR && window.NAI_VDR.state && window.NAI_VDR.state.mode) || 'server';
    var p = (mode === 'local')
      ? new Promise(function (resolve) {
        try {
          var db = JSON.parse(localStorage.getItem(VDR_LS) || '{}') || {};
          db.docs = (db.docs || []).filter(function (d) { return d.id !== id; });
          localStorage.setItem(VDR_LS, JSON.stringify(db));
          resolve({ ok: true });
        } catch (e) { resolve({ ok: false }); }
      })
      : apiPost({ action: 'vdr_doc_delete', id: id });
    p.then(function (j) {
      if (!j || !j.ok) { toast('삭제하지 못했습니다: ' + ((j && (j.error || j.code)) || ''), true); return; }
      var stt = window.NAI_VDR && window.NAI_VDR.state;
      if (stt && stt.docsByRoom[S.roomId]) {
        stt.docsByRoom[S.roomId] = stt.docsByRoom[S.roomId].filter(function (d) { return d.id !== id; });
      }
      var s = st(S.roomId);
      if (s.result && s.result.savedId === id) s.result.savedId = '';
      paint();
      toast('삭제했습니다.');
    }).catch(function () { toast('삭제하지 못했습니다(네트워크).', true); });
  }

  function savedDocs() {
    var stt = window.NAI_VDR && window.NAI_VDR.state;
    if (!stt) return [];
    return (stt.docsByRoom[S.roomId] || []).filter(function (d) {
      return String(d.kind || '').indexOf(OUT_KIND) === 0;
    }).sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
  }

  function openSaved(id) {
    var d = savedDocs().filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    var rows = d.rows || [];
    var body = '';
    rows.forEach(function (r) { if (r && String(r[0]).toUpperCase() === 'MARKDOWN') body = String(r[1] || ''); });
    if (!body && rows.length) body = rows.map(function (r) { return r.join(' | '); }).join('\n');
    var kind = String(d.kind || '').replace(OUT_KIND, '');
    var s = st(S.roomId);
    s.result = { text: body, type: (typeOf(kind).k === kind ? kind : 'FREE'), at: d.updated_at || d.updated_at, model: '저장본', savedId: d.id, mode: 'saved' };
    s.view = 'preview';
    paint();
    var el = $('#dscOut');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ───────────────────────────── 화면 ───────────────────────────── */
  function sourceRowsHtml() {
    var s = st(S.roomId);
    var all = sources();
    if (!all.length) {
      return '<li class="empty">VDR 룸에 등록된 자료가 없습니다 — 파일을 올리거나 아래에 붙여넣어 주세요.</li>';
    }
    return all.map(function (x) {
      var on = (!s.srcSel || s.srcSel[x.id] === undefined) ? true : !!s.srcSel[x.id];
      return '<li><label><input type="checkbox" data-dsc-src="' + esc(x.id) + '"' + (on ? ' checked' : '') + '>' +
        '<span>' + x.icon + ' ' + esc(x.label) + '</span></label>' +
        '<span class="dsc-src-meta">' + esc(x.note || nfmt(x.text.length) + '자') + '</span></li>';
    }).join('');
  }

  function filesHtml() {
    var s = st(S.roomId);
    if (!s.files.length) return '';
    return '<ul class="dsc-files">' + s.files.map(function (f, i) {
      return '<li' + (f.ok ? '' : ' class="warn"') + '>' +
        '<span class="dsc-f-ico">' + fileIcon(f.ext) + '</span>' +
        '<span class="dsc-f-name" title="' + esc(f.name) + '">' + esc(f.name) + '</span>' +
        '<span class="dsc-f-meta">' + (f.ok ? nfmt(f.chars) + '자' : (esc(f.warn || '읽지 못함'))) + '</span>' +
        '<button type="button" class="dsc-btn sm" data-dsc="file-del" data-i="' + i + '" aria-label="제거">×</button></li>';
    }).join('') + '</ul>';
  }

  function budgetHtml() {
    var mats = packedMaterials();
    var pct = Math.min(100, Math.round(mats.total / MAX_MATERIAL * 100));
    var over = mats.total > MAX_MATERIAL;
    return '<div class="dsc-budget' + (over ? ' over' : '') + '">' +
      '<span>근거 분량 <b>' + nfmt(mats.total) + '</b>자 / 한도 ' + nfmt(MAX_MATERIAL) + '자' + (over ? ' — 넘는 부분은 균등 축소됩니다' : '') + '</span>' +
      '<span class="dsc-bar"><i style="width:' + Math.max(3, pct) + '%"></i></span>' +
      '<span>' + mats.items.length + '건</span></div>';
  }

  function typeButtons() {
    var s = st(S.roomId);
    return '<div class="dsc-seg">' + TYPES.map(function (t) {
      return '<button type="button" data-dsc="type" data-v="' + t.k + '"' + (s.type === t.k ? ' class="on"' : '') + '>' +
        t.icon + ' ' + esc(t.label) + '<small>' + esc(t.sub) + '</small></button>';
    }).join('') + '</div>';
  }

  /* ─────────────────────────── 🤖 AI 모델 선택 ─────────────────────────── */
  /* 서버 ai_status 응답으로 고른 모델의 준비 상태를 표시합니다.
     · sup.text.{gemini|openai|anthropic} = 키 등록 여부(boolean)
     · 키 자체(openai)가 응답에 없으면 = ChatGPT 분기가 없는 구서버(v18 이전) → '재배포 필요' */
  /* 🔑 외부 사용자 키(각자 키·각자 결제) — 서버가 AI_ALLOW_USER_KEYS='on' 으로 열었을 때만 화면에 나옵니다.
     키 값은 이 파일의 상태·화면·브라우저 저장소에 남기지 않습니다(S.post 로만 보내고, 응답은 끝 4자리). */
  function ukState() {
    return (S.aiSup && S.aiSup.userkeys && S.aiSup.userkeys.open) ? S.aiSup.userkeys : null;
  }
  function myKey(k) {
    var uk = ukState();
    var m = uk && uk.mine && uk.mine[k];
    return (m && m.set) ? m : { set: false };
  }
  function ownMode() {
    return !!(ukState() && st(S.roomId).keyMode === 'own');
  }
  function useOf(k) {
    var sup = S.aiSup;
    if (sup && sup.use && sup.use[k]) return sup.use[k];
    if (sup && sup.text && Object.prototype.hasOwnProperty.call(sup.text, k)) return { ok: !!sup.text[k], via: sup.text[k] ? 'server' : 'none' };
    return { ok: true, via: 'unknown' };
  }

  function modelState(k) {
    var sup = S.aiSup;
    if (!sup) return { tag: '', cls: '' };
    if (ownMode()) {
      var mk = myKey(k);
      return mk.set ? { tag: '내 키 ••••' + mk.last4, cls: '' } : { tag: '키 등록 필요', cls: ' off' };
    }
    if (sup.use) {
      var u = useOf(k);
      return u.ok ? { tag: '', cls: '' } : { tag: '키 없음', cls: ' off' };
    }
    /* 구서버(2026-12-02 v21) — openai 필드가 아예 없으면 '재배포 필요' */
    if (sup.text) {
      if (Object.prototype.hasOwnProperty.call(sup.text, k)) {
        return sup.text[k] ? { tag: '', cls: '' } : { tag: '키 없음', cls: ' off' };
      }
      return { tag: '재배포 필요', cls: ' need' };
    }
    return { tag: '', cls: '' };
  }

  function keyModeRow(s) {
    var own = s.keyMode === 'own';
    return '<div class="dsc-seg dsc-keymode">' +
      '<button type="button" data-dsc="keymode" data-v="free"' + (!own ? ' class="on"' : '') + '>🆓 무료(Gemini)<small>키 등록 없이 · Gemini 무료 등급</small></button>' +
      '<button type="button" data-dsc="keymode" data-v="own"' + (own ? ' class="on"' : '') + '>🔑 내 키로 사용<small>내 회사 키 · 요금은 키 소유자 부담</small></button>' +
      '</div>';
  }

  function keyPlaceholder(k) {
    if (k === 'openai') return 'sk-… (OpenAI Platform 키)';
    if (k === 'anthropic') return 'sk-ant-… (Anthropic Console 키)';
    return 'AIza… (Google AI Studio 키)';
  }

  function keyPanelHtml(s) {
    var m = modelOf(s.provider);
    var mk = myKey(s.provider);
    var h = '<div class="dsc-key">';
    h += '<div class="dsc-key-h">🔑 <b>' + esc(m.t) + ' 키</b> ' +
      (mk.set ? '<span class="on">등록됨 · 끝 4자리 ••••' + esc(mk.last4) + '</span>' : '<span>아직 등록되지 않았습니다</span>') +
      '<small>위에서 고른 모델의 키를 등록합니다.</small></div>';
    h += '<div class="dsc-key-row">' +
      '<input type="password" id="dscKeyInput" autocomplete="new-password" spellcheck="false" placeholder="' + esc(keyPlaceholder(s.provider)) + '">' +
      '<button type="button" class="dsc-btn sm go" data-dsc="key-save"' + (S.keyBusy ? ' disabled' : '') + '>' + (S.keyBusy ? '확인 중…' : '저장·확인') + '</button>' +
      (mk.set ? '<button type="button" class="dsc-btn sm" data-dsc="key-del">삭제</button>' : '') + '</div>';
    h += '<p class="dsc-key-note">키는 이 화면·로그·브라우저 저장소에 남기지 않고 서버에만 저장합니다(저장 뒤 끝 4자리만 표시). ' +
      '사용량·요금은 키를 발급한 회사에 청구되고, 다른 사람 작업에는 쓰이지 않습니다.</p>';
    if (S.keyMsg) h += '<p class="dsc-key-msg' + (S.keyErr ? ' err' : '') + '">' + esc(S.keyMsg) + '</p>';
    return h + '</div>';
  }

  function providerButtons() {
    var s = st(S.roomId);
    var uk = ukState();
    var h = '<div class="dsc-model"><h5>🤖 AI 모델 <small>— 쓸 모델을 고르십시오(기본 Gemini)</small></h5>';
    if (uk) h += keyModeRow(s);
    h += '<div class="dsc-seg">' + MODELS.map(function (m) {
      var stt = modelState(m.k);
      var cls = (s.provider === m.k ? 'on' : '') + (stt.cls || '');
      return '<button type="button" data-dsc="provider" data-v="' + m.k + '"' + (cls ? ' class="' + cls.trim() + '"' : '') + '>' +
        esc(m.t) + '<small>' + esc(m.by + (stt.tag ? ' · ' + stt.tag : '')) + '</small></button>';
    }).join('') + '</div>' +
      '<p class="dsc-note" id="dscModelNote">' + modelNoteHtml() + '</p>' +
      (uk && s.keyMode === 'own' ? keyPanelHtml(s) : '') + '</div>';
    return h;
  }

  function modelNoteHtml() {
    var s = st(S.roomId);
    var m = modelOf(s.provider);
    var sup = S.aiSup;
    if (!sup) return '선택: <b>' + esc(m.t) + '</b> · 서버에 쓸 수 있는 모델을 확인하는 중…';
    if (sup.ok === false) return '선택: <b>' + esc(m.t) + '</b> · 서버 모델 상태를 확인하지 못했습니다 — 생성은 그대로 시도합니다.';
    if (ownMode()) {
      var mk = myKey(m.k);
      if (!mk.set) {
        return '선택: <b>' + esc(m.t) + '</b> — 내 키(끝 4자리 ••••) 가 등록되지 않았습니다. 아래에 ' + esc(m.t) +
          ' 키를 등록하면 바로 생성됩니다. 무료로 쓰려면 <b>무료(Gemini)</b> 를 고르십시오.';
      }
      return '선택: <b>' + esc(m.t) + '</b> · 내 키(••••' + esc(mk.last4) + ') 로 생성합니다 — 사용량·요금은 키 소유자에게 청구됩니다.';
    }
    var stt = modelState(m.k);
    if (stt.cls === ' need') {
      return '선택: <b>' + esc(m.t) + '</b> — 지금 서버에는 ChatGPT 분기가 없습니다. Apps Script 재배포 후 동작하며, 그 전에는 Gemini로 생성하십시오.';
    }
    if (stt.cls === ' off') {
      return ukState()
        ? '선택: <b>' + esc(m.t) + '</b> — 무료로는 Gemini만 쓸 수 있습니다. ' + esc(m.t) + ' 는 <b>내 키로 사용</b> 에서 키를 등록해야 합니다.'
        : '선택: <b>' + esc(m.t) + '</b> — 서버에 <code>' + esc(m.key) + '</code> 가 등록되지 않았습니다. ' +
          '관리자가 스크립트 속성에 키를 넣고 재배포하면 켜지며, 지금은 Gemini로 생성하십시오.';
    }
    var used = (sup.model && sup.model[m.k]) || m.model;
    if (m.k === 'gemini') return '선택: <b>' + esc(m.t) + '</b> · ' + esc(used) + ' — Gemini 무료 등급(서버 키)으로 생성합니다.';
    return '선택: <b>' + esc(m.t) + '</b> · ' + esc(used) + ' — 서버 스크립트 속성 ' + esc(m.key) + ' 사용(키는 서버에만 있음).';
  }

  function refreshModelNote() {
    var el = $('#dscModelNote');
    if (el) el.innerHTML = modelNoteHtml();
  }

  /* ── 🔑 내 키 등록·삭제 — 키 값은 상태에 담지 않고 요청 직후 버립니다 ── */
  function saveMyKey() {
    if (S.keyBusy) return;
    var s = st(S.roomId);
    var inp = $('#dscKeyInput');
    var key = inp ? String(inp.value || '').trim() : '';
    if (!key) { S.keyMsg = '키를 입력해 주세요.'; S.keyErr = true; paint(); return; }
    S.keyBusy = true; S.keyErr = false; S.keyMsg = '키를 확인하는 중…';
    paint();
    apiPost({ action: 'ai_key_save', provider: s.provider, key: key }).then(function (j) {
      S.keyBusy = false;
      var box = $('#dscKeyInput');
      if (box) box.value = '';                      /* 화면에는 남기지 않음 */
      if (!j || !j.ok) {
        S.keyErr = true;
        S.keyMsg = (j && j.message) || '키를 저장하지 못했습니다.';
        paint(); return;
      }
      if (S.aiSup) { S.aiSup.userkeys = { open: true, mine: j.mine }; }
      S.keyErr = !!j.warning;
      S.keyMsg = j.verified
        ? ('등록·확인 완료 — 끝 4자리 ••••' + (j.last4 || '') + ' 로 생성합니다.')
        : ('저장했습니다 — 확인 호출은 실패했습니다. ' + (j.warning || ''));
      paint();
      if (!j.warning) toast('내 키를 등록했습니다.');
    }).catch(function (e) {
      S.keyBusy = false; S.keyErr = true;
      S.keyMsg = (e && e.message) || '서버에 닿지 못했습니다.';
      paint();
    });
  }

  function deleteMyKey() {
    var s = st(S.roomId);
    var m = modelOf(s.provider);
    if (window.confirm && !window.confirm(m.t + ' 키를 삭제할까요? 삭제하면 바로 그 키로 호출되지 않습니다.')) return;
    S.keyErr = false; S.keyMsg = '삭제 중…';
    paint();
    apiPost({ action: 'ai_key_delete', provider: s.provider }).then(function (j) {
      if (!j || !j.ok) {
        S.keyErr = true; S.keyMsg = (j && j.message) || '삭제하지 못했습니다.';
        paint(); return;
      }
      if (S.aiSup) S.aiSup.userkeys = S.aiSup.userkeys || { open: true, mine: {} };
      if (S.aiSup && j.mine) S.aiSup.userkeys.mine = j.mine;
      S.keyMsg = '삭제했습니다 — 이제 이 모델은 위의 키로 호출하지 않습니다.';
      paint();
    }).catch(function (e) {
      S.keyErr = true; S.keyMsg = (e && e.message) || '삭제하지 못했습니다.';
      paint();
    });
  }

  /** 서버 AI 준비 상태(키 등록 여부) — 한 번만 묻고, 모델 선택 UI 에만 씁니다. */
  function loadAiStatus(force) {
    if (S.aiSup && S.aiSup.ok && !force) return;
    if (!force && S.aiSupTried && (Date.now() - (S.aiSupAt || 0)) < 60000) return;
    S.aiSupTried = true; S.aiSupAt = Date.now();
    apiPost({ action: 'ai_status' }).then(function (j) {
      if (j && j.ok) S.aiSup = j;
      else S.aiSup = { ok: false, text: null };
      refreshModelNote();
      /* 사용자가 이미 입력 중이면 화면을 다시 그리지 않고 모델 안내만 갱신 */
      var ae = document.activeElement;
      var typing = ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT');
      if (!typing && !S.busy) paint();
    }).catch(function () {
      S.aiSup = { ok: false, text: null };
      refreshModelNote();
    });
  }

  function presetButtons() {
    var s = st(S.roomId);
    var list = PRESETS[s.type] || [];
    if (!list.length) return '';
    return '<div class="dsc-presets">' + list.map(function (p, i) {
      return '<button type="button" data-dsc="preset" data-i="' + i + '">' + esc(p.t) + '</button>';
    }).join('') + '</div>';
  }

  function resultHtml() {
    var s = st(S.roomId);
    if (!s.result) {
      return '<div class="dsc-empty-result">아직 결과물이 없습니다.<br>' +
        '왼쪽에서 자료를 고르고, 오른쪽에 작업지시를 적은 뒤 <b>✍️ 초안 생성</b>을 누르면 이 자리에 문서가 나옵니다.</div>';
    }
    var t = typeOf(s.result.type);
    var tools = [
      '<button type="button" class="dsc-btn sm' + (S.demo ? ' on' : '') + '" data-dsc="demo" title="시연·검증용 표시를 켜고 끕니다">🧪 시연 표시 ' + (S.demo ? 'ON' : 'OFF') + '</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="view" data-v="' + (s.view === 'edit' ? 'preview' : 'edit') + '">' + (s.view === 'edit' ? '👁 미리보기' : '✏️ 편집') + '</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="save">💾 VDR 저장' + (s.result.savedId ? ' ✓' : '') + '</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="dl-md">MD</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="dl-html">HTML</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="dl-doc">Word</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="print">PDF·인쇄</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="copy">복사</button>',
      '<button type="button" class="dsc-btn sm" data-dsc="continue">➕ 이어쓰기</button>'
    ].join('');
    var body = (s.view === 'edit')
      ? '<div class="dsc-edit"><textarea id="dscEdit" spellcheck="false">' + esc(s.result.text) + '</textarea>' +
        '<p class="dsc-note">마크다운으로 직접 고칠 수 있습니다. 고친 뒤 <b>미리보기</b>로 확인하고 저장하십시오.</p></div>'
      : '<div class="dsc-paper-wrap">' + paperHtml() + '</div>';
    var audit = auditNumbers(s.result.text);
    var names = auditNames(s.result.text);
    var auditHtml = (audit.length || names.length)
      ? '<div class="dsc-audit warn">🔎 <b>자료 대조 — 입력 자료에서 확인되지 않는 ' +
        (audit.length ? '수치 ' + audit.length + '개' : '') +
        (audit.length && names.length ? ' · ' : '') +
        (names.length ? '고유명사 ' + names.length + '개' : '') + '</b>' +
        '<span>자료에 없는 값일 수 있습니다. 제출 전 원문과 대조하거나 본문에서 지우십시오.</span>' +
        '<span class="dsc-audit-chips">' +
        audit.slice(0, 10).map(function (x) { return '<i>' + esc(x) + '</i>'; }).join('') +
        (audit.length > 10 ? '<i>+' + (audit.length - 10) + '</i>' : '') +
        names.slice(0, 6).map(function (x) { return '<i class="nm">' + esc(x) + '</i>'; }).join('') +
        '</span></div>'
      : '<div class="dsc-audit ok">🔎 <b>자료 대조 통과</b><span>초안의 수치·고유명사가 입력 자료에서 확인되었습니다.</span></div>';
    return '<div class="dsc-out-head">' +
      '<h4>' + t.icon + ' ' + esc(t.label) + ' 초안</h4>' +
      (S.demo ? '<span class="dsc-demo" title="시연·검증용 초안입니다 — 실제 고객 자료가 아닙니다">🧪 시연·검증용 · 실제 고객 자료 아님</span>' : '') +
      '<span class="dsc-out-meta">' + esc(fmtDT(s.result.at)) + ' · ' +
      (s.result.provider ? esc(modelOf(s.result.provider).t) + ' · ' : '') + esc(s.result.model || 'AI') +
      (s.result.keySource === 'own' ? ' · 🔑 내 키' : '') +
      ' · ' + nfmt(s.result.text.length) + '자' + (s.result.savedId ? ' · VDR 저장됨' : '') + '</span>' +
      '<span class="dsc-tools">' + tools + '</span></div>' +
      (s.result.warn ? '<div class="dsc-audit warn">⚠️ <b>' + esc(s.result.warn) + '</b></div>' : '') + auditHtml + body;
  }

  function failHtml() {
    if (!S.err) return '';
    var s = st(S.roomId);
    var code = S.err.code || '';
    var guide = S.err.need_own_key
      ? 'AI 모델에서 "내 키로 사용" 을 골라 그 모델의 키를 등록하거나, 무료(Gemini)로 바꾸세요.'
      : ({
      no_api_key: '고른 모델의 키가 서버에 없습니다(관리자: Apps Script 스크립트 속성). Gemini로 바꾸면 바로 생성됩니다.',
      server_old: 'Apps Script 재배포 후 ChatGPT 선택이 동작합니다. 지금은 Gemini로 생성해 주세요.',
      forbidden: '이 계정에는 AI 호출 권한이 없습니다.',
      quota_exceeded: '오늘 AI 호출 한도를 다 썼습니다. 내일 다시 시도하세요.',
      readonly: '',
      network: '서버에 닿지 못했습니다. 네트워크를 확인하세요.'
    }[code] || '');
    var title = (code === 'readonly')
      ? '💾 VDR 저장만 할 수 없습니다 (관리자 전용)'
      : '⚠️ 초안을 만들지 못했습니다' + (code ? ' (' + esc(code) + ')' : '');
    return '<div class="dsc-fail"><b>' + title + '</b>' +
      '<p>' + esc(S.err.message || '') + (guide ? '<br>' + esc(guide) : '') + '</p>' +
      '<div class="dsc-fail-acts">' +
      (code === 'readonly'
        ? '<button type="button" class="dsc-btn" data-dsc="dl-md">MD로 내려받기</button><button type="button" class="dsc-btn" data-dsc="print">PDF·인쇄</button>'
        : '<button type="button" class="dsc-btn" data-dsc="copy-prompt">프롬프트 복사</button>' +
          '<button type="button" class="dsc-btn" data-dsc="ext-gemini">Gemini 새 창</button>' +
          '<button type="button" class="dsc-btn" data-dsc="ext-chatgpt">ChatGPT 새 창</button>' +
          '<button type="button" class="dsc-btn" data-dsc="ext-claude">Claude 새 창</button>' +
          '<button type="button" class="dsc-btn" data-dsc="skeleton">자료로 골격 만들기</button>' +
          '<button type="button" class="dsc-btn" data-dsc="retry">다시 시도</button>') +
      '</div></div>';
  }

  function promptPreviewHtml() {
    var pr;
    try { pr = buildPrompt(st(S.roomId).type, null); } catch (e) { pr = ''; }
    return '<details class="dsc-pv"><summary>📋 실제 전송 프롬프트 보기 — ' + nfmt(pr.length) + '자 ' +
      '(시스템 프롬프트: 문체·수치·사실 규칙 ' + nfmt(STYLE_SYS.length) + '자)</summary>' +
      '<pre class="dsc-pv-pre">' + esc(pr) + '</pre>' +
      '<div class="dsc-pv-tools"><button type="button" class="dsc-btn sm" data-dsc="copy-prompt">프롬프트 복사</button>' +
      '<span class="dsc-note">이 프롬프트가 서버 AI(ai_analyze)로 전송됩니다. 여기 보이는 것과 같은 내용이 AI에 들어갑니다.</span></div></details>';
  }

  function savedHtml() {
    var list = savedDocs();
    return '<div class="dsc-saved" id="dscSaved"><div class="dsc-saved-head">💾 VDR 룸 산출물' +
      '<small>' + (list.length ? list.length + '건' : '없음') + '</small></div>' +
      (list.length ? '<ul>' + list.map(function (d) {
        return '<li><span class="dsc-paper-ico">📄</span><span class="dsc-sv-t"><b>' + esc(d.label || d.kind) + '</b>' +
          '<span>' + esc(fmtDT(d.updated_at)) + ' · ' + esc(d.note || '') + '</span></span>' +
          '<button type="button" class="dsc-btn sm" data-dsc="saved-open" data-id="' + esc(d.id) + '">열기</button>' +
          (isAdmin() ? '<button type="button" class="dsc-btn sm danger" data-dsc="saved-del" data-id="' + esc(d.id) + '">삭제</button>' : '') +
          '</li>';
      }).join('') + '</ul>' : '<div class="dsc-empty">저장한 초안이 없습니다. 결과물에서 <b>VDR 저장</b>을 누르면 여기 쌓입니다.</div>') +
      '</div>';
  }

  function bodyHtml() {
    var s = st(S.roomId);
    var room = currentRoom();
    var h = '';
    h += '<div class="dsc-head"><h3>✍️ 문서작성 — 자료 → 작업지시 → 제안서·검토보고서·IM 초안</h3>' +
      '<p>' + esc(room ? (room.asset_name || room.name) : '딜룸') + ' 룸의 자료와 업로드 파일을 근거로, AI가 실무 문체(헤드라인 1문장 → 근거 불릿 → 결론)의 초안을 이 창에서 바로 만듭니다. 결과물은 VDR 룸 산출물로 저장하거나 MD·HTML·Word·PDF로 내려받습니다.</p>' +
      '<div class="dsc-mail"><span class="dsc-mail-ico">📧</span><b>연동 메일</b>' +
      '<code id="dscMail" title="복사 버튼으로 실제 주소를 가져갈 수 있습니다">' + esc(maskMail(MAIL_ADDR)) + '</code>' +
      '<button type="button" class="dsc-btn sm" data-dsc="copy-mail">복사</button>' +
      '<span class="dsc-mail-how">이 주소로 <em>참고자료를 첨부</em>하고 본문에 <em>작업지시(프롬프트)</em>를 보내면, 접수 감시 작업이 자료를 읽어 초안을 만들어 <em>회신</em>하고 <em>VDR 룸 산출물</em>에 등록합니다. (제목 예: <code>[제안서] OO빌딩 매각</code>)</span></div></div>';

    h += '<div class="dsc-grid">';
    /* 1. 자료 */
    h += '<section class="dsc-card"><h4><span class="dsc-n">1</span>자료 (근거)<small>파일 또는 VDR 룸 자료</small></h4>' +
      '<div class="dsc-drop" id="dscDrop">파일을 이 영역에 끌어놓거나 <button type="button" class="dsc-btn sm" data-dsc="pick">파일 선택</button>' +
      '<span class="dsc-exts">PDF · DOCX · PPTX · XLSX/XLS · TXT · MD · CSV — 파일 안의 텍스트를 이 브라우저에서 읽습니다</span></div>' +
      '<input type="file" id="dscFile" multiple accept=".pdf,.docx,.pptx,.xlsx,.xls,.txt,.md,.markdown,.csv,.json" style="display:none">' +
      filesHtml() +
      '<div class="dsc-src"><h5>VDR 룸 자료</h5><ul>' + sourceRowsHtml() + '</ul></div>' +
      '<div class="dsc-paste"><span style="cursor:pointer;color:#1d4f8f;font-weight:600;font-size:11.5px" data-dsc="paste-toggle">' +
      (s.openPaste ? '▾' : '▸') + ' 직접 붙여넣기' + (s.paste ? ' (' + nfmt(s.paste.length) + '자 입력됨)' : '') + '</span>' +
      (s.openPaste ? '<textarea id="dscPaste" class="dsc-paste-ta" style="width:100%;min-height:90px;margin-top:6px;border:1px solid #cfdae7;border-radius:7px;padding:6px 8px;font-size:12px;line-height:1.5" placeholder="메일 본문, 통화 메모, 표를 그대로 붙여넣으세요.">' + esc(s.paste) + '</textarea>' : '') +
      '</div>' + budgetHtml() + '</section>';

    /* 2. 작업지시 */
    h += '<section class="dsc-card"><h4><span class="dsc-n">2</span>작업지시<small>유형 · 모델 · 관점 · 프롬프트</small></h4>' +
      typeButtons() +
      providerButtons() +
      '<div class="dsc-row2">' +
      '<label class="dsc-field"><span>문서 관점</span><select data-dsc="persp">' +
      PERSP.map(function (p) { return '<option value="' + p.k + '"' + (s.persp === p.k ? ' selected' : '') + '>' + esc(p.t) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="dsc-field"><span>분량</span><select data-dsc="len">' +
      LENS.map(function (l) { return '<option value="' + l.k + '"' + (s.len === l.k ? ' selected' : '') + '>' + esc(l.t) + '</option>'; }).join('') +
      '</select></label></div>' +
      '<label class="dsc-field"><span>대상·목적 (제목에 쓰입니다)</span>' +
      '<input type="text" data-dsc="subject" value="' + esc(s.subject) + '" placeholder="예) 종로플레이스 매각 · 매도인(자산운용사) 제출용"></label>' +
      presetButtons() +
      '<label class="dsc-field"><span>작업지시 프롬프트 <b>*</b></span>' +
      '<textarea data-dsc="prompt" placeholder="예) 아래 VDR 자료를 근거로 매입 검토보고서 초안을 작성하시오. 자산 개요 → 수익·비용 구조 → 가격 적정성 → 리스크 → 종합 의견 순으로, 투자자가 확인해야 할 항목을 표로 정리하시오.">' + esc(s.prompt) + '</textarea></label>' +
      '<div class="dsc-run-row">' +
      '<button type="button" class="dsc-btn go" data-dsc="run"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '작성 중…' : '✍️ 초안 생성') + '</button>' +
      (S.busy ? '<button type="button" class="dsc-btn" data-dsc="stop">중지</button>' : '') +
      '<span class="dsc-stat' + (S.statKind === 'busy' ? ' busy' : (S.statKind === 'err' ? ' err' : '')) + '" id="dscStat">' +
      (S.stat ? (S.statKind === 'busy' ? '<span class="dsc-spin"></span>' : '') + esc(S.stat) : '') + '</span></div>' +
      promptPreviewHtml() +
      '<p class="dsc-note">자료에 없는 수치는 만들지 않고 "확인 필요"로 남깁니다. 생성 결과는 초안이므로 제출 전 숫자·출처를 원문과 대조해 주세요.</p>' +
      '</section></div>';

    /* 3. 결과 */
    h += '<div class="dsc-out" id="dscOut">' + resultHtml() + '</div>';
    h += failHtml();
    h += savedHtml();
    return h;
  }

  function root() { return $('#dscRoot'); }

  function paint() {
    var r = root();
    if (!r) return;
    r.innerHTML = bodyHtml();
    bindRoot(r);
  }

  function bindRoot(r) {
    r.onclick = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var b = t.closest('[data-dsc]');
      if (!b) return;
      var act = b.getAttribute('data-dsc');
      var s = st(S.roomId);

      if (act === 'pick') { var fi = $('#dscFile'); if (fi) fi.click(); return; }
      if (act === 'file-del') {
        var i = Number(b.getAttribute('data-i'));
        s.files.splice(i, 1); paint(); return;
      }
      if (act === 'paste-toggle') { s.openPaste = !s.openPaste; paint(); return; }
      if (act === 'type') { s.type = b.getAttribute('data-v'); S.err = null; paint(); return; }
      if (act === 'provider') {
        s.provider = b.getAttribute('data-v') || 'gemini';
        S.err = null;
        S.keyMsg = ''; S.keyErr = false;
        /* 무료 모드에서 ChatGPT·Claude를 고르면 → 내 키 모드로 바꾸고 등록란을 보여 줍니다. */
        if (ukState() && s.keyMode !== 'own' && s.provider !== 'gemini') s.keyMode = 'own';
        var m = modelOf(s.provider);
        S.stat = 'AI 모델: ' + m.t + ' — 초안 생성 시 이 모델로 요청합니다.';
        S.statKind = '';
        paint(); return;
      }
      if (act === 'keymode') {
        s.keyMode = (b.getAttribute('data-v') === 'own') ? 'own' : 'free';
        S.err = null; S.keyMsg = ''; S.keyErr = false;
        paint(); return;
      }
      if (act === 'key-save') { saveMyKey(); return; }
      if (act === 'key-del') { deleteMyKey(); return; }
      if (act === 'preset') {
        var p = (PRESETS[s.type] || [])[Number(b.getAttribute('data-i'))];
        if (p) { s.prompt = p.p; paint(); }
        return;
      }
      if (act === 'copy-mail') {
        copyText(MAIL_ADDR).then(function (ok) { toast(ok ? '연동 메일 주소를 복사했습니다.' : '복사가 차단되었습니다.', !ok); });
        return;
      }
      if (act === 'run') { runGenerate('new'); return; }
      if (act === 'continue') { runGenerate('continue'); return; }
      if (act === 'stop') {
        clearInterval(S.tick); S.busy = false; S.stat = '중지했습니다.'; S.statKind = '';
        paint(); return;
      }
      if (act === 'demo') { S.demo = !S.demo; paint(); return; }
      if (act === 'view') {
        s.view = b.getAttribute('data-v') || 'preview'; paint(); return;
      }
      if (act === 'save') { saveToVdr(); return; }
      if (act === 'copy') { copyText(s.result ? s.result.text : '').then(function (ok) { toast(ok ? '초안을 복사했습니다.' : '복사가 차단되었습니다.', !ok); }); return; }
      if (act === 'dl-md') { download(slug(docTitle()) + '.md', s.result.text, 'text/markdown;charset=utf-8'); return; }
      if (act === 'dl-html') { download(slug(docTitle()) + '.html', standaloneHtml(), 'text/html;charset=utf-8'); return; }
      if (act === 'dl-doc') {
        download(slug(docTitle()) + '.doc', standaloneHtml(), 'application/msword;charset=utf-8');
        toast('Word(.doc)로 저장했습니다 — Word에서 열어 .docx로 저장하십시오.');
        return;
      }
      if (act === 'print') { printDoc(); return; }
      if (act === 'copy-prompt') {
        var pr = buildPrompt(st(S.roomId).type, null);
        copyText(pr).then(function (ok) { toast(ok ? '프롬프트를 복사했습니다 — Gemini/ChatGPT에 붙여넣으세요.' : '복사가 차단되었습니다.', !ok); });
        return;
      }
      if (act === 'ext-gemini' || act === 'ext-claude' || act === 'ext-chatgpt') {
        var pr2 = buildPrompt(st(S.roomId).type, null);
        copyText(pr2);
        var url = act === 'ext-gemini' ? 'https://gemini.google.com/app'
          : (act === 'ext-chatgpt' ? 'https://chatgpt.com/' : 'https://claude.ai/new');
        window.open(url, '_blank', 'noopener');
        return;
      }
      if (act === 'skeleton') {
        s.result = { text: skeleton(), type: s.type, at: new Date().toISOString(), model: '자료 골격(서버 AI 미사용)', savedId: '', mode: 'skeleton', sources: selectedSources().length, files: (s.files || []).length };
        s.view = 'preview'; S.err = null; S.stat = '자료로 골격을 만들었습니다'; paint(); return;
      }
      if (act === 'retry') { S.err = null; runGenerate('new'); return; }
      if (act === 'saved-open') { openSaved(b.getAttribute('data-id')); return; }
      if (act === 'saved-del') { deleteSaved(b.getAttribute('data-id')); return; }
    };

    r.onchange = function (e) {
      var t = e.target;
      if (!t) return;
      var s = st(S.roomId);
      if (t.id === 'dscFile') { addFiles(t.files); t.value = ''; return; }
      if (t.getAttribute && t.getAttribute('data-dsc-src')) {
        var id = t.getAttribute('data-dsc-src');
        if (!s.srcSel) {
          s.srcSel = {};
          sources().forEach(function (x) { s.srcSel[x.id] = true; });
        }
        s.srcSel[id] = !!t.checked;
        paint(); return;
      }
      var d = t.getAttribute && t.getAttribute('data-dsc');
      if (d === 'persp') { s.persp = t.value; return; }
      if (d === 'len') { s.len = t.value; return; }
      if (d === 'subject') { s.subject = t.value; return; }
      if (d === 'prompt') { s.prompt = t.value; return; }
      if (t.id === 'dscPaste') { s.paste = t.value; }
    };

    /* 입력 중 잦은 재렌더를 피하려고 textarea/input 은 input 이벤트로만 상태에 저장 */
    r.oninput = function (e) {
      var t = e.target;
      if (!t) return;
      var s = st(S.roomId);
      if (t.id === 'dscEdit' && s.result) { s.result.text = t.value; return; }
      var d = t.getAttribute && t.getAttribute('data-dsc');
      if (d === 'prompt') s.prompt = t.value;
      else if (d === 'subject') s.subject = t.value;
      else if (t.id === 'dscPaste') s.paste = t.value;
    };

    /* 드래그 앤 드롭 */
    r.ondragover = function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dsc-drop') : null;
      if (!dz) return;
      e.preventDefault();
      dz.classList.add('on');
    };
    r.ondragleave = function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dsc-drop') : null;
      if (dz) dz.classList.remove('on');
    };
    r.ondrop = function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dsc-drop') : null;
      if (!dz) return;
      e.preventDefault();
      dz.classList.remove('on');
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files.length) addFiles(dt.files);
    };
  }

  /* ───────────────────────────── VDR 탭 진입점 ───────────────────────────── */
  function render(room) {
    if (room && room.id) S.roomId = room.id;
    return '<div class="dsc"><div id="dscRoot"></div></div>';
  }

  function attach(host) {
    var vr = window.NAI_VDR && window.NAI_VDR.state;
    if (vr && vr.roomId) S.roomId = vr.roomId;
    if (!root()) return;
    paint();
    loadAiStatus();
  }

  window.NAI_DOCSTUDIO = {
    render: render,
    attach: attach,
    paint: paint,
    state: S,
    sources: sources,
    prompt: lastPrompt,
    mail: MAIL_ADDR,
    _extract: extractFile,
    _audit: auditNumbers,
    _auditNames: auditNames,
    _materials: packedMaterials,
    _skeleton: skeleton,
    _status: function () { return S.aiSup; },
    _reloadStatus: function () { return loadAiStatus(true); }
  };
})();
