/* ==========================================================================
   청년주거랩 계산 코어 단위 테스트
   실행: python3 tests/run_all.py  (QuickJS 컨텍스트에서 core.js와 함께 실행)
   ========================================================================== */
(function () {
  "use strict";
  var YH = globalThis.YH;
  var passed = 0;
  var failures = [];

  function eq(actual, expected, label) {
    if (actual === expected) { passed++; }
    else { failures.push(label + " — 기대값 " + expected + ", 실제 " + actual); }
  }
  function near(actual, expected, tolerance, label) {
    if (Math.abs(actual - expected) <= tolerance) { passed++; }
    else { failures.push(label + " — 기대값 " + expected + "±" + tolerance + ", 실제 " + actual); }
  }
  function ok(cond, label) {
    if (cond) { passed++; } else { failures.push(label); }
  }

  /* ---------------- HUG ---------------- */
  var hug1 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 200000000, deposit: 250000000,
    seniorDebt: 0, type: "villa", region: "metro", months: 24
  });
  eq(hug1.housingPrice, 280000000, "HUG 주택가격 = 공시가 × 140%");
  eq(hug1.homeValue, 252000000, "HUG 주택가액 = 주택가격 × 90%");
  eq(hug1.limit, 252000000, "HUG 보증한도(근저당 없음)");
  near(hug1.ratioToPublic, 125, 0.01, "HUG 공시가격 대비 125%");
  ok(hug1.eligible, "HUG 2억 공시·2.5억 보증금 가입 가능");
  eq(hug1.rate, 0.197, "HUG 보증료율 0.197%(비아파트 2억초과·80%초과)");
  eq(hug1.baseFee, 985000, "HUG 할인 전 보증료 985,000원");
  eq(hug1.fee, 985000, "HUG 할인 없음 보증료");

  var hug2 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 200000000, deposit: 250000000,
    seniorDebt: 60000000, type: "villa", region: "metro", months: 24
  });
  eq(hug2.limit, 192000000, "HUG 근저당 6천 → 한도 1억 9,200만");
  ok(!hug2.eligible, "HUG 근저당 6천이면 2.5억 보증금 불가");
  ok(hug2.reasons.join(" ").indexOf("보증한도") >= 0, "HUG 거절 사유에 보증한도 포함");

  var hug3 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 200000000, deposit: 10000000,
    seniorDebt: 155000000, type: "villa", region: "metro", months: 24
  });
  ok(!hug3.eligible, "HUG 선순위 60% 초과 시 보증금 무관 거절");
  ok(hug3.reasons.join(" ").indexOf("60%") >= 0, "HUG 거절 사유에 60% 포함");

  var hug4 = YH.hugDiagnose({
    priceMode: "market", marketPrice: 300000000, deposit: 270000000,
    seniorDebt: 0, type: "apartment", region: "metro", months: 24
  });
  eq(hug4.housingPrice, 300000000, "HUG 시세 모드 주택가격 = 시세");
  eq(hug4.limit, 270000000, "HUG 시세 모드 한도 = 시세 × 90%");
  ok(hug4.eligible, "HUG 시세 3억·보증금 2.7억 가능");

  var hug5 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 200000000, deposit: 250000000,
    seniorDebt: 0, type: "villa", region: "metro", months: 24,
    discount: "lowIncome", electronic: true
  });
  eq(hug5.discountPct, 60, "HUG 소득 5천 이하 할인 60%");
  eq(hug5.fee, 382180, "HUG 60% 할인 + 전자계약 3% = 382,180원");

  var hug6 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 300000000, deposit: 100000000,
    seniorDebt: 0, type: "apartment", region: "metro", months: 24
  });
  eq(hug6.rate, 0.097, "HUG 아파트·1억·낮은 부채비율 0.097%");
  eq(hug6.fee, 194000, "HUG 1억 2년 보증료 194,000원");

  var hug7 = YH.hugDiagnose({
    priceMode: "public", publicPrice: 600000000, deposit: 710000000,
    seniorDebt: 0, type: "villa", region: "metro", months: 24
  });
  ok(!hug7.eligible, "HUG 보증금 상한(수도권 7억) 초과 거절");

  /* ---------------- 청년 버팀목 ---------------- */
  var je1 = YH.jeonseLoan({
    income: 35000000, deposit: 250000000, age: 28, contract: "new", region: "metro"
  });
  eq(je1.loan, 150000000, "버팀목 신규 한도 1억 5,000만");
  eq(je1.baseRate, 2.5, "버팀목 3,500만 구간 기본 2.5%");
  eq(je1.finalRate, 2.5, "버팀목 우대 없음 2.5%");
  eq(je1.monthlyInterest, 312500, "버팀목 월 이자 312,500원");
  eq(je1.selfFunds, 100000000, "버팀목 자기자금 1억");
  ok(je1.eligible, "버팀목 기본 자격 충족");

  var je2 = YH.jeonseLoan({
    income: 35000000, deposit: 250000000, age: 28, contract: "legacy"
  });
  eq(je2.loan, 200000000, "버팀목 종전 계약 한도 2억");
  eq(je2.baseRate, 2.1, "버팀목 종전 3,500만 기본 2.1%");
  eq(je2.monthlyInterest, 350000, "버팀목 종전 월 이자 350,000원");

  var je3 = YH.jeonseLoan({
    income: 18000000, deposit: 200000000, age: 24, singleUnder25: true
  });
  eq(je3.cap, 120000000, "버팀목 25세 미만 호당 1억 2,000만");
  eq(je3.loan, 120000000, "버팀목 25세 미만 대출 1억 2,000만");
  eq(je3.monthlyInterest, 190000, "버팀목 25세 미만 월 이자 190,000원(0.3%p 우대 반영)");

  var je4 = YH.jeonseLoan({ income: 55000000, deposit: 200000000, age: 30 });
  ok(!je4.eligible, "버팀목 소득 5,500만 일반 가구 부적격");

  var je5 = YH.jeonseLoan({
    income: 70000000, deposit: 200000000, age: 32, newlywed: true
  });
  ok(je5.eligible, "버팀목 신혼 7,000만 자격 가능");
  eq(je5.baseRate, 3.3, "버팀목 신혼 6천초과 구간 3.3%");

  var je6 = YH.jeonseLoan({
    income: 35000000, deposit: 300000000, age: 30, children: 3,
    sme: true, electronic: true
  });
  eq(je6.totalDiscount, 1.1, "버팀목 우대 합계 1.1%p");
  eq(je6.appliedDiscount, 0.7, "버팀목 다자녀 상한 0.7%p 적용");
  eq(je6.finalRate, 1.8, "버팀목 최종 1.8%");

  var je7 = YH.jeonseLoan({
    income: 20000000, deposit: 150000000, age: 29, region: "other"
  });
  eq(je7.baseRate, 2.0, "버팀목 지방 0.2%p 인하 2.0%");

  var je8 = YH.jeonseLoan({ income: 30000000, deposit: 400000000, age: 30 });
  ok(!je8.eligible, "버팀목 보증금 3억 초과 부적격");

  /* ---------------- 청년주택드림 ---------------- */
  var dr1 = YH.dreamAccount({
    age: 28, income: 40000000, monthly: 500000, years: 2, homeless: true
  });
  eq(dr1.principal, 12000000, "드림 원금 1,200만");
  eq(dr1.rate, 4.5, "드림 2년 이상 금리 4.5%");
  eq(dr1.interest, 562500, "드림 2년 이자 562,500원");
  eq(dr1.maturity, 12562500, "드림 만기 12,562,500원");

  var dr2 = YH.dreamAccount({ age: 28, income: 60000000, monthly: 500000, years: 5 });
  ok(dr2.eligible, "드림 소득 6,000만 가입 가능(2026.11.30 완화)");

  var dr3 = YH.dreamAccount({ age: 28, income: 75000000, monthly: 500000, years: 5 });
  ok(!dr3.eligible, "드림 소득 7,500만 가입 불가");

  var dr4 = YH.dreamAccount({ age: 40, militaryYears: 6, income: 30000000, monthly: 500000, years: 5 });
  ok(dr4.eligible, "드림 만 40세·병역 6년 차감 가입 가능");

  var dr5 = YH.dreamAccount({
    age: 28, income: 40000000, monthly: 500000, years: 5,
    price: 500000000, firstHome: false, married: false, loanYears: 30, loanRate: 2.2
  });
  eq(dr5.loan, 300000000, "드림 대출 미혼 한도 3억");
  near(dr5.payment, 1139000, 15000, "드림 3억·2.2%·30년 월 상환액");
  ok(dr5.totalInterest > 100000000, "드림 총 이자 1억 이상");

  var dr6 = YH.dreamAccount({
    age: 28, income: 40000000, monthly: 500000, years: 5,
    price: 500000000, married: true, loanYears: 30, loanRate: 2.2
  });
  eq(dr6.loan, 350000000, "드림 신혼은 분양가 70%까지(3.5억)");

  eq(dr1.deductionBase, 1200000, "드림 소득공제 120만");
  eq(dr1.taxSaving, 198000, "드림 예상 절세 198,000원");

  /* ---------------- 전월세 전환 ---------------- */
  var rt1 = YH.rentConversion({
    baseDeposit: 300000000, baseMonthly: 0, newDeposit: 200000000,
    newMonthly: 500000, baseRate: 3.25
  });
  eq(rt1.cap, 5.25, "전환 상한 5.25%");
  eq(rt1.maxMonthly, 437500, "보증금 1억 감소 시 월 437,500원");
  eq(rt1.allowedMax, 437500, "기존 월세 0일 때 허용 월세");
  eq(rt1.excess, 62500, "상한 초과분 62,500원");
  eq(rt1.actualRate, 6, "실제 전환율 6.0%");
  eq(rt1.status, "bad", "전환 상한 초과 판정");

  var rt2 = YH.rentConversion({
    baseDeposit: 300000000, baseMonthly: 500000, newDeposit: 250000000,
    newMonthly: 600000, baseRate: 3.25
  });
  eq(rt2.maxMonthly, 218750, "5천 감소 시 월 218,750원");
  eq(rt2.allowedMax, 718750, "기존 월세 50만 + 218,750원");
  eq(rt2.excess, 0, "상한 이내 초과분 없음");
  near(rt2.actualRate, 2.4, 0.01, "실제 전환율 2.4%");
  eq(rt2.status, "ok", "상한 이내 판정");

  var rt3 = YH.rentConversion({
    baseDeposit: 200000000, baseMonthly: 600000, newDeposit: 350000000,
    newMonthly: 0, baseRate: 3.25
  });
  eq(rt3.mode, "toDeposit", "월세→보증금 방향 판정");
  eq(rt3.status, "ok", "역방향은 상한 미적용");
  near(rt3.actualRate, 4.8, 0.01, "역방향 실제 전환율 4.8%");

  eq(YH.depositToMonthly(100000000, 5.25), 437500, "보증금 1억 5.25% 월세 437,500원");

  var rt4 = YH.rentConversion({
    baseDeposit: 300000000, baseMonthly: 0, newDeposit: 200000000,
    newMonthly: 400000, baseRate: 2.5
  });
  eq(rt4.cap, 4.5, "기준금리 2.5%일 때 상한 4.5%");
  eq(rt4.maxMonthly, 375000, "4.5% 상한 월 375,000원");
  eq(rt4.excess, 25000, "4.5% 기준 초과분 25,000원");

  /* ---------------- 관리비 ---------------- */
  var mg1 = YH.managementCheck({
    type: "apartment", area: 84, totalBill: 210000,
    items: {
      general: 90000, cleaning: 20000, security: 40000, elevator: 15000,
      repair: 20000, reserve: 15000, otherPublic: 10000
    }
  });
  eq(mg1.publicSum, 210000, "관리비 공용 합계 210,000원");
  eq(mg1.perM2, 2500, "관리비 ㎡당 2,500원");
  eq(mg1.level, "ok", "아파트 84㎡ 참고범위 이내");
  eq(mg1.diff, 0, "관리비 항목 합계·총액 일치");

  var mg2 = YH.managementCheck({
    type: "officetel", area: 25, totalBill: 120000,
    items: { general: 50000, cleaning: 20000, security: 30000, elevator: 10000, reserve: 10000 }
  });
  eq(mg2.perM2, 4800, "오피스텔 ㎡당 4,800원");
  eq(mg2.level, "ok", "오피스텔 25㎡ 참고범위 이내");

  var mg3 = YH.managementCheck({
    type: "officetel", area: 20, totalBill: 200000,
    items: { general: 120000, cleaning: 40000, security: 40000 }
  });
  eq(mg3.perM2, 10000, "오피스텔 ㎡당 10,000원");
  eq(mg3.level, "high", "오피스텔 참고범위 초과 판정");
  ok(mg3.flags.length > 0, "관리비 초과 시 점검 항목 표시");

  var mg4 = YH.managementCheck({
    type: "apartment", area: 84, totalBill: 250000,
    items: { general: 90000, cleaning: 20000, security: 40000, reserve: 40000, otherPublic: 20000 }
  });
  eq(mg4.diff, 40000, "관리비 총액 차이 40,000원");
  ok(mg4.flags.join(" ").indexOf("다릅니다") >= 0, "관리비 합계 불일치 경고");
  ok(mg4.flags.join(" ").indexOf("예비비") >= 0, "관리비 예비비 비중 경고");

  /* ---------------- 원리금균등 ---------------- */
  near(YH.mortgagePayment(300000000, 2.2, 30), 1139000, 15000, "원리금균등 3억·2.2%·30년");
  eq(YH.mortgagePayment(0, 2.2, 30), 0, "원금 0이면 상환액 0");
  near(YH.mortgagePayment(120000000, 0, 10), 1000000, 1, "금리 0이면 원금/기간");

  return { passed: passed, failed: failures.length, failures: failures };
})();
