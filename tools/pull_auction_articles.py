#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""딜브릿지 경·공매 아티클 자동 수집기 (pull_auction_articles)

경·공매 개인·실무 투자자에게 유용한 최신 기사(법원경매 · 온비드/캠코 공매 · 아파트/오피스텔/빌라
경매 낙찰가율 · 전세사기/HUG · 부동산 PF 공매 · 주담대/규제·세제)를 Google 뉴스 RSS(최근 N일)에서
모아 정적 데이터 ``auction_articles.json`` 에 append-only 로 쌓는다.

- 저장 항목: 제목 · 매체 · 발행일(KST) · 요약(매체 메타 설명 200자 이내) · 원문 링크 · 주제/태그.
  기사 전문은 복제하지 않는다(요약은 매체가 제공한 메타 설명을 길이 제한해 발췌).
- 기존 수집분은 지우거나 덮어쓰지 않고 새 기사만 추가한다(제목 정규화 해시로 중복 제외).
- 하루 브리핑(auc-daily-YYYYMMDD, daily:true)을 오늘 날짜로 만든다. 이 항목만 같은 날 재실행 시
  최신 수집분으로 다시 만든다.
- Google 뉴스 링크는 원문 기사 URL 로 풀고(실패하면 Google 뉴스 링크 유지), 원문 페이지의
  og:description / meta description 으로 요약을 채운다(실패하면 요약 없이 제목만).

사용 예
  python3 tools/pull_auction_articles.py                        # 매일: 최근 7일, 하루 최대 6건
  python3 tools/pull_auction_articles.py --window-days 7 --per-day 6
  python3 tools/pull_auction_articles.py --max-new 60 --workers 4   # 첫 백필
  python3 tools/pull_auction_articles.py --dry-run              # 파일 쓰지 않고 결과만 출력
  python3 tools/pull_auction_articles.py --no-briefing          # 브리핑 생성 생략

종료 코드: 0 이면 성공(신규 0건 포함), 2 이면 수집 자체가 실패.
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import email.utils
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(BASE_DIR)
DEFAULT_FILE = os.path.join(REPO_DIR, "auction_articles.json")
KST = dt.timezone(dt.timedelta(hours=9))

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")

# (검색어, 가중치) — 경·공매 실무에 유용한 주제 위주. when:{N}d 는 Google 뉴스 검색 연산자.
QUERIES = [
    ("법원경매", 1.0),
    ("부동산 경매", 1.0),
    ("아파트 경매", 0.9),
    ("강남 아파트 경매", 0.6),
    ("오피스텔 경매", 0.8),
    ("빌라 경매", 0.8),
    ("상가 경매", 0.8),
    ("온비드 공매", 1.0),
    ("캠코 공매", 1.0),
    ("압류재산 공매", 0.9),
    ("신탁공매", 0.9),
    ("경매 유찰", 0.9),
    ("경매 낙찰가율", 1.0),
    ("전세사기 HUG", 1.0),
    ("전월세 안심신탁", 0.9),
    ("부동산 PF 공매", 0.9),
    ("주담대 규제", 0.9),
    ("가계대출 규제", 0.8),
    ("종부세 양도세", 0.9),
    ("부동산 세제", 0.8),
]

# 경·공매와 무관한 기사(해외·귀금속·증시 등)를 거른다.
KEEP_RE = re.compile(
    r"(경매|공매|온비드|캠코|한국자산관리공사|낙찰|유찰|감정가|최저매각|전세|HUG|주택도시보증|"
    r"안심신탁|깡통전세|주담대|DSR|종부세|양도세|보유세|취득세|재산세|가계대출|대출\s?규제|"
    r"PF|브릿지론|NPL|부실채권|임대사업|보증금|신탁공매|신탁\s?부동산)"
)
DROP_RE = re.compile(
    r"(베트남|호치민|하노이|Vietnam|타오바오|후저우|금화|브로치|명품|와인|미술품|트럼프|"
    r"코스피|코스닥|증시|비트코인|공인중개사\s?시험|지분.*유찰|유찰.*지분|아이돌|프로야구|축구|"
    r"기부공매|자원순환|불용품|취약계층|기부|장학|수협|축협|신협|판로|온정|이웃에|경매 뉴스 브리핑)"
)
DROP_SOURCES = {"Vietnam.vn", "IDNFinancials", "TradingView", "YouTube"}

HIGH_RE = re.compile(
    r"(법원\s?경매|온비드|캠코|압류재산|신탁공매|공매|낙찰가율|낙찰률|유찰|전세사기|HUG|"
    r"안심신탁|주담대|DSR|종부세|양도세|PF|브릿지론|NPL)"
)
MID_RE = re.compile(
    r"(아파트|오피스텔|빌라|다세대|주택|상가|빌딩|토지|지식산업센터|감정가|입찰|낙찰|최저매각|매각률)"
)

TAG_PATTERNS = [
    ("법원경매", r"법원\s?경매"),
    ("경매", r"경매"),
    ("공매", r"공매"),
    ("온비드", r"온비드"),
    ("캠코", r"캠코|한국자산관리공사"),
    ("낙찰가율", r"낙찰가율"),
    ("낙찰률", r"낙찰률"),
    ("매각률", r"매각률"),
    ("유찰", r"유찰"),
    ("감정가", r"감정가"),
    ("아파트", r"아파트"),
    ("오피스텔", r"오피스텔"),
    ("빌라", r"빌라|다세대"),
    ("상가", r"상가"),
    ("빌딩", r"빌딩|오피스"),
    ("토지", r"토지"),
    ("전세", r"전세"),
    ("HUG", r"HUG|주택도시보증"),
    ("안심신탁", r"안심신탁"),
    ("주담대", r"주담대"),
    ("DSR", r"DSR"),
    ("가계대출", r"가계대출"),
    ("대출규제", r"대출\s?규제"),
    ("종부세", r"종부세"),
    ("양도세", r"양도세"),
    ("세제", r"세제|보유세|취득세|재산세"),
    ("PF", r"(?<![A-Za-z])PF(?![A-Za-z])|브릿지론|NPL|부실채권"),
    ("금리", r"금리"),
]

