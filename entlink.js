/* =========================================================================
   딜브릿지 — entlink.js  (2026-12-08 v2)
   아티클 본문의 고유명사를 물건·자문사·운용사·매도인·매수자 화면으로 잇습니다.

   - 물건    : 자산 DB(공개 필드)의 명칭과 '괄호 앞' 명칭
   - 자문사  : advisordata.js 의 자문사명·약칭
   - 운용사  : 자산 DB owner_amc 의 운용사·소유주 명칭(브랜드 단위)
   - 매도인·매수자 : 자산 DB facts 의 매도인·매수인 항목과 자문사 딜의 매도인

   원칙
   · 공개 필드만 씁니다. 내부 코멘트·연락처·비공개 메모는 링크·패널에 넣지 않습니다.
     (임차인(tenants) 칸에는 담당자 이름·메일이 섞여 있어 색인·표시에 쓰지 않습니다.)
   · 자문사 딜·만기 예상 목록은 기존 권한(naiMap.canView('advise'))을 그대로 따릅니다.
   · 긴 이름 우선(최장 일치), 한 엔터티는 첫 1~2회만, 너무 흔한 이름은 제외합니다.
   · HTML 본문은 태그를 건드리지 않고 텍스트 노드만 치환합니다.

   2026-12-08 수정 (링크가 안 걸리던 원인)
   · 색인을 처음 만든 뒤 그대로 재사용해서, 물건 DB(state.assets 6.8MB)가 도착하기
     전에 아티클을 열면 '빈 색인'이 굳어 그 세션 내내 링크가 하나도 걸리지 않았습니다.
     → 자산 목록 지문(sig)이 바뀌면 색인을 다시 만들고, 빈 색인으로 본문을 그린
       경우 물건 DB 가 도착하는 순간 열려 있는 본문에 링크를 다시 답니다.

   2026-12-18 보완 (물건 연결 누락)
   · 색인 키를 공백 제거(압축)해 '신라스테이 천안' ↔ '신라스테이천안', '클럽디 보은CC' ↔
     '클럽디보은CC' 같은 띄어쓰기 차이를 흡수하고, 3글자 물건명(센터원 등)을 허용합니다
     (한글 경계 검사로 '센터원홀딩스' 같은 다른 단어 내부 오탐은 막습니다).
   · 자문사 딜·만기 예상(advisordata deals·expectedDeals)의 이름을 asset_id 가 있으면
     그 물건으로, 없으면 'deal' 엔티티(공개 필드만 보여 주는 패널)로 연결합니다.
   · 브랜드 약칭은 계속 막되 전체 법인명 운용사(신한자산신탁·케펠자산운용 등)는 링크합니다.
   · 반복 링크 한도 상향(물건 1→2회, 그 외 2→3회, 합계 80→120회).
   ========================================================================= */
