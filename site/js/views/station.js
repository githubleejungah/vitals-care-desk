// 간호사실 큰 화면 (AC-21 · 28~30). 병동 전체 병상 지도 + 넘김 중 알람 + 기기 알람.
import { KIND, STAGE_TEXT, esc, badge, hhmmOf } from './common.js';

const STATUS = { normal: '정상', patient: '환자 알람', device: '기기 알람', gap: '감시 공백' };

export function render(root, ctx) {
  const { ward, state } = ctx;
  const bedById = new Map(ward.beds.map((b) => [b.id, b]));
  const activeByBed = new Map();
  for (const e of ward.active) if (!activeByBed.has(e.group.bedId)) activeByBed.set(e.group.bedId, e);
  const gapByBed = new Map(ward.devices.filter((d) => d.gapKind && d.active).map((d) => [d.alarm.bedId, d]));
  const devices = ward.devices.filter((d) => d.active);

  const cell = (b) => {
    const st = ward.bedStatus.get(b.id);
    const e = activeByBed.get(b.id);
    const g = gapByBed.get(b.id);
    const presc = b.prescribedByDay[b.prescribedByDay.length - 1];
    return `<div class="bed-cell st-${st} ${presc ? '' : 'off'}" title="${esc(b.label)} ${esc(STATUS[st])}">
      <div class="bc-top"><b>${esc(b.label)}</b>${e ? `<span class="stage-dot s${e.stage}">${e.stage}</span>` : ''}</div>
      <div class="bc-who">${presc ? esc(b.patientLabel) : '모니터링 안 함'}</div>
      <div class="bc-state">${e ? `${esc(KIND[e.group.kind])}${e.group.count > 1 ? ` ×${e.group.count}` : ''} · ${state.clock - e.s1}분` : g ? `감시 공백 ${g.gapMin}분` : esc(STATUS[st])}</div>
    </div>`;
  };

  const row = (e) => {
    const b = bedById.get(e.group.bedId);
    return `<li class="alist-item stage-${e.stage} ${e.group.source}">
      <span class="bed">${esc(b.label)}</span>
      <span class="grow">${esc(b.patientLabel)} · ${esc(KIND[e.group.kind])}${e.group.count > 1 ? ` <b>×${e.group.count}</b>` : ''}</span>
      <span class="stage-txt">${esc(STAGE_TEXT[e.stage])}</span>
      <span class="mins">${state.clock - e.s1}분</span>
      <button data-ack="${esc(e.group.headAlarmId)}">확인</button>
    </li>`;
  };

  root.innerHTML = `
  <section class="station">
    <div class="station-map">
      <div class="sec-head"><h2>${esc(ctx.wardName)} 병상 지도</h2><span class="clock-big">${esc(ctx.clockText)}</span></div>
      <div class="legend">
        <span class="lg st-normal">정상</span><span class="lg st-patient">환자 알람</span><span class="lg st-device">기기 알람</span><span class="lg st-gap">감시 공백</span><span class="lg off">모니터링 안 함</span>
      </div>
      <div class="bed-grid">${ward.beds.map(cell).join('')}</div>
    </div>
    <div class="station-list">
      <div class="sec-head"><h2>넘김 중 알람 <small>${ward.active.length}</small></h2></div>
      ${ward.active.length ? `<ul class="alist">${ward.active.map(row).join('')}</ul>` : '<p class="empty">넘김 중인 알람이 없습니다.</p>'}
      <div class="sec-head"><h2>기기 알람 <small>${devices.length}</small></h2></div>
      ${devices.length ? `<ul class="alist">${devices.map((d) => `<li class="alist-item device-info"><span class="bed">${esc(bedById.get(d.alarm.bedId).label)}</span><span class="grow">${esc(KIND[d.alarm.kind])} · 점검 요청 1번</span><span class="mins">${d.gapKind ? `공백 ${d.gapMin}분` : hhmmOf(Math.round(Date.parse(d.alarm.t + ':00Z') / 60000))}</span></li>`).join('')}</ul>` : '<p class="empty">기기 알람이 없습니다.</p>'}
      <div class="sec-head"><h2>오늘 미확인 사건 <small>${ward.missed.length}</small></h2>${ward.missed.length > 5 ? '<small>최근 5건 · 전체는 수간호사 화면</small>' : ''}</div>
      ${ward.missed.length ? `<ul class="alist">${ward.missed.slice(-5).reverse().map((m) => `<li class="alist-item missed"><span class="bed">${esc(bedById.get(m.bedId).label)}</span><span class="grow">${esc(KIND[m.kind])}</span><span class="mins">${m.stageTimes.map(hhmmOf).join(' → ')}</span>${badge('더 부르지 않음', 'missed')}</li>`).join('')}</ul>` : '<p class="empty">없습니다.</p>'}
    </div>
  </section>`;
  root.querySelectorAll('[data-ack]').forEach((btn) => btn.addEventListener('click', () => ctx.actions.ack(btn.dataset.ack, 'station')));
}
