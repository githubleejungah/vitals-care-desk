// 운영팀(지원 회사) 관제 (AC-37~40). 병원 · 병동 집계 숫자만 받는다 — 환자 정보 없음(ADR-0003).
import { esc, fmt1, badge } from './common.js';

export function render(root, ctx) {
  const { rows, ranking } = ctx.company();
  const max = Math.max(...ranking.map((r) => r.alarmsPerBedDay));
  const top = ranking[0];
  const lowUse = rows.slice().sort((a, b) => a.utilizationPct - b.utilizationPct)[0];
  const repeat = rows.reduce((s, r) => s + r.repeatDeviceBeds, 0);

  root.innerHTML = `
  <section class="ops">
    <div class="sec-head"><h2>설치 병원 알람 품질 관제 <small>7일 · 병원 3곳 · 병동 6개</small></h2>${badge('환자 정보 없음 · 집계만', 'ok')}</div>
    <div class="insights">
      <div class="insight warn"><b>알람 피로 1위</b><span>${esc(top.hospitalName)} ${esc(top.wardName)} · 병상당 하루 ${fmt1(top.alarmsPerBedDay)}건 · 미확인 사건 ${top.missedCount}건</span><em>할 일: 병원에 기준 검토 제안 · 알람 대응 교육</em></div>
      <div class="insight"><b>사용률 가장 낮음</b><span>${esc(lowUse.hospitalName)} ${esc(lowUse.wardName)} · ${fmt1(lowUse.utilizationPct)}%</span><em>할 일: 처방 흐름 점검 — 사용률이 곧 병원 수가 수입</em></div>
      <div class="insight"><b>기기 알람 반복 병상</b><span>${repeat}병상(7일 안 3번 이상)</span><em>할 일: 패치 부착 교육 · 기기 점검</em></div>
    </div>

    <div class="cols">
      <div class="card">
        <h3>알람 피로 순위 <small>병상당 하루 알람(묶기 전)</small></h3>
        <div class="bars">
          ${ranking.map((r, i) => `<div class="bar-row"><span class="bar-label">${i + 1}. ${esc(r.hospitalName)} ${esc(r.wardName)}</span><span class="bar"><i style="width:${(r.alarmsPerBedDay / max) * 100}%"></i></span><span class="bar-val">${fmt1(r.alarmsPerBedDay)}</span></div>`).join('')}
        </div>
      </div>
      <div class="card">
        <h3>병동별 집계</h3>
        <div class="tbl-wrap"><table class="tbl num">
          <thead><tr><th>병원</th><th>병동</th><th>확인 시간 중앙값(분)</th><th>1단계 시간 넘김(건)</th><th>병상당 하루 알람</th><th>조치 불필요(%)</th><th>사용률(%)</th><th>기기 반복 병상</th><th>미확인 사건</th></tr></thead>
          <tbody>${rows.map((r) => `<tr><td>${esc(r.hospitalName)}</td><td>${esc(r.wardName)}</td><td>${fmt1(r.confirmMedianMin)}</td><td>${r.lateCount}</td><td>${fmt1(r.alarmsPerBedDay)}</td><td>${fmt1(r.notNeededPct)}</td><td>${fmt1(r.utilizationPct)}</td><td>${r.repeatDeviceBeds}</td><td>${r.missedCount}</td></tr>`).join('')}</tbody>
        </table></div>
      </div>
    </div>

    <div class="card">
      <h3>누가 무엇을 보나 (권한 표)</h3>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>역할</th><th>구역</th>${ctx.roles.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${ctx.roles.roles.map((r) => `<tr class="${r.zone === '회사' ? 'company-row' : ''}"><td>${esc(r.name)}</td><td>${esc(r.zone)}</td>${r.cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="hint">알람 기준값 바꾸기: ${esc(ctx.roles.thresholdEdit)}. 원인을 더 깊이 보려면 병원에 확인을 요청합니다(이 PoC에는 요청 기능 없음).</p>
    </div>
  </section>`;
}
