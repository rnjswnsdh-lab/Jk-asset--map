/* =============================================================================
   딜브릿지 (DealBridge) — ai_inline.js  (✨ AI 심층분석 — 페이지 안 패널, 2026-12-19 개정)
   -----------------------------------------------------------------------------
   · 기존 '✨ AI 심층분석(Pickle)' 버튼(ai.js 의 data-ai-pickle="detail"|"match")이
     pickle.com 새 창을 열지 않고, 이 패널을 같은 페이지 안에 띄워 바로 분석합니다.
       → 물건 상세: 물건 스펙 프롬프트(ai.js detailPrompt)
       → AI 매물 매칭: 조건·상위 후보 프롬프트(ai.js matchPrompt)
   · 서버는 Apps Script AiProxy.gs (ai_analyze / ai_status) — 키는 서버에만 있습니다.
       기본 Gemini(무료·공용 키) · 서버가 열어 준 경우 ChatGPT · Claude 선택
       키 미등록 모델은 사유를 표시하고 다른 모델로 임의 대체하지 않습니다.
   · 실패(키 미등록·한도·네트워크·권한 등)일 때만 프롬프트 복사 + 안내 폴백을 띄웁니다.
     pickle.com 새 창은 폴백에서도 자동으로 열리지 않습니다 — 사용자가 명시적으로
     [✨ Pickle ↗] 을 누를 때만 열립니다.
   · 같은 세션 안에서 재열기하면 그 물건·조건의 마지막 결과를 그대로 보여 줍니다.
   · 공개 API
       NAI_AI_INLINE.openAnalyze({scope:'detail'|'match', prompt?, title?, assetId?})  패널 열기 + 바로 분석
       NAI_AI_INLINE.open({prompt, title, scope, assetId, autoRun})                     패널 열기(매스 스터디 등)
       NAI_AI_INLINE.ask(prompt, {scope, mode, system, provider, keyMode})              Promise<{ok, text|message, ...}>
       NAI_AI_INLINE.status()                                                           Promise<ai_status 응답>
       NAI_AI_INLINE.mdToHtml(md)                                                       마크다운 → HTML
       NAI_AI_INLINE.close()
   · 스타일: ai_inline.css (같은 자산 확장)
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var MAX_CHARS = 16000;

  /* docstudio.js 와 같은 모델 목록 — 기본 Gemini(무료·공용 키) */
  var MODELS = [
    { k: 'gemini',    t: 'Gemini',  by: 'Google',    model: 'gemini-4-hydrogen', key: 'GEMINI_API_KEY' },
    { k: 'openai',    t: 'ChatGPT', by: 'OpenAI',    model: 'gpt-6.2-sol',       key: 'OPENAI_API_KEY' },
    { k: 'anthropic', t: 'Claude',  by: 'Anthropic', model: 'claude-sonnet-5-5', key: 'ANTHROPIC_API_KEY' }
  ];
  function modelOf(k) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].k === k) return MODELS[i]; return MODELS[0]; }

  var S = {
    mounted: false,
    open: false,
    busy: false,
    status: null,          /* null=미확인, ai_status 응답 */
    statusAt: 0,
    last: null,            /* 마지막 {prompt, text, provider, model, ms, at} */
    cache: {},             /* 같은 세션 재열기용 — key(scope|assetId|prompt hash) → 결과 */
    timer: null,
    abort: null,
    model: 'gemini',       /* 기본 Gemini */
    shownText: '',         /* 지금 화면에 렌더된 결과 텍스트(결과 복사 버튼용) */
    ctx: { title: '', scope: 'detail', assetId: '', key: '' }
  };

  /* ───────────────────────────── util ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function syncUrl() { return String(CFG.SYNC_URL || '').trim(); }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast');
    if (!el) { return; }
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    setTimeout(function () { el.classList.add('hidden'); }, 3200);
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
  function nowLabel(d) {
    d = d || new Date();
    var z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  function hash32(s) {
    var h = 5381, str = String(s || '');
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  /* ───────────────────────────── 현재 물건·프롬프트 ───────────────────────────── */
  function currentAsset() {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.selectedId || !st.index) return null;
      return st.index[st.selectedId] || null;
    } catch (e) { return null; }
  }
  function matchCtx() {
    try {
      var m = window.NAI_MATCH;
      if (!m || !m.context) return null;
      return m.context();
    } catch (e) { return null; }
  }

  /** scope: 'detail' | 'match' | 'mass' | 'free' */
  function promptFor(scope) {
    try {
      if (scope === 'match' && window.NAI_AI && window.NAI_AI.matchPrompt) return window.NAI_AI.matchPrompt();
      if (window.NAI_AI && window.NAI_AI.detailPrompt) {
        var a = currentAsset();
        if (a) return window.NAI_AI.detailPrompt(a);
      }
    } catch (e) { /* noop */ }
    return '';
  }

  function contextTitle(scope) {
    if (scope === 'match') return 'AI 매물 매칭 · 후보 심층검토';
    var a = currentAsset();
    if (a && a.name) return String(a.name);
    return '자유 질의';
  }

  /* ───────────────────────────── 서버 호출 ───────────────────────────── */
  function post(payload) {
    var url = syncUrl();
    if (!url) return Promise.reject({ code: 'no_server', message: 'config.js 의 SYNC_URL 이 비어 있어 서버 AI 를 쓸 수 없습니다.' });
    var t = token();
    if (!t) return Promise.reject({ code: 'no_token', message: '접속 세션이 없습니다. 접속코드로 다시 로그인해 주세요.' });
    var body = Object.assign({ token: t }, payload);
    var opt = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    };
    if (window.AbortController) {
      S.abort = new AbortController();
      opt.signal = S.abort.signal;
    }
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw { code: 'http_' + r.status, message: '서버 응답 오류(HTTP ' + r.status + ')' };
      return r.json();
    }).then(function (j) {
      if (!j) throw { code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
      return j;
    }).catch(function (e) {
      if (e && e.name === 'AbortError') throw { code: 'aborted', message: '요청을 취소했습니다.' };
      if (e && e.code) throw e;
      throw { code: 'network', message: '서버에 닿지 못했습니다(네트워크·배포 주소 확인).' };
    });
  }

  /** 서버 응답 정규화 — 구버전 서버는 `{ok:false, error:'unknown_action'}` 처럼 code 없이 옵니다 */
  function normalize(j) {
    if (!j) return { ok: false, code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
    if (!j.ok && !j.code && j.error) j.code = String(j.error);
    return j;
  }

  /** 서버 AI 연결 상태(키 등록 여부) — 30초 캐시 */
  function status(force) {
    var fresh = !force && S.status && (Date.now() - S.statusAt < 30000);
    if (fresh) return Promise.resolve(S.status);
    return post({ action: 'ai_status' }).then(function (j) {
      j = normalize(j);
      S.status = j && j.ok ? j : { ok: false, code: (j && j.code) || 'error', message: (j && j.message) || '' };
      S.statusAt = Date.now();
      return S.status;
    }).catch(function (e) {
      S.status = { ok: false, code: e.code || 'error', message: e.message || '' };
      S.statusAt = Date.now();
      return S.status;
    });
  }

  /**
   * 모델 사용 가능 여부 — docstudio.js 의 keyMode·sup.text·sup.use 로직을 그대로 따릅니다.
   *   반환 { ok, via:'server'|'own'|'', keyMode:'server'|'own'|undefined, tag, reason, model, unknown }
   *   - keyMode 는 요청의 key_mode 로 나갑니다. 구서버(use 없음)는 undefined = 서버 기본 경로.
   */
  function ukState() {
    return (S.status && S.status.ok && S.status.userkeys && S.status.userkeys.open) ? S.status.userkeys : null;
  }
  function ownKey(k) {
    var uk = ukState();
    var m = uk && uk.mine && uk.mine[k];
    return (m && m.set) ? m : null;
  }
  function modelAvail(k) {
    var sup = S.status;
    var m = modelOf(k);
    var model = (sup && sup.model && sup.model[k]) || m.model;
    if (!sup) {
      return { ok: k === 'gemini', via: k === 'gemini' ? '' : '', keyMode: undefined,
        tag: k === 'gemini' ? '' : '확인 중', reason: '서버 AI 상태를 확인하는 중입니다.', model: model, unknown: true };
    }
    if (sup.ok === false) {
      var code = sup.code || '';
      if (code === 'no_server') return { ok: false, via: '', keyMode: undefined, tag: '서버 미설정', reason: '서버 주소(SYNC_URL)가 설정되지 않았습니다.', model: model };
      if (code === 'no_token' || code === 'unauthorized') return { ok: false, via: '', keyMode: undefined, tag: '로그인 필요', reason: '접속 세션이 없습니다. 접속코드로 다시 로그인해 주세요.', model: model };
      if (code === 'forbidden' || code === 'readonly') return { ok: false, via: '', keyMode: undefined, tag: '권한 없음', reason: '이 계정에는 AI 분석 권한이 없습니다(밸류에이션·물건 지도 범위 필요).', model: model };
      return { ok: k === 'gemini', via: k === 'gemini' ? 'server' : '', keyMode: undefined,
        tag: k === 'gemini' ? '' : '확인 불가', reason: (sup.message || '서버 AI 상태를 확인하지 못했습니다.'), model: model, unknown: true };
    }
    if (sup.allowed === false) {
      return { ok: false, via: '', keyMode: undefined, tag: '권한 없음',
        reason: '이 계정에는 AI 분석 권한이 없습니다(밸류에이션·물건 지도 범위 필요). 관리자에게 부여를 요청하세요.', model: model };
    }
    if (sup.use && sup.use[k]) {
      var u = sup.use[k];
      if (u.ok) {
        var via = (u.via === 'own') ? 'own' : 'server';
        return { ok: true, via: via, keyMode: via, tag: '', reason: '', model: model };
      }
      var why;
      if (k === 'gemini') why = '서버에 GEMINI_API_KEY 가 등록되지 않았습니다.';
      else if (ukState()) why = m.t + ' 는 무료입니다 — 무료 등급은 Gemini만 쓸 수 있고, ' + m.t + ' 는 [내 키로 사용]에서 키를 등록해야 합니다.';
      else why = m.t + ' 는 지금 이 계정에서 쓸 수 없습니다 — 무료 등급은 Gemini만 제공하거나 서버에 ' + m.key + ' 가 등록되지 않았습니다. 지금은 Gemini를 쓰세요.';
      return { ok: false, via: '', keyMode: undefined, tag: '키 없음', reason: why, model: model };
    }
    /* 구서버(v21) — sup.text 만 옵니다. text = 공용(서버) 키 보유 여부(외부는 자기 키). */
    if (sup.text) {
      if (Object.prototype.hasOwnProperty.call(sup.text, k)) {
        if (sup.text[k]) {
          /* 구서버는 key_mode 를 모릅니다 — key_mode 없이 보내면 서버가 자기 키 → (관리자)서버 키 순으로 고릅니다. */
          return { ok: true, via: ownKey(k) ? 'own' : 'server', keyMode: undefined, tag: '', reason: '', model: model };
        }
        return { ok: false, via: '', keyMode: undefined, tag: '키 없음',
          reason: '서버에 ' + m.key + ' 가 등록되지 않았습니다. 지금은 Gemini를 쓸 수 있습니다.', model: model };
      }
      return { ok: false, via: '', keyMode: undefined, tag: '재배포 필요',
        reason: '이 서버에는 ' + m.t + ' 분기가 아직 없습니다(구버전 AiProxy). Apps Script 재배포 후 동작합니다.', model: model };
    }
    return { ok: k === 'gemini', via: k === 'gemini' ? 'server' : '', keyMode: undefined, tag: '', reason: '', model: model };
  }

  /**
   * 텍스트 분석 호출. 실패해도 reject 하지 않고 {ok:false, code, message} 로 돌려줍니다
   * (프런트가 항상 폴백 UI 를 그릴 수 있게).
   */
  function ask(prompt, opt) {
    opt = opt || {};
    var p = String(prompt || '').trim();
    if (!p) return Promise.resolve({ ok: false, code: 'bad_request', message: '분석할 내용이 없습니다. 물건을 먼저 선택하거나 질문을 입력하세요.' });
    if (p.length > MAX_CHARS) p = p.slice(0, MAX_CHARS);
    var payload = {
      action: 'ai_analyze',
      prompt: p,
      provider: opt.provider || 'gemini',
      mode: opt.mode || (opt.scope === 'mass' ? 'mass' : 'deal'),
      system: opt.system || '',
      scope: opt.scope || 'detail',
      asset_id: opt.assetId || ''
    };
    if (opt.keyMode) payload.key_mode = opt.keyMode;
    return post(payload).then(function (j) {
      return normalize(j);
    }).catch(function (e) {
      return { ok: false, code: e.code || 'error', message: e.message || String(e) };
    });
  }

  /** 조감도/투시도 이미지 생성 — 실패 시 {ok:false,...} */
  function renderMass(payload) {
    return post(Object.assign({ action: 'ai_render_mass' }, payload || {})).then(normalize).catch(function (e) {
      return { ok: false, code: e.code || 'error', message: e.message || String(e) };
    });
  }

  /* ───────────────────────────── 마크다운 → HTML ───────────────────────────── */
  /* 안전 원칙: 먼저 전부 escape 한 뒤, 우리가 만든 태그만 넣습니다. 원문 HTML 은 실행되지 않습니다. */
  function inlineMd(s) {
    var t = esc(s);
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, label, url) {
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    return t;
  }

  function splitRow(line) {
    var s = String(line).trim().replace(/^\|/, '').replace(/\|$/, '');
    var out = [], cur = '', inCode = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '`') { inCode = !inCode; cur += ch; continue; }
      if (ch === '|' && !inCode) { out.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function mdToHtml(src) {
    var lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
    var out = [], i = 0, para = [];
    function flushPara() {
      if (!para.length) return;
      out.push('<p>' + inlineMd(para.join(' ')) + '</p>');
      para = [];
    }
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*```/.test(line)) {
        flushPara();
        var lang = line.replace(/^\s*```/, '').trim();
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre class="aii-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]) && /\|/.test(lines[i + 1])) {
        flushPara();
        var head = splitRow(line);
        i += 2;
        var body = [];
        while (i < lines.length && /\|/.test(lines[i]) && String(lines[i]).trim() !== '') { body.push(splitRow(lines[i])); i++; }
        var h = '<div class="aii-table-wrap"><table class="aii-table"><thead><tr>' +
          head.map(function (c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        body.forEach(function (r) {
          h += '<tr>' + head.map(function (_, ci) { return '<td>' + inlineMd(r[ci] || '') + '</td>'; }).join('') + '</tr>';
        });
        h += '</tbody></table></div>';
        out.push(h);
        continue;
      }
      var hd = line.match(/^(#{1,4})\s+(.*)$/);
      if (hd) {
        flushPara();
        var lvl = Math.min(4, hd[1].length) + 2;
        out.push('<h' + lvl + ' class="aii-h">' + inlineMd(hd[2]) + '</h' + lvl + '>');
        i++; continue;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); out.push('<hr>'); i++; continue; }
      if (/^\s*>\s?/.test(line)) {
        flushPara();
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push('<blockquote>' + inlineMd(q.join(' ')) + '</blockquote>');
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
        flushPara();
        var ordered = /^\s*\d+[.)]\s+/.test(line);
        var items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
          i++;
        }
        out.push('<' + (ordered ? 'ol' : 'ul') + '>' + items.map(function (it) { return '<li>' + inlineMd(it) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>');
        continue;
      }
      if (String(line).trim() === '') { flushPara(); i++; continue; }
      para.push(String(line).trim());
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  /* ───────────────────────────── 패널 ───────────────────────────── */
  function ensurePanel() {
    var root = $('#aiInlineRoot');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'aiInlineRoot';
    root.className = 'aii-overlay hidden';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'aiiTitle');
    root.innerHTML = [
      '<div class="aii-panel">',
      '  <div class="aii-head">',
      '    <div class="aii-head-t">',
      '      <span class="aii-spark" aria-hidden="true">✨</span>',
      '      <h3 id="aiiTitle">AI 심층분석</h3>',
      '      <span class="aii-ctx" id="aiiCtx"></span>',
      '    </div>',
      '    <div class="aii-head-r">',
      '      <span class="aii-status" id="aiiStatus" title="서버 AI 연결 상태">연결 확인 중…</span>',
      '      <button type="button" class="aii-x" id="aiiClose" aria-label="닫기">×</button>',
      '    </div>',
      '  </div>',
      '  <div class="aii-sum" id="aiiSum"></div>',
      '  <div class="aii-note">이 화면에 보이는 물건 스펙(프롬프트)만 서버 AI로 보내 이 창에서 바로 분석합니다. ',
      '    확인된 사실과 추정을 구분해 표시하고, 수치는 가정을 밝힙니다. 서버 AI가 안 되면 프롬프트 복사 폴백을 안내합니다.</div>',
      '  <div class="aii-models">',
      '    <span class="aii-lbl">모델</span>',
      '    <div class="aii-seg" id="aiiModels">',
      MODELS.map(function (m) {
        return '<button type="button" class="aii-mbtn" data-aii-model="' + m.k + '">' + esc(m.t) + '<small>' + esc(m.by) + '</small></button>';
      }).join(''),
      '    </div>',
      '    <span class="aii-mnote" id="aiiModelNote"></span>',
      '  </div>',
      '  <details class="aii-pbox">',
      '    <summary>프롬프트 보기·수정 <span class="aii-len" id="aiiLen">0자</span></summary>',
      '    <textarea id="aiiPrompt" class="aii-input" spellcheck="false" placeholder="예) 이 물건을 매수자 관점에서 3줄로 평가하고, 실사 확인 항목 5개를 표로 정리해 주세요."></textarea>',
      '  </details>',
      '  <div class="aii-actions">',
      '    <button type="button" class="aii-btn main" id="aiiRun">↻ 이 물건 다시 분석</button>',
      '    <button type="button" class="aii-btn" id="aiiStop" hidden>■ 중지</button>',
      '    <button type="button" class="aii-btn" id="aiiCopyResult" disabled>결과 복사</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiPickle" title="프롬프트를 복사하고 pickle.com(앱 안내)을 새 창으로 엽니다 — 누를 때만 열립니다">✨ Pickle ↗</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiCloseB">닫기</button>',
      '  </div>',
      '  <div class="aii-meta" id="aiiMeta"></div>',
      '  <div class="aii-result" id="aiiResult">',
      '    <div class="aii-empty">프롬프트를 확인하고 <b>↻ 다시 분석</b>을 누르면 결과가 여기에 정리됩니다.</div>',
      '  </div>',
      '  <div class="aii-foot">',
      '    <span>결과는 참고용 분석입니다. 투자 판단 전 원문·공시로 재확인하세요.</span>',
      '    <span class="aii-time" id="aiiTime"></span>',
      '  </div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(root);

    root.addEventListener('click', function (e) {
      if (e.target === root) close();
    });
    $('#aiiClose', root).addEventListener('click', close);
    $('#aiiCloseB', root).addEventListener('click', close);
    $('#aiiRun', root).addEventListener('click', function () { run(); });
    $('#aiiStop', root).addEventListener('click', function () {
      if (S.abort) { try { S.abort.abort(); } catch (e) { /* noop */ } }
    });
    $('#aiiCopyResult', root).addEventListener('click', function () {
      if (!S.shownText) { toast('복사할 분석 결과가 아직 없습니다.', true); return; }
      copyText(S.shownText).then(function (ok) {
        toast(ok ? '분석 결과를 복사했습니다.' : '복사가 차단되었습니다 — 자물쇠 아이콘에서 클립보드 권한을 허용하세요.', !ok);
      });
    });
    /* Pickle — 사용자가 명시적으로 누를 때만: 프롬프트 복사 + pickle.com 새 창 */
    $('#aiiPickle', root).addEventListener('click', openPickle);
    $$('[data-aii-model]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        if (S.busy) return;
        var k = b.getAttribute('data-aii-model');
        var av = modelAvail(k);
        if (!av.ok) {
          toast(av.reason || '이 모델은 지금 쓸 수 없습니다.', true);
          paintModelNote();
          return;
        }
        S.model = k;
        paintModels();
        paintModelNote();
      });
    });
    $('#aiiPrompt', root).addEventListener('input', function () {
      $('#aiiLen', root).textContent = $('#aiiPrompt', root).value.length.toLocaleString('ko-KR') + '자';
    });
    document.addEventListener('keydown', function (e) {
      if (!S.open) return;
      if (e.key === 'Escape' && !S.busy) close();
    });
    return root;
  }

  /* 명시적 클릭 전용 — 패널의 [✨ Pickle ↗] / 실패 카드의 [Pickle ↗]. 자동으로 열지 않습니다. */
  function openPickle() {
    var root = $('#aiInlineRoot');
    var text = ($('#aiiPrompt', root) ? $('#aiiPrompt', root).value : '') || '';
    var u = (window.NAI_AI && window.NAI_AI.pickleUrl) ? window.NAI_AI.pickleUrl() : 'https://pickle.com';
    var win = null;
    try { win = window.open(u, 'oaabPickle'); } catch (e) { win = null; }
    try { if (win) win.opener = null; } catch (e2) { /* noop */ }
    copyText(text).then(function (ok) {
      if (ok) toast('프롬프트가 복사되었습니다 — 피클 대화창에 붙여넣기(Ctrl+V) 하세요');
      else toast('복사가 차단되었습니다 — 피클 대화창에서 물건명으로 다시 물어보세요.', true);
      if (!win) toast('새 창이 차단되었습니다 — pickle.com 을 직접 열어 붙여넣기(Ctrl+V) 하세요.', true);
    });
  }

  /* ───────────────────────────── 패널 페인트 ───────────────────────────── */
  function paintModels() {
    var root = $('#aiInlineRoot'); if (!root) return;
    $$('[data-aii-model]', root).forEach(function (b) {
      var k = b.getAttribute('data-aii-model');
      var av = modelAvail(k);
      var sub = b.querySelector('small');
      var tag = av.ok ? (av.via === 'own' ? '내 키' : '') : (av.tag || '사용 불가');
      if (sub) sub.textContent = modelOf(k).by + (tag ? ' · ' + tag : '');
      b.classList.toggle('on', k === S.model);
      b.classList.toggle('off', !av.ok);
      b.setAttribute('aria-pressed', k === S.model ? 'true' : 'false');
      b.setAttribute('aria-disabled', av.ok ? 'false' : 'true');
      b.title = av.ok ? ((av.reason || '') || (modelOf(k).t + ' — ' + av.model)) : (av.reason || '사용할 수 없습니다.');
    });
    var sel = $('[data-aii-model="' + S.model + '"]', root);
    if (sel && sel.classList.contains('off')) sel.classList.add('on');
  }

  function paintModelNote() {
    var el = $('#aiiModelNote'); if (!el) return;
    var m = modelOf(S.model);
    var av = modelAvail(S.model);
    if (!av.ok) {
      el.className = 'aii-mnote off';
      el.innerHTML = '<b>' + esc(m.t) + '</b> — ' + esc(av.reason || '지금은 쓸 수 없습니다.');
      return;
    }
    el.className = 'aii-mnote';
    var who = av.via === 'own' ? '내 키' : (av.via === 'server' ? '서버 키' : '서버 기본');
    if (S.model === 'gemini') {
      el.innerHTML = '선택: <b>Gemini</b> · ' + esc(av.model) + ' — 무료 등급(' + esc(who) + ')으로 분석합니다.';
    } else {
      el.innerHTML = '선택: <b>' + esc(m.t) + '</b> · ' + esc(av.model) + ' — ' + esc(who) + '로 분석합니다.';
    }
  }

  function paintStatus() {
    var el = $('#aiiStatus');
    if (!el) return;
    if (!syncUrl()) {
      el.textContent = '서버 미설정'; el.className = 'aii-status off';
      el.title = 'config.js SYNC_URL 이 비어 있습니다 — 외부 창 폴백만 가능';
      paintModels(); paintModelNote();
      return;
    }
    el.textContent = '연결 확인 중…'; el.className = 'aii-status wait';
    status().then(function (st) {
      if (!st || st.ok === false) {
        var code = st && st.code;
        var notYet = (code === 'no_server' || code === 'network' || code === 'unknown_action');
        el.textContent = notYet ? '서버 미배포'
          : (code === 'no_api_key' ? '키 미등록'
          : ((code === 'unauthorized' || code === 'forbidden') ? '권한 없음' : '연결 불가'));
        el.className = 'aii-status off';
        el.title = (st && st.message) || (notYet ? 'Apps Script 에 AiProxy.gs 를 추가하고 v17 로 배포하면 켜집니다(프롬프트 복사 폴백은 그대로 사용 가능).' : '');
      } else if (st.allowed === false) {
        el.textContent = '권한 없음'; el.className = 'aii-status off';
        el.title = '이 계정에는 AI 분석 권한이 없습니다(밸류에이션·물건 지도 범위 필요).';
      } else {
        var on = [];
        var sup = st.use || {};
        var t = st.text || {};
        MODELS.forEach(function (m) {
          var okU = (sup[m.k] && sup[m.k].ok) || (sup[m.k] == null && !!t[m.k]);
          if (okU) on.push(m.t);
        });
        if (on.length) {
          el.textContent = '연결됨 · ' + on.join('+');
          el.className = 'aii-status on';
          el.title = '오늘 한도 ' + ((st.limits && st.limits.text) || '-');
        } else {
          el.textContent = '키 미등록'; el.className = 'aii-status off';
          el.title = 'Apps Script 스크립트 속성에 GEMINI_API_KEY 를 넣고 새 버전 배포하면 켜집니다.';
        }
      }
      if (S.open) { paintModels(); paintModelNote(); }
    });
  }

  function paintCtx() {
    var root = $('#aiInlineRoot'); if (!root) return;
    var scope = S.ctx.scope;
    $('#aiiCtx', root).textContent = S.ctx.title || contextTitle(scope);
    var h = '';
    if (scope === 'detail') {
      var a = currentAsset();
      if (a) {
        h += '<span class="aii-sum-k">물건명</span><b>' + esc(txt(a.name) || '—') + '</b>';
        h += '<span class="aii-sum-k">소재지</span><span>' + esc(txt(a.address) || txt(a.region) || '—') + '</span>';
        h += '<span class="aii-sum-k">규모</span><span>' + esc(txt(a.scale_info) || '—') + '</span>';
      } else {
        h = '<span class="aii-sum-k">물건</span><span>선택된 물건이 없습니다.</span>';
      }
    } else if (scope === 'match') {
      var c = matchCtx();
      var q = c ? (txt(c.q) || txt(c.parsed && c.parsed.raw)) : '';
      var n = (c && c.results) ? c.results.length : 0;
      h += '<span class="aii-sum-k">검색 조건</span><b>' + esc(q || '—') + '</b>';
      h += '<span class="aii-sum-k">상위 후보</span><span>' + esc(String(n)) + '건</span>';
    } else {
      h = '<span class="aii-sum-k">질문</span><span>' + esc(S.ctx.title || '자유 질의') + '</span>';
    }
    $('#aiiSum', root).innerHTML = h;
    var run = $('#aiiRun', root);
    if (run && !S.busy) run.textContent = scope === 'match' ? '↻ 이 조건 다시 분석' : (scope === 'detail' ? '↻ 이 물건 다시 분석' : '⚡ 분석 실행');
  }

  function paintEmpty(msg) {
    var root = $('#aiInlineRoot'); if (!root) return;
    S.shownText = '';
    var cr = $('#aiiCopyResult', root); if (cr) cr.disabled = true;
    $('#aiiResult', root).innerHTML = '<div class="aii-empty">' + (msg ||
      '프롬프트를 확인하고 <b>↻ 다시 분석</b>을 누르면 결과가 여기에 정리됩니다.') + '</div>';
    $('#aiiMeta', root).innerHTML = '';
    $('#aiiTime', root).textContent = '';
  }

  function setBusy(on) {
    S.busy = on;
    var root = $('#aiInlineRoot');
    var run = $('#aiiRun', root), stop = $('#aiiStop', root);
    if (run) {
      run.disabled = on;
      if (!on) run.textContent = S.ctx.scope === 'match' ? '↻ 이 조건 다시 분석' : (S.ctx.scope === 'detail' ? '↻ 이 물건 다시 분석' : '⚡ 분석 실행');
      else run.textContent = '분석 중…';
    }
    if (stop) stop.hidden = !on;
    if (root) root.classList.toggle('aii-busy', on);
  }

  /* ───────────────────────────── 열기·닫기 ───────────────────────────── */
  function open(opt) {
    opt = opt || {};
    ensurePanel();
    var root = $('#aiInlineRoot');
    var scope = opt.scope || 'detail';
    var prompt = opt.prompt;
    if (prompt === undefined) prompt = promptFor(scope);
    prompt = prompt || '';
    var a = scope === 'detail' ? currentAsset() : null;
    S.ctx = {
      title: opt.title || contextTitle(scope),
      scope: scope,
      assetId: opt.assetId || (a && a.id) || '',
      key: ''
    };
    if (scope === 'detail' || scope === 'match') {
      S.ctx.key = scope + '|' + S.ctx.assetId + '|' + hash32(prompt);
    }
    var ta = $('#aiiPrompt', root);
    ta.value = prompt;
    ta.dispatchEvent(new Event('input'));
    paintCtx();
    paintModels();
    paintModelNote();
    painterReset(opt, prompt);

    root.classList.remove('hidden');
    S.open = true;
    document.body.classList.add('aii-body-lock');
    paintStatus();   /* status 캐시가 있으면 즉시, 없으면 받은 뒤 paintModels */

    if (opt.autoRun && prompt.trim() && !S.cache[S.ctx.key]) run();
    return root;
  }

  function painterReset(opt, prompt) {
    var root = $('#aiInlineRoot');
    var cached = S.ctx.key ? S.cache[S.ctx.key] : null;
    if (cached && cached.text) {
      paintSuccess(cached);
      return;
    }
    if (opt.autoRun && (prompt || '').trim()) {
      paintEmpty('분석을 준비하고 있습니다…');
    } else {
      paintEmpty();
    }
  }

  /** ✨ AI 심층분석 CTA(물건 상세·AI 매칭) 전용 진입 — 패널을 열고 바로 분석 */
  function openAnalyze(opt) {
    opt = opt || {};
    var scope = opt.scope === 'match' ? 'match' : 'detail';
    var prompt = opt.prompt;
    if (prompt === undefined) prompt = promptFor(scope);
    if (!prompt) {
      toast(scope === 'match' ? '매칭 결과가 없습니다. 먼저 조건으로 매칭을 실행해 주세요.'
        : '분석할 물건이 없습니다. 물건을 먼저 선택해 주세요.', true);
      return null;
    }
    return open({ scope: scope, prompt: prompt, title: opt.title, assetId: opt.assetId, autoRun: true });
  }

  function close() {
    var root = $('#aiInlineRoot');
    if (!root) return;
    root.classList.add('hidden');
    S.open = false;
    document.body.classList.remove('aii-body-lock');
    if (S.busy && S.abort) { try { S.abort.abort(); } catch (e) { /* noop */ } }
  }

  /* ───────────────────────────── 실행 ───────────────────────────── */
  function run() {
    if (S.busy) return;
    var root = $('#aiInlineRoot');
    var ta = $('#aiiPrompt', root);
    var prompt = ta ? ta.value.trim() : '';
    if (!prompt) { toast('분석할 내용이 없습니다. 물건을 먼저 선택하거나 질문을 입력하세요.', true); return; }

    var av = modelAvail(S.model);
    if (!av.ok) {
      /* 키 미등록 등 사유를 그대로 보여 주고 다른 모델로 임의 대체하지 않습니다. */
      paintModelNote();
      renderFailure({ code: 'model_unavailable', message: av.reason || (modelOf(S.model).t + ' 는 지금 쓸 수 없습니다.'),
        hint: '모델을 Gemini(무료)로 바꾸거나, 프롬프트 복사 폴백을 쓰세요. 다른 모델로 자동 대체하지 않습니다.' });
      return;
    }

    var res = $('#aiiResult'), meta = $('#aiiMeta');
    S.shownText = '';
    var cr = $('#aiiCopyResult', root); if (cr) cr.disabled = true;
    setBusy(true);
    var t0 = Date.now();
    var secs = 0;
    res.innerHTML = '<div class="aii-loading"><span class="aii-dots"><i></i><i></i><i></i></span> ' +
      esc(modelOf(S.model).t) + ' AI가 분석 중입니다… <span id="aiiSec">0</span>초' +
      '<div class="aii-loading-sub">보통 10~40초 걸립니다. 길면 [■ 중지] 후 프롬프트 복사 폴백을 쓰세요.</div></div>';
    meta.textContent = '';
    clearInterval(S.timer);
    S.timer = setInterval(function () {
      secs = Math.round((Date.now() - t0) / 1000);
      var s = $('#aiiSec'); if (s) s.textContent = secs;
      var tt = $('#aiiTime'); if (tt) tt.textContent = '';
    }, 500);

    var wantP = S.model;
    ask(prompt, {
      scope: S.ctx.scope, assetId: S.ctx.assetId, provider: wantP, keyMode: av.keyMode
    }).then(function (j) {
      clearInterval(S.timer); setBusy(false);
      var ms = (Date.now() - t0);
      if (j && j.ok) {
        var gotP = String(j.provider || wantP);
        var mismatch = gotP && gotP !== wantP;
        var rec = {
          prompt: prompt, text: j.text, provider: gotP, model: j.model || '',
          keySource: String(j.key_source || ''), ms: j.ms || ms, at: Date.now(),
          mismatch: mismatch, truncated: !!j.truncated
        };
        if (S.ctx.key) S.cache[S.ctx.key] = rec;
        S.last = rec;
        paintSuccess(rec);
        try { if (window.naiMap && window.naiMap.log) window.naiMap.log('ai_analysis', 'panel|' + S.ctx.scope + '|' + (S.ctx.assetId || '')); } catch (e) { /* noop */ }
        return;
      }
      renderFailure(j || {});
    });
  }

  function paintSuccess(rec) {
    var root = $('#aiInlineRoot');
    var res = $('#aiiResult', root), meta = $('#aiiMeta', root);
    S.shownText = rec.text || '';
    var when = nowLabel(rec.at ? new Date(rec.at) : new Date());
    var chips = '<span class="aii-chip on">' + esc(modelOf(rec.provider || S.model).t || rec.provider || 'AI') + '</span>' +
      (rec.model ? '<span class="aii-chip">' + esc(rec.model) + '</span>' : '') +
      '<span class="aii-chip">' + (Math.round((rec.ms || 0) / 100) / 10) + '초</span>' +
      (rec.keySource ? '<span class="aii-chip">' + esc(rec.keySource === 'own' ? '내 키' : '서버 키') + '</span>' : '');
    if (rec.mismatch) {
      chips += '<span class="aii-chip off">⚠ 요청한 모델(' + esc(modelOf(S.model).t) + ') 대신 ' +
        esc(modelOf(rec.provider).t) + '로 응답 — 서버가 아직 이 모델을 모릅니다</span>';
    }
    if (rec.truncated) chips += '<span class="aii-chip off">✂ 분량 상한으로 뒷부분 잘림</span>';
    chips += '<button type="button" class="aii-mini" id="aiiDl">.md 저장</button>';
    meta.innerHTML = chips;
    res.innerHTML = '<div class="aii-md">' + mdToHtml(rec.text) + '</div>';
    var cr = $('#aiiCopyResult', root); if (cr) cr.disabled = false;
    var dl = $('#aiiDl');
    if (dl) dl.addEventListener('click', function () {
      downloadText(rec.text, '딜브릿지_AI분석_' + when.replace(/[: ]/g, '') + '.md');
    });
    var tt = $('#aiiTime', root); if (tt) tt.textContent = '기준 ' + when;
    /* 같은 세션 재열기 때마다 다시 실행한 경우에도 캐시를 최신으로 */
    if (S.ctx.key) S.cache[S.ctx.key] = rec;
  }

  function downloadText(text, name) {
    try {
      var blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    } catch (e) { toast('파일 저장이 차단되었습니다.', true); }
  }

  var FAIL_LABEL = {
    model_unavailable: '선택한 모델을 쓸 수 없습니다',
    no_api_key: '서버에 AI 키가 아직 없습니다',
    need_own_key: '이 모델의 키가 서버에 없습니다',
    no_own_key: '이 모델의 키가 등록되지 않았습니다',
    no_server: '서버 주소(SYNC_URL)가 설정되지 않았습니다',
    no_token: '접속 세션이 없습니다',
    forbidden: '이 계정에는 AI 권한이 없습니다',
    quota_exceeded: '오늘 호출 한도를 넘었습니다',
    model_not_found: '설정된 모델명을 쓸 수 없습니다',
    image_model_unsupported: '이미지 모델을 쓸 수 없습니다',
    upstream_error: 'AI 서버 오류',
    network: '서버에 닿지 못했습니다',
    aborted: '요청을 취소했습니다',
    bad_request: '요청 형식 오류',
    unknown_action: '서버에 AI 프록시가 아직 없습니다',
    unauthorized: '접속 세션이 만료되었습니다',
    readonly: '이 계정에는 AI 권한이 없습니다'
  };

  var FAIL_HINT = {
    unknown_action: 'Apps Script 에 AiProxy.gs 를 추가하고 Code.gs 라우팅 4줄을 넣은 뒤 새 버전(v17)으로 배포하면 이 창에서 바로 분석됩니다. 지금은 아래 [프롬프트 복사] → 모두의 AI·Pickle 로 그대로 진행할 수 있습니다.',
    readonly: '관리자·사용 제한 계정으로 접속하거나 관리자에게 AI 범위(valuation·map) 부여를 요청하세요.',
    unauthorized: '접속코드로 다시 로그인한 뒤 시도해 주세요.',
    need_own_key: '무료 등급은 Gemini만 쓸 수 있습니다. Gemini를 고르거나, 관리자가 서버 키를 등록해야 이 모델을 쓸 수 있습니다.',
    no_api_key: '관리자가 Apps Script 스크립트 속성에 키를 넣고 재배포하면 켜집니다 — 지금은 Gemini 무료 등급 또는 프롬프트 복사 폴백을 쓰세요.'
  };

  function renderFailure(j) {
    var root = $('#aiInlineRoot');
    var res = $('#aiiResult', root), meta = $('#aiiMeta', root);
    S.shownText = '';
    var cr = $('#aiiCopyResult', root); if (cr) cr.disabled = true;
    var code = j.code || 'error';
    var label = FAIL_LABEL[code] || 'AI 호출 실패';
    var hint = j.hint || FAIL_HINT[code] || '';
    var body = j.message || (code === 'unknown_action'
      ? '서버(Apps Script)가 이 요청을 모릅니다 — AI 프록시가 아직 배포되지 않았습니다.'
      : '잠시 후 다시 시도해 주세요.');
    meta.innerHTML = '<span class="aii-chip off">' + esc(label) + '</span>' + (code ? '<span class="aii-chip">' + esc(code) + '</span>' : '') +
      '<span class="aii-chip">' + esc(modelOf(S.model).t) + (S.model !== 'gemini' ? ' 요청' : '') + '</span>';
    res.innerHTML = [
      '<div class="aii-fail">',
      '  <div class="aii-fail-h">⚠️ ' + esc(label) + '</div>',
      '  <div class="aii-fail-b">' + esc(body) + '</div>',
      hint ? '  <div class="aii-fail-hint">' + esc(hint) + '</div>' : '',
      '  <div class="aii-fail-acts">',
      '    <button type="button" class="aii-btn main" data-fb="copy">프롬프트 복사</button>',
      '    <button type="button" class="aii-btn" data-fb="adot">에이닷올</button>',
      '    <button type="button" class="aii-btn" data-fb="kakao">톡톡박사</button>',
      '    <button type="button" class="aii-btn" data-fb="kt">이음큐브</button>',
      '    <button type="button" class="aii-btn" data-fb="pickle" title="프롬프트를 복사하고 pickle.com(앱 안내)을 새 창으로 엽니다 — 누를 때만 열립니다">✨ Pickle ↗</button>',
      '    <button type="button" class="aii-btn ghost" data-fb="retry">다시 시도</button>',
      '  </div>',
      '  <div class="aii-fail-note">프롬프트 복사 폴백입니다. pickle.com 새 창은 위 [✨ Pickle ↗] 을 직접 누를 때만 열립니다. 서버 AI가 켜지면 이 창에서 바로 결과가 나옵니다.</div>',
      '</div>'
    ].join('\n');
    $$('[data-fb]', res).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-fb');
        if (k === 'copy') { copyText($('#aiiPrompt', root).value).then(function (ok) { toast(ok ? '프롬프트를 복사했습니다.' : '복사가 차단되었습니다.', !ok); }); return; }
        if (k === 'adot' || k === 'kakao' || k === 'kt') { openExternal(k); return; }
        if (k === 'pickle') { openPickle(); return; }
        if (k === 'retry') run();
      });
    });
  }

  /* 바깥 AI — 모두의 AI 3종 (2026-12-15 정식 오픈 · 전 국민 무료). 참고 허브: https://ai4all.go.kr
     실패 폴백에서만 씁니다 — 클릭 제스처 안에서 동기로 새 창을 엽니다. */
  var MOAI = {
    adot:  { name: '에이닷올(SKT)',   url: 'https://all.adot.ai',       win: 'oaabAdot' },
    kakao: { name: '톡톡박사(카카오)', url: 'https://ai4all.kakao.com',  win: 'oaabKakao' },
    kt:    { name: '이음큐브(KT)',    url: 'https://ai.daum.net/moai', win: 'oaabKT' }
  };
  function openExternal(key) {
    var p = MOAI[key];
    if (!p) return;
    var root = $('#aiInlineRoot');
    var text = ($('#aiiPrompt', root) ? $('#aiiPrompt', root).value : '');
    var win = null;
    try { win = window.open(p.url, p.win); } catch (e) { win = null; }
    try { if (win) win.opener = null; } catch (e2) { /* noop */ }
    copyText(text).then(function (ok) {
      if (ok) toast('프롬프트가 복사되었습니다 — 대화창에 붙여넣기(Ctrl+V) 하세요');
      else toast('복사가 차단되었습니다 — 자물쇠 아이콘에서 클립보드 권한을 허용하세요.', true);
      if (!win) toast('새 창이 차단되었습니다 — ' + p.name + '을(를) 직접 열어 붙여넣기(Ctrl+V) 하세요.', true);
    });
  }

  /* ✨ AI 심층분석 버튼은 이제 ai.js 가 직접 패널(openAnalyze)을 엽니다 — 별도 버튼을 더 넣지 않습니다. */
  function mount() {
    if (S.mounted) return;
    S.mounted = true;
  }

  /* ───────────────────────────── 공개 API ───────────────────────────── */
  window.NAI_AI_INLINE = {
    open: open,
    openAnalyze: openAnalyze,
    close: close,
    ask: ask,
    renderMass: renderMass,
    status: status,
    modelAvail: modelAvail,
    mdToHtml: mdToHtml,
    mount: mount,
    state: S
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
