// 병동 한 곳의 지금 상태를 만든다(화면들이 같이 쓴다). DOM 없음.
import { toMin } from '../util/time.js';
import { groupPatientAlarms } from './grouping.js';
import { deviceEscalationGroups, gapStatus, isGapKind } from './device.js';
import { evaluate, UNDECIDED } from './escalation.js';

export function ackIndex(acks) {
  const m = new Map();
  for (const a of acks) {
    const tMin = a.tMin !== undefined ? a.tMin : toMin(a.t);
    m.set(a.alarmId, { ...a, tMin });
  }
  return m;
}

// idx(선택): ackIndex 결과. 확인된 묶음 뒤 알람을 새 묶음으로 나누는 데 쓴다(AC-56).
export function allGroups(alarms, rules, idx) {
  const ackMinOf = (g) => (idx && idx.has(g.headAlarmId) ? idx.get(g.headAlarmId).tMin : null);
  return groupPatientAlarms(alarms, rules, ackMinOf)
    .concat(deviceEscalationGroups(alarms, rules))
    .sort((a, b) => a.startMin - b.startMin || a.id.localeCompare(b.id));
}

// sinceMin(선택): 이 가상 시각 뒤 알람만 본다(화면은 '오늘'만).
export function wardState(data, rules, wardId, nowMin, acks, sinceMin) {
  const beds = data.beds.filter((b) => b.wardId === wardId);
  const bedIds = new Set(beds.map((b) => b.id));
  const from = sinceMin === undefined ? -Infinity : sinceMin;
  const alarms = data.alarms.filter((a) => bedIds.has(a.bedId) && toMin(a.t) <= nowMin && toMin(a.t) >= from);
  const idx = ackIndex(acks);
  const evaluated = allGroups(alarms, rules, idx).map((g) => evaluate(g, rules, nowMin, idx.get(g.headAlarmId)));
  const visible = evaluated.filter((e) => e.status !== 'pending');
  const devices = alarms
    .filter((a) => a.category === 'device')
    .map((a) => ({ alarm: a, gapKind: isGapKind(a.kind), ...gapStatus(a, rules, nowMin) }));
  const bedStatus = new Map(beds.map((b) => [b.id, 'normal']));
  for (const d of devices) {
    if (isGapKind(d.alarm.kind) && d.active) bedStatus.set(d.alarm.bedId, 'gap');
    else if (d.active && bedStatus.get(d.alarm.bedId) === 'normal') bedStatus.set(d.alarm.bedId, 'device');
  }
  for (const e of visible) {
    if (e.status === 'active' && e.group.source === 'patient') bedStatus.set(e.group.bedId, 'patient');
  }
  return {
    beds,
    bedStatus,
    active: visible.filter((e) => e.status === 'active'),
    missed: visible.filter((e) => e.status === 'missed').map((e) => e.missed),
    undecided: visible.filter((e) => e.status === 'acked' && e.decision === UNDECIDED),
    acked: visible.filter((e) => e.status === 'acked'),
    devices,
  };
}
