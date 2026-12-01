// 화면 고르기 · 가상 시계 · 시연 재생 · 메모리 상태(확인 · 판정 · 기준 검토 요청).
// 숫자 계산은 calc/, 규칙 판단은 engine/에 맡긴다.
import { toMin, hhmm, dayStartMin } from './util/time.js';
import { wardState } from './engine/ward.js';
import { computeMetrics } from './calc/metrics.js';
import { opsRows, fatigueRanking, fleetSummary } from './calc/aggregate.js';
import * as nurseView from './views/nurse.js';
import * as stationView from './views/station.js';
import * as headView from './views/head.js';
import * as opsView from './views/ops.js';
import * as calcView from './views/calc.js';
import * as demoView from './views/demo.js';
import { focusAlarmId, flowState } from './engine/flowstate.js';
import { renderFlowStrip } from './views/flowstrip.js';

const load = (p) => fetch(p).then((r) => r.json());
const [rules, roles, data, scenario] = await Promise.all([
  load('config/rules.json'),
  load('config/roles.json'),
  load('data/ward-data.json'),
  load('data/scenario.json'),
]);

const START = toMin(scenario.startAt);
const END = toMin(scenario.endAt);
const WARD = scenario.wardId;
const state = { clock: END, manualAcks: [], reviews: [], demo: { playing: false, step: 0, timer: null } };

const ZONES = {
  demo: ['안내', ''],
  nurse: ['병원 안 화면', '환자 표시 · 생체신호 알람을 담당 병상만 봅니다'],
  station: ['병원 안 화면', '병동 전체 병상을 봅니다'],
  head: ['병원 안 화면', '병동 지표 · 미확인 사건 · 기준 검토 요청'],
  ops: ['지원 회사 화면', '환자 정보 없음 — 병원 · 병동 집계 숫자만 받습니다'],
  calc: ['지원 회사 화면', '환자 정보 없음 — 설치 병상 · 사용률 · 가정 수가로만 계산합니다'],
};
const VIEWS = { nurse: nurseView, station: stationView, head: headView, ops: opsView, calc: calcView, demo: demoView };

function acksNow() {
  const manual = new Map(state.manualAcks.map((a) => [a.alarmId, a]));
  return data.acks.filter((a) => !manual.has(a.alarmId)).concat(state.manualAcks);
}

const actions = {
  ack(alarmId, role) {
    if (state.manualAcks.some((a) => a.alarmId === alarmId)) return;
    state.manualAcks.push({ alarmId, tMin: state.clock, t: null, role, decision: null });
    render();
  },
  decide(alarmId, decision) {
    let a = state.manualAcks.find((x) => x.alarmId === alarmId);
    if (!a) {
      const d = data.acks.find((x) => x.alarmId === alarmId);
      if (!d) return;
      a = { ...d, tMin: toMin(d.t) };
      state.manualAcks.push(a);
    }
    a.decision = decision;
    render();
  },
  review(req) {
    state.reviews.push({ ...req, atMin: state.clock });
    render();
  },
  demoPlay() { startDemo(); },
  demoPause() { stopTimer(); state.demo.playing = false; render(); },
  demoStep() { stopTimer(); state.demo.playing = false; advance(); },
  demoReset() { resetDemo(); },
  demoClose() { stopTimer(); state.demo = { playing: false, step: 0, timer: null }; render(); },
};

function ctx() {
  const acks = acksNow();
  const last = data.days[data.days.length - 1];
  const ward = wardState(data, rules, WARD, state.clock, acks, dayStartMin(last));
  return {
    rules, roles, scenario, data, state, actions, ward, acks,
    clockText: hhmm(state.clock),
    shiftStart: START,
    wardName: data.wards.find((w) => w.id === WARD).name,
    hospitalName: data.hospitals.find((h) => h.id === data.wards.find((w) => w.id === WARD).hospitalId).name,
    metrics: (period) => period === 'today'
      ? computeMetrics(data, rules, [WARD], { fromDay: last, toDay: last }, acks, state.clock)
      : computeMetrics(data, rules, [WARD], { fromDay: data.days[0], toDay: last }, acks, state.clock),
    // 회사 화면에는 집계 결과만 넘긴다(환자 정보 없음, ADR-0003)
    company: () => {
      const rows = opsRows(data, rules, acks);
      return { rows, ranking: fatigueRanking(rows), fleet: fleetSummary(data, rules, acks) };
    },
  };
}

function current() {
  const h = location.hash.replace('#', '');
  return VIEWS[h] ? h : 'demo';
}

