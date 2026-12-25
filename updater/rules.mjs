// Trading rules. Pure functions: no network, no clock.
export const TAX = 0.05;
export const RULE = {
  dip: 0.10,          // card must be this far under its own usual price
  target: 0.97,       // sell a little under the usual price
  minProfit: 0.04,    // after tax
  marketNow: 0.97,    // whole market vs its own last 12h
  marketTrend: 0.99,  // last 12h vs the 12h before
  stop: 0.12,
  minSales: 200,      // sales in 24h
};
export const SLOT = 900, H = 3600;

export const median = a => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const quantile = (a, q) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const step = p => p < 1000 ? 50 : p < 10000 ? 100 : p < 50000 ? 250 : p < 100000 ? 500 : 1000;
export const roundDown = p => Math.floor(p / step(p)) * step(p);
export const net = sell => Math.floor(sell * (1 - TAX));
export const profit = (buy, sell) => net(sell) - buy;

const between = (pts, a, b) => pts.filter(p => p[0] > a && p[0] <= b).map(p => p[1]);

// What a card looks like at time `now`. pts = [[unixSeconds, lowestBuyNow], ...] oldest first.
export function cardStats(pts, now) {
  const recent = pts.filter(p => p[0] <= now).slice(-3);
  if (recent.length < 3 || now - recent[0][0] > 2 * H) return null;
  const last12 = between(pts, now - 12 * H - SLOT, now - SLOT);
  const prev12 = between(pts, now - 24 * H - SLOT, now - 12 * H - SLOT);
  if (last12.length < 16 || prev12.length < 8) return null;
  // Middle of the last 3 readings, so one freak cheap listing is ignored.
  const clean = median(recent.map(p => p[1]));
  const usual = median(last12);
  return { clean, usual, prev: median(prev12) };
}

export function marketStats(all) {
  const s = all.filter(Boolean);
  if (s.length < 30) return { status: 'unknown', now: null, trend: null, cards: s.length };
  const now = median(s.map(x => x.clean / x.usual)), trend = median(s.map(x => x.usual / x.prev));
  const status = now < RULE.marketNow || trend < RULE.marketTrend ? 'falling'
    : trend > 1.02 ? 'rising' : 'steady';
  return { status, now, trend, cards: s.length };
}

// Price part of the flip rule (this is the part that was tested on history).
export function flipPrices(st) {
  if (!st || st.clean > st.usual * (1 - RULE.dip)) return null;
  const buy = roundDown(st.clean), sell = roundDown(st.usual * RULE.target);
  return profit(buy, sell) / buy >= RULE.minProfit ? { buy, sell } : null;
}

// Do real sales agree? sales = [{sold_at, price, bid}], newest first.
export function salesCheck(sales, count, buy, sell, now) {
  const p = sales.filter(s => !s.bid && now - s.sold_at < 24 * H).map(s => s.price);
  if (count < RULE.minSales || p.length < 30) return { ok: false, why: 'too few sales' };
  const canBuy = p.filter(x => x <= buy).length / p.length;
  const canSell = p.filter(x => x >= sell).length / p.length;
  if (canBuy < 0.03) return { ok: false, why: 'nobody is really getting it that cheap' };
  if (canSell < 0.10) return { ok: false, why: 'too few people pay the sell price' };
  return { ok: true, sold: median(p), canBuy, canSell };
}

// Slower ideas, NOT tested: card sits near its 7-day low in a market that is not falling.
export function lowOfWeek(pts, st, now) {
  const wk = between(pts, now - 7 * 24 * H, now);
  if (!st || wk.length < 80 || now - pts[0][0] < 5 * 24 * H) return null;
  const low = quantile(wk, 0.10), mid = median(wk);
  if (st.clean > low) return null;
  const buy = roundDown(st.clean), sell = roundDown(mid * RULE.target);
  return profit(buy, sell) / buy >= 0.08 ? { buy, sell } : null;
}
