// Reads WoW Forever auction houses from Blizzard's API and writes one small price file per region.
// Needs BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET. No other packages.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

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
const DAY = 864e5, wait = ms => new Promise(r => setTimeout(r, ms));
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
  try { // stop if Blizzard renumbers its houses, so prices never show under the wrong faction
    names = new Map((await get(`${API(region)}/data/wow/ruleset/2/auctions/?namespace=dynamic-forever-${region}&locale=en_US`, auth)).body.auctions.map(a => [a.id, String(a.name?.en_US ?? a.name)]));
  } catch (e) { console.warn(`${region}: could not check the house list (${e.message})`); }
  for (const [key, id] of Object.entries(HOUSES)) {
    try {
      if (names) {
        if (!names.has(id)) { console.log(`${region}/${key}: not in Blizzard's list`); continue; }
        if (!names.get(id).toLowerCase().includes(key.split('/')[1])) throw new Error(`house ${id} is now called "${names.get(id)}"`);
      }
      const h = await house(region, id, auth);
      file.houses[key] = h; good++;
      console.log(`${region}/${key}: ${Object.keys(h.p).length} items, ${h.t}`);
    } catch (e) {
      console.warn(`${region}/${key}: ${e.message}`);
      if (old === null && SITE) old = (await get(`${SITE.replace(/\/$/, '')}/prices/${region}.json`).catch(() => ({ body: {} }))).body.houses || {};
      const k = old?.[key]; // keep the last good prices, for 30 days at most, as Blizzard's terms require
      if (k && Date.now() - Date.parse(k.t) < 30 * DAY) file.houses[key] = k;
    }
  }
  await writeFile(`${OUT}/${region}.json`, JSON.stringify(file));
}
if (!good) { console.error('No auction house could be read, so the site was not updated.'); process.exit(1); }
