// JS 계산 모듈의 지표를 JSON으로 내보낸다(독립 검산용, verify_metrics.py가 부름).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { computeMetrics } from '../site/js/calc/metrics.js';
import { opsRows } from '../site/js/calc/aggregate.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(readFileSync(join(ROOT, 'site/config/rules.json'), 'utf8'));
const data = JSON.parse(readFileSync(process.argv[2] || join(ROOT, 'site/data/ward-data.json'), 'utf8'));
const last = data.days[data.days.length - 1];
const periods = { today: { fromDay: last, toDay: last }, week: { fromDay: data.days[0], toDay: last } };
const out = { wards: {}, all: {}, ops: opsRows(data, rules, data.acks) };
for (const [pk, p] of Object.entries(periods)) {
  out.all[pk] = computeMetrics(data, rules, data.wards.map((w) => w.id), p, data.acks);
  for (const w of data.wards) {
    out.wards[w.id] = out.wards[w.id] || {};
    out.wards[w.id][pk] = computeMetrics(data, rules, [w.id], p, data.acks);
  }
}
process.stdout.write(JSON.stringify(out));
