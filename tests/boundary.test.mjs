// 경계 · 데이터 · 검산 시험 (AC-01~03 · 06 · 08 · 36 · 37 · 47 · 48)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { opsRows } from '../site/js/calc/aggregate.js';
import { ROOT, read, rules, data } from './helpers.mjs';

const jsFiles = (dir) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`);

test('가상 데이터 규모: 병원 3 · 병동 6 · 병상 120 · 7일 (AC-01)', () => {
  assert.equal(data.hospitals.length, 3);
  assert.equal(data.wards.length, 6);
  assert.equal(data.beds.length, 120);
  assert.equal(data.days.length, 7);
  assert.ok(data.alarms.length > 0);
});

test('같은 시드로 다시 만들면 100% 같다 (AC-02)', () => {
  const out = join(tmpdir(), `wd-${process.pid}.json`);
  execFileSync('node', [join(ROOT, 'tools/gen-data.mjs'), out]);
  assert.equal(readFileSync(out, 'utf8'), read('site/data/ward-data.json'));
});

test('실명 · 금지어 · 의학 기준 숫자 0건 (AC-03 · 05)', () => {
  const r = spawnSync('node', [join(ROOT, 'tools/check-names.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test('엔진 · 계산에 업무 값 숫자를 박지 않는다(0 · 1 · 2 · 10 · 100 외 0건) (AC-06)', () => {
  const allowed = new Set(['0', '1', '2', '10', '100']);
  const bad = [];
  for (const f of jsFiles('site/js/engine').concat(jsFiles('site/js/calc'))) {
    const code = read(f).replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'|`[^`]*`/g, "''");
    for (const m of code.matchAll(/(?<![\w.])\d+(\.\d+)?(?![\w])/g)) if (!allowed.has(m[0])) bad.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('모델 호출 · 외부 라이브러리 0개 (AC-08)', () => {
  const all = jsFiles('site/js').concat(jsFiles('site/js/engine'), jsFiles('site/js/calc'), jsFiles('site/js/views'), jsFiles('site/js/util'));
  for (const f of all) {
    const code = read(f);
    assert.equal(/fetch\(\s*['"`]https?:/.test(code), false, f);
    assert.equal(/from\s+['"]https?:/.test(code), false, f);
  }
  assert.equal(/<script[^>]+src=["']https?:/.test(read('site/index.html')), false);
});

test('회사 화면은 집계 모듈만 부른다 (AC-37, ADR-0003)', () => {
  for (const f of ['site/js/views/ops.js', 'site/js/views/calc.js']) {
    const imports = [...read(f).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const i of imports) assert.ok(/calc\/(aggregate|business)\.js$|\.\/common\.js$/.test(i), `${f} → ${i}`);
  }
});

test('운영팀 집계에 환자 표시 · 병상 번호가 0건 (AC-37)', () => {
  const text = JSON.stringify(opsRows(data, rules, data.acks));
  assert.equal(/환자 [A-F]-\d{2}/.test(text), false);
  assert.equal(/"(bedId|label|patientLabel)"/.test(text), false);
  assert.equal(/\b\d{1,2}-\d{2}\b/.test(text.replace(/"wardKey":"H\d-W\d"/g, '')), false);
});

test('알람 기준값을 바꾸는 입력 칸 0개 (AC-36)', () => {
  const sources = jsFiles('site/js/views').map(read).join('\n') + read('site/index.html');
  const fields = [...sources.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(fields.length > 0);
  assert.deepEqual(fields.filter((f) => /name=["'][^"']*(threshold|limit|기준)/i.test(f)), []);
});

test('지표 독립 검산: Python 결과와 차이 0건 (AC-47 · 48)', () => {
  const r = spawnSync('python', ['-I', join(ROOT, 'tools/verify_metrics.py')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('사업 계산: 알람 → 사용률 → 수입 연결에 가설 표시 1개, 검증 방법 1단락, 가상 데이터를 검증 결과로 쓰지 않음 (AC-61 · 62)', () => {
  const src = read('site/js/views/calc.js');
  assert.equal((src.match(/badge\('가설'/g) || []).length, 1);
  const chainAt = src.indexOf('class="chain"');
  const badgeAt = src.indexOf("badge('가설'");
  assert.ok(badgeAt > 0 && badgeAt < chainAt, '가설 표시가 연결 줄 바로 앞 상자 안에 있다');
  assert.equal((src.match(/<h3>검증 방법/g) || []).length, 1);
  assert.ok(src.includes('검증 결과로 쓰지 않습니다'));
  assert.equal(/증명|입증|확인된 효과|효과가 확인/.test(src), false);
});
