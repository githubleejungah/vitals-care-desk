// 지표 5개 (AC-33 · 45). 숫자는 여기서만 계산한다(공통 규칙 N-3).
// 정의는 docs/data-model.md 5절. 반올림은 화면에서만 한다(여기서는 원값).
import { toMin, MIN_PER_DAY, dayStartMin } from '../util/time.js';
import { allGroups, ackIndex } from '../engine/ward.js';
import { evaluate, escalatedBeyondStage1, UNDECIDED } from '../engine/escalation.js';

export const NOT_NEEDED = '조치 불필요';

export function median(xs) {
  if (xs.length === 0) return null;
  const s = xs.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function ratioPct(part, whole) {
  return whole === 0 ? null : (part / whole) * 100;
}

// period: { fromDay, toDay } (날짜 문자열, 둘 다 포함). wardIds: 병동 id 목록.
// asOfMin(선택): 이 가상 시각까지만 본다(화면의 '오늘'이 시계를 따라가게). 없으면 기간 끝.
export function computeMetrics(data, rules, wardIds, period, acks, asOfMin) {
  const wardSet = new Set(wardIds);
  const beds = data.beds.filter((b) => wardSet.has(b.wardId));
  const bedIds = new Set(beds.map((b) => b.id));
  const dayList = data.days.filter((d) => d >= period.fromDay && d <= period.toDay);
  const fromMin = dayStartMin(dayList[0]);
  const toMinEx = dayStartMin(dayList[dayList.length - 1]) + MIN_PER_DAY;
  const alarms = data.alarms.filter((a) => bedIds.has(a.bedId));
  const nowMin = asOfMin === undefined ? toMinEx : Math.min(asOfMin, toMinEx);
  const inPeriod = alarms.filter((a) => {
    const t = toMin(a.t);
    return t >= fromMin && t < toMinEx && t <= nowMin;
  });
  const idx = ackIndex(acks);
  // 시계 뒤 알람은 묶음을 만들 때도 보지 않는다(미래 알람이 지금 상태를 바꾸지 않게).
  const known = alarms.filter((a) => toMin(a.t) <= nowMin);
  const groups = allGroups(known, rules, idx).filter((g) => g.startMin >= fromMin && g.startMin < toMinEx && g.startMin <= nowMin);
  const confirm = [];
  let late = 0;
  let decided = 0;
  let notNeeded = 0;
  for (const g of groups) {
    const ack = idx.get(g.headAlarmId);
    const ev = evaluate(g, rules, nowMin, ack);
    if (escalatedBeyondStage1(g, rules, nowMin, ack)) late += 1;
    if (ev.status === 'acked') {
      confirm.push(ev.confirmMin);
      if (ev.decision !== UNDECIDED) {
        decided += 1;
        if (ev.decision === NOT_NEEDED) notNeeded += 1;
      }
    }
  }
  const dayIdx = dayList.map((d) => data.days.indexOf(d));
  let prescribed = 0;
  for (const b of beds) for (const i of dayIdx) if (b.prescribedByDay[i]) prescribed += 1;
  return {
    confirmMedianMin: median(confirm),
    lateCount: late,
    alarmsPerBedDay: beds.length && dayList.length ? inPeriod.length / beds.length / dayList.length : null,
    notNeededPct: ratioPct(notNeeded, decided),
    utilizationPct: ratioPct(prescribed, beds.length * dayList.length),
    counts: { groups: groups.length, acked: confirm.length, decided, notNeeded, rawAlarms: inPeriod.length, beds: beds.length, days: dayList.length, prescribed },
  };
}
