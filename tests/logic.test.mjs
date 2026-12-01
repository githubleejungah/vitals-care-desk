// 1.1판 논리 점검으로 고친 규칙 (요구 A11): AC-20 · 55 · 56, 끝난 묶음에는 묶지 않음(AC-23)
import test from 'node:test';
import assert from 'node:assert/strict';
import { toMin } from '../site/js/util/time.js';
import { wardState, allGroups, ackIndex } from '../site/js/engine/ward.js';
import { stageTimes, evaluate } from '../site/js/engine/escalation.js';
import { rules } from './helpers.mjs';

const W = 'T1-W1';
const at = (hhmm) => toMin(`2026-11-30T${hhmm}`);
const beds = Array.from({ length: 3 }, (_, i) => ({ id: `${W}-0${i + 1}`, wardId: W, label: `1-0${i + 1}`, patientLabel: `환자 Z-0${i + 1}`, prescribedByDay: [true] }));
const alarm = (id, hhmm, extra) => ({ id, bedId: `${W}-01`, t: `2026-11-30T${hhmm}`, category: 'patient', kind: 'spo2', grade: '보통', resolvedAt: null, ...extra });
const dev = (id, hhmm, kind) => ({ id, bedId: `${W}-02`, t: `2026-11-30T${hhmm}`, category: 'device', kind, grade: null, resolvedAt: null });
const make = (alarms) => ({ days: ['2026-11-30'], wards: [{ id: W }], beds, alarms });

test('AC-55: 묶음에 긴급이 들어오면 등급을 올리고 남은 단계를 앞당긴다', () => {
  const groups = allGroups([alarm('P1', '21:00'), alarm('P2', '21:01', { grade: '긴급' })], rules);
  assert.equal(groups.length, 1);
  const g = groups[0];
  assert.equal(g.grade, '긴급');
  assert.equal(g.count, 2);
  const t = stageTimes(g, rules);
  assert.equal(t.s1, at('21:00'));
  assert.equal(t.s2, at('21:01')); // 원래 21:02 → 오른 시각으로 앞당김
  assert.equal(t.s3, at('21:03')); // 원래 21:05 → 오른 시각 + 2분
  assert.equal(evaluate(g, rules, at('21:01'), undefined).stage, 2);
});

test('AC-55: 등급이 올라도 늦어지는 단계는 0개다', () => {
  const base = stageTimes(allGroups([alarm('P1', '21:00', { grade: '높음' })], rules)[0], rules);
  const late = stageTimes(allGroups([alarm('P1', '21:00', { grade: '높음' }), alarm('P2', '21:04', { grade: '긴급' })], rules)[0], rules);
  assert.ok(late.s2 <= base.s2 && late.s3 <= base.s3 && late.missedAt <= base.missedAt);
  const mid = allGroups([alarm('P1', '21:00'), alarm('P2', '21:01', { grade: '높음' })], rules)[0];
  assert.equal(mid.grade, '높음');
  assert.deepEqual(stageTimes(mid, rules), base); // 긴급이 아니면 시간표는 그대로
});

test('AC-56: 확인된 묶음 뒤 같은 알람은 새 묶음으로 1단계부터', () => {
  const alarms = [alarm('P1', '21:00'), alarm('P2', '21:03')];
  assert.equal(allGroups(alarms, rules).length, 1); // 확인 없으면 묶음 1개 ×2
  const acks = [{ alarmId: 'P1', t: '2026-11-30T21:01', role: 'nurse', decision: '조치 불필요' }];
  const groups = allGroups(alarms, rules, ackIndex(acks));
  assert.equal(groups.length, 2);
  const st = wardState(make(alarms), rules, W, at('21:03'), acks);
  const again = st.active.find((e) => e.group.headAlarmId === 'P2');
  assert.equal(again.stage, 1);
  assert.equal(st.acked.length, 1);
});

test('AC-23: 미확인 사건이 된 묶음에는 묶지 않는다(묶음 창이 길어도)', () => {
  const wide = { ...rules, grouping: { windowMin: 20 } };
  const groups = allGroups([alarm('P1', '21:00'), alarm('P2', '21:09')], wide);
  assert.equal(stageTimes(groups[0], wide).missedAt, at('21:08'));
  assert.equal(groups.length, 2);
});

test('AC-20: 패치 떨어짐도 감시 공백 — 10분이 되면 넘김 1단계로 올린다', () => {
  const d = make([dev('D1', '21:00', 'patch_off')]);
  const s9 = wardState(d, rules, W, at('21:09'), []);
  assert.equal(s9.bedStatus.get(`${W}-02`), 'gap');
  assert.equal(s9.active.length, 0);
  const s10 = wardState(d, rules, W, at('21:10'), []);
  assert.equal(s10.active.length, 1);
  assert.equal(s10.active[0].stage, 1);
  assert.equal(s10.active[0].group.source, 'device');
});

test('AC-20: 배터리 부족은 감시가 이어지므로 넘김으로 0번 올린다', () => {
  const d = make([dev('D1', '21:00', 'battery_low')]);
  const st = wardState(d, rules, W, at('21:40'), []);
  assert.equal(st.active.length, 0);
  assert.equal(st.bedStatus.get(`${W}-02`), 'device');
  assert.equal(st.devices[0].escalated, false);
});
