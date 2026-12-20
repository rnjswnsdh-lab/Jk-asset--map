#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""경·공매 아티클 일일 수집 진입점 — GitHub Actions 에서 하루 한 번 실행

  1) tools/pull_auction_articles.py --max-new 12 --workers 4 를 그대로 호출한다
     (구글뉴스 RSS 수집 · 원문 링크·요약 조회 · auction_articles.json append · 당일 데일리 브리핑 재생성 — 기존 로직 그대로).
  2) auction_articles.json 이 바뀌었는지 확인하고, 바뀌었으면 커밋 메시지를 만든다.
  3) 공개 저장소에 넣으면 안 되는 개인정보(이메일·휴대폰)가 새로 늘었는지 경고만 남긴다.
  4) GITHUB_OUTPUT(changed=0/1) · COMMIT_MSG_FILE 에 결과를 쓴다.
"""
import datetime
import json
import os
import re
import subprocess
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(BASE)
FILE = os.path.join(REPO, 'auction_articles.json')
KST = datetime.timezone(datetime.timedelta(hours=9))

EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
PHONE = re.compile(r'01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}')


def contacts(path):
    try:
        d = json.load(open(path, encoding='utf-8'))
    except Exception:
        return 0, 0
    s = json.dumps(d, ensure_ascii=False)
    return len(EMAIL.findall(s)), len(PHONE.findall(s))


def main():
    now = datetime.datetime.now(KST)
    today = now.strftime('%Y-%m-%d')

    before_total = None
    before_news = None
    before_contact = (0, 0)
    if os.path.exists(FILE):
        old = json.load(open(FILE, encoding='utf-8'))
        before_total = (old.get('stats') or {}).get('total')
        before_news = (old.get('stats') or {}).get('news')
        before_contact = contacts(FILE)

    cmd = [sys.executable, os.path.join(BASE, 'pull_auction_articles.py'), '--max-new', '12', '--workers', '4']
    print('$', ' '.join(cmd), flush=True)
    r = subprocess.run(cmd, cwd=REPO, capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    sys.stderr.write(r.stderr)
    if r.returncode != 0:
        raise SystemExit('pull_auction_articles 실패(exit %d)' % r.returncode)

    res = {}
    for ln in reversed(r.stdout.strip().splitlines()):
        ln = ln.strip()
        if ln.startswith('{') and ln.endswith('}'):
            try:
                res = json.loads(ln)
                break
            except Exception:
                pass

    d = json.load(open(FILE, encoding='utf-8'))
    stats = d.get('stats') or {}
    after_total, after_news = stats.get('total'), stats.get('news')
    after_contact = contacts(FILE)
    if after_contact[0] > before_contact[0] or after_contact[1] > before_contact[1]:
        print('::warning::새 수집분에서 연락처 표기가 늘었습니다 (이메일 %d→%d, 휴대폰 %d→%d) — 확인 필요' % (
            before_contact[0], after_contact[0], before_contact[1], after_contact[1]))

    g = subprocess.run(['git', 'status', '--porcelain', '--', 'auction_articles.json'], cwd=REPO,
                       capture_output=True, text=True)
    changed = bool(g.stdout.strip())

    added = res.get('added')
    if added is None:
        added = (after_news or 0) - (before_news or 0) if before_news is not None else 0
    briefing = res.get('briefing') or ''
    msg = '📰 경·공매 아티클 일일 수집(자동) %s — 신규 %d건(%s→%s)' % (
        today, added, (before_total if before_total is not None else '?'), after_total)
    if briefing:
        msg += ' · 데일리 브리핑 %s 재생성' % briefing
    print(msg)

    gh_out = os.environ.get('GITHUB_OUTPUT')
    if gh_out:
        with open(gh_out, 'a', encoding='utf-8') as f:
            f.write('changed=%d\n' % (1 if changed else 0))
            f.write('msg=%s\n' % msg.replace('\n', ' '))
    msg_file = os.environ.get('COMMIT_MSG_FILE')
    if msg_file:
        with open(msg_file, 'w', encoding='utf-8') as f:
            f.write(msg + '\n')


if __name__ == '__main__':
    main()
