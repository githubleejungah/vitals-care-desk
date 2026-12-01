// 시연 막대 상태 그림 (AC-57~60). engine/flowstate.js가 정한 칸을 그리기만 한다(상태 판단 0개, AC-58).
import { KIND, esc } from './common.js';

const LABEL = {
  raised: '알람 발생',
  gap: '감시 공백',
  stage1: '1단계 담당',
  stage2: '2단계 대체 · 간호사실',
  stage3: '3단계 책임',
  missed: '미확인 사건',
  acked: '확인됨',
  decided: '판정',
};

function note(fs) {
  const d = fs.detail;
  if (fs.current === 'gap') return `${d.gapMin}분`;
  if (fs.current === 'decided') return esc(d.decision);
  if (d.elapsedMin !== undefined) return `${d.elapsedMin}분째`;
  if (d.confirmMin !== undefined) return `${d.confirmMin}분 만에`;
  return '';
}

export function renderFlowStrip(fs, bedLabel) {
  if (!fs) return '';
  const cells = fs.cells.map((c) => {
    const extra = c.mode === 'on' && note(fs) ? `<small>${note(fs)}</small>` : '';
    return `<li class="flow-cell ${c.mode}" data-key="${c.key}">${LABEL[c.key]}${extra}</li>`;
  }).join('');
  return `<div class="flow-strip" aria-label="지금 사건의 넘김 상태">
    <span class="flow-what">${esc(bedLabel)} · ${esc(KIND[fs.kind])}</span>
    <ol class="flow-cells">${cells}</ol>
  </div>`;
}
