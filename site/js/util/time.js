// 시간 도우미. 가상 시각 문자열 "YYYY-MM-DDTHH:MM"을 분(정수)으로 바꾼다.
// 시간대는 쓰지 않는다(모든 가상 시각을 UTC로 같은 기준에서 비교).
export const MS_PER_MIN = 60000;
export const MIN_PER_DAY = 1440;

export function toMin(iso) {
  return Math.round(Date.parse(iso + ':00Z') / MS_PER_MIN);
}

export function fromMin(min) {
  return new Date(min * MS_PER_MIN).toISOString().slice(0, 16);
}

export function hhmm(min) {
  return fromMin(min).slice(11, 16);
}

export function dayStartMin(dateStr) {
  return toMin(dateStr + 'T00:00');
}
