/* =========================================================================
   딜브릿지 — Q&A 스텁: 역할별 연락처 가림 검증용 (2026-12-15)
   -------------------------------------------------------------------------
   `_qa/role_contact_test.html?role=external` 처럼 열면, 앱이 **실제 코드**로
   그려지되 서버 응답만 아래 가짜 데이터로 바뀝니다.
     · 여기 들어 있는 이름·전화·이메일은 **전부 가짜**(example.com / 010-0000-…).
     · 목적: 역할별(admin / internal / logistics_tft / person / guest / external)
       화면에 연락처 원문이 남는지 눈과 정규식으로 확인.
   ========================================================================= */
(function () {
  'use strict';
  var ROLE = (function () {
    try { return (new URLSearchParams(location.search).get('role') || 'external'); } catch (e) { return 'external'; }
  })();

  window.__QA = { log: [] };   /* fetch 스텁이 먼저 쓰므로 미리 만들어 둡니다 */

  /* 로그인 상태로 위장 — 토큰은 서버로 나가지 않습니다(아래 fetch 스텁이 가로챕니다).
     ⚠️ 이 페이지를 열면 원래 저장돼 있던 접속 토큰을 잠시 덮어쓰므로, 페이지를 닫거나
        이동할 때(pagehide) **원래 토큰으로 되돌립니다**. */
  var KEY = 'nai-map:token:v1';
  var PREV = null, hadPrev = false;
  try { PREV = localStorage.getItem(KEY); hadPrev = PREV !== null; localStorage.setItem(KEY, 'QA-STUB-TOKEN'); } catch (e) { /* noop */ }
  function restoreToken() {
    try {
      if (hadPrev) localStorage.setItem(KEY, PREV); else localStorage.removeItem(KEY);
    } catch (e) { /* noop */ }
  }
  window.addEventListener('pagehide', restoreToken);
  window.addEventListener('beforeunload', restoreToken);

  var ASSET = {
    id: 'dev-QA0001', sector: 'office', sub_type: '오피스', name: 'QA테스트빌딩',
    address: '서울 중구 QA로 1 (경비실 02-123-4567)', region: 'CBD',
    lat: 37.5665, lng: 126.9780, coord_precision: '정확',
    owner_amc: 'QA자산운용(주)', fund_vehicle: 'QA리츠',
    scale_info: '연면적 12,000평 · 담당 010-8888-7777',
    price_info: '1,200억 · 문의 qa.price@example.com',
    status: '매각중', status_group: '매각',
    tenants: 'QA물산 · 이팀장 qa.tenant@example.com · 010-3333-4444',
    maturity_schedule: '2027-03-31',
    notes: '매도인 담당 김상무 010-1234-5678 / qa.seller@example.com 로 연락. 내부 검토 완료',
    source: 'NAI 매각·LM', updated_at: '2026-12-15', im_url: '', im_label: '',
    facts: [
      { label: '담당자', value: '최본부장 010-5555-6666' },
      { label: '이메일', value: 'qa.fact@example.com' },
      { label: '준공', value: '2019' }
    ],
    links: []
  };
  var ASSET2 = {
    id: 'dev-QA0002', sector: 'logistics', sub_type: '물류센터', name: 'QA물류센터',
    address: '경기 이천시 QA로 22', region: '수도권 동남', lat: 37.27, lng: 127.44, coord_precision: '정확',
    owner_amc: 'QA로지스(주)', fund_vehicle: '', scale_info: '연면적 30,000평', price_info: '2,000억',
    status: '임대중', status_group: '임대', tenants: 'QA화주 · 담당 박차장 010-4444-5555',
    maturity_schedule: '', notes: '임대 문의 qa.lease@example.com', source: '', updated_at: '2026-12-15',
    im_url: '', im_label: '', facts: [], links: []
  };
  var INVESTOR = {
    id: 'inv-qa-0001', kind: 'office_si', region: 'CBD', company: 'QA SI 주식회사', industry: '건설',
    role: 'SI', case_info: '', amount: '3,000', year: '2026',
    contact: '김테스트', title: '상무', email: 'qa.si.person@example.com', phone: '010-7777-8888',
    temp: '', centers: '', expansion: 'CBD·GBD', notes: '통화 메모 — 2차 확인 필요', source: 'QA 스텁',
    updated_at: '2026-12-15', owner: '담당자A'
  };
  var REQUEST = {
    id: 'req-qa-0001', timestamp: '2026-12-15 09:00', asset_id: 'dev-QA0001', asset_name: 'QA테스트빌딩',
    deal_type: '매입', price: '1,200억', area_py: '300', rent: '', timeline: '1분기',
    company: 'QA 수요기업', name: '박요청', title: '이사', phone: '010-9999-0000',
    email: 'qa.request@example.com', memo: '접수경로=QA', role: 'external', status: '접수',
    request_type: '매입', blind_name: '비공개 고객사', region: 'CBD', lat: 37.5665, lng: 126.9780,
    owner: '', created_by: '', updated_at: '', client_name: '비공개 고객사',
    requester_private: true, phone_private: true
  };

  function json(obj) {
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(obj); }, text: function () { return Promise.resolve(JSON.stringify(obj)); } });
  }
  var SCOPES = ['map', 'nai_sale', 'nai_lease', 'match', 'pool', 'ship', 'fi', 'rfp', 'vdr', 'advise',
    'portal', 'finance', 'valuation', 'adminhq', 'crm', 'requests', 'demand'];
  /* 물류TFT 범위는 그 역할일 때만 — 넣어 두면 다른 역할도 TFT 로 판정됩니다 */
  if (ROLE === 'logistics_tft') SCOPES.push('logi_tft');

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  /* 이 페이지가 무엇인지 화면에 항상 보이게 — 실제 조회로 오해하지 않도록 */
  try {
    document.addEventListener('DOMContentLoaded', function () {
      var b = document.createElement('div');
      b.textContent = '🧪 QA 검증 화면 — 가짜 데이터 · 역할: ' + ROLE + ' (실제 조회 아님)';
      b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#b3262c;color:#fff;' +
        'font:600 11px/1.4 system-ui,sans-serif;padding:5px 9px;border-radius:8px;opacity:.92;pointer-events:none';
      document.body.appendChild(b);
    });
  } catch (e) { /* noop */ }
  /* QA 진단 — 화면에 뜨지 않는 예외를 제목줄("ERR: …")로 드러냅니다 */
  window.addEventListener('error', function (e) {
    try { document.title = 'ERR: ' + String((e && e.message) || '').slice(0, 140); } catch (x) { /* noop */ }
  });
  window.addEventListener('unhandledrejection', function (e) {
    try { document.title = 'REJECT: ' + String((e && e.reason && e.reason.message) || (e && e.reason) || '').slice(0, 140); } catch (x) { /* noop */ }
  });
  window.fetch = function (url, opt) {
    var u = String(url || '');
    var q = u.indexOf('?') >= 0 ? u.slice(u.indexOf('?') + 1) : '';
    var type = (function () {
      try { return new URLSearchParams(q).get('type') || ''; } catch (e) { return ''; }
    })();
    var method = String((opt && opt.method) || 'GET').toUpperCase();
    try { window.__QA.log.push(method + ' ' + (type || '(none)')); } catch (e) { /* noop */ }

    if (method === 'GET') {
      /* 접속(connect)은 `?token=…` 만 붙여 보냅니다 — 인자가 없으면 assets 응답으로 취급합니다 */
      if (type === 'assets' || type === '') {
        return json({
          ok: true, role: ROLE, me: { name: 'QA 사용자', company: 'QA', email: 'qa@example.com' },
          scopes: SCOPES, can_edit: ROLE === 'admin' || ROLE === 'internal',
          count: 2, updated_at: '2026-12-15', assets: [ASSET, ASSET2]
        });
      }
      if (type === 'investors') return json({ ok: true, role: ROLE, count: 1, investors: [INVESTOR] });
      if (type === 'requests') return json({ ok: true, role: ROLE, count: 1, items: [REQUEST] });
      if (type === 'public_assets') return json({ ok: true, count: 2, assets: [ASSET, ASSET2] });
      if (type === 'public_articles' || type === 'articles') return json({ ok: true, count: 0, items: [] });
      if (type === 'public_health') return json({ ok: true, server: 'qa-stub' });
      if (type === 'partners') return json({ ok: true, items: [] });
      if (type === 'admin') return json({ ok: ROLE === 'admin', items: [] });
      return json({ ok: true, items: [], count: 0, assets: [], investors: [] });
    }
    return json({ ok: true, items: [] });
  };

  window.__QA = { role: ROLE, asset: ASSET, investor: INVESTOR, request: REQUEST, realFetch: realFetch, log: window.__QA.log };
})();
