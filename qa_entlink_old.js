/* =========================================================================
   딜브릿지 — entlink.js  (2026-12-06)
   아티클 본문의 고유명사를 물건·자문사·운용사 화면으로 잇습니다.

   - 물건  : 자산 DB(공개 필드)의 명칭과 '괄호 앞' 명칭
   - 자문사: advisordata.js 의 자문사명·약칭
   - 운용사: 자산 DB owner_amc 의 운용사·소유주 명칭(브랜드 단위)

   원칙
   · 공개 필드만 씁니다. 내부 코멘트·연락처·비공개 메모는 링크·패널에 넣지 않습니다.
   · 자문사 딜·만기 예상 목록은 기존 권한(naiMap.canView('advise'))을 그대로 따릅니다.
   · 긴 이름 우선(최장 일치), 한 엔터티는 첫 1~2회만, 너무 흔한 이름은 제외합니다.
   · HTML 본문은 태그를 건드리지 않고 텍스트 노드만 치환합니다.
   ========================================================================= */
(function () {
  'use strict';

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
    '평촌 사옥': 1, '이천 복합': 1, '세종 사옥': 1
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

  function validAssetName(n) {
    if (!n) return false;
    if (n.length < 4) return false;
    if (n.indexOf('[') >= 0 || n.indexOf(']') >= 0) return false;
    if (SKIP_NAMES[n]) return false;
    if (/^[\d\s.,()\-]+$/.test(n)) return false;
    if (/^[가-힣]{2,5} 사옥$/.test(n)) return false;
    if (/(미확인|확인 필요)$/.test(n)) return false;
    return true;
  }

  function ownerTokens(s) {
    return String(s || '').split(/[/·+,ㆍ&()]|\s{2,}/).map(function (p) {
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

  function build() {
    if (IDX) return IDX;
    var root = newTrie();
    var keys = {};
    var inv = {};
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
        if (!okBase(b) || seen[b]) continue;
        seen[b] = 1;
        var rec = inv[b] || (inv[b] = { t: 'investor', k: b, label: b, names: [], ids: [] });
        if (rec.names.indexOf(t) < 0) rec.names.push(t);
        if (rec.ids.indexOf(a.id) < 0) rec.ids.push(a.id);
      }
    }
    Object.keys(inv).forEach(function (b) {
      var rec = inv[b];
      if (rec.ids.length > 500) return;                 /* 지나치게 넓은 이름은 링크하지 않음 */
      if (!keys[b]) keys[b] = rec;
      rec.names.forEach(function (n) {
        if (!keys[n]) keys[n] = { t: 'investor', k: b, label: b };
      });
    });

    Object.keys(keys).forEach(function (k) {
      var rec = keys[k];
      if (rec.t === 'asset' && rec.ids.length > 8) return;   /* 이름이 겹치는 모호한 표기는 제외 */
      trieAdd(root, k, rec);
    });

    IDX = { trie: root, keys: keys, inv: inv, byId: byId };
    return IDX;
  }
  function addAssetForm(keys, name, id) {
    if (!validAssetName(name)) return;
    var rec = keys[name];
    if (rec && rec.t !== 'asset') return;
    if (!rec) rec = keys[name] = { t: 'asset', k: name, ids: [], label: name };
    if (rec.ids.indexOf(id) < 0) rec.ids.push(id);
  }

  /* ───────────── 본문 치환 ───────────── */
  var COUNTS = null;
  var TOTAL = 0;
  var MAX_TOTAL = 60;

  function entId(e) { return e.t + ':' + (e.t === 'asset' ? e.ids.join(',') : (e.id || e.k)); }
  function limitOf(e) { return e.t === 'asset' ? 1 : 2; }
  function canLink(e) {
    if (TOTAL >= MAX_TOTAL) return false;
    return (COUNTS[entId(e)] || 0) < limitOf(e);
  }
  function markLink(e) {
    var id = entId(e);
    COUNTS[id] = (COUNTS[id] || 0) + 1;
    TOTAL++;
  }

  function boundaryOk(text, i, key) {
    var prev = i > 0 ? text.charAt(i - 1) : '';
    var next = text.charAt(i + key.length) || '';
    if (/[A-Za-z0-9]/.test(key.charAt(0)) && /[A-Za-z0-9]/.test(prev)) return false;
    if (/[A-Za-z0-9]$/.test(key) && /[A-Za-z0-9]/.test(next)) return false;
    return true;
  }
  /* 운용사 브랜드만 걸린 경우, 뒤에 다른 계열사 이름이 오면 링크하지 않습니다 */
  function contextOk(text, i, cand) {
    var e = cand.ent;
    if (e.t !== 'investor' || cand.key !== e.k) return true;
    return !OTHER_AFFILIATE.test(text.slice(i + cand.key.length, i + cand.key.length + 8));
  }

  function pickAt(text, i) {
    var n = IDX.trie, j = i, cands = [];
    while (j < text.length) {
      n = n.c[text.charAt(j)];
      if (!n) break;
      j++;
      if (n.e) cands.push({ key: text.slice(i, j), ent: n.e });
    }
    for (var k = cands.length - 1; k >= 0; k--) {
      var c = cands[k];
      if (!canLink(c.ent)) continue;
      if (!boundaryOk(text, i, c.key)) continue;
      if (!contextOk(text, i, c)) continue;
      return c;
    }
    return null;
  }

  function makeLink(key, ent) {
    var el = document.createElement('span');
    el.className = 'rd-ent rd-ent-' + ent.t;
    el.setAttribute('role', 'link');
    el.setAttribute('tabindex', '0');
    el.setAttribute('data-ent', ent.t);
    el.setAttribute('data-ent-k', ent.t === 'asset' ? ent.ids.join(',') : (ent.id || ent.k));
    el.title = (ent.t === 'asset' ? '물건' : ent.t === 'advisor' ? '자문사' : '운용사') +
      ' — ' + key + ' · 눌러서 내용 보기';
    el.textContent = key;
    return el;
  }

  function processText(text) {
    var out = null, last = 0, i = 0;
    while (i < text.length) {
      var c = pickAt(text, i);
      if (c) {
        if (!out) out = [];
        if (i > last) out.push(document.createTextNode(text.slice(last, i)));
        out.push(makeLink(c.key, c.ent));
        markLink(c.ent);
        i += c.key.length;
        last = i;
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
    if (!s || s.length < 4) return s;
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
        if (!v || v.length < 4) continue;
        if (skipParent(node.parentNode)) continue;
        var frag = processText(v);
        if (frag && node.parentNode) node.parentNode.replaceChild(frag, node);
      }
      return box.innerHTML;
    } catch (e) {
      return s;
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
    h += '<div class="ent-actions">' +
      '<button type="button" class="btn btn-solid" data-ent-map-asset="' + esc(a.id) + '">🗺️ 지도에서 위치 보기</button>' +
      '</div>';
    openSheet('🏢 ' + (a.name || '물건'), h);
  }

  function openAssetPick(ids) {
    var h = '<p class="ent-hint">같은 이름으로 등록된 물건이 ' + ids.length + '건 있습니다. 볼 물건을 골라 주세요.</p><div class="ent-rows">';
    ids.forEach(function (id) {
      var a = assetOf(id);
      if (!a) return;
      h += '<button type="button" class="ent-row" data-ent-asset="' + esc(a.id) + '">' +
        '<span class="ent-row-main"><b>' + esc(a.name) + '</b>' +
        '<em>' + esc([sectorLabel(a.sector), a.region, a.address].filter(Boolean).join(' · ')) + '</em></span>' +
        '<span class="ent-row-go">→</span></button>';
    });
    h += '</div>';
    openSheet('🏢 물건 선택', h);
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

  /* ───────────── 이동 ───────────── */
  function gotoTabAsset(id) {
    var a = assetOf(id);
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    leaveArticle();
    try { if (window.naiShowView) window.naiShowView('map'); } catch (e) { /* noop */ }
    setTimeout(function () {
      try { if (window.naiMap && window.naiMap.select) window.naiMap.select(id); } catch (e2) { /* noop */ }
      setTimeout(function () {
        try {
          var st = window.naiMap && window.naiMap.state;
          if (!st || !st.map || !st.index[id]) return;
          var c = st.map.getCenter(), la = Number(a.lat), ln = Number(a.lng);
          if (!isFinite(la) || !isFinite(ln)) return;
          if (Math.abs(c.getLat() - la) + Math.abs(c.getLng() - ln) > 0.02) window.naiMap.select(id);
        } catch (e3) { /* noop */ }
      }, 420);
    }, 90);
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
    } else if (t === 'investor') {
      openInvestor(key);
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
      gotoTabAsset(mapA.getAttribute('data-ent-map-asset'));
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
    link: link,
    build: build,
    openEntity: openEntity,
    /* 오탐 점검용 — 색인 키 목록 */
    keys: function () { return Object.keys(build().keys); }
  };
})();
