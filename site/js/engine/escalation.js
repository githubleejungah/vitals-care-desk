// 넘김 상태 기계 (AC-10~17 · 24 · 27). 끝 상태는 '확인됨'과 '미확인 사건'뿐이다.
// 미확인 사건 뒤에는 아무도 다시 부르지 않는다(추가 호출 0번).
export const STAGE_ROLES = ['담당 간호사', '대체 담당 · 간호사실', '책임 간호사'];
export const UNDECIDED = '판정 대기';

// 긴급이 된 시각 u가 있으면 그 시각부터 긴급 시간표(1+2단계 동시, 2분 뒤 3단계)로
// 남은 단계를 앞당긴다. 늦추는 단계는 없다(AC-14 · 55). 처음부터 긴급이면 u = 시작 시각.
export function urgentFrom(group, rules) {
  if (group.urgentFromMin !== undefined && group.urgentFromMin !== null) return group.urgentFromMin;
  if (group.urgentFromMin === undefined && group.grade && rules.simultaneousGrades.includes(group.grade)) return group.startMin;
  return null;
}

export function stageTimes(group, rules) {
  const e = rules.escalation;
  const u = urgentFrom(group, rules);
  const s1 = group.startMin;
  let s2 = s1 + e.stage1ToStage2Min;
  let s3 = s2 + e.stage2ToStage3Min;
  if (u !== null) {
    s2 = Math.min(s2, u);
    s3 = Math.min(s3, u + e.stage1ToStage2Min);
  }
  const missedAt = s3 + e.stage3ToMissedMin;
  return { s1, s2, s3, missedAt, simultaneous: u === s1, urgentFromMin: u };
}

function stageAt(times, m) {
  if (m >= times.s3) return STAGE_ROLES.length;
  if (m >= times.s2) return 2;
  return 1;
}

// ack: { alarmId, tMin, role, decision: '조치함' | '조치 불필요' | null }
export function evaluate(group, rules, nowMin, ack) {
  const times = stageTimes(group, rules);
  const base = { group, ...times };
  if (nowMin < times.s1) return { ...base, status: 'pending' };
  const acked = ack && ack.tMin <= nowMin && ack.tMin < times.missedAt;
  if (acked) {
    return {
      ...base,
      status: 'acked',
      ackMin: ack.tMin,
      ackRole: ack.role,
      decision: ack.decision || UNDECIDED,
      confirmMin: ack.tMin - times.s1,
      stageAtAck: stageAt(times, ack.tMin),
    };
  }
  if (nowMin >= times.missedAt) {
    return {
      ...base,
      status: 'missed',
      missed: {
        groupId: group.id,
        bedId: group.bedId,
        kind: group.kind,
        stageTimes: [times.s1, times.s2, times.s3],
        roles: STAGE_ROLES.slice(),
        recordedAt: times.missedAt,
      },
    };
  }
  return { ...base, status: 'active', stage: stageAt(times, nowMin) };
}

// 1단계 시간 안에 확인되지 않았나(지표 ②). 긴급(동시)도 같은 기준을 쓴다.
export function escalatedBeyondStage1(group, rules, nowMin, ack) {
  const limit = group.startMin + rules.escalation.stage1ToStage2Min;
  if (nowMin < limit) return false;
  return !(ack && ack.tMin < limit);
}
