// Money rules used by the app screen.
export const net = sell => Math.floor(sell * 0.95);
export const profit = (buy, sell, n = 1) => (net(sell) - buy) * n;
export const openCost = trades => trades.filter(t => !t.sold).reduce((a, t) => a + t.buy * t.n, 0);
// How many copies fit: never more than the per-card share, counting copies already held, nor more than free coins.
export function howMany(buy, name, trades, budget, pct) {
  const held = trades.filter(t => !t.sold && t.name === name).reduce((a, t) => a + t.buy * t.n, 0);
  return Math.max(0, Math.floor(Math.min(budget * pct / 100 - held, budget - openCost(trades)) / buy));
}
export const total = trades => trades.filter(t => t.sold).reduce((a, t) => a + profit(t.buy, t.sold, t.n), 0);
export function advice(t, c, stale) {
  if (!c || stale || !c.clean) return { text: 'No fresh price. Check it in the game.', cls: '' };
  if (c.clean >= t.target) return { text: `Lowest price is about ${c.clean.toLocaleString('en')}. List it at ${t.target.toLocaleString('en')} now.`, cls: 'up' };
  if (c.clean <= t.buy * 0.88) return { text: `Dropped to about ${c.clean.toLocaleString('en')}. Think about selling to limit the loss.`, cls: 'down' };
  return { text: `Now about ${c.clean.toLocaleString('en')}. Keep it listed at ${t.target.toLocaleString('en')}.`, cls: '' };
}
export function validBackup(d) {
  const num = (x, min) => Number.isFinite(x) && x >= min;
  return !!d && num(d.budget, 0) && num(d.pct, 1) && d.pct <= 100 && Array.isArray(d.watch) && Array.isArray(d.trades) &&
    d.trades.every(t => t && typeof t.name === 'string' && num(t.buy, 1) && num(t.n, 1) && num(t.target, 1) && (t.sold == null || num(t.sold, 1)));
}
