/* 기준값 — 분기마다 이 파일만 갱신 (계산 로직은 calc-core.js) */
const RATES = {
  updatedAt: "2026-07-10",

  // 강아지 성견 예상 체중: 나이(개월)별 성견 체중 대비 비율(%)
  // 출처: calculatorsfordogs.com(AKC·Waltham·Royal Canin 성장차트 종합), lbs 카테고리를 kg 카테고리로 근사 매핑
  // 각 카테고리는 ±10~15% 품종 편차가 있음(출처 명시)
  // 18개월 지점(100%)은 원출처 표에는 없으나, 대형견 성장 완료 시점이 통상 18개월 전후라는
  // 여러 자료(inchcalculator.com 등)의 공통 서술을 반영해 보간용으로 추가한 값 — 12개월 이후 구간의
  // 급격한 정체를 막기 위한 보정.
  weightRatio: {
    months: [1, 2, 3, 6, 12, 18],
    small:  [17, 29, 48, 78, 99, 100],   // 성견 10kg 미만
    medium: [14, 22, 38, 65, 95, 100],   // 성견 10~25kg
    large:  [11, 18, 30, 55, 88, 100],   // 성견 25~45kg
    giant:  [9, 14, 23, 45, 78, 100]     // 성견 45kg 이상
  },
  weightVarianceRatio: 0.15, // ±15% 품종 편차

  // 강아지 예방접종 스케줄: 생후 몇 주에 시작하는지(주 단위), 병원마다 1~2주 편차 있음
  // 출처: 멍냅지도(mungmap.co.kr), N동물의료센터(namc.co.kr), 농림축산검역본부(qia.go.kr, 광견병)
  vaccination: {
    dhppl: { label: "종합백신(DHPPL)", startWeek: 6, intervalWeek: 2, doses: 5, boosterYear: true },
    corona: { label: "코로나장염", startWeek: 8, intervalWeek: 2, doses: 2, boosterYear: false },
    kennelCough: { label: "켄넬코프(기관지염)", startWeek: 10, intervalWeek: 2, doses: 2, boosterYear: false },
    rabies: { label: "광견병(법정 의무)", startWeek: 12, intervalWeek: 0, doses: 1, boosterYear: true },
    heartworm: { label: "심장사상충 예방", startWeek: 12 } // 이후 매월 1회 지속
  },

  // 다이어트: BCS(1~9) 기준 목표체중 역산 + 안전 감량속도
  // 출처: PetMD(BCS-목표체중 공식), PMC8093810(주당 0.5~2.0% 권장 감량속도)
  diet: {
    idealBcs: 5,
    percentPerBcsPoint: 10, // BCS 1점당 약 10%
    minWeeklyLossRate: 0.005, // 주당 0.5%(느린 케이스 = 상한 주수)
    maxWeeklyLossRate: 0.02   // 주당 2.0%(빠른 케이스 = 하한 주수)
  },

  // 노령견 전환 나이(세) — 참고용 중앙값. AAHA는 "예상 수명의 마지막 25%"로만 정의하고 고정 나이표를 공식 제공하지 않음(원문 확인).
  // 아래 수치는 국내 수의학 자료(mypetlife.co.kr, 소형 7세·대형 5~6세 직접 확인)를 기준으로 중형·초대형은 그 사이·바깥으로 보간한 참고값.
  seniorAge: {
    small: 7,     // 10kg 미만
    medium: 6.5,  // 10~25kg
    large: 5.5,   // 25~45kg
    giant: 5      // 45kg 이상
  },
  checkupInterval: {
    adult: "연 1회(12개월)",
    senior: "6~12개월마다 1회" // AAHA 2019 가이드라인 Table 4, "Every 6-12 mo" 확인
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RATES };
}
