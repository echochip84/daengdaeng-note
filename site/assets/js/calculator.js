/*
 * DOM 배선 — 계산은 전부 calc-core.js의 순수 함수에 위임한다.
 * 규격: 지침서 5.5(접근성), 5.7(계산 트리거·포맷팅·에러 타이밍·공유), 6.9(상태 디자인)
 */
'use strict';
(function () {
  const C = window.CalcCore || (typeof CalcCore !== 'undefined' ? CalcCore : null);
  const form = document.querySelector('form[data-calc]');
  if (!C || !form) return;

  const $ = (id) => document.getElementById(id);
  const setText = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  const setHtml = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };

  function debounce(fn, ms) {
    let t;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  function validateField(input) {
    const field = input.closest('.field');
    if (!field) return true;
    const err = field.querySelector('.error-text');
    const min = input.getAttribute('data-min');
    const max = input.getAttribute('data-max');
    let v = parseFloat(input.value);
    let msg = '';
    if (input.required && (input.value === '' || isNaN(v))) {
      msg = input.getAttribute('data-msg-required') || '값을 입력해 주세요';
    } else if (min !== null && v < Number(min)) {
      msg = input.getAttribute('data-msg-range') || `${Number(min).toLocaleString('ko-KR')} 이상으로 입력해 주세요`;
    } else if (max !== null && v > Number(max)) {
      msg = input.getAttribute('data-msg-range') || `${Number(max).toLocaleString('ko-KR')} 이하로 입력해 주세요`;
    }
    if (msg) {
      field.classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      if (err) err.textContent = msg;
      return false;
    }
    field.classList.remove('has-error');
    input.removeAttribute('aria-invalid');
    return true;
  }
  form.querySelectorAll('input').forEach((input) => {
    input.addEventListener('blur', () => validateField(input));
  });

  function readNum(name, fallback) {
    const input = form.elements[name];
    if (!input) return fallback;
    const v = parseFloat(input.value);
    return isNaN(v) ? fallback : v;
  }
  function readStr(name, fallback) {
    const input = form.elements[name];
    if (!input) return fallback;
    return input.value || fallback;
  }

  const resultCard = document.querySelector('.result-card');
  function markFresh() {
    if (!resultCard) return;
    resultCard.classList.remove('stale');
    const main = resultCard.querySelector('.result-main');
    if (main) { main.classList.remove('flash'); void main.offsetWidth; main.classList.add('flash'); }
  }
  function markStale() { if (resultCard) resultCard.classList.add('stale'); }

  function setWarning(msg) {
    const el = resultCard && resultCard.querySelector('.result-warning');
    if (!el) return;
    el.textContent = msg || '';
    el.style.display = msg ? 'inline-block' : 'none';
  }

  function copyText(text, btn) {
    const done = () => {
      const orig = btn.textContent;
      btn.textContent = '복사됨';
      setTimeout(() => { btn.textContent = orig; }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      ta.remove();
    }
  }
  const shareBtn = $('btn-share');
  if (shareBtn) shareBtn.addEventListener('click', () => {
    const params = new URLSearchParams();
    form.querySelectorAll('input, select').forEach((el) => {
      if (!el.name) return;
      if (el.value !== '') params.set(el.name, el.value);
    });
    copyText(location.origin + location.pathname + '?' + params.toString(), shareBtn);
  });
  const copyBtn = $('btn-copy');
  if (copyBtn) copyBtn.addEventListener('click', () => {
    const txt = resultCard ? resultCard.innerText.replace(/\n{3,}/g, '\n\n') : '';
    copyText(txt.trim(), copyBtn);
  });

  (function restore() {
    const params = new URLSearchParams(location.search);
    if ([...params.keys()].length === 0) return;
    params.forEach((val, key) => {
      const el = form.elements[key];
      if (!el) return;
      el.value = val;
    });
  })();

  const SIZE_LABEL = { small: '소형견(10kg 미만)', medium: '중형견(10~25kg)', large: '대형견(25~45kg)', giant: '초대형견(45kg 이상)' };
  const BCS_LABEL = {
    1: '1 — 매우 마름', 2: '2 — 마름', 3: '3 — 다소 마름', 4: '4 — 살짝 슬림', 5: '5 — 이상적',
    6: '6 — 살짝 통통', 7: '7 — 과체중', 8: '8 — 비만', 9: '9 — 병적 비만',
  };
  function fmtDdayBadge(n) {
    if (n < 0) return '완료(' + Math.abs(n) + '일 전)';
    if (n === 0) return '오늘';
    return 'D-' + n;
  }
  function fmtDateKR(dateStr) {
    const [y, m, d] = dateStr.split('-');
    return y + '.' + m + '.' + d;
  }

  const RENDER = {
    /* 1. 강아지 성견 예상 체중 — 자동 재계산 */
    'weight-predict': function () {
      const weight = readNum('weight', NaN);
      const age = readNum('age', NaN);
      const size = readStr('size', 'medium');
      if (!(weight > 0) || !(age >= 1)) return false;
      let r;
      try { r = C.predictAdultWeight(weight, age, size); }
      catch (e) { return false; }

      setText('r-main', r.predictedKg + 'kg');
      setText('r-context', '품종 편차(±15%)를 고려하면 ' + r.rangeLowKg + '~' + r.rangeHighKg + 'kg 범위입니다. 현재 체중은 예상 성견 체중의 약 ' + r.ratioPercent + '%입니다.');
      setText('d-current', weight + 'kg (' + age + '개월)');
      setText('d-ratio', r.ratioPercent + '%');
      setText('d-range', r.rangeLowKg + '~' + r.rangeHighKg + 'kg');
      setText('d-main', r.predictedKg + 'kg');
      setWarning(age >= 18 ? '이미 대부분의 견종이 성장을 마치는 시기라 현재 체중을 예상 성견 체중으로 표시했습니다' : '');
      return true;
    },

    /* 2. 강아지 예방접종 스케줄 — 버튼 트리거(결과가 표) */
    'vaccination': function () {
      const birth = readStr('birth', '');
      if (!birth) return false;
      const today = new Date().toISOString().slice(0, 10);
      let list;
      try { list = C.vaccinationSchedule(birth, today); }
      catch (e) { return false; }

      const upcoming = list.filter((e) => e.ddayNum >= 0);
      const next = upcoming[0];
      if (next) {
        setText('r-main', fmtDdayBadge(next.ddayNum));
        setText('r-context', '다음 접종은 ' + next.label + (next.doseNo ? ' ' + next.doseNo + '차' : '') + '(' + fmtDateKR(next.dateStr) + ')입니다.');
      } else {
        setText('r-main', '완료');
        setText('r-context', '기본 접종 일정이 모두 지났습니다. 매년 재접종(종합백신·광견병)과 매월 심장사상충 예방은 계속 챙겨주세요.');
      }

      const rows = list.map((e) => {
        const doseLabel = e.doseNo ? e.doseNo + '차' + (e.totalDoses ? '/' + e.totalDoses + '차' : '') : (e.isBooster ? '연간 재접종' : (e.isRecurringMonthly ? '시작(이후 매월)' : '-'));
        const ddayClass = e.ddayNum < 0 ? 'color:var(--text-muted)' : (e.ddayNum <= 14 ? 'color:var(--danger);font-weight:700' : '');
        return '<tr><td>' + e.label + '</td><td>' + doseLabel + '</td><td class="num">' + fmtDateKR(e.dateStr) + '</td><td class="num" style="' + ddayClass + '">' + fmtDdayBadge(e.ddayNum) + '</td></tr>';
      }).join('');
      setHtml('vaccine-rows', rows);
      return true;
    },

    /* 3. 강아지 다이어트 목표체중 — 자동 재계산 */
    'diet': function () {
      const weight = readNum('weight', NaN);
      const bcs = Math.round(readNum('bcs', NaN));
      if (!(weight > 0) || !(bcs >= 1 && bcs <= 9)) return false;
      let r;
      try { r = C.dietPlan(weight, bcs); }
      catch (e) { return false; }

      if (!r.isOverweight) {
        setText('r-main', '이상 체중 범위');
        setText('r-context', '현재 BCS ' + bcs + '점은 과체중 기준(6점 이상)에 해당하지 않습니다. 지금 체중을 유지하면 됩니다.');
        setText('d-target', weight + 'kg (현재와 동일)');
        setText('d-loss', '0kg');
        setText('d-weeks', '-');
      } else {
        setText('r-main', r.targetWeightKg + 'kg');
        setText('r-context', '현재 ' + weight + 'kg에서 ' + r.weightToLoseKg + 'kg을 감량하는 목표입니다. 안전 속도(주당 0.5~2.0%)로는 ' + r.minWeeks + '~' + r.maxWeeks + '주 정도 걸립니다.');
        setText('d-target', r.targetWeightKg + 'kg');
        setText('d-loss', r.weightToLoseKg + 'kg');
        setText('d-weeks', r.minWeeks + '~' + r.maxWeeks + '주');
      }
      return true;
    },

    /* 4. 강아지 노령견 진입시기·검진주기 — 자동 재계산 */
    'senior-checkup': function () {
      const years = readNum('ageYears', NaN);
      const monthsRem = readNum('ageMonthsRem', 0);
      const size = readStr('size', 'medium');
      if (!(years >= 0) || !(monthsRem >= 0)) return false;
      const ageMonths = years * 12 + monthsRem;
      let r;
      try { r = C.seniorTransition(ageMonths, size); }
      catch (e) { return false; }

      if (r.isSenior) {
        setText('r-main', '시니어(노령견) 시기');
        setText('r-context', SIZE_LABEL[size] + ' 기준 시니어 전환 나이(' + r.seniorAgeYears + '세 전후)를 이미 지났습니다. 건강검진은 ' + r.checkupInterval + ' 받는 것을 권장합니다.');
      } else {
        const y = Math.floor(r.monthsUntilSenior / 12);
        const m = r.monthsUntilSenior % 12;
        const untilLabel = (y > 0 ? y + '년 ' : '') + m + '개월';
        setText('r-main', untilLabel + ' 남음');
        setText('r-context', SIZE_LABEL[size] + ' 기준 시니어 전환 나이는 ' + r.seniorAgeYears + '세 전후입니다. 지금은 성견기이므로 건강검진은 ' + r.checkupInterval + '가 기준입니다.');
      }
      setText('d-current', r.ageYears + '세');
      setText('d-seniorAge', r.seniorAgeYears + '세 전후');
      setText('d-checkup', r.checkupInterval);
      return true;
    },
  };

  const type = form.dataset.calc;
  const render = RENDER[type];
  if (!render) return;

  let hasRendered = false;
  function run() {
    let ok = false;
    try { ok = render(); } catch (e) { ok = false; }
    if (ok) { hasRendered = true; markFresh(); }
    else if (hasRendered) { markStale(); }
  }

  if (form.dataset.auto === 'true') {
    const debounced = debounce(run, 300);
    form.addEventListener('input', debounced);
    form.addEventListener('change', debounced);
    run();
  } else {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;
      form.querySelectorAll('input[required]').forEach((i) => { if (!validateField(i)) valid = false; });
      if (!valid) return;
      run();
      if (resultCard && window.matchMedia('(max-width: 767px)').matches) {
        resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    // 초기 진입 시 기본값으로 한 번 미리 계산해 결과 예시를 보여준다
    run();
  }
})();
