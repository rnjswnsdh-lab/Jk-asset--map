#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""article_lint.py — 딜브릿지·캐마(JK 캐피탈마켓)·NBL 아티클 발행 전 검사기 (v1.0.0)

기준 문서: deliverables/아티클_발행_기준_20261221.md / 각 저장소 ARTICLES_RULES.md
  A. 원문 유사도   : 원문과 공백 제외 20자 이상 연속 일치 FAIL, 15~19자 WARN (직접인용은 제외·별도 집계)
  B. 직접인용      : 인용 1개=문장 1개, 본문 글자 수 대비 10% 이내, 인용 직후 매체·날짜(·제목) 표기
  C. 출처 표기     : 매체·날짜·원문 URL 필수 (JSON: source, date, source_url / HTML·MD: 블록별 매체·날짜)
  D. 교차 중복     : NBL↔딜브릿지/캐마, 같은 사이트 내 별도 기사 간 공백 제외 30자 이상 일치 FAIL
                     (딜브릿지↔캐마의 동일 정본 데일리 브리핑 동시 게재는 '공유 게재 페어'로 예외)
  E. 기타          : 추측·미확인 표현 WARN, 수치 단위 누락 WARN, 연락처·이메일·주민번호 FAIL

판정: PASS / FAIL(FAIL 1건 이상) / INCOMPLETE(원문 대조 불가 — source_text 없음)
사용 예:
  python3 tools/article_lint.py --article art.json --out report.json
  python3 tools/article_lint.py --html deliverables/articles/daily_20261219.html \\
        --source-text-file tools/data/original_snippets_20261221.json --out r.json
  python3 tools/article_lint.py --article art.json --fetch-source --out r.json
