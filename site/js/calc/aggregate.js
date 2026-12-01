// 운영팀(지원 회사) 화면용 집계 (AC-37~39). 환자 표시 · 병상 번호 · 생체신호를 넣지 않는다.
// 결과 객체에는 병원 · 병동 이름과 숫자만 있다.
import { computeMetrics } from './metrics.js';
import { repeatDeviceBeds } from '../engine/device.js';
import { allGroups, ackIndex } from '../engine/ward.js';
import { evaluate } from '../engine/escalation.js';
import { dayStartMin, MIN_PER_DAY } from '../util/time.js';

export function opsRows(data, rules, acks) {
  const period = { fromDay: data.days[0], toDay: data.days[data.days.length - 1] };
  const endMin = dayStartMin(period.toDay) + MIN_PER_DAY;
  const idx = ackIndex(acks);
  return data.wards.map((w) => {
    const hospital = data.hospitals.find((h) => h.id === w.hospitalId);
    const bedIds = new Set(data.beds.filter((b) => b.wardId === w.id).map((b) => b.id));
    const alarms = data.alarms.filter((a) => bedIds.has(a.bedId));
    const missedCount = allGroups(alarms, rules, idx).filter(
      (g) => evaluate(g, rules, endMin, idx.get(g.headAlarmId)).status === 'missed',
    ).length;
    const m = computeMetrics(data, rules, [w.id], period, acks);
    return {
      hospitalName: hospital.name,
      wardName: w.name,
      wardKey: w.id,
      confirmMedianMin: m.confirmMedianMin,
      lateCount: m.lateCount,
      alarmsPerBedDay: m.alarmsPerBedDay,
      notNeededPct: m.notNeededPct,
      utilizationPct: m.utilizationPct,
      repeatDeviceBeds: repeatDeviceBeds(alarms, rules, endMin).length,
      missedCount,
    };
  });
}

// 알람 피로 순위: 병상당 하루 알람 수 큰 순, 같으면 병동 id 순.
export function fatigueRanking(rows) {
  return rows
    .slice()
    .sort((a, b) => b.alarmsPerBedDay - a.alarmsPerBedDay || a.wardKey.localeCompare(b.wardKey));
}

// 회사 전체 요약(사업 계산 기본값): 설치 병상 수와 7일 사용률.
export function fleetSummary(data, rules, acks) {
  const period = { fromDay: data.days[0], toDay: data.days[data.days.length - 1] };
  const m = computeMetrics(data, rules, data.wards.map((w) => w.id), period, acks);
  return { beds: m.counts.beds, utilizationPct: m.utilizationPct, days: m.counts.days };
}
