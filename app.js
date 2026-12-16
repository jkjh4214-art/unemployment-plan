/* ==========================================================================
   실업급여플랜 UnemploymentPlan — app.js
   입력·표시·공유·결과 이미지
   ========================================================================== */
(function () {
  'use strict';

  var E = (typeof UnemploymentPlan !== 'undefined') ? UnemploymentPlan
    : (typeof window !== 'undefined' ? window.UnemploymentPlan : null);
  if (!E) return;

  var FIELDS = ['year', 'amended', 'hours', 'age', 'disabled', 'ins-years', 'ins-months',
    'wage3m', 'period-days', 'used-days', 'cr-history', 'cr-assets', 'cr-income',
    'ck-after14', 'ck-continue12', 'ck-wage', 'ck-same', 'ck-promise', 'ck-prior'];

  function $(id) {
    return document.getElementById(id);
  }
  function val(id) {
    var el = $(id);
    return el ? (el.value || '') : '';
  }
  function checked(id) {
    var el = $(id);
    return el ? !!el.checked : true;
  }
  function setText(id, s) {
    var el = $(id);
    if (el) el.textContent = s;
  }
  function setHTML(id, s) {
    var el = $(id);
    if (el) el.innerHTML = s;
  }
  function setClass(id, cls) {
    var el = $(id);
    if (el) el.className = cls;
  }
  function show(id, on) {
    var el = $(id);
    if (el) el.hidden = !on;
  }

  /* ── 숫자 표기 ─────────────────────────────────────────────────── */
  function comma(v) {
    var s = String(Math.round(Math.abs(Number(v) || 0)));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(v) { return comma(v) + '원'; }
  function num(id) {
    var raw = String(val(id)).replace(/[^0-9]/g, '');
    return raw ? parseInt(raw, 10) : 0;
  }
  function commaDec(v) {
    var n = Number(v) || 0;
    var whole = Math.floor(n);
    var dec = Math.round((n - whole) * 10);
    return comma(whole) + (dec ? '.' + dec : '');
  }

  /* ── 입력 읽기 ─────────────────────────────────────────────────── */
  function readInput() {
    return {
      year: parseInt(val('year'), 10) === 2026 ? 2026 : 2027,
      amended: val('amended') === '1',
      hours: parseInt(val('hours'), 10) || 8,
      age: num('age'),
      disabled: val('disabled') === '1',
      insuredMonths: num('ins-years') * 12 + num('ins-months'),
      wage3m: num('wage3m'),
      periodDays: num('period-days') || 90,
      usedDays: num('used-days'),
      checks: {
        after14: checked('ck-after14'),
        continue12: checked('ck-continue12'),
        wageBelow3m: checked('ck-wage'),
        notSameEmployer: checked('ck-same'),
        notPromised: checked('ck-promise'),
        notPrior2y: checked('ck-prior')
      },
      credit: {
        pensionHistory: val('cr-history') !== '0',
        assetsTaxBase: num('cr-assets'),
        otherIncome: num('cr-income')
      }
    };
  }

  /* ── 공유 링크 ─────────────────────────────────────────────────── */
  var PARAM = {
    year: 'yr', amended: 'am', hours: 'hr', age: 'ag', disabled: 'ds',
    'ins-years': 'iy', 'ins-months': 'im', wage3m: 'w', 'period-days': 'pd', 'used-days': 'ud',
    'cr-history': 'ch', 'cr-assets': 'ca', 'cr-income': 'ci',
    'ck-after14': 'c1', 'ck-continue12': 'c2', 'ck-wage': 'c3', 'ck-same': 'c4', 'ck-promise': 'c5', 'ck-prior': 'c6'
  };
  function readField(k) {
    var el = $(k);
    if (!el) return '';
    if (el.type === 'checkbox') return el.checked ? '1' : '0';
    return el.value || '';
  }
  function buildQuery() {
    var parts = [];
    for (var k in PARAM) {
      var v = readField(k);
      if (v === '' || v == null) continue;
      parts.push(PARAM[k] + '=' + encodeURIComponent(v));
    }
    return parts.join('&');
  }
  function restoreFromUrl() {
    if (typeof location === 'undefined' || !location.search) return;
    var q = location.search.replace(/^\?/, '');
    if (!q) return;
    var map = {};
    q.split('&').forEach(function (kv) {
      var p = kv.split('=');
      map[p[0]] = decodeURIComponent(p[1] || '');
    });
    for (var k in PARAM) {
      if (map[PARAM[k]] === undefined) continue;
      var el = $(k);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = map[PARAM[k]] === '1';
      else el.value = map[PARAM[k]];
    }
  }
  function syncUrl() {
    if (typeof history === 'undefined' || !history.replaceState) return;
    try {
      history.replaceState(null, '', location.pathname + '?' + buildQuery());
    } catch (e) { /* 무시 */ }
  }

  /* ── 경고·안내 ─────────────────────────────────────────────────── */
  function renderWarnings(r, input) {
    var out = [];
    if (r.year === 2027 && !r.amended) {
      out.push('<div class="warn high"><b>2027년은 하한 68,480원이 현행 상한 68,100원보다 380원 높습니다</b><p>' +
        '현행 고용보험법 시행령(대통령령 제36588호) 제68조의 기초일액 상한은 113,500원(상한액 68,100원) 그대로입니다. ' +
        '고용보험법 제46조 제2항에 따라 60% 금액이 최저구직급여일액보다 낮으면 하한을 지급하므로, 1일 8시간 기준 이직자는 ' +
        '임금과 관계없이 <b>68,480원</b>이 됩니다. 상한액을 올리는 시행령 개정안(공고 제2026-446호)은 2026-12-17 기준 <b>공포 전</b>입니다.</p></div>');
    }
    if (r.year === 2027 && r.amended) {
      out.push('<div class="warn"><b>2027년 상한액 개정안 시행 가정 — 확정 금액이 아닙니다</b><p>' +
        '고용보험법 시행령 일부개정령안(고용노동부공고 제2026-446호, 2026-09-22 입법예고)은 기초일액 상한을 ' +
        '최저임금 × 8시간 × 1,000분의 1,374(117,614.4원)로 바꾸는 내용입니다. 이 가정에서 1일 상한액은 70,568원입니다. ' +
        '공포 전이라 원 단위 처리와 시행일이 달라질 수 있습니다.</p></div>');
    }
    if (r.year === 2026 && input.amended) {
      out.push('<div class="warn low"><b>개정안은 2027년 이직자 기준입니다</b><p>2026년 이직자는 최저임금 10,320원·기초일액 상한 113,500원(상한액 68,100원)이 그대로 적용됩니다.</p></div>');
    }
    if (input.usedDays > r.days) {
      out.push('<div class="warn low"><b>이미 받은 일수를 소정급여일수로 맞췄습니다</b><p>입력한 ' + input.usedDays + '일은 소정급여일수 ' + r.days + '일을 넘어 ' + r.days + '일로 계산했습니다.</p></div>');
    }
    if (input.periodDays < 89 || input.periodDays > 92) {
      out.push('<div class="warn low"><b>3개월 총 일수를 확인해 주세요</b><p>이직일 전 3개월의 달력 상 일수는 보통 89~92일입니다. 입력한 ' + input.periodDays + '일로 계산했습니다.</p></div>');
    }
    if (r.age > 0 && r.age < 18) {
      out.push('<div class="warn low"><b>만 18세 미만은 실업급여 수급자격이 제한될 수 있습니다</b><p>고용보험법 제40조의 수급자격 요건을 고용센터에서 확인하세요.</p></div>');
    }
    if (input.wage3m === 0) {
      out.push('<div class="warn low"><b>3개월 임금총액이 0원입니다</b><p>임금을 넣으면 실제 구직급여일액이 계산됩니다(지금은 하한액으로 계산).</p></div>');
    }
    if (r.credit.eligible && r.credit.recognizedIncome === 700000) {
      out.push('<div class="warn low"><b>실업크레딧 인정소득이 상한 70만 원에 걸렸습니다</b><p>기초일액 × 30일 × 1/2이 70만 원을 넘어 상한 70만 원으로 계산했습니다.</p></div>');
    }
    setHTML('warn-list', out.join(''));
  }

  /* ── 결과 표시 ─────────────────────────────────────────────────── */
  function render() {
    var input = readInput();
    var r = E.compute(input);

    setText('input-asof', r.year + '년 이직 기준');
    setText('result-asof', r.year + '년 이직 · ' + (r.year === 2027 && r.amended ? '개정안 시행 가정' : '현행 시행령'));
    setText('calc-asof', r.year + '년 기준 · 최저임금 ' + comma(r.daily.minWage) + '원');

    /* KPI */
    setText('kpi-daily', won(r.daily.dayPay));
    setText('kpi-daily-foot', r.daily.bound === 'min' ? '하한 ' + won(r.daily.minDay) + ' 적용'
      : (r.daily.bound === 'cap' ? '상한 ' + won(r.daily.capDay) + ' 적용' : '기초일액 60% 그대로'));
    setText('kpi-days', r.days + '일');
    setText('kpi-days-foot', (r.senior ? '50세 이상·장애인' : '50세 미만') + ' · ' + r.daysBand);
    setText('kpi-total', won(r.total));
    setText('kpi-total-foot', won(r.daily.dayPay) + ' × ' + r.days + '일');
    if (r.early.eligible) {
      setText('kpi-early', won(r.early.amount));
      setText('kpi-early-foot', '남은 ' + r.early.remainingDays + '일 × 50%');
    } else {
      setText('kpi-early', '대상 아님');
      setText('kpi-early-foot', r.early.reasons[0] || '요건 미충족');
    }

    /* 요약 */
    setText('rec-tag', r.year + '년 이직 · ' + (r.year === 2027 ? (r.amended ? '개정안 가정' : '현행 시행령') : '2026년 기준'));
    setText('rec-title', '1일 ' + won(r.daily.dayPay) + ' × ' + r.days + '일 = ' + won(r.total));
    var recParts = [];
    recParts.push(r.early.eligible ? '조기재취업수당 ' + won(r.early.amount) : '조기재취업수당 대상 아님');
    if (r.credit.eligible) {
      recParts.push('실업크레딧 국가 지원 월 ' + won(r.credit.supportMonthly) + ' × ' + r.credit.monthsFull + '개월 = ' + won(r.credit.supportFull));
    } else {
      recParts.push('실업크레딧 대상 아님');
    }
    setText('rec-text', recParts.join(' · '));
    setText('rec-foot', r.note2027);

    /* 계산 근거 */
    setText('bd-wage', won(input.wage3m));
    setText('bd-days', r.daily.periodDays + '일');
    setText('bd-avg', won(r.daily.avgDaily));
    setText('bd-minbase', won(r.daily.minBase));
    setText('bd-capbase', r.daily.amended ? commaDec(r.daily.capBase) + '원' : won(r.daily.capBase));
    setText('bd-pay60', won(r.daily.pay60));
    setText('bd-minday', won(r.daily.minDay));
    setText('bd-capday', won(r.daily.capDay));
    setText('bd-daypay', won(r.daily.dayPay));
    setText('bd-bound', r.daily.bound === 'min' ? '최저구직급여일액(하한)이 적용되었습니다'
      : (r.daily.bound === 'cap' ? '기초일액 상한에 걸려 상한액이 적용되었습니다' : '상·하한 사이 구간 — 기초일액의 60%를 그대로 적용합니다'));
    setText('calc-note', r.note2027);
    setText('days-mine', (r.senior ? '50세 이상·장애인' : '50세 미만') + ' · ' + r.daysBand + ' → ' + r.days + '일');
    setClass('days-under50', '');
    setClass('days-over50', '');
    if (r.senior) setClass('days-over50', 'on'); else setClass('days-under50', 'on');

    /* 조기재취업수당 */
    setText('remain-days', r.early.remainingDays + '일');
    setText('e-remain', r.early.remainingDays + '일 (소정급여일수 ' + r.days + '일의 ' + Math.round(r.early.remainingDays / r.days * 100) + '%)');
    setText('e-used', r.early.usedDays + '일');
    setText('e-amount', r.early.eligible ? won(r.early.amount) : '0원');
    setText('vs-early', r.early.eligible ? '지급 대상' : '요건 미충족');
    setClass('vs-early', 'v-status ' + (r.early.eligible ? 'pass' : 'fail'));
    setClass('verdict-early', 'verdict ' + (r.early.eligible ? 'pass' : 'fail'));
    setText('e-reason', r.early.eligible
      ? '요건 충족 — 구직급여일액 ' + won(r.daily.dayPay) + ' × 남은 ' + r.early.remainingDays + '일 × 1/2 = ' + won(r.early.amount)
      : r.early.reasons.join(' / '));
    setText('e-total-full', won(r.early.totalIfFull));
    setText('e-total-early', r.early.eligible ? won(r.early.totalIfEarly) : '대상 아님');
    if (r.early.eligible) {
      setText('e-diff', (r.early.diff < 0 ? '−' : '') + won(Math.abs(r.early.diff)));
      setText('e-diff-note', r.early.diff < 0
        ? '끝까지 받는 것보다 ' + won(Math.abs(r.early.diff)) + ' 적습니다(남은 일수의 절반을 포기하는 구조). 대신 재취업 기간만큼 취업 소득이 더해집니다.'
        : '끝까지 받는 것보다 ' + won(r.early.diff) + ' 많습니다.');
      setText('vs-compare-early', '비교 가능');
      setClass('vs-compare-early', 'v-status pass');
      setClass('verdict-compare-early', 'verdict pass');
    } else {
      setText('e-diff', '—');
      setText('e-diff-note', '조기재취업수당 요건을 충족하지 않아 비교하지 않습니다.');
      setText('vs-compare-early', '해당 없음');
      setClass('vs-compare-early', 'v-status fail');
      setClass('verdict-compare-early', 'verdict fail');
    }

    /* 실업크레딧 */
    setText('cr-recognized', won(r.credit.recognizedIncome));
    setText('cr-total', won(r.credit.totalPremium));
    setText('cr-support', won(r.credit.supportMonthly));
    setText('cr-own', won(r.credit.ownMonthly));
    setText('vs-credit', r.credit.eligible ? '지원 대상' : '대상 아님');
    setClass('vs-credit', 'v-status ' + (r.credit.eligible ? 'pass' : 'fail'));
    setClass('verdict-credit', 'verdict ' + (r.credit.eligible ? 'pass' : 'fail'));
    setText('cr-reason', r.credit.eligible
      ? '보험료율 ' + (r.credit.pensionRate * 100).toFixed(1) + '% · 국가 75%(' + won(r.credit.supportMonthly) + ') + 본인 25%(' + won(r.credit.ownMonthly) + ')'
      : r.credit.reasons.join(' / '));
    setText('cr-months-full', r.credit.monthsFull + '개월 (' + (r.credit.monthsFull * 30) + '일분)');
    setText('cr-support-full', r.credit.eligible ? won(r.credit.supportFull) : '0원');
    setText('cr-own-full', r.credit.eligible ? won(r.credit.ownFull) : '0원');
    setText('cr-months-early', r.credit.eligible ? (r.creditEarly.monthsEarly + '개월 · ' + won(r.creditEarly.supportEarly)) : '대상 아님');
    setText('vs-credit-total', r.credit.eligible ? '생애 최대 12개월' : '대상 아님');
    setClass('vs-credit-total', 'v-status ' + (r.credit.eligible ? 'pass' : 'fail'));
    setClass('verdict-credit-total', 'verdict ' + (r.credit.eligible ? 'pass' : 'fail'));
    setText('cr-total-note', r.credit.eligible
      ? '구직급여 수급일이 누적 30일이 되는 달마다 고지됩니다. 본인 부담 ' + won(r.credit.ownMonthly) + '을 납부해야 가입기간에 추가됩니다.'
      : '지원 조건을 충족하지 않아 실업크레딧을 계산하지 않았습니다.');

    /* 합산 비교 */
    setText('cb-full-pay', won(r.total));
    setText('cb-full-credit', r.credit.eligible ? won(r.credit.supportFull) : '0원');
    setText('cb-full-total', won(r.combined.full));
    setText('cb-early-pay', r.early.eligible ? won(r.early.totalIfEarly) : '—');
    setText('cb-early-credit', (r.early.eligible && r.creditEarly.eligible) ? won(r.creditEarly.supportEarly) : '0원');
    setText('cb-early-total', r.early.eligible ? won(r.combined.early) : '—');
    setText('cb-note', r.early.eligible
      ? '조기재취업 시 합계는 조기재취업수당까지 포함한 금액입니다(끝까지 받으면보다 ' + won(Math.abs(r.combined.delta)) + ' 적음 · 국가 지원금 포함). 이미 받은 구직급여 + 조기재취업수당 + 실업크레딧 국가 지원.'
      : '조기재취업수당 요건을 충족하지 않아 끝까지 수급 기준만 표시합니다.');

    /* 3개년 비교 */
    var rows = r.compare.map(function (c) {
      var b = c.bound === 'min' ? '하한' : (c.bound === 'cap' ? '상한' : '60% 구간');
      return '<tr><td>' + c.label + '<br><small>' + c.note + '</small></td>' +
        '<td class="num">' + comma(c.daily) + '원</td>' +
        '<td class="num">' + comma(c.total) + '원</td>' +
        '<td>' + b + '</td></tr>';
    });
    setHTML('cmp-body', rows.join(''));

    renderWarnings(r, input);
    show('input-error', false);
    syncUrl();
    window.__last = r;
    return r;
  }

  /* ── 요약 텍스트 ───────────────────────────────────────────────── */
  function summaryText(r) {
    var lines = [];
    lines.push('[실업급여플랜] ' + r.year + '년 이직 ' + (r.year === 2027 && r.amended ? '(개정안 시행 가정)' : '(현행 시행령)'));
    lines.push('· 나이 ' + r.age + '세 · 피보험기간 ' + r.insuredMonths + '개월 · 1일 소정근로시간 ' + r.daily.hours + '시간');
    lines.push('· 1일 평균임금: ' + won(r.daily.avgDaily) + ' → 기초일액 ' + won(r.daily.bound === 'min' ? r.daily.minBase : Math.min(r.daily.avgDaily, r.daily.capBase)));
    lines.push('· 1일 구직급여일액: ' + won(r.daily.dayPay) + ' (' + (r.daily.bound === 'min' ? '하한 ' + won(r.daily.minDay) : r.daily.bound === 'cap' ? '상한 ' + won(r.daily.capDay) : '60% 구간') + ')');
    lines.push('· 소정급여일수: ' + r.days + '일 (' + (r.senior ? '50세 이상·장애인' : '50세 미만') + ' · ' + r.daysBand + ')');
    lines.push('· 끝까지 수급: ' + won(r.total) + ' (' + won(r.daily.dayPay) + ' × ' + r.days + '일)');
    lines.push('· 조기재취업수당: ' + (r.early.eligible ? won(r.early.amount) + ' (남은 ' + r.early.remainingDays + '일 × 1/2)' : '대상 아님'));
    lines.push('· 실업크레딧: ' + (r.credit.eligible ? '인정소득 ' + won(r.credit.recognizedIncome) + ' · 국가 지원 월 ' + won(r.credit.supportMonthly) + ' × ' + r.credit.monthsFull + '개월 = ' + won(r.credit.supportFull) : '대상 아님'));
    lines.push('· 끝까지 수급 + 실업크레딧 국가 지원: ' + won(r.combined.full));
    if (r.early.eligible) lines.push('· 조기재취업 + 실업크레딧: ' + won(r.combined.early));
    lines.push('· 2027년 현행 시행령: 하한 68,480원 > 상한 68,100원 (개정안 상한 70,568원은 공포 전)');
    lines.push('· 근거: 고용보험법 시행령 제68조·제84조~제86조, 고용노동부고시 제2026-60호·제2026-71호, 국민연금법 제19조의2');
    lines.push('https://jkjh4214-art.github.io/unemployment-plan/');
    return lines.join('\n');
  }

  function copyText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select && ta.select();
      var ok = document.execCommand ? document.execCommand('copy') : false;
      document.body.removeChild(ta);
      return ok ? true : false;
    } catch (e) { return false; }
  }

  /* ── 결과 이미지 (1080×1350) ───────────────────────────────────── */
  function exportCard() {
    var r = window.__last || render();
    var canvas = document.createElement('canvas');
    if (!canvas || !canvas.getContext) return false;
    var W = 1080, H = 1350;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) return false;

    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f1f5fb');
    bg.addColorStop(1, '#e2ecf7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#1d4e89';
    ctx.fillRect(0, 0, W, 14);

    ctx.fillStyle = '#1d4e89';
    ctx.font = '700 34px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('실업급여플랜 UnemploymentPlan', 70, 110);
    ctx.fillStyle = '#64717f';
    ctx.font = '500 26px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('실업급여 · 조기재취업수당 · 실업크레딧 통합 판정', 70, 152);

    ctx.fillStyle = '#141b24';
    ctx.font = '800 56px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('1일 ' + comma(r.daily.dayPay) + '원 × ' + r.days + '일', 70, 242);

    ctx.fillStyle = '#35414f';
    ctx.font = '600 30px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText(r.year + '년 이직 · ' + (r.year === 2027 && r.amended ? '개정안 가정' : '현행 시행령') + ' · ' + r.age + '세 · 피보험 ' + r.insuredMonths + '개월', 70, 294);

    var cards = [
      ['1일 구직급여일액', won(r.daily.dayPay)],
      ['소정급여일수', r.days + '일'],
      ['끝까지 수급 총액', won(r.total)],
      ['조기재취업수당', r.early.eligible ? won(r.early.amount) : '대상 아님']
    ];
    var cw = (W - 70 * 2 - 24) / 2, ch = 150;
    cards.forEach(function (c, i) {
      var x = 70 + (i % 2) * (cw + 24);
      var y = 342 + Math.floor(i / 2) * (ch + 20);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#d3e0ef';
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, cw, ch, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64717f';
      ctx.font = '600 24px system-ui, -apple-system, "Malgun Gothic", sans-serif';
      ctx.fillText(c[0], x + 26, y + 52);
      ctx.fillStyle = '#1d4e89';
      ctx.font = '800 40px system-ui, -apple-system, "Malgun Gothic", sans-serif';
      ctx.fillText(c[1], x + 26, y + 108);
    });

    var y0 = 700;
    ctx.fillStyle = '#141b24';
    ctx.font = '700 32px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('상한·하한', 70, y0);
    ctx.fillStyle = '#35414f';
    ctx.font = '500 27px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('하한 ' + comma(r.daily.minDay) + '원 · 상한 ' + comma(r.daily.capDay) + '원 · 기초일액 ' + comma(r.daily.avgDaily) + '원', 250, y0);

    ctx.fillStyle = '#141b24';
    ctx.font = '700 32px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('실업크레딧', 70, y0 + 76);
    ctx.fillStyle = '#35414f';
    ctx.font = '500 27px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText(r.credit.eligible
      ? '국가 지원 월 ' + comma(r.credit.supportMonthly) + '원 × ' + r.credit.monthsFull + '개월 = ' + comma(r.credit.supportFull) + '원'
      : '지원 대상 아님', 250, y0 + 76);

    ctx.fillStyle = '#141b24';
    ctx.font = '700 32px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('합산 비교', 70, y0 + 152);
    ctx.fillStyle = '#35414f';
    ctx.font = '500 27px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('끝까지 ' + comma(r.combined.full) + '원' + (r.early.eligible ? ' vs 조기재취업 ' + comma(r.combined.early) + '원' : ''), 250, y0 + 152);

    ctx.fillStyle = '#1d4e89';
    ctx.font = '700 28px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText(r.daily.inverted ? '※ 2027년 하한 68,480원 > 현행 상한 68,100원 (역전)' : '※ 개정안 상한 70,568원은 입법예고(공포 전) 가정', 70, 1020);

    ctx.fillStyle = '#64717f';
    ctx.font = '500 24px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('근거: 고용보험법 제45·46·50·64조, 시행령 제68·84·85조, 고용노동부고시 제2026-60·71호', 70, 1120);
    ctx.fillText('국민연금법 제19조의2 · 실제 수급 자격·금액은 고용센터 심사·결정에 따릅니다.', 70, 1156);
    ctx.fillStyle = '#1d4e89';
    ctx.font = '700 26px system-ui, -apple-system, "Malgun Gothic", sans-serif';
    ctx.fillText('jkjh4214-art.github.io/unemployment-plan/', 70, 1270);

    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) return;
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'unemployment-plan-' + r.year + '-' + r.daily.dayPay + '.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }, 'image/png');
      } else if (canvas.toDataURL) {
        var a2 = document.createElement('a');
        a2.href = canvas.toDataURL('image/png');
        a2.download = 'unemployment-plan.png';
        document.body.appendChild(a2);
        a2.click();
        document.body.removeChild(a2);
      }
      return true;
    } catch (e) { return false; }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ── 초기화 ───────────────────────────────────────────────────── */
  function init() {
    restoreFromUrl();

    FIELDS.forEach(function (id) {
      var el = $(id);
      if (!el || !el.addEventListener) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    // 임금 빠른 예시 칩
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      var chips = document.querySelectorAll('.chip');
      for (var i = 0; i < chips.length; i++) {
        chips[i].addEventListener('click', function (ev) {
          var btn = ev && ev.currentTarget ? ev.currentTarget : this;
          var w = btn && btn.getAttribute ? btn.getAttribute('data-wage') : null;
          if (w && $('wage3m')) { $('wage3m').value = w; render(); }
        });
      }
    }

    var btnCopy = $('btn-copy');
    if (btnCopy && btnCopy.addEventListener) {
      btnCopy.addEventListener('click', function () {
        var r = window.__last || render();
        var ok = copyText(summaryText(r));
        setText('share-msg', ok === false ? '복사가 막혀 있습니다. 화면의 값을 직접 선택해 복사해 주세요.' : '요약을 복사했습니다. 카카오톡·메시지에 붙여 넣으세요.');
      });
    }
    var btnLink = $('btn-link');
    if (btnLink && btnLink.addEventListener) {
      btnLink.addEventListener('click', function () {
        var url = location.origin + location.pathname + '?' + buildQuery();
        var ok = copyText(url);
        setText('share-msg', ok === false ? '복사가 막혀 있습니다.' : '조건 링크를 복사했습니다.');
      });
    }
    var btnCard = $('btn-card');
    if (btnCard && btnCard.addEventListener) {
      btnCard.addEventListener('click', function () {
        var ok = exportCard();
        setText('share-msg', ok ? '결과 이미지를 저장했습니다(1080×1350).' : '이 브라우저에서는 이미지 저장을 지원하지 않습니다.');
      });
    }

    setText('share-msg', '결과 이미지는 1080×1350 크기로 저장됩니다. 이름·주소는 담기지 않습니다.');
    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading' && document.addEventListener) {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  // 테스트·디버그용
  if (typeof window !== 'undefined') {
    window.UnemploymentPlanApp = { render: render, summaryText: summaryText, exportCard: exportCard, readInput: readInput };
  }
})();
