/* ==========================================================================
   실업급여플랜 UnemploymentPlan — engine.js
   구직급여 · 조기재취업수당 · 실업크레딧 통합 판정 엔진 (의존성 없음)

   근거 (2026-12-17 확인):
   - 고용보험법(법률 제21699호, 시행 2026-11-27) 제45조·제46조·제48조·제49조·제50조·별표 1·제64조
   - 고용보험법 시행령(대통령령 제36588호, 시행 2026-09-18) 제68조·제84조·제85조
   - 고용노동부고시 제2026-60호 2027년 최저임금 10,700원 / 2026년 최저임금 10,320원
   - 고용보험법 시행령 일부개정령안(고용노동부공고 제2026-446호, 2026-09-22 입법예고) — 2026-12-17 기준 미공포
   - 국민연금법 제19조의2, 시행령 제25조의2~제25조의5,
     보건복지부고시 제2025-230호·제2026-31호(기준소득월액 하한 41만 원, 2026.7~2027.6)
   - 국민연금법 부칙(법률 제20903호) : 보험료율 2026년 9.5% → 2027년 10.0%
   - 고용노동부고시 제2026-71호(2026-11-01 시행) : 조기재취업수당 지급제외 임금 월 3,000,000원
   ========================================================================== */
(function (root) {
  'use strict';

  var RULES = {
    dailyRate: 0.6,
    minRate: 0.8,
    waitingDays: 7,
    years: {
      2026: {
        minWage: 10320,
        capBase: 113500,      // 시행령 제68조 (대통령령 제35934호, 2026-01-01 이후 이직)
        capYear: '2026년 시행령'
      },
      2027: {
        minWage: 10700,       // 고용노동부고시 제2026-60호
        capBase: 113500,      // 현행 시행령 그대로 (개정 전)
        amendedCapBase: 117614.4, // 개정안: 10,700 × 8시간 × 1,374/1,000
        amendedCapRate: 1.374
      }
    },
    early: {
      remainingRatio: 0.5,      // 시행령 제84조: 소정급여일수의 2분의 1 이상 남기고 재취업
      payRatio: 0.5,            // 시행령 제85조: 미지급일수 × 2분의 1
      afterDays: 14,            // 실업 신고일부터 14일 지난 후 재취업
      priorYears: 2,            // 2년 내 조기재취업수당 수령 이력 제외
      continueMonths: 12,       // 12개월 이상 계속 고용
      seniorAge: 65,            // 65세 이상은 6개월 인정
      seniorMonths: 6,
      wageExclusion: 3000000    // 고시 제2026-71호: 월 3,000,000원 이상 지급제외
    },
    credit: {
      minAge: 18,
      maxAgeExclusive: 60,
      incomeCap: 700000,        // 인정소득 상한
      incomeFloor: 410000,      // 2026.7~2027.6 기준소득월액 하한(고시 제2026-31호)
      supportRate: 0.75,        // 국가 지원 75%
      pensionRate: { 2026: 0.095, 2027: 0.10 }, // 국민연금 보험료율 (법률 제20903호 부칙)
      assetTaxCap: 600000000,   // 재산세 과세표준 합 6억 원
      otherIncomeCap: 16800000, // 사업·근로소득 제외 종합소득 1,680만 원
      maxMonths: 12             // 생애 최대 12개월(12회)
    }
  };

  /* 소정급여일수 — 고용보험법 별표 1 (2019-08-27 개정) */
  var DAYS_TABLE = {
    under50: [120, 150, 180, 210, 240],
    over50: [120, 180, 210, 240, 270]
  };

  function num(v, d) {
    if (v === '' || v === null || v === undefined) return d || 0;
    var n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }
  function floor(v) { return Math.floor(v + 1e-9); }

  /* 자격·나이 구간 → 소정급여일수 */
  function benefitDays(age, disabled, insuredMonths) {
    age = Math.max(0, Math.floor(num(age, 0)));
    var m = Math.max(0, Math.floor(num(insuredMonths, 0)));
    var idx;
    if (m < 12) idx = 0;
    else if (m < 36) idx = 1;
    else if (m < 60) idx = 2;
    else if (m < 120) idx = 3;
    else idx = 4;
    var senior = age >= 50 || !!disabled;
    var row = senior ? DAYS_TABLE.over50 : DAYS_TABLE.under50;
    return {
      days: row[idx],
      senior: senior,
      band: ['1년 미만', '1년 이상 3년 미만', '3년 이상 5년 미만', '5년 이상 10년 미만', '10년 이상'][idx],
      bandIndex: idx
    };
  }

  /* 1일 구직급여일액 — 제45조·제46조, 시행령 제68조 */
  function dailyBenefit(input) {
    var year = (Number(input.year) === 2026) ? 2026 : 2027;
    var amended = year === 2027 && !!input.amended;
    var Y = RULES.years[year];
    var hours = clamp(Math.round(num(input.hours, 8)), 1, 8);
    var periodDays = clamp(Math.round(num(input.periodDays, 90)), 1, 100) || 90;
    var wage3m = Math.max(0, num(input.wage3m, 0));

    var avgDaily = floor(wage3m / periodDays); // 1일 평균임금(원 미만 버림)
    var minBase = Y.minWage * hours;            // 최저기초일액
    var capBase = amended ? Y.amendedCapBase : Y.capBase; // 기초일액 상한
    var minDay = floor(minBase * RULES.minRate);      // 최저구직급여일액
    var capDay = floor(capBase * RULES.dailyRate);    // 상한액(60%)

    var capped = Math.min(avgDaily, capBase);
    var pay60 = floor(capped * RULES.dailyRate);
    var dayPay = Math.max(pay60, minDay);
    var bound = 'mid';
    if (pay60 < minDay) bound = 'min';
    else if (avgDaily > capBase) bound = 'cap';

    // 실업크레딧 인정소득의 바탕이 되는 기초일액(제45조 적용 후)
    var appliedBase = bound === 'min' ? minBase : capped;

    return {
      year: year,
      amended: amended,
      minWage: Y.minWage,
      hours: hours,
      periodDays: periodDays,
      avgDaily: avgDaily,
      minBase: minBase,
      capBase: capBase,
      capBaseLabel: amended ? '117,614.4원 (개정안 산식)' : '113,500원 (시행령 제68조)',
      minDay: minDay,
      capDay: capDay,
      pay60: pay60,
      dayPay: dayPay,
      appliedBase: appliedBase,
      bound: bound, // 'min' | 'mid' | 'cap'
      inverted: capDay < minDay // 2027 현행 시행령: 하한 68,480 > 상한 68,100
    };
  }

  /* 조기재취업수당 — 제64조, 시행령 제84조·제85조 */
  function earlyReemploy(input, dayPay, totalDays) {
    var used = clamp(Math.floor(num(input.usedDays, 0)), 0, totalDays);
    var remaining = totalDays - used;
    var remainingEnough = remaining * 2 >= totalDays && remaining > 0;
    var checks = input.checks || {};
    var after14 = checks.after14 !== false;
    var continue12 = checks.continue12 !== false;
    var wageBelow3m = checks.wageBelow3m !== false;
    var notSameEmployer = checks.notSameEmployer !== false;
    var notPrior2y = checks.notPrior2y !== false;
    var notPromised = checks.notPromised !== false;

    var age = Math.floor(num(input.age, 0));
    var senior = age >= 65; // 65세 이상은 6개월 인정(체크박스가 12개월/6개월을 함께 표시)
    var reasons = [];
    if (!remainingEnough) reasons.push('재취업 전날 기준 남은 소정급여일수가 절반(' + Math.ceil(totalDays / 2) + '일) 미만입니다');
    if (!after14) reasons.push('실업 신고일부터 14일이 지나지 않은 때 재취업했습니다');
    if (!continue12) reasons.push('12개월 이상 계속 고용(또는 65세 이상 6개월 인정) 요건을 충족하지 않습니다');
    if (!wageBelow3m) reasons.push('재취업 월평균 임금이 300만 원 이상입니다(고시 제2026-71호)');
    if (!notSameEmployer) reasons.push('최후 이직 사업주(관련 사업주 포함)에 재고용되었습니다');
    if (!notPromised) reasons.push('실업 신고일 이전에 채용을 약속한 사업주에게 고용되었습니다');
    if (!notPrior2y) reasons.push('재취업일 이전 2년 내 조기재취업수당을 받은 적이 있습니다');

    var eligible = reasons.length === 0;
    var amount = eligible ? floor(dayPay * remaining * RULES.early.payRatio) : 0;
    var receivedSoFar = dayPay * used;
    var totalIfFull = dayPay * totalDays;
    var totalIfEarly = receivedSoFar + amount;

    return {
      usedDays: used,
      remainingDays: remaining,
      remainingEnough: remainingEnough,
      senior: senior,
      eligible: eligible,
      reasons: reasons,
      amount: amount,
      receivedSoFar: receivedSoFar,
      totalIfFull: totalIfFull,
      totalIfEarly: totalIfEarly,
      diff: totalIfEarly - totalIfFull, // 음수면 끝까지 받을 때보다 적음
      breakEvenDays: 0
    };
  }

  /* 실업크레딧 — 국민연금법 제19조의2, 시행령 제25조의2~5, 고시 제2025-230호 */
  function unemploymentCredit(input, daily, totalDays, usedDays) {
    var year = daily.year;
    var age = Math.floor(num(input.age, 0));
    var c = input.credit || {};
    var pensionHistory = c.pensionHistory !== false;
    var assetsTaxBase = Math.max(0, num(c.assetsTaxBase, 0));
    var otherIncome = Math.max(0, num(c.otherIncome, 0));

    var reasons = [];
    if (age < RULES.credit.minAge || age >= RULES.credit.maxAgeExclusive) {
      reasons.push('나이가 18세 이상 60세 미만이 아닙니다');
    }
    if (!pensionHistory) reasons.push('국민연금 가입 이력(가입자 또는 가입자였던 사람)이 없습니다');
    if (assetsTaxBase > RULES.credit.assetTaxCap) reasons.push('재산세 과세표준 합이 6억 원을 넘습니다');
    if (otherIncome > RULES.credit.otherIncomeCap) reasons.push('사업·근로소득을 제외한 종합소득이 1,680만 원을 넘습니다');

    var eligible = reasons.length === 0;
    var recognized = clamp(floor(daily.appliedBase * 30 * 0.5), RULES.credit.incomeFloor, RULES.credit.incomeCap);
    var rate = RULES.credit.pensionRate[year] || 0.095;
    var totalPremium = floor(recognized * rate);
    var share = floor(totalPremium / 4 / 10) * 10; // 세 재원 각 1/4, 10원 미만 버림
    var support = eligible ? share * 3 : 0;
    var own = eligible ? totalPremium - support : 0;

    var monthsFull = Math.min(RULES.credit.maxMonths, floor(totalDays / 30));
    var monthsEarly = Math.min(RULES.credit.maxMonths, floor(Math.max(0, num(usedDays, 0)) / 30));

    return {
      eligible: eligible,
      reasons: reasons,
      recognizedIncome: recognized,
      pensionRate: rate,
      totalPremium: totalPremium,
      supportMonthly: support,
      ownMonthly: own,
      monthsFull: monthsFull,
      monthsEarly: monthsEarly,
      supportFull: support * monthsFull,
      ownFull: own * monthsFull,
      supportEarly: support * monthsEarly,
      ownEarly: own * monthsEarly,
      ageEligible: age >= RULES.credit.minAge && age < RULES.credit.maxAgeExclusive
    };
  }

  /* 세 기준(2026 / 2027 현행 / 2027 개정안 가정) 비교 */
  function compareYears(input) {
    var d26 = dailyBenefit({ year: 2026, amended: false, hours: input.hours, periodDays: input.periodDays, wage3m: input.wage3m });
    var d27 = dailyBenefit({ year: 2027, amended: false, hours: input.hours, periodDays: input.periodDays, wage3m: input.wage3m });
    var d27a = dailyBenefit({ year: 2027, amended: true, hours: input.hours, periodDays: input.periodDays, wage3m: input.wage3m });
    var bd = benefitDays(input.age, input.disabled, input.insuredMonths).days;
    return [
      { id: 'y2026', label: '2026년 이직', note: '최저임금 10,320원 · 상한 68,100원', daily: d26.dayPay, total: d26.dayPay * bd, bound: d26.bound },
      { id: 'y2027', label: '2027년 이직 · 현행 시행령', note: '최저임금 10,700원 · 하한 68,480원 > 상한 68,100원', daily: d27.dayPay, total: d27.dayPay * bd, bound: d27.bound },
      { id: 'y2027a', label: '2027년 이직 · 개정안 시행 가정', note: '상한 산식 70,568원(입법예고안, 공포 전)', daily: d27a.dayPay, total: d27a.dayPay * bd, bound: d27a.bound }
    ];
  }

  /* 전체 계산 */
  function compute(input) {
    input = input || {};
    var year = (Number(input.year) === 2026) ? 2026 : 2027;
    var amended = !!(input.amended && year === 2027);
    var daily = dailyBenefit({ year: year, amended: amended, hours: input.hours, periodDays: input.periodDays, wage3m: input.wage3m });
    var bd = benefitDays(input.age, input.disabled, input.insuredMonths);
    var days = bd.days;
    var total = daily.dayPay * days;
    var early = earlyReemploy(input, daily.dayPay, days);
    var credit = unemploymentCredit(input, daily, days, 0);
    var creditEarly = unemploymentCredit(input, daily, days, early.usedDays);
    var compare = compareYears(input);

    // 합산 비교 — 끝까지 수급 vs 조기재취업 (실업크레딧 국가지원 포함)
    var combinedFull = total + (credit.eligible ? credit.supportFull : 0);
    var combinedEarly = early.eligible
      ? early.totalIfEarly + (creditEarly.eligible ? creditEarly.supportEarly : 0)
      : combinedFull;

    var inverted = daily.inverted;
    var mirror2026 = compare[0];
    var currentRow = compare.filter(function (x) { return x.id === (year === 2026 ? 'y2026' : (amended ? 'y2027a' : 'y2027')); })[0] || compare[1];

    return {
      year: year,
      amended: amended,
      age: Math.floor(num(input.age, 0)),
      disabled: !!input.disabled,
      insuredMonths: Math.floor(num(input.insuredMonths, 0)),
      daily: daily,
      days: days,
      daysBand: bd.band,
      senior: bd.senior,
      total: total,
      waitingDays: RULES.waitingDays,
      early: early,
      credit: credit,
      creditEarly: creditEarly,
      compare: compare,
      current: currentRow,
      combined: {
        full: combinedFull,
        early: combinedEarly,
        delta: combinedEarly - combinedFull
      },
      inverseGap: inverted ? (daily.minDay - daily.capDay) : 0,
      note2027: year === 2027 && !amended
        ? '2027년 이직자는 현행 시행령(상한 기초일액 113,500원) 그대로면 상한액 68,100원보다 하한액 68,480원이 커서, 고용보험법 제46조 제2항에 따라 1일 8시간 기준 누구나 68,480원 이상(하한)을 받습니다.'
        : (year === 2027 && amended
          ? '2027년 상한 기초일액을 최저임금 × 8시간 × 1,000분의 1,374로 바꾸는 시행령 개정안(공고 제2026-446호)이 그대로 공포·시행된다고 가정한 값입니다. 2026-12-17 기준 공포 전이라 확정 금액이 아닙니다.'
          : '2026년 이직자는 최저임금 10,320원·기초일액 상한 113,500원(시행령 제68조) 기준입니다.')
    };
  }

  var api = {
    RULES: RULES,
    DAYS_TABLE: DAYS_TABLE,
    benefitDays: benefitDays,
    dailyBenefit: dailyBenefit,
    earlyReemploy: earlyReemploy,
    unemploymentCredit: unemploymentCredit,
    compareYears: compareYears,
    compute: compute
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.UnemploymentPlan = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
