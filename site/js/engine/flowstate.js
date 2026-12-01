// 시연 막대 상태 그림 (AC-57~60). 넘김 엔진(evaluate) 결과를 칸으로 옮기기만 한다.
// 새 상태 규칙은 없다. DOM 없음 — 그리기는 views/flowstrip.js.
import { toMin } from '../util/time.js';
import { allGroups, ackIndex } from './ward.js';
import { evaluate, UNDECIDED } from './escalation.js';
import { gapStatus, isGapKind } from './device.js';

export const FLOW_KEYS = ['raised', 'stage1', 'stage2', 'stage3', 'missed', 'acked', 'decided'];
const STAGE_KEYS = ['stage1', 'stage2', 'stage3'];

// 지금 사건 = 가상 시계까지 생긴 시연 알람 중 마지막 1건(같은 시각이면 id 순으로 뒤).
export function focusAlarmId(scenarioAlarms, nowMin) {
  const seen = scenarioAlarms
    .filter((a) => toMin(a.t) <= nowMin)
    .sort((a, b) => toMin(a.t) - toMin(b.t) || a.id.localeCompare(b.id));
  return seen.length ? seen[seen.length - 1].id : null;
}

// alarms: 병동(또는 병상)의 알람 기록, acks: 지금 쓰는 확인 기록.
export function flowState(alarms, rules, nowMin, acks, alarmId) {
  const alarm = alarms.find((a) => a.id === alarmId);
  if (!alarm) return null;
  const withGap = alarm.category === 'device' && isGapKind(alarm.kind);
  const keys = withGap ? ['raised', 'gap', ...FLOW_KEYS.slice(1)] : FLOW_KEYS.slice();
  const known = alarms.filter((a) => a.bedId === alarm.bedId && toMin(a.t) <= nowMin);
  const idx = ackIndex(acks);
  const group = allGroups(known, rules, idx).find((g) => g.alarmIds.includes(alarmId));
  const ev = group ? evaluate(group, rules, nowMin, idx.get(group.headAlarmId)) : null;

  const past = new Set(['raised']);
  if (withGap) past.add('gap');
  const stagesUpTo = (k) => STAGE_KEYS.slice(0, k).forEach((s) => past.add(s));
  let current;
  const detail = {};
  if (!ev || ev.status === 'pending') {
    // 기기 알람이 아직 넘김 전이면 감시 공백, 그 밖에는 막 생긴 알람
    current = withGap ? 'gap' : 'raised';
    if (withGap) detail.gapMin = gapStatus(alarm, rules, nowMin).gapMin;
  } else if (ev.status === 'active') {
    current = STAGE_KEYS[ev.stage - 1];
    stagesUpTo(ev.stage - 1);
    if (ev.simultaneous) past.add('stage1');
    detail.elapsedMin = nowMin - ev.s1;
  } else if (ev.status === 'missed') {
    current = 'missed';
    stagesUpTo(STAGE_KEYS.length);
  } else {
    stagesUpTo(ev.stageAtAck);
    if (ev.decision === UNDECIDED) {
      current = 'acked';
    } else {
      current = 'decided';
      past.add('acked');
      detail.decision = ev.decision;
    }
    detail.confirmMin = ev.confirmMin;
  }
  past.delete(current);
  return {
    alarmId,
    bedId: alarm.bedId,
    kind: alarm.kind,
    current,
    detail,
    cells: keys.map((key) => ({ key, mode: key === current ? 'on' : past.has(key) ? 'past' : 'off' })),
  };
}