(function () {
  'use strict';

  var VER = '20261219a';
  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(m, err) { if (window.naiToast) window.naiToast(m, err); }
  function canView(v) {
    return !!(window.naiMap && window.naiMap.canView) ? window.naiMap.canView(v) : false;
  }

  /* ───────────── 색인에서 빼는 이름 ───────────── */
  /* 물건으로 보기 어려운 일반명사·지역+사옥 표기 */
  var SKIP_NAMES = {
    '물류센터': 1, '복합시설': 1, '임대주택': 1, '관광호텔': 1, '물류1센터': 1, '선매입': 1,
    '창고': 1, '미확인': 1, '확인 필요': 1, '외': 1, '기타': 1, '단층건물': 1,
    '국내 물류센터': 1, '여의도 사옥': 1, '구리 사옥': 1, '노원 사옥': 1, '중동 사옥': 1,
    '평촌 사옥': 1, '이천 복합': 1, '세종 사옥': 1,
    /* 2026-12-18 — 시설 일반명사(공백 변형 매칭에서 오탐이 나기 쉬운 이름) */
    '저온물류센터': 1, '상온물류센터': 1, '풀필먼트센터': 1, '근린생활시설': 1,
    '복합업무지원센터': 1, '데이터센터': 1, '오피스빌딩': 1
  };
  /* 운용사 브랜드(접미사 제거)로 쓰지 않을 이름 — 금융그룹·계열 공통 브랜드 */
  var SKIP_BASES = {
    '신한': 1, 'KB': 1, 'NH': 1, 'NH농협': 1, '하나': 1, '우리': 1, '롯데': 1, '현대': 1,
    '삼성': 1, '한화': 1, '교보': 1, '대신': 1, '메리츠': 1, '한국': 1, '국민': 1, '농협': 1,
    'IBK': 1, 'DB': 1, 'CJ': 1, 'SK': 1, 'GS': 1, '코리아': 1, '한국토지': 1, '대한토지': 1,
    'PFV': 1, 'MDM': 1, 'CAC': 1, 'PIA': 1, 'YNP': 1, 'BNK': 1, 'DGB': 1
  };
  /* 3글자 브랜드는 널리 쓰이는 고유 브랜드만 허용 */
  var OK_BASE3 = { '코람코': 1, '마스턴': 1, '캡스톤': 1, '퍼시픽': 1, '무궁화': 1 };

  /* 매도인·매수자 — 자산 DB facts 라벨(정확히 이 이름일 때만 값이 회사명입니다) */
  var ROLE_OF_LABEL = {
    '매도인': '매도인', '매도자': '매도인', '매도': '매도인', '매도측': '매도인', '매각자': '매도인',
    '매수자': '매수자', '매수인': '매수자', '매수': '매수자', '매수측': '매수자', '인수자': '매수자',
    '매수인·투자자(예상)': '매수자', '매수인(예상)': '매수자', '매수인·투자자': '매수자',
    /* 시행·운영·임차 — 값이 회사명인 라벨만 (임차인·주요 임차인 칸은 담당자 연락처가 섮여 있어 제외) */
    '시행': '시행', '시행사': '시행', '시행사(위탁자)': '시행',
    '운영': '운영', '운영사': '운영', '임차': '임차'
  };
  /* 이름 조각에서 빼는 일반어 */
  var PARTY_STOP = {
    '사모펀드': 1, '일반사모': 1, '신탁재산': 1, '매도자': 1, '매수자': 1, '매도인': 1, '매수인': 1,
    '컨소시엄': 1, '추정': 1, '예상': 1, '참여': 1, '단독': 1, '공동': 1, '공동개발': 1,
    '개발': 1, '펀드': 1, '리츠': 1, '투자자': 1, '관계사': 1, '운영': 1, '미공개': 1,
    '확인 필요': 1, '외': 1, '등': 1, '측': 1, '시행사': 1, '시공사': 1, '보통주': 1,
    '종류주': 1, '지분': 1, '매입': 1, '매각': 1, '인수': 1, '운용': 1, '소유': 1, '신탁': 1,
    '세일즈앤리스백': 1, '회생': 1, '대표': 1, '본사': 1, '지주': 1, '미확인': 1, '알에스': 1,
    /* 건물·사업 일반명사 — 당사자 이름으로 쓰지 않습니다 */
    '물류센터': 1, '물류창고': 1, '데이터센터': 1, '오피스': 1, '빌딩': 1, '타워': 1,
    '사옥': 1, '호텔': 1, '리조트': 1, '공장': 1, '부지': 1, '센터': 1, '창고': 1,
    '블라인드펀드': 1, '대출': 1, 'SPC': 1, '선정': 1, '자문': 1, '매각자문': 1, '주관': 1,
    '부동산': 1, '사업': 1, '개발사업': 1, '신축': 1, '증설': 1, '리모델링': 1, '투자': 1,
    '출자': 1, '주식': 1, '매입가': 1, '매각가': 1, '감정가': 1, '공매': 1, '경매': 1,
    '선매매': 1, '선매입': 1, '경쟁입찰': 1, '자본금': 1, '엑시트': 1, '해브펀': 1,
    '투자신탁': 1, '모투자신탁': 1, '일반사모부동산모투자신탁': 1, '매입처': 1, '매각처': 1,
    '책임임차': 1, '블라인드': 1, '세일앤리스백': 1, '업무협약': 1, '모노그램': 1, '전면': 1,
    '시행사주': 1, '연수원': 1, '워크아웃': 1, '리파이낸싱': 1
  };
  /* 조사(과·와·은·는 …)로 끝나는 조각은 회사명이 아니라 문장 조각입니다 */
  var PARTY_PARTICLE = /(부터|까지|보다|에서|에게|으로|과|와|은|는|을|를|의|및)$/;

  var CORP_SUFFIX = /(자산운용|투자운용|자산신탁|리츠운용|자산관리|프로젝트금융투자|인베스트먼트|인베스트|AMC|캐피탈|증권|신탁|PFV|홀딩스|그룹|물산|건설|호텔앤리조트|호텔앤드리조트|리조트)$/;
  var STRIP_SUFFIX = ['자산운용', '투자운용', '자산신탁', '리츠운용', '자산관리', '프로젝트금융투자',
    '인베스트먼트', '인베스트', 'AMC', '캐피탈', '증권', '신탁'];
  /* 브랜드 뒤에 다른 업권 이름이 이어지면 그 브랜드(계열사)로 보지 않습니다 */
  var OTHER_AFFILIATE = /^(증권|생명|은행|카드|캐피탈|화재|해상|저축은행|인베스트먼트|자산신탁|투자증권|자산운용|투자운용)/;

  /* ───────────── 엔터티 색인 ───────────── */
  var IDX = null;

  function assetsList() {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.assets) ? st.assets : [];
  }
  function assetOf(id) {
    var st = window.naiMap && window.naiMap.state;
    if (st && st.index && st.index[id]) return st.index[id];
    var list = assetsList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function sectorLabel(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].label) || k || '';
  }

  /* 자산 목록 지문 — 목록이 바뀌면(지연 로딩 완료·새로고침) 색인을 다시 만듭니다 */
  function assetSig() {
    var list = assetsList();
    var n = list.length;
    if (!n) return '0';
    return n + ':' + (list[0] && list[0].id) + ':' + (list[n - 1] && list[n - 1].id) +
      ':' + (list[Math.floor(n / 2)] && list[Math.floor(n / 2)].id);
  }

  function validAssetName(n, id) {
    if (!n) return false;
    n = String(n).trim();
    var compact = n.replace(/\s+/g, '');
    if (compact.length < 3) return false;
    if (compact.length === 3) {
      /* 3글자 이름은 물건 성격이 분명한 것만 — 경·공매(uflow·auc)·주거·골프장 이름은 흔한 단어와 겹쳐 제외 */
      if (/^(liv|golf|uflow|auc|shp|tr|si)/i.test(String(id || ''))) return false;
    }
    if (n.indexOf('[') >= 0 || n.indexOf(']') >= 0) return false;
    if (SKIP_NAMES[n] || SKIP_NAMES[compact]) return false;
    if (/^[\d\s.,()\-]+$/.test(n)) return false;
    if (/^[가-힣]{2,5} 사옥$/.test(n)) return false;
    if (/(미확인|확인 필요)$/.test(n)) return false;
    return true;
  }

  /* 자문사 딜·만기 예상에만 있는 이름 — 물건으로 링크할지 판단 */
  var DEAL_SKIP = {
    '토지': 1, '근린생활시설': 1, '물류센터': 1, '복합시설': 1, '임대주택': 1, '관광호텔': 1,
    '오피스': 1, '빌딩': 1, '호텔': 1, '시행사': 1, '개발사업': 1
  };
  function validDealName(n) {
    if (!n) return false;
    n = String(n).trim();
    var compact = n.replace(/\s+/g, '');
    if (compact.length < 4) return false;
    if (n.indexOf('[') >= 0 || n.indexOf(']') >= 0) return false;
    if (SKIP_NAMES[n] || SKIP_NAMES[compact] || DEAL_SKIP[n]) return false;
    if (/기업\s*M&A/i.test(n)) return false;
    if (/^(토지|근린생활시설|물류센터|복합시설|임대주택)(\s|\()/.test(n)) return false;
    if (/^[가-힣]{2,5} 사옥$/.test(n)) return false;
    if (/(미확인|확인 필요)$/.test(n)) return false;
    return true;
  }

  function ownerTokens(s) {
    return String(s || '').split(/[/·+,ㆍ&()]|\s{2,}/).map(function (p) {
      p = p.replace(/\d+(\.\d+)?\s*%/g, ' ');          /* 'DL이앤씨 66%' → 'DL이앤씨' */
      p = p.replace(/\s+/g, ' ').trim();
      p = p.replace(/^(주식회사|\(주\)|㈜)\s*/, '').replace(/\s*(주식회사|\(주\)|㈜)$/, '');
      p = p.replace(/^(매수|매도|시행|시공|공동|매각|인수|운용|소유)\s+/, '');
      p = p.replace(/\s*(측|계열)$/, '');
      return p.trim();
    }).filter(Boolean);
  }
  function stripCorp(t) {
    for (var i = 0; i < STRIP_SUFFIX.length; i++) {
      var s = STRIP_SUFFIX[i];
      if (t.length > s.length && t.slice(-s.length) === s) return t.slice(0, -s.length).trim();
    }
    return t;
  }
  function okBase(b) {
    if (!b) return false;
    if (SKIP_BASES[b] === 1) return false;
    if (b.length >= 4) return true;
    if (b.length === 3) return !!OK_BASE3[b] || /^[A-Z]{3,}$/.test(b);
    return false;
  }

  /* 매도인·매수자 이름 조각 — 괄호 안 이름도 함께 봅니다 */
  function cleanParty(w) {
    var t = String(w || '').trim();
    if (!t) return '';
    t = t.replace(/^["'‘’“”«»]+|["'‘’“”«»]+$/g, '').trim();
    t = t.replace(/^(주식회사|\(주\)|㈜)\s*/, '').replace(/\s*(주식회사|\(주\)|㈜)$/, '');
    t = t.replace(/^(매도인|매도자|매수인|매수자|인수자|시행|공동|소유|운용|매각|매수|매도)\s*/, '');
    t = t.replace(/\s*(측|참여|단독|추정|예상|컨소시엄)$/, '');
    if (!t || PARTY_STOP[t]) return '';
    if (/\d/.test(t)) return '';                        /* 호수·지분율이 섞인 조각은 제외 */
    if (t.length >= 4 && PARTY_PARTICLE.test(t)) return '';   /* '안양과' 같은 문장 조각 제외 */
    if (/[A-Za-z]/.test(t)) {
      var letters = t.replace(/[^A-Za-z]/g, '');
      if (letters.length < 2) return '';
      if (letters.length < 3 && t.length < 4) return '';
      return t;
    }
    if (t.length < 4) return '';                        /* 세 글자 이하 한글은 사람 이름·일반어가 많아 제외 */
    return t;
  }
  function partyNames(raw) {
    var s = String(raw || '');
    if (!s) return [];
    var extras = [];
    s = s.replace(/\(([^)]*)\)/g, function (m, inner) { extras.push(inner); return ' '; });
    var out = [], seen = {}, nm;
    var baseNames = segNames(s);
    if (!baseNames.length) return [];        /* '미정(CBRE코리아 자문)' 같은 설명문은 통째로 버립니다 */
    var segs = [s].concat(extras);
    for (var i = 0; i < segs.length; i++) {
      var list = i === 0 ? baseNames : segNames(segs[i]);
      for (var j = 0; j < list.length; j++) {
        nm = list[j];
        if (seen[nm]) continue;
        seen[nm] = 1; out.push(nm);
      }
    }
    return out;
  }
  function segNames(seg) {
    var out = [], seen = {}, nm;
    var t = String(seg || '').replace(/\d+(\.\d+)?\s*%/g, ' ');
    var chunks = t.split(/[·,\/;、+&]/);
    for (var j = 0; j < chunks.length; j++) {
      var words = chunks[j].split(/\s+/);
      for (var w = 0; w < words.length; w++) {
        nm = cleanParty(words[w]);
        if (!nm || seen[nm]) continue;
        seen[nm] = 1; out.push(nm);
      }
    }
    return out;
  }

  function newTrie() { return { c: Object.create(null), e: null }; }
  function trieAdd(root, key, ent) {
    var n = root;
    for (var i = 0; i < key.length; i++) {
      var ch = key.charAt(i);
      var nx = n.c[ch];
      if (!nx) { nx = { c: Object.create(null), e: null }; n.c[ch] = nx; }
      n = nx;
    }
    if (!n.e) n.e = ent;
  }

  /* '옛 '/'구 ' 접두어 — 물건명·본문 어느 한쪽에만 붙어 있어도 같은 물건으로 잇습니다 (2026-12-19).
     예) 본문 '구로 옛 SK렌터카 차고지' ↔ DB 'SK렌터카 차고지', DB '이촌동 212-1 (옛 포르쉐센터 용산)'
     접두어가 붙은 'SK' 같은 짧은 이름이 다른 단어 안에 걸리지 않도록 경계 검사는 그대로 둡니다. */
  var PREFIX_HEAD = /^(?:옛\s+|구[\s\.\)]+)/;   /* '구로동…'처럼 구로 시작하는 지명은 건드리지 않게 구분자를 요구합니다 */
  function stripOldPrefix(s) {
    var t = String(s || '').trim();
    var out = t.replace(PREFIX_HEAD, '').replace(/(^|\s)옛\s+/g, '$1').trim();
    return out;
  }
  function prefixBoundary(text, i) {
    var before = text.slice(Math.max(0, i - 5), i);
    return /(?:^|[\s(\[\{·,])(?:옛\s?|구[\s\.\)])\s*$/.test(before);
  }

  function build() {
    var sig = assetSig();
    if (IDX && IDX.sig === sig) return IDX;
    var root = newTrie();
    var keys = {};
    var inv = {};
    var party = {};
    var byId = {};
    var list = assetsList();
    var i, j, a;

    /* ① 물건 — 이름과 '괄호 앞' 이름 */
    for (i = 0; i < list.length; i++) {
      a = list[i];
      if (!a || !a.id) continue;
      byId[a.id] = a;
      if (/^(shp|tr|si)-/i.test(String(a.id))) continue;
      var nm = String(a.name || '').trim();
      if (!nm) continue;
      addAssetForm(keys, nm, a.id);
      var base = nm.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (base && base !== nm) addAssetForm(keys, base, a.id);
      /* '옛 '/'구 ' 접두어가 붙은 이름은 뗀 형태로도 색인 (2026-12-19) */
      [nm, base].forEach(function (f0) {
        if (!f0) return;
        var st = stripOldPrefix(f0);
        if (st && st !== f0) addAssetForm(keys, st, a.id);
      });
    }

    /* ② 자문사 — 이름·약칭 */
    var AD = (window.NAI_ADVISOR_DATA || {}).advisors || [];
    for (i = 0; i < AD.length; i++) {
      var ad = AD[i];
      if (!ad || !ad.id || ad.id === 'etc') continue;
      var forms = [ad.name, ad.short].filter(Boolean);
      for (j = 0; j < forms.length; j++) {
        var f = String(forms[j]).trim();
        if (f.replace(/\s/g, '').length < 3) continue;
        if (/^NAI\s*Korea$/i.test(f) || f === '기타') continue;
        if (keys[f]) continue;
        keys[f] = { t: 'advisor', k: f, id: ad.id, label: ad.name || f };
      }
    }

    /* ③ 운용사·소유주 — owner_amc 의 회사명(브랜드 단위) */
    var invFull = {};
    for (i = 0; i < list.length; i++) {
      a = list[i];
      if (!a) continue;
      var own = String(a.owner_amc || '').trim();
      if (!own) continue;
      var seen = {};
      var toks = ownerTokens(own);
      for (j = 0; j < toks.length; j++) {
        var t = toks[j];
        if (t.length < 4 || !CORP_SUFFIX.test(t)) continue;
        var b = stripCorp(t);
        if (okBase(b)) {
          if (seen[b]) continue;
          seen[b] = 1;
          var rec = inv[b] || (inv[b] = { t: 'investor', k: b, label: b, names: [], ids: [] });
          if (rec.names.indexOf(t) < 0) rec.names.push(t);
          if (rec.ids.indexOf(a.id) < 0) rec.ids.push(a.id);
        } else if (/^[가-힣A-Za-z0-9]+$/.test(t)) {
          /* 2026-12-18 — 브랜드 약칭(신한·케펠 등)은 막되, 전체 법인명(신한자산신탁·케펠자산운용 등)은 따로 잇습니다 */
          var recF = invFull[t] || (invFull[t] = { t: 'investor', k: t, label: t, names: [t], ids: [] });
          if (recF.ids.indexOf(a.id) < 0) recF.ids.push(a.id);
        }
      }
    }
    Object.keys(inv).forEach(function (b) {
      var rec = inv[b];
      if (rec.ids.length > 500) return;                 /* 지나치게 넓은 이름은 링크하지 않음 */
      if (!keys[b]) keys[b] = rec;
      rec.names.forEach(function (n) {
        if (!keys[n]) keys[n] = { t: 'investor', k: b, label: b };
      });
      /* 브랜드+'운용' 짧은 표기도 같은 패널로 — '미래에셋운용', '스타로드운용' */
      var short = b + '운용';
      if (!keys[short] && b.length >= 3) keys[short] = { t: 'investor', k: b, label: b };
    });
    Object.keys(invFull).forEach(function (t) {
      var recF2 = invFull[t];
      if (recF2.ids.length > 500) return;
      if (!inv[t]) inv[t] = recF2;
      if (!keys[t]) keys[t] = recF2;
    });

    /* ④ 매도인·매수자 — 자산 DB facts 와 자문사 딜의 매도인 필드 */
    function pAdd(name, role, assetId, dealId) {
      if (!name) return;
      var rec2 = party[name];
      if (!rec2) rec2 = party[name] = { t: 'party', k: name, label: name, roles: {} };
      var r = rec2.roles[role];
      if (!r) r = rec2.roles[role] = { a: [], d: [] };
      if (assetId && r.a.indexOf(assetId) < 0) r.a.push(assetId);
      if (dealId && r.d.indexOf(dealId) < 0) r.d.push(dealId);
    }
    var D2 = window.NAI_ADVISOR_DATA || {};
    var deals = D2.deals || [];
    for (i = 0; i < deals.length; i++) {
      var dl = deals[i];
      if (!dl || !dl.id) continue;
      (function (deal) {
        partyNames(deal.seller).forEach(function (n) { pAdd(n, '매도인', deal.asset_id || '', deal.id); });
        partyNames(deal.buyer).forEach(function (n) { pAdd(n, '매수자', deal.asset_id || '', deal.id); });
      })(dl);
    }
    for (i = 0; i < list.length; i++) {
      a = list[i];
      if (!a || !a.id) continue;
      if (/^(shp|tr|si)-/i.test(String(a.id))) continue;
      (function (asset) {
        var fcs = asset.facts || [];
        for (var q = 0; q < fcs.length; q++) {
          var lb = String((fcs[q] && fcs[q].label) || '').trim();
          var role = ROLE_OF_LABEL[lb];
          var vl = fcs[q] && fcs[q].value;
          if (!role || !vl) continue;
          partyNames(vl).forEach(function (n) { pAdd(n, role, asset.id, ''); });
        }
        partyNames(asset.seller).forEach(function (n) { pAdd(n, '매도인', asset.id, ''); });
        partyNames(asset.buyer).forEach(function (n) { pAdd(n, '매수자', asset.id, ''); });
      })(a);
    }
    /* 소유주·운용사로도 등장하는 이름이면 그 물건을 함께 담습니다 */
    Object.keys(party).forEach(function (n) {
      var rec3 = party[n];
      Object.keys(inv).forEach(function (b) {
        var irec = inv[b];
        if (irec.ids.length > 500) return;
        var hit = irec.names.some(function (x) { return x === n || x.indexOf(n) === 0; });
        if (!hit) return;
        var r = rec3.roles['소유주'] || (rec3.roles['소유주'] = { a: [], d: [] });
        for (var q = 0; q < irec.ids.length; q++) {
          if (r.a.indexOf(irec.ids[q]) < 0) r.a.push(irec.ids[q]);
        }
      });
    });
    Object.keys(party).forEach(function (n) {
      var rec4 = party[n];
      var total = 0;
      Object.keys(rec4.roles).forEach(function (role) {
        total += rec4.roles[role].a.length + rec4.roles[role].d.length;
      });
      if (!total || total > 400) return;                /* 넓은 이름은 링크하지 않음 */
      var cur = keys[n];
      if (!cur || cur.t === 'investor') keys[n] = rec4; /* 같은 이름의 물건·자문사가 있으면 그쪽 우선 */
    });

    /* ⑤ 자문사 딜·만기 예상 이름 — asset_id 가 있으면 그 물건으로, 없으면 'deal' 엔티티로 잇습니다 (2026-12-18) */
    function addDealForms(d, isExp) {
      if (!d) return;
      var dnm = String(d.name || '').trim();
      if (!dnm) return;
      var df = [dnm];
      var db = dnm.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (db && db !== dnm) df.push(db);
      var aid = String(d.asset_id || ''), did = String(d.id || '');
      for (var q = 0; q < df.length; q++) {
        var f2 = df[q];
        if (!f2 || keys[f2]) continue;
        if (aid && byId[aid]) {
          if (!validAssetName(f2, aid)) continue;
          keys[f2] = { t: 'asset', k: f2, ids: [aid], label: f2 };
        } else {
          if (!did || !validDealName(f2)) continue;
          keys[f2] = { t: 'deal', k: f2, id: did, label: dnm, exp: !!isExp };
        }
      }
    }
    var D2b = window.NAI_ADVISOR_DATA || {};
    var dealsB = D2b.deals || [];
    for (i = 0; i < dealsB.length; i++) addDealForms(dealsB[i], false);
    var expsB = D2b.expectedDeals || [];
    for (i = 0; i < expsB.length; i++) addDealForms(expsB[i], true);

    /* 공백 차이를 흡수하도록 색인 키를 압축(공백 제거)해 트라이에 넣습니다. 같은 압축 키의 물건은 id를 합칩니다. */
    var CK = {};
    Object.keys(keys).forEach(function (k) {
      var ck = k.replace(/\s+/g, '');
      if (!ck || ck.length < 3) return;
      var rec = keys[k], cur2 = CK[ck];
      if (!cur2) { CK[ck] = rec; return; }
      if (cur2.t === 'asset' && rec.t === 'asset' && cur2 !== rec) {
        rec.ids.forEach(function (id2) { if (cur2.ids.indexOf(id2) < 0) cur2.ids.push(id2); });
      }
    });
    Object.keys(CK).forEach(function (k) {
      var rec = CK[k];
      if (rec.t === 'asset' && rec.ids.length > 8) return;   /* 이름이 겹치는 모호한 표기는 제외 */
      trieAdd(root, k, rec);
    });

    IDX = { trie: root, keys: CK, inv: inv, party: party, byId: byId, sig: sig };
    return IDX;
  }
  function addAssetForm(keys, name, id) {
    if (!validAssetName(name, id)) return;
    var rec = keys[name];
    if (rec && rec.t !== 'asset') return;
    if (!rec) rec = keys[name] = { t: 'asset', k: name, ids: [], label: name };
    if (rec.ids.indexOf(id) < 0) rec.ids.push(id);
  }

  /* ───────────── 본문 치환 ───────────── */
  var COUNTS = null;
  var TOTAL = 0;
  var MAX_TOTAL = 120;

  function entId(e) { return e.t + ':' + (e.t === 'asset' ? e.ids.join(',') : (e.id || e.k)); }
  function limitOf(e) { return e.t === 'asset' ? 2 : 3; }
  function canLink(e) {
    if (TOTAL >= MAX_TOTAL) return false;
    return (COUNTS[entId(e)] || 0) < limitOf(e);
  }
  function markLink(e) {
    var id = entId(e);
    COUNTS[id] = (COUNTS[id] || 0) + 1;
    TOTAL++;
  }

  var HAM_PARTICLE = /^(은|는|이|가|을|를|의|에|서|로|으로|와|과|도|만|에서|에는|에도|까지|부터|과의|와의|로는|로도)/;
  function boundaryOk(text, i, end, key, ent) {
    var prev = i > 0 ? text.charAt(i - 1) : '';
    var next = text.charAt(end) || '';
    /* 본문에 '옛 '/'구 ' 접두어가 바로 붙어 있어도 그 자체를 경계로 봅니다 */
    if (i > 0 && /[가-힣]/.test(prev) && prefixBoundary(text, i)) prev = ' ';
    if (/[A-Za-z0-9]/.test(key.charAt(0)) && /[A-Za-z0-9]/.test(prev)) return false;
    if (/[A-Za-z0-9]$/.test(key) && /[A-Za-z0-9]/.test(next)) return false;
    if (key.length <= 3) {
      if (/[가-힣]/.test(prev)) return false;
      if (/[가-힣]/.test(next) && !HAM_PARTICLE.test(text.slice(end, end + 5))) return false;
    }
    /* 공백 차이를 흡수해 맞춘 경우 — 다른 단어 안에 들어간 오탐을 막습니다 */
    var normalized = /\s/.test(text.slice(i, end)) || (ent.k && /\s/.test(ent.k));
    if (normalized) {
      if (/[가-힣A-Za-z0-9]/.test(prev)) return false;
      if (/[가-힣A-Za-z0-9]/.test(next)) {
        if (/[A-Za-z0-9]/.test(next) || !HAM_PARTICLE.test(text.slice(end, end + 5))) return false;
      }
    }
    return true;
  }
  /* 운용사 브랜드만 걸린 경우, 뒤에 다른 계열사 이름이 오면 링크하지 않습니다 */
  function contextOk(text, i, end, ckey, cand) {
    var e = cand.ent;
    if (e.t !== 'investor' || ckey !== String(e.k || '').replace(/\s+/g, '')) return true;
    return !OTHER_AFFILIATE.test(text.slice(end, end + 8));
  }

  /* cs(공백을 뺀 본문)에서 i 위치부터 가장 긴 엔터티를 찾습니다. map은 cs 각 글자의 원문 위치. */
  function pickAtCompact(cs, i, text, map) {
    var n = IDX.trie, j = i, cands = [];
    while (j < cs.length) {
      n = n.c[cs.charAt(j)];
      if (!n) break;
      j++;
      if (n.e) cands.push({ cs: i, ce: j, ent: n.e });
    }
    for (var q = cands.length - 1; q >= 0; q--) {
      var c = cands[q];
      var os = map[c.cs], oe = map[c.ce - 1] + 1;
      var keyText = text.slice(os, oe);
      var ckey = cs.slice(c.cs, c.ce);
      if (!canLink(c.ent)) continue;
      if (!boundaryOk(text, os, oe, ckey, c.ent)) continue;
      if (!contextOk(text, os, oe, ckey, c)) continue;
      c.key = keyText; c.os = os; c.oe = oe;
      return c;
    }
    return null;
  }

  function roleText(e) {
    if (!e || e.t !== 'party') return '';
    var rs = Object.keys(e.roles || {});
    return rs.length ? rs.join('·') : '거래 당사자';
  }
  function kindText(e) {
    return e.t === 'asset' ? '물건' : e.t === 'advisor' ? '자문사'
      : e.t === 'party' ? roleText(e) : e.t === 'deal' ? '물건' : '운용사';
  }

  function makeLink(key, ent) {
    var el = document.createElement('span');
    el.className = 'rd-ent rd-ent-' + ent.t;
    el.setAttribute('role', 'link');
    el.setAttribute('tabindex', '0');
    el.setAttribute('data-ent', ent.t);
    el.setAttribute('data-ent-k', ent.t === 'asset' ? ent.ids.join(',') : (ent.id || ent.k));
    el.title = kindText(ent) + ' — ' + key + ' · 눌러서 내용 보기';
    el.textContent = key;
    return el;
  }

  function processText(text) {
    var chars = [], map = [];
    for (var ci = 0; ci < text.length; ci++) {
      var ch = text.charAt(ci);
      if (/\s/.test(ch)) continue;
      chars.push(ch); map.push(ci);
    }
    if (chars.length < 3) return null;
    var cs = chars.join('');
    var out = null, last = 0, i = 0;
    while (i < cs.length) {
      var c = pickAtCompact(cs, i, text, map);
      if (c) {
        if (!out) out = [];
        if (c.os > last) out.push(document.createTextNode(text.slice(last, c.os)));
        out.push(makeLink(c.key, c.ent));
        markLink(c.ent);
        i = c.ce;
        last = c.oe;
        continue;
      }
      i++;
    }
    if (!out) return null;
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    var frag = document.createDocumentFragment();
    for (var k = 0; k < out.length; k++) frag.appendChild(out[k]);
    return frag;
  }

  function skipParent(el) {
    while (el && el !== document) {
      var tag = el.tagName;
      if (tag === 'A' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE') return true;
      el = el.parentElement;
    }
    return false;
  }

  /** 아티클 본문 HTML(또는 텍스트 문단 HTML)에 엔터티 링크를 답니다. */
  function link(html) {
    var s = String(html || '');
    if (!s || s.length < 3) return s;
    try {
      build();
      COUNTS = {}; TOTAL = 0;
      var box = document.createElement('div');
      box.innerHTML = s;
      var walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null, false);
      var nodes = [], n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var v = node.nodeValue;
        if (!v || v.length < 3) continue;
        if (skipParent(node.parentNode)) continue;
        var frag = processText(v);
        if (frag && node.parentNode) node.parentNode.replaceChild(frag, node);
      }
      if (!assetsList().length) watchForAssets();   /* 물건 DB 가 늦게 오면 그때 다시 답니다 */
      return box.innerHTML;
    } catch (e) {
      return s;
    }
  }

  /* ───────────── 물건 DB 지연 도착 대응 (2026-12-08) ───────────── */
  var WATCH = null;
  function watchForAssets() {
    if (WATCH) return;
    var tries = 0;
    WATCH = setInterval(function () {
      tries++;
      if (assetsList().length) {
        clearInterval(WATCH); WATCH = null;
        try { relinkBodies(); } catch (e) { /* noop */ }
        return;
      }
      if (tries > 40) { clearInterval(WATCH); WATCH = null; }   /* 약 60초에서 멈춤 */
    }, 1500);
  }
  function relinkBodies() {
    var boxes = document.querySelectorAll('.read-body');
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      if (box.getAttribute('data-ent-linked') === '1') continue;
      /* 빈 색인으로 그린 본문에는 자문사 링크만 있습니다 — 그것까지 텍스트로 되돌린 뒤 다시 답니다 */
      var spans = box.querySelectorAll('.rd-ent');
      for (var k = 0; k < spans.length; k++) {
        var sp = spans[k];
        if (sp.parentNode) sp.parentNode.replaceChild(document.createTextNode(sp.textContent), sp);
      }
      var html = box.innerHTML;
      if (!html) continue;
      box.innerHTML = link(html);
      box.setAttribute('data-ent-linked', '1');
    }
  }

  /* ───────────── 엔터티 창 ───────────── */
  var STACK = [];

  function openSheet(title, html) {
    var wrap = document.createElement('div');
    wrap.className = 'home-modal ent-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', title);
    wrap.innerHTML = '<div class="hm-card">' +
      '<div class="hm-head"><strong>' + esc(title) + '</strong>' +
      '<button type="button" class="hm-close" aria-label="닫기">×</button></div>' +
      '<div class="hm-body">' + html + '</div></div>';
    document.body.appendChild(wrap);
    STACK.push(wrap);
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || (e.target.closest && e.target.closest('.hm-close'))) closeSheet(wrap);
    });
    return wrap;
  }
  function closeSheet(w) {
    if (!w) return;
    if (w.parentNode) w.parentNode.removeChild(w);
    var i = STACK.indexOf(w);
    if (i >= 0) STACK.splice(i, 1);
  }
  function closeSheets() { STACK.slice().forEach(closeSheet); }
  function closeHomeModal() {
    var btns = document.querySelectorAll('.home-modal .hm-close');
    for (var i = btns.length - 1; i >= 0; i--) {
      try { btns[i].click(); } catch (e) { /* noop */ }
    }
  }
  function leaveArticle() { closeSheets(); closeHomeModal(); }

  function kvRows(rows) {
    var h = '<div class="ent-kv">';
    rows.forEach(function (r) {
      if (!r[1]) return;
      h += '<div class="ent-kv-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
    });
    return h + '</div>';
  }
  function stageLabel(id) {
    var D = window.NAI_ADVISOR_DATA || {};
    var defs = D.stageDefs || [];
    for (var i = 0; i < defs.length; i++) if (defs[i].id === id) return defs[i].label;
    return id || '';
  }
  function advShort(id) {
    var D = window.NAI_ADVISOR_DATA || {};
    var list = D.advisors || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].short || list[i].name;
    return id;
  }

  /* 물건 — 공개 필드만 보여 주고, 지도로 넘어갈 수 있게 합니다. */
  function openAssetPeek(id) {
    var a = assetOf(id);
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    var st = (window.naiMap && window.naiMap.displayStatus) ? window.naiMap.displayStatus(a) : (a.status || a.status_group || '');
    var owner = (window.naiMap && window.naiMap.ownerLabel) ? window.naiMap.ownerLabel(a) : '';
    var pii = (window.naiMap && window.naiMap.pii) ? window.naiMap.pii : function (x) { return x; };
    var h = '<div class="ent-lead">' + esc([sectorLabel(a.sector), a.region].filter(Boolean).join(' · ')) + '</div>';
    h += kvRows([
      ['구분', [sectorLabel(a.sector), a.sub_type].filter(Boolean).join(' · ')],
      ['진행상태', st],
      ['운용사·소유주', owner],
      ['규모', a.scale_info],
      ['가격', a.price_info],
      ['임차인·운영', pii(a.tenants)],
      ['주소', a.address],
      ['만기·일정', a.maturity_schedule],
      ['최종 갱신', a.updated_at]
    ]);
    if (a.facts && a.facts.length) {
      h += '<div class="ent-sec"><h4>확인 사항</h4><ul class="ent-list">';
      a.facts.slice(0, 8).forEach(function (f) {
        if (!f || !f.value) return;
        h += '<li><b>' + esc(f.label || '') + '</b> ' + esc(f.value) + '</li>';
      });
      h += '</ul></div>';
    }
    var deals = (canView('advise') && window.NAI_ADVISE && window.NAI_ADVISE.linkedOf) ? window.NAI_ADVISE.linkedOf(a.id) : [];
    if (deals.length) {
      h += '<div class="ent-sec"><h4>🧾 자문사 딜 · 만기 예상 <span class="ent-n">' + deals.length + '건</span></h4>';
      h += '<div class="ent-rows">';
      deals.slice(0, 6).forEach(function (d) {
        h += '<button type="button" class="ent-row" data-ent-deal="' + esc(d.id) + '">' +
          '<span class="ent-row-main"><b>' + esc(d.name) + '</b>' +
          '<em>' + esc(stageLabel(d.stage)) + (d.advisors && d.advisors.length ? ' · ' + esc(d.advisors.map(advShort).join(' · ')) : '') + '</em></span>' +
          '<span class="ent-row-go">→</span></button>';
      });
      h += '</div></div>';
    }
    if (a.links && a.links.length) {
      h += '<div class="ent-sec"><h4>링크</h4><div class="ent-links">';
      a.links.slice(0, 4).forEach(function (l) {
        if (!l || !l.url) return;
        h += '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label || l.url) + ' ↗</a>';
      });
      h += '</div></div>';
    }
    /* 📍 위치 확인 — 좌표가 있으면 지도 탭으로 전환해 그 위치로 포커스·확대, 없으면 비활성 + 사유 (2026-12-19) */
    var hasLoc = hasCoord(a);
    h += '<div class="ent-actions">' +
      '<button type="button" class="btn btn-solid ent-locate" data-ent-map-asset="' + esc(a.id) + '"' +
      (hasLoc ? ' title="지도 탭으로 이동해 이 물건의 위치를 확인합니다"' : ' disabled aria-disabled="true" title="좌표 없음 — 지도에서 위치를 확인할 수 없습니다"') + '>📍 위치 확인</button>' +
      (hasLoc ? '' : '<span class="ent-why">좌표 없음</span>') +
      '</div>';
    openSheet('🏢 ' + (a.name || '물건'), h);
  }

  function openAssetPick(ids) {
    var h = '<p class="ent-hint">같은 이름으로 등록된 물건이 ' + ids.length + '건 있습니다. 볼 물건을 골라 주세요.</p><div class="ent-rows">';
    var locIds = [];
    ids.forEach(function (id) {
      var a = assetOf(id);
      if (!a) return;
      if (hasCoord(a)) locIds.push(a.id);
      h += '<button type="button" class="ent-row" data-ent-asset="' + esc(a.id) + '">' +
        '<span class="ent-row-main"><b>' + esc(a.name) + '</b>' +
        '<em>' + esc([sectorLabel(a.sector), a.region, a.address].filter(Boolean).join(' · ')) + '</em></span>' +
        '<span class="ent-row-go">→</span></button>';
    });
    h += '</div>';
    /* 여러 건에 연결된 경우 — 좌표가 있는 건들을 모두 지도에 맞춥니다 */
    if (ids.length > 1) {
      h += '<div class="ent-actions"><button type="button" class="btn btn-solid ent-locate" data-ent-map-multi="' + esc(locIds.join(',')) + '"' +
        (locIds.length ? ' title="이 건들의 위치를 지도에 모두 표시합니다"' : ' disabled aria-disabled="true" title="좌표 없음"') + '>📍 위치 확인' + (locIds.length > 1 ? ' (' + locIds.length + '건)' : '') + '</button>' +
        (locIds.length ? '' : '<span class="ent-why">좌표 없음</span>') + '</div>';
    }
    openSheet('🏢 물건 선택', h);
  }

  /* 자문사 딜·만기 예상에만 있는 물건 — 공개 필드만 짧게 보여 줍니다 (연락처·코멘트·포인트 제외) */
  function dealById(id) {
    var D = window.NAI_ADVISOR_DATA || {};
    var arr = D.deals || [];
    for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return { d: arr[i], exp: false };
    arr = D.expectedDeals || [];
    for (var j = 0; j < arr.length; j++) if (arr[j] && arr[j].id === id) return { d: arr[j], exp: true };
    return null;
  }
  function openDealPeek(id) {
    var hit = dealById(id);
    if (!hit) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    var d = hit.d, exp = hit.exp;
    var advN = (d.advisors || []).map(advShort).join(' · ');
    var price = exp
      ? [d.value != null ? Number(d.value).toLocaleString('ko-KR') + '억원' : '', d.basis].filter(Boolean).join(' · ')
      : (d.price || (d.val != null ? Number(d.val).toLocaleString('ko-KR') + '억원' : ''));
    var h = '<div class="ent-lead">' + esc([sectorLabel(d.sector), d.region].filter(Boolean).join(' · ')) + '</div>';
    h += kvRows([
      ['구분', exp ? '만기 예상 물건' : '자문사 딜'],
      ['위치', d.where],
      ['규모', d.size],
      ['가격', price],
      ['진행', exp ? d.status : stageLabel(d.stage)],
      ['자문사', exp ? '' : advN],
      [exp ? '소유주' : '매도인', exp ? d.owner : d.seller],
      ['만기', exp ? [d.mat, d.matType].filter(Boolean).join(' · ') : ''],
      ['기준일', d.asOf || (window.NAI_ADVISOR_DATA || {}).asOf]
    ]);
    h += '<div class="ent-actions">';
    if (d.asset_id && assetOf(d.asset_id)) h += '<button type="button" class="btn btn-solid" data-ent-asset="' + esc(d.asset_id) + '">🏢 물건 정보 보기</button>';
    /* 자문사 딜 상세 — 연결된 물건이 있으면 📍 위치 확인, 없으면 버튼을 숨깁니다 */
    if (d.asset_id && assetOf(d.asset_id)) {
      var da = assetOf(d.asset_id), dLoc = hasCoord(da);
      h += '<button type="button" class="btn btn-solid ent-locate" data-ent-map-asset="' + esc(d.asset_id) + '"' +
        (dLoc ? ' title="지도 탭으로 이동해 연결된 물건의 위치를 확인합니다"' : ' disabled aria-disabled="true" title="좌표 없음 — 지도에서 위치를 확인할 수 없습니다"') + '>📍 위치 확인</button>' +
        (dLoc ? '' : '<span class="ent-why">좌표 없음</span>');
    }
    if (canView('advise')) {
      h += exp
        ? '<button type="button" class="btn" data-ent-exp="' + esc(d.id) + '">🧾 자문사 딜 현황에서 보기</button>'
        : '<button type="button" class="btn" data-ent-deal="' + esc(d.id) + '">🧾 자문사 딜 현황에서 보기</button>';
    }
    h += '</div>';
    openSheet((exp ? '🏢 ' : '🧾 ') + (d.name || '물건'), h);
  }

  /* 운용사 — 보유·관여 물건 + (권한이 있으면) 자문사 딜·만기 예상 */
  function openInvestor(base) {
    var idx = build();
    var rec = idx.inv[base];
    if (!rec) { toast('운용사 정보를 찾지 못했습니다.', true); return; }
    var assets = rec.ids.map(assetOf).filter(Boolean);
    var bySector = {};
    assets.forEach(function (a) {
      var k = a.sector || 'etc';
      if (!bySector[k]) bySector[k] = [];
      bySector[k].push(a);
    });
    var secFix = Object.keys(bySector).map(function (k) { return sectorLabel(k) + ' ' + bySector[k].length; }).join(' · ');

    var h = '<div class="ent-lead">' + esc(rec.names.join(' · ')) + '</div>';
    h += '<div class="ent-kpis">' +
      '<div class="ent-kpi"><span>보유·관여 물건</span><b>' + assets.length + '건</b></div>' +
      '<div class="ent-kpi"><span>섹터</span><b>' + esc(secFix || '-') + '</b></div></div>';
    h += '<div class="ent-actions"><button type="button" class="btn btn-solid" data-ent-map-owner="' + esc(base) + '">🗺️ 지도에서 이 운용사 물건 보기</button></div>';

    h += '<div class="ent-sec"><h4>물건 <span class="ent-n">' + assets.length + '건</span></h4><div class="ent-rows">';
    var shown = assets.slice(0, 15);
    shown.forEach(function (a) {
      h += '<button type="button" class="ent-row" data-ent-asset="' + esc(a.id) + '">' +
        '<span class="ent-row-main"><b>' + esc(a.name) + '</b>' +
        '<em>' + esc([sectorLabel(a.sector), a.region, a.price_info || a.status].filter(Boolean).join(' · ')) + '</em></span>' +
        '<span class="ent-row-go">→</span></button>';
    });
    h += '</div>';
    if (assets.length > shown.length) {
      h += '<p class="ent-hint">외 ' + (assets.length - shown.length) + '건은 <b>지도에서 이 운용사 물건 보기</b>로 검색해 볼 수 있습니다.</p>';
    }
    h += '</div>';

    if (canView('advise')) {
      var D = window.NAI_ADVISOR_DATA || {};
      var names = [base].concat(rec.names);
      var deals = (D.deals || []).filter(function (d) {
        var seller = String(d.seller || '');
        return names.some(function (n) { return n && seller.indexOf(n) >= 0; });
      });
      var exps = (D.expectedDeals || []).filter(function (e) {
        var own = String(e.owner || '');
        return names.some(function (n) { return n && own.indexOf(n) >= 0; });
      });
      if (deals.length || exps.length) {
        h += '<div class="ent-sec"><h4>관련 딜 <span class="ent-n">' + (deals.length + exps.length) + '건</span></h4><div class="ent-rows">';
        deals.slice(0, 8).forEach(function (d) {
          h += '<button type="button" class="ent-row" data-ent-deal="' + esc(d.id) + '">' +
            '<span class="ent-row-main"><b>' + esc(d.name) + '</b>' +
            '<em>자문사 딜 · ' + esc(stageLabel(d.stage)) + (d.advisors && d.advisors.length ? ' · ' + esc(d.advisors.map(advShort).join(' · ')) : '') + '</em></span>' +
            '<span class="ent-row-go">→</span></button>';
        });
        exps.slice(0, 8).forEach(function (e) {
          h += '<button type="button" class="ent-row" data-ent-exp="' + esc(e.id) + '">' +
            '<span class="ent-row-main"><b>' + esc(e.name) + '</b>' +
            '<em>만기 예상 · ' + esc([e.mat, e.matType, e.status].filter(Boolean).join(' · ')) + '</em></span>' +
            '<span class="ent-row-go">→</span></button>';
        });
        h += '</div></div>';
      }
    }
    openSheet('🏦 ' + base, h);
  }

  /* 매도인·매수자 — 그 법인이 당사자로 등장한 물건과 자문사 딜 (2026-12-08) */
  function openParty(name) {
    var idx = build();
    var rec = idx.party[name];
    if (!rec) { toast('당사자 정보를 찾지 못했습니다.', true); return; }
    var roles = Object.keys(rec.roles);
    var aRole = {}, order = [], dealIds = [];
    roles.forEach(function (role) {
      rec.roles[role].a.forEach(function (id) {
        if (!aRole[id]) { aRole[id] = []; order.push(id); }
        if (aRole[id].indexOf(role) < 0) aRole[id].push(role);
      });
      rec.roles[role].d.forEach(function (id) { if (dealIds.indexOf(id) < 0) dealIds.push(id); });
    });
    var assets = order.map(assetOf).filter(Boolean);
    var roleFix = roles.map(function (r) {
      var c = rec.roles[r].a.length + rec.roles[r].d.length;
      return r + ' ' + c;
    }).join(' · ');

    var h = '<div class="ent-lead">' + esc(name) + '</div>';
    h += '<div class="ent-kpis">' +
      '<div class="ent-kpi"><span>관련 물건</span><b>' + assets.length + '건</b></div>' +
      '<div class="ent-kpi"><span>역할</span><b>' + esc(roleFix || '-') + '</b></div></div>';
    h += '<div class="ent-actions"><button type="button" class="btn btn-solid" data-ent-map-owner="' + esc(name) + '">🗺️ 지도에서 이 이름의 물건 보기</button></div>';

    h += '<div class="ent-sec"><h4>물건 <span class="ent-n">' + assets.length + '건</span></h4><div class="ent-rows">';
    assets.slice(0, 15).forEach(function (a) {
      h += '<button type="button" class="ent-row" data-ent-asset="' + esc(a.id) + '">' +
        '<span class="ent-row-main"><b>' + esc(a.name) + '</b>' +
        '<em>' + esc(aRole[a.id].join('·') + ' · ' + [sectorLabel(a.sector), a.region].filter(Boolean).join(' · ')) + '</em></span>' +
        '<span class="ent-row-go">→</span></button>';
    });
    h += '</div>';
    if (assets.length > 15) {
      h += '<p class="ent-hint">외 ' + (assets.length - 15) + '건은 <b>지도에서 이 이름의 물건 보기</b>로 검색해 볼 수 있습니다.</p>';
    }
    h += '</div>';

    if (dealIds.length && canView('advise')) {
      var D3 = window.NAI_ADVISOR_DATA || {};
      var byDealId = {};
      (D3.deals || []).forEach(function (d) { byDealId[d.id] = d; });
      (D3.expectedDeals || []).forEach(function (e) { byDealId[e.id] = e; });
      var list3 = dealIds.map(function (id) { return byDealId[id]; }).filter(Boolean);
      if (list3.length) {
        h += '<div class="ent-sec"><h4>🧾 자문사 딜 <span class="ent-n">' + list3.length + '건</span></h4><div class="ent-rows">';
        list3.slice(0, 8).forEach(function (d) {
          var isExp = !d.advisors && !d.stage;
          h += '<button type="button" class="ent-row" ' + (isExp ? 'data-ent-exp' : 'data-ent-deal') + '="' + esc(d.id) + '">' +
            '<span class="ent-row-main"><b>' + esc(d.name) + '</b>' +
            '<em>' + (isExp ? '만기 예상 · ' + esc([d.mat, d.status].filter(Boolean).join(' · '))
              : '자문사 딜 · ' + esc(stageLabel(d.stage)) + (d.advisors && d.advisors.length ? ' · ' + esc(d.advisors.map(advShort).join(' · ')) : '')) + '</em></span>' +
            '<span class="ent-row-go">→</span></button>';
        });
        h += '</div></div>';
      }
    }

    /* 투자자 DB(화면에 이미 불러온 경우)에 같은 이름이 있으면 그 이력만 덧붙입니다 — 연락처는 쓰지 않습니다 */
    var rows = window.NAI_POOL_ROWS || [];
    var hits = [];
    for (var i = 0; i < rows.length && hits.length < 3; i++) {
      var rw = rows[i];
      var co = String((rw && rw.company) || '');
      if (!co) continue;
      if (co.indexOf(name) === 0 || name.indexOf(co) === 0) hits.push(rw);
    }
    if (hits.length) {
      h += '<div class="ent-sec"><h4>투자자 DB 이력</h4><ul class="ent-list">';
      hits.forEach(function (rw) {
        var line = [rw.role, rw.year ? rw.year + '년' : '', String(rw.case_info || '').slice(0, 120)].filter(Boolean).join(' · ');
        h += '<li><b>' + esc(rw.company) + '</b> ' + esc(line) + '</li>';
      });
      h += '</ul></div>';
    }
    openSheet('🏷️ ' + name, h);
  }

  /* ───────────── 이동 ───────────── */
  function hasCoord(a) {
    if (!a) return false;
    var la = Number(a.lat), ln = Number(a.lng);
    if (!isFinite(la) || !isFinite(ln)) return false;
    if (la < -90 || la > 90 || ln < -180 || ln > 180) return false;
    if (Math.abs(la) < 0.5 && Math.abs(ln) < 0.5) return false;
    return true;
  }
  /** 상세의 [📍 위치 확인] — 지도 탭으로 전환한 뒤 focusAssets 로 포커스·확대 */
  function gotoTabAsset(id) {
    var a = assetOf(id);
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    if (!hasCoord(a)) { toast('좌표가 없어 지도에서 위치를 확인할 수 없습니다.', true); return; }
    leaveArticle();
    if (window.naiMap && window.naiMap.focusAssets) {
      var r = window.naiMap.focusAssets([id], { label: a.name });
      if (r && r.ok === false) toast('좌표가 없어 지도에서 위치를 확인할 수 없습니다.', true);
      return;
    }
    try { if (window.naiShowView) window.naiShowView('map'); } catch (e) { /* noop */ }
    setTimeout(function () { try { if (window.naiMap && window.naiMap.select) window.naiMap.select(id); } catch (e2) { /* noop */ } }, 90);
  }
  /** 여러 건에 연결된 물건 — 좌표가 있는 건 전부를 지도에 맞춤 */
  function gotoTabAssets(ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) { toast('좌표가 있는 물건이 없습니다.', true); return; }
    leaveArticle();
    if (window.naiMap && window.naiMap.focusAssets) {
      var r = window.naiMap.focusAssets(ids, { select: false, label: ids.length > 1 ? '연결된 물건' : '' });
      if (r && r.ok === false) toast('좌표가 없어 지도에서 위치를 확인할 수 없습니다.', true);
      return;
    }
    try { if (window.naiShowView) window.naiShowView('map'); } catch (e) { /* noop */ }
  }

  function showOwnerOnMap(base) {
    leaveArticle();
    try { if (window.naiShowView) window.naiShowView('map'); } catch (e) { /* noop */ }
    setTimeout(function () {
      var q = document.getElementById('searchInput');
      if (!q) return;
      q.value = base;
      try { q.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { /* noop */ }
    }, 140);
  }

  function gotoAdvisor(id) {
    if (!canView('advise')) {
      toast('자문사 딜 현황은 사용 제한 로그인 후 볼 수 있습니다.', true);
      return;
    }
    leaveArticle();
    if (window.NAI_ADVISE && window.NAI_ADVISE.focusAdvisor) window.NAI_ADVISE.focusAdvisor(id);
    else if (window.naiShowView) window.naiShowView('advise');
  }

  function openEntity(t, key) {
    if (t === 'asset') {
      var ids = String(key || '').split(',').filter(Boolean);
      if (!ids.length) return;
      if (ids.length === 1) openAssetPeek(ids[0]);
      else openAssetPick(ids);
    } else if (t === 'advisor') {
      gotoAdvisor(key);
    } else if (t === 'party') {
      openParty(key);
    } else if (t === 'investor') {
      openInvestor(key);
    } else if (t === 'deal') {
      openDealPeek(key);
    }
  }

  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var ent = e.target.closest('[data-ent]');
    if (ent) {
      e.preventDefault();
      e.stopPropagation();
      openEntity(ent.getAttribute('data-ent'), ent.getAttribute('data-ent-k'));
      return;
    }
    var row = e.target.closest('[data-ent-asset]');
    if (row) {
      e.preventDefault();
      openAssetPeek(row.getAttribute('data-ent-asset'));
      return;
    }
    var mapA = e.target.closest('[data-ent-map-asset]');
    if (mapA) {
      e.preventDefault();
      if (mapA.disabled || mapA.getAttribute('aria-disabled') === 'true') return;
      gotoTabAsset(mapA.getAttribute('data-ent-map-asset'));
      return;
    }
    var mapM = e.target.closest('[data-ent-map-multi]');
    if (mapM) {
      e.preventDefault();
      if (mapM.disabled || mapM.getAttribute('aria-disabled') === 'true') return;
      gotoTabAssets(String(mapM.getAttribute('data-ent-map-multi') || '').split(',').filter(Boolean));
      return;
    }
    var mapO = e.target.closest('[data-ent-map-owner]');
    if (mapO) {
      e.preventDefault();
      showOwnerOnMap(mapO.getAttribute('data-ent-map-owner'));
      return;
    }
    var deal = e.target.closest('[data-ent-deal]');
    if (deal) {
      e.preventDefault();
      leaveArticle();
      if (window.NAI_ADVISE && window.NAI_ADVISE.focus) window.NAI_ADVISE.focus(deal.getAttribute('data-ent-deal'));
      return;
    }
    var exp = e.target.closest('[data-ent-exp]');
    if (exp) {
      e.preventDefault();
      leaveArticle();
      if (window.NAI_ADVISE && window.NAI_ADVISE.focusExpected) window.NAI_ADVISE.focusExpected(exp.getAttribute('data-ent-exp'));
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!e.target || !e.target.closest) return;
    var ent = e.target.closest('[data-ent]');
    if (!ent) return;
    e.preventDefault();
    openEntity(ent.getAttribute('data-ent'), ent.getAttribute('data-ent-k'));
  });

  window.NAI_ENTLINK = {
    ver: VER,
    link: link,
    build: build,
    openEntity: openEntity,
    relink: relinkBodies,
    debug: function () {
      var list = assetsList();
      return { n: list.length, sig: IDX && IDX.sig, nowSig: assetSig(), keys: IDX ? Object.keys(IDX.keys).length : 0, watch: !!WATCH };
    },
    /* 오탐 점검용 — 색인 키 목록 */
    keys: function () { return Object.keys(build().keys); },
    partyKeys: function () { return Object.keys(build().party); }
  };
})();
