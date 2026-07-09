/*
 * 계산 로직 — DOM과 분리된 순수 함수(지침서 5.6).
 * 브라우저에서는 rates.js가 먼저 로드되어 전역 RATES를 제공하고,
 * Node 테스트에서는 require로 불러온다.
 */
'use strict';

const R = (typeof RATES !== 'undefined') ? RATES : require('./rates.js').RATES;

const SIZE_CATEGORIES = ['small', 'medium', 'large', 'giant'];

function assertSize(sizeCategory) {
  if (!SIZE_CATEGORIES.includes(sizeCategory)) {
    throw new RangeError('sizeCategory must be one of small/medium/large/giant');
  }
}

/** 두 배열 xs(오름차순)/ys 사이에서 x를 선형보간. 범위 밖이면 양끝값으로 고정 */
function interpolate(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  for (let i = 0; i < xs.length - 1; i++) {
    if (x >= xs[i] && x <= xs[i + 1]) {
      const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
      return ys[i] + t * (ys[i + 1] - ys[i]);
    }
  }
  return ys[ys.length - 1];
}

function round1(v) { return Math.round(v * 10) / 10; }

/* ---------- 1. 강아지 성견 예상 체중 ---------- */
function predictAdultWeight(currentWeightKg, ageMonths, sizeCategory) {
  if (!(currentWeightKg > 0)) throw new RangeError('currentWeightKg must be > 0');
  if (!(ageMonths >= 1)) throw new RangeError('ageMonths must be >= 1 (생후 1개월 미만은 예측 정확도가 낮음)');
  assertSize(sizeCategory);

  const table = R.weightRatio;
  const ratioPercent = interpolate(table.months, table[sizeCategory], ageMonths);
  const predictedKg = currentWeightKg / (ratioPercent / 100);
  const variance = R.weightVarianceRatio;

  return {
    ratioPercent: Math.round(ratioPercent * 10) / 10,
    predictedKg: round1(predictedKg),
    rangeLowKg: round1(predictedKg * (1 - variance)),
    rangeHighKg: round1(predictedKg * (1 + variance)),
  };
}

/* ---------- 2. 강아지 예방접종 스케줄 ---------- */
function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function vaccinationSchedule(birthDateStr, todayStr) {
  const birth = new Date(birthDateStr + 'T00:00:00');
  const today = new Date(todayStr + 'T00:00:00');
  if (Number.isNaN(birth.getTime())) throw new RangeError('invalid birthDateStr');
  if (Number.isNaN(today.getTime())) throw new RangeError('invalid todayStr');
  if (birth.getTime() > today.getTime()) throw new RangeError('birthDateStr must not be in the future');

  const entries = [];
  const v = R.vaccination;

  for (const key of ['dhppl', 'corona', 'kennelCough', 'rabies']) {
    const item = v[key];
    let lastDoseDate = null;
    for (let i = 0; i < item.doses; i++) {
      const date = addDays(birth, (item.startWeek + i * item.intervalWeek) * 7);
      lastDoseDate = date;
      entries.push({
        key, label: item.label, doseNo: i + 1, totalDoses: item.doses, date,
      });
    }
    if (item.boosterYear && lastDoseDate) {
      entries.push({
        key, label: item.label + ' 연간 재접종', doseNo: null, totalDoses: null,
        date: addDays(lastDoseDate, 365), isBooster: true,
      });
    }
  }

  entries.push({
    key: 'heartworm', label: v.heartworm.label, doseNo: 1, totalDoses: null,
    date: addDays(birth, v.heartworm.startWeek * 7), isRecurringMonthly: true,
  });

  entries.sort((a, b) => a.date - b.date);

  return entries.map((e) => {
    const ddayNum = Math.round((e.date.getTime() - today.getTime()) / 86400000);
    return { ...e, dateStr: e.date.toISOString().slice(0, 10), ddayNum };
  });
}

/* ---------- 3. 강아지 다이어트 목표체중·감량기간 ---------- */
function dietPlan(currentWeightKg, bcs) {
  if (!(currentWeightKg > 0)) throw new RangeError('currentWeightKg must be > 0');
  if (!Number.isInteger(bcs) || bcs < 1 || bcs > 9) throw new RangeError('bcs must be an integer 1..9');

  const d = R.diet;
  if (bcs <= d.idealBcs) {
    return { isOverweight: false, targetWeightKg: currentWeightKg, weightToLoseKg: 0, minWeeks: 0, maxWeeks: 0 };
  }

  const targetWeightKg = (currentWeightKg * 100) / (100 + (bcs - d.idealBcs) * d.percentPerBcsPoint);
  const weightToLoseKg = currentWeightKg - targetWeightKg;
  const minWeeks = Math.ceil(weightToLoseKg / (currentWeightKg * d.maxWeeklyLossRate));
  const maxWeeks = Math.ceil(weightToLoseKg / (currentWeightKg * d.minWeeklyLossRate));

  return {
    isOverweight: true,
    targetWeightKg: round1(targetWeightKg),
    weightToLoseKg: round1(weightToLoseKg),
    minWeeks, maxWeeks,
  };
}

/* ---------- 4. 강아지 노령견 진입시기·검진주기 ---------- */
function seniorTransition(ageMonths, sizeCategory) {
  if (!(ageMonths >= 0)) throw new RangeError('ageMonths must be >= 0');
  assertSize(sizeCategory);

  const seniorAgeYears = R.seniorAge[sizeCategory];
  const ageYears = ageMonths / 12;
  const isSenior = ageYears >= seniorAgeYears;
  const monthsUntilSenior = isSenior ? 0 : Math.ceil(seniorAgeYears * 12 - ageMonths);

  return {
    seniorAgeYears,
    ageYears: Math.round(ageYears * 10) / 10,
    isSenior,
    monthsUntilSenior,
    checkupInterval: isSenior ? R.checkupInterval.senior : R.checkupInterval.adult,
  };
}

const CalcCore = {
  predictAdultWeight, vaccinationSchedule, dietPlan, seniorTransition, interpolate,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CalcCore;
}