TOPIC_ORDER = ["법원경매", "주거경매", "상업경매", "공매·온비드", "시장·지표", "전세·HUG", "규제·세제", "PF·금융"]

# 실무 체크포인트 — 특정 기사·수치 주장이 아닌 일반 점검 항목(해석).
CHECKPOINTS = {
    "법원경매": "입찰 전 최저매각가격·유찰 횟수·입찰보증금(최저매각가격의 10% 수준)을 사건 단위로 확인하고, 기일입찰표 금액 자릿수는 두 번 확인하세요. 금액 오기재는 매각불허 사유로 인정되기 어려워 보증금을 잃을 수 있습니다.",
    "주거경매": "지역 평균 낙찰가율·낙찰률은 단지 일괄매각에 왜곡될 수 있으니 같은 단지 최근 실거래와 최저매각가를 나란히 놓고 감정가와 시세의 간격을 확인하세요.",
    "상업경매": "상가·업무시설은 공실·임대료·관리비 체납과 상가건물임대차보호법상 대항력(환산보증금)을 함께 봐야 합니다. 낙찰가율이 낮은 구간일수록 인수 권리와 임차인 현황을 먼저 확인하세요.",
    "공매·온비드": "온비드 공매는 공고별 입찰기간이 짧고 회차·수의계약 전환 조건이 물건마다 다릅니다. 공고번호와 마감 시각, 감정가 대비 최저입찰가 비율을 원문 공고에서 확인하세요.",
    "시장·지표": "지표 발표치는 기준월과 공표일이 다릅니다. 물건 판단에는 발표치보다 최근 1~2개월 같은 권역·유형의 낙찰가율·낙찰률을 우선 확인하세요.",
    "전세·HUG": "보증금 반환보증·안심신탁 가입 가능 여부와 전세가율(깡통전세) 위험은 계약 전 HUG 공시와 등기부·시세로 확인하세요.",
    "규제·세제": "대출 규제와 세제는 발표 시점과 적용 시점(시행일·유예기간)이 다릅니다. 본인 주택 수·지역·가격·대출 조건에 해당하는 시행일을 원문 공고에서 확인하세요.",
    "PF·금융": "PF·브릿지론 관련 매물은 사업성과 시공·분양 조건이 자산가치를 좌우합니다. 공매·경매로 넘어온 물건은 국가·지자체·신탁·선순위 채권자 범위를 함께 확인하세요.",
}


def log(msg):
    sys.stderr.write("[pull_auction_articles] " + msg + "\n")
    sys.stderr.flush()


# ─────────────────────────────── HTTP ───────────────────────────────

