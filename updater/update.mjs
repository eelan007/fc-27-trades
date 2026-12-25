// Runs on GitHub every ~15 minutes. Reads prices from FUTMCP's public API, writes market.json for the app.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { cardStats, marketStats, flipPrices, salesCheck, lowOfWeek, median, H, SLOT } from './rules.mjs';

const API = 'https://futmcp.com/v1/';
const DAILY = 1350;                 // free limit is 1500 calls in 24h; stay under it in total
const PRICE = [1500, 60000];
const RATINGS = [84, 85, 86, 87, 88, 89, 90, 91];

export class Client {
  constructor(max, fetcher = fetch) { this.left = max; this.used = 0; this.fetcher = fetcher; this.stopped = false; }
  async get(path) {
    if (this.stopped || this.left <= 0) return null;
    this.left--; this.used++;
    try {
      const r = await this.fetcher(API + path, { headers: { 'user-agent': 'fc-27-trades/1.0' }, signal: AbortSignal.timeout(25000) });
      if (r.status === 429) { this.stopped = true; console.log('rate limited, stopping early'); return null; }
      if (!r.ok) { console.log('HTTP', r.status, path); return null; }
      return await r.json();
    } catch (e) { console.log('failed', path, e.message); return null; }
  }
}

export function allowance(log, now) {
  const used = log.filter(x => now - x[0] < 24 * H).reduce((a, x) => a + x[1], 0);
  const left = DAILY - used;
  if (!log.length) return 330;
  const since = now - log[log.length - 1][0];
  return Math.max(0, Math.min(left, Math.max(14, Math.round(DAILY * since / (24 * H))), 200));
}

// 15-minute points for 2 days, then one per hour, 7 days in all.
export function compact(pts, now) {
  const out = [], hours = new Map();
  for (const p of pts) {
    if (now - p[0] > 7 * 24 * H) continue;
    if (now - p[0] <= 48 * H) out.push(p);
    else { const h = Math.floor(p[0] / H) * H; (hours.get(h) || hours.set(h, []).get(h)).push(p[1]); }
  }
  return [...[...hours].map(([t, v]) => [t, Math.round(median(v))]), ...out].sort((a, b) => a[0] - b[0]);
}
export function merge(old, add) {
  const m = new Map(old.map(p => [p[0], p[1]]));
  for (const [t, v] of add) m.set(Math.floor(t / SLOT) * SLOT, v);
  return [...m].sort((a, b) => a[0] - b[0]);
}

