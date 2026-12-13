#!/usr/bin/env python3
"""계산기 UI 런타임 테스트.

각 계산기 페이지의 id·기본값을 HTML에서 읽어 최소 DOM을 만들고,
js/core.js + js/app.js 를 QuickJS에서 실제로 실행해
  - 초기 계산 결과가 화면에 채워지는지
  - 입력을 바꿨을 때 결과가 다시 계산되는지
를 확인한다. (브라우저 없이 바인딩 오류를 잡기 위한 테스트)
"""
import json
import os
import re
import sys
from html.parser import HTMLParser

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PAGES = {
    "index.html": [
        ("q-title", "가능"),
        ("q-limit", "2억 5,200만 원"),
        ("q-ratio", "125.0%"),
    ],
    "calculators/hug-guarantee.html": [
        ("hug-fee", "98만 5,000원"),
        ("hug-limit", "2억 5,200만 원"),
        ("hug-rate", "0.197%"),
        ("hug-debt", "99.2%"),
    ],
    "calculators/jeonse-loan.html": [
        ("je-loan", "1억 5,000만 원"),
        ("je-monthly", "31만 2,500원"),
        ("je-self", "1억 원"),
        ("je-rate", "2.5%"),
    ],
    "calculators/dream-account.html": [
        ("dr-maturity", "3,343만 1,250원"),
        ("dr-interest", "343만 1,250원"),
        ("dr-loan", "3억 원"),
        ("dr-payment", "113만 9,103원"),
    ],
    "calculators/rent-check.html": [
        ("rt-maxmonthly", "43만 7,500원"),
        ("rt-excess", "+6만 2,500원"),
        ("rt-actual", "6.00%"),
        ("mg-perm2", "2,500원/㎡"),
        ("mg-band", "2,200~3,500원/㎡"),
    ],
}


class SpecParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.elements = {}
        self.select_stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        eid = a.get("id")
        if tag == "select":
            self.select_stack.append(eid)
            if eid:
                self.elements[eid] = {"tag": tag, "options": [], "value": ""}
        elif tag == "option" and self.select_stack:
            sid = self.select_stack[-1]
            if sid and sid in self.elements:
                val = a.get("value", "")
                selected = "selected" in a
                self.elements[sid]["options"].append({"value": val, "selected": selected})
                if selected or (not self.elements[sid]["value"] and len(self.elements[sid]["options"]) == 1):
                    self.elements[sid]["value"] = val
        elif eid:
            item = {"tag": tag, "value": a.get("value", ""), "checked": "checked" in a,
                    "class": a.get("class", ""), "text": "", "width": ""}
            if tag == "input" and a.get("type") == "checkbox":
                item["value"] = a.get("value", "on")
            if tag == "span" and "gauge" in (a.get("style") or ""):
                m = re.search(r"width:\s*([0-9.]+%)", a["style"])
                if m:
                    item["width"] = m.group(1)
            self.elements[eid] = item

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "select" and self.select_stack:
            self.select_stack.pop()

    def handle_data(self, data):
        # 요소 내부 텍스트(예: 초기 결과값)는 사용하지 않는다.
        pass


