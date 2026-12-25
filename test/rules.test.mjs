import test from 'node:test';
import assert from 'node:assert/strict';
import { profit, roundDown, cardStats, marketStats, flipPrices, salesCheck, SLOT } from '../updater/rules.mjs';
import { update, Client, allowance, merge } from '../updater/update.mjs';
const now = 1798200000, series = f => Array.from({ length: 672 }, (_, i) => [now - (671 - i) * SLOT, f(671 - i)]);

test('5% tax', () => { assert.equal(profit(10000, 11200), 640); assert.equal(profit(10000, 10600), 70); });
test('EA price steps', () => { assert.equal(roundDown(9999), 9900); assert.equal(roundDown(18375), 18250); });
test('one freak cheap listing is not a dip', () => {
  assert.equal(flipPrices(cardStats(series(a => a === 0 ? 2200 : 4000), now)), null);
});
test('a real dip gives a profitable idea', () => {
  const f = flipPrices(cardStats(series(a => a < 3 ? 8500 : 10000), now));
  assert.deepEqual(f, { buy: 8500, sell: 9700 });
});
test('old prices give nothing', () => assert.equal(cardStats(series(() => 5000), now + 3 * 3600), null));
test('falling market is spotted', () => {
  const s = cardStats(series(a => 5000 + a * 20), now);
  assert.equal(marketStats(Array(40).fill(s)).status, 'falling');
});
test('sales must back up both prices', () => {
  const S = p => Array.from({ length: 100 }, (_, i) => ({ sold_at: now - i, price: p(i), bid: false }));
  assert.equal(salesCheck(S(() => 10000), 500, 8500, 9700, now).ok, false);
  assert.equal(salesCheck(S(i => i < 10 ? 8500 : 10000), 500, 8500, 9700, now).ok, true);
  assert.equal(salesCheck(S(i => i < 10 ? 8500 : 10000), 50, 8500, 9700, now).ok, false);
});
test('stays under the daily limit', () => {
  assert.equal(allowance([[now - 900, 1350]], now), 0);
  let log = [], t = now, max = 0;
  for (let i = 0; i < 400; i++) { const a = allowance(log, t); log.push([t, a]); t += 900; max = Math.max(max, log.filter(x => t - x[0] < 86400).reduce((s, x) => s + x[1], 0)); }
  assert.ok(max <= 1350, String(max));
});
const api = (dip, drift = 0) => async url => {
  const p = new URL(url).pathname, id = +p.split('/')[3];
  const pts = i => series(a => 10000 + a * drift - (i === 1 && a < 3 ? dip : 0));
  let d;
  if (p === '/v1/items') d = { items: Array.from({ length: 40 }, (_, i) => ({ id: String(i + 1), name: 'P' + i, rating: 87, position: 'CB', version: 'Rare', prices: { console: { price: pts(i + 1).at(-1)[1], read_at: now } } })) };
  else if (p.endsWith('/prices')) d = { console: { points: pts(id) } };
  else if (p.endsWith('/sales')) d = { console: { count: 900, sales: Array.from({ length: 100 }, (_, i) => ({ sold_at: now - i, price: i < 10 ? 8500 : 10000, bid: false })) } };
  else if (p === '/v1/events') d = { events: [] }; else d = { sets: [] };
  return new Response(JSON.stringify(d));
};
test('full run: steady market finds the dip', async () => {
  const o = await update({}, now, new Client(330, api(1500)));
  assert.equal(o.market.status, 'steady'); assert.deepEqual(o.ideas.map(i => i.id), ['1']);
});
test('full run: falling market suggests nothing', async () => {
  const o = await update({}, now, new Client(330, api(1500, 20)));
  assert.equal(o.market.status, 'falling'); assert.equal(o.ideas.length, 0);
});
test('rate limited: stops at once and invents nothing', async () => {
  const c = new Client(330, async () => new Response('', { status: 429 }));
  const o = await update({}, now, c); assert.equal(c.used, 1); assert.equal(o.cards.length, 0); assert.equal(o.ideas.length, 0);
});
