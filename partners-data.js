/* =========================================================================
   딜브릿지 — partners-data.js  (🤝 파트너 매칭 · 쌍방 등록 + 자동 매칭, 2026-12-10)
   -------------------------------------------------------------------------
   ① 축 — 자문사 · 법무 · 증권 · 보험 · 감정평가 · 전력계통영향평가 · 개발 PM·CM · 개인 전문가(숨고형)
   ② 쌍방 니즈 — 수요자 '요청'(찾는 전문가·조건) / 공급자 '제공'(가능 서비스·지역·조건)
   ③ 자동 매칭 — 같은 축 + 서비스 겹침 + 지역 + 규모 + 검증·실적 조건으로 100점 채점
      (서버가 붙으면 ?type=partner_matches 응답을 쓰고, 없으면 이 브라우저에서 계산)
   ④ 연결 — 매칭 결과에서 연결 요청 → 상대 수락('성립') 후에만 연락처 공개.
      연락처는 목록·공개 응답에 절대 넣지 않습니다(성립한 두 당사자에게만).
   ⑤ 참고 풀 — 공개 자료로 확인된 업권 예시(제휴 아님) · 호텔 운영사 표.

   서버 스펙: docs/파트너_매칭_서버_패치.md (2026-12-10 v2 — 복붙용)
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var PREFIX = CFG.STORAGE_PREFIX || 'nai-map';
  var SYNC_URL = CFG.SYNC_URL || '';
  var K_NEED = PREFIX + ':partner-need:v3';
  var K_CONN = PREFIX + ':partner-conn:v3';
  var K_OLD2 = PREFIX + ':partner-req:v2';
  var K_OLD1 = PREFIX + ':partner-req:v1';
  var K_TOKEN = PREFIX + ':token:v1';

  function token() { try { return localStorage.getItem(K_TOKEN) || ''; } catch (e) { return ''; } }
  function hash(s) {
    var h = 5381, i;
    for (i = 0; i < String(s).length; i++) h = ((h * 33) ^ String(s).charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  /* 이 브라우저의 등록자 키 — 로그인 토큰이 있으면 토큰, 없으면 이름·회사 */
  function meKey() {
    var t = token();
    if (t) return 'tk:' + hash(t).slice(0, 10);
    var me = {};
    try { me = (window.naiMap && window.naiMap.me && window.naiMap.me()) || {}; } catch (e) { me = {}; }
    return 'me:' + (me.name || '비회원') + '|' + (me.company || '');
  }
  function meInfo() {
    var me = {};
    try { me = (window.naiMap && window.naiMap.me && window.naiMap.me()) || {}; } catch (e) { me = {}; }
    return { name: me.name || '', company: me.company || '' };
  }
  function isMine(need) { return !!need && (need.mine === true || String(need.owner || '') === meKey()); }


  /* ── 파트너 플레이어(업권별 법인) 기본 풀 — 2026-12-20 보강 ─────────────
     · 공개·확인된 사실만 적습니다(허위·추측 금지). 출처(src)를 함께 표시합니다.
     · contact 는 부서(일반) · 공개 대표전화/이메일(확인된 것만) · 관리자 전용 메모.
       전화·이메일·메모는 관리자(DealBridgeContact.canSeeRaw)에게만 표시합니다.
     · 여기 없는 플레이어는 파트너 매칭 화면의 ➕ 플레이어 추가로 등록합니다. */
  function PL(id, t, field, track, src, dept, confirmed, phone, email, memo) {
    return { id: id, t: t, field: field || '', track: track || '', src: src || '',
      confirmed: confirmed !== false, contact: { dept: dept || '', phone: phone || '', email: email || '', memo: memo || '' } };
  }
  /* 자문사 축은 딜브릿지 자문사 딜 데이터(advisordata.js)에서 실적을 그대로 만듭니다 */
  function advisoryPool() {
    var D = window.NAI_ADVISOR_DATA;
    var T = { office: '오피스', retail: '리테일', logistics: '물류센터', hotel: '호텔', dc: '데이터센터', datacenter: '데이터센터', golf: '골프장', corporate: '기업·본사', living: '임대·코리빙', land: '토지·개발부지', mixed: '복합·기타' };
    var G = { big4: '회계법인 부동산 자문 부문', global: '글로벌 부동산 자문사', domestic: '국내 부동산 자문사' };
    if (!D || !Array.isArray(D.advisors) || !D.advisors.length) return [];
    return D.advisors.filter(function (a) { return a && a.id && a.id !== 'etc'; }).map(function (a) {
      var mine = (D.deals || []).filter(function (d) { return d && (d.advisors || []).indexOf(a.id) >= 0; });
      var sc = {}, tot = 0;
      mine.forEach(function (d) { if (d.sector) { sc[d.sector] = (sc[d.sector] || 0) + 1; tot++; } });
      var focus = Object.keys(sc).sort(function (x, y) { return sc[y] - sc[x]; }).map(function (k) { return (T[k] || k) + ' ' + sc[k]; }).join(' · ');
      var done = mine.filter(function (d) { return d.stage === 'done'; }).length;
      return PL('adv-' + a.id, a.name,
        '최근 담당(자문사 딜 ' + mine.length + '건' + (done ? ' · 종결 ' + done : '') + ')' + (focus ? ' — ' + focus : ''),
        a.memo || '딜브릿지 자문사 딜 데이터에 등록된 자문사입니다.',
        '딜브릿지 자문사 딜 데이터 (advisordata.js · ' + (D.asOf || '') + ' 기준)', G[a.group] || '부동산 자문사', true);
    });
  }

  /* ══════════════════ 1. 축 (분류 기준) ══════════════════ */
  var PARTNER_CATEGORIES = [
    {
      key: 'advisory', icon: '🧾', label: '자문사',
      line: '부동산 자문 · 회계법인 — 매각·매입·임대·PF·밸류에이션',
      wants: '딜을 주관할 자문사와 거래구조·실사를 맡을 회계법인을 요청/제공으로 각각 올립니다.',
      services: [
        { k: 'sell', label: '매각 주관' }, { k: 'buy', label: '매입·투자 자문' },
        { k: 'lease', label: '임대(LM) 주관' }, { k: 'pf', label: 'PF·금융 주선' },
        { k: 'val', label: '밸류에이션·가격 자문' }, { k: 'dd', label: '회계·세무 실사' },
        { k: 'dev', label: '개발·사업성 자문' }, { k: 'market', label: '시장조사·리서치' },
        { k: 'im', label: 'IM·티저 작성' }
      ],
      guides: ['매각·매입 양쪽을 동시에 수임하면 이해상충입니다 — 수임 범위를 먼저 적으세요.',
        '자문사 선정은 RFP → 제안서 평가 → 우협 순서로 남깁니다(🧾 자문사 딜룸).',
        '회계 실사는 감정평가서·임대차계약서·도급내역이 있어야 조건부로라도 검토가 됩니다.'],
      link: { view: 'advise', label: '🧾 자문사 딜룸 열기', acl: 'advise' },
      pool: advisoryPool()
    },
    {
      key: 'legal', icon: '⚖️', label: '법무법인',
      line: '계약·권리분석·소송·인허가 — 매도인·매수인 양측 검토',
      wants: '본계약·권리분석·분쟁·인허가 검토를 맡을 법무법인을 요청/제공으로 올립니다.',
      services: [
        { k: 'contract', label: '계약서 작성·검토' }, { k: 'rights', label: '권리분석' },
        { k: 'dispute', label: '소송·분쟁' }, { k: 'permit', label: '인허가·행정' },
        { k: 'build', label: '건설·도급' }, { k: 'ma', label: 'M&A·투자계약' },
        { k: 'rehab', label: '회생·정리' }, { k: 'tax', label: '세무쟁송' }
      ],
      guides: ['권리분석은 등기부·건축물대장·토지이용계획확인원 3종이 있어야 합니다.',
        '본계약 검토는 매도인·매수인 양측이 각각 다른 법무법인을 쓰는 것이 일반적입니다.',
        '인허가·건설 분쟁은 관할청·법원이 달라 지역 조건이 중요합니다.'],
      link: null,
      pool: [
        PL('leg-kimchang', '김·장 (Kim & Chang)', '부동산·건설 · M&A·기업자문', '공식 프로필상 부동산·건설·기업자문 분야 상시 자문 — 개별 딜 명단은 비공개', 'kimchang.com 공식 프로필', '부동산·건설 그룹', false),
        PL('leg-leeko', '법무법인 광장 (Lee & Ko)', '부동산·건설 · PF·금융', '공식 프로필상 부동산·건설 및 금융·PF 자문 분야 상시 자문 — 개별 딜 명단은 비공개', 'leeko.com 공식 프로필', '부동산·건설팀', false),
        PL('leg-shinkim', '법무법인 세종 (Shin & Kim)', '부동산·건설 · M&A·기업자문', '공식 프로필상 부동산·건설·기업자문 분야 상시 자문 — 개별 딜 명단은 비공개', 'shinkim.com 공식 프로필', '부동산·건설팀', false),
        PL('leg-bkl', '법무법인 태평양 (BKL)', '부동산·건설 · 인허가·분쟁', '공식 프로필상 부동산·건설·인허가·분쟁 분야 상시 자문 — 개별 딜 명단은 비공개', 'bkl.co.kr 공식 프로필', '부동산·건설팀', false),
        PL('leg-yulchon', '법무법인(유) 율촌', '부동산·건설 · 공정거래·규제', '공식 프로필상 부동산·건설 및 규제 분야 상시 자문 — 개별 딜 명단은 비공개', 'yulchon.com 공식 프로필', '부동산·건설그룹', false),
        PL('leg-jipyong', '법무법인(유) 지평', '건설·부동산 · 기업지배구조', '공식 프로필상 건설·부동산 및 기업자문 분야 상시 자문 — 개별 딜 명단은 비공개', 'jipyong.com 공식 프로필', '부동산·건설팀', false),
        PL('leg-hwawoo', '법무법인(유) 화우', '부동산·건설 · M&A', '공식 프로필상 부동산·건설·M&A 분야 상시 자문 — 개별 딜 명단은 비공개', 'hwawoo.com 공식 프로필', '부동산·건설팀', false)
      ]
    },
    {
      key: 'securities', icon: '📈', label: '증권사',
      line: 'PF 주선 · 구조화금융 · 인수금융 · 투자자 유치',
      wants: '대출·PF·구조화 자금을 주선할 증권사를 요청/제공으로 올립니다.',
      services: [
        { k: 'pf', label: '부동산 PF 주선' }, { k: 'structured', label: '구조화금융' },
        { k: 'acq', label: '인수금융' }, { k: 'bond', label: '채권·ABS' },
        { k: 'ipo', label: 'IPO·상장' }, { k: 'investor', label: '투자자 유치' },
        { k: 'research', label: '리서치·밸류에이션' }, { k: 'amc', label: '자산유동화' }
      ],
      guides: ['LTV·금리·기간·중도상환수수료 4개가 정해져야 비교가 됩니다.',
        '금융기관 실체 진위확인(3단계)·12개월 재확인 게이트를 통과한 곳만 LOI·LOC를 인정합니다.',
        'PF 주선은 시공사·시행사 신용에 따라 조건이 달라집니다 — 보증 주체를 함께 적으세요.'],
      link: { view: 'finance', label: '💰 금융·자금 마켓 열기' },
      pool: [
        PL('sec-mirae', '미래에셋증권', '부동산 PF · 구조화금융 · IB', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'miraeasset.com 공식 프로필', 'IB(투자은행) 부문', false),
        PL('sec-hantu', '한국투자증권', '부동산 PF 주선 · 인수금융', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'truefriend.com 공식 프로필', 'IB 부문', false),
        PL('sec-nh', 'NH투자증권', '부동산 PF · 구조화금융', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'nhqv.com 공식 프로필', 'IB 부문', false),
        PL('sec-kb', 'KB증권', '부동산금융 · 인수금융', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'kbsec.com 공식 프로필', 'IB 부문', false),
        PL('sec-shinhan', '신한투자증권', '부동산 PF · 구조화금융', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'shinhansec.com 공식 프로필', 'IB 부문', false),
        PL('sec-meritz', '메리츠증권', '부동산 PF · 단기금융(발행어음)', '공식 프로필상 IB·부동산금융 부문 운영(증권사) — 개별 딜·조건 비공개', 'meritz.co.kr 공식 프로필', 'IB 부문', false),
        PL('sec-kdb', 'KDB산업은행', '부동산·인프라 정책금융 · PF', '공식 프로필상 기업금융·인프라금융 부문 운영(은행) — 개별 딜·조건 비공개', 'kdb.co.kr 공식 프로필', '기업금융(IB) 부문', false)
      ]
    },
    {
      key: 'insurance', icon: '🛡️', label: '보험',
      line: '재산종합 · 배상책임 · 공사보험 · 임대보증 — 견적 비교',
      wants: '물류센터·오피스·호텔의 재산손해와 배상책임, 공사보험을 견적 비교합니다.',
      services: [
        { k: 'property', label: '재산종합·화재' }, { k: 'liability', label: '배상책임·시설물' },
        { k: 'machinery', label: '기계·기계손해' }, { k: 'bi', label: '휴업손해' },
        { k: 'car', label: 'CAR·EAR(공사·조립)' }, { k: 'guarantee', label: '임대보증' },
        { k: 'broker', label: '보험 중개·비교견적' }, { k: 'cargo', label: '화물·재고' }
      ],
      guides: ['재조달가액 산정자료(감정평가서·원가산정서)가 보험료를 좌우합니다.',
        '화주 재고(타인소유물) 특약과 온도변화 손해 담보 여부를 먼저 정하세요.',
        '보험사 담당자 주소·견적 금액은 확인된 값만 넣습니다 — 지어내지 않습니다.'],
      link: { view: 'insurance', label: '🛡️ 보험 견적 화면 열기', acl: 'insurance' },
      pool: [
        PL('ins-samsung', '삼성화재', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '삼성화재 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-db', 'DB손해보험', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', 'DB손해보험 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-hyundai', '현대해상', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '현대해상 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-kb', 'KB손해보험', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', 'KB손해보험 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-meritz', '메리츠화재', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '메리츠화재 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-hanwha', '한화손해보험', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '한화손해보험 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-lotte', '롯데손해보험', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '롯데손해보험 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-nh', 'NH농협손해보험', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', 'NH농협손해보험 공시·공식 홈페이지', '기업성(재산) 인수 부문', false),
        PL('ins-heungkuk', '흥국화재', '기업성(재산종합·화재) 인수', '손해보험업 영위(공시) — 개별 견적·인수조건 비공개', '흥국화재 공시·공식 홈페이지', '기업성(재산) 인수 부문', false)
      ]
    },
    {
      key: 'appraisal', icon: '📐', label: '감정평가법인',
      line: '시가 · 담보 · 보상 · 소송 · 펀드 평가',
      wants: '목적별 감정평가(시가·담보·보상·소송)를 요청/제공으로 올립니다.',
      services: [
        { k: 'market', label: '시가감정' }, { k: 'collateral', label: '담보감정' },
        { k: 'compensation', label: '보상감정' }, { k: 'litigation', label: '소송·분쟁 감정' },
        { k: 'business', label: '기업·영업권 평가' }, { k: 'fund', label: '리츠·펀드 평가' },
        { k: 'advisory', label: '감정 자문·의견서' }
      ],
      guides: ['감정평가는 시가·담보·보상 목적에 따라 기준이 다릅니다 — 목적을 먼저 적으세요.',
        '담보감정은 금융기관이 지정한 법인만 인정되는 경우가 있습니다.',
        '보상감정은 사업인정·보상계획 공고와 함께 진행됩니다.'],
      link: null,
      pool: [
        PL('app-samil', '삼일감정평가법인', '시가·담보·보상 감정평가', '감정평가법인 공개 명부 확인 — 금융기관 담보감정 지정 여부는 기관별 확인 필요', '한국감정평가사협회 공개 법인 명부 기준', '감정평가 부문', false),
        PL('app-korea', '한국감정평가법인', '시가·담보·보상 감정평가', '감정평가법인 공개 명부 확인 — 금융기관 담보감정 지정 여부는 기관별 확인 필요', '한국감정평가사협회 공개 법인 명부 기준', '감정평가 부문', false),
        PL('app-daehan', '대한감정평가법인', '시가·담보·보상 감정평가', '감정평가법인 공개 명부 확인 — 금융기관 담보감정 지정 여부는 기관별 확인 필요', '한국감정평가사협회 공개 법인 명부 기준', '감정평가 부문', false),
        PL('app-nara', '나라감정평가법인', '시가·담보·보상 감정평가', '감정평가법인 공개 명부 확인 — 금융기관 담보감정 지정 여부는 기관별 확인 필요', '한국감정평가사협회 공개 법인 명부 기준', '감정평가 부문', false),
        PL('app-shinhan', '신한감정평가법인', '시가·담보·보상 감정평가', '감정평가법인 공개 명부 확인 — 금융기관 담보감정 지정 여부는 기관별 확인 필요', '한국감정평가사협회 공개 법인 명부 기준', '감정평가 부문', false)
      ]
    },
    /* 2027-01-01 — ⚡ 전력계통영향평가 대행업체 22곳(공개 자료 기준일 2026-12-29)을 dcpower 축 풀에 수록.
       · 공개 홈페이지·보도·조달 기록에서 확인된 사실만 적었습니다(제휴·수임 관계 아님).
       · ★ 우선 = 데이터센터·대용량 수용가 전력계통영향평가 실적이나 DC 경험이 확인된 6곳.
       · 대표전화·대표이메일은 회사가 공개한 유선 대표번호와 회사 도메인 메일만 넣었습니다.
         개인 휴대폰(010)·개인 메일함은 넣지 않고 관리자 메모에 사유만 적었습니다.
       · 확인 = 공개 자료로 실체가 확인된 곳. 상호만 확인되고 동명 업체가 많은 7곳은 확인 해제(△ 검증 필요). */
    {
      key: 'dcpower', icon: '⚡', label: '전력계통영향평가',
      line: '전력계통영향평가 · 계통연계 검토 · 수전 인입 · 전력계통 해석',
      wants: '데이터센터·공장 등 10MW 이상 전기 다수요 사업의 전력계통영향평가와 계통연계·수전 검토를 맡을 업체를 요청/제공으로 올립니다.',
      services: [
        { k: 'grid', label: '전력계통영향평가' }, { k: 'connect', label: '계통연계·수전 검토' },
        { k: 'analysis', label: '전력계통 해석(고장·보호협조)' }, { k: 'spof', label: 'SPOF·가용성 검증' },
        { k: 'cx', label: '커미셔닝(Cx)·시운전' }, { k: 'ess', label: 'ESS·분산에너지 검토' },
        { k: 'ppa', label: 'PPA·전력조달 자문' }
      ],
      guides: ['분산에너지 활성화 특별법으로 10MW 이상 전기사용 사업은 전력계통영향평가 후 전력정책심의위원회 심의가 의무입니다 — 평가 대행과 인허가 자문을 나눠 보세요.',
        '평가 대행·계통해석·커미셔닝(Cx)은 업무가 다릅니다 — 계약 범위를 먼저 적으세요.',
        '전력계통영향평가 대행자 지정 명단은 공개 확인이 어렵습니다 — 계약 전에 대행자 지정서 번호와 필수 인력(전기 기술사·박사 1명 + 기사 2명)을 확인하세요.',
        '해상풍력·태양광 발전사업의 전력영향평가·계통연계 검토는 분산에너지법상 수용가 전력계통영향평가와 구분됩니다 — 같은 업체라도 실적 구분을 확인하세요.',
        '여기 적은 것은 공개된 회사 소개·보도·조달 기록뿐입니다 — 실제 수전 가능 용량과 계통 여유는 한전 확인이 필요합니다.'],
      link: null,
      pool: [
        /* ── ★ 우선 6곳 ── */
        PL('dcp-hanil', '㈜한일이엔지', '★ 우선 — 초고압 전력시설 설계 · 전력계통영향평가 대행 (서울 송파·문정)', '계통·건설 경력 30년 이상 발송배전기술사 보유 — 송변전·초고압 설계 + PSS/E 해석 + 전평 통합. 2024-08 전문설계업(전력) 1종, 2024-10 엔지니어링사업자 등록. 전력계통영향평가 대행 실적: ① 데이터센터 200MW ② 평택 ③ 진접(남양주) — 2025년 시행 중(한국전력신문 2025-11-07 BIXPO2025). 설계 실적: 가양동 CJ공장부지 154kV 지하변전소, 500kV 동해안 변환소#2 변전 실시설계, 남양주 CHP 변전소 접속 PMC, 345kV 신양재 S/S 디지털트윈. 2024년 ㈜한일 변전설비운송에서 법인 분리, 대표 이규철.', '한국전력신문 2025-11-07(BIXPO2025) · hanileng.com 공식 홈페이지', '', true, '02-2643-3767', 'admin@hanileng.com', ''),
        PL('dcp-l5', '㈜L5 E&E', '★ 우선 — 전력계통영향평가 대행 전문 (서울 송파·문정)', '전력계통영향평가 전문 — 10MW 이상 전기사용 사업·신재생 발전사업 평가 대행(공식 홈페이지). ① 사천 스카이시티 AI 데이터센터 전력계통영향평가 80MW 통과(2025-05, 시행사 태왕디앤디) ② 한국에너지기술연구원 스마트인버터 전력계통 영향평가 성능시험 2단계 분석 용역 낙찰(2025-07, 3,670만 원). 2024-08 설립, 대표 정우중, 3명(2025년 매출 약 9억 원·채용정보 집계).', 'l5ene.co.kr 공식 홈페이지 · 뉴스경남·뉴스사천 · 조달청 개찰결과(2025)', '', true, '02-406-4344', '', ''),
        PL('dcp-enwise', '㈜에너와이즈그리드', '★ 우선 — 전력 수급·계통영향평가 전문 컨설팅 (서울 송파·문정)', '전력 수급·계통 영향 평가 전문 컨설팅 — 대표진 한전 송배전 계통 계획·전력망 건설 총괄 경력, 발송배전기술사. 「수도권 핵심 권역·주요 거점 데이터센터 전력계통영향평가」 최종 심의 통과(2026-07 보도, 사업지·용량 비공개). 파워시스템서비스와 DC-OPS 공동 패키지 발표(2026-07). 2025년 설립(고용보험 2025-05-26), 3명(국민연금 2026-10), 대표 원영진.', '에너지타임뉴스 2026-07-31 보도 · 기업정보(홈페이지 없음)', '', true, '', '', '공개 대표전화·이메일·홈페이지 미확인 — 소개 경로 필요'),
        PL('dcp-nec', '넥스트에너지(㈜넥스트에너지코퍼레이션)', '★ 우선 — 전력계통영향평가 · 신재생발전기 성능평가 · 수전해 (서울 중구)', '전력계통영향평가·신재생발전기 성능평가, 수전해 설비 — 공식 홈페이지. ① 서울주택도시개발공사(SH) 「AI 데이터센터 전력계통영향평가 용역」 낙찰(2026-02, 계약 1억 9,096만 8,800원·추정 2억 1,701만 원, 3개사 참가, 2026-03-16 계약) ② 울진군 분산에너지 울진형 모델 구축 용역(2024, 1억 4,250만 원). 2011-02 개업, 대표 윤석호, 소기업 인증. 사무실 서울 강서 마곡(채용공고 2026).', 'nextenergy.co.kr 공식 홈페이지 · 나라장터 조달 기록(알파포인트·블루조달)', '', true, '02-2051-3012', 'nec@nextenergy.co.kr', ''),
        PL('dcp-gridasset', '그리드에셋(주)', '★ 우선 — 전력계통영향평가 전문 대행 (서울 여의도)', '전력계통영향평가 전문 대행기업으로 설립(2024) — 전 한전 계통·전력계통 관리 31년 이윤형 공동대표 합류(2026-07, 법무법인 바른 AI인프라센터장). 대표 강영식·이윤형. 7명(국민연금 2026-10), 매출 10억 9,927만 원(NICE). 공개된 전평 수행 실적은 미확인 — 홈페이지는 제도 안내 중심.', 'gridasset.co.kr 공식 홈페이지 · 기업정보 · 뉴스와이어 2026', '', true, '02-6952-7052', 'gridasset@naver.com', ''),
        PL('dcp-hanbitpower', '(주)한빛파워텍', '★ 우선 — 송변전 설계·계통해석 기반 전력계통영향평가·절연진단 (서울 중랑·신내)', '발송배전기술사·한전 계통/송변전 20년 이상 인력 다수 — 전기설계·절연진단·준공시험·전력계통영향평가. 전평 자체 수행 실적은 공개 미확인(제도 안내 페이지 운영). 실적: ① 춘천수력 1·2호기 갑종보호계전기 준공시험(2025, 한국수력원자력) ② 제주한림해상풍력 해저케이블 LIRA 시험진단(2024~26, 한국중부발전 제주발전본부) ③ 광양바이오매스 전력설비 준공시험(2024~25, 광양그린에너지). 2001년 설립(㈜웅비엔지니어링→2007-01 한빛파워텍), 대표 강문식, 16명, 매출 13억 4,962만 원(2025).', 'hanbitpower.co.kr 공식 홈페이지 · 기업정보(2026)', '', true, '02-967-4457', '', ''),
        /* ── ○ 검토 8곳 ── */
        PL('dcp-protecta', '주식회사 프로텍타코리아', '송·변전 감리 · 전력계통 분석(PSS/E·CYME) · 발전(해상풍력) 계통연계 검토 (경기 성남)', '송·변전 감리 + 전력계통 분석(PSS/E·CYME) + 배전반 제조 — 154/345kV 보호반·IED반 납품, 특허 13개. 해상풍력·송전선로 계통연계·전력영향평가 실적 다수(발전사업): ① 군산시 해상풍력 발전단지 전력영향평가 및 경과지 선정(2023, 발주 ㈜알이에너지) ② 완도금일 해상풍력 600MW 기본설계 계통연계 영향검토(2022~24, ㈜도화엔지니어링) ③ 신안블루임자 해상풍력 2.0GW 345kV 육상 송전선로 경과지 선정·발전사업허가 기술지원(2024~25, ㈜유신). 감리: 154kV 화원-안좌 해저케이블 책임감리(2021~23, 한전), 345kV 신남원 S/S 336MW ESS 책임감리(2022~24, 한전). 분산법 수용가 전평 실적은 공개 미확인. 2018년 설립, 대표 장석한·황석찬, 42~47명, 매출 50억 4,000만 원(2025).', 'protectakorea.com 공식 홈페이지(사업실적)', '', true, '031-741-4361', '', '공개 이메일이 개인 무료 메일함으로만 표기돼 미수록'),
        PL('dcp-netzero', '넷제로전력엔지니어링', '계통 영향평가 · 발전설비 연계 검증 · Curtailment 예측 (경기 화성·동탄)', '계통 영향평가·발전설비 연계 검증(단위기~성능시험)·Curtailment 예측·해외 계통평가(IEEE·MISO 기준) — 국내 대규모 신재생·해외 민간 프로젝트 수행실적 보유 주장(사업지 비공개). ① 90MW급 발전단지 Curtailment 예측(2026 COD 예정) ② POI별 접속 가능 용량 분석(KPX·한전 자문 기반 시나리오). 발전사업(신재생) 중심 — 수용가 전평 실적 공개 미확인.', 'kepen.co.kr 공식 홈페이지(사업지 비공개)', '', true, '', '', '공개 연락처가 담당자 휴대폰과 개인 메일 도메인뿐이라 미수록 — 소개 경로 필요'),
        PL('dcp-gkeng', '(주)지케이엔지니어링', '기계·전기·통신·소방 설계·감리 · 정비사업(재건축) 전력계통영향평가 (서울 송파·문정)', '기계·건축전기·통신·소방 설계·감리 — 정비사업 전력계통영향평가 참여. ① 목동1단지 아파트 재건축정비사업 전력계통영향평가(3,500세대) 입찰 1순위(2026-12-21 개찰, 1억 5,000만 원, 3개사 참가, 발주 우리자산신탁 — 낙찰 확정 아님) ② 광명 하안주공6·7단지 통합재건축 전기·통신·소방·기계설계(2026, 3,263세대, 한국토지신탁) ③ 분당 샛별마을 소방·전기설계(2026-09). 데이터센터·공장 전평 경험은 공개 미확인. 대표 서용헌.', 'gkengineering.co.kr 공식 홈페이지 · 입찰 개찰결과(공고잇다 2026-12-21)', '', true, '02-6414-0004', '', ''),
        PL('dcp-tnd', '티앤디에너지 주식회사', '전력·신재생 엔지니어링 · 전력계통영향평가 (제주)', '전력·신재생 엔지니어링, 전력계통영향평가·계통영향분석 — 전력기술설계업(전문설계 1종, 2025-04-17)·감리업 등록. 제주 기반 3명(고용보험), 2024-06 설립, 대표 고정우. 공개 수행 실적 미확인 — 수도권 100MW 수행 역량 확인 필요.', 'tndenergy.co.kr 공식 홈페이지 · 기업정보', '', true, '', '', '공개 연락처가 휴대폰과 개인 무료 메일뿐이라 미수록 — 소개 경로 필요'),
        PL('dcp-rl', '㈜알이에너지', '해상풍력 입지·계통 분석 · 전력계통 컨설팅 (서울 송파·문정)', '해상풍력 입지·계통 분석(윈디파워), 전력계통 컨설팅 — 2025년 해상풍력·분산에너지 100억 원 수주 목표, 전평 시장 본격 진출 계획(2025-05 전기신문 보도). ① 군산시 해상풍력 발전단지 전력영향평가 및 경과지 선정 용역 발주(2023, 수행 프로텍타코리아) ② 전북 해상풍력 전력계통 분석 용역(2025 보도). 수용가 전평 수행 실적은 공개 미확인. 매출 3억 원(2024, 전기신문), 대표 김헌조.', 're-energy.co.kr 공식 홈페이지 · 전기신문 2025-05 보도', '', true, '02-6953-9650', '', ''),
        PL('dcp-pion', '파이온일렉트릭(주)', '전력변환장치·HVDC/계통해석 · 전력계통영향평가 · 재생에너지 안전진단 (경기 광명)', '전력변환장치·HVDC/계통해석, 전력계통영향평가, 재생에너지 안전진단 — 한전연구원·에너지기술평가원 연구실적 다수. ① 제주 #3 HVDC 변환설비 계통해석기법 개발(2021~24, 한국전력연구원) ② 제주지역 전력계통 관성자원 기술기준 마련 및 적합성 평가(2022~24, 한국에너지기술평가원) ③ 계통해석툴 기반 FACTS 시뮬레이터 개발(2022~23, 한국전력연구원 충북본부). 수용가 전평 수행 실적 공개 미확인. 안전진단 실적 다수(경주풍력·영광풍력 등). 대표 윤광희.', 'pionelectric.com 공식 홈페이지(연구실적)', '', true, '070-5096-4179', 'pion@pionelectric.com', ''),
        PL('dcp-ptsi', 'PTSI(피티에스아이)', '전력계통 해석(PSS/E·PSCAD·RTDS) 기술지원·교육 · 계통연계 영향검토 (경기 용인)', '25년 이상 전력계통 해석·PSSE/PSCAD/RTDS 기술지원·교육. ① 제주 성산풍력 발전기 계통연계 영향검토 기술지원(한국전력) ② 제주-해남 HVDC 시뮬레이터 개발(효성·한국전력연구원) ③ PSCAD 이용 제주 2차전압 제어기 모델 평가(한국전력연구원) ④ 초전도케이블 배전계통 보호계전기 시험(한국전기연구원). 분산법 수용가 전평 대행 실적은 공개 미확인. 대표 정창호(공학박사). 1차 조사 당시 「PTS(용인)」로 지칭된 곳과 동일 추정 — 확인 필요.', 'pts.co.kr 공식 홈페이지(실적·경력)', '', true, '031-275-5604', '', ''),
        PL('dcp-hyrozen', '하이로젠솔루션(㈜하이로젠)', '수소·연료전지 · 재생에너지 계통연계·전력계통영향평가 (전남 나주)', '수소·연료전지 + 재생에너지 계통연계 기술 컨설팅·전력계통 영향평가. AI-DC KOREA 「검토 후보」 등재(2026-08-16). 전평 수행 실적 공개 미확인. 「하이로젠솔루션」·「하이로젠」 표기 혼용 — 상호 확인 필요. 2023-08 설립, 대표 김성열.', 'hyrogen.co.kr 공식 홈페이지 · 기업정보', '', true, '1551-7930', 'hyrogen@hyrogen.co.kr', ''),
        /* ── △ 참고·검증 필요 8곳 ── */
        PL('dcp-daon', '주식회사 다온이앤씨', '전기설계·감리(전문설계업 1종) · 공공 전기설계·감리 용역 (서울 송파·잠실)', '전기설계·감리(전문설계업 1종) — 공공 전기설계·감리 용역 다수(2026년 나라장터 100건 내외). 전력계통영향평가 수행 실적은 공개 미확인. 2016-09 개업, 대표 김영철, 14~16명. 기존 확인 8곳 중 공개자료로 실체가 확인된 곳.', '공개 기업자료 확인(전평 실적 미확인)', '', true, '02-420-2700', '', ''),
        PL('dcp-psati', '㈜피에스티', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 공개 검색으로 전력계통영향평가 대행 실적이 확인되는 「피에스티」 특정 실패(반도체·배전반 등 동명 다수). 사업자번호 확인 필요. 유사명 PTSI(용인)는 별도 항목.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '동명 업체 다수 — 사업자번호로 재확인 필요'),
        PL('dcp-tyenc', '㈜태영E&C', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 공개 검색에서는 시설관리업 동명 업체(수원, tyenc.co.kr)만 확인 — 전력 부문 동일성·전평 실적 미확인.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '동명 업체와 혼동 주의 — 재확인 필요'),
        PL('dcp-h2eng', '㈜에이치투엔지니어링', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 유사명 에이치투(대전, ESS·바나듐 흐름전지)·에이치티엔지니어링 등만 검색 — 전력계통영향평가 대행 업체 특정 실패.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '사업자번호 확인 필요'),
        PL('dcp-hanbaek', '㈜한백ENG', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 유사명 「한백ENG」(대구 북구, 설계·엔지니어링)·「한백」(광주, 송변전 EPC) 확인 — 동일성·전평 실적 미확인.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '사업자번호 확인 필요'),
        PL('dcp-bijeon', '㈜비전력기술단', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 유사명 「비전테크기술단」(전력기술 설계·감리)만 검색 — 동일성·전평 실적 미확인.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '정확한 상호 확인 필요(비전력 vs 비전테크)'),
        PL('dcp-seoultech', '㈜서울기술단', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 유사명 「새서울기술단」(과천, 전기·통신·소방 설계·감리)만 검색 — 동일성·전평 실적 미확인.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '정확한 상호 확인 필요'),
        PL('dcp-yuseong', '㈜유성엔지니어링', '전력계통영향평가 대행 후보 — 상호만 확인(동명 다수)', '기존 확인 8곳 중 하나. 동명 업체 다수(대구 수성구 교통영향평가업, 경주 전력기술설계업 신규 등록 2026-03, 부천 배전반 제조 등) — 전력계통영향평가 대행 실적 미확인.', '상호만 확인(공개 검색 2026-12-29)', '', false, '', '', '사업자번호 확인 필요'),
        /* ── 기존 DC 전력 축 등록분(목록 22곳 외 — 2027-01-01 먼저 등록된 DC 전력 업체, 유지) ── */
        PL('dcp-tbit', '(주)으뜸정보기술', '데이터센터 컨설팅 · 전력 계통 영향평가·부하 분석', 'DC 컨설팅 범위에 전력 계통 영향평가·부하 분석·수전 인입 이중화 설계 포함 — 공식 홈페이지', 'cloud.tbit.co.kr 공식 홈페이지', '데이터센터 컨설팅', false),
        PL('dcp-pss', '파워시스템서비스(주)', '전력계통 해석 · SPOF·가용성 검증 · 커미셔닝(Cx)', '전력계통해석(ETAP·PSCAD)·정밀진단·시운전(Cx) 데이터센터 수행 다수, 에너와이즈그리드와 DC-OPS 공동 패키지 발표(2026-07) — 계통영향평가 대행보다 해석·검증', 'psservice.co.kr · 에너지타임뉴스 2026-07-31 보도', '전력 엔지니어링 부문', false)
      ]
    },
    {
      key: 'devpm', icon: '🏗️', label: '개발 PM·CM',
      line: '물류센터·데이터센터 개발 PM · 건설사업관리(CM) · QS·기술자문',
      wants: '물류센터·데이터센터 개발의 사업성 검토, 인허가, 설계·시공 관리(PM·CM), 공사비(QS) 관리를 맡을 업체를 요청/제공으로 올립니다.',
      services: [
        { k: 'devpm', label: '개발 PM(사업성·인허가·설계관리)' }, { k: 'cm', label: '건설사업관리(CM·감리)' },
        { k: 'qs', label: '공사비·원가관리(QS)' }, { k: 'dd', label: '기술 실사(LTA·DD)' },
        { k: 'design', label: '물류센터 기획설계' }, { k: 'ops', label: '준공 후 유지관리' }
      ],
      guides: ['물류센터 PM은 사업성·인허가·설계관리까지 보는 개발 PM과 시공 단계 CM·감리로 범위가 다릅니다 — 어느 단계인지 먼저 적으세요.',
        '공사비(QS)·대주단 기술자문(LTA)은 PM과 다른 회사가 맡는 것이 일반적입니다.',
        '여기 적은 것은 공개 홈페이지·보도 기준입니다 — 담당자·가용 인력은 프로젝트 조건과 함께 확인해야 합니다.'],
      link: null,
      pool: [
        PL('dpm-thekpm', '더케이피엠(THE KPM)', '물류센터 개발 PM · 입지·동선·인허가·사업관리', '물류센터 개발 특화 PM — 입지 검토·동선 설계·인허가·사업관리·건설관리·유지관리(대표 정경훈 전 한미글로벌 물류사업부문 총괄 PM)', 'thekpm.co.kr 공개 보도', '물류개발 PM', false),
        PL('dpm-hanmi', '한미글로벌', '건설사업관리(PM·CM) · 프리콘', '국내 최초로 건설사업관리(PM)를 도입한 PM 전문기업 — 물류센터 프로젝트 100여 곳 수행(보도)', 'hanmiglobal.com 공식 홈페이지', '건설사업관리', false),
        PL('dpm-lnd', 'LND(로지스틱스앤드벨럽먼트)', '물류센터 건설 프로젝트 관리(PM)', '물류센터 건설 전 과정(토지획득·사업방식·시공·준공·물류기업 유치) 프로젝트 관리 전문', 'lndkorea.com 공식 홈페이지', '프로젝트 관리 부문', false),
        PL('dpm-baum', '범CM', '건설사업관리(CM) · QS · 대주단 기술자문', 'QS 기반 CM — 쿠팡 인천 BRF FC·컨리 김포 FC 등 물류센터 수행', 'baumcm.co.kr 공식 홈페이지', '건설사업관리 부문', false),
        PL('dpm-talent', '달란트에셋', '호텔·물류센터 개발 PM · 지주공동개발', '호텔·물류센터·창고 개발사업 사업성 검토와 개발 PM — 유한킴벌리 김천물류센터 개발 PM 수행(홈페이지)', 'talentdev.co.kr 공식 홈페이지', '개발 PM', false),
        /* 2027-01-02 — 보류 명칭 '페이버'의 상호가 'Favor'로 확인되어 개발 PM·CM 축에 추가.
           공식 홈페이지·법인 정보·대표 사업분야는 공개 자료로 확인되지 않아 상호와 확인 상태만 적었습니다(동명 업체 다수).
           '케이브'는 아직 미확인이라 넣지 않았습니다. */
        PL('dpm-favor', 'Favor', '개발 PM·CM — 상세 확인 필요', '상호 Favor 확인(기존 보류 명칭 페이버) — 공식 홈페이지·법인 정보·대표 사업분야·수행 실적은 공개 자료로 미확인', '내부 확인(2027-01-02) · 공개 자료 미확인', '', false, '', '', '공식 상호(법인명)·홈페이지·사업분야 확인 필요 — 동명 업체 다수')
      ]
    },
    {
      key: 'personal', icon: '🙋', label: '개인 전문가',
      line: '세무 · 회계 · 노무 · 건축 · 기술사 · 중개 — 숨고형 개인 등록',
      wants: '개인이 자기 자격·경력·가능 업무를 올리고, 조건이 맞는 요청과 자동으로 연결됩니다.',
      services: [
        { k: 'tax', label: '세무(신고·절세)' }, { k: 'accounting', label: '회계·기장' },
        { k: 'labor', label: '노무·4대보험' }, { k: 'architect', label: '건축·설계' },
        { k: 'engineer', label: '기술사·설비·소방' }, { k: 'appraiser', label: '감정평가' },
        { k: 'lawyer', label: '변호사·법률' }, { k: 'broker', label: '공인중개사' },
        { k: 'environment', label: '환경·에너지' }, { k: 'pm', label: 'PM·개발' },
        { k: 'data', label: '데이터·AI' }, { k: 'design', label: '디자인·인테리어' }
      ],
      guides: ['개인 전문가는 본인이 등록한 정보만 노출됩니다 — 자격·경력은 확인 가능한 것만 적으세요.',
        '연락처는 매칭 성립 후 당사자에게만 공개됩니다(목록·공개 화면 비노출).',
        '업무 범위(예: 세무 신고만 / 경정청구까지)를 나눠 적으면 매칭 정확도가 올라갑니다.'],
      link: null,
      pool: [
        PL('per-tax', '세무사·공인회계사', '세무 신고·절세 · 회계·기장', '개인 전문가 본인 등록 후 노출 — 자격·경력은 확인 가능한 것만 기재', '본인 등록(제공 글)', '본인 등록', false),
        PL('per-labor', '공인노무사·변호사', '노무·4대보험 · 계약·분쟁', '개인 전문가 본인 등록 후 노출 — 자격·경력은 확인 가능한 것만 기재', '본인 등록(제공 글)', '본인 등록', false),
        PL('per-arch', '건축사·기술사', '건축·설계 · 설비·소방', '개인 전문가 본인 등록 후 노출 — 자격·경력은 확인 가능한 것만 기재', '본인 등록(제공 글)', '본인 등록', false),
        PL('per-appr', '감정평가사·공인중개사', '감정평가 · 중개·시장조사', '개인 전문가 본인 등록 후 노출 — 자격·경력은 확인 가능한 것만 기재', '본인 등록(제공 글)', '본인 등록', false),
        PL('per-pm', 'PM·개발 전문가', '사업성·PM · 인허가', '개인 전문가 본인 등록 후 노출 — 자격·경력은 확인 가능한 것만 기재', '본인 등록(제공 글)', '본인 등록', false)
      ]
    }
  ];

  var REGIONS = ['서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종',
    '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '전국'];
  var METRO = ['서울', '경기', '인천'];

  var PARTNER_SECTORS = [
    { k: 'office', label: '오피스' }, { k: 'retail', label: '리테일' },
    { k: 'logistics', label: '물류센터' }, { k: 'hotel', label: '호텔' },
    { k: 'datacenter', label: '데이터센터' }, { k: 'living', label: '임대·코리빙' },
    { k: 'land', label: '토지·개발부지' }, { k: 'mixed', label: '복합·기타' }
  ];

  /* 참고: 호텔 운영사 표 (공개 자료 확인분) — 파트너 축이 아니라 운영사 참고자료입니다. */
  var HOTEL_OPERATORS = [
    { g: '글로벌', name: '메리어트 인터내셔널', en: 'Marriott International',
      brands: '리츠칼튼 · 세인트레지스 · JW메리어트 · W · 웨스틴 · 쉐라톤 · 코트야드 · 오토그래프 컬렉션 · 럭셔리 컬렉션',
      model: '위탁경영 + 프랜차이즈·라이선스(자산경량, 직영 극소수)',
      note: '2026년 3분기 시스템 10,241개 호텔(1,833,801실) — 위탁 1,952 · 프랜차이즈/라이선스 8,092 · 직영 50. 국내: 웨스틴 조선 서울·부산, 조선 팰리스 서울 강남·레스케이프(럭셔리 컬렉션), 더 플라자(오토그래프), The Westin 서울 파르나스.',
      fee: '위탁 = 기본료(매출 대비) + 인센티브(이익 대비) / 프랜차이즈 로열티 통상 객실매출의 4~7%',
      src: 'marriott.com/aboutmarriott.mi · 10-Q 2026 Q3 · 10-K 2025' },
    { g: '글로벌', name: '힐튼', en: 'Hilton Worldwide',
      brands: '월도프 아스토리아 · 콘래드 · LXR · 힐튼 · 더블트리 · 힐튼 가든 인 · 햄프턴 · 홈2',
      model: '위탁경영 + 프랜차이즈 + 일부 소유·임대',
      note: '2025년 말 9,158개 호텔(1,351,351실) — 관리 873 · 프랜차이즈/라이선스 8,239 · 소유 46. 국내: 콘래드 서울 등 럭셔리 브랜드 운영.',
      fee: '위탁 = 관리수수료 / 프랜차이즈 = 로열티 + 프로그램(마케팅·예약) 수수료',
      src: 'hilton.com/en/corporate · 10-K 2025' },
    { g: '글로벌', name: 'IHG 호텔스앤리조트', en: 'IHG Hotels & Resorts',
      brands: '식스센스 · 리젠트 · 인터컨티넨탈 · 킴프턴 · 보코 · 크라운플라자 · 홀리데이인 · 홀리데이인 익스프레스',
      model: '프랜차이즈 중심(객실 73%) + 위탁경영(27%) + 직영 1% 미만',
      note: '본사 공식 안내: 프랜차이즈 로열티 통상 객실매출의 5~6%, 위탁 기본료는 총매출의 1~3% + 인센티브. 국내: 그랜드 인터컨티넨탈 서울 파르나스(파르나스호텔 소유·운영).',
      fee: '위탁 = 기본료(총매출 1~3%) + 인센티브 / 프랜차이즈 로열티 5~6%(객실매출)',
      src: 'ihgplc.com/en/about-us/how-our-business-works' },
    { g: '글로벌', name: '아코르', en: 'Accor',
      brands: '라파엘 · 페어몬트 · 소피텔 · 풀만 · 노보텔 · 머큐어 · 이비스 · 뫼벤픽',
      model: '프랜차이즈 · 위탁경영 · 임대차 · 소유 4구조 (객실 3%만 소유·임대)',
      note: '공식 개발 안내 기준 매니지드 37% · 프랜차이즈 60% 구성. 임대차는 고정임대(자산가치 대비)와 변동임대(매출·EBITDAR 연동)로 나뉩니다.',
      fee: '위탁 = 관리수수료(EBITDAR 비율) + 성과 인센티브 / 임대 = 고정 또는 변동 임대료',
      src: 'group.accor.com/en/hotel-development/solutions-for-every-project · Accor Group Overview 2026' },
    { g: '글로벌', name: '하얏트', en: 'Hyatt Hotels',
      brands: '파크 하얏트 · 그랜드 하얏트 · 안다즈 · 톰슨 · 하얏트 리젠시 · 하얏트 플레이스 · 하얏트 하우스',
      model: '위탁경영 + 프랜차이즈 + 소유·임대',
      note: '2025년 말 1,528개(372,763실) — 위탁 682 · 프랜차이즈 700 · 소유/임대 28. 위탁은 기본료 + 인센티브, 프랜차이즈는 객실매출 로열티(이익 연동 없음).',
      fee: '위탁 = 기본료(매출) + 인센티브(이익) / 프랜차이즈 = 객실매출 로열티',
      src: 'sec.gov 10-K 2025 (Hyatt Hotels Corp.)' },
    { g: '글로벌', name: '윈덤 호텔스앤리조트', en: 'Wyndham Hotels & Resorts',
      brands: '라마다 · 데이즈인 · 슈퍼8 · 라킨타 · 하워드존슨 · 트레이드마크 컬렉션 · 윈덤 가든 · 마이크로텔',
      model: '프랜차이즈 전문(자산경량) — 이코노미·미드스케일 중심',
      note: '2025년 말 8,389개(868,900실), 25개 브랜드. 프랜차이즈 계약 통상 10~20년, 로열티 약 5%(객실매출) + 마케팅·예약 수수료 2~4%. 국내 중소·중급 호텔의 브랜드 전환에 자주 쓰입니다.',
      fee: '로열티 약 5% + 마케팅·예약 2~4% (객실매출 기준)',
      src: 'investor.wyndhamhotels.com 10-K 2025' },
    { g: '글로벌', name: 'BWH 호텔스(베스트웨스턴)', en: 'BWH Hotels',
      brands: '베스트웨스턴 · 베스트웨스턴 플러스/프리미어 · 슈어스테이 · BW 시그니처/프리미어 컬렉션 · 월드호텔스',
      model: '프랜차이즈 + 위탁경영 (호텔 직접 소유하지 않음)',
      note: '약 4,300개 호텔·18개 브랜드, 회원 소유 협동조합 구조(호텔 소유주가 투표권). 브랜드 기준이 상대적으로 덜 규격적이어서 독립 호텔의 브랜드 전환에 쓰입니다.',
      fee: '프랜차이즈 로열티 + 마케팅·예약 수수료(개별 계약)',
      src: 'bwhhotels.com 기업 소개 · HOTELSMag 2025-07' },
    { g: '국내', name: '롯데호텔앤리조트', en: 'LOTTE Hotels & Resorts',
      brands: '시그니엘 · 롯데호텔 · L7 · 롯데시티호텔 · VL(시니어 레지던스) · 롯데리조트',
      model: '자체 브랜드 소유·직영 중심 (외국 로열티 없음)',
      note: '국내 최대 규모 호텔그룹. 공식 소개 기준 "외국에 로열티를 지불하지 않는 고유 브랜드" — 브랜드 로열티 부담이 없는 대신 해외 예약·멤버십 유통은 자체 채널 중심. 러시아·베트남·미국 등 해외 진출.',
      fee: '자체 브랜드 — 외부 로열티 없음(운영조직·마케팅 비용은 별도)',
      src: 'hotellotte.com/ko/business/lotte-hotel · lotte.co.kr 사업소개' },
    { g: '국내', name: '호텔신라', en: 'Hotel Shilla',
      brands: 'THE SHILLA(럭셔리) · 신라모노그램(어퍼 업스케일) · 신라스테이(비즈니스)',
      model: '자체 브랜드 직영 + 위탁 운영(피트니스 등)',
      note: '3대 브랜드 체계. 서울·제주신라호텔은 LHW(리딩 호텔스 오브 더 월드) 회원. 호텔 외 면세점·피트니스 위탁운영까지 운영 범위를 넓혔습니다.',
      fee: '자체 브랜드 — 외부 로열티 없음',
      src: 'shillahotels.com 호텔신라소개 · hotelshilla.net 브랜드 안내' },
    { g: '국내', name: '조선호텔앤리조트', en: 'JOSUN Hotels & Resorts',
      brands: '조선 팰리스 · 웨스틴 조선 서울·부산 · 그랜드 조선 부산·제주 · 레스케이프 · 그래비티 · 포포인츠 바이 쉐라톤',
      model: '소유·직영 + 글로벌 브랜드 라이선스(메리어트) + 위탁운영 확대',
      note: '현재 호텔 9개. 인천 청라·대전 유성 위탁운영 MOU를 맺고 2030년까지 위탁 5개를 더해 14개 체제 계획 — "사업주 변수에 따른 리스크를 줄이면서 외형을 늘리는" 위탁운영이 핵심 전략. 조선 팰리스·레스케이프는 메리어트 럭셔리 컬렉션(레스케이프 2025-12-29부터).',
      fee: '브랜드 라이선스(메리어트) + 자체 브랜드 직영 / 위탁 시 운영수수료',
      src: 'josunhotel.com 기업 소개 · 신세계그룹 뉴스룸 2025-09-22' },
    { g: '국내', name: '한화호텔앤드리조트', en: 'Hanwha Hotels & Resorts',
      brands: '더 플라자(오토그래프 컬렉션) · 여수 벨메르 · 브리드호텔 양양 · 마티에 오시리아 · 한화리조트',
      model: '직영 리조트·호텔 + 위탁운영 확대 + 부동산 종합관리(에스테이트)',
      note: '리조트 9개·호텔 4곳·골프장 3곳 직영, 에스테이트 부문에서 전국 128개 건물의 운영·관리를 수임. 공식 자료 기준 "골프장·호텔 등 유망 물건의 위탁운영 사업 확대" 계획. 더 플라자는 2016년 국내 최초 메리어트 오토그래프 컬렉션 제휴.',
      fee: '브랜드 제휴(오토그래프) + 직영/위탁 운영수수료',
      src: 'hwrc.co.kr 사업소개·연혁 · hanwha.com 기업 프로필' },
    { g: '국내', name: '이랜드파크', en: 'E-Land Park',
      brands: '그랜드 켄싱턴 · 켄싱턴호텔 · 켄싱턴리조트 · 켄트호텔 · 남원예촌 · PIC 사이판',
      model: '자체 브랜드 소유·직영 (인수·리뉴얼 중심)',
      note: '국내외 22곳(국내 호텔 5·리조트 13, 해외 4) 약 5,000객실. 2023년 럭셔리 브랜드 그랜드 켄싱턴을 론칭해 5성급 시장에 진입(1호 설악비치). 지점별 콘셉트 특화(영국왕실·프랑스·펫프렌들리 등).',
      fee: '자체 브랜드 — 외부 로열티 없음',
      src: '뉴시스 2025-07-27 · 1코노미뉴스 2026-08-03' },
    { g: '국내', name: '파르나스호텔', en: 'Parnas Hotel (GS P&L)',
      brands: '그랜드 인터컨티넨탈 서울 파르나스 · The Westin 서울 파르나스 · 파르나스 호텔 제주 · 나인트리 바이 파르나스 · 인스케이프 양양',
      model: '글로벌 브랜드 소유·운영 + 자체 브랜드 9종',
      note: '인터컨티넨탈(IHG)과 웨스틴(메리어트) 두 럭셔리 브랜드를 함께 운영하는 국내 유일 호텔사. 파르나스타워·파르나스몰 등 오피스·리테일 운영, 시니어 레지던스(SOYO HANNAM by PARNAS)까지 확장.',
      fee: '글로벌 브랜드 라이선스 + 자체 브랜드 직영',
      src: 'parnashotel.com 기업 소개 · gspnl.com 사업소개' },
    { g: '국내', name: '소노인터내셔널', en: 'Sono International',
      brands: '소노펠리체 · 쏠비치 · 소노캄 · 소노벨 · 소노문',
      model: '직영 체인 + 위탁 운영 숙박시설 (구분 운영)',
      note: '대명소노그룹의 리조트·콘도·골프·워터파크 운영사. 공식 안내에서 "국내 직영 체인과 위탁 운영 숙박시설을 구분"해 표기 — 위탁운영 실적이 공개된 몇 안 되는 국내 사업자입니다.',
      fee: '직영 + 위탁 운영수수료(시설별 계약)',
      src: 'sonohospitality.kr/resorts · 위키백과 소노인터내셔널' }
  ];

  var HOTEL_CONTRACTS = [
    { k: '위탁경영(Management Agreement)', d: '소유는 사업주, 운영은 운영사. 기본료(매출)+인센티브(이익) 구조가 일반적이며 성과보증·해지 조건이 핵심.' },
    { k: '프랜차이즈(브랜드 라이선스)', d: '사업주가 직접 운영하고 브랜드·예약·멤버십만 사용. 로열티는 객실매출 비율이 일반적.' },
    { k: '임대차(Lease)', d: '운영사가 임차료를 내고 직접 손익을 갖는 구조. 고정임대와 매출·이익 연동 변동임대가 있습니다.' },
    { k: '기술용역(TSA)', d: '개관 전 설계·시공 자문과 개관 후 초기 운영 점검. 브랜드 계약과 별도로 붙는 경우가 많습니다.' },
    { k: 'F&B·객실 위탁', d: '식음·하우스키핑·스파 등 부분 위탁. 호텔 전체 계약과 분리해 단가를 비교할 수 있습니다.' },
    { k: '소프트 브랜드(컬렉션)', d: '개성은 유지하고 유통·멤버십만 붙이는 방식(오토그래프·럭셔리 컬렉션·BW 프리미어 등).' }
  ];

  /* ══════════════════ 2. 저장소 (localStorage + 서버 어댑터) ══════════════════ */
  function readArr(k) {
    try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function writeArr(k, arr) { try { localStorage.setItem(k, JSON.stringify(arr)); } catch (e) { /* noop */ } }
  function nowIso() { return new Date().toISOString(); }
  function uid(p) { return (p || 'pn') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }

  function catOf(key) {
    for (var i = 0; i < PARTNER_CATEGORIES.length; i++) if (PARTNER_CATEGORIES[i].key === key) return PARTNER_CATEGORIES[i];
    return null;
  }
  function servicesOf(cat) {
    var c = catOf(cat);
    return (c && c.services) || [];
  }
  function svcLabel(cat, k) {
    var list = servicesOf(cat);
    for (var i = 0; i < list.length; i++) if (list[i].k === k) return list[i].label;
    return k;
  }
  function regionLabel(k) { return k || '지역 미정'; }

  function normalizeNeed(r) {
    if (!r) return null;
    var cat = r.cat || 'advisory';
    var side = r.side === 'supply' ? 'supply' : 'demand';
    var services = (r.services || r.items || []).map(function (x) {
      if (typeof x === 'string' && servicesOf(cat).some(function (s) { return s.k === x; })) return x;
      /* 예전(v2) 항목명 → 서비스 코드 추정 */
      var l = servicesOf(cat);
      for (var i = 0; i < l.length; i++) if (x && String(x).indexOf(l[i].label) >= 0) return l[i].k;
      return null;
    }).filter(Boolean);
    if (!services.length) { var first = servicesOf(cat)[0]; if (first) services = [first.k]; }
    return {
      id: r.id || uid('pn'),
      at: r.at || nowIso(),
      side: side,
      cat: cat,
      title: String(r.title || r.name || r.org || (catOf(cat) ? catOf(cat).label : '파트너') || '').slice(0, 120),
      services: services,
      sector: String(r.sector || ''),
      region: String(r.region || ''),
      regions: Array.isArray(r.regions) ? r.regions.slice(0, 20) : (r.region ? [String(r.region)] : []),
      scale: (r.scale === '' || r.scale == null) ? null : Number(r.scale),
      scaleMin: (r.scaleMin === '' || r.scaleMin == null) ? null : Number(r.scaleMin),
      scaleMax: (r.scaleMax === '' || r.scaleMax == null) ? null : Number(r.scaleMax),
      timing: String(r.timing || ''),
      assetId: String(r.assetId || ''),
      assetName: String(r.assetName || r.name || ''),
      org: String(r.org || ''),
      person: String(r.person || ''),
      careers: String(r.careers || ''),
      fee: String(r.fee || ''),
      note: String(r.note || ''),
      contact: {
        name: String((r.contact && r.contact.name) || r.contactName || ''),
        phone: String((r.contact && r.contact.phone) || r.contactPhone || ''),
        email: String((r.contact && r.contact.email) || r.contactEmail || '')
      },
      owner: String(r.owner || ''),
      ownerName: String(r.ownerName || ''),
      mine: r.mine === true,
      verified: String(r.verified || ''),
      status: String(r.status || '등록')
    };
  }

  /* 예전 v2 요청(한쪽 니즈) → 수요자 요청으로 이관 */
  var LEGACY_CAT = {
    finance: 'securities', insurance: 'insurance', expert: 'advisory',
    hotel: 'advisory', logistics: 'advisory', build: 'advisory', broker: 'advisory', etc: 'advisory'
  };
  function migrate() {
    var existing = readArr(K_NEED);
    if (existing.length) return;
    var old = readArr(K_OLD2).concat(readArr(K_OLD1));
    if (!old.length) return;
    var seen = {}, out = [];
    old.forEach(function (r) {
      if (!r) return;
      var cat = LEGACY_CAT[r.cat] || 'advisory';
      var key = (r.at || '') + '|' + (r.assetId || '') + '|' + (r.name || '');
      if (seen[key]) return;
      seen[key] = 1;
      out.push(normalizeNeed({
        at: r.at, cat: cat, side: 'demand', assetId: r.assetId, title: r.name || '물건 미지정',
        assetName: r.name || '', sector: r.sector || '', region: r.region || '',
        services: (r.items || []).slice(0, 6), note: r.note || '', owner: meKey(),
        ownerName: meInfo().name, contact: { name: meInfo().name, phone: '', email: '' }
      }));
    });
    writeArr(K_NEED, out.slice(0, 200));
  }

  function addNeed(rec) {
    var r = normalizeNeed(rec);
    if (!r) return null;
    if (!r.owner) r.owner = meKey();
    if (!r.ownerName) r.ownerName = meInfo().name || r.org || '';
    var arr = readArr(K_NEED);
    arr.unshift(r);
    writeArr(K_NEED, arr.slice(0, 400));
    pushNeed(r);
    return r;
  }
  function updateNeed(id, patch) {
    var arr = readArr(K_NEED), hit = null;
    arr = arr.map(function (r) {
      if (r.id !== id) return r;
      hit = normalizeNeed(Object.assign({}, r, patch || {}, { id: r.id, owner: r.owner }));
      return hit;
    });
    if (hit) { writeArr(K_NEED, arr); pushNeed(hit); }
    return hit;
  }
  function removeNeed(id) {
    var arr = readArr(K_NEED).filter(function (r) { return r.id !== id; });
    writeArr(K_NEED, arr);
    return true;
  }
  function getNeed(id) {
    var arr = readArr(K_NEED);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return normalizeNeed(arr[i]);
    return null;
  }
  function listNeeds(opt) {
    opt = opt || {};
    var arr = readArr(K_NEED).map(normalizeNeed).filter(Boolean);
    if (opt.side) arr = arr.filter(function (r) { return r.side === opt.side; });
    if (opt.cat) arr = arr.filter(function (r) { return r.cat === opt.cat; });
    if (opt.owner) arr = arr.filter(function (r) { return r.owner === opt.owner; });
    arr.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return arr;
  }

  /* ── 연결(connection) — 요청 → 수락('성립') 후 연락처 공개 ── */
  function connKey(demandId, supplyId) { return demandId + '|' + supplyId; }
  function listConn() { return readArr(K_CONN); }
  function getConn(demandId, supplyId) {
    var k = connKey(demandId, supplyId);
    var arr = listConn();
    for (var i = 0; i < arr.length; i++) if (arr[i].key === k) return arr[i];
    return null;
  }
  function connStatus(demandId, supplyId) {
    var c = getConn(demandId, supplyId);
    return c ? c.status : 'none';
  }
  function setConn(demandId, supplyId, status, by) {
    var k = connKey(demandId, supplyId);
    var arr = listConn();
    var hit = null;
    arr = arr.map(function (c) {
      if (c.key !== k) return c;
      hit = Object.assign({}, c, { status: status, updatedAt: nowIso() });
      if (status === '성립') hit.acceptedAt = nowIso();
      return hit;
    });
    if (!hit) {
      hit = { id: uid('pc'), key: k, demandId: demandId, supplyId: supplyId, status: status, by: by || meKey(), at: nowIso(), updatedAt: nowIso() };
      arr.unshift(hit);
    }
    writeArr(K_CONN, arr.slice(0, 400));
    pushConn(hit);
    return hit;
  }

  /* ══════════════════ 3. 자동 매칭 엔진 (100점) ══════════════════ */
  function overlap(a, b) {
    var out = [];
    (a || []).forEach(function (x) { if ((b || []).indexOf(x) >= 0) out.push(x); });
    return out;
  }
  function regionScore(d, s) {
    var want = d.region || '';
    var has = s.regions && s.regions.length ? s.regions : (s.region ? [s.region] : []);
    if (!want || !has.length) return { score: 12, label: '지역 미기재 — 확인 필요' };
    if (has.indexOf('전국') >= 0) return { score: 22, label: '전국 가능' };
    if (has.indexOf(want) >= 0) return { score: 25, label: want + ' 일치' };
    var metro = METRO.indexOf(want) >= 0 && has.some(function (x) { return METRO.indexOf(x) >= 0; });
    if (metro) return { score: 18, label: '수도권 인접(' + has.join('·') + ')' };
    return { score: 6, label: '지역 불일치(' + has.join('·') + ')' };
  }
  function scaleScore(d, s) {
    var v = d.scale;
    if (v == null || isNaN(v)) return { score: 10, label: '규모 미기재' };
    if (s.scaleMin == null && s.scaleMax == null) return { score: 10, label: '규모 조건 없음' };
    var lo = s.scaleMin == null ? 0 : s.scaleMin;
    var hi = s.scaleMax == null ? Infinity : s.scaleMax;
    if (v >= lo && v <= hi) return { score: 20, label: '규모 충족(' + fmtRange(lo, hi) + ')' };
    var near = (v >= lo * 0.8 && v <= hi * 1.2);
    return near ? { score: 13, label: '규모 근접(' + fmtRange(lo, hi) + ')' } : { score: 4, label: '규모 초과(' + fmtRange(lo, hi) + ')' };
  }
  function fmtRange(lo, hi) {
    var a = lo === 0 ? '0' : String(lo);
    var b = hi === Infinity ? '∞' : String(hi);
    return a + '~' + b + '억';
  }
  function extraScore(s) {
    var n = 0, bits = [];
    if (s.verified === '확인') { n += 6; bits.push('확인 파트너'); }
    if (s.careers) { n += 5; bits.push('경력·실적 기재'); }
    if (s.fee) { n += 4; bits.push('보수 기준 공개'); }
    return { score: n, label: bits.length ? bits.join(' · ') : '추가 정보 없음' };
  }
  function score(demand, supply) {
    if (!demand || !supply) return null;
    if (demand.side !== 'demand' || supply.side !== 'supply') return null;
    if (demand.cat !== supply.cat) return null;
    var ov = overlap(demand.services, supply.services);
    if (!ov.length) return null;
    var cover = ov.length / Math.max(1, demand.services.length);
    var svc = { score: Math.round(24 + 16 * cover), label: ov.map(function (k) { return svcLabel(demand.cat, k); }).join(' · ') };
    var reg = regionScore(demand, supply);
    var scl = scaleScore(demand, supply);
    var ext = extraScore(supply);
    var total = svc.score + reg.score + scl.score + ext.score;
    return {
      score: Math.max(0, Math.min(100, total)),
      level: total >= 80 ? '강' : (total >= 60 ? '보통' : '약'),
      parts: { service: svc, region: reg, scale: scl, extra: ext },
      overlap: ov
    };
  }
  function allPairs() {
    var needs = listNeeds();
    var dem = needs.filter(function (r) { return r.side === 'demand'; });
    var sup = needs.filter(function (r) { return r.side === 'supply'; });
    var out = [];
    dem.forEach(function (d) {
      sup.forEach(function (s) {
        var sc = score(d, s);
        if (!sc || sc.score < 45) return;
        var c = getConn(d.id, s.id);
        out.push({
          id: d.id + '|' + s.id, demand: d, supply: s, score: sc.score, level: sc.level,
          parts: sc.parts, overlap: sc.overlap,
          status: c ? c.status : 'none', conn: c || null
        });
      });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  function pairsForNeed(needId) {
    return allPairs().filter(function (p) { return p.demand.id === needId || p.supply.id === needId; });
  }
  function pairsMine() {
    var k = meKey();
    return allPairs().filter(function (p) { return p.demand.owner === k || p.supply.owner === k; });
  }

  /* ── 연락처 공개 판정 — '성립'한 연결의 두 당사자에게만 ── */
  function canSeeContact(demandId, supplyId) { return getConn(demandId, supplyId) != null && getConn(demandId, supplyId).status === '성립'; }
  function contactOf(need) {
    if (!need || !need.contact) return null;
    if (!need.contact.name && !need.contact.phone && !need.contact.email) return null;
    return need.contact;
  }
  function publicNeed(need) {
    if (!need) return null;
    var o = {};
    Object.keys(need).forEach(function (k) { if (k !== 'contact' && k !== 'owner' && k !== 'mine') o[k] = need[k]; });
    o.hasContact = !!contactOf(need);
    /* 상대에게 보이는 이름 — 수요자는 익명, 공급자는 등록한 업체/활동명 */
    o.display = need.side === 'supply'
      ? (need.org || need.person || '개인 전문가')
      : (isMine(need) ? (need.title || '내 요청') : '수요자 ' + (need.region || '') + (need.sector ? ' · ' + sectorLabel(need.sector) : ''));
    return o;
  }
  function sectorLabel(k) {
    for (var i = 0; i < PARTNER_SECTORS.length; i++) if (PARTNER_SECTORS[i].k === k) return PARTNER_SECTORS[i].label;
    return k || '';
  }

  /* ══════════════════ 3-B. 파트너 플레이어(업권별 법인) — 기본 풀 + 추가·수정·삭제 ══════════════════
     2026-12-20 추가.
     · 기본 풀 = PARTNER_CATEGORIES[].pool (partners-data.js 내장).
     · 화면에서 ➕ 추가 / ✏️ 수정 / 🗑 삭제 한 내용은 이 브라우저(K_PLAYER)에 저장합니다.
       기본 항목을 수정하면 같은 id 로 덮어쓰고, 삭제하면 deleted(톰스톤)로 남겨
       새로고침해도 다시 나타나지 않게 합니다.
     · 연락처(전화·이메일·메모)는 표시 단계에서 관리자만 봅니다(partners-ui.js). */
  var K_PLAYER = PREFIX + ':partner-player:v1';
  function normPlayer(r, cat) {
    if (!r) return null;
    var c = r.contact || {};
    return {
      id: r.id || uid('pl'), cat: cat || r.cat || '',
      name: String(r.name || r.t || '').slice(0, 120),
      field: String(r.field || '').slice(0, 300),
      track: String(r.track || '').slice(0, 700),
      src: String(r.src || '').slice(0, 200),
      confirmed: r.confirmed === true,
      custom: r.custom === true,
      contact: {
        dept: String(c.dept || '').slice(0, 120),
        phone: String(c.phone || '').slice(0, 60),
        email: String(c.email || '').slice(0, 140),
        memo: String(c.memo || '').slice(0, 700)
      },
      updatedAt: r.updatedAt || ''
    };
  }
  function defaultPlayers(cat) {
    var c = catOf(cat); if (!c) return [];
    return (c.pool || []).map(function (r, i) {
      var id = r.id || ('d-' + cat + '-' + i);
      return normPlayer({
        id: id, cat: cat, name: r.t || r.name || '', field: r.field || r.n || '', track: r.track || r.ex || '',
        src: r.src || '', confirmed: r.confirmed !== false, custom: false, contact: r.contact || {}
      }, cat);
    });
  }
  function readPlayerStore() { return readArr(K_PLAYER).filter(function (r) { return r && r.id; }); }
  function isDefaultPlayerId(id) {
    for (var i = 0; i < PARTNER_CATEGORIES.length; i++) {
      var cat = PARTNER_CATEGORIES[i].key;
      if (defaultPlayers(cat).some(function (p) { return p.id === id; })) return cat;
    }
    return '';
  }
  function listPlayers(cat) {
    var store = readPlayerStore(), byId = {};
    store.forEach(function (r) { byId[r.id] = r; });
    var defs = defaultPlayers(cat);
    var out = defs.map(function (p) {
      var o = byId[p.id];
      if (!o) return p;
      if (o.deleted) return null;
      return normPlayer(Object.assign({}, p, o, { id: p.id, cat: p.cat, custom: false, confirmed: p.confirmed }), p.cat);
    }).filter(Boolean);
    var seen = {}; defs.forEach(function (p) { seen[p.id] = 1; });
    store.forEach(function (r) {
      if (!r || r.cat !== cat || !r.custom || r.deleted || seen[r.id]) return;
      out.push(normPlayer(r, cat));
    });
    return out;
  }
  function getPlayer(id) {
    var store = readPlayerStore();
    for (var i = 0; i < store.length; i++) if (store[i].id === id) return store[i].deleted ? null : normPlayer(store[i], store[i].cat);
    var arr = [];
    PARTNER_CATEGORIES.forEach(function (c) { arr = arr.concat(defaultPlayers(c.key)); });
    for (var j = 0; j < arr.length; j++) if (arr[j].id === id) return arr[j];
    return null;
  }
  function savePlayer(rec) {
    var r = rec || {};
    var cat = r.cat || (r.id ? isDefaultPlayerId(r.id) : '');
    if (!cat) return null;
    var defs = defaultPlayers(cat);
    var def = r.id ? (defs.filter(function (p) { return p.id === r.id; })[0] || null) : null;
    var id = def ? def.id : (r.id || uid('pl'));
    var base = def || { confirmed: false };
    var n = normPlayer(Object.assign({}, base, r, { id: id, cat: cat, custom: !def, confirmed: def ? def.confirmed : (r.confirmed === true), deleted: false }), cat);
    n.updatedAt = nowIso();
    var arr = readPlayerStore(), hit = false;
    arr = arr.map(function (x) { if (x.id === id) { hit = true; return Object.assign({}, x, n); } return x; });
    if (!hit) arr.unshift(n);
    writeArr(K_PLAYER, arr.slice(0, 400));
    return n;
  }
  function removePlayer(id) {
    var defCat = isDefaultPlayerId(id);
    var arr = readPlayerStore().filter(function (x) { return x.id !== id; });
    if (defCat) arr.unshift({ id: id, cat: defCat, deleted: true, at: nowIso() });
    writeArr(K_PLAYER, arr.slice(0, 400));
    return true;
  }

  /* ══════════════════ 4. 서버 어댑터 (있으면 사용) ══════════════════ */
  var STORE = {
    server: false,
    /* 예전 이름 호환 — 이제 '니즈' 목록입니다 */
    list: function (cat) { return listNeeds(cat ? { cat: cat } : null); },
    count: function (cat) { return listNeeds(cat ? { cat: cat } : null).length; },
    add: function (rec) { return addNeed(rec); },
    needs: listNeeds,
    addNeed: addNeed,
    updateNeed: updateNeed,
    removeNeed: removeNeed,
    getNeed: getNeed,
    listConn: listConn,
    getConn: getConn,
    connStatus: connStatus,
    setConn: setConn,
    logContact: logContact,
    sync: function (cb) {
      if (!SYNC_URL) { if (cb) cb({ ok: false, reason: 'no_sync' }); return; }
      var u = SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + 'type=partner_needs&token=' + encodeURIComponent(token());
      fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok || !Array.isArray(j.items)) { if (cb) cb({ ok: false }); return; }
        var local = readArr(K_NEED), seen = {}, added = 0;
        local.forEach(function (x) { seen[x.id] = 1; });
        j.items.forEach(function (it) {
          if (!it || !it.id || seen[it.id]) return;
          local.push(normalizeNeed(it)); added++;
        });
        writeArr(K_NEED, local.slice(0, 400));
        STORE.server = true;
        if (cb) cb({ ok: true, added: added, total: local.length });
      }).catch(function () { if (cb) cb({ ok: false }); });
    }
  };
  function pushNeed(rec) {
    if (!SYNC_URL) return;
    try {
      fetch(SYNC_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'partner_need_save', token: token(), rec: rec })
      }).then(function (r) { return r.json(); }).then(function (j) {
        STORE.server = !!(j && j.ok);
        try { window.dispatchEvent(new CustomEvent('partner:sync', { detail: { ok: STORE.server } })); } catch (e) { /* noop */ }
      }).catch(function () { STORE.server = false; });
    } catch (e) { STORE.server = false; }
  }
  /* 연락처 열람 감사 로그 — 서버가 붙어 있을 때만 남습니다(선택) */
  function logContact(needId, detail) {
    if (!SYNC_URL) return;
    try {
      fetch(SYNC_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'partner_log_contact', token: token(), need_id: needId, detail: detail || '' })
      }).catch(function () { /* noop */ });
    } catch (e) { /* noop */ }
  }
  function pushConn(c) {
    if (!SYNC_URL) return;
    try {
      fetch(SYNC_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'partner_connect', token: token(), demand_id: c.demandId, supply_id: c.supplyId, status: c.status })
      }).catch(function () { /* noop */ });
    } catch (e) { /* noop */ }
  }

  migrate();

  window.NAI_PARTNERS = {
    asOf: '2027-01-02',
    version: 8,
    categories: PARTNER_CATEGORIES,
    players: {
      list: listPlayers, get: getPlayer, save: savePlayer, remove: removePlayer, defaults: defaultPlayers
    },
    category: catOf,
    servicesOf: servicesOf,
    svcLabel: svcLabel,
    regions: REGIONS,
    sectors: PARTNER_SECTORS,
    sectorLabel: sectorLabel,
    hotelOperators: HOTEL_OPERATORS,
    hotelContracts: HOTEL_CONTRACTS,
    store: STORE,
    meKey: meKey,
    meInfo: meInfo,
    isMine: isMine,
    match: {
      score: score,
      all: allPairs,
      forNeed: pairsForNeed,
      mine: pairsMine
    },
    privacy: {
      canSeeContact: canSeeContact,
      contactOf: contactOf,
      publicNeed: publicNeed
    },
    /* 예전 이름 호환 */
    list: function () { return listNeeds(); },
    add: function (rec) { return addNeed(rec); }
  };
})();
