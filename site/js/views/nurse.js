// 간호사 휴대 화면 (AC-10 · 18 · 19 · 25 · 27 · 31 · 32). 담당 병상만 본다.
import { KIND, STAGE_TEXT, esc, badge, hhmmOf } from './common.js';

function mine(ctx, bedId) {
  const [from, to] = ctx.scenario.nurseBeds;
  const n = bedId.slice(-2);
  return n >= from && n <= to;
}

export function render(root, ctx) {
  const { ward, state } = ctx;
  const bedById = new Map(ward.beds.map((b) => [b.id, b]));
  const active = ward.active.filter((e) => mine(ctx, e.group.bedId));
  // 이번 근무(시연 시작) 뒤 확인한 것만 판정을 고른다. 그 전 것은 교대 인계 목록(수간호사)에 있다.
  const undecided = ward.undecided.filter((e) => mine(ctx, e.group.bedId) && e.ackMin >= ctx.shiftStart);
  const devices = ward.devices.filter((d) => d.active && mine(ctx, d.alarm.bedId) && !(d.gapKind && d.escalated));
  const recent = ward.acked.filter((e) => mine(ctx, e.group.bedId) && e.decision !== '판정 대기' && e.ackMin >= ctx.shiftStart);

  const card = (e) => {
    const b = bedById.get(e.group.bedId);
    const mins = state.clock - e.s1;
    const isDevice = e.group.source === 'device';
    return `<article class="acard ${isDevice ? 'device' : 'patient'} stage-${e.stage}">
      <header>
        <span class="bed">${esc(b.label)}</span>
        <span class="who">${esc(b.patientLabel)}</span>
        ${e.group.grade ? badge(e.group.grade, 'grade-' + e.group.grade) : badge('감시 공백', 'gap')}
      </header>
      <div class="what">${esc(KIND[e.group.kind])} · ${isDevice ? '감시 공백이 기준 시간 이상' : '기준 벗어남(가상)'}
        ${e.group.count > 1 ? `<span class="times">×${e.group.count}</span>` : ''}</div>
      <div class="meta"><span>${esc(STAGE_TEXT[e.stage])}</span><span>${mins}분 지남</span></div>
      <button class="primary" data-ack="${esc(e.group.headAlarmId)}">확인</button>
    </article>`;
  };
  const decideCard = (e) => {
    const b = bedById.get(e.group.bedId);
    return `<article class="acard decide">
      <header><span class="bed">${esc(b.label)}</span><span class="who">${esc(b.patientLabel)}</span>${badge('판정 대기', 'wait')}</header>
      <div class="what">${esc(KIND[e.group.kind])} · ${hhmmOf(e.ackMin)} 확인</div>
      <div class="decide-btns">
        <button data-decide="${esc(e.group.headAlarmId)}" data-v="조치함">조치함</button>
        <button data-decide="${esc(e.group.headAlarmId)}" data-v="조치 불필요">조치 불필요</button>
      </div>
      <p class="hint">고르지 않으면 '판정 대기'로 교대 인계 목록에 남습니다.</p>
    </article>`;
  };
  const deviceCard = (d) => {
    const b = bedById.get(d.alarm.bedId);
    return `<article class="acard device-info">
      <header><span class="bed">${esc(b.label)}</span><span class="who">${esc(b.patientLabel)}</span>${badge('기기 알람', 'device')}</header>
      <div class="what">${esc(KIND[d.alarm.kind])} · 점검 요청 1번</div>
      <div class="meta">${d.gapKind ? `<span>감시 공백 ${d.gapMin}분</span><span>기준 시간이 되면 넘김으로 올라감</span>` : '<span>다른 사람에게 넘기지 않음</span>'}</div>
    </article>`;
  };

  root.innerHTML = `
  <section class="phone-wrap">
    <div class="phone">
      <div class="phone-head">
        <div><b>나 · 담당 간호사</b><span>${esc(ctx.wardName)} ${ctx.scenario.nurseBeds[0]}~${ctx.scenario.nurseBeds[1]}번 병상</span></div>
        <div class="phone-clock">${esc(ctx.clockText)}</div>
      </div>
      <div class="phone-body">
        <h3>지금 확인할 알람 <small>${active.length}</small></h3>
        ${active.length ? active.map(card).join('') : '<p class="empty">확인할 환자 알람이 없습니다.</p>'}
        ${undecided.length ? `<h3>판정 고르기 <small>${undecided.length}</small></h3>${undecided.map(decideCard).join('')}` : ''}
        <h3>기기 알람 <small>${devices.length}</small></h3>
        ${devices.length ? devices.map(deviceCard).join('') : '<p class="empty">기기 알람이 없습니다.</p>'}
        ${recent.length ? `<h3>최근 처리</h3><ul class="done">${recent.map((e) => `<li>${esc(bedById.get(e.group.bedId).label)} ${esc(KIND[e.group.kind])} · ${hhmmOf(e.ackMin)} · <b>${esc(e.decision)}</b></li>`).join('')}</ul>` : ''}
      </div>
    </div>
    <aside class="side-note">
      <h2>간호사 휴대 화면</h2>
      <ul>
        <li>내 담당 병상 알람만 보입니다.</li>
        <li><b>2분</b> 안에 확인하지 않으면 대체 담당 · 간호사실로, <b>3분</b> 더 지나면 책임 간호사로 넘어갑니다. 그 뒤에는 더 부르지 않고 <b>미확인 사건</b>으로 남습니다.</li>
        <li>같은 알람이 5분 안에 되풀이되면 카드 1장에 <b>×횟수</b>로 묶어 보입니다(알람은 끄지 않음).</li>
        <li>판정(조치함 · 조치 불필요)은 사람이 고릅니다. 시스템은 원인 · 위험 점수를 보이지 않습니다.</li>
      </ul>
      <p class="small">시간 값은 시연 예시입니다.</p>
    </aside>
  </section>`;

  root.querySelectorAll('[data-ack]').forEach((btn) => btn.addEventListener('click', () => ctx.actions.ack(btn.dataset.ack, 'nurse')));
  root.querySelectorAll('[data-decide]').forEach((btn) => btn.addEventListener('click', () => ctx.actions.decide(btn.dataset.decide, btn.dataset.v)));
}
