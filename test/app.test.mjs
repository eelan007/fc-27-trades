import test from 'node:test';
import assert from 'node:assert/strict';
import { howMany, total, validBackup, advice, profit } from '../docs/logic.js';
const t = (o = {}) => ({ name: 'A', buy: 9000, n: 1, target: 10000, sold: null, ...o });
test('20% per card, counting copies already held', () => { assert.equal(howMany(9000, 'A', [], 100000, 20), 2); assert.equal(howMany(9000, 'A', [t()], 100000, 20), 1); assert.equal(howMany(9000, 'A', [t({ n: 2 })], 100000, 20), 0); });
test('never more than the free coins', () => assert.equal(howMany(9000, 'B', [t({ n: 10 })], 100000, 20), 1));
test('profit totals count copies and only sold cards', () => { assert.equal(profit(10000, 11200, 2), 1280); assert.equal(total([t(), t({ sold: 10000, n: 2 })]), 1000); });
test('bad backups are refused', () => { assert.ok(!validBackup({})); assert.ok(!validBackup({ budget: 1, pct: 20, watch: [], trades: [{ name: 'x' }] })); assert.ok(validBackup({ budget: 1, pct: 20, watch: [], trades: [t()] })); });
test('old price gives no advice', () => assert.match(advice(t(), { clean: 12000 }, true).text, /No fresh/));
