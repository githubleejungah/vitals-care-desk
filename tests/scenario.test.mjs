// 어려운 상황 시나리오 5개 (AC-51) + 넘김 · 기기 알람 · 판정 규칙 (AC-10~27)
import test from 'node:test';
import assert from 'node:assert/strict';
import { toMin } from '../site/js/util/time.js';
import { wardState, allGroups } from '../site/js/engine/ward.js';
import { evaluate, stageTimes } from '../site/js/engine/escalation.js';
import { computeMetrics } from '../site/js/calc/metrics.js';
import { rules, scenario } from './helpers.mjs';

const W = scenario.wardId;
const scnData = {
  days: ['2026-11-30'],
  hospitals: [{ id: 'H1', name: '가상 은하병원' }],
  wards: [{ id: W, hospitalId: 'H1', name: '7병동', beds: 20 }],
  beds: Array.from({ length: 20 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { id: `${W}-${n}`, wardId: W, label: `7-${n}`, patientLabel: `환자 A-${n}`, prescribedByDay: [true] };
  }),
  alarms: scenario.alarms,
  acks: scenario.acks,
};
const at = (hhmm) => toMin(`2026-11-30T${hhmm}`);
const g1 = (st) => st.active.concat(st.acked).find((e) => e.group.bedId === `${W}-12`);

test('시나리오 ①: 3단계 넘김 — 21:03 1단계 · 21:05 2단계 · 21:08 3단계', () => {
  assert.equal(g1(wardState(scnData, rules, W, at('21:04'), scnData.acks)).stage, 1);
  assert.equal(g1(wardState(scnData, rules, W, at('21:05'), scnData.acks)).stage, 2);
  assert.equal(g1(wardState(scnData, rules, W, at('21:08'), scnData.acks)).stage, 3);
});

test('시나리오 ②: 감시 공백 — 21:21 기기 알람만, 21:22 넘김 1단계로 올림, 21:23 확인 · 조치함', () => {
  const s21 = wardState(scnData, rules, W, at('21:21'), scnData.acks);
  assert.equal(s21.bedStatus.get(`${W}-05`), 'gap');
  assert.equal(s21.active.filter((e) => e.group.bedId === `${W}-05`).length, 0);
  const s22 = wardState(scnData, rules, W, at('21:22'), scnData.acks);
  const e22 = s22.active.find((e) => e.group.bedId === `${W}-05`);
  assert.equal(e22.stage, 1);
  assert.equal(e22.group.source, 'device');
  const s23 = wardState(scnData, rules, W, at('21:23'), scnData.acks);
  const a23 = s23.acked.find((e) => e.group.bedId === `${W}-05`);
  assert.equal(a23.decision, '조치함');
  assert.equal(a23.confirmMin, 1);
});

test('시나리오 ③: 미확인 사건 — 21:11 기록, 단계 시각 3개 · 역할 3개, 그 뒤 추가 호출 0번', () => {
  const s10 = wardState(scnData, rules, W, at('21:10'), scnData.acks);
  assert.equal(s10.missed.length, 0);
  const s11 = wardState(scnData, rules, W, at('21:11'), scnData.acks);
  assert.equal(s11.missed.length, 1);
  const m = s11.missed[0];
  assert.deepEqual(m.stageTimes, [at('21:03'), at('21:05'), at('21:08')]);
  assert.equal(m.roles.length, 3);
  const s30 = wardState(scnData, rules, W, at('21:30'), scnData.acks);
  assert.equal(s30.active.filter((e) => e.group.bedId === `${W}-12`).length, 0);
  assert.equal(s30.missed.length, 1);
});

test('시나리오 ④: 묶어 보기 — 21:07에 ×3, 넘김은 첫 알람 기준 그대로', () => {
  const st = wardState(scnData, rules, W, at('21:07'), scnData.acks);
  const e = g1(st);
  assert.equal(e.group.count, 3);
  assert.equal(e.group.alarmIds.length, 3);
  assert.equal(e.s1, at('21:03'));
  assert.equal(e.stage, 2);
});

test('시나리오 ⑤: 판정 대기 — 판정 없이 닫으면 교대 인계 목록에 1건', () => {
  const acks = scnData.acks;
  const withUndecided = scnData.acks.filter((a) => a.alarmId !== 'S05').concat({ alarmId: 'S05', t: '2026-11-30T21:26', role: 'nurse', decision: null });
  const st = wardState(scnData, rules, W, at('21:30'), withUndecided);
  assert.equal(st.undecided.length, 1);
  assert.equal(st.undecided[0].decision, '판정 대기');
  assert.equal(wardState(scnData, rules, W, at('21:30'), acks).undecided.length, 0);
});

test('긴급 등급은 1단계와 2단계에 동시에 시작한다 (AC-14)', () => {
  const g = { id: 'X', headAlarmId: 'X', bedId: `${W}-01`, kind: 'spo2', grade: '긴급', source: 'patient', startMin: at('21:00'), alarmIds: ['X'], count: 1 };
  const t = stageTimes(g, rules);
  assert.equal(t.s2, t.s1);
  assert.equal(evaluate(g, rules, at('21:00'), undefined).stage, 2);
});

test('확인하면 넘김이 멈추고 확인 역할 · 시각을 남긴다 (AC-15)', () => {
  const g = allGroups(scnData.alarms, rules).find((x) => x.bedId === `${W}-12`);
  const ev = evaluate(g, rules, at('21:30'), { alarmId: 'S01', tMin: at('21:06'), role: 'backup', decision: '조치함' });
  assert.equal(ev.status, 'acked');
  assert.equal(ev.ackRole, 'backup');
  assert.equal(ev.stageAtAck, 2);
});

test('기기 알람은 넘기지 않는다(신호 끊김 10분 전까지) (AC-19)', () => {
  const st = wardState(scnData, rules, W, at('21:15'), scnData.acks);
  assert.equal(st.active.some((e) => e.group.bedId === `${W}-05`), false);
  assert.equal(st.devices.filter((d) => d.alarm.bedId === `${W}-05`).length, 1);
});

test('시연 끝 지표: 확인 시간 중앙값 1.0분 · 시간 안 미확인 1건 · 조치 불필요 50.0% (data-model 6절)', () => {
  const m = computeMetrics(scnData, rules, [W], { fromDay: '2026-11-30', toDay: '2026-11-30' }, scnData.acks);
  assert.equal(m.confirmMedianMin, 1);
  assert.equal(m.lateCount, 1);
  assert.equal(m.notNeededPct, 50);
});