function render() {
  const screen = current();
  document.querySelectorAll('.roles a').forEach((a) => a.classList.toggle('on', a.dataset.screen === screen));
  const [zone, note] = ZONES[screen];
  const strip = document.getElementById('zone-strip');
  strip.className = 'zone-strip ' + (zone.startsWith('지원 회사') ? 'company' : zone === '안내' ? 'guide' : 'hospital');
  strip.innerHTML = zone === '안내' ? '' : `<strong>${zone}</strong><span>${note}</span>`;
  const range = document.getElementById('clock-range');
  range.value = String(state.clock - START);
  document.getElementById('clock-out').textContent = hhmm(state.clock);
  document.getElementById('clock').classList.toggle('dim', screen === 'ops' || screen === 'calc');
  const main = document.getElementById('screen');
  main.dataset.screen = screen;
  VIEWS[screen].render(main, ctx());
  renderDemoBar();
}

// ── 시연 재생 (AC-49 · 50): 사건마다 규칙 표 시간(2초 이상) 머물고 해당 화면으로 옮긴다. 끝나면 결과 화면, 자동 반복 없음.
function stopTimer() {
  if (state.demo.timer) clearTimeout(state.demo.timer);
  state.demo.timer = null;
}
function resetDemo() {
  stopTimer();
  state.demo = { playing: false, step: 0, timer: null };
  state.manualAcks = [];
  state.reviews = [];
  state.clock = START;
  location.hash = '#station';
  render();
}
function advance() {
  const steps = scenario.steps;
  // 사건 9 뒤 결과 화면 2개(수간호사 지표 → 운영팀 집계)를 차례로 보이고 끝(자동 반복 0번, flows.md 6절).
  if (state.demo.step >= steps.length) {
    const first = state.demo.step === steps.length;
    state.demo.step = first ? steps.length + 1 : steps.length + 2;
    state.demo.playing = state.demo.playing && first;
    state.clock = END;
    location.hash = first ? '#head' : '#ops';
    render();
    if (state.demo.playing) state.demo.timer = setTimeout(advance, rules.ui.demoStepMs);
    return;
  }
  const s = steps[state.demo.step];
  state.demo.step += 1;
  state.clock = toMin(s.t);
  if (location.hash !== '#' + s.screen) location.hash = '#' + s.screen;
  else render();
  if (state.demo.playing) state.demo.timer = setTimeout(advance, rules.ui.demoStepMs);
}
function startDemo() {
  stopTimer();
  if (state.demo.step === 0 || state.demo.step > scenario.steps.length) {
    state.manualAcks = [];
    state.reviews = [];
    state.demo.step = 0;
  }
  state.demo.playing = true;
  advance();
}
// 시연 막대 상태 그림(AC-57~60): 지금 사건의 묶음 상태를 엔진이 정하고, 여기서는 그리기만 맡긴다.
function flowStripHtml() {
  const id = focusAlarmId(scenario.alarms, state.clock);
  if (!id) return '';
  const fs = flowState(data.alarms, rules, state.clock, acksNow(), id);
  if (!fs) return '';
  return renderFlowStrip(fs, data.beds.find((b) => b.id === fs.bedId).label);
}
function renderDemoBar() {
  const bar = document.getElementById('demo-bar');
  const steps = scenario.steps;
  const n = state.demo.step;
  if (n === 0) { bar.hidden = true; return; }
  bar.hidden = false;
  const done = n > steps.length;
  const s = done ? null : steps[n - 1];
  bar.innerHTML = `
    <div class="demo-progress">${steps.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
    <div class="demo-text"><b>${done ? '시연 끝' : `시연 ${n}/${steps.length} · ${hhmm(toMin(s.t))}`}</b> ${done ? '결과: 수간호사 지표 → 운영팀 집계에서 확인하세요.' : s.text}</div>
    ${done ? '' : flowStripHtml()}
    <div class="demo-btns">
      ${state.demo.playing ? '<button data-act="pause">멈춤</button>' : done ? '' : '<button data-act="play">계속 재생</button>'}
      ${done ? '' : '<button data-act="step">한 사건씩</button>'}
      <button data-act="reset">처음부터</button>
      ${done ? '<a class="btn-link" href="#ops">운영팀 집계 보기</a><button data-act="close">닫기</button>' : ''}
    </div>`;
  bar.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    ({ pause: actions.demoPause, play: actions.demoPlay, step: actions.demoStep, reset: actions.demoReset, close: actions.demoClose })[b.dataset.act]();
  }));
}

document.getElementById('clock-range').max = String(END - START);
document.getElementById('clock-range').addEventListener('input', (e) => {
  stopTimer();
  state.demo.playing = false;
  state.clock = START + Number(e.target.value);
  render();
});
window.addEventListener('hashchange', render);
render();
