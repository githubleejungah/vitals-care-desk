// 사업 계산 (AC-41~44). 월 수가 수입 = 설치 병상 × 사용률 × 병상당 하루 수가 × 월 일수.
// 병상당 하루 수가는 사용자 입력(가정)이다. 이 파일은 값을 정하지 않는다.
export function monthlyRevenue(beds, utilPct, feePerBedDay, rules) {
  return Math.round(beds * (utilPct / 100) * feePerBedDay * rules.business.daysPerMonth);
}

export function compareUtil(beds, utilPct, feePerBedDay, rules) {
  const b = rules.business;
  const plusRaw = utilPct + b.compareUtilPlusPp;
  const plusUtil = Math.min(plusRaw, b.maxUtilPct);
  const now = monthlyRevenue(beds, utilPct, feePerBedDay, rules);
  const plus = monthlyRevenue(beds, plusUtil, feePerBedDay, rules);
  return { utilPct, plusUtil, capped: plusRaw > b.maxUtilPct, now, plus, diff: plus - now };
}
