// Reads WoW Forever auction houses from Blizzard's API and writes one small price file per region.
// Needs BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET. No other packages.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';

const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const REGIONS = (process.env.REGIONS || 'us,eu,kr,tw').split(',').map(x => x.trim());
const OUT = process.env.OUT_DIR || 'site/prices', SITE = process.env.SITE_URL || '';
const TOKEN_URL = process.env.TOKEN_URL || 'https://oauth.battle.net/token';
const API = r => process.env.API_URL || `https://${r}.api.blizzard.com`;
// Blizzard does not document which house is which. This list is from Erorus on Blizzard's API forum, November 26, 2026.
const HOUSES = {
  'normal/alliance': 111, 'normal/horde': 114, 'normal/blackwater': 117,
  'pvp/alliance': 110, 'pvp/horde': 113, 'pvp/blackwater': 116,
  'rp/alliance': 119, 'rp/horde': 120, 'rp/blackwater': 121,
  'rp-pvp/alliance': 123, 'rp-pvp/horde': 124, 'rp-pvp/blackwater': 125,
};
const DAY = 864e5, HOUR = 36e5, wait = ms => new Promise(r => setTimeout(r, ms));
const nameOf = new Map();
for (const [name, ids] of Object.entries(JSON.parse(await readFile(new URL('items.json', import.meta.url))))) for (const id of ids) nameOf.set(id, name);

if (!ID || !SECRET) { console.error('Add the BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET secrets first. See README.md.'); process.exit(1); }

async function get(url, opt = {}) {
  for (let n = 0; ; n++) {
    let why;
    try {
      const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(120000) });
      if (r.ok) return { body: await r.json(), modified: r.headers.get('last-modified') };
      why = `answered ${r.status}`;
      if (r.status < 500 && r.status !== 429) throw Object.assign(new Error(`${url} ${why}`), { final: true });
    } catch (e) { if (e.final) throw e; why ??= e.message; }
    if (n === 3) throw new Error(`${url} ${why}`);
    await wait(2000 * 2 ** n);
  }
}

// Market price: the average of the cheapest 15% of units on sale, so one odd listing does not set the price.
export function market(lots) {
  lots.sort((a, b) => a[0] - b[0]);
  let left = Math.max(1, Math.ceil(lots.reduce((s, l) => s + l[1], 0) * 0.15)), units = 0, sum = 0;
  for (const [price, qty] of lots) { const take = Math.min(qty, left); sum += price * take; units += take; left -= take; if (!left) break; }
  return Math.max(1, Math.round(sum / units));
}