"""
from __future__ import annotations

import argparse
import array
import bisect
import datetime
import hashlib
import html as htmlmod
import json
import os
import re
import sys
import urllib.error
import urllib.request
import zlib

VERSION = "1.0.0"
RULES_VERSION = "2026-12-21"

# ── 기준값 ────────────────────────────────────────────────────────────────
SIM_FAIL = 20          # A: 원문 대비 공백 제외 연속 일치 FAIL (자)
SIM_WARN = 15          # A: WARN 구간 시작 (자)
QUOTE_MAX_SENTS = 1    # B: 직접인용 1개에 허용 문장 수
QUOTE_MAX_RATIO = 0.10 # B: 직접인용 글자 수 / 본문 글자 수 상한
CROSS_FAIL = 30        # D: 사이트/기사 간 공백 제외 연속 일치 FAIL (자)
CROSS_WARN = 20        # D: WARN 구간
SHINGLE_K = CROSS_FAIL # D: 인덱싱 길이(30자)

# ── 정규식 ────────────────────────────────────────────────────────────────
RE_DATE_FULL = re.compile(r"(20\d{2})[-./](\d{1,2})[-./](\d{1,2})")
RE_DATE_SHORT = re.compile(r"(?<!\d)(\d{1,2})[-./](\d{1,2})(?!\d)")
RE_DATE_KR = re.compile(r"(20\d{2})년\s*(\d{1,2})월")
RE_URL = re.compile(r"https?://[^\s<>\"')\]]+")
RE_PHONE = re.compile(r"(?<!\d)0\d{1,2}[-. ]\d{3,4}[-. ]\d{4}(?!\d)")
RE_CELL = re.compile(r"(?<!\d)01[016789][-. ]?\d{3,4}[-. ]?\d{4}(?!\d)")
RE_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
RE_RRN = re.compile(r"(?<![\d/\-A-Za-z])\d{6}[- ]?[1-4]\d{6}(?![\d/\-A-Za-z])")

# 매체·기관 이름(접미 패턴 + 주요 매체 목록). 낱말 경계 없이 검사한다.
MEDIA_SUFFIX = (
    r"(?:뉴스|뉴스핌|일보|경제|신문|신문사|비즈|타임스|미디어|저널|데일리|리포트|시대|투데이|"
    r"워치|이데일리|연합뉴스|뉴시스|머니투데이|조선비즈|한국경제|매일경제|파이낸셜뉴스|더벨|"
    r"딜사이트|빌딩로그인|코어비트|프레스뉴스|블로터|ZDNet|이투데이|헤럴드경제|아시아경제|"
    r"아시아투데이|서울경제|주택경제|중도일보|경기일보|당진시대|새군산신문|군산시|새만금개발청|"
    r"국토교통부|금융감독원|DART|금융위원회|기획재정부|행정안전부|통계청|한국은행|한국부동산원|"
    r"온비드|캠코|코레일|한국철도공사|SPI|REONE|세빌스|Savills|CBRE|JLL|쿠시먼|Cushman|"
    r"딜북뉴스|딜북|뉴스1|뉴스톱|토요경제|비즈워치|동아일보|조선일보|중앙일보|한겨레|경향신문|"
    r"서울신문|문화일보|부산일보|매일신문|전자신문|한국경제TV|KBS|MBC|SBS|JTBC|YTN|채널A|TV조선|"
    r"보도자료|뉴스룸|홈페이지|공시|IR|한국신용신문|이코노믹리뷰|서울파이낸스|뉴스버스|시그워치|인베스트조선|"
    r"조선|파이낸셜|헤럴드|연합|이코노미스트|비즈니스워치|한국경제|머니투데이|뉴스토마토|프레시안|오마이뉴스)"
)
MEDIA_HINT = re.compile(
    r"([가-힣A-Za-z&.\s]{1,14}" + MEDIA_SUFFIX + r"|"
    r"([가-힣]{2,6}\s?(?:기자|건축가|대표|이사|상무|전무|본부장|팀장|연구원|교수|소장|위원|변호사|회계사|"
    r"애널리스트|발표자|출연)|발표자|출연자|회차|팟캐스트|프로그램))"
)
# 인용 출처로 인정하는 보조 표기(팟캐스트·인터뷰 정리 trend 글): 회차·발표자·인터뷰 등
ATTRIB_HINT = re.compile(
    r"(발표자|출연|회차|방송|팟캐스트|프로그램|인터뷰|기자|건축가|대표|이사|상무|전무|본부장|팀장|연구원|교수|"
    r"변호사|회계사|애널리스트|관계자|당국|정부|서울시|금융당국)"
)

UNVERIFIED = re.compile(
    r"(알려졌다|알려져\s?있다|전해졌다|전해진다|관계자에\s?따르면|보도에\s?따르면|것으로\s?보인다|것으로\s?관측|"
    r"추정된다|추정되는|소문|카더라)"
)
UNVERIFIED_BLOCKING = re.compile(r"보도에\s?따르면[^.]{0,40}$")

NUM_RE = re.compile(r"(?<![\d,.A-Za-z])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)")
UNIT_RE = re.compile(
    r"\s?(?:억\s?원|조\s?원|만\s?원|원|달러|USD|억원대|조원대|억|조|만|㎡|m²|평|%p?|‰|MW|kW|kV|MVA|GW|GWh|ha|"
    r"개|건|층|명|주|일|년|월|좌|실|배|bp|톤|t(?!\w)|석|대|곳|개사|%대|회|호|m(?![A-Za-z]))"
)

DATE_LIKE_RE = re.compile(
    r"(?:20\d{2}[-./–—]\d{1,2}[-./–—]\d{1,2}|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[-./–—]\d{1,2}|"
    r"\d{1,2}:\d{2}(?::\d{2})?|20\d{2}년(?:\s?\d{1,2}월)?(?:\s?\d{1,2}일)?|"
    r"제?\d{1,3}기|\d{1,2}호봉)"
)
SRC_PAREN_RE = re.compile(
    r"[\(\[（][^\(\)\[\]（）]{0,120}(?:뉴스|일보|경제|신문|SPI|DART|공시|보도자료|더벨|딜사이트|코어비트|"
    r"블로그인|리포트|REONE|세빌스|CBRE|JLL|쿠시먼|20\d{2}-\d{1,2}-\d{1,2})[^\(\)\[\]（）]{0,120}[\)\]）]"
)
# 범위 표기('~', '-') 뒤의 두 번째 수치에 단위가 붙는 경우, 복합 단위('2조 6,750억원', '112만 4,000㎡')까지 인정
UNIT_AHEAD_RE = re.compile(r"^\s?(?:[~∼]\s?[\d,.]+\s?|(?:조|억|만)\s?[\d,.]+\s?)\S{0,3}" + UNIT_RE.pattern)

# 직접인용으로 보는 따옴표: 굽은/곧은 큰따옴표만(「」『』는 법령·문서 제목 표기로 흔해 인용으로 세지 않는다)
QUOTE_PATTERNS = [
    re.compile(r"“([^”]{1,600}?)”"),
    re.compile(r"\"([^\"]{1,600}?)\""),
]
TITLE_LIKE_QUOTE = re.compile(r"(법|령|규칙|고시|법률|조약|계획|구역|지구|특별법|조|항|호|제도)$")

BLOCK_TAG_RE = re.compile(r"</?(?:p|li|ul|ol|div|tr|td|th|br|h[1-6]|blockquote|section|article)\b[^>]*>", re.I)
HEADING_TAG_RE = re.compile(r"<h[1-6]\b[^>]*>.*?</h[1-6]>", re.I | re.S)


# ── 텍스트 유틸 ───────────────────────────────────────────────────────────
def norm_ws(s: str) -> str:
    """공백 제거(유사도 계산용)."""
    return re.sub(r"\s+", "", s or "")


def strip_html(html: str) -> str:
    """HTML 조각 → 블록 단위 텍스트(줄바꿈 유지)."""
    if not html:
        return ""
    s = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", html)
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = re.sub(r"(?i)</(p|li|div|tr|h[1-6]|blockquote|section|article)>", "\n", s)
    s = re.sub(r"(?i)<h[1-6]\b[^>]*>", "\x01", s)          # 제목 시작 표식
    s = re.sub(r"(?is)<[^>]+>", " ", s)
    s = htmlmod.unescape(s)
    s = s.replace("\x01", "")
    s = s.replace("\u00a0", " ")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in s.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def html_headings(html: str) -> list:
    out = []
    for m in HEADING_TAG_RE.finditer(html or ""):
        t = re.sub(r"(?is)<[^>]+>", " ", m.group(0))
        t = htmlmod.unescape(t).strip()
        if t:
            out.append(t)
    return out


def split_sentences(text: str) -> list:
    """문장 분리: 따옴표 밖에서 [.!?] 뒤 공백일 때 자른다(인용문 안은 자르지 않는다)."""
    out = []
    for line in (text or "").split("\n"):
        line = line.strip()
        if not line:
            continue
        buf = []
        depth = 0
        i = 0
        n = len(line)
        while i < n:
            ch = line[i]
            buf.append(ch)
            if ch in "“「『":
                depth += 1
            elif ch in "”」』":
                depth = max(0, depth - 1)
            elif ch == '"':
                depth = 0 if depth else 1
            if ch in ".!?" and depth == 0 and i + 1 < n and line[i + 1].isspace():
                j = i + 1
                while j < n and line[j].isspace():
                    j += 1
                if j < n and line[j] not in "”」』)）]":
                    seg = "".join(buf).strip()
                    if seg:
                        out.append(seg)
                    buf = []
                    i = j
                    continue
            i += 1
        seg = "".join(buf).strip()
        if seg:
            out.append(seg)
    return out


def find_quotes(sentence: str) -> list:
    """문장 안의 인용 범위 [(start, end, content)] — 중첩은 첫 패턴 우선."""
    spans = []
    taken = [False] * len(sentence)
    for pat in QUOTE_PATTERNS:
        for m in pat.finditer(sentence):
            a, b = m.start(), m.end()
            if any(taken[a:b]):
                continue
            for i in range(a, b):
                taken[i] = True
            spans.append((a, b, sentence[a + 1:b - 1]))
    spans.sort()
    return spans


def strip_quotes(sentence: str, spans: list) -> str:
    """인용 부분을 공백으로 치환한 문장(유사도 비교용)."""
    if not spans:
        return sentence
    buf, last = [], 0
    for a, b, _ in spans:
        buf.append(sentence[last:a])
        buf.append(" ")
        last = b
    buf.append(sentence[last:])
    return "".join(buf)


def mask_html_with_spans(html: str) -> str:
    """HTML에서 태그를 지우되 문장 구조(줄바꿈)는 유지. 제목(h1~h6)은 \x02로 표시."""
    s = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", html or "")
    s = re.sub(r"(?is)<h[1-6]\b[^>]*>", "\x02", s)
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = re.sub(r"(?i)</(p|li|div|tr|h[1-6]|blockquote|section|article)>", "\n", s)
    s = re.sub(r"(?is)<[^>]+>", " ", s)
    s = htmlmod.unescape(s).replace("\u00a0", " ")
    return s


def mask_md(md: str) -> str:
    """마크다운에서 제목(#)·인용(>)·표 구분선을 표시해 문장 추출에서 다룬다."""
    out = []
    for ln in (md or "").split("\n"):
        if ln.startswith("#"):
            out.append("\x02" + ln.lstrip("#").strip())
        elif ln.startswith(">"):
            out.append(ln.lstrip("> ").strip())
        else:
            out.append(ln)
    return "\n".join(out)


def parse_date(s: str):
    """문자열에서 첫 날짜(YYYY-MM-DD) 추출. 20xx 연도가 없으면 연도 없는 짧은 날짜."""
    if not s:
        return None
    m = RE_DATE_FULL.search(s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            return datetime.date(y, mo, d)
        except ValueError:
            return None
    m = RE_DATE_KR.search(s)
    if m:
        try:
            return datetime.date(int(m.group(1)), int(m.group(2)), 1)
        except ValueError:
            return None
    return None


def has_date(s: str) -> bool:
    return bool(s and (RE_DATE_FULL.search(s) or RE_DATE_KR.search(s) or RE_DATE_SHORT.search(s)))


def has_media(s: str) -> bool:
    return bool(s and MEDIA_HINT.search(s))


# ── 최장 공통 부분문자열 (Suffix Automaton) ──────────────────────────────
class SuffixAutomaton:
    """텍스트 하나(또는 여러 개를 \x00로 이은 것)에 대한 최장 공통 부분문자열 질의."""

    def __init__(self, text: str):
        nxt = [{}]
        link = [-1]
        length = [0]
        last = 0
        for ch in text:
            cur = len(nxt)
            nxt.append({})
            length.append(length[last] + 1)
            link.append(0)
            p = last
            while p != -1 and ch not in nxt[p]:
                nxt[p][ch] = cur
                p = link[p]
            if p == -1:
                link[cur] = 0
            else:
                q = nxt[p][ch]
                if length[p] + 1 == length[q]:
                    link[cur] = q
                else:
                    clone = len(nxt)
                    nxt.append(dict(nxt[q]))
                    length.append(length[p] + 1)
                    link.append(link[q])
                    while p != -1 and nxt[p].get(ch) == q:
                        nxt[p][ch] = clone
                        p = link[p]
                    link[q] = link[cur] = clone
            last = cur
        self.nxt, self.link, self.length = nxt, link, length

    def longest(self, s: str):
        """(최장 길이, 그 부분문자열) 반환."""
        nxt, link, length = self.nxt, self.link, self.length
        v = 0
        l = 0
        best = 0
        best_end = 0
        for i, ch in enumerate(s):
            while v and ch not in nxt[v]:
                v = link[v]
                l = length[v]
            if ch in nxt[v]:
                v = nxt[v][ch]
                l += 1
                if l > best:
                    best = l
                    best_end = i
            else:
                v = 0
                l = 0
        if best == 0:
            return 0, ""
        return best, s[best_end - best + 1:best_end + 1]


# ── 사이트 데이터 로더 ────────────────────────────────────────────────────
def find_workspace(start: str = None) -> str:
    """워크스페이스 루트(work/, deliverables/ 가 있는 곳) 찾기."""
    cands = []
    if start:
        cands.append(os.path.abspath(start))
    here = os.path.dirname(os.path.abspath(__file__))
    cands += [here, os.path.dirname(here), os.getcwd(), os.path.dirname(os.getcwd())]
    for c in cands:
        p = os.path.abspath(c)
        for _ in range(5):
            if os.path.isdir(os.path.join(p, "work")) and os.path.isdir(os.path.join(p, "deliverables")):
                return p
            np = os.path.dirname(p)
            if np == p:
                break
            p = np
    return os.path.abspath(os.path.join(here, "..", ".."))


def load_dealbridge(ws: str, path: str = None) -> list:
    p = path or os.path.join(ws, "tools", "data", "dealbridge_articles_snapshot.json")
    if not os.path.exists(p):
        p2 = os.path.join(ws, "_tmp_arts.json")
        if not os.path.exists(p2):
            return []
        p = p2
    j = json.load(open(p, encoding="utf-8"))
    items = j.get("items") or []
    out = []
    for x in items:
        out.append({"site": "dealbridge", "id": x.get("id") or "", "date": x.get("date") or "",
                    "title": x.get("title") or "", "body": x.get("body") or "",
                    "summary": x.get("summary") or "", "source": x.get("source") or "",
                    "status": x.get("status") or ""})
    return out


def load_jkcm(ws: str) -> list:
    p = os.path.join(ws, "work", "jkcm", "assets", "data.js")
    if not os.path.exists(p):
        return []
    s = open(p, encoding="utf-8").read()
    i = s.find("window.JKCM")
    if i < 0:
        return []
    b = s.find("{", i)
    obj, _ = json.JSONDecoder().raw_decode(s[b:])
    out = []
    for a in obj.get("articles") or []:
        out.append({"site": "jkcm", "id": a.get("id") or "", "date": a.get("date") or "",
                    "title": a.get("title") or "", "body": a.get("body") or "",
                    "summary": a.get("summary") or "", "source": a.get("source") or "",
                    "source_url": a.get("source_url") or "", "status": a.get("status") or ""})
    return out


def load_nbl(ws: str) -> list:
    p = os.path.join(ws, "work", "nbl", "data", "nbl_articles.js")
    if not os.path.exists(p):
        return []
    s = open(p, encoding="utf-8").read()
    i = s.find("window.NBL_ARTICLES")
    if i < 0:
        return []
    b = s.find("{", i)
    obj, _ = json.JSONDecoder().raw_decode(s[b:])
    out = []
    for a in obj.get("items") or []:
        text = " ".join(x for x in [a.get("title") or "", a.get("summary") or "", a.get("body") or ""] if x)
        out.append({"site": "nbl", "id": a.get("id") or "", "date": (a.get("published_at") or a.get("date") or "")[:10],
                    "title": a.get("title") or "", "body": text,
                    "summary": a.get("summary") or "", "source": a.get("publisher") or "",
                    "source_url": a.get("url") or "", "status": ""})
    return out


DAILY_TITLE_RE = re.compile(r"(데일리|주말)\s*딜\s*브리핑|^\d{1,2}/\d{1,2}\s*(데일리|주말|월요일|화요일|수요일|목요일|금요일|토요일|일요일)")
TREND_TITLE_KEY = lambda t: "trend:" + re.sub(r"\s+", "", t or "")[:30]


def shared_key(site: str, art_id: str, date: str, title: str) -> str:
    """'공유 게재 페어'(딜브릿지↔캐마 동일 정본: 데일리 브리핑·기획 trend) 판별 키."""
    d = (date or "")[:10]
    if site == "dealbridge":
        if re.match(r"^art-\d{8}-daily$", art_id or ""):
            return "daily:" + (d or art_id)
        if (art_id or "").startswith("trend-"):
            return TREND_TITLE_KEY(title)
        return ""
    if site == "jkcm":
        if "딜 브리핑" in (title or "") or re.match(r"^\d{1,2}/\d{1,2}\s*(데일리|주말)", (title or "").strip()):
            return "daily:" + d
        return TREND_TITLE_KEY(title)
    return ""


def article_shared_key(article: dict) -> str:
    d = (article.get("date") or "")[:10]
    title = article.get("title") or ""
    if re.match(r"^art-\d{8}-daily$", article.get("id") or "") or (title and DAILY_TITLE_RE.search(title)):
        return "daily:" + d
    fn = os.path.basename(article.get("_file") or "")
    if fn.startswith("daily_") and d:
        return "daily:" + d
    if (article.get("id") or "").startswith("trend-") and title:
        return TREND_TITLE_KEY(title)
    if fn.startswith("trend-") and title:
        return TREND_TITLE_KEY(title)
    if article.get("_site") == "jkcm" and title:
        return TREND_TITLE_KEY(title)
    return ""


class CrossIndex:
    """사이트별 30자 shingle 해시 → 기사 인덱스. 일치 후보 기사만 정밀 대조."""
    import array as _array

    def __init__(self, entries: list, k: int = SHINGLE_K):
        self.k = k
        self.entries = entries
        self.by_site = {}
        self.owner = {}        # site -> {crc32(30gram): [entry_idx, ...]}
        for e in entries:
            raw = e.get("body") or ""
            e["_norm"] = norm_ws(strip_html(raw) if "<" in raw else raw)
            e["_date"] = parse_date(e.get("date") or "")
            self.by_site.setdefault(e["site"], []).append(e)
        for site, es in self.by_site.items():
            d = {}
            for idx, e in enumerate(es):
                t = e["_norm"]
                n = len(t)
                if n < k:
                    continue
                for i in range(n - k + 1):
                    h = zlib.crc32(t[i:i + k].encode("utf-8")) & 0xFFFFFFFF
                    v = d.get(h)
                    if v is None:
                        d[h] = idx
                    elif isinstance(v, int):
                        if v != idx:
                            d[h] = [v, idx]
            self.owner[site] = d
        self._warn_cache = {}
        self._sam_cache = {}

    def _warn_window_text(self, site: str, anchor_date, days: int = 7, cap: int = 20000):
        """경고(20~29자) 구간 대조용 소규모 날짜 창 텍스트. 창이 크면 None."""
        key = (site, anchor_date, days)
        if key in self._warn_cache:
            return self._warn_cache[key]
        es = self.by_site.get(site, [])
        if anchor_date is None:
            sel = es[:3]
        else:
            sel = [e for e in es if e["_date"] and abs((e["_date"] - anchor_date).days) <= days]
        text = "\x00".join(e["_norm"] for e in sel)
        res = text if 0 < len(text) <= cap else None
        self._warn_cache[key] = res
        return res

    def match(self, site: str, sentence_norm: str, anchor_date, exclude_keys=None):
        """sentence_norm(공백 제거)에 대해 site 코퍼스에서의 최장 일치(길이, 부분문자열, 기사) 반환."""
        k = self.k
        n = len(sentence_norm)
        if n < CROSS_WARN:
            return 0, "", None
        es = self.by_site.get(site, [])
        if not es:
            return 0, "", None
        idxs = None
        if n >= k:
            d = self.owner.get(site) or {}
            found = set()
            for i in range(n - k + 1):
                h = zlib.crc32(sentence_norm[i:i + k].encode("utf-8")) & 0xFFFFFFFF
                v = d.get(h)
                if v is None:
                    continue
                if isinstance(v, int):
                    found.add(v)
                else:
                    found.update(v)
            idxs = sorted(found)
        if idxs:
            # 후보 기사만 이어붙여 정밀 대조 (SAM은 후보 묶음별로 캐시)
            key = (site, tuple(idxs))
            if key in self._sam_cache:
                sam, cands = self._sam_cache[key]
            else:
                clist = [es[i] for i in idxs]
                if anchor_date is not None:
                    clist.sort(key=lambda e: abs((e["_date"] - anchor_date).days) if e["_date"] else 99999)
                cands, total = [], 0
                for e in clist:
                    ln = len(e["_norm"])
                    if cands and total + ln > 60000:
                        break
                    cands.append(e); total += ln + 1
                text = "\x00".join(e["_norm"] for e in cands)
                sam = SuffixAutomaton(text)
                if len(self._sam_cache) > 80:
                    self._sam_cache.clear()
                self._sam_cache[key] = (sam, cands)
            L, sub = sam.longest(sentence_norm)
            if L < CROSS_WARN:
                return 0, "", None
            owner = None
            for e in cands:
                if sub and sub in e["_norm"]:
                    owner = e
                    break
            return L, sub, owner or cands[0]
        # 20~29자 경고 구간: 가까운 날짜 창(±7일, 작을 때만)에서 대조
        wt = self._warn_window_text(site, anchor_date)
        if not wt:
            return 0, "", None
        wkey = ("win", site, anchor_date)
        if wkey in self._sam_cache:
            sam = self._sam_cache[wkey]
        else:
            sam = SuffixAutomaton(wt)
            if len(self._sam_cache) > 80:
                self._sam_cache.clear()
            self._sam_cache[wkey] = sam
        L, sub = sam.longest(sentence_norm)
        if L < CROSS_WARN:
            return 0, "", None
        owner = None
        for e in es:
            if e["_norm"] and sub and sub in e["_norm"]:
                owner = e
                break
        return L, sub, owner


# ── 원문 텍스트 ──────────────────────────────────────────────────────────
def fetch_source_text(url: str, timeout: int = 20) -> str:
    """원문 URL 본문을 가져와 텍스트로 정리(외부 API·유료 서비스 없음, 표준 라이브러리만)."""
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; article-lint/1.0; internal reading check)",
        "Accept-Language": "ko,en;q=0.8",
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
        ctype = ""
        try:
            ctype = r.headers.get("Content-Type", "")
        except Exception:
            pass
        text = raw.decode("utf-8", errors="replace")
        if "euc-kr" in ctype.lower() or "EUC-KR" in ctype:
            text = raw.decode("euc-kr", errors="replace")
        if "<" in text:
            text = strip_html(text)
        return text[:200000]
    except (urllib.error.URLError, urllib.error.HTTPError, OSError, ValueError) as e:
        raise RuntimeError("fetch failed: %s" % e)


# ── 본체 ─────────────────────────────────────────────────────────────────
class Finding(dict):
    def __init__(self, clause, level, code, detail, sentence="", **kw):
        super().__init__(clause=clause, level=level, code=code, detail=detail, sentence=sentence, **kw)


def scrub_dates_and_sources(s: str) -> str:
    """단위 검사에서 날짜·시각·출처 괄호를 빼기 위한 전처리."""
    s = SRC_PAREN_RE.sub(" ", s or "")
    s = DATE_LIKE_RE.sub(" ", s)
    return s


def sentence_records(article: dict):
    """아티클에서 블록 목록 추출: [{'text':..., 'heading':bool, 'kind':'html'|'md'|'plain'}]"""
    html = article.get("body") or ""
    src = article.get("_source_format") or ""
    if src == "md":
        masked = mask_md(html)
        fmt = "plain"
    elif html.lstrip().startswith("#") and "<" not in html[:200] and src == "md":
        masked = mask_md(html)
        fmt = "plain"
    elif "<" in html:
        masked = mask_html_with_spans(html)
        fmt = "html"
    else:
        masked = html
        fmt = "plain"
    blocks = []
    for raw_line in masked.split("\n"):
        line = raw_line.strip()
        if not line:
            continue
        heading = line.startswith("\x02")
        line = line.replace("\x02", "").strip()
        if heading:
            blocks.append({"text": line, "heading": True})
        else:
            blocks.append({"text": line, "heading": False})
    return blocks


def analyze(article: dict, originals: list, cross: CrossIndex = None, args=None) -> dict:
    """article: {id,date,title,body,summary,source,source_url,source_text, _source_format}"""
    args = args or argparse.Namespace()
    findings = []
    blocks = sentence_records(article)
    attr_blocks = [b for b in blocks if not b["heading"]]

    # 문장 목록 구성
    sents = []   # {'text','block_idx','heading','is_meta','quotes':[(a,b,c)],'norm','sim_text'}
    for bi, b in enumerate(blocks):
        if b["heading"]:
            sents.append({"text": b["text"], "block_idx": bi, "heading": True, "is_meta": True, "quotes": [], "sim": ""})
            continue
        # 출처 괄호만 있는 줄(예: "(연합뉴스 2026-12-18 10:48 · 조선비즈 2026-12-18 15:48)")은 문장에서 제외
        t = b["text"]
        if re.fullmatch(r"[\(\[（].*[\)\]）]\s*", t) and has_media(t) and has_date(t):
            sents.append({"text": t, "block_idx": bi, "heading": False, "is_meta": True, "quotes": [], "sim": ""})
            continue
        for s in split_sentences(t):
            s = re.sub(r"\s+", " ", s).strip()
            qs = find_quotes(s)
            sim = strip_quotes(s, qs)
            sents.append({"text": s, "block_idx": bi, "heading": False, "is_meta": False,
                          "quotes": qs, "sim": norm_ws(sim), "raw_norm": norm_ws(s)})

    # 본문 글자 수(참고)
    body_text = "\n".join(b["text"] for b in blocks if not b["heading"])
    body_norm_len = len(norm_ws(body_text))
    eligible = [s for s in sents if not s["is_meta"] and len(s.get("raw_norm", "")) >= 15]
    fact_eligible = [s for s in sents if not s["is_meta"] and len(s.get("sim", "")) >= 15]

    # ── A. 원문 유사도 ────────────────────────────────────────────────
    A = {"status": "PASS", "threshold_fail": SIM_FAIL, "threshold_warn": SIM_WARN,
         "originals": [{"label": o.get("label"), "chars": len(norm_ws(o.get("text", "")))} for o in originals],
         "max_match": 0, "checked_sentences": 0, "warn_sentences": 0, "fail_sentences": 0,
         "quote_max_match": 0, "findings": []}
    if not originals:
        A["status"] = "SKIPPED"
        findings.append(Finding("A", "WARN" if (getattr(args, "allow_missing_source", False) or getattr(args, "legacy", False)) else "INCOMPLETE",
                                "A-NOSRC", "원문 텍스트 미확보 — source_text 스니펫(또는 --fetch-source) 필요, 원문 대조 미실시"))
    else:
        sams = []
        for o in originals:
            txt = norm_ws(o.get("text", ""))
            if txt:
                sams.append((o, SuffixAutomaton(txt)))
        # 문장별 최장 일치
        for s in fact_eligible:
            if not s["sim"]:
                continue
            best = (0, "", None)
            for o, sam in sams:
                L, sub = sam.longest(s["sim"])
                if L > best[0]:
                    best = (L, sub, o.get("label"))
            A["checked_sentences"] += 1
            s["src_match"] = best
            if best[0] > A["max_match"]:
                A["max_match"] = best[0]
            if best[0] >= SIM_FAIL:
                A["fail_sentences"] += 1
                f = Finding("A", "FAIL", "A-20",
                            f"원문과 {best[0]}자 연속 일치(기준 {SIM_FAIL}자 이상)",
                            s["text"], match_len=best[0], matched=best[1], source=best[2])
                findings.append(f)
                A["findings"].append(f)
            elif best[0] >= SIM_WARN:
                A["warn_sentences"] += 1
                f = Finding("A", "WARN", "A-15",
                            f"원문과 {best[0]}자 연속 일치(경고 {SIM_WARN}~{SIM_FAIL - 1}자)",
                            s["text"], match_len=best[0], matched=best[1], source=best[2])
                findings.append(f)
                A["findings"].append(f)
        # 인용부호 안은 별도 집계(제외)
        for s in sents:
            if s["is_meta"] or not s.get("quotes"):
                continue
            for _, _, content in s["quotes"]:
                c = norm_ws(content)
                if len(c) < 10:
                    continue
                for o, sam in sams:
                    L, _ = sam.longest(c)
                    if L > A["quote_max_match"]:
                        A["quote_max_match"] = L
        if A["fail_sentences"]:
            A["status"] = "FAIL"
        elif A["warn_sentences"]:
            A["status"] = "WARN"

    # ── B. 직접인용 ──────────────────────────────────────────────────
    B = {"status": "PASS", "quote_count": 0, "quote_chars": 0, "body_chars": body_norm_len,
         "quote_ratio": 0.0, "findings": []}
    q_chars = 0
    # 팟캐스트·인터뷰 정리(trend) 글: 상단에 출처(회차·발행일)와 발표자가 선언돼 있으면
    # 발표자 구술 인용은 그 회차 출처로 갈음한다(제28조 인용의 출처 명시를 문서 단위로 한 것).
    is_trend = bool(article.get("_source_format") == "md"
                    or (article.get("id") or "").startswith("trend-")
                    or os.path.basename(article.get("_file") or "").startswith("trend-"))
    trend_attr = bool(is_trend and re.search(r"(기준일|출처|발행|회차|팟캐스트|프로그램|대담|인터뷰|방송)", body_text[:4000]))
    for s in sents:
        if s["is_meta"] or not s.get("quotes"):
            continue
        n_direct_in_sentence = 0
        for (a, b, content) in s["quotes"]:
            cn = norm_ws(content)
            # 짧은 강조 따옴표("가격" 등)·법령/문서 제목은 직접인용으로 세지 않는다
            if len(cn) < 8 or TITLE_LIKE_QUOTE.search(cn):
                continue
            n_direct_in_sentence += 1
            B["quote_count"] += 1
            q_chars += len(cn)
            blk = blocks[s["block_idx"]]["text"] if s["block_idx"] < len(blocks) else s["text"]
            ctx = s["text"]
            ok_media = bool(has_media(ctx) or ATTRIB_HINT.search(ctx) or has_media(blk) or ATTRIB_HINT.search(blk) or trend_attr)
            ok_date = bool(has_date(ctx) or has_date(blk))
            has_paren = bool(re.search(r"[\(\[（〈]", ctx[b:]) or bool(re.search(r"[\(\[（〈].{2,}[)\]）〉]", ctx)) or bool(RE_URL.search(ctx)))
            if not ok_media:
                f = Finding("B", "FAIL", "B-ATTR", "직접인용 직후 매체명(출처) 표기 없음", s["text"])
                findings.append(f); B["findings"].append(f)
            elif not ok_date and not article.get("date"):
                f = Finding("B", "FAIL", "B-DATE", "직접인용 출처에 날짜 없음", s["text"])
                findings.append(f); B["findings"].append(f)
            elif not ok_date:
                f = Finding("B", "WARN", "B-ATTR2", "직접인용 문장·블록에 날짜 표기 없음(아티클 기준일만 있음)", s["text"])
                findings.append(f); B["findings"].append(f)
            elif not has_paren:
                f = Finding("B", "WARN", "B-ATTR2", "직접인용 직후 괄호 출처(매체·일자·제목/링크) 표기가 분명하지 않음", s["text"])
                findings.append(f); B["findings"].append(f)
        if n_direct_in_sentence > QUOTE_MAX_SENTS:
            f = Finding("B", "FAIL", "B-SENT",
                        f"한 문장에 직접인용 {n_direct_in_sentence}개(기준 문장 1개당 1회)", s["text"])
            findings.append(f); B["findings"].append(f)
    B["quote_chars"] = q_chars
    B["quote_ratio"] = round(q_chars / body_norm_len, 4) if body_norm_len else 0.0
    if B["quote_ratio"] > QUOTE_MAX_RATIO:
        f = Finding("B", "FAIL", "B-RATIO", f"직접인용 비중 {B['quote_ratio'] * 100:.1f}% (기준 {QUOTE_MAX_RATIO * 100:.0f}% 이내)")
        findings.append(f); B["findings"].append(f)
    if any(f["level"] == "FAIL" for f in B["findings"]):
        B["status"] = "FAIL"
    elif B["findings"]:
        B["status"] = "WARN"

    # ── C. 출처 표기 ────────────────────────────────────────────────
    C = {"status": "PASS", "has_source": bool((article.get("source") or "").strip()),
         "has_date": bool((article.get("date") or "").strip()),
         "source_url_count": 0, "source_url_present": False, "blocks_checked": 0,
         "blocks_missing": 0, "urls_in_body": len(RE_URL.findall(article.get("body") or "")),
         "findings": []}
    src_url = article.get("source_url")
    urls = []
    if isinstance(src_url, str):
        urls = [u for u in re.split(r"[\s,]+", src_url) if u]
    elif isinstance(src_url, (list, tuple)):
        urls = [str(u) for u in src_url if u]
    C["source_url_count"] = len([u for u in urls if RE_URL.match(u)])
    C["source_url_present"] = C["source_url_count"] > 0
    if article.get("_input_kind", getattr(args, "input_kind", "")) == "json":
        if not C["has_source"]:
            f = Finding("C", "FAIL", "C-MEDIA", "source(매체) 비어 있음"); findings.append(f); C["findings"].append(f)
        if not C["has_date"]:
            f = Finding("C", "FAIL", "C-DATE", "date(기준일) 비어 있음"); findings.append(f); C["findings"].append(f)
        if not C["source_url_present"]:
            f = Finding("C", "FAIL", "C-URL", "source_url 필수 필드가 비어 있음(신규 아티클 URL 필수)")
            findings.append(f); C["findings"].append(f)
    # 블록(문단·불릿) 단위 매체·날짜 확인 — JSON·HTML·MD 모두.
    art_has_attr = (
        has_media(" ".join(blocks[i]["text"] for i in range(min(2, len(blocks)))))
        and has_date(" ".join(blocks[i]["text"] for i in range(min(2, len(blocks)))))
    )
    for bi, b in enumerate(blocks):
        if b["heading"]:
            continue
        t = b["text"]
        if len(norm_ws(t)) < 20:
            continue
        C["blocks_checked"] += 1
        if has_date(t) and (has_media(t) or ATTRIB_HINT.search(t)):
            continue
        if article.get("_source_format") == "md" and art_has_attr:
            continue   # 기획·인터뷰 정리(trend): 상단 출처(회차·발행일)로 갈음
        C["blocks_missing"] += 1
        lvl = "WARN" if getattr(args, "legacy", False) else "FAIL"
        f = Finding("C", lvl, "C-ATTR", "블록에 매체·날짜 표기 없음", t[:200])
        findings.append(f); C["findings"].append(f)
    if any(f["level"] == "FAIL" for f in C["findings"]):
        C["status"] = "FAIL"

    # ── D. 교차 중복 ────────────────────────────────────────────────
    D = {"status": "PASS", "enabled": bool(cross), "threshold_fail": CROSS_FAIL, "threshold_warn": CROSS_WARN,
         "shared_key": article_shared_key(article), "exempt_shared": [], "matches": [], "exempt_boilerplate": [],
         "findings": []}
    boiler = getattr(args, "boilerplate", None) or []
    boiler_norm = [norm_ws(b) for b in boiler if b]
    if cross is not None:
        anchor = parse_date(article.get("date") or "")
        mykey = D["shared_key"]
        sites = ["dealbridge", "jkcm", "nbl"]
        my_site = article.get("_site") or ""
        art_raw = article.get("body") or ""
        art_norm = norm_ws(strip_html(art_raw) if "<" in art_raw else art_raw)
        for s in fact_eligible:
            sn = s["sim"]
            if len(sn) < CROSS_WARN:
                continue
            for site in sites:
                L, sub, owner = cross.match(site, sn, anchor)
                if L < CROSS_WARN:
                    continue
                ex = False
                okey = None
                if owner is not None:
                    okey = shared_key(site, owner.get("id", ""), owner.get("date", ""), owner.get("title", ""))
                    if site in ("dealbridge", "jkcm") and mykey and okey == mykey:
                        ex = True
                    # 같은 사이트 자기 자신(동일 기사·같은 본문) 제외
                    if site == my_site and owner and (
                            (owner.get("id") and owner.get("id") == article.get("id"))
                            or (art_norm and owner.get("_norm") == art_norm)):
                        ex = True
                rec = {"site": site, "match_len": L, "matched": sub, "sentence": s["text"][:160],
                       "owner_id": owner.get("id") if owner else "", "owner_date": owner.get("date") if owner else "",
                       "owner_title": (owner.get("title") or "")[:60] if owner else "", "exempt": ex}
                if ex:
                    D["exempt_shared"].append(rec)
                    continue
                if sub and any(sub in b for b in boiler_norm):
                    rec["exempt"] = True
                    D["exempt_boilerplate"].append(rec)
                    continue
                D["matches"].append(rec)
                if L >= CROSS_FAIL:
                    intra = (site == my_site)
                    code = "D-INTRA" if intra else "D-CROSS"
                    det = ("같은 사이트 내 다른 기사와 " if intra else f"{site} 기사와 ") + f"{L}자 연속 일치(기준 {CROSS_FAIL}자)"
                    f = Finding("D", "FAIL", code, det, s["text"], match_len=L, matched=sub, site=site)
                    findings.append(f); D["findings"].append(f)
                else:
                    f = Finding("D", "WARN", "D-20", f"{site} 기사와 {L}자 연속 일치(경고)", s["text"], match_len=L, matched=sub, site=site)
                    findings.append(f); D["findings"].append(f)
    if any(f["level"] == "FAIL" for f in D["findings"]):
        D["status"] = "FAIL"
    elif D["findings"]:
        D["status"] = "WARN"

    # ── E. 기타 ─────────────────────────────────────────────────────
    E = {"status": "PASS", "findings": []}
    # E1 추측·미확인 표현
    for s in sents:
        if s["is_meta"]:
            continue
        if UNVERIFIED.search(s["text"]):
            blk = blocks[s["block_idx"]]["text"] if s["block_idx"] < len(blocks) else s["text"]
            if not (has_media(blk) and has_date(blk)):
                f = Finding("E", "WARN", "E-UNVERIFIED", "출처 없는 추측·미확인 표현", s["text"])
                findings.append(f); E["findings"].append(f)
        m = UNVERIFIED_BLOCKING.search(s["text"])
        if m and not has_media(s["text"]):
            f = Finding("E", "WARN", "E-REPORTED", "‘보도에 따르면’에 매체명 없음", s["text"])
            findings.append(f); E["findings"].append(f)
    # E2 수치 단위
    unit_missing = []
    for s in sents:
        if s["is_meta"]:
            continue
        scrubbed = scrub_dates_and_sources(s["text"])
        for m in NUM_RE.finditer(scrubbed):
            tok = m.group(1).replace(",", "")
            try:
                val = float(tok)
            except ValueError:
                continue
            if val < 100:      # 100 이상 수치만(연도·비율 등 소수·한자리 오탐 방지)
                continue
            tail = scrubbed[m.end():m.end() + 18]
            # 지번(853-8)·전화·목록(·) 표기는 수치 단위 검사에서 제외
            if re.match(r"^\s?[-·]\s?\d", tail):
                continue
            t2 = re.sub(r"^[\s~∼\-·]*[\d,.]*\s?", "", tail)
            if not UNIT_RE.match(t2) and not UNIT_AHEAD_RE.search(tail[:12]):
                unit_missing.append({"sentence": s["text"][:120], "number": m.group(1), "tail": tail[:12]})
    E["unit_missing"] = unit_missing[:20]
    E["unit_missing_count"] = len(unit_missing)
    if unit_missing:
        f = Finding("E", "WARN", "E-UNIT", f"단위 없는 수치 {len(unit_missing)}건(기준 100 이상)", unit_missing[0]["sentence"])
        findings.append(f); E["findings"].append(f)
    # E3 개인정보
    for s in sents:
        for rx, code, nm in ((RE_EMAIL, "E-PII-EMAIL", "이메일"), (RE_CELL, "E-PII-PHONE", "휴대전화번호"),
                             (RE_PHONE, "E-PII-TEL", "전화번호"), (RE_RRN, "E-PII-RRN", "주민등록번호형 문자열")):
            if rx.search(s["text"]):
                f = Finding("E", "FAIL", code, f"개인정보({nm}) 기재", s["text"])
                findings.append(f); E["findings"].append(f)
    if any(f["level"] == "FAIL" for f in E["findings"]):
        E["status"] = "FAIL"
    elif E["findings"]:
        E["status"] = "WARN"

    # ── 종합 ────────────────────────────────────────────────────────
    levels = [f["level"] for f in findings]
    n_fail = levels.count("FAIL")
    n_warn = levels.count("WARN")
    n_inc = levels.count("INCOMPLETE")
    if n_fail:
        verdict = "FAIL"
    elif n_inc:
        verdict = "INCOMPLETE"
    else:
        verdict = "PASS"

    report = {
        "tool": "article_lint.py", "version": VERSION, "rules_version": RULES_VERSION,
        "generated_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "article": {
            "id": article.get("id") or "", "date": article.get("date") or "",
            "title": article.get("title") or "", "source_file": article.get("_file") or "",
            "chars": body_norm_len, "sentences": len(eligible),
            "sim_checked_sentences": A["checked_sentences"],
        },
        "verdict": verdict,
        "summary": {"FAIL": n_fail, "WARN": n_warn, "INCOMPLETE": n_inc},
        "clauses": {"A_similarity": A, "B_quotes": B, "C_source": C, "D_cross_site": D, "E_other": E},
        "findings": sorted(findings, key=lambda f: ({"FAIL": 0, "INCOMPLETE": 1, "WARN": 2}.get(f["level"], 9), f["clause"])),
    }
    return report


