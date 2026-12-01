// 가상 데이터 생성기 (AC-01 · 02). 같은 시드면 같은 결과.
// 사용: node tools/gen-data.mjs [출력경로]  (기본 site/data/ward-data.json)
// 아래 비율들은 가상 데이터를 만드는 생성 매개변수다. 실제 병원 수치가 아니다.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { toMin, fromMin, dayStartMin, MIN_PER_DAY } from '../site/js/util/time.js';
import { groupPatientAlarms } from '../site/js/engine/grouping.js';
import { deviceEscalationGroups } from '../site/js/engine/device.js';
import { stageTimes } from '../site/js/engine/escalation.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(readFileSync(join(ROOT, 'site/config/rules.json'), 'utf8'));
const scenario = JSON.parse(readFileSync(join(ROOT, 'site/data/scenario.json'), 'utf8'));
const SEED = 20261201;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const pick = (pairs) => { let r = rnd(); for (const [v, w] of pairs) { if ((r -= w) < 0) return v; } return pairs[pairs.length - 1][0]; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const poisson = (lambda) => { let L = Math.exp(-lambda), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
const pad = (n) => String(n).padStart(2, '0');

const days = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];
const hospitals = [
  { id: 'H1', name: '가상 은하병원' },
  { id: 'H2', name: '가상 솔빛병원' },
  { id: 'H3', name: '가상 누리병원' },
];
// [병동 id, 병원, 병동 번호, 환자 표시 글자, 처방 비율, 환자 알람 비율(처방 병상 · 하루), 기기 알람 비율, 빠른 확인 비율, 조치 불필요 비율]
const WARD_PARAMS = [
  ['H1-W7', 'H1', 7, 'A', 0.78, 5.2, 0.18, 0.42, 0.48],
  ['H1-W8', 'H1', 8, 'B', 0.70, 3.1, 0.10, 0.62, 0.35],
  ['H2-W3', 'H2', 3, 'C', 0.82, 4.4, 0.20, 0.50, 0.42],
  ['H2-W5', 'H2', 5, 'D', 0.64, 2.6, 0.08, 0.66, 0.30],
  ['H3-W2', 'H3', 2, 'E', 0.74, 6.8, 0.30, 0.36, 0.55],
  ['H3-W6', 'H3', 6, 'F', 0.80, 3.6, 0.12, 0.58, 0.38],
];
const BEDS_PER_WARD = 20;
const wards = WARD_PARAMS.map(([id, hid, no]) => ({ id, hospitalId: hid, name: `${no}병동`, beds: BEDS_PER_WARD }));

const scenarioBeds = new Set(scenario.alarms.map((a) => a.bedId));
const beds = [];
for (const [wid, , no, letter, presc] of WARD_PARAMS) {
  for (let i = 1; i <= BEDS_PER_WARD; i++) {
    const id = `${wid}-${pad(i)}`;
    const prescribedByDay = days.map((d, di) => (scenarioBeds.has(id) && di === days.length - 1) ? true : rnd() < presc);
    beds.push({ id, wardId: wid, label: `${no}-${pad(i)}`, patientLabel: `환자 ${letter}-${pad(i)}`, prescribedByDay });
  }
}

const scenarioDayEnd = toMin(scenario.startAt) - 60; // 시연 병동 마지막 날은 시연 1시간 전까지만
const raw = [];
for (const [wid, , , , , pRate, dRate] of WARD_PARAMS) {
  for (const b of beds.filter((x) => x.wardId === wid)) {
    days.forEach((d, di) => {
      if (!b.prescribedByDay[di]) return;
      const base = dayStartMin(d);
      const limit = (wid === scenario.wardId && di === days.length - 1) ? scenarioDayEnd - base : MIN_PER_DAY - 30;
      const n = poisson(pRate);
      for (let k = 0; k < n; k++) {
        const t = base + int(0, limit);
        const kind = pick([['spo2', 0.4], ['heart_rate', 0.35], ['temperature', 0.25]]);
        const grade = pick([['긴급', 0.05], ['높음', 0.35], ['보통', 0.6]]);
        raw.push({ bedId: b.id, tMin: t, category: 'patient', kind, grade, resolvedMin: null });
        if (rnd() < 0.25) { // 되풀이(묶어 보기 대상)
          const reps = int(1, 2);
          for (let r = 1; r <= reps; r++) raw.push({ bedId: b.id, tMin: t + r * int(1, 2), category: 'patient', kind, grade, resolvedMin: null });
        }
      }
      const nd = poisson(dRate);
      for (let k = 0; k < nd; k++) {
        const t = base + int(0, limit);
        const kind = pick([['patch_off', 0.45], ['battery_low', 0.25], ['signal_lost', 0.3]]);
        const dur = kind === 'signal_lost' ? int(2, 18) : kind === 'patch_off' ? int(3, 15) : int(10, 40);
        raw.push({ bedId: b.id, tMin: t, category: 'device', kind, grade: null, resolvedMin: t + dur });
      }
    });
  }
}
// 반복 병상 예시 2곳(7일 안 패치 떨어짐 3번)
for (const bedId of ['H1-W7-08', 'H3-W2-08']) {
  [1, 3, 5].forEach((di) => raw.push({ bedId, tMin: dayStartMin(days[di]) + int(60, 1000), category: 'device', kind: 'patch_off', grade: null, resolvedMin: null }));
}
for (const r of raw) if (r.category === 'device' && r.resolvedMin === null) r.resolvedMin = r.tMin + int(3, 12);

raw.sort((a, b) => a.tMin - b.tMin || a.bedId.localeCompare(b.bedId) || a.kind.localeCompare(b.kind));
const alarms = raw.map((r, i) => ({
  id: `A${String(i + 1).padStart(5, '0')}`,
  bedId: r.bedId,
  t: fromMin(r.tMin),
  category: r.category,
  kind: r.kind,
  grade: r.grade,
  resolvedAt: r.resolvedMin === null ? null : fromMin(r.resolvedMin),
}));

// 확인 기록: 묶음마다(첫 알람 id) 확인 시각 · 역할 · 판정.
// 확인 시각이 다음 알람을 묶을지 정하므로(AC-56) 묶음을 만들면서 처음 물어볼 때 정한다.
// 한 번 정한 확인 기록은 나중에 지우지 않는다(지우면 화면이 다시 묶을 때 결과가 달라짐).
const params = new Map(WARD_PARAMS.map((p) => [p[0], p]));
const ackByHead = new Map();
function drawAck(g) {
  if (ackByHead.has(g.headAlarmId)) return ackByHead.get(g.headAlarmId);
  const wid = g.bedId.slice(0, 5);
  const [, , , , , , , fast, notNeeded] = params.get(wid);
  const times = stageTimes(g, rules);
  const r = rnd();
  let delay;
  if (r < fast) delay = int(0, 2);
  else if (r < fast + 0.40) delay = int(2, 4);
  else if (r < fast + 0.54) delay = int(5, 7);
  else delay = null; // 미확인 사건
  let ack = null;
  if (delay !== null && g.startMin + delay < times.missedAt) {
    const tMin = g.startMin + delay;
    const role = tMin >= times.s3 ? 'charge' : tMin >= times.s2 ? 'backup' : 'nurse';
    const d = rnd();
    const decision = d < 0.04 ? null : d < 0.04 + notNeeded ? '조치 불필요' : '조치함';
    ack = { alarmId: g.headAlarmId, tMin, role, decision };
  }
  ackByHead.set(g.headAlarmId, ack);
  return ack;
}
const ackMinOf = (g) => { const a = drawAck(g); return a ? a.tMin : null; };
const groups = groupPatientAlarms(alarms, rules, ackMinOf).concat(deviceEscalationGroups(alarms, rules));
for (const g of groups.sort((a, b) => a.startMin - b.startMin || a.id.localeCompare(b.id))) drawAck(g);
const acks = [...ackByHead.values()]
  .filter(Boolean)
  .sort((a, b) => a.tMin - b.tMin || a.alarmId.localeCompare(b.alarmId))
  .map((a) => ({ alarmId: a.alarmId, t: fromMin(a.tMin), role: a.role, decision: a.decision }));

// 시연 사건을 마지막 날 시연 병동에 넣는다(사본, 정본은 scenario.json)
const allAlarms = alarms.concat(scenario.alarms);
const allAcks = acks.concat(scenario.acks);

const out = { version: '1', seed: SEED, note: '가상 데이터. 실제 병원 · 환자 · 수치가 아니다.', days, hospitals, wards, beds, alarms: allAlarms, acks: allAcks };
const target = process.argv[2] || join(ROOT, 'site/data/ward-data.json');
writeFileSync(target, JSON.stringify(out));
console.log(`병원 ${hospitals.length} · 병동 ${wards.length} · 병상 ${beds.length} · 일 ${days.length} · 알람 ${allAlarms.length} · 확인 ${allAcks.length} → ${target}`);
