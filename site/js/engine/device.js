// 기기 알람 · 감시 공백 · 반복 병상 (AC-18~22).
// 기기 알람은 점검 요청 1번만 보내고 넘기지 않는다. 감시 공백(패치 떨어짐 · 신호 끊김)이
// 규칙 표 시간에 이르면(이상) 환자 알람과 같은 넘김 1단계로 올린다(AC-20). 배터리 부족은 감시가 이어지므로 올리지 않는다.
import { toMin, MIN_PER_DAY } from '../util/time.js';

export const DEVICE_KINDS = ['patch_off', 'battery_low', 'signal_lost'];
export const GAP_KINDS = ['patch_off', 'signal_lost'];
export const isGapKind = (kind) => GAP_KINDS.includes(kind);

export function gapStatus(alarm, rules, nowMin) {
  const t = toMin(alarm.t);
  const back = alarm.resolvedAt ? toMin(alarm.resolvedAt) : null;
  const end = back !== null && back <= nowMin ? back : nowMin;
  const gapMin = Math.max(0, end - t);
  const limit = rules.device.monitoringGapMin;
  const escalated = isGapKind(alarm.kind) && nowMin - t >= limit && (back === null || back - t >= limit);
  return { gapMin, active: nowMin >= t && (back === null || back > nowMin), escalated };
}

// 넘김으로 올라간 감시 공백을 '묶음' 모양으로 만든다(escalation.js가 그대로 받음).
export function deviceEscalationGroups(alarms, rules) {
  const limit = rules.device.monitoringGapMin;
  const out = [];
  for (const a of alarms) {
    if (a.category !== 'device' || !isGapKind(a.kind)) continue;
    const t = toMin(a.t);
    const back = a.resolvedAt ? toMin(a.resolvedAt) : null;
    if (back !== null && back - t < limit) continue;
    out.push({
      id: a.id,
      headAlarmId: a.id,
      bedId: a.bedId,
      kind: a.kind,
      grade: null,
      source: 'device',
      startMin: t + limit,
      alarmIds: [a.id],
      count: 1,
    });
  }
  return out;
}

// 반복 병상: 끝 시각 기준 규칙 표 기간 안에 기기 알람이 규칙 표 횟수 이상인 병상.
export function repeatDeviceBeds(alarms, rules, endMin) {
  const from = endMin - rules.device.repeatWindowDays * MIN_PER_DAY;
  const counts = new Map();
  for (const a of alarms) {
    if (a.category !== 'device') continue;
    const t = toMin(a.t);
    if (t < from || t >= endMin) continue;
    counts.set(a.bedId, (counts.get(a.bedId) || 0) + 1);
  }
  const beds = [];
  for (const [bedId, n] of counts) if (n >= rules.device.repeatCount) beds.push(bedId);
  return beds.sort();
}
