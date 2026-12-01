// 손으로 푼 예 (AC-46, docs/data-model.md 5-1절)
import test from 'node:test';
import assert from 'node:assert/strict';
import { median, ratioPct } from '../site/js/calc/metrics.js';
import { monthlyRevenue, compareUtil } from '../site/js/calc/business.js';
import { rules } from './helpers.mjs';

test('예 1: 확인 시간 1·3·4·8분의 중앙값은 3.5분', () => {
  assert.equal(median([1, 3, 4, 8]), 3.5);
  assert.equal(median([8, 1, 4, 3]), 3.5);
  assert.equal(median([]), null);
});

test('예 2: 판정 10건 중 조치 불필요 4건 → 40.0%', () => {
  assert.equal(ratioPct(4, 10), 40);
  assert.equal(ratioPct(0, 0), null);
});

test('예 3: 원 알람 280건 · 병상 20 · 7일 → 2.0건/병상/일', () => {
  assert.equal(280 / 20 / 7, 2);
});

test('예 4: 120병상 · 사용률 70% · 하루 10,000원(가정) → 월 25,200,000원', () => {
  const util = ratioPct(588, 120 * 7);
  assert.equal(Number(util.toFixed(1)), 70);
  assert.equal(monthlyRevenue(120, 70, 10000, rules), 25200000);
});

test('예 5: 사용률 +10%p → 28,800,000원, 차이 3,600,000원', () => {
  const c = compareUtil(120, 70, 10000, rules);
  assert.equal(c.plus, 28800000);
  assert.equal(c.diff, 3600000);
  assert.equal(c.capped, false);
});

test('사용률 +10%p가 100%를 넘으면 100%로 막는다', () => {
  const c = compareUtil(100, 95, 1000, rules);
  assert.equal(c.plusUtil, 100);
  assert.equal(c.capped, true);
});
