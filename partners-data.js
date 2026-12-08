/* =========================================================================
   딜브릿지 — partners-data.js  (🧩 파트너 매칭 종류별 카테고리, 2026-12-08)
   -------------------------------------------------------------------------
   ① 종류별 큰 카드 8개 — 요청 가능 항목·후보 파트너 풀·진행 건수
   ② 호텔 운영사 표 — 국내외 오퍼레이터 14곳 (공개 자료로 확인한 운영 방식)
   ③ 요청 저장 — localStorage + 서버(?type=partner_requests) 어댑터
      (서버 스펙: docs/파트너_매칭_서버_패치.md — 이 환경은 Apps Script 편집 권한이
       없어 배포하지 않았습니다. 서버가 응답하면 자동으로 서버 저장으로 바뀝니다.)

   원칙
   · 수치·수수료는 공개 자료로 확인된 것만 적고, 확인되지 않은 값은 비웁니다.
   · 파트너 풀의 사업자명은 '업권 예시'입니다 — NAI Korea와의 제휴·수임 관계를
     뜻하지 않습니다. 확인된 자문사만 따로 '확인' 으로 표기합니다.
   · 카테고리 이름·순서를 바꾸려면 아래 PARTNER_CATEGORIES 배열만 고치면 됩니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var PREFIX = CFG.STORAGE_PREFIX || 'nai-map';
  var SYNC_URL = CFG.SYNC_URL || '';
  var K_REQ = PREFIX + ':partner-req:v2';
  var K_REQ_OLD = PREFIX + ':partner-req:v1';
  var K_TOKEN = PREFIX + ':token:v1';
  function token() { try { return localStorage.getItem(K_TOKEN) || ''; } catch (e) { return ''; } }

  /* ══════════════════ 1. 카테고리 8종 (관리자 편집 지점) ══════════════════ */
  var PARTNER_CATEGORIES = [
    { key: 'finance', icon: '💰', label: '금융',
      line: '대출 · 리파이낸싱 · PF · 브릿지 — 금융주선사 · 은행',
      wants: '자금이 필요한 쪽(차주·시행사)과 공급하는 쪽(은행·증권 PF·보험사)을 함께 붙입니다.',
      items: ['개발 PF', '담보대출(선순위)', '담보대출(중순위)', '브릿지론', '리파이낸싱',
        '메자닌·우선주', '에쿼티·공동투자', '금융주선(주관)'],
      guides: ['LTV·금리·기간·중도상환수수료 4개가 정해져야 비교가 됩니다.',
        '감정평가서·임대차계약서·도급내역이 없으면 조건부 검토만 가능합니다.',
        '금융기관 실체 진위확인(3단계)·12개월 재확인 게이트를 통과한 곳만 LOI·LOC를 인정합니다.'],
      link: { view: 'finance', label: '💰 금융·자금 마켓 열기' },
      pool: [
        { t: '은행', n: '시중·특수은행 부동산금융부', ex: 'KB국민 · 신한 · 하나 · 우리 · NH농협 · IBK기업 · KDB산업은행' },
        { t: '증권사', n: 'PF 주선·구조화(SI·FI 배분)', ex: '미래에셋 · 한국투자 · NH투자 · KB · 신한 · 메리츠증권' },
        { t: '보험사', n: '장기 고정금리 대출', ex: '삼성생명 · 교보생명 · 한화생명 등 생보사' },
        { t: '저축은행·캐피탈', n: '중순위·브릿지 단기 자금', ex: '업권 단위 접근 — 개별 조건 확인 필요' },
        { t: '자산운용', n: '에쿼티·공동투자·블라인드펀드', ex: '이지스 · 코람코 · 마스턴 · KB자산운용' }
      ] },

    { key: 'insurance', icon: '🛡️', label: '보험 견적',
      line: '화재 · 종합 · 임대보증 — 손해보험사 · 보험대리점',
      wants: '물류센터·오피스·호텔의 재산손해와 배상책임을 한 번에 견적 비교합니다.',
      items: ['재산종합보험(화재 포함)', '화재보험', '배상책임·시설물', '기계보험·기계손해',
        '휴업손해보험', 'CAR·EAR(공사·조립)', '임대보증보험', 'PM·FM 인력'],
      guides: ['재조달가액 산정자료(감정평가서·원가산정서)가 보험료를 좌우합니다.',
        '화주 재고(타인소유물) 특약과 온도변화 손해 담보 여부를 먼저 정하세요.',
        '보험사 담당자 주소·견적 금액은 확인된 값만 넣습니다 — 지어내지 않습니다.'],
      link: { view: 'insurance', label: '🛡️ 보험 견적 화면 열기' },
      pool: [
        { t: '손해보험사', n: '기업성(재산종합·화재) 인수', ex: '메리츠화재 · 흥국화재 · 삼성화재 · 현대해상 · KB손보 · DB손보 · 한화손보 · 롯데손보 · NH농협손보' },
        { t: '보험대리점(GA)', n: '복수 보험사 비교 견적', ex: '대형 GA·법인대리점 — 담당자 확인 후 등록' },
        { t: '손해사정', n: '사고·손해액 산정', ex: '손해사정법인' },
        { t: '특약 자문', n: '화주 재고·냉동 특약 설계', ex: '보험중개법인' }
      ] },

    { key: 'expert', icon: '⚖️', label: '전문가',
      line: '법무 · 세무 · 회계 · 감정평가 · 기술사 · 환경',
      wants: '실사·계약·가치산정처럼 딜 성립을 좌우하는 전문 검토를 붙입니다.',
      items: ['법무(계약·권리분석·분쟁)', '세무·회계 실사', '감정평가', '기술사(구조·설비)',
        '환경·석면·토양', '교통영향·인허가', '시장조사·타당성', '법정관리·회생 자문'],
      guides: ['감정평가는 시가·담보·보상 목적에 따라 기준이 다릅니다 — 목적을 먼저 적으세요.',
        '권리분석은 등기부·건축물대장·토지이용계획확인원 3종이 있어야 합니다.',
        '기술사·환경 검토는 리모델링·용도변경 때 보수비 추정의 근거가 됩니다.'],
      link: null,
      pool: [
        { t: '법무법인', n: '부동산·건설·기업자문', ex: '김·장 · 광장 · 세종 · 태평양 · 율촌' },
        { t: '회계법인', n: '실사·세무·거래구조', ex: '삼정KPMG · 삼일PwC · 딜로이트안진 · EY한영', confirmed: true },
        { t: '감정평가법인', n: '시가·담보·보상 평가', ex: '삼일 · 한국 · 대한 · 나라 · 신한감정평가법인' },
        { t: '기술사사무소', n: '구조·설비·소방·환경', ex: '건설기술인협회 등록 기술사사무소' }
      ] },

    { key: 'hotel', icon: '🏨', label: '호텔 운영사',
      line: '오퍼레이터 · 브랜드 — 위탁경영 · 프랜차이즈 · 기술용역',
      wants: '호텔·리조트 개발·전환 물건에 운영사(오퍼레이터)와 브랜드를 붙이고 계약 구조를 비교합니다.',
      items: ['위탁운영(운영사 선정)', '브랜드 라이선스(프랜차이즈)', '기술용역(TSA·개관 전 점검)',
        'F&B 위탁·식음 컨설팅', '객실 하우스키핑 위탁', '예약·유통(브랜드 세일즈)',
        '운영사·브랜드 비교 평가', '임대차(리스) 구조 검토'],
      guides: ['위탁운영은 기본료(매출 대비) + 인센티브(이익 대비) 구조 — 개별 수수료는 계약 비밀이라 공개 자료로 비교할 수 없습니다.',
        '브랜드 라이선스와 위탁운영은 계약 기간·해지·성과보증 조건이 다릅니다(글로벌 체인 통상 10~30년).',
        '개관 전 TSA(기술용역)는 설계 단계에 붙여야 객실·F&B 동선과 공사비가 잡힙니다.',
        '국내 사업자는 자체 브랜드 직영이 많아 브랜드 로열티 부담이 없고, 글로벌 체인은 예약·멤버십 유통이 강점입니다.'],
      link: null,
      pool: [] },

    { key: 'logistics', icon: '🏭', label: '물류 운영사',
      line: 'AMC · 임대 · PM, 화주 유치',
      wants: '물류센터의 자산관리(AMC)·시설운영(PM·FM)과 화주 유치를 붙입니다.',
      items: ['AMC(자산관리)', 'PM·FM(시설·미화·경비)', '화주 유치(임차 마케팅)', '선임차(Pre-lease) 매칭',
        '냉동·냉장 운영사', '풀필먼트(3PL) 운영사', '임대차 관리·갱신', '부동산 종합관리'],
      guides: ['화주 유치는 층고·하중·램프·도크 수와 온도대가 먼저 맞아야 성사됩니다.',
        'AMC는 자산의 임대·매각·운영을 함께 보는 쪽이 유리합니다 — 위탁 범위를 계약서에 명시하세요.',
        '냉동·냉장은 설비 노후도와 온도 이력 관리 주체를 정해야 합니다.'],
      link: { view: 'demand', label: '📦 화주 수요 보기', acl: 'demand' },
      pool: [
        { t: 'AMC·자산운용', n: '물류센터 자산관리·임대', ex: '이지스 · 코람코 · 마스턴 · KB자산운용 · 캡스톤' },
        { t: '개발·운영', n: '물류센터 개발·운영', ex: 'ESR켄달스퀘어 등 물류 전문 개발사' },
        { t: 'PM·FM', n: '시설·미화·경비·주차', ex: '한화호텔앤드리조트 에스테이트(부동산 종합관리) · 에스원' },
        { t: '3PL·풀필먼트', n: '화주 운영 대행', ex: 'CJ대한통운 · 롯데글로벌로지스 · 쿠팡로지스틱스서비스' },
        { t: '화주 유치', n: '임차 매칭·TR', ex: 'NAI Korea 물류TF(사내) — 화주 수요 DB 운용', confirmed: true }
      ] },

    { key: 'build', icon: '🏗️', label: '설계·CM·시공',
      line: '건축설계 · 감리 · 시공사 · 리모델링',
      wants: '개발·리모델링의 설계·감리·시공과 공사비 검토를 붙입니다.',
      items: ['건축설계(개발·호텔·물류)', 'CM(건설사업관리)', '감리', '시공사(도급)',
        '리모델링·인테리어', '구조·설비 엔지니어링', '인허가 대행', '개략공사비 산정'],
      guides: ['설계·시공을 한 번에 묶으면 공사비 비교가 어렵습니다 — 턴키 여부를 먼저 정하세요.',
        '호텔·물류는 용도별 표준면적·모듈이 있어 개략설계(가설계)로 사업성을 먼저 봅니다.',
        '감리는 시공사와 분리된 업체여야 인허가·준공에서 문제가 없습니다.'],
      link: null,
      pool: [
        { t: '종합건축사사무소', n: '개발·오피스·호텔 설계', ex: '희림 · 해안 · 삼우 · 창조 · 간삼 · 정림' },
        { t: 'CM·감리', n: '공정·원가·품질 관리', ex: '한미글로벌 · 건원CM · 감리전문회사' },
        { t: '시공사', n: '도급·턴키', ex: '삼성물산 · 현대건설 · 대우건설 · GS건설 · DL이앤씨 · 롯데건설 · 포스코이앤씨' },
        { t: '전문 엔지니어링', n: '구조·설비·소방·친환경 인증', ex: '설비·소방 엔지니어링사, 녹색건축 인증기관' }
      ] },

    { key: 'broker', icon: '🧑‍💼', label: '중개·자문',
      line: '매각 · 임대 자문사 (확인된 명부)',
      wants: '매각·매입·임대 주관 자문사를 붙입니다 — 자문사 딜·VDR과 연결됩니다.',
      items: ['매각 주관', '매입 자문', '임대(LM) 주관', '투자자 유치·마케팅',
        'IM·티저 작성', '가격·밸류에이션 자문', 'TR(임차인 대표)', '공동 자문(컨소시엄)'],
      guides: ['매각·매입 양쪽을 동시에 수임하면 이해상충입니다 — 수임 범위를 먼저 확인하세요.',
        '자문사 선정은 RFP → 제안서 평가 → 우협 순서로 남깁니다(🧾 자문사 딜룸).',
        '국내 자문사는 오피스·물류 실적, 글로벌 자문사는 외국인 투자자 접근성에서 강점이 갈립니다.'],
      link: { view: 'advise', label: '🧾 자문사 딜 열기', acl: 'advise' },
      pool: [] },

    { key: 'etc', icon: '🤝', label: '기타 파트너',
      line: 'DC · 골프 · 리테일 · 시니어 · ESG',
      wants: '위 7개에 들어가지 않는 운영·자문 파트너를 붙입니다.',
      items: ['데이터센터 운영사·앵커 임차', '골프장 위탁운영', '리테일·F&B 운영사', '시니어·요양 운영사',
        '주차·전기차 충전 인프라', '보안·방재', 'ESG·인증·탄소', '기타(직접 입력)'],
      guides: ['운영사가 바뀌면 임차인·이용자와의 계약 승계 범위를 먼저 정해야 합니다.',
        '시니어·리테일은 운영사 브랜드가 임대료와 분양가에 직접 영향을 줍니다.',
        '기타 항목은 요청 사항에 구체적으로 적어 주세요 — 담당자가 파트너를 찾아 붙입니다.'],
      link: null,
      pool: [
        { t: '데이터센터', n: 'DC 운영·앵커 임차', ex: 'KT클라우드 · LG CNS · 네이버클라우드' },
        { t: '골프·리조트', n: '골프장 위탁운영', ex: '한화호텔앤드리조트(3개 CC) · 조선호텔앤리조트(트리니티·자유CC)' },
        { t: '시니어', n: '시니어 레지던스 운영', ex: '롯데호텔앤리조트 VL · SOYO HANNAM by PARNAS' },
        { t: '리테일·F&B', n: '상업시설 운영·식음', ex: '호텔 계열 식음법인·F&B 운영사' },
        { t: '인프라', n: '주차·충전·보안·방재', ex: '주차장 운영사 · 전기차 충전사업자 · 시설보안사' }
      ] }
  ];

  /* ══════════════════ 2. 호텔 운영사 표 (공개 자료 확인분) ══════════════════
     수수료·객실 수는 공개된 것만. 개별 계약 조건은 비공개입니다. */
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
      note: '본사 공식 안내: 프랜차이즈 로열티 통상 객실매출의 5~6%, 위탁 기본료는 총매출의 1~3% + 인센티브. 성숙시장(미주·유럽)은 프랜차이즈, 신흥시장(중국)은 위탁경영이 주류. 국내: 그랜드 인터컨티넨탈 서울 파르나스(파르나스호텔 소유·운영).',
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

  /* 호텔 계약 구조 — 요청서에서 고르는 항목 */
  var HOTEL_CONTRACTS = [
    { k: '위탁경영(Management Agreement)', d: '소유는 사업주, 운영은 운영사. 기본료(매출)+인센티브(이익) 구조가 일반적이며 성과보증·해지 조건이 핵심.' },
    { k: '프랜차이즈(브랜드 라이선스)', d: '사업주가 직접 운영하고 브랜드·예약·멤버십만 사용. 로열티는 객실매출 비율이 일반적.' },
    { k: '임대차(Lease)', d: '운영사가 임차료를 내고 직접 손익을 갖는 구조. 고정임대와 매출·이익 연동 변동임대가 있습니다.' },
    { k: '기술용역(TSA)', d: '개관 전 설계·시공 자문과 개관 후 초기 운영 점검. 브랜드 계약과 별도로 붙는 경우가 많습니다.' },
    { k: 'F&B·객실 위탁', d: '식음·하우스키핑·스파 등 부분 위탁. 호텔 전체 계약과 분리해 단가를 비교할 수 있습니다.' },
    { k: '소프트 브랜드(컬렉션)', d: '개성은 유지하고 유통·멤버십만 붙이는 방식(오토그래프·럭셔리 컬렉션·BW 프리미어 등).' }
  ];

  /* ══════════════════ 3. 요청 저장소 (localStorage + 서버 어댑터) ══════════════════ */
  function readArr(k) {
    try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function writeArr(k, arr) { try { localStorage.setItem(k, JSON.stringify(arr)); } catch (e) { /* noop */ } }

  /* 예전(v1) 기록 — types 문자열만 있어 카테고리를 추정해 옮깁니다 */
  var CAT_BY_KEYWORD = [
    ['대출', 'finance'], ['금융', 'finance'], ['브릿지', 'finance'], ['PF', 'finance'],
    ['보험', 'insurance'],
    ['법무', 'expert'], ['감정', 'expert'], ['회계', 'expert'], ['세무', 'expert'],
    ['호텔', 'hotel'], ['운영', 'hotel'],
    ['PM', 'logistics'], ['FM', 'logistics'], ['임차인', 'logistics'], ['화주', 'logistics'],
    ['설계', 'build'], ['엔지니어링', 'build'], ['시공', 'build'],
    ['매수자', 'broker'], ['매각', 'broker'], ['자문', 'broker']
  ];
  function guessCat(types) {
    var t = (types || []).join(' ');
    for (var i = 0; i < CAT_BY_KEYWORD.length; i++) {
      if (t.indexOf(CAT_BY_KEYWORD[i][0]) >= 0) return CAT_BY_KEYWORD[i][1];
    }
    return 'etc';
  }
  function normalize(r) {
    if (!r) return null;
    return {
      id: r.id || ('preq-' + (r.at || '') + '-' + Math.random().toString(36).slice(2, 7)),
      at: r.at || '',
      cat: r.cat || guessCat(r.items || r.types),
      assetId: r.assetId || '',
      name: r.name || '',
      sector: r.sector || '',
      items: r.items || r.types || [],
      note: r.note || '',
      status: r.status || '접수'
    };
  }
  function migrate() {
    var old = readArr(K_REQ_OLD);
    if (!old.length) return;
    var cur = readArr(K_REQ);
    var has = {};
    cur.forEach(function (x) { has[x.at + '|' + x.assetId] = 1; });
    old.forEach(function (r) {
      if (has[r.at + '|' + r.assetId]) return;
      cur.push(normalize(r));
    });
    writeArr(K_REQ, cur.slice(0, 200));
  }

  var STORE = {
    server: false,          /* 서버 저장 성공 여부(배지 표시용) */
    list: function (cat) {
      var arr = readArr(K_REQ).map(normalize).filter(Boolean);
      arr.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      return cat ? arr.filter(function (r) { return r.cat === cat; }) : arr;
    },
    count: function (cat) { return STORE.list(cat).length; },
    add: function (rec) {
      var r = normalize(rec);
      var arr = readArr(K_REQ);
      arr.unshift(r);
      writeArr(K_REQ, arr.slice(0, 200));
      STORE.push(r);
      return r;
    },
    /* 서버 저장 — 실패해도 로컬 기록은 남습니다 */
    push: function (rec) {
      if (!SYNC_URL) return;
      try {
        fetch(SYNC_URL, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'partner_request_save', token: token(), rec: rec })
        }).then(function (r) { return r.json(); }).then(function (j) {
          STORE.server = !!(j && j.ok);
          try { window.dispatchEvent(new CustomEvent('partner:sync', { detail: { ok: STORE.server } })); } catch (e) { /* noop */ }
        }).catch(function () { STORE.server = false; });
      } catch (e) { STORE.server = false; }
    },
    /* 서버에 쌓인 요청을 받아 로컬과 합칩니다 */
    sync: function (cb) {
      if (!SYNC_URL) { if (cb) cb({ ok: false, reason: 'no_sync' }); return; }
      var u = SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + 'type=partner_requests&token=' + encodeURIComponent(token());
      fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok || !Array.isArray(j.items)) { if (cb) cb({ ok: false }); return; }
        var local = readArr(K_REQ);
        var seen = {};
        local.forEach(function (x) { seen[(x.at || '') + '|' + (x.assetId || '')] = 1; });
        var added = 0;
        j.items.forEach(function (it) {
          var r = normalize(it);
          if (!r) return;
          var key = r.at + '|' + r.assetId;
          if (seen[key]) return;
          local.push(r); added++;
        });
        writeArr(K_REQ, local.slice(0, 200));
        STORE.server = true;
        if (cb) cb({ ok: true, added: added, total: local.length });
      }).catch(function () { if (cb) cb({ ok: false }); });
    }
  };
  migrate();

  function category(key) {
    for (var i = 0; i < PARTNER_CATEGORIES.length; i++) if (PARTNER_CATEGORIES[i].key === key) return PARTNER_CATEGORIES[i];
    return null;
  }

  window.NAI_PARTNERS = {
    asOf: '2026-12-08',
    categories: PARTNER_CATEGORIES,
    hotelOperators: HOTEL_OPERATORS,
    hotelContracts: HOTEL_CONTRACTS,
    store: STORE,
    category: category,
    /* 예전 shell.js 가 쓰던 이름 — 호환 */
    list: function () { return STORE.list(); },
    add: function (rec) { return STORE.add(rec); }
  };
})();
