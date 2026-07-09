/*
 * 계산 로직 단위 테스트 (지침서 5.6) — 실행: node --test tests/
 * 기대값 출처:
 *  - 성견 체중 비율표: calculatorsfordogs.com(AKC·Waltham·Royal Canin 성장차트 종합), 18개월 지점은
 *    보간 보정용 추가값(rates.js 주석 참고)
 *  - 예방접종 주기: 멍냅지도(mungmap.co.kr), N동물의료센터(namc.co.kr), 농림축산검역본부(qia.go.kr, 광견병)
 *  - 다이어트 공식: PetMD(BCS-목표체중 %공식), PMC8093810(주당 0.5~2.0% 안전 감량속도)
 *  - 노령견 전환나이: mypetlife.co.kr(소형 7세·대형 5~6세 직접 확인), 중형·초대형은 보간값
 */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../assets/js/calc-core.js');

/* ---------- 1. 성견 예상 체중 ---------- */
test('성견체중: 중형견 3개월 2.5kg → 예상 6.6kg(±15%)', () => {
  const r = C.predictAdultWeight(2.5, 3, 'medium');
  assert.equal(r.ratioPercent, 38);
  assert.equal(r.predictedKg, 6.6);
  assert.equal(r.rangeLowKg, 5.6);
  assert.equal(r.rangeHighKg, 7.6);
});

test('성견체중: 소형견 12개월(표 정확 지점) 4.95kg → 예상 5.0kg', () => {
  const r = C.predictAdultWeight(4.95, 12, 'small');
  assert.equal(r.ratioPercent, 99);
  assert.equal(r.predictedKg, 5.0);
  assert.equal(r.rangeLowKg, 4.3);
  assert.equal(r.rangeHighKg, 5.8);
});

test('성견체중: 초대형견 1개월(표 하한) 0.9kg → 예상 10.0kg', () => {
  const r = C.predictAdultWeight(0.9, 1, 'giant');
  assert.equal(r.ratioPercent, 9);
  assert.equal(r.predictedKg, 10.0);
});

test('성견체중: 18개월 이후는 100%로 고정(대형견 20kg → 그대로 20kg)', () => {
  const r = C.predictAdultWeight(20, 24, 'large');
  assert.equal(r.ratioPercent, 100);
  assert.equal(r.predictedKg, 20.0);
  assert.equal(r.rangeLowKg, 17.0);
  assert.equal(r.rangeHighKg, 23.0);
});

test('성견체중: 생후 1개월 미만·체중 0 이하는 거부', () => {
  assert.throws(() => C.predictAdultWeight(1, 0.5, 'small'), RangeError);
  assert.throws(() => C.predictAdultWeight(0, 3, 'small'), RangeError);
  assert.throws(() => C.predictAdultWeight(1, 3, 'unknown'), RangeError);
});

/* ---------- 2. 예방접종 스케줄 ---------- */
test('예방접종: 출생일=기준일일 때 각 백신 시작일이 주령 그대로 D-day로 계산', () => {
  const list = C.vaccinationSchedule('2026-01-01', '2026-01-01');
  assert.equal(list.length, 13); // dhppl 5+booster, corona 2, kennelCough 2, rabies 1+booster, heartworm 1

  const dhppl1 = list.find((e) => e.key === 'dhppl' && e.doseNo === 1);
  assert.equal(dhppl1.ddayNum, 42); // 생후 6주
  const dhppl5 = list.find((e) => e.key === 'dhppl' && e.doseNo === 5);
  assert.equal(dhppl5.ddayNum, 98); // 생후 14주
  const dhpplBooster = list.find((e) => e.key === 'dhppl' && e.isBooster);
  assert.equal(dhpplBooster.ddayNum, 463); // 마지막 접종 + 365일

  const corona2 = list.find((e) => e.key === 'corona' && e.doseNo === 2);
  assert.equal(corona2.ddayNum, 70); // 생후 10주

  const rabies1 = list.find((e) => e.key === 'rabies' && e.doseNo === 1);
  assert.equal(rabies1.ddayNum, 84); // 생후 12주
  const rabiesBooster = list.find((e) => e.key === 'rabies' && e.isBooster);
  assert.equal(rabiesBooster.ddayNum, 449);

  const heartworm = list.find((e) => e.key === 'heartworm');
  assert.equal(heartworm.ddayNum, 84);
});

test('예방접종: 기준일이 출생일보다 나중이면 지난 접종은 음수 D-day', () => {
  const list = C.vaccinationSchedule('2026-01-01', '2026-03-01'); // 59일 경과
  const dhppl1 = list.find((e) => e.key === 'dhppl' && e.doseNo === 1);
  assert.equal(dhppl1.ddayNum, -17); // 42-59
  const dhppl3 = list.find((e) => e.key === 'dhppl' && e.doseNo === 3);
  assert.equal(dhppl3.ddayNum, 11); // 70-59
});

test('예방접종: 미래 출생일·잘못된 날짜는 거부', () => {
  assert.throws(() => C.vaccinationSchedule('2026-06-01', '2026-01-01'), RangeError);
  assert.throws(() => C.vaccinationSchedule('invalid', '2026-01-01'), RangeError);
});

/* ---------- 3. 다이어트 목표체중 ---------- */
test('다이어트: BCS 5 이하는 과체중 아님', () => {
  const r = C.dietPlan(10, 5);
  assert.equal(r.isOverweight, false);
  assert.equal(r.targetWeightKg, 10);
  assert.equal(r.weightToLoseKg, 0);
});

test('다이어트: BCS 7·12kg → 목표 10.0kg, 감량 9~34주', () => {
  const r = C.dietPlan(12, 7);
  assert.equal(r.isOverweight, true);
  assert.equal(r.targetWeightKg, 10.0);
  assert.equal(r.weightToLoseKg, 2.0);
  assert.equal(r.minWeeks, 9);
  assert.equal(r.maxWeeks, 34);
});

test('다이어트: BCS 범위·정수 검증', () => {
  assert.throws(() => C.dietPlan(10, 0), RangeError);
  assert.throws(() => C.dietPlan(10, 10), RangeError);
  assert.throws(() => C.dietPlan(10, 5.5), RangeError);
  assert.throws(() => C.dietPlan(0, 6), RangeError);
});

/* ---------- 4. 노령견 전환·검진주기 ---------- */
test('노령견: 소형견 5세는 아직 성견기(7세까지 24개월 남음)', () => {
  const r = C.seniorTransition(60, 'small');
  assert.equal(r.isSenior, false);
  assert.equal(r.monthsUntilSenior, 24);
  assert.equal(r.checkupInterval, '연 1회(12개월)');
});

test('노령견: 소형견 7.5세는 시니어 진입, 검진주기 6~12개월', () => {
  const r = C.seniorTransition(90, 'small');
  assert.equal(r.isSenior, true);
  assert.equal(r.monthsUntilSenior, 0);
  assert.equal(r.checkupInterval, '6~12개월마다 1회');
});

test('노령견: 대형견은 5.5세부터 시니어(경계값 포함)', () => {
  const r = C.seniorTransition(66, 'large');
  assert.equal(r.isSenior, true);
});

test('노령견: 잘못된 입력 거부', () => {
  assert.throws(() => C.seniorTransition(-1, 'small'), RangeError);
  assert.throws(() => C.seniorTransition(12, 'unknown'), RangeError);
});