def build_shim(pages_spec):
    return """
(function () {
  var SPEC = %s;
  var ELS = {};
  function makeEl(id) {
    var s = SPEC[id] || {tag: "div", value: "", checked: false, "class": "", text: "", width: ""};
    var el = {
      id: id,
      tagName: (s.tag || "div").toUpperCase(),
      value: s.value == null ? "" : String(s.value),
      checked: !!s.checked,
      textContent: s.text || "",
      innerHTML: s.text || "",
      className: s["class"] || "",
      style: {},
      _listeners: {},
      _attrs: {},
      classList: {
        _owner: null,
        add: function () { for (var i = 0; i < arguments.length; i++) { if (!this.contains(arguments[i])) { this._owner.className += " " + arguments[i]; } } },
        remove: function () { for (var i = 0; i < arguments.length; i++) { var re = new RegExp("(^|\\\\s)" + arguments[i] + "(?=\\\\s|$)", "g"); this._owner.className = this._owner.className.replace(re, " ").replace(/\\\\s+/g, " ").trim(); } },
        contains: function (c) { return (" " + this._owner.className + " ").indexOf(" " + c + " ") >= 0; },
        toggle: function (c) { if (this.contains(c)) { this.remove(c); return false; } this.add(c); return true; }
      },
      addEventListener: function (type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
      setAttribute: function (k, v) { this._attrs[k] = String(v); },
      getAttribute: function (k) { return this._attrs[k]; },
      querySelectorAll: function () { return []; },
      closest: function () { return null; }
    };
    el.classList._owner = el;
    if (s.width) { el.style.width = s.width; }
    return el;
  }
  Object.keys(SPEC).forEach(function (id) { ELS[id] = makeEl(id); });

  var doc = {
    readyState: "complete",
    _listeners: {},
    getElementById: function (id) { return ELS[id] || null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function (type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
    createElement: function () { return makeEl("__tmp"); }
  };

  globalThis.document = doc;
  globalThis.window = globalThis;
  globalThis.navigator = {};
  globalThis.__ELS = ELS;
  globalThis.__errors = [];
  globalThis.__out = function (id) { return ELS[id] ? (ELS[id].textContent || ELS[id].innerHTML) : null; };
  globalThis.__html = function (id) { return ELS[id] ? ELS[id].innerHTML : null; };
  globalThis.__set = function (id, v) { if (ELS[id]) { ELS[id].value = String(v); } };
  globalThis.__check = function (id, v) { if (ELS[id]) { ELS[id].checked = !!v; } };
  globalThis.__fire = function (id, type) {
    var el = ELS[id];
    if (!el || !el._listeners[type]) { return; }
    var ev = { preventDefault: function () {}, target: el };
    for (var i = 0; i < el._listeners[type].length; i++) {
      try { el._listeners[type][i](ev); }
      catch (err) { globalThis.__errors.push(type + " " + id + ": " + err); }
    }
  };
  globalThis.__fireDoc = function (type) {
    var arr = doc._listeners[type] || [];
    var ev = { preventDefault: function () {}, target: { closest: function () { return null; } } };
    for (var i = 0; i < arr.length; i++) {
      try { arr[i](ev); } catch (err) { globalThis.__errors.push("doc " + type + ": " + err); }
    }
  };

  // QuickJS에는 Intl이 없어 toLocaleString이 천 단위 쉼표를 넣지 않는다.
  // 브라우저 동작에 맞춰 테스트 환경에서만 보정한다.
  if ((1234567).toLocaleString("ko-KR") !== "1,234,567") {
    Number.prototype.toLocaleString = function () {
      var n = Math.round(Number(this));
      var neg = n < 0;
      var s = String(Math.abs(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");
      return (neg ? "-" : "") + s;
    };
  }
})();
""" % json.dumps(pages_spec, ensure_ascii=False)


def run():
    import quickjs
    failures = []
    total = 0
    for relpath, expected in PAGES.items():
        page = os.path.join(BASE, relpath)
        parser = SpecParser()
        with open(page, encoding="utf-8") as f:
            parser.feed(f.read())
        spec = parser.elements
        ctx = quickjs.Context()
        ctx.eval(open(os.path.join(BASE, "js", "core.js"), encoding="utf-8").read())
        ctx.eval(build_shim(spec))
        ctx.eval(open(os.path.join(BASE, "js", "app.js"), encoding="utf-8").read())
        total += 1

        errors = json.loads(ctx.eval("JSON.stringify(__errors)"))
        if errors:
            failures.append(f"{relpath}: 런타임 오류 {errors}")
            continue

        for eid, want in expected:
            got = ctx.eval(f"__out({json.dumps(eid)})")
            if got is None or want not in got:
                failures.append(f"{relpath}: #{eid} 기대 '{want}' / 실제 '{got}'")

        # 입력 변경 후 재계산 확인
        if relpath == "calculators/hug-guarantee.html":
            ctx.eval('__set("hug-deposit", "30000"); __fire("hug-form", "submit");')
            got = ctx.eval('__out("hug-limit")')
            if "2억 5,200만 원" not in got:
                failures.append(f"{relpath}: 보증금 변경 후 한도 갱신 실패 ({got})")
            verdict = ctx.eval('__html("hug-verdict")')
            if "어렵습니다" not in verdict:
                failures.append(f"{relpath}: 보증금 초과 판정 실패 ({verdict})")
        elif relpath == "calculators/jeonse-loan.html":
            ctx.eval('__set("je-income", "1800"); __fire("jeonse-form", "submit");')
            got = ctx.eval('__out("je-rate")')
            if "2.2%" not in got:
                failures.append(f"{relpath}: 소득 변경 후 금리 갱신 실패 ({got})")
        elif relpath == "calculators/rent-check.html":
            ctx.eval('__set("rt-baserate", "2.5"); __fire("rent-form", "submit");')
            got = ctx.eval('__out("rt-maxmonthly")')
            if "37만 5,000원" not in got:
                failures.append(f"{relpath}: 기준금리 변경 후 상한 갱신 실패 ({got})")

    if failures:
        print(f"❌ UI 런타임 테스트: {len(failures)}건 실패")
        for f in failures:
            print("  -", f)
        return 1
    print(f"✅ UI 런타임 테스트: {len(PAGES)}개 페이지 초기 렌더·재계산 통과")
    return 0


if __name__ == "__main__":
    sys.exit(run())
