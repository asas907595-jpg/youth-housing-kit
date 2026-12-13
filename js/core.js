/* ==========================================================================
   청년주거랩 계산 코어 (YouthHousing Kit core)
   - 브라우저에서는 window.YH 로, 테스트에서는 module.exports 로 사용합니다.
   - 모든 금액 단위는 원(₩), 비율 단위는 %입니다.
   - 2026년 12월 기준 주택도시기금·HUG 공개 기준을 반영했습니다.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  if (root) { root.YH = api; }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAN = 10000;          // 만원
  var EOK = 100000000;      // 억원

  function num(v, fallback) {
    var n = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : (fallback || 0);
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function floorWon(n) { return Math.floor(n); }
  function rateOfPct(p) { return p / 100; }

  /* ------------------------------------------------------------------------
     1) HUG 전세보증금반환보증 진단
     - 주택가격: 시세가 있으면 시세, 없으면 공시가격 × 140%
     - 보증한도 = 주택가격 × 90% − 선순위채권
     - 선순위채권은 주택가액(×90%)의 60% 이내
     - 보증료율: 2025.3.31 이후 개편 요율표(보증금 구간 × 아파트 여부 × 부채비율)
     ------------------------------------------------------------------------ */
  var HUG_RATES = {
    apartment: [
      [0.097, 0.117, 0.137],
      [0.102, 0.124, 0.146],
      [0.107, 0.131, 0.154],
      [0.113, 0.138, 0.164]
    ],
    other: [
      [0.111, 0.142, 0.172],
      [0.117, 0.151, 0.184],
      [0.124, 0.161, 0.197],
      [0.132, 0.172, 0.211]
    ]
  };

  function hugDiagnose(input) {
    var o = input || {};
    var priceMode = o.priceMode === "market" ? "market" : "public";
    var publicPrice = Math.max(0, num(o.publicPrice));
    var marketPrice = Math.max(0, num(o.marketPrice));
    var deposit = Math.max(0, num(o.deposit));
    var senior = Math.max(0, num(o.seniorDebt));
    var months = Math.max(1, num(o.months, 24));
    var type = o.type || "villa";
    var region = o.region || "metro";
    var apartment = type === "apartment";

    // 주택가격 산정: 시세 우선, 없으면 공시가격 × 140%
    var basePrice = priceMode === "market" ? marketPrice : publicPrice;
    var housingPrice = priceMode === "market" ? marketPrice : publicPrice * 1.4;
    var homeValue = housingPrice * 0.9;               // 담보인정 90%
    var seniorCeiling = homeValue * 0.6;              // 선순위채권 60% 한도
    var limit = Math.max(0, homeValue - senior);      // 보증한도
    var depositCap = region === "metro" ? 7 * EOK : 5 * EOK;
    var debtRatio = homeValue > 0 ? (senior + deposit) / homeValue : Infinity;
    var ratioToPublic = publicPrice > 0 ? (deposit / publicPrice) * 100 : null;
    var ratioToMarket = marketPrice > 0 ? (deposit / marketPrice) * 100 : null;

    var reasons = [];
    if (!housingPrice) { reasons.push("주택가격(공시가격 또는 시세)을 입력해 주세요."); }
    if (deposit > depositCap) {
      reasons.push("보증금이 상한(" + (depositCap / EOK) + "억 원)을 넘습니다. 이 경우 HUG 가입이 어렵습니다.");
    }
    if (senior > seniorCeiling && homeValue > 0) {
      reasons.push("선순위채권이 주택가액의 60%를 넘습니다. 근저당이 큰 집은 보증금과 무관하게 가입이 거절됩니다.");
    }
    if (deposit > limit && homeValue > 0) {
      reasons.push("보증금이 보증한도를 " + Math.round((deposit - limit) / MAN) + "만 원 넘습니다. 근저당 말소 또는 보증금 조정이 필요합니다.");
    }
    if (deposit <= 0) { reasons.push("전세보증금을 입력해 주세요."); }

    var eligible = reasons.length === 0;

    // 보증료율 구간
    var tier = deposit <= 1 * EOK ? 0 : deposit <= 2 * EOK ? 1 : deposit <= 5 * EOK ? 2 : 3;
    var ratioTier = debtRatio <= 0.7 ? 0 : debtRatio <= 0.8 ? 1 : 2;
    var table = apartment ? HUG_RATES.apartment : HUG_RATES.other;
    var rate = table[tier][ratioTier];

    var baseFee = floorWon(deposit * rateOfPct(rate) * (months / 12));
    var surcharge = senior > homeValue * 0.5 ? floorWon(baseFee * 0.1) : 0;
    var discountTable = { none: 0, lowIncome: 0.6, newlywed: 0.4, multiChild: 0.4, senior: 0.4 };
    var discount = discountTable[o.discount] != null ? discountTable[o.discount] : 0;
    var electronicRate = o.electronic ? 0.03 : 0;
    var fee = floorWon((baseFee + surcharge) * (1 - discount) * (1 - electronicRate));

    var status = !eligible ? "bad" : (debtRatio > 0.85 || deposit > limit * 0.95) ? "warn" : "ok";

    return {
      housingPrice: housingPrice,
      basePrice: basePrice,
      homeValue: homeValue,
      seniorCeiling: seniorCeiling,
      limit: limit,
      depositCap: depositCap,
      debtRatioPct: debtRatio * 100,
      ratioToPublic: ratioToPublic,
      ratioToMarket: ratioToMarket,
      eligible: eligible,
      status: status,
      reasons: reasons,
      rate: rate,
      baseFee: baseFee,
      surcharge: surcharge,
      discountPct: discount * 100,
      electronic: !!o.electronic,
      fee: fee,
      months: months,
      deposit: deposit,
      senior: senior
    };
  }

  /* ------------------------------------------------------------------------
     2) 청년 버팀목 전세자금대출
     - 2025.6.27 이전 계약: 호당 2억 원(25세 미만 단독 1.5억), 금리 1.8~2.7%
     - 2025.6.28 이후 계약: 호당 1.5억 원(25세 미만 단독 1.2억), 금리 2.2~3.3%
     - 한도 = min(호당한도, 보증금 × 80%), 보증금 3억 원 이하
     ------------------------------------------------------------------------ */
  var JEONSE_RATES = {
    "new": [2.2, 2.5, 2.9, 3.3],
    legacy: [1.8, 2.1, 2.4, 2.7]
  };

  function jeonseLoan(input) {
    var o = input || {};
    var income = Math.max(0, num(o.income));
    var deposit = Math.max(0, num(o.deposit));
    var age = Math.max(0, num(o.age, 34));
    var military = clamp(num(o.militaryYears), 0, 6);
    var contract = o.contract === "legacy" ? "legacy" : "new";
    var newlywed = !!o.newlywed;
    var children = clamp(Math.floor(num(o.children)), 0, 5);
    var under25 = !!o.singleUnder25;
    var region = o.region === "other" ? "other" : "metro";
    var credit = o.credit || "none";

    var effectiveAge = age - military;
    var ageEligible = age >= 19 && effectiveAge <= 34;
    var incomeCap = newlywed ? 75000000 : (children >= 2 ? 60000000 : 50000000);
    var incomeEligible = income > 0 && income <= incomeCap;
    var depositEligible = deposit > 0 && deposit <= 300000000;

    var cap = contract === "legacy" ? 200000000 : 150000000;
    if (under25) { cap = contract === "legacy" ? 150000000 : 120000000; }
    if (region === "other") { cap = cap; } // 한도는 지역 구분 없음
    var byRatio = floorWon(deposit * 0.8);
    var loan = Math.max(0, Math.min(cap, byRatio));

    var bracket = income <= 20000000 ? 0 : income <= 40000000 ? 1 : income <= 60000000 ? 2 : 3;
    var baseRate = JEONSE_RATES[contract][bracket];
    if (!incomeEligible && income > 60000000) { baseRate = JEONSE_RATES[contract][3]; }
    if (region === "other") { baseRate = Math.max(1.0, baseRate - 0.2); }

    var discounts = [];
    var totalDiscount = 0;
    function addDiscount(label, pct, applies) {
      if (applies) { discounts.push({ label: label, pct: pct }); totalDiscount += pct; }
    }
    addDiscount("중소기업 취업·창업청년", 0.3, !!o.sme);
    addDiscount("부동산 전자계약", 0.1, !!o.electronic);
    addDiscount("만 25세 미만 단독세대주", 0.3, under25);
    addDiscount("다자녀(3명 이상)", 0.7, children >= 3);
    addDiscount("2자녀", 0.5, children === 2);
    addDiscount("1자녀", 0.3, children === 1);
    addDiscount("기초생활수급·차상위·한부모", 1.0, credit === "basic");

    var discountCap = credit === "basic" ? 1.0 : (children >= 3 ? 0.7 : 0.5);
    var appliedDiscount = Math.min(totalDiscount, discountCap);
    var finalRate = Math.max(1.0, baseRate - appliedDiscount);

    var monthlyInterest = Math.round(loan * rateOfPct(finalRate) / 12);
    var annualInterest = Math.round(loan * rateOfPct(finalRate));
    var selfFunds = Math.max(0, deposit - loan);

    var reasons = [];
    if (!ageEligible) { reasons.push("만 19~34세(병역 이행 시 최대 만 39세) 요건을 확인하세요."); }
    if (!incomeEligible) { reasons.push("부부합산 연소득 기준(일반 5,000만 원, 신혼 7,500만 원, 2자녀 이상 6,000만 원)을 넘습니다."); }
    if (!depositEligible) { reasons.push("임차보증금은 3억 원 이하여야 합니다."); }
    if (loan <= 0) { reasons.push("대출 가능 금액이 없습니다. 보증금을 확인해 주세요."); }

    return {
      eligible: reasons.length === 0,
      reasons: reasons,
      loan: loan,
      cap: cap,
      byRatio: byRatio,
      selfFunds: selfFunds,
      baseRate: baseRate,
      discounts: discounts,
      totalDiscount: totalDiscount,
      appliedDiscount: appliedDiscount,
      discountCap: discountCap,
      finalRate: finalRate,
      monthlyInterest: monthlyInterest,
      annualInterest: annualInterest,
      incomeCap: incomeCap,
      contract: contract,
      under25: under25,
      region: region
    };
  }

  /* ------------------------------------------------------------------------
     3) 청년주택드림 청약통장 + 당첨 후 청년주택드림대출
     - 가입: 만 19~34세(병역 최대 6년 차감), 연소득 7,000만 원 이하(2026.11.30~),
       무주택. 월 2만~100만 원.
     - 금리: 1년 미만 3.7%, 1~2년 4.2%, 2년 이상 4.5%(납입원금 5,000만 원 한도)
     - 소득공제: 연 납입 300만 원의 40%(최대 120만 원)
     - 당첨 후 대출: LTV 70%(생애최초 80%), 미혼 3억·신혼 4억 한도
     ------------------------------------------------------------------------ */
  function dreamAccount(input) {
    var o = input || {};
    var age = Math.max(0, num(o.age, 28));
    var military = clamp(num(o.militaryYears), 0, 6);
    var income = Math.max(0, num(o.income));
    var monthly = clamp(num(o.monthly, 500000), 0, 1000000);
    var years = clamp(num(o.years, 5), 0.5, 40);
    var homeless = o.homeless !== false;
    var price = Math.max(0, num(o.price, 500000000));
    var firstHome = !!o.firstHome;
    var loanYears = clamp(num(o.loanYears, 30), 1, 40);
    var loanRate = Math.max(0, num(o.loanRate, 2.2));
    var married = !!o.married;

    var ageEligible = age >= 19 && (age - military) <= 34;
    var incomeEligible = income > 0 && income <= 70000000;
    var eligible = ageEligible && incomeEligible && homeless;

    var months = Math.round(years * 12);
    var principal = monthly * months;
    var rate = years >= 2 ? 4.5 : years >= 1 ? 4.2 : 3.7;
    // 매월 초 납입 가정 단리: 월납입 × 월이율 × (1+2+…+개월)
    var interest = Math.round(monthly * rateOfPct(rate) / 12 * (months * (months + 1) / 2));
    var maturity = principal + interest;

    var taxFree = Math.min(interest, 5000000);
    var taxFreeBenefit = Math.round(taxFree * 0.154); // 비과세로 아끼는 이자소득세(15.4%)
    var deductionBase = Math.min(monthly * 12, 3000000) * 0.4;
    var taxSaving = Math.round(deductionBase * 0.165);

    var ltv = firstHome ? 0.8 : 0.7;
    var loanCap = married ? 400000000 : 300000000;
    var loan = Math.min(price * ltv, loanCap);
    var payment = mortgagePayment(loan, loanRate, loanYears);
    var totalPayment = payment * loanYears * 12;

    return {
      eligible: eligible,
      ageEligible: ageEligible,
      incomeEligible: incomeEligible,
      homeless: homeless,
      monthly: monthly,
      years: years,
      months: months,
      principal: principal,
      rate: rate,
      interest: interest,
      maturity: maturity,
      interestTaxFreeCap: 5000000,
      taxFreeBenefit: taxFreeBenefit,
      deductionBase: Math.round(deductionBase),
      taxSaving: taxSaving,
      ltv: ltv,
      loan: loan,
      loanCap: loanCap,
      loanRate: loanRate,
      loanYears: loanYears,
      payment: Math.round(payment),
      totalPayment: Math.round(totalPayment),
      totalInterest: Math.round(totalPayment - loan)
    };
  }

  /* 원리금균등상환 월 납입액 */
  function mortgagePayment(principal, annualRatePct, years) {
    var p = Math.max(0, num(principal));
    var r = rateOfPct(annualRatePct) / 12;
    var n = Math.round(years * 12);
    if (p <= 0 || n <= 0) { return 0; }
    if (r === 0) { return p / n; }
    return p * r / (1 - Math.pow(1 + r, -n));
  }

  /* ------------------------------------------------------------------------
     4) 전월세 전환율 (주택임대차보호법 제7조의2)
     - 상한 = min(10%, 한국은행 기준금리 + 2%p)
     - 월세 증가 상한 = 줄어드는 보증금 × 상한 ÷ 12
     ------------------------------------------------------------------------ */
  function rentConversion(input) {
    var o = input || {};
    var baseDeposit = Math.max(0, num(o.baseDeposit));
    var baseMonthly = Math.max(0, num(o.baseMonthly));
    var newDeposit = Math.max(0, num(o.newDeposit));
    var newMonthly = Math.max(0, num(o.newMonthly));
    var baseRate = Math.max(0, num(o.baseRate, 3.25));

    var cap = Math.min(10, baseRate + 2);
    var decreased = Math.max(0, baseDeposit - newDeposit);
    var increased = Math.max(0, newDeposit - baseDeposit);
    var monthlyGap = newMonthly - baseMonthly;

    var maxMonthly = decreased * rateOfPct(cap) / 12;
    var maxIncrease = maxMonthly;
    var allowedMax = baseMonthly + maxMonthly;
    var excess = Math.max(0, newMonthly - allowedMax);
    var actualRate = null;
    if (decreased > 0) { actualRate = monthlyGap * 12 / decreased * 100; }
    else if (increased > 0) { actualRate = -monthlyGap * 12 / increased * 100; }

    var status;
    if (decreased <= 0 && increased <= 0) { status = "ok"; }
    else if (decreased <= 0) { status = "ok"; }
    else if (excess > 0.5) { status = "bad"; }
    else if (actualRate != null && actualRate > cap - 0.001) { status = "warn"; }
    else { status = "ok"; }

    return {
      cap: cap,
      baseRate: baseRate,
      decreased: decreased,
      increased: increased,
      maxMonthly: Math.round(maxMonthly),
      allowedMax: Math.round(allowedMax),
      excess: Math.round(excess),
      actualRate: actualRate,
      monthlyGap: monthlyGap,
      status: status,
      mode: decreased > 0 ? "toMonthly" : increased > 0 ? "toDeposit" : "none"
    };
  }

  /* 보증금 → 월세 (선택한 전환율) */
  function depositToMonthly(deposit, ratePct) {
    return Math.round(Math.max(0, num(deposit)) * rateOfPct(Math.max(0, num(ratePct))) / 12);
  }

  /* ------------------------------------------------------------------------
     5) 관리비 적정성 진단
     - 공용관리비 ㎡당 참고범위(월): 아파트 2,200~3,500 / 오피스텔 4,000~7,000 / 빌라 1,500~3,500
     - 개별사용료(전기·수도·가스·인터넷)는 제외하고 비교합니다.
     ------------------------------------------------------------------------ */
  var MGMT_BENCH = {
    apartment: [2200, 3500],
    officetel: [4000, 7000],
    villa: [1500, 3500],
    dormitory: [2000, 4500]
  };

  function managementCheck(input) {
    var o = input || {};
    var type = MGMT_BENCH[o.type] ? o.type : "apartment";
    var area = Math.max(1, num(o.area, 40));
    var items = o.items || {};
    var publicKeys = ["general", "cleaning", "security", "elevator", "repair", "reserve", "otherPublic"];
    var individualKeys = ["electricity", "water", "heating", "internet", "otherIndividual"];
    var publicSum = 0, individualSum = 0;
    publicKeys.forEach(function (k) { publicSum += Math.max(0, num(items[k])); });
    individualKeys.forEach(function (k) { individualSum += Math.max(0, num(items[k])); });
    var calcTotal = publicSum + individualSum;
    var totalBill = num(o.totalBill, calcTotal);
    var diff = totalBill - calcTotal;
    var perM2 = publicSum / area;
    var band = MGMT_BENCH[type];
    var level;
    if (perM2 < band[0] * 0.8) { level = "low"; }
    else if (perM2 <= band[1]) { level = "ok"; }
    else if (perM2 <= band[1] * 1.25) { level = "warn"; }
    else { level = "high"; }

    var flags = [];
    if (Math.abs(diff) > 1000) {
      flags.push("항목 합계(" + Math.round(calcTotal).toLocaleString("ko-KR") + "원)와 고지서 총액이 " + Math.round(Math.abs(diff)).toLocaleString("ko-KR") + "원 다릅니다. 항목이 빠졌는지 확인하세요.");
    }
    if (publicSum > 0 && num(items.reserve) / publicSum > 0.15) {
      flags.push("예비비가 공용관리비의 " + Math.round(num(items.reserve) / publicSum * 100) + "%입니다. 통상 10% 안팎이므로 적립 목적과 잔액을 확인하세요.");
    }
    if (publicSum > 0 && num(items.otherPublic) / publicSum > 0.15) {
      flags.push("‘기타 공용’ 항목 비중이 큽니다. 세부 내역을 요구해 항목명을 확인하세요.");
    }
    if (publicSum > 0 && num(items.general) / publicSum > 0.4) {
      flags.push("일반관리비 비중이 40%를 넘습니다. 위탁관리 수수료·인건비 내역을 확인하세요.");
    }
    if (type === "officetel" && num(items.internet) === 0) {
      flags.push("오피스텔은 인터넷·TV 요금이 관리비에 포함되는 경우가 많습니다. 포함 여부와 월 요금을 계약서에 적으세요.");
    }
    if (level === "high") {
      flags.push("㎡당 공용관리비가 참고범위 상단을 크게 넘습니다. 관리 방식(위탁/자치)과 인건비·청소 용역 계약을 확인하세요.");
    }

    return {
      publicSum: Math.round(publicSum),
      individualSum: Math.round(individualSum),
      calcTotal: Math.round(calcTotal),
      totalBill: Math.round(totalBill),
      diff: Math.round(diff),
      perM2: Math.round(perM2),
      band: band,
      level: level,
      flags: flags,
      area: area,
      type: type
    };
  }

  /* ------------------------------------------------------------------------
     공통: 만원 단위 표기용 반올림
     ------------------------------------------------------------------------ */
  function toMan(won) { return Math.round(num(won) / MAN); }

  return {
    hugDiagnose: hugDiagnose,
    jeonseLoan: jeonseLoan,
    dreamAccount: dreamAccount,
    mortgagePayment: mortgagePayment,
    rentConversion: rentConversion,
    depositToMonthly: depositToMonthly,
    managementCheck: managementCheck,
    toMan: toMan,
    HUG_RATES: HUG_RATES,
    JEONSE_RATES: JEONSE_RATES,
    MGMT_BENCH: MGMT_BENCH
  };
});
