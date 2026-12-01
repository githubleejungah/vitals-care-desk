// 화면 공통 도우미(포맷 · 이름표). 엔진 · 원 데이터를 import하지 않는다(회사 화면도 씀).
export const KIND = {
  spo2: '산소포화도',
  heart_rate: '심박',
  temperature: '체온',
  patch_off: '패치 떨어짐',
  battery_low: '배터리 부족',
  signal_lost: '신호 끊김',
};
export const ROLE = { nurse: '담당 간호사', backup: '대체 담당', station: '간호사실', charge: '책임 간호사' };
export const STAGE_TEXT = { 1: '1단계 · 담당', 2: '2단계 · 대체 담당 + 간호사실', 3: '3단계 · 책임 간호사' };

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmt1(x) {
  return x === null || x === undefined ? '—' : (Math.round(x * 10) / 10).toFixed(1);
}

export function won(x) {
  return x === null || x === undefined ? '—' : Math.round(x).toLocaleString('ko-KR') + '원';
}

export function hhmmOf(min) {
  return new Date(min * 60000).toISOString().slice(11, 16);
}

export function badge(text, cls) {
  return `<span class="badge ${cls || ''}">${esc(text)}</span>`;
}