# ── 입력 로더 ────────────────────────────────────────────────────────────
def load_article(path: str, input_kind: str = "") -> dict:
    raw = open(path, encoding="utf-8").read()
    low = path.lower()
    art = {}
    if low.endswith(".json") or (not low.endswith((".html", ".htm", ".md")) and raw.lstrip().startswith("{")):
        j = json.loads(raw)
        if isinstance(j, dict) and isinstance(j.get("item"), dict):
            j = j["item"]
        if isinstance(j, list):
            j = j[0] if j else {}
        art = dict(j)
        art["_source_format"] = "md" if (art.get("body") or "").lstrip().startswith("#") else "plain"
        art.setdefault("_input_kind", "json")
    elif low.endswith((".md", ".markdown")):
        art = {"body": raw, "title": "", "_source_format": "md", "_input_kind": "md"}
        m = re.search(r"^#\s+(.+)$", raw, re.M)
        if m:
            art["title"] = m.group(1).strip()
        m = re.search(r"기준일\**:?\s*(20\d{2}[-./]\d{1,2}[-./]\d{1,2})", raw)
        if m:
            art["date"] = m.group(1).replace(".", "-").replace("/", "-")
        if not art.get("date"):
            m = re.search(r"정리일\**:?\s*(20\d{2}-\d{2}-\d{2})", raw)
            if m:
                art["date"] = m.group(1)
    else:
        art = {"body": raw, "title": "", "_source_format": "plain", "_input_kind": "html"}
        m = re.search(r"<h2[^>]*>(.*?)</h2>", raw, re.I | re.S)
        if m:
            art["title"] = htmlmod.unescape(re.sub(r"<[^>]+>", " ", m.group(1))).strip()
        # daily_YYYYMMDD.html → 날짜
        bn = os.path.basename(path)
        m = re.search(r"(20\d{2})(\d{2})(\d{2})", bn)
        if m:
            art["date"] = f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
        # 파일 안의 기준일 표기
        if not art.get("date"):
            m = re.search(r"(20\d{2})-(\d{2})-(\d{2})", raw)
            if m:
                art["date"] = m.group(0)
        # trend-*.md처럼 날짜가 파일명에 없으면 상단 기준일
    art["_file"] = path
    return art


