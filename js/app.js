/* ==========================================================================
   청년주거랩 UI 바인딩 (YouthHousing Kit app)
   - 계산기 폼이 있는 페이지만 해당 초기화 함수가 실행됩니다.
   - 모든 계산은 js/core.js 의 순수 함수가 담당합니다.
   ========================================================================== */
(function () {
  "use strict";

  var YH = window.YH;
  if (!YH) { return; }

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function val(id, fallback) {
    var el = $(id);
    if (!el) { return fallback || 0; }
    var n = parseFloat(String(el.value).replace(/,/g, ""));
    return isFinite(n) ? n : (fallback || 0);
  }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function text(id, s) { var el = $(id); if (el) { el.textContent = s; } }
  function html(id, s) { var el = $(id); if (el) { el.innerHTML = s; } }
  function cls(id, name, on) {
    var el = $(id);
    if (!el) { return; }
    el.classList.remove("is-ok", "is-warn", "is-bad", "ok", "warn", "bad");
    if (on) { el.classList.add(name); }
  }
  function money(n) {
    n = typeof n === "string" ? parseFloat(n) : n;
    n = Math.round(Number(n) || 0);
    var sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    var eok = Math.floor(n / 100000000);
    var man = Math.floor((n % 100000000) / 10000);
    var won = n % 10000;
    var out = "";
    if (eok) { out += eok + "억"; }
    if (man) { out += (out ? " " : "") + man.toLocaleString("ko-KR") + "만"; }
    if (won) { out += (out ? " " : "") + won.toLocaleString("ko-KR") + "원"; }
    if (!out) { out = "0원"; }
    else if (!won) { out += " 원"; }
    return sign + out;
  }
  function num(n) { return (Math.round(Number(n) || 0)).toLocaleString("ko-KR"); }
  function pct(n, digits) {
    if (n == null || !isFinite(n)) { return "-"; }
    return (Math.round(n * Math.pow(10, digits == null ? 1 : digits)) / Math.pow(10, digits == null ? 1 : digits)).toFixed(digits == null ? 1 : digits) + "%";
  }
  function setBar(id, labelId, ratio, caption) {
    var bar = $(id);
    if (bar) { bar.style.width = Math.max(0, Math.min(100, ratio)) + "%"; }
    if (labelId) { text(labelId, caption); }
  }
  function listReasons(id, reasons, emptyText) {
    var el = $(id);
    if (!el) { return; }
    if (!reasons || !reasons.length) {
      el.innerHTML = "<li><span class=\"v\">" + (emptyText || "확인된 문제가 없습니다.") + "</span></li>";
      return;
    }
    el.innerHTML = reasons.map(function (r) { return "<li><span class=\"v\">" + r + "</span></li>"; }).join("");
  }

  /* ---------------- HUG 126% quick widget (home) ---------------- */
  function initQuick() {
    var form = $("quick-form");
    if (!form) { return; }
    function run(e) {
      if (e) { e.preventDefault(); }
      var publicPrice = val("q-public") * 10000;
      var deposit = val("q-deposit") * 10000;
      var senior = val("q-senior") * 10000;
      var type = $("q-type") ? $("q-type").value : "villa";
      if (!publicPrice || !deposit) {
        text("q-title", "공시가격과 보증금을 입력하세요");
        text("q-limit", "-");
        text("q-ratio", "-");
        html("q-note", "공시가격은 부동산공시가격알리미에서 무료로 확인할 수 있습니다.");
        cls("q-verdict", "is-bad", false);
        return;
      }
      var r = YH.hugDiagnose({
        priceMode: "public", publicPrice: publicPrice, deposit: deposit,
        seniorDebt: senior, type: type, region: "metro", months: 24
      });
      var isOk = r.eligible;
      text("q-title", isOk ? "보증 가입 가능성이 있습니다" : "보증 가입이 어렵습니다");
      cls("q-verdict", "is-bad", !isOk);
      cls("q-verdict", "is-ok", isOk);
      text("q-limit", money(r.limit));
      text("q-ratio", pct(r.ratioToPublic));
      var note = isOk
        ? "공시가격의 126% 선(근저당 없음) 안에 있습니다. 실제 가입은 등기부·전입세대·건축물대장 확인 후 결정됩니다."
        : (r.reasons[0] || "보증한도를 확인하세요.");
      html("q-note", note + " <a href=\"./calculators/hug-guarantee.html\">보증료까지 계산하기 →</a>");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- HUG calculator ---------------- */
  function initHug() {
    var form = $("hug-form");
    if (!form) { return; }
    var priceMode = $("hug-price-mode");
    function togglePrice() {
      var market = priceMode && priceMode.value === "market";
      var pw = $("hug-public-wrap");
      var mw = $("hug-market-wrap");
      if (pw) { pw.classList.toggle("hidden", market); }
      if (mw) { mw.classList.toggle("hidden", !market); }
    }
    function run(e) {
      if (e) { e.preventDefault(); }
      togglePrice();
      var mode = priceMode ? priceMode.value : "public";
      var r = YH.hugDiagnose({
        priceMode: mode,
        publicPrice: val("hug-public") * 10000,
        marketPrice: val("hug-market") * 10000,
        deposit: val("hug-deposit") * 10000,
        seniorDebt: val("hug-senior") * 10000,
        type: $("hug-type") ? $("hug-type").value : "villa",
        region: $("hug-region") ? $("hug-region").value : "metro",
        months: val("hug-months", 24),
        discount: $("hug-discount") ? $("hug-discount").value : "none",
        electronic: checked("hug-electronic")
      });

      var badge = $("hug-verdict");
      if (badge) {
        badge.className = "verdict " + (r.eligible ? (r.status === "warn" ? "warn" : "ok") : "bad");
        badge.innerHTML = "<span class=\"vi\">" + (r.eligible ? "✓" : "!") + "</span>" +
          (r.eligible ? (r.status === "warn" ? "가입 가능 · 여유가 크지 않음" : "가입 가능성이 높습니다") : "가입이 어렵습니다");
      }
      text("hug-fee", money(r.fee));
      text("hug-rate", r.rate.toFixed(3) + "%");
      text("hug-limit", money(r.limit));
      text("hug-homevalue", money(r.housingPrice));
      text("hug-debt", pct(r.debtRatioPct));
      text("hug-deposit-out", money(r.deposit));
      text("hug-senior-out", money(r.senior));
      if (r.ratioToPublic != null) {
        text("hug-ratio", pct(r.ratioToPublic) + " (공시가격 대비)");
      } else {
        text("hug-ratio", "시세 기준");
      }
      text("hug-surcharge", r.surcharge ? "+" + money(r.surcharge) + " (선순위 50% 초과 할증)" : "없음");
      text("hug-discount-out", r.discountPct ? r.discountPct + "% 할인" + (r.electronic ? " + 전자계약 3%" : "") : (r.electronic ? "전자계약 3% 할인" : "해당 없음"));
      var ratio = r.limit > 0 ? (r.deposit / r.limit) * 100 : 100;
      setBar("hug-gauge", "hug-gauge-label", ratio, "보증한도 사용률 " + pct(Math.min(ratio, 999)) + " · 한도 " + money(r.limit));
      listReasons("hug-reasons", r.reasons, "금액 요건은 충족합니다. 등기부등본·전입세대확인서·건축물대장 요건을 서류로 확인하세요.");
      text("hug-note", mode === "public"
        ? "공시가격 × 140% × 90% = 공시가격의 126%가 근저당이 없을 때의 한도입니다. 아파트는 KB시세가 먼저 적용되어 실제 한도가 달라질 수 있습니다."
        : "시세(하한가) 기준 주택가격의 90%에서 선순위채권을 뺀 금액이 한도입니다. 감정평가액이 있으면 그 금액이 우선합니다.");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- 청년 버팀목 ---------------- */
  function initJeonse() {
    var form = $("jeonse-form");
    if (!form) { return; }
    function run(e) {
      if (e) { e.preventDefault(); }
      var r = YH.jeonseLoan({
        income: val("je-income") * 10000,
        deposit: val("je-deposit") * 10000,
        age: val("je-age", 28),
        militaryYears: val("je-military", 0),
        region: $("je-region") ? $("je-region").value : "metro",
        contract: $("je-contract") ? $("je-contract").value : "new",
        newlywed: checked("je-newlywed"),
        children: val("je-children", 0),
        singleUnder25: checked("je-under25"),
        sme: checked("je-sme"),
        electronic: checked("je-electronic"),
        credit: $("je-credit") ? $("je-credit").value : "none"
      });
      var badge = $("je-verdict");
      if (badge) {
        badge.className = "verdict " + (r.eligible ? "ok" : "bad");
        badge.innerHTML = "<span class=\"vi\">" + (r.eligible ? "✓" : "!") + "</span>" +
          (r.eligible ? "신청 자격 요건 충족 가능" : "자격 요건을 다시 확인하세요");
      }
      text("je-loan", money(r.loan));
      text("je-rate", pct(r.finalRate, 1) + " (기본 " + pct(r.baseRate, 1) + ")");
      text("je-monthly", money(r.monthlyInterest));
      text("je-annual", money(r.annualInterest));
      text("je-self", money(r.selfFunds));
      text("je-base", pct(r.baseRate, 1));
      text("je-cap", money(r.cap));
      text("je-discount", r.appliedDiscount > 0
        ? "−" + pct(r.appliedDiscount, 1) + " (" + r.discounts.map(function (d) { return d.label; }).join(", ") + ")"
        : "해당 없음");
      text("je-ratio", "보증금의 " + pct(r.deposit ? (r.loan / r.deposit) * 100 : 0, 0) + " (최대 80%)");
      setBar("je-gauge", "je-gauge-label", r.deposit ? (r.loan / r.deposit) * 100 : 0,
        "한도 " + money(r.loan) + " · 자기자금 " + money(r.selfFunds));
      listReasons("je-reasons", r.reasons, "연령·소득·보증금 요건이 모두 맞습니다. 최종 승인액은 보증기관·은행 심사에서 달라질 수 있습니다.");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- 청년주택드림 ---------------- */
  function initDream() {
    var form = $("dream-form");
    if (!form) { return; }
    function run(e) {
      if (e) { e.preventDefault(); }
      var depositYears = val("dr-loanyears", 30);
      var r = YH.dreamAccount({
        age: val("dr-age", 28),
        militaryYears: val("dr-military", 0),
        income: val("dr-income") * 10000,
        monthly: val("dr-monthly") * 10000,
        years: val("dr-years", 5),
        homeless: true,
        price: val("dr-price") * 10000,
        firstHome: checked("dr-first"),
        loanYears: depositYears,
        loanRate: val("dr-rate", 2.2),
        married: checked("dr-married")
      });
      var badge = $("dr-verdict");
      if (badge) {
        badge.className = "verdict " + (r.eligible ? "ok" : "bad");
        badge.innerHTML = "<span class=\"vi\">" + (r.eligible ? "✓" : "!") + "</span>" +
          (r.eligible ? "가입(전환) 요건 충족" : "가입 요건을 확인하세요");
      }
      text("dr-maturity", money(r.maturity));
      text("dr-principal", money(r.principal));
      text("dr-interest", money(r.interest));
      text("dr-rate-applied", pct(r.rate, 1));
      text("dr-deduction", money(r.deductionBase));
      text("dr-taxsave", "약 " + money(r.taxSaving));
      text("dr-loan", money(r.loan));
      text("dr-payment", money(r.payment));
      text("dr-total-interest", money(r.totalInterest));
      text("dr-loan-rate", pct(r.loanRate, 2) + " · " + r.loanYears + "년");
      text("dr-ltv", "LTV " + pct(r.ltv * 100, 0) + " · 한도 " + money(r.loanCap));
      var reasons = [];
      if (!r.ageEligible) { reasons.push("만 19~34세(병역 최대 6년 차감) 가입 연령을 확인하세요."); }
      if (!r.incomeEligible) { reasons.push("연소득 7,000만 원 이하 요건을 넘습니다(2026.11.30부터 완화)."); }
      listReasons("dr-reasons", reasons, "가입 요건을 충족합니다. 기존 청약통장은 ‘전환 신규’로 가입기간·납입횟수를 승계할 수 있습니다.");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- 전월세 전환율 ---------------- */
  function initRent() {
    var form = $("rent-form");
    if (!form) { return; }
    function run(e) {
      if (e) { e.preventDefault(); }
      var r = YH.rentConversion({
        baseDeposit: val("rt-basedep") * 10000,
        baseMonthly: val("rt-basemonthly") * 10000,
        newDeposit: val("rt-newdep") * 10000,
        newMonthly: val("rt-newmonthly") * 10000,
        baseRate: val("rt-baserate", 3.25)
      });
      var badge = $("rt-verdict");
      if (badge) {
        badge.className = "verdict " + (r.status === "bad" ? "bad" : r.status === "warn" ? "warn" : "ok");
        badge.innerHTML = "<span class=\"vi\">" + (r.status === "bad" ? "!" : "✓") + "</span>" +
          (r.mode === "none" ? "보증금이 그대로입니다"
            : r.status === "bad" ? "법정 상한을 넘습니다"
            : r.status === "warn" ? "법정 상한에 근접합니다" : "법정 상한 이내입니다");
      }
      text("rt-cap", pct(r.cap, 2));
      text("rt-maxmonthly", money(r.maxMonthly));
      text("rt-allowed", money(r.allowedMax));
      text("rt-excess", r.excess > 0 ? "+" + money(r.excess) : "없음");
      text("rt-actual", r.actualRate == null ? "-" : pct(r.actualRate, 2));
      text("rt-gap", (r.monthlyGap >= 0 ? "+" : "−") + money(Math.abs(r.monthlyGap)));
      text("rt-decreased", money(r.decreased));
      text("rt-note", r.mode === "toDeposit"
        ? "보증금을 올리고 월세를 낮추는 방향은 법정 전환율 상한이 적용되지 않습니다. 월세 인하 폭은 협의로 정합니다."
        : "상한 초과분은 효력이 없고, 이미 낸 초과액은 반환을 요구할 수 있습니다. 분쟁 시 주택임대차분쟁조정위원회에 조정을 신청할 수 있습니다.");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- 관리비 진단 ---------------- */
  function initMgmt() {
    var form = $("mgmt-form");
    if (!form) { return; }
    function run(e) {
      if (e) { e.preventDefault(); }
      var r = YH.managementCheck({
        type: $("mg-type") ? $("mg-type").value : "apartment",
        area: val("mg-area", 40),
        totalBill: val("mg-total") * 10000,
        items: {
          general: val("mg-general") * 10000,
          cleaning: val("mg-cleaning") * 10000,
          security: val("mg-security") * 10000,
          elevator: val("mg-elevator") * 10000,
          repair: val("mg-repair") * 10000,
          reserve: val("mg-reserve") * 10000,
          otherPublic: val("mg-otherpublic") * 10000,
          electricity: val("mg-electricity") * 10000,
          water: val("mg-water") * 10000,
          heating: val("mg-heating") * 10000,
          internet: val("mg-internet") * 10000,
          otherIndividual: val("mg-otherind") * 10000
        }
      });
      var label = { low: "낮음 · 항목 누락 확인", ok: "참고범위 이내", warn: "다소 높음", high: "높음 · 내역 확인 필요" }[r.level];
      var badge = $("mg-verdict");
      if (badge) {
        badge.className = "verdict " + (r.level === "high" ? "bad" : r.level === "warn" ? "warn" : "ok");
        badge.innerHTML = "<span class=\"vi\">" + (r.level === "high" ? "!" : "✓") + "</span>" + label;
      }
      text("mg-perm2", num(r.perM2) + "원/㎡");
      text("mg-band", num(r.band[0]) + "~" + num(r.band[1]) + "원/㎡");
      text("mg-public", money(r.publicSum));
      text("mg-individual", money(r.individualSum));
      text("mg-total-calc", money(r.calcTotal));
      text("mg-diff", r.diff === 0 ? "일치" : (r.diff > 0 ? "+" : "−") + money(Math.abs(r.diff)));
      var ratio = r.band[1] > 0 ? (r.perM2 / r.band[1]) * 100 : 0;
      setBar("mg-gauge", "mg-gauge-label", ratio, "참고범위 상단 대비 " + pct(ratio, 0));
      listReasons("mg-flags", r.flags, "항목 합계와 ㎡당 공용관리비에서 특이점이 보이지 않습니다. 계약 전 관리비 부과 내역서를 요구하세요.");
    }
    form.addEventListener("submit", run);
    form.addEventListener("input", run);
    form.addEventListener("change", run);
    run();
  }

  /* ---------------- 공통 내비게이션 ---------------- */
  function initNav() {
    var btn = document.querySelector(".nav-toggle");
    var nav = $("site-nav");
    if (!btn || !nav) { return; }
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* ---------------- 인쇄 / 공유 ---------------- */
  function initActions() {
    document.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-action]") : null;
      if (!t) { return; }
      var action = t.getAttribute("data-action");
      if (action === "print") { e.preventDefault(); window.print(); }
      if (action === "copy") {
        e.preventDefault();
        var text = t.getAttribute("data-copy") || window.location.href;
        if (navigator.clipboard) { navigator.clipboard.writeText(text); }
        var old = t.textContent;
        t.textContent = "복사됨";
        setTimeout(function () { t.textContent = old; }, 1400);
      }
    });
  }

  function boot() {
    initNav();
    initActions();
    initQuick();
    initHug();
    initJeonse();
    initDream();
    initRent();
    initMgmt();
    var y = $("year");
    if (y) { y.textContent = String(new Date().getFullYear()); }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
