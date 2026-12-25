import { profit, net, openCost, howMany, total, advice, validBackup } from './logic.js';
const DATA = 'https://raw.githubusercontent.com/eelan007/fc-27-trades/data/market.json';
const KEY = 'fc27trades', $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
const f = n => n == null ? '–' : Math.round(n).toLocaleString('en');
const sign = n => (n > 0 ? '+' : '') + f(n), cls = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const start = { budget: 100000, pct: 20, practice: true, watch: [], trades: [] };
let S = { ...start }, M = null, err = '', tab = 'ideas', q = '';
try { const d = JSON.parse(localStorage.getItem(KEY)); if (validBackup(d)) S = { ...start, ...d }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { say('Could not save on this phone. Make a backup in Settings.'); } };

// Every value goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k === 'class' ? e.className = v : e.setAttribute(k, v);
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
const btn = (t, fn, c = '') => h('button', { onclick: fn, class: c, type: 'button' }, t);
const age = t => { const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min ago` : `${Math.floor(m / 1440)} days ago`; };
const left = t => { const x = Math.max(0, Math.round((t - Date.now() / 1000) / 3600)); return x < 48 ? `${x} h left` : `${Math.round(x / 24)} days left`; };
const old = t => Date.now() / 1000 - t > 3600;
const card = id => M?.cards.find(c => c.id === id);
const mine = () => S.trades.filter(t => t.practice === S.practice);

async function load() {
  $('#fresh').textContent = 'Checking prices…';
  try {
    const r = await fetch(DATA + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw 0; M = await r.json(); err = '';
  } catch { err = 'Could not get prices. Check your internet and tap Refresh.'; }
  draw();
}
function status() {
  const e = $('#fresh'); e.className = '';
  if (M) { const o = old(M.updated); e.textContent = `PS5 prices updated ${age(M.updated)}${o ? '. Too old to trade on.' : ''}${err ? ' ' + err : ''}`; if (o || err) e.className = 'old'; }
  else if (err) { e.textContent = err; e.className = 'old'; }
}
function spark(v) {
  if (!v || v.length < 2) return null;
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'polyline'), lo = Math.min(...v), hi = Math.max(...v);
  s.setAttribute('viewBox', '0 0 100 40'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', 'spark'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `Last 7 days, from ${f(lo)} to ${f(hi)}`);
  p.setAttribute('points', v.map((y, i) => `${(i / (v.length - 1) * 100).toFixed(1)},${(37 - (y - lo) / (hi - lo || 1) * 34).toFixed(1)}`).join(' '));
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'var(--go)'); p.setAttribute('stroke-width', '2'); p.setAttribute('vector-effect', 'non-scaling-stroke');
  s.append(p); return s;
}
const num = (b, t, c = '') => h('div', {}, h('b', { class: c }, b), t);
const KIND = { flip: 'Quick flip', fodder: 'SBC fodder', promo: 'Promo dip' };

function ideas() {
  const out = [];
  if (!M) return [h('p', {}, err || 'Loading…')];
  const stale = old(M.updated), m = M.market, list = stale ? [] : M.ideas;
  const say = { falling: ['The market is falling', 'Cards are losing value right now. In our test, buying at times like this lost coins. Waiting is the right move.'],
    steady: ['The market is steady', 'Good conditions for quick flips.'], rising: ['The market is going up', 'Prices are recovering. Good conditions for quick flips.'],
    unknown: ['Not enough data yet', 'The app is still collecting prices.'] }[m.status];
  out.push(h('section', { class: 'card' }, h('p', { class: 'big' }, stale ? 'Prices are too old' : say[0]), h('p', {}, stale ? 'No ideas until new prices arrive. Tap Refresh in a few minutes.' : say[1])));
  if (!list.length && !stale) out.push(h('p', { class: 'big' }, 'No good trade right now'), h('p', { class: 'soft' }, 'Check again later today.'));
  for (const i of list) {
    const c = card(i.id); if (!c) continue;
    const n = howMany(i.buy, c.name, mine(), S.budget, S.pct), p = profit(i.buy, i.sell);
    out.push(h('article', { class: 'card' },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, `${c.name} ${c.rating}`), h('span', { class: 'soft' }, `${c.pos}, ${c.club || ''}, ${c.special ? c.ver : 'normal gold'}`)), h('span', { class: 'tag ' + (i.risk === 'high' ? 'warn' : '') }, i.risk === 'high' ? 'High risk' : 'Medium risk')),
      h('div', { class: 'nums' }, num(f(i.buy), 'Buy at or under'), num(f(i.sell), 'Sell at'), num(sign(p), 'Profit each, after tax', cls(p))),
      h('p', {}, i.kind === 'flip' ? `${KIND.flip}: it is ${Math.round(i.drop * 100)}% under its usual price (${f(i.usual)}) while the rest of the market is not. It recently sold for about ${f(i.sold)}, ${f(i.sales)} sales in 24 hours. Often takes a few hours.`
        : `${KIND[i.kind]}: near its lowest price of the week. Recently sold for about ${f(i.sold)}, ${f(i.sales)} sales in 24 hours. Can take days.`),
      i.kind !== 'flip' && h('p', { class: 'down' }, 'This type of idea has not been tested yet. Practice only.'),
      h('p', { class: 'soft' }, n ? `Your limit: ${n} ${n > 1 ? 'copies' : 'copy'} (${f(n * i.buy)} coins). ` : 'You have reached your coin limit for this card. ', `Price from ${age(c.at)}.`), spark(c.week),
      h('div', { class: 'row' }, n > 0 && btn(S.practice ? 'Practice buy' : 'I bought it', () => bought({ id: c.id, name: c.name, rating: c.rating, buy: i.buy, target: i.sell, n: 1, max: n }), 'go'), watchBtn(c))));
  }
  out.push(h('h2', {}, 'SBC fodder prices'), fodder());
  if (M.promos.length) out.push(h('h2', {}, 'Promos'), h('ul', { class: 'list' }, M.promos.map(p => h('li', {}, p.name, h('span', { class: 'soft' }, p.starts > Date.now() / 1000 ? 'Coming soon' : left(p.ends))))), h('p', { class: 'soft' }, 'Prices often drop when a new promo opens and many packs are opened.'));
  const now = Date.now() / 1000, sb = M.sbcs.filter(s => s.ends > now && now - s.made < 3 * 86400);
  if (sb.length) out.push(h('h2', {}, 'New SBCs (last 3 days)'), h('ul', { class: 'list' }, sb.slice(0, 12).map(s => h('li', {}, h('span', {}, s.name), h('span', { class: 'soft' }, `${s.cost ? 'about ' + f(s.cost) + ', ' : ''}${left(s.ends)}`)))));
  return out;
}
function fodder() {
  const rows = [];
  for (let r = 84; r <= 90; r++) {
    const g = M.cards.filter(c => c.rating === r && !c.special && c.clean).sort((a, b) => a.clean - b.clean)[0]; if (!g) continue;
    const lo = Math.min(...g.week), hi = Math.max(...g.week), x = hi > lo ? (g.clean - lo) / (hi - lo) : .5;
    rows.push(h('li', {}, h('span', {}, h('b', {}, String(r)), ` ${g.name}`), h('span', {}, `${f(g.clean)} `, h('span', { class: 'soft' }, x < .25 ? 'low for the week' : x > .75 ? 'high for the week' : 'normal'))));
  }
  return rows.length ? h('ul', { class: 'list' }, rows) : h('p', { class: 'soft' }, 'No prices yet.');
}
const watchBtn = c => btn(S.watch.includes(c.id) ? 'Stop watching' : 'Watch', () => { S.watch = S.watch.includes(c.id) ? S.watch.filter(x => x !== c.id) : [...S.watch, c.id]; save(); draw(); });
function watch() {
  if (!M) return [h('p', {}, err || 'Loading…')];
  const box = h('div'), inp = h('input', { id: 'q', placeholder: 'Player name', autocomplete: 'off', oninput: e => { q = e.target.value; find(); } }); inp.value = q;
  const find = () => { const n = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), x = q.trim().length > 1 ? M.cards.filter(c => n(c.name).includes(n(q.trim()))).slice(0, 8) : [];
    box.replaceChildren(...x.map(row), ...(q.trim().length > 1 && !x.length ? [h('p', { class: 'soft' }, 'Not found. The app follows normal golds rated 84 to 91 and current promo cards, from 1,500 to 60,000 coins.')] : [])); };
  const row = c => h('article', { class: 'card' }, h('div', { class: 'head' }, h('div', {}, h('h3', {}, `${c.name} ${c.rating}`), h('span', { class: 'soft' }, c.special ? c.ver : 'Normal gold')), h('b', {}, f(c.clean ?? c.price))),
    h('p', { class: 'soft' }, `${c.usual ? `Usual price ${f(c.usual)}. ` : ''}Price from ${age(c.at)}.`), spark(c.week), h('div', { class: 'row' }, watchBtn(c)));
  find();
  const w = S.watch.map(id => card(id) || { id });
  return [h('label', { for: 'q' }, 'Add a card'), inp, box, h('h2', {}, 'Watching'), ...(w.length ? w.map(c => c.name ? row(c) : h('article', { class: 'card' }, 'No price for this card right now.', h('div', { class: 'row' }, watchBtn(c)))) : [h('p', { class: 'soft' }, 'Nothing yet. Search for a player above.')])];
}
function field(id, label, v, type = 'number') { const i = h('input', { id, type, ...(type === 'number' ? { inputmode: 'numeric', min: 1 } : {}) }); i.value = v ?? ''; return [h('label', { for: id }, label), i]; }
const val = id => Math.round(Number($('#' + id).value));
function ask(title, kids, ok, fn) {
  const m = h('p', { class: 'down', role: 'alert' });
  dlg.replaceChildren(h('h3', {}, title), ...kids.flat(), m, h('div', { class: 'row' }, btn('Cancel', () => dlg.close()), ok && btn(ok, () => { const e = fn(); if (e) m.textContent = e; else { dlg.close(); save(); draw(); } }, 'go')));
  dlg.showModal();
}
const say = t => ask(t, [], '', null);
function bought(p = {}) {
  ask(S.practice ? 'Practice buy' : 'I bought a card', [p.name ? h('p', {}, `${p.name} ${p.rating || ''}`) : field('t-name', 'Card name', '', 'text'), field('t-buy', 'Price you paid, each', p.buy), field('t-n', 'How many', p.n || 1), field('t-sell', 'Price to sell at', p.target)], 'Save', () => {
    const name = p.name || $('#t-name').value.trim(), buy = val('t-buy'), n = val('t-n'), target = val('t-sell');
    if (!name) return 'Type the card name.'; if (!(buy > 0 && n > 0 && target > 0)) return 'Fill in all the numbers.';
    const max = howMany(buy, name, mine(), S.budget, S.pct);
    if (S.practice && n > max) return `That is over your limit. The most you can buy is ${max}.`;
    S.trades.unshift({ key: String(Date.now()), id: p.id || null, name, rating: p.rating || null, buy, n, target, at: Date.now(), sold: null, practice: S.practice }); tab = 'trades';
  });
}
function trades() {
  const T = mine(), open = T.filter(t => !t.sold), done = T.filter(t => t.sold), sum = total(T), del = t => ask(`Delete ${t.name}?`, [h('p', {}, 'This removes it from your profit too.')], 'Delete', () => { S.trades = S.trades.filter(x => x !== t); });
  return [h('section', { class: 'card' }, h('span', { class: 'soft' }, S.practice ? 'Practice profit, after tax' : 'Total profit, after tax'), h('p', { class: 'big ' + cls(sum) }, `${sign(sum)} coins`),
      h('p', { class: 'soft' }, done.length ? `${done.length} sold, ${done.filter(t => profit(t.buy, t.sold) > 0).length} made a profit. ` : 'Nothing sold yet. ', `${f(openCost(T))} of ${f(S.budget)} coins in use.`)),
    btn('Add a trade', () => bought(), 'go'), h('h2', {}, 'Waiting to sell'),
    ...(open.length ? open.map(t => { const c = card(t.id), a = advice(t, c, !M || !c || old(c.at));
      return h('article', { class: 'card' }, h('div', { class: 'head' }, h('h3', {}, `${t.name} ${t.rating || ''}`), h('span', { class: 'soft' }, `${t.n} × ${f(t.buy)}`)), h('p', { class: a.cls }, a.text), h('p', { class: 'soft' }, `Bought ${age(t.at / 1000)}. Selling at ${f(t.target)} gives ${sign(profit(t.buy, t.target, t.n))}.`),
        h('div', { class: 'row' }, btn('It sold', () => ask(`${t.name} sold`, [field('s-price', 'Price it sold for, each', t.target)], 'Save', () => { const v = val('s-price'); if (!(v > 0)) return 'Type the price.'; t.sold = v; t.soldAt = Date.now(); }), 'go'), btn('Delete', () => del(t)))); }) : [h('p', { class: 'soft' }, 'No open trades.')]),
    h('h2', {}, 'Sold'), done.length ? h('ul', { class: 'list' }, done.map(t => h('li', {}, h('span', {}, `${t.name}${t.n > 1 ? ' ×' + t.n : ''}`, h('br'), h('span', { class: 'soft' }, `${f(t.buy)} to ${f(t.sold)}`)), h('span', {}, h('b', { class: cls(profit(t.buy, t.sold, t.n)) }, sign(profit(t.buy, t.sold, t.n))), ' ', btn('Delete', () => del(t)))))) : h('p', { class: 'soft' }, 'Nothing yet.')];
}
function more() {
  const res = h('p', { class: 'big' }, ' '), calc = () => { const b = val('c-buy'), s = val('c-sell'); if (b > 0 && s > 0) { res.textContent = `${sign(profit(b, s))} coins`; res.className = 'big ' + cls(profit(b, s)); } else res.textContent = ' '; };
  const box = h('textarea', { id: 'backup', rows: 4 });
  return [h('h2', {}, 'Mode'), h('p', {}, S.practice ? 'Practice: no real coins. Use this for the first week.' : 'Real coins: log only what you really buy and sell.'), btn(S.practice ? 'Switch to real coins' : 'Switch to practice', () => { S.practice = !S.practice; save(); draw(); }),
    h('h2', {}, 'Your coins'), field('m-budget', 'Trading coins', S.budget), field('m-pct', 'Most in one card (%)', S.pct), h('p', { class: 'soft' }, `Now: at most ${f(S.budget * S.pct / 100)} coins in one card.`),
    btn('Save', () => { const b = val('m-budget'), p = val('m-pct'); if (!(b > 0) || !(p >= 1 && p <= 100)) return say('Type a coin amount, and a percent from 1 to 100.'); S.budget = b; S.pct = p; save(); draw(); }, 'go'),
    h('h2', {}, 'Profit calculator'), h('div', { oninput: calc }, field('c-buy', 'Buy price', ''), field('c-sell', 'Sell price', '')), res,
    h('h2', {}, 'Backup'), h('p', { class: 'soft' }, 'Your trades are saved only on this phone. Copy the backup and keep it somewhere safe, like a message to yourself.'), h('label', { for: 'backup' }, 'Backup text'), box,
    h('div', { class: 'row' }, btn('Copy backup', async () => { box.value = JSON.stringify(S); try { await navigator.clipboard.writeText(box.value); say('Backup copied.'); } catch { box.select(); say('Copy the selected text yourself.'); } }),
      btn('Restore', () => { let d; try { d = JSON.parse(box.value); } catch {} if (!validBackup(d)) return say('That is not a backup from this app.'); ask('Replace everything on this phone?', [h('p', {}, `The backup has ${d.trades.length} trades.`)], 'Replace', () => { S = { ...start, ...d }; }); })),
    h('h2', {}, 'Good to know'), h('p', { class: 'soft' }, 'Quick flips were tested on one week of past prices: 44 trades, about 7% average profit. In the weaker half, 6 of 14 lost, the worst about 20%. One week is not proof, and you can lose coins. Prices come from FUTMCP and can be late or wrong, so always check in the game. Not connected to EA.')];
}
function draw() {
  status(); for (const b of document.querySelectorAll('nav button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  view.replaceChildren(...[{ ideas, watch, trades, more }[tab]()].flat(Infinity).filter(Boolean));
}
$('nav').addEventListener('click', e => { const t = e.target.dataset.tab; if (t) { tab = t; draw(); scrollTo(0, 0); } });
$('#refresh').addEventListener('click', load);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dlg.open && !(M && Date.now() / 1000 - M.updated < 600) && document.activeElement?.tagName !== 'INPUT') load(); });
setInterval(status, 30000);
load();