def collect_originals(article: dict, args) -> list:
    outs = []
    st = article.get("source_text")
    if st:
        if isinstance(st, list):
            for i, t in enumerate(st):
                if isinstance(t, dict):
                    outs.append({"label": t.get("label") or f"source_text[{i}]", "text": t.get("text") or ""})
                else:
                    outs.append({"label": f"source_text[{i}]", "text": str(t)})
        else:
            outs.append({"label": "source_text", "text": str(st)})
    for p in (getattr(args, "source_text_file", None) or []):
        j = json.load(open(p, encoding="utf-8"))
        # 형식 1: {"text": "..."} / {"items": [{label,text}]} / {key: [..]} 중 이 아티클 것
        picked = None
        if isinstance(j, dict):
            key = article.get("id") or ""
            base = os.path.splitext(os.path.basename(article.get("_file") or ""))[0]
            for k in (key, base):
                if k and k in j:
                    picked = j[k]
                    break
            if picked is None and ("text" in j or "items" in j):
                picked = j
        if picked is None:
            continue
        if isinstance(picked, dict) and "items" in picked:
            picked = picked["items"]
        if isinstance(picked, dict) and "text" in picked:
            picked = [picked]
        if isinstance(picked, list):
            for i, it in enumerate(picked):
                if isinstance(it, dict):
                    outs.append({"label": it.get("label") or it.get("media") or f"{os.path.basename(p)}[{i}]",
                                 "text": it.get("text") or it.get("quote") or ""})
                else:
                    outs.append({"label": f"{os.path.basename(p)}[{i}]", "text": str(it)})
    if getattr(args, "fetch_source", False):
        urls = article.get("source_url")
        if isinstance(urls, str):
            urls = [u for u in re.split(r"[\s,]+", urls) if u]
        for u in (urls or []):
            if not RE_URL.match(str(u)):
                continue
            try:
                txt = fetch_source_text(str(u))
                outs.append({"label": "fetch:" + str(u)[:80], "text": txt})
            except RuntimeError as e:
                outs.append({"label": "fetch-fail:" + str(u)[:80], "text": "", "error": str(e)})
    return [o for o in outs if (o.get("text") or "").strip()]


