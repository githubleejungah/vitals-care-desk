// 시연 막대 상태 그림 (AC-57~60, 요구 1.2판 A13)
import test from 'node:test';
import assert from 'node:assert/strict';
import { toMin } from '../site/js/util/time.js';
import { focusAlarmId, flowState, FLOW_KEYS } from '../site/js/engine/flowstate.js';
import { rules, scenario, read } from './helpers.mjs';

const stateAt = (t) => {
  const now = toMin(t);
  const id = focusAlarmId(scenario.alarms, now);
  return flowState(scenario.alarms, rules, now, scenario.acks, id);
};
const at = (hhmm) => `2026-11-30T${hhmm}`;

test('AC-57: 시연 사건 1~9마다 켜진 칸이 1개이고 엔진 결과와 맞다', () => {
  const expected = ['stage1', 'stage2', 'stage2', 'stage3', 'missed', 'gap', 'stage1', 'decided', 'decided'];
  scenario.steps.forEach((s, i) => {
    const fs = stateAt(s.t);
    assert.equal(fs.current, expected[i], `사건 ${i + 1} (${s.t})`);
    assert.equal(fs.cells.filter((c) => c.mode === 'on').length, 1, `사건 ${i + 1} 켜진 칸 수`);
  });
  assert.equal(stateAt(scenario.steps[7].t).detail.decision, '조치함');
  assert.equal(stateAt(scenario.steps[8].t).detail.decision, '조치 불필요');
});

test('AC-57: 환자 알람의 상태 그림은 7칸', () => {
  const fs = stateAt(at('21:03'));
  assert.deepEqual(fs.cells.map((c) => c.key), FLOW_KEYS);
});

test('AC-59: 지나온 칸은 past, 끝 상태 뒤 칸은 0개 켜진다', () => {
  const missed = stateAt(at('21:11'));
  const mode = Object.fromEntries(missed.cells.map((c) => [c.key, c.mode]));
  assert.deepEqual([mode.raised, mode.stage1, mode.stage2, mode.stage3], ['past', 'past', 'past', 'past']);
  assert.equal(mode.missed, 'on');
  assert.deepEqual([mode.acked, mode.decided], ['off', 'off']);
  const done = stateAt(at('21:26'));
  const m2 = Object.fromEntries(done.cells.map((c) => [c.key, c.mode]));
  assert.deepEqual([m2.stage1, m2.acked, m2.decided, m2.missed], ['past', 'past', 'on', 'off']);
});

test('AC-60: 감시 공백 기기 알람은 알람 발생 다음에 감시 공백 칸 1개, 경과는 1분 단위', () => {
  const s12 = stateAt(at('21:12'));
  assert.deepEqual(s12.cells.slice(0, 3).map((c) => c.key), ['raised', 'gap', 'stage1']);
  assert.equal(s12.cells.length, FLOW_KEYS.length + 1);
  assert.equal(s12.detail.gapMin, 0);
  assert.equal(stateAt(at('21:21')).detail.gapMin, 9);
  const s22 = stateAt(at('21:22'));
  assert.equal(s22.current, 'stage1');
  assert.equal(s22.cells.find((c) => c.key === 'gap').mode, 'past');
});

test('AC-58: 상태 그림 화면 코드는 엔진을 부르지 않고 상태 판단을 하지 않는다', () => {
  const src = read('site/js/views/flowstrip.js');
  assert.equal(/from '\.\.\/engine\//.test(src), false);
  assert.equal(/evaluate|stageTimes|groupPatientAlarms|rules\./.test(src), false);
});
