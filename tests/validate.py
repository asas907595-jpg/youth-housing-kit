#!/usr/bin/env python3
"""청년주거랩 정적 사이트 검증 스크립트.

검사 항목
  1. 필수 파일(.nojekyll, ads.txt, robots.txt, sitemap.xml)과 ads.txt 내용
  2. HTML 기본 구조(lang, charset, viewport, title, description, canonical)
  3. AdSense 스크립트(404 제외) 포함
  4. id 중복, label[for]·aria-controls 대상, 내부 앵커 대상
  5. 모든 내부 링크·CSS·JS 상대경로 존재 여부(절대경로 금지)
  6. 계산기 페이지의 id/이벤트 바인딩(data-action) 존재
  7. 가이드 본문 3,500자 이상
  8. sitemap URL과 실제 파일 일치, 모든 색인 대상 페이지 포함
  9. JS 문법(core.js, app.js) 검사
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_URL = "https://asas907595-jpg.github.io/youth-housing-kit/"
ADSENSE = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2724184968728867" crossorigin="anonymous"></script>'
ADS_TXT = "google.com, pub-2724184968728867, DIRECT, f08c47fec0942fa0"

errors = []
checks = 0


def fail(msg):
    errors.append(msg)


def ok():
    global checks
    checks += 1


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = {}
        self.links = []          # (tag, attr, value)
        self.labels = []         # for 속성
        self.aria = []           # (attr, value)
        self.actions = []        # data-action
        self.forms = []
        self.prose_level = 0
        self.prose_text = []
        self.meta = {}
        self.title = ""
        self._in_title = False
        self.html_attrs = {}
        self.scripts = []
        self.styles = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.html_attrs = a
        if "id" in a:
            self.ids.setdefault(a["id"], 0)
            self.ids[a["id"]] += 1
        if tag == "a" and "href" in a:
            self.links.append(("a", "href", a["href"]))
        if tag == "link" and "href" in a:
            self.links.append(("link", "href", a["href"]))
            if "stylesheet" in (a.get("rel") or ""):
                self.styles.append(a["href"])
        if tag == "script" and "src" in a:
            self.links.append(("script", "src", a["src"]))
            self.scripts.append(a["src"])
        if tag == "img" and "src" in a:
            self.links.append(("img", "src", a["src"]))
        if tag == "label" and "for" in a:
            self.labels.append(a["for"])
        if "aria-controls" in a:
            self.aria.append(("aria-controls", a["aria-controls"]))
        aria_lbl = a.get("aria-labelledby")
        if aria_lbl:
            for x in aria_lbl.split():
                self.aria.append(("aria-labelledby", x))
        if "data-action" in a:
            self.actions.append(a["data-action"])
        if tag == "form":
            self.forms.append(a.get("id", ""))
        if tag == "meta":
            name = a.get("name") or a.get("property")
            if name and "content" in a:
                self.meta[name] = a["content"]
        if tag == "title":
            self._in_title = True
        if tag == "div":
            if self.prose_level > 0:
                self.prose_level += 1
            elif "prose" in (a.get("class") or "").split():
                self.prose_level = 1

    def handle_startendtag(self, tag, attrs):
        # <meta />, <link /> 처럼 스스로 닫히는 태그는 시작 처리만 한다.
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "div" and self.prose_level > 0:
            self.prose_level -= 1

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self.prose_level > 0:
            self.prose_text.append(data)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def rel(path):
    return os.path.relpath(path, BASE)


def is_external(v):
    return v.startswith(("http://", "https://", "//", "mailto:", "tel:", "javascript:", "data:"))


def resolve(page, ref):
    """내부 링크를 실제 파일 경로로 변환한다. (path, fragment)"""
    parsed = urlparse(ref)
    path = unquote(parsed.path)
    frag = parsed.fragment
    if path in ("", "."):
        target = page
    else:
        target = os.path.normpath(os.path.join(os.path.dirname(page), path))
    if os.path.isdir(target) or path.endswith("/"):
        target = os.path.join(target, "index.html")
    return target, frag


def main():
    # ---------- 필수 파일 ----------
    required = [".nojekyll", "ads.txt", "robots.txt", "sitemap.xml",
                "index.html", "about.html", "privacy.html", "terms.html", "contact.html", "404.html"]
    for f in required:
        p = os.path.join(BASE, f)
        if not os.path.isfile(p):
            fail(f"필수 파일 없음: {f}")
        else:
            ok()

    ads_path = os.path.join(BASE, "ads.txt")
    if os.path.isfile(ads_path):
        lines = [l.strip() for l in read(ads_path).splitlines() if l.strip()]
        if lines != [ADS_TXT]:
            fail(f"ads.txt 내용이 다릅니다: {lines}")
        else:
            ok()

    robots = read(os.path.join(BASE, "robots.txt")) if os.path.isfile(os.path.join(BASE, "robots.txt")) else ""
    if "Sitemap: " + SITE_URL + "sitemap.xml" not in robots:
        fail("robots.txt에 sitemap URL이 없습니다.")
    else:
        ok()

    # ---------- HTML 수집 ----------
    pages = []
    for root, dirs, files in os.walk(BASE):
        dirs[:] = [d for d in dirs if d not in (".git", "tests", "node_modules")]
        for f in files:
            if f.endswith(".html"):
                pages.append(os.path.join(root, f))
    pages.sort()
    if len(pages) < 15:
        fail(f"HTML 페이지가 15개 미만입니다: {len(pages)}")
    else:
        ok()

    parsed = {}
    titles = {}
    descs = {}
    for page in pages:
        src = read(page)
        p = PageParser()
        p.feed(src)
        p.close()
        parsed[page] = p
        name = rel(page)

        # 기본 구조
        if p.html_attrs.get("lang") != "ko":
            fail(f"{name}: html lang이 ko가 아닙니다.")
        else:
            ok()
        if "utf-8" not in (src.split(">", 1)[0] + src[:300]).lower():
            fail(f"{name}: charset=utf-8 선언이 없습니다.")
        else:
            ok()
        if "width=device-width" not in p.meta.get("viewport", ""):
            fail(f"{name}: viewport 메타가 없습니다.")
        else:
            ok()

        title = re.sub(r"\s+", " ", p.title).strip()
        if not (10 <= len(title) <= 80):
            fail(f"{name}: title 길이 부적절({len(title)}자): {title}")
        else:
            ok()
        if title in titles:
            fail(f"{name}: title이 {titles[title]}와 중복됩니다.")
        titles[title] = name

        desc = p.meta.get("description", "")
        if not (50 <= len(desc) <= 230):
            fail(f"{name}: description 길이 부적절({len(desc)}자)")
        else:
            ok()
        if desc in descs:
            fail(f"{name}: description이 {descs[desc]}와 중복됩니다.")
        descs[desc] = name

        if name != "404.html":
            if 'rel="canonical"' not in src:
                fail(f"{name}: canonical 링크가 없습니다.")
            else:
                canon = re.search(r'<link rel="canonical" href="([^"]+)"', src)
                if not canon or not canon.group(1).startswith(SITE_URL):
                    fail(f"{name}: canonical URL이 사이트 기준 URL이 아닙니다.")
                else:
                    ok()
            if ADSENSE not in src:
                fail(f"{name}: AdSense 스크립트가 없습니다.")
            else:
                ok()
        else:
            if ADSENSE in src:
                fail("404.html에는 AdSense 스크립트를 넣지 않아야 합니다.")
            else:
                ok()

        # id 중복
        dup = [k for k, v in p.ids.items() if v > 1]
        if dup:
            fail(f"{name}: id 중복 {dup}")
        else:
            ok()

        # label for
        for f in p.labels:
            if f not in p.ids:
                fail(f"{name}: label[for='{f}'] 대상 id가 없습니다.")
            else:
                ok()

        # aria-controls / labelledby
        for attr, val in p.aria:
            if val not in p.ids:
                fail(f"{name}: {attr}='{val}' 대상 id가 없습니다.")
            else:
                ok()

        # 내부 링크 존재 여부
        for tag, attr, ref in p.links:
            if not ref or ref.startswith("#") or is_external(ref):
                continue
            if ref.startswith("/"):
                fail(f"{name}: 절대경로 링크 사용({ref}) — 상대경로로 바꾸세요.")
                continue
            target, frag = resolve(page, ref)
            if not os.path.isfile(target):
                fail(f"{name}: 링크 대상 없음 {ref} → {rel(target)}")
                continue
            ok()
            if frag and target.endswith(".html"):
                tsrc = read(target)
                if f'id="{frag}"' not in tsrc:
                    fail(f"{name}: 앵커 대상 없음 {ref} (#{frag})")
                else:
                    ok()

        # 페이지 내 앵커
        for tag, attr, ref in p.links:
            if ref.startswith("#") and len(ref) > 1:
                if ref[1:] not in p.ids:
                    fail(f"{name}: 페이지 내 앵커 없음 {ref}")
                else:
                    ok()

    # ---------- 계산기 바인딩 ----------
    CALC = {
        "index.html": ["quick-form", "q-public", "q-deposit", "q-senior", "q-type",
                       "q-verdict", "q-title", "q-limit", "q-ratio", "q-note"],
        "calculators/hug-guarantee.html": [
            "hug-form", "hug-price-mode", "hug-public-wrap", "hug-public", "hug-market-wrap", "hug-market",
            "hug-type", "hug-deposit", "hug-senior", "hug-region", "hug-months", "hug-discount",
            "hug-electronic", "hug-verdict", "hug-fee", "hug-rate", "hug-limit", "hug-homevalue",
            "hug-debt", "hug-deposit-out", "hug-senior-out", "hug-ratio", "hug-surcharge",
            "hug-discount-out", "hug-gauge", "hug-gauge-label", "hug-reasons", "hug-note"],
        "calculators/jeonse-loan.html": [
            "jeonse-form", "je-income", "je-deposit", "je-age", "je-military", "je-region",
            "je-contract", "je-newlywed", "je-children", "je-under25", "je-sme", "je-electronic",
            "je-credit", "je-verdict", "je-loan", "je-rate", "je-monthly", "je-annual", "je-self",
            "je-base", "je-cap", "je-discount", "je-ratio", "je-gauge", "je-gauge-label", "je-reasons"],
        "calculators/dream-account.html": [
            "dream-form", "dr-age", "dr-military", "dr-income", "dr-monthly", "dr-years", "dr-price",
            "dr-first", "dr-loanyears", "dr-rate", "dr-married", "dr-verdict", "dr-maturity",
            "dr-principal", "dr-interest", "dr-rate-applied", "dr-deduction", "dr-taxsave", "dr-loan",
            "dr-payment", "dr-total-interest", "dr-loan-rate", "dr-ltv", "dr-reasons"],
        "calculators/rent-check.html": [
            "rent-form", "rt-basedep", "rt-basemonthly", "rt-newdep", "rt-newmonthly", "rt-baserate",
            "rt-verdict", "rt-cap", "rt-maxmonthly", "rt-allowed", "rt-excess", "rt-actual", "rt-gap",
            "rt-decreased", "rt-note",
            "mgmt-form", "mg-type", "mg-area", "mg-total", "mg-general", "mg-cleaning", "mg-security",
            "mg-elevator", "mg-repair", "mg-reserve", "mg-otherpublic", "mg-electricity", "mg-water",
            "mg-heating", "mg-internet", "mg-otherind", "mg-verdict", "mg-perm2", "mg-band",
            "mg-public", "mg-individual", "mg-total-calc", "mg-diff", "mg-gauge", "mg-gauge-label",
            "mg-flags"],
    }
    for relpath, ids in CALC.items():
        page = os.path.join(BASE, relpath)
        if not os.path.isfile(page):
            fail(f"계산기 페이지 없음: {relpath}")
            continue
        p = parsed.get(page)
        if not p:
            p = PageParser(); p.feed(read(page)); p.close()
        missing = [i for i in ids if i not in p.ids]
        if missing:
            fail(f"{relpath}: 바인딩 id 누락 {missing}")
        else:
            ok()
        if not p.forms:
            fail(f"{relpath}: form이 없습니다.")
        else:
            ok()

    # data-action 핸들러 존재
    app_src = read(os.path.join(BASE, "js", "app.js"))
    actions = set()
    for page, p in parsed.items():
        actions.update(p.actions)
    for a in sorted(actions):
        if f'action === "{a}"' not in app_src:
            fail(f"data-action '{a}' 처리 코드가 app.js에 없습니다.")
        else:
            ok()

    # ---------- 가이드 본문 ----------
    guides = sorted([p for p in pages if os.sep + "guides" + os.sep in p and os.path.basename(p) != "index.html"])
    if len(guides) < 6:
        fail(f"가이드가 6편 미만입니다: {len(guides)}")
    else:
        ok()
    for g in guides:
        p = parsed[g]
        body = re.sub(r"\s+", "", "".join(p.prose_text))
        if len(body) < 3500:
            fail(f"{rel(g)}: 본문 {len(body)}자 (3,500자 미만)")
        else:
            ok()

    # ---------- 계산기 4종 ----------
    calcs = [p for p in pages if os.sep + "calculators" + os.sep in p and os.path.basename(p) != "index.html"]
    if len(calcs) < 4:
        fail(f"계산기 페이지가 4개 미만입니다: {len(calcs)}")
    else:
        ok()

    # ---------- sitemap ----------
    sm_path = os.path.join(BASE, "sitemap.xml")
    if os.path.isfile(sm_path):
        try:
            tree = ET.parse(sm_path)
            ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
            locs = [e.text.strip() for e in tree.getroot().findall("s:url/s:loc", ns)]
        except Exception as exc:  # noqa: BLE001
            locs = []
            fail(f"sitemap.xml 파싱 실패: {exc}")
        if not locs:
            fail("sitemap.xml에 URL이 없습니다.")
        else:
            ok()
        seen = set()
        for loc in locs:
            if not loc.startswith(SITE_URL):
                fail(f"sitemap URL이 기준 URL과 다릅니다: {loc}")
                continue
            path = loc[len(SITE_URL):]
            target = os.path.join(BASE, path)
            if path == "" or path.endswith("/"):
                target = os.path.join(target, "index.html")
            if not os.path.isfile(target):
                fail(f"sitemap URL 대상 없음: {loc}")
            else:
                ok()
            seen.add(os.path.normpath(target))
        for page in pages:
            if os.path.basename(page) == "404.html":
                continue
            if os.path.normpath(page) not in seen:
                fail(f"sitemap에 누락된 페이지: {rel(page)}")

    # ---------- 금지 문구 ----------
    for page in pages:
        src = read(page)
        for bad in ("Lorem", "TODO", "XXX", "placeholder-text"):
            if bad in src:
                fail(f"{rel(page)}: 금지 문구 '{bad}' 발견")

    # ---------- JS 문법 ----------
    try:
        import quickjs
    except ImportError:
        fail("quickjs 모듈이 없어 JS 문법 검사를 건너뜁니다. pip install quickjs")
        quickjs = None
    if quickjs:
        ctx = quickjs.Context()
        for js in ("core.js", "app.js"):
            src = read(os.path.join(BASE, "js", js))
            try:
                ctx.eval("(function(){\n" + src + "\n})")
                ok()
            except Exception as exc:  # noqa: BLE001
                fail(f"{js} 문법 오류: {exc}")

    # ---------- 결과 ----------
    if errors:
        print(f"❌ 검증 실패: {len(errors)}건 (통과 {checks}건)")
        for e in errors:
            print("  -", e)
        return 1
    print(f"✅ HTML·링크·바인딩 검증 통과: {checks}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