def print_summary(rep: dict, stream=sys.stdout):
    a = rep["article"]
    w = stream.write
    w(f"[{rep['verdict']}] {a.get('date', '')} {a.get('title', '')[:70]}  ({a.get('source_file', '')})\n")
    w(f"  문장 {a.get('sentences')} · 요약 FAIL {rep['summary']['FAIL']} / WARN {rep['summary']['WARN']} / INCOMPLETE {rep['summary']['INCOMPLETE']}\n")
    for cl, name in (("A_similarity", "A 원문 유사도"), ("B_quotes", "B 직접인용"), ("C_source", "C 출처 표기"),
                     ("D_cross_site", "D 교차 중복"), ("E_other", "E 기타")):
        c = rep["clauses"][cl]
        extra = ""
        if cl == "A_similarity":
            extra = f" max={c.get('max_match')}자 checked={c.get('checked_sentences')}"
        elif cl == "B_quotes":
            extra = f" quotes={c.get('quote_count')} ratio={c.get('quote_ratio', 0) * 100:.1f}%"
        elif cl == "D_cross_site":
            extra = f" matches={len(c.get('matches') or [])} exempt_shared={len(c.get('exempt_shared') or [])}"
        w(f"  {name:12s} {c.get('status'):10s}{extra}\n")
    for f in rep["findings"][:12]:
        w(f"  - [{f['level']}] {f['clause']} {f['code']} {f['detail']} | {f['sentence'][:90]}\n")
    if len(rep["findings"]) > 12:
        w(f"  … 외 {len(rep['findings']) - 12}건 (JSON 리포트 참조)\n")