export async function update(state, now, client) {
  const cards = state.cards ||= {}, log = state.log ||= [];
  state.meta ||= {};
  const see = (d, promo) => {
    for (const i of d?.items || []) {
      const p = i.prices?.console;
      if (!p?.price || p.price < PRICE[0] || p.price > PRICE[1]) continue;
      const c = cards[i.id] ||= { h: [], full: 0 };
      Object.assign(c, { name: i.name, rating: i.rating, pos: i.position, ver: i.version, special: !!i.special, club: i.club, promo: promo || null, price: p.price, at: p.read_at, seen: now });
      if (now - p.read_at < 45 * 60) c.h = merge(c.h, [[p.read_at, p.price]]);
    }
  };

  // Events and SBCs change slowly: once an hour is enough.
  if (now - (state.meta.at || 0) > 55 * 60) {
    const ev = await client.get('events'), sb = await client.get('sbcs');
    if (ev) state.meta.promos = ev.events.filter(e => e.type === 'promo' && e.ends_at > now).map(e => ({ id: e.id, name: e.name, starts: e.starts_at, ends: e.ends_at }));
    if (sb) state.meta.sbcs = sb.sets.filter(s => s.ends_at > now && s.ends_at - now < 60 * 24 * H)
      .map(s => ({ name: s.name, ends: s.ends_at, made: s.created_at, cost: s.cost?.console ?? null }));
    if (ev && sb) state.meta.at = now;
  }
  for (const r of RATINGS) see(await client.get(`items?price_platform=console&version=Rare&rating_min=${r}&rating_max=${r}&price_min=${PRICE[0]}&price_max=${PRICE[1]}&sort=price_asc&limit=50`));
  for (const p of (state.meta.promos || []).slice(-3)) see(await client.get(`events/${p.id}?price_platform=console&sort=price_asc&limit=50`), p.name);

  for (const id in cards) if (now - cards[id].seen > 24 * H) delete cards[id];

  const stats = {};
  const calc = () => { for (const id in cards) stats[id] = cardStats(cards[id].h, now); return marketStats(Object.values(stats)); };
  let market = calc();

  // Candidates get a fresh, complete history before anything is suggested. Then fill gaps, oldest first.
  const fill = async id => {
    const d = await client.get(`items/${id}/prices?hours=168`);
    if (d?.console?.points?.length) { cards[id].h = merge(cards[id].h, d.console.points); cards[id].full = now; }
  };
  const isCand = id => flipPrices(stats[id]) || lowOfWeek(cards[id].h, stats[id], now);
  const steady = market.status === 'steady' || market.status === 'rising';
  const hot = steady ? Object.keys(cards).filter(isCand).sort((a, b) => stats[a].clean / stats[a].usual - stats[b].clean / stats[b].usual).slice(0, 8) : [];
  const reserve = 8;
  for (const id of hot.slice(0, 4)) if (now - cards[id].full > H) await fill(id);
  for (const id of Object.keys(cards).sort((a, b) => cards[a].full - cards[b].full)) {
    if (client.left <= reserve || client.stopped || now - cards[id].full < 20 * H) break;
    await fill(id);
  }
  market = calc();

  const ideas = [];
  if (market.status === 'steady' || market.status === 'rising') {
    const list = Object.keys(cards).map(id => {
      const c = cards[id], st = stats[id];
      if (!st || now - c.at > 45 * 60 || now - c.full > 30 * H) return null;
      const f = flipPrices(st); if (f) return { id, kind: 'flip', ...f };
      const w = lowOfWeek(c.h, st, now); if (w) return { id, kind: c.promo ? 'promo' : 'fodder', ...w };
      return null;
    }).filter(Boolean).sort((a, b) => (a.kind !== 'flip') - (b.kind !== 'flip') || b.sell / b.buy - a.sell / a.buy);
    for (const x of list.slice(0, 10)) {
      const d = await client.get(`items/${x.id}/sales?hours=24&limit=500`);
      if (!d) break;
      const k = salesCheck(d.console.sales, d.console.count, x.buy, x.sell, now);
      if (!k.ok) { console.log('dropped', cards[x.id].name, k.why); continue; }
      const drop = 1 - stats[x.id].clean / stats[x.id].usual;
      ideas.push({ ...x, sold: k.sold, sales: d.console.count, usual: Math.round(stats[x.id].usual), drop, risk: x.kind === 'flip' && !cards[x.id].promo && drop < 0.2 ? 'medium' : 'high' });
      if (ideas.length >= 6) break;
    }
  }

  for (const id in cards) cards[id].h = compact(cards[id].h, now);
  log.push([now, client.used]);
  state.log = log.filter(x => now - x[0] < 24 * H);

  const out = {
    updated: now, market, ideas, promos: state.meta.promos || [], sbcs: state.meta.sbcs || [],
    cards: Object.entries(cards).map(([id, c]) => {
      const buckets = new Map();
      for (const [t, v] of c.h) { const b = Math.floor(t / (3 * H)); (buckets.get(b) || buckets.set(b, []).get(b)).push(v); }
      return { id, name: c.name, rating: c.rating, pos: c.pos, ver: c.ver, special: c.special, club: c.club, price: c.price, clean: stats[id]?.clean ?? null, usual: stats[id]?.usual ?? null, at: c.at, week: [...buckets].map(([, v]) => Math.round(median(v))) };
    }).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name)),
  };
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dir = process.argv[2] || 'data', now = Math.floor(Date.now() / 1000);
  await mkdir(dir, { recursive: true });
  let state = {};
  try { state = JSON.parse(await readFile(`${dir}/state.json`, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  const c = new Client(allowance(state.log || [], now));
  const before = c.left, out = await update(state, now, c);
  const fresh = out.cards.filter(x => now - x.at < H).length;
  console.log(`calls ${c.used}/${before} cards ${out.cards.length} fresh ${fresh} market ${out.market.status} ideas ${out.ideas.length}`);
  await writeFile(`${dir}/state.json`, JSON.stringify(state));
  if (!fresh) { console.error('No fresh prices; keeping the last good file.'); process.exit(1); }
  await writeFile(`${dir}/market.json`, JSON.stringify(out));
}