def http_get(url, timeout=10, limit=400000, headers=None):
    h = {"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.6"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read(limit)
        ctype = resp.headers.get("Content-Type", "") or ""
        return resp.status, ctype, raw


def decode_bytes(raw, ctype):
    m = re.search(r"charset=([\w\-]+)", ctype or "", re.I)
    enc = m.group(1) if m else ""
    if not enc:
        head = raw[:4096].decode("ascii", "ignore")
        m2 = re.search(r'<meta[^>]+charset=["\']?([\w\-]+)', head, re.I)
        if m2:
            enc = m2.group(1)
    for cand in [enc, "utf-8", "euc-kr", "cp949"]:
        if not cand:
            continue
        try:
            return raw.decode(cand)
        except Exception:
            continue
    return raw.decode("utf-8", "ignore")


def fetch_rss(query, window_days, timeout=15):
    q = "%s when:%dd" % (query, max(1, int(window_days)))
    url = ("https://news.google.com/rss/search?q=" + urllib.parse.quote(q) +
           "&hl=ko&gl=KR&ceid=KR:ko")
    status, ctype, raw = http_get(url, timeout=timeout, limit=3000000)
    root = ET.fromstring(raw)
    items = []
    for it in root.findall("./channel/item"):
        title_raw = it.findtext("title") or ""
        src = (it.findtext("source") or "").strip()
        src_url = ""
        se = it.find("source")
        if se is not None:
            src_url = se.attrib.get("url", "")
        title = title_raw.strip()
        if src and title.endswith(" - " + src):
            title = title[: -(len(src) + 3)].strip()
        pub = it.findtext("pubDate") or ""
        try:
            pdt = email.utils.parsedate_to_datetime(pub)
            if pdt.tzinfo is None:
                pdt = pdt.replace(tzinfo=dt.timezone.utc)
            pdt_k = pdt.astimezone(KST)
        except Exception:
            continue
        items.append({
            "title": title,
            "publisher": src,
            "source_url": src_url,
            "published_dt": pdt_k,
            "link": (it.findtext("link") or "").strip(),
        })
    return items


def decode_gnews(url, timeout=10):
    """Google 뉴스 RSS 링크 → 원문 기사 URL (batchexecute). 실패하면 ''.

    batchexecute 가 400/429 를 돌려주면(요청 한도 등) 20분간 이 경로를 건너뛰고 Daum 경유 경로를 씁니다."""
    if time.time() < _GNEWS_COOLDOWN[0]:
        return ""
    try:
        m = re.search(r"/articles/([^?/#]+)", url)
        if not m:
            return ""
        _, _, raw = http_get(url, timeout=timeout, limit=1200000,
                             headers={"Accept-Language": "en-US,en;q=0.9"})
        page = raw.decode("utf-8", "ignore")
        mt = re.search(r'data-n-a-ts="(\d+)"', page)
        mg = re.search(r'data-n-a-sg="([^"]+)"', page)
        mid = re.search(r'data-n-a-id="([^"]+)"', page)
        aid = mid.group(1) if mid else m.group(1)
        if not mt or not mg:
            return ""
        inner = json.dumps([
            "garturlreq",
            [["X", "X", ["X", "X"], None, None, 1, 1, "US:en", None, 1, None, None, None, None, None, 0, 1],
             "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0],
            aid, int(mt.group(1)), mg.group(1),
        ], separators=(",", ":"))
        freq = "f.req=" + urllib.parse.quote(json.dumps([["Fbv4je", inner]], separators=(",", ":")))
        req = urllib.request.Request(
            "https://news.google.com/_/DotsSplashUi/data/batchexecute",
            data=freq.encode("utf-8"),
            headers={"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            text = resp.read().decode("utf-8", "ignore")
        k = text.find("garturlres")
        if k < 0:
            return ""
        m2 = re.search(r'https?://[^"\\\s]+', text[k:])
        if not m2:
            return ""
        out = m2.group(0).rstrip("\\,}]")
        if "news.google.com" in out:
            return ""
        return out
    except urllib.error.HTTPError as e:
        if e.code in (400, 429):
            _GNEWS_COOLDOWN[0] = time.time() + 1200
        return ""
    except Exception:
        return ""


_GNEWS_COOLDOWN = [0.0]


def strip_tags(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def _norm_pub(s):
    return re.sub(r"[^0-9a-z가-힣]", "", (s or "").lower())



def _daum_variants(title):
    """검색어가 너무 길면 결과가 없다 — 원제목 → 정제한 짧은 쿼리 순서로 시도한다."""
    t0 = title or ""
    v = []
    c = re.sub(r'[\"\'“”‘’\[\](){}·…]', " ", t0)
    c = re.sub(r"\s+", " ", c).strip()
    if c:
        v.append(c)
    c2 = re.sub(r"^\s*[^\s]{0,20}\s*칼럼\]\s*", "", c)
    c2 = c2.split("…")[0].split("...")[0].strip(" .,")
    if c2 and c2 not in v:
        v.append(c2)
    c3 = re.sub(r"\[[^\]]*\]", " ", c2)
    c3 = re.sub(r"\s+", " ", c3).strip()
    if c3 and c3 not in v:
        v.append(c3)
    # 앞 4~5단어 + 핵심어(있으면)
    words = [w for w in c3.split(" ") if len(w) >= 2]
    if len(words) > 5:
        short = " ".join(words[:5])
        if short not in v:
            v.append(short)
    return v[:4]


def daum_news_lookup(title, expected_date="", timeout=9):
    """Daum 뉴스 검색으로 같은 제목의 기사를 찾아 발행사·날짜·스니펫·링크를 돌려준다."""
    for q in _daum_variants(title):
        res = _daum_search_once(q, title, expected_date, timeout=timeout)
        if res:
            return res
    return {}


def daum_title_check(title, expected_date="", timeout=9):
    """같은 제목이 예전 기사뿐인지 확인(Google 뉴스가 오래된 기사를 다시 올린 경우 감지)."""
    if not expected_date:
        return {}
    try:
        exp = dt.datetime.strptime(expected_date, "%Y-%m-%d").date()
    except Exception:
        return {}
    for q in _daum_variants(title):
        res = _daum_search_once(q, title, "", timeout=timeout, skip_future=False)
        if res and res.get("date"):
            try:
                dd = dt.datetime.strptime(res["date"][:10], "%Y-%m-%d").date()
                if abs((dd - exp).days) > 30 and (res.get("sim") or 0) >= 0.85:
                    return res
            except Exception:
                pass
    return {}


def _daum_search_once(q, orig_title, expected_date="", timeout=9, skip_future=False):
    url = ("https://search.daum.net/search?w=news&q=" + urllib.parse.quote(q) + "&DA=STC")
    try:
        _, ctype, raw = http_get(url, timeout=timeout, limit=600000)
        doc = decode_bytes(raw, ctype)
    except Exception:
        return {}
    blocks = doc.split("<li data-docid=")[1:]
    best = None
    best_score = 0.0
    wt = story_words(orig_title)
    try:
        exp = dt.datetime.strptime(expected_date, "%Y-%m-%d").date() if expected_date else None
    except Exception:
        exp = None
    for b in blocks[:12]:
        pubm = re.search(r'class="tit_item"[^>]*title="([^"]+)"', b)
        dtm = re.search(r'class="txt_docinfo"[^>]*>([^<]+)<', b)
        tm = re.search(r'class="tit_main[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', b, re.S)
        ds = re.search(r'class="desc"[^>]*>(.*?)</a>', b, re.S)
        if not tm:
            continue
        t2 = strip_tags(tm.group(2))
        dstr = dtm.group(1).strip().replace(".", "-") if dtm else ""
        if exp and re.match(r"\d{4}-\d{1,2}-\d{1,2}", dstr):
            try:
                dd = dt.datetime.strptime(dstr[:10], "%Y-%m-%d").date()
                if abs((dd - exp).days) > 2:
                    continue
            except Exception:
                pass
        w2 = story_words(t2)
        inter = len(wt & w2)
        j = inter / float(len(wt | w2) or 1)
        n1, n2 = norm_title(orig_title), norm_title(t2)
        if n1 == n2:
            j = 1.0
        elif len(n1) > 8 and len(n2) > 8 and (n1 in n2 or n2 in n1):
            j = max(j, 0.6)
        if j > best_score:
            best_score = j
            best = {
                "publisher": strip_tags(pubm.group(1)) if pubm else "",
                "date": dstr,
                "title": t2,
                "snippet": clean_summary(strip_tags(ds.group(1)) if ds else "", 200),
                "link": html.unescape(tm.group(1)),
                "sim": round(j, 2),
            }
    if best and best_score >= 0.5:
        return best
    return {}


def resolve_first_redirect(url, timeout=8):
    """Daum 뉴스 링크가 302 로 넘기는 원문 기사 URL 을 읽는다."""
    class _Stop(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None
    opener = urllib.request.build_opener(_Stop)
    try:
        opener.open(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=timeout)
        return ""
    except urllib.error.HTTPError as e:
        loc = e.headers.get("Location") if e.headers else None
        if loc and loc.startswith("http"):
            return loc
        return ""
    except Exception:
        return ""


def _meta_val(html_text, keys):
    """<meta> 태그들에서 key 순서대로 content 를 찾는다."""
    metas = re.findall(r"<meta\b[^>]*>", html_text, re.I)
    found = {}
    for tag in metas:
        km = re.search(r'(?:property|name|itemprop)\s*=\s*["\']([^"\']+)["\']', tag, re.I)
        cm = re.search(r'content\s*=\s*["\']([^"\']*)["\']', tag, re.I)
        if km and cm:
            found.setdefault(km.group(1).strip().lower(), cm.group(1))
        else:
            cm2 = re.search(r'content\s*=\s*([^\s>]+)', tag, re.I)
            km2 = re.search(r'(?:property|name|itemprop)\s*=\s*["\']([^"\']+)["\']', tag, re.I)
            if km2 and cm2:
                found.setdefault(km2.group(1).strip().lower(), cm2.group(1).strip("\"'"))
    for k in keys:
        v = found.get(k)
        if v:
            return v
    return ""


def clean_text(s, limit=0):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = re.sub(r"\s+", " ", s).strip()
    if limit and len(s) > limit:
        s = s[:limit].rstrip() + "…"
    return s


def clean_summary(s, limit=200):
    s = clean_text(s)
    if not s:
        return ""
    if len(s) <= limit:
        return s
    cut = s[:limit]
    ends = [cut.rfind(ch) for ch in (".", "?", "!", "。", "다.", "요.")]
    idx = max(ends)
    if idx >= int(limit * 0.55):
        return cut[: idx + 1].strip()
    return cut.rstrip() + "…"


def fetch_article_meta(url, timeout=9):
    """원문 페이지에서 og:description / description / 제목을 읽는다."""
    try:
        status, ctype, raw = http_get(url, timeout=timeout, limit=300000)
        if status >= 400:
            return {}
        doc = decode_bytes(raw, ctype)
        desc = _meta_val(doc, ["og:description", "description", "twitter:description"])
        title = _meta_val(doc, ["og:title", "twitter:title"])
        if not title:
            m = re.search(r"<title[^>]*>(.*?)</title>", doc, re.I | re.S)
            title = m.group(1) if m else ""
        site = _meta_val(doc, ["og:site_name"])
        return {
            "description": clean_summary(desc, 200),
            "title": clean_text(title, 160),
            "site_name": clean_text(site, 60),
        }
    except Exception:
        return {}


# ─────────────────────────────── 분류 ───────────────────────────────

def norm_title(t):
    return re.sub(r"[^0-9a-z가-힣]", "", (t or "").lower())


STOP_WORDS = {
    "올해", "내년", "이번", "최근", "오늘", "어제", "기준", "대비", "관련", "속보", "단독", "종합",
    "결국", "왜", "이유", "사연", "진짜", "진짜로", "무슨", "일", "것", "수", "때", "및", "등",
}


def story_words(title):
    words = re.findall(r"[가-힣]{2,}|[A-Za-z]{2,}", title or "")
    return set(w for w in words if w not in STOP_WORDS)


def is_similar_title(a, b):
    """같은 사건을 여러 매체가 쓴 제목을 걸러낸다(단어 자카드 + 핵심 숫자 중첩)."""
    wa, wb = story_words(a), story_words(b)
    if not wa or not wb:
        return False
    inter = len(wa & wb)
    j = inter / float(len(wa | wb))
    if j >= 0.5:
        return True
    if j >= 0.25:
        na = set(x.replace(",", "") for x in re.findall(r"\d[\d,]{2,}", a or ""))
        nb = set(x.replace(",", "") for x in re.findall(r"\d[\d,]{2,}", b or ""))
        na = set(x for x in na if not (x.startswith("20") and len(x) == 4))
        nb = set(x for x in nb if not (x.startswith("20") and len(x) == 4))
        if na & nb:
            return True
    return False


def title_hash(t):
    return hashlib.sha1(norm_title(t).encode("utf-8")).hexdigest()[:10]


def is_relevant(title, publisher):
    if publisher in DROP_SOURCES:
        return False
    if DROP_RE.search(title or ""):
        return False
    return bool(KEEP_RE.search(title or ""))


def score_item(title, qweight):
    hi = min(3, len(HIGH_RE.findall(title or "")))
    mid = min(3, len(MID_RE.findall(title or "")))
    return round(1.0 + 2.0 * hi + 1.0 * mid + float(qweight), 2)


def classify(title):
    t = title or ""
    if re.search(r"전세|HUG|안심신탁|깡통전세|보증금|임대차", t):
        return "전세·HUG"
    if re.search(r"온비드|캠코|한국자산관리공사|공매", t):
        return "공매·온비드"
    if re.search(r"PF|브릿지론|NPL|부실채권|물적분할", t):
        return "PF·금융"
    if re.search(r"주담대|DSR|종부세|양도세|보유세|취득세|재산세|세제|가계대출|대출\s?규제|대출\s?문턱|금리", t):
        return "규제·세제"
    if re.search(r"낙찰가율|낙찰률|매각률|경매동향|진행건수|지지옥션|응찰", t):
        return "시장·지표"
    if re.search(r"상가|빌딩|오피스|토지|지식산업센터|숙박|상업시설", t) and "경매" in t:
        return "상업경매"
    if re.search(r"아파트|오피스텔|빌라|다세대|주택|주거", t):
        return "주거경매"
    return "법원경매"


def make_tags(title, topic):
    out = []
    for name, pat in TAG_PATTERNS:
        if re.search(pat, title or "") and name not in out:
            out.append(name)
    if topic and topic not in out:
        out.insert(0, topic)
    return out[:6]


def fmt_kst(pdt):
    return pdt.astimezone(KST).strftime("%Y-%m-%dT%H:%M:%S+09:00")


def pub_date(pdt):
    return pdt.astimezone(KST).strftime("%Y-%m-%d")


# ─────────────────────────────── 수집 ───────────────────────────────

def collect_candidates(window_days, timeout):
    by_key = {}
    per_query = {}
    for q, w in QUERIES:
        items = None
        last_err = None
        for attempt in range(3):
            try:
                items = fetch_rss(q, window_days, timeout=timeout + 5)
                break
            except Exception as e:
                last_err = e
                if attempt < 2:
                    time.sleep(2.0 + attempt * 2.5)   # 429·타임아웃은 잠시 쉬었다 재시도
        if items is None:
            log("RSS 실패 %s: %s" % (q, str(last_err)[:100]))
            time.sleep(0.6)
            continue
        per_query[q] = len(items)
        for it in items:
            key = norm_title(it["title"])
            if not key:
                continue
            if not is_relevant(it["title"], it["publisher"]):
                continue
            sc = score_item(it["title"], w)
            cur = by_key.get(key)
            if cur is None:
                it["score"] = sc
                it["query"] = q
                by_key[key] = it
            elif sc > cur["score"]:
                cur["score"] = sc
                cur["query"] = q
        time.sleep(0.5)
    return list(by_key.values()), per_query


def select_candidates(cands, existing, today, window_days, per_day, pub_cap, max_new):
    first = (today - dt.timedelta(days=window_days - 1)).strftime("%Y-%m-%d")
    last = today.strftime("%Y-%m-%d")
    existing_by_date = {}
    existing_pub = {}
    seen_titles = [a.get("title") or "" for a in existing if a.get("kind") == "news"]
    for a in existing:
        if a.get("kind") != "news":
            continue
        d = a.get("date") or ""
        existing_by_date[d] = existing_by_date.get(d, 0) + 1
        existing_pub[(d, a.get("publisher") or "")] = existing_pub.get((d, a.get("publisher") or ""), 0) + 1

    buckets = {}
    for c in cands:
        d = pub_date(c["published_dt"])
        if d < first or d > last:
            continue
        buckets.setdefault(d, []).append(c)

    picked = []
    picked_titles = []
    for d in sorted(buckets, reverse=True):
        cap = max(0, per_day - existing_by_date.get(d, 0))
        if cap <= 0:
            continue
        rows = sorted(buckets[d], key=lambda x: (-x["score"], -x["published_dt"].timestamp()))
        groups = {}
        for c in rows:
            groups.setdefault(classify(c["title"]), []).append(c)
        topics = sorted(groups.keys(), key=lambda t: (-max(x["score"] for x in groups[t]), TOPIC_ORDER.index(t) if t in TOPIC_ORDER else 99))
        topic_used = {}
        cursor = {t: 0 for t in topics}
        while cap > 0 and len(picked) < max_new:
            progressed = False
            for tp in topics:
                if cap <= 0 or len(picked) >= max_new:
                    break
                if topic_used.get(tp, 0) >= 3:
                    continue
                lst = groups[tp]
                while cursor[tp] < len(lst):
                    c = lst[cursor[tp]]
                    cursor[tp] += 1
                    pk = (d, c["publisher"])
                    if existing_pub.get(pk, 0) >= pub_cap:
                        continue
                    if any(is_similar_title(c["title"], t0) for t0 in (seen_titles + picked_titles)):
                        continue
                    picked.append(c)
                    picked_titles.append(c["title"])
                    existing_pub[pk] = existing_pub.get(pk, 0) + 1
                    topic_used[tp] = topic_used.get(tp, 0) + 1
                    cap -= 1
                    progressed = True
                    break
            if not progressed:
                break
    return picked


def enrich_one(c):
    """원문 링크·요약 채우기 — Google 링크 해제 → 실패하면 Daum 검색 → 원문 메타 설명."""
    real_url = ""
    try:
        real_url = decode_gnews(c["link"])
    except Exception:
        real_url = ""
    summary = ""
    basis = "none"
    daum_link = ""
    if real_url:
        meta = fetch_article_meta(real_url)
        if meta.get("description"):
            summary = meta["description"]
            basis = "publisher_meta_description"
    if not real_url or len(summary) < 60:
        try:
            daum_info = daum_news_lookup(c["title"], expected_date=pub_date(c["published_dt"]))
        except Exception:
            daum_info = {}
        if daum_info:
            daum_link = daum_info.get("link") or ""
            same_pub = _norm_pub(c.get("publisher")) == _norm_pub(daum_info.get("publisher"))
            same_title = (daum_info.get("sim") or 0) >= 0.85
            if not real_url and daum_link and (same_pub or same_title):
                real_url = resolve_first_redirect(daum_link) or ""
                if real_url:
                    meta = fetch_article_meta(real_url)
                    if meta.get("description") and (len(summary) < 60 or len(meta["description"]) > len(summary)):
                        summary = meta["description"]
                        basis = "publisher_meta_description"
            if daum_info.get("snippet") and len(daum_info["snippet"]) > len(summary or "") + 20:
                summary = daum_info["snippet"]
                basis = "daum_news_snippet" if (same_pub or same_title) else "daum_related_snippet"
            if daum_info.get("publisher") and not c.get("publisher"):
                c["publisher"] = daum_info["publisher"]
            if not (same_pub or same_title):
                daum_link = ""
    out = dict(c)
    out["real_url"] = real_url
    out["daum_link"] = daum_link
    out["meta_desc"] = summary
    out["summary_basis"] = basis
    # 구苹 기사가 다시 올라온 경우(제목은 같고 발행일이 몇 달 전) — 수집에서 제외
    if not summary:
        try:
            chk = daum_title_check(c["title"], expected_date=pub_date(c["published_dt"]))
        except Exception:
            chk = {}
        if chk:
            out["stale_drop"] = True
    time.sleep(0.15)
    return out


def build_news_record(c):
    d = pub_date(c["published_dt"])
    title = c["title"].strip()
    rid = "auc-%s-%s" % (d.replace("-", ""), title_hash(title))
    summary = (c.get("meta_desc") or "").strip()
    url = c.get("real_url") or c.get("daum_link") or c["link"]
    topic = classify(title)
    return {
        "id": rid,
        "kind": "news",
        "daily": False,
        "date": d,
        "published": fmt_kst(c["published_dt"]),
        "publisher": c.get("publisher") or "",
        "title": title,
        "summary": summary,
        "topic": topic,
        "tags": make_tags(title, topic),
        "url": url,
        "google_url": c["link"],
        "source_url": c.get("source_url") or "",
        "source_query": c.get("query") or "",
        "score": c.get("score") or 0,
        "summary_basis": c.get("summary_basis") or ("publisher_meta_description" if summary else "none"),
    }


# ─────────────────────────────── 브리핑 ───────────────────────────────

WEEKDAY_KO = ["월", "화", "수", "목", "금", "토", "일"]


def _md_escape_cell(s):
    return str(s or "").replace("|", "/").replace("\n", " ").replace("*", "").replace("_", " ").strip()


def _kst_time(a):
    pub = a.get("published") or ""
    m = re.search(r"T(\d{2}:\d{2})", pub)
    return m.group(1) if m else ""


def build_daily_briefing(articles, today, window_days, now_kst):
    dstr = today.strftime("%Y-%m-%d")
    first = today - dt.timedelta(days=window_days - 1)
    news = [a for a in articles if a.get("kind") == "news"]
    day_items = sorted([a for a in news if a.get("date") == dstr],
                       key=lambda a: (-(a.get("score") or 0), a.get("published") or ""))
    week_items = [a for a in news if first.strftime("%Y-%m-%d") <= (a.get("date") or "") <= dstr]
    week_sorted = sorted(week_items, key=lambda a: (-(a.get("score") or 0), a.get("published") or ""))
    by_topic = {}
    for a in week_items:
        by_topic.setdefault(a.get("topic") or "기타", []).append(a)

    wd = WEEKDAY_KO[today.weekday()]
    title = "%d월 %d일(%s) 경·공매 데일리 — 오늘 %d건 · 최근 %d일 %d건" % (
        today.month, today.day, wd, len(day_items), window_days, len(week_items))

    # 오늘 헤드라인이 3건 미만이면 이번 주 상위 헤드라인으로 보강
    bullets_src = day_items[:4]
    if len(bullets_src) < 3:
        for a in week_sorted:
            if a not in bullets_src and a.get("date") != dstr:
                bullets_src.append(a)
            if len(bullets_src) >= 4:
                break
    summary_bullets = []
    for a in bullets_src[:4]:
        dtxt = (a.get("date") or "")[5:].replace("-", "/")
        summary_bullets.append("%s (%s, %s)" % (a.get("title"), a.get("publisher") or "매체 미상", dtxt))

    lines = []
    lines.append("## 1. 오늘(%d/%d) 새 소식" % (today.month, today.day))
    lines.append("")
    if day_items:
        for a in day_items[:8]:
            t = _md_escape_cell(a.get("title"))
            tm = _kst_time(a)
            lines.append("- **%s** — %s%s · [원문](%s)" % (
                t, a.get("publisher") or "매체 미상", (" " + tm) if tm else "", a.get("url") or a.get("google_url") or ""))
    else:
        lines.append("- 오늘(%d/%d) 새로 수집된 공개 보도는 아직 없습니다. 아래 이번 주 핵심 헤드라인을 참고하세요." % (
            today.month, today.day))
    lines.append("")

    lines.append("## 2. 최근 %d일(%d/%d~%d/%d) 꼭 볼 헤드라인" % (
        window_days, first.month, first.day, today.month, today.day))
    lines.append("")
    seen_ids = set()
    top_week = []
    # 날짜별 대표 1건씩(점수 높은 순) + 전체 상위 보강 → 최대 8건
    by_date = {}
    for a in week_sorted:
        dd = a.get("date") or ""
        if dd not in by_date:
            by_date[dd] = a
    for dd in sorted(by_date, reverse=True):
        top_week.append(by_date[dd])
    for a in week_sorted:
        if len(top_week) >= 8:
            break
        if a not in top_week:
            top_week.append(a)
    for a in top_week[:8]:
        if a.get("id") in seen_ids:
            continue
        seen_ids.add(a.get("id"))
        t = _md_escape_cell(a.get("title"))
        dd = (a.get("date") or "")[5:].replace("-", "/")
        lines.append("- **%s** — %s · %s · [원문](%s)" % (
            t, a.get("publisher") or "매체 미상", dd, a.get("url") or a.get("google_url") or ""))
    lines.append("")

    lines.append("## 3. 주제별 수집 현황")
    lines.append("")
    lines.append("| 주제 | 건수 | 최신 헤드라인 |")
    lines.append("| --- | --- | --- |")
    for tp in TOPIC_ORDER:
        rows = by_topic.get(tp) or []
        if not rows:
            continue
        latest = max(rows, key=lambda a: a.get("published") or "")
        lines.append("| %s | %d | %s (%s) |" % (
            tp, len(rows), _md_escape_cell(latest.get("title")), latest.get("publisher") or ""))
    for tp in sorted(by_topic):
        if tp not in TOPIC_ORDER:
            rows = by_topic[tp]
            latest = max(rows, key=lambda a: a.get("published") or "")
            lines.append("| %s | %d | %s (%s) |" % (
                tp, len(rows), _md_escape_cell(latest.get("title")), latest.get("publisher") or ""))
    lines.append("")

    lines.append("## 4. 실무 체크포인트 (해석 · 일반 점검 항목)")
    lines.append("")
    used_topics = [tp for tp in TOPIC_ORDER if by_topic.get(tp)]
    if not used_topics:
        used_topics = ["법원경매", "공매·온비드", "시장·지표"]
    for tp in used_topics:
        if tp in CHECKPOINTS:
            lines.append("- **%s**: %s" % (tp, CHECKPOINTS[tp]))
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("수집: Google 뉴스 RSS 최근 %d일 · 쿼리 %d개. 항목마다 제목·매체·발행일·요약(매체 메타 설명 또는 뉴스 검색 스니펫)·원문 링크만 보관하며 기사 전문은 복제하지 않습니다. 수치는 원문 보도 기준으로 입찰 전 공고·등기부로 재확인하세요." % (
        window_days, len(QUERIES)))

    body_md = "\n".join(lines).strip() + "\n"
    citations = []
    for a in bullets_src[:4]:
        citations.append({
            "label": a.get("title") or "",
            "source": "%s %s" % (a.get("publisher") or "", (a.get("date") or "")),
            "url": a.get("url") or a.get("google_url") or "",
        })
    citations.append({
        "label": "Google 뉴스 RSS — 최근 %d일, 쿼리 %d개 수집분" % (window_days, len(QUERIES)),
        "source": "news.google.com",
        "url": "https://news.google.com/",
    })

    return {
        "id": "auc-daily-%s" % today.strftime("%Y%m%d"),
        "kind": "briefing",
        "daily": True,
        "date": dstr,
        "published": now_kst.strftime("%Y-%m-%dT%H:%M:%S+09:00"),
        "publisher": "딜브릿지 경·공매 데스크",
        "author": "딜브릿지 리서치",
        "title": title,
        "summary": "오늘(%d/%d)까지 새로 올라온 공개 보도 %d건과 최근 %d일(%d/%d~%d/%d) 수집분 %d건을 주제별로 정리한 경·공매 데일리 브리핑입니다. 해석은 실무 체크포인트에만 표시했습니다." % (
            today.month, today.day, len(day_items), window_days, first.month, first.day, today.month, today.day, len(week_items)),
        "topic": "데일리",
        "tags": ["데일리", "경·공매"] + [tp for tp in used_topics[:3]],
        "summary_bullets": summary_bullets,
        "key_points": [CHECKPOINTS[tp] for tp in used_topics[:3] if tp in CHECKPOINTS],
        "body_markdown": body_md,
        "data_citations": citations,
        "url": "",
        "reading_minutes": max(2, min(8, len(body_md) // 700 + 2)),
        "generated_by": "tools/pull_auction_articles.py",
    }


# ─────────────────────────────── main ───────────────────────────────

def sort_articles(items):
    def key(a):
        daily = 1 if (a.get("daily") or a.get("kind") == "briefing") else 0
        return (a.get("date") or "", daily, a.get("published") or "", a.get("id") or "")
    return sorted(items, key=key, reverse=True)


def load_existing(path):
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def main():
    ap = argparse.ArgumentParser(description="딜브릿지 경·공매 아티클 수집기")
    ap.add_argument("--file", default=DEFAULT_FILE, help="출력 JSON (기본 auction_articles.json)")
    ap.add_argument("--window-days", type=int, default=7, help="최근 며칠(기본 7)")
    ap.add_argument("--per-day", type=int, default=6, help="하루 최대 기사 수(기본 6)")
    ap.add_argument("--publisher-cap", type=int, default=2, help="하루 한 매체 최대 건수(기본 2)")
    ap.add_argument("--max-new", type=int, default=12, help="이번 실행 최대 신규 건수(기본 12)")
    ap.add_argument("--workers", type=int, default=4, help="원문 메타 조회 동시 수(기본 4)")
    ap.add_argument("--timeout", type=int, default=9, help="HTTP 타임아웃(초, 기본 9)")
    ap.add_argument("--no-briefing", action="store_true", help="데일리 브리핑 생성 생략")
    ap.add_argument("--briefing-date", default="", help="브리핑 날짜 YYYY-MM-DD (기본 오늘 KST)")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 결과만 출력")
    ap.add_argument("--quiet", action="store_true", help="진행 로그 최소화")
    args = ap.parse_args()

    now_kst = dt.datetime.now(KST)
    today = now_kst.date()

    doc = load_existing(args.file)
    existing = (doc or {}).get("articles") or []
    seen_hash = set(title_hash(a.get("title")) for a in existing)
    log("기존 %d건 (파일 %s)" % (len(existing), args.file))

    try:
        cands, per_query = collect_candidates(args.window_days, args.timeout)
    except Exception as e:
        log("수집 실패: %s" % e)
        print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
        return 2
    log("후보 %d건 (쿼리 %d개)" % (len(cands), len(per_query)))

    cands = [c for c in cands if norm_title(c["title"]) not in seen_hash]
    picked = select_candidates(cands, existing, today, args.window_days,
                               args.per_day, args.publisher_cap, args.max_new)
    log("신규 선정 %d건 → 원문 링크·요약 조회" % len(picked))

    enriched = []
    if picked:
        with cf.ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
            enriched = list(ex.map(enrich_one, picked))

    new_records = []
    stale = 0
    for c in enriched:
        if c.get("stale_drop"):
            stale += 1
            log("제외(구기사 재유입): %s" % c["title"][:60])
            continue
        h = title_hash(c["title"])
        if h in seen_hash:
            continue
        seen_hash.add(h)
        new_records.append(build_news_record(c))

    added = len(new_records)
    all_items = list(existing) + new_records

    briefing = None
    if not args.no_briefing:
        bdate = today
        if args.briefing_date:
            try:
                bdate = dt.datetime.strptime(args.briefing_date, "%Y-%m-%d").date()
            except ValueError:
                bdate = today
        briefing = build_daily_briefing(all_items, bdate, args.window_days, now_kst)
        all_items = [a for a in all_items if a.get("id") != briefing["id"]] + [briefing]

    all_items = sort_articles(all_items)

    doc = doc or {}
    out = {
        "schema_version": "1.0",
        "kind": "dealbridge.auction_articles",
        "title": "딜브릿지 경·공매 아티클 (자동 수집 + 데일리 브리핑)",
        "description": "경·공매 모드의 최신 아티클. Google 뉴스 RSS에서 최근 %d일 내 관련 기사를 자동 수집해 append-only 로 누적하며(제목·매체·발행일·요약·원문 링크만, 전문 복제 금지), 하루 1건 데일리 브리핑(daily:true)을 함께 만든다." % args.window_days,
        "collector": "tools/pull_auction_articles.py",
        "generated_at": doc.get("generated_at") or now_kst.strftime("%Y-%m-%dT%H:%M:%S+09:00"),
        "updated_at": now_kst.strftime("%Y-%m-%dT%H:%M:%S+09:00"),
        "window_days": args.window_days,
        "sources": [{
            "id": "google_news_rss",
            "name": "Google 뉴스 RSS",
            "note": "최근 %d일 · 쿼리 %d개 (%s)" % (args.window_days, len(QUERIES), ", ".join(q for q, _ in QUERIES[:8]) + " 등"),
        }],
        "editorial_rules": [
            "제목·매체·발행일·요약(매체 메타 설명 또는 뉴스 검색 스니펫 200자 이내)·원문 링크만 보관한다. 기사 전문은 복제하지 않는다.",
            "기존 수집분은 지우거나 덮어쓰지 않고 새 기사만 추가한다(append-only, 제목 정규화 해시 + 유사 제목 중복 제외).",
            "요약이 없는 기사는 summary 를 비워 두고 원문 링크만 제공한다 — 추정으로 채우지 않는다.",
            "다른 매체의 같은 사안 보도에서 가져온 스니펫은 summary_basis=daum_related_snippet 으로 구분한다.",
            "데일리 브리핑의 '실무 체크포인트'는 일반 점검 항목(해석)이며 수치 출처가 아니다.",
        ],
        "stats": {
            "total": len(all_items),
            "news": sum(1 for a in all_items if a.get("kind") == "news"),
            "briefings": sum(1 for a in all_items if a.get("kind") == "briefing"),
            "by_date": {},
        },
        "articles": all_items,
    }
    bd = {}
    for a in all_items:
        if a.get("kind") == "news":
            d = a.get("date") or ""
            bd[d] = bd.get(d, 0) + 1
    out["stats"]["by_date"] = dict(sorted(bd.items(), reverse=True))

    if args.dry_run:
        log("dry-run — 파일 쓰기 생략")
    else:
        tmp = args.file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
            f.write("\n")
        os.replace(tmp, args.file)
        log("저장 %s (총 %d건 · 신규 %d건)" % (args.file, len(all_items), added))

    result = {
        "ok": True,
        "added": added,
        "total": len(all_items),
        "news": out["stats"]["news"],
        "briefing": briefing.get("id") if briefing else None,
        "briefing_title": briefing.get("title") if briefing else None,
        "window_days": args.window_days,
        "by_date": out["stats"]["by_date"],
        "new": [{"date": a["date"], "topic": a["topic"], "publisher": a["publisher"],
                 "title": a["title"], "has_summary": bool(a["summary"]), "url": a["url"]}
                for a in new_records],
    }
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
