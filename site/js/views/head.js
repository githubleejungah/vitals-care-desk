// 수간호사 대시보드 (AC-33~36). 지표 5개 · 미확인 사건 · 교대 인계 · 기준 검토 요청.
import { KIND, ROLE, esc, fmt1, badge, hhmmOf } from './common.js';

let period = 'today';

const METRICS = [
  ['confirmMedianMin', '확인 시간 중앙값', '분', '알람이 넘김을 시작한 뒤 확인까지'],
  ['lateCount', '1단계 시간 넘긴 알람', '건', '담당이 2분 안에 확인하지 못한 묶음'],
  ['alarmsPerBedDay', '병상당 하루 알람', '건', '묶기 전 실제로 울린 횟수(알람 피로)'],
  ['notNeededPct', "'조치 불필요' 비율", '%', '판정된 알람 중 조치가 필요 없었던 비율'],
  ['utilizationPct', '사용률', '%', '설치 병상 중 처방되어 쓰인 병상(수가 근거)'],
];

export function render(root, ctx) {
  const m = ctx.metrics(period);
  const { ward } = ctx;
  const bedById = new Map(ward.beds.map((b) => [b.id, b]));
  const val = (k) => (k === 'lateCount' ? (m[k] ?? '—') : fmt1(m[k]));
  const handover = ward.undecided;
  const kinds = ['spo2', 'heart_rate', 'temperature', 'signal_lost'];

  root.innerHTML = `
  <section class="head">
    <div class="sec-head">
      <h2>${esc(ctx.wardName)} 지표</h2>
      <div class="seg" role="group" aria-label="기간">
        <button data-p="today" class="${period === 'today' ? 'on' : ''}">오늘(~${esc(ctx.clockText)})</button>
        <button data-p="week" class="${period === 'week' ? 'on' : ''}">7일</button>
      </div>
    </div>
    <div class="tiles">
      ${METRICS.map(([k, name, unit, desc]) => `<div class="tile"><div class="t-name">${name}</div><div class="t-val">${val(k)}<small>${unit}</small></div><div class="t-desc">${desc}</div></div>`).join('')}
    </div>
    <p class="basis">기준: ${period === 'today' ? `${esc(ctx.data.days[ctx.data.days.length - 1])} 0시 ~ ${esc(ctx.clockText)}` : `${esc(ctx.data.days[0])} ~ ${esc(ctx.data.days[ctx.data.days.length - 1])} (7일)`} · 병상 ${m.counts.beds}개 · 묶음 ${m.counts.groups}개 · 원 알람 ${m.counts.rawAlarms}건 · 판정 ${m.counts.decided}건</p>

    <div class="cols">
      <div class="card">
        <h3>미확인 사건 (오늘) <small>${ward.missed.length}</small></h3>
        <p class="hint">3단계까지 넘겼지만 확인되지 않아 더 부르지 않고 기록된 알람입니다.</p>
        ${ward.missed.length ? `<table class="tbl"><thead><tr><th>병상</th><th>종류</th><th>1단계</th><th>2단계</th><th>3단계</th><th>넘김 받은 역할</th></tr></thead><tbody>
          ${ward.missed.slice().reverse().map((x) => `<tr><td>${esc(bedById.get(x.bedId).label)}</td><td>${esc(KIND[x.kind])}</td>${x.stageTimes.map((t) => `<td>${hhmmOf(t)}</td>`).join('')}<td class="roles-cell">${x.roles.map(esc).join(' → ')}</td></tr>`).join('')}
        </tbody></table>` : '<p class="empty">없습니다.</p>'}
      </div>
      <div class="card">
        <h3>교대 인계 목록 <small>${ward.missed.length + handover.length}</small></h3>
        <ul class="handover">
          ${ward.missed.slice().reverse().map((x) => `<li>${badge('미확인 사건', 'missed')} ${esc(bedById.get(x.bedId).label)} ${esc(KIND[x.kind])} · ${hhmmOf(x.recordedAt)} 기록</li>`).join('')}
          ${handover.map((e) => `<li>${badge('판정 대기', 'wait')} ${esc(bedById.get(e.group.bedId).label)} ${esc(KIND[e.group.kind])} · ${hhmmOf(e.ackMin)} ${esc(ROLE[e.ackRole] || '')} 확인</li>`).join('')}
        </ul>
        ${ward.missed.length + handover.length ? '' : '<p class="empty">인계할 것이 없습니다.</p>'}
      </div>
    </div>

    <div class="card review">
      <h3>기준 검토 요청</h3>
      <p class="hint">알람 기준값은 의사 지시로 병원 안에서 바뀝니다. 이 화면은 검토를 <b>요청</b>만 하고 값을 바꾸지 않습니다.</p>
      <form id="review-form">
        <label>알람 종류 <select name="kind">${kinds.map((k) => `<option value="${k}">${esc(KIND[k])}</option>`).join('')}</select></label>
        <fieldset><legend>근거 지표(1개 이상)</legend>
          ${METRICS.map(([k, name]) => `<label class="chk"><input type="checkbox" name="basis" value="${k}"> ${name}</label>`).join('')}
        </fieldset>
        <button type="submit" class="primary" disabled>검토 요청 보내기</button>
      </form>
      ${ctx.state.reviews.length ? `<ul class="reviews">${ctx.state.reviews.map((r) => `<li>${hhmmOf(r.atMin)} · ${esc(ctx.wardName)} · ${esc(KIND[r.kind])} · 근거: ${r.basis.map((b) => esc(METRICS.find((x) => x[0] === b)[1])).join(', ')} ${badge('요청 기록됨 · 기준값은 그대로', 'ok')}</li>`).join('')}</ul>` : ''}
    </div>
  </section>`;

  root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { period = b.dataset.p; render(root, ctx); }));
  const form = root.querySelector('#review-form');
  const submit = form.querySelector('button[type=submit]');
  form.addEventListener('change', () => { submit.disabled = form.querySelectorAll('input[name=basis]:checked').length === 0; });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const basis = [...form.querySelectorAll('input[name=basis]:checked')].map((i) => i.value);
    if (!basis.length) return;
    ctx.actions.review({ wardId: ctx.scenario.wardId, kind: form.kind.value, basis });
  });
}