def main(argv=None):
    ap = argparse.ArgumentParser(description="딜브릿지·캐마·NBL 아티클 발행 전 lint (원문 유사도·인용·출처·교차 중복)")
    ap.add_argument("--article", action="append", help="아티클 JSON/HTML/MD 파일 (여러 번 지정 가능)")
    ap.add_argument("--out", help="JSON 리포트 저장 경로")
    ap.add_argument("--source-text-file", action="append", help="원문 스니펫 JSON 파일")
    ap.add_argument("--fetch-source", action="store_true", help="source_url을 HTTP로 받아 원문 대조(실패 시 source_text 사용)")
    ap.add_argument("--workspace", help="워크스페이스 루트(기본: 자동 탐지)")
    ap.add_argument("--dealbridge-json", help="딜브릿지 아티클 스냅샷 JSON 경로")
    ap.add_argument("--no-cross", action="store_true", help="D 교차 중복 검사 생략")
    ap.add_argument("--legacy", action="store_true",
                    help="기존 게재분 검사 모드 — 원문 대조 불가(NOSRC)는 WARN, HTML·MD 블록 출처 누락은 WARN")
    ap.add_argument("--allow-missing-source", action="store_true",
                    help="원문 텍스트가 없어도 WARN으로 두고 진행(레거시 일괄 검사용, INCOMPLETE 대신 PASS/WARN)")
    ap.add_argument("--site", help="검사 대상 아티클의 사이트(dealbridge|jkcm|nbl) — 같은 사이트 내 중복 판별용")
    ap.add_argument("--json", action="store_true", help="표준출력 대신 JSON만")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args(argv)

    paths = args.article or []
    if not paths:
        ap.error("--article 파일을 하나 이상 지정하세요")

    ws = find_workspace(args.workspace)
    bp_path = os.path.join(ws, "tools", "data", "boilerplate_allowlist.json")
    if os.path.exists(bp_path):
        try:
            bp = json.load(open(bp_path, encoding="utf-8"))
            args.boilerplate = bp.get("items") if isinstance(bp, dict) else bp
        except Exception:
            args.boilerplate = []
    cross = None
    if not args.no_cross:
        entries = load_dealbridge(ws, args.dealbridge_json) + load_jkcm(ws) + load_nbl(ws)
        if entries:
            cross = CrossIndex(entries)

    reports = []
    for p in paths:
        art = load_article(p)
        if args.site:
            art["_site"] = args.site
        args.input_kind = art.get("_input_kind", "")
        originals = collect_originals(art, args)
        rep = analyze(art, originals, cross, args)
        reports.append(rep)
        if not args.quiet and not args.json:
            print_summary(rep)

    out_doc = reports[0] if len(reports) == 1 else {"count": len(reports), "reports": reports}
    if args.json:
        print(json.dumps(out_doc, ensure_ascii=False, indent=1))
    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(out_doc, f, ensure_ascii=False, indent=1)
        if not args.quiet and not args.json:
            print("saved:", args.out)
    worst = "PASS"
    if any(r["verdict"] == "FAIL" for r in reports):
        worst = "FAIL"
    elif any(r["verdict"] == "INCOMPLETE" for r in reports):
        worst = "INCOMPLETE"
    return 0 if worst == "PASS" else (2 if worst == "FAIL" else 3)


if __name__ == "__main__":
    sys.exit(main())