// The change of each price since yesterday. The site keeps an archive per region with the prices of every update from the
// last 26 hours: n has the names, h has for each house a list of [time, prices in the order of n, 0 for none].
// If the archive is missing, the job puts the prices of the last copies of the site into the folder past/ first.
async function archive(region) {
  const A = new Map(), add = (key, t, p) => { if (t) (A.get(key) || A.set(key, new Map()).get(key)).set(t, p); };
  for (const d of await readdir('past').catch(() => [])) try {
    for (const [key, h] of Object.entries(JSON.parse(await readFile(`past/${d}/prices/${region}.json`)).houses)) add(key, Date.parse(h.t), h.p);
  } catch { /* a copy without this region */ }
  for (let n = 0; SITE && n < 3; n++) try {
    const r = await fetch(`${SITE.replace(/\/$/, '')}/prices/past-${region}.json.gz?${Date.now()}`, { signal: AbortSignal.timeout(60000) });
    if (r.status === 404) break;
    if (!r.ok) throw new Error(`answered ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer()), j = JSON.parse(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);
    for (const [key, l] of Object.entries(j.h)) for (const [t, p] of l) add(key, t, Object.fromEntries(p.flatMap((v, i) => (v ? [[j.n[i], v]] : []))));
    break;
  } catch (e) { console.warn(`${region}: yesterday's prices: ${e.message}`); await wait(3000); }
  return A;
}
export function change(h, past) { // adds a, the time of the older prices, and c, the changes in percent in the order of h.p
  const t = Date.parse(h.t), old = [...past].filter(x => x[0] <= t - HOUR).sort((a, b) => Math.abs(a[0] - t + DAY) - Math.abs(b[0] - t + DAY));
  if (!old.length) return h;
  const near = old.filter(x => Math.abs(x[0] - old[0][0]) <= 3 * HOUR); // not for sale just then: the next best time
  return { ...h, a: new Date(old[0][0]).toISOString(), c: Object.entries(h.p).map(([n, v]) => {
    const o = near.find(x => x[1][n])?.[1][n], c = o ? (v / o - 1) * 100 : null;
    return c === null ? null : Math.abs(c) < 9.95 ? Math.round(c * 10) / 10 || 0 : Math.round(c);
  }) };
}
function pack(A) {
  const n = [...new Set([...A.values()].flatMap(m => [...m.values()].flatMap(Object.keys)))].sort(), h = {};
  for (const [key, m] of A) { const last = Math.max(...m.keys()); h[key] = [...m].filter(x => x[0] >= last - 26 * HOUR).sort((a, b) => a[0] - b[0]).map(([t, p]) => [t, n.map(x => p[x] || 0)]); }
  return gzipSync(JSON.stringify({ n, h }), { level: 9 });
}

async function house(region, id, auth) {
  const base = `${API(region)}/data/wow/ruleset/2/auctions/${id}`, q = `?namespace=dynamic-forever-${region}&locale=en_US`;
  const lots = new Map(), add = (item, price, qty) => { const n = nameOf.get(item); if (n && price > 0 && qty > 0) (lots.get(n) || lots.set(n, []).get(n)).push([price, qty]); };
  const goods = await get(`${base}/commodities${q}`, auth);
  for (const a of goods.body.auctions || []) add(a.item?.id, a.unit_price, a.quantity);
  const rest = await get(base + q, auth);
  for (const a of rest.body.auctions || []) add(a.item?.id, a.unit_price ?? (a.buyout ? a.buyout / a.quantity : 0), a.quantity);
  const t = Date.parse(goods.modified || rest.modified || '') || Date.now();
  return { t: new Date(t).toISOString(), p: Object.fromEntries([...lots].map(([n, l]) => [n, market(l)]).sort()) };
}

const { body: { access_token } } = await get(TOKEN_URL, { method: 'POST', body: 'grant_type=client_credentials',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${ID}:${SECRET}`).toString('base64') } });
const auth = { headers: { Authorization: `Bearer ${access_token}` } };
await mkdir(OUT, { recursive: true });
let good = 0;
for (const region of REGIONS) {
  const file = { source: "Blizzard Entertainment's Game Data API", houses: {} };
  let old = null, names = null;
  const past = await archive(region);
  try { // stop if Blizzard renumbers its houses, so prices never show under the wrong faction
    names = new Map((await get(`${API(region)}/data/wow/ruleset/2/auctions/?namespace=dynamic-forever-${region}&locale=en_US`, auth)).body.auctions.map(a => [a.id, String(a.name?.en_US ?? a.name)]));
  } catch (e) { console.warn(`${region}: could not check the house list (${e.message})`); }
  for (const [key, id] of Object.entries(HOUSES)) {
    try {
      if (names) {
        if (!names.has(id)) { console.log(`${region}/${key}: not in Blizzard's list`); continue; }
        if (!names.get(id).toLowerCase().includes(key.split('/')[1])) throw new Error(`house ${id} is now called "${names.get(id)}"`);
      }
      const now = await house(region, id, auth), h = change(now, past.get(key) || []);
      file.houses[key] = h; good++;
      if (Object.keys(h.p).length) (past.get(key) || past.set(key, new Map()).get(key)).set(Date.parse(h.t), h.p);
      console.log(`${region}/${key}: ${Object.keys(h.p).length} items, ${h.t}${h.c ? `, compared with ${h.a}` : ''}`);
    } catch (e) {
      console.warn(`${region}/${key}: ${e.message}`);
      if (old === null && SITE) old = (await get(`${SITE.replace(/\/$/, '')}/prices/${region}.json`).catch(() => ({ body: {} }))).body.houses || {};
      const k = old?.[key]; // keep the last good prices, for 30 days at most, as Blizzard's terms require
      if (k && Date.now() - Date.parse(k.t) < 30 * DAY) file.houses[key] = k;
    }
  }
  await writeFile(`${OUT}/${region}.json`, JSON.stringify(file));
  await writeFile(`${OUT}/past-${region}.json.gz`, pack(past));
}
if (!good) { console.error('No auction house could be read, so the site was not updated.'); process.exit(1); }
