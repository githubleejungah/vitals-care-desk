// 묶어 보기 (AC-23 · 24 · 55 · 56). 같은 병상 · 같은 종류 환자 알람이 규칙 표 시간 안에
// 되풀이되면 묶음 1개로 만든다. 원 알람 기록은 지우지 않는다(묶음에 id만 모음).
// - 끝난 묶음(확인됨 · 미확인 사건)에는 넣지 않는다 → 새 묶음(AC-56).
// - 뒤 알람 등급이 더 높으면 묶음 등급을 올리고, 긴급이 된 시각을 남긴다(AC-55).
import { toMin } from '../util/time.js';
import { stageTimes } from './escalation.js';

// ackMinOf(group): 그 묶음의 확인 시각(분) 또는 null. 없으면 확인 기록이 없는 것으로 본다.
export function groupPatientAlarms(alarms, rules, ackMinOf = () => null) {
  const windowMin = rules.grouping.windowMin;
  const rank = (grade) => rules.grades.indexOf(grade); // 작을수록 높은 등급
  const isUrgent = (grade) => rules.simultaneousGrades.includes(grade);
  const ended = (g, t) => {
    const ackMin = ackMinOf(g);
    if (ackMin !== null && ackMin !== undefined && ackMin <= t) return true;
    return t >= stageTimes(g, rules).missedAt;
  };
  const sorted = alarms
    .filter((a) => a.category === 'patient')
    .slice()
    .sort((a, b) => toMin(a.t) - toMin(b.t) || a.id.localeCompare(b.id));
  const open = new Map();
  const groups = [];
  for (const a of sorted) {
    const key = a.bedId + '|' + a.kind;
    const t = toMin(a.t);
    const g = open.get(key);
    if (g && t - g.startMin < windowMin && !ended(g, t)) {
      g.alarmIds.push(a.id);
      g.count += 1;
      const r = rank(a.grade);
      if (r >= 0 && r < rank(g.grade)) {
        g.grade = a.grade;
        if (isUrgent(a.grade) && g.urgentFromMin === null) g.urgentFromMin = t;
      }
      continue;
    }
    const ng = {
      id: a.id,
      headAlarmId: a.id,
      bedId: a.bedId,
      kind: a.kind,
      grade: a.grade,
      urgentFromMin: isUrgent(a.grade) ? t : null,
      source: 'patient',
      startMin: t,
      alarmIds: [a.id],
      count: 1,
    };
    open.set(key, ng);
    groups.push(ng);
  }
  return groups;
}
