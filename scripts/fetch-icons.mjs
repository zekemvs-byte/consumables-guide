// Reads the official icon address of every WoW Forever item from Blizzard's API. Run by hand when new items are added.
import { writeFile } from 'node:fs/promises';
const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET, B = 'https://us.api.blizzard.com';
const wait = ms => new Promise(r => setTimeout(r, ms));
const tk = (await (await fetch('https://oauth.battle.net/token', { method: 'POST', body: 'grant_type=client_credentials', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${ID}:${SECRET}`).toString('base64') } })).json()).access_token;
async function get(p) { for (let n = 0; n < 4; n++) { try { const r = await fetch(B + p, { headers: { Authorization: 'Bearer ' + tk } }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 403 || r.status === 400) return { bad: r.status }; } catch {} await wait(1500 * 2 ** n); } return { bad: 'gave up' }; }
const out = {};
for (const ns of ['static-forever-us', 'static-classic1x-us']) {
  for (const p of ['/data/wow/media/item/13446', '/data/wow/media/spell/1243', '/data/wow/item/13446', '/data/wow/playable-class/index']) console.log(ns, p, JSON.stringify(await get(`${p}?namespace=${ns}&locale=en_US`)).slice(0, 400));
  for (const kind of ['item', 'media-item', 'media-spell', 'spell']) {
    const rows = []; let from = 1;
    for (let n = 0; n < 120; n++) {
      const [a, tag] = kind.split('-');
      const j = await get(`/data/wow/search/${a}?namespace=${ns}&orderby=id&_pageSize=1000&_page=1&id=[${from},]${tag ? '&tags=' + tag : ''}`);
      if (!j.results) { console.log(ns, kind, JSON.stringify(j).slice(0, 200)); break; }
      if (!j.results.length) break;
      if (!n) console.log(ns, kind, JSON.stringify(j.results[0]).slice(0, 600));
      for (const r of j.results) rows.push(a === 'media' ? [r.data.id, r.data.assets?.find(x => x.key === 'icon')?.value] : [r.data.id, r.data.name?.en_US, r.data.media?.id]);
      from = j.results.at(-1).data.id + 1; if (j.results.length < 2) break;
    }
    console.log(ns, kind, rows.length); out[ns + ' ' + kind] = rows;
  }
}
await writeFile('icons-raw.json', JSON.stringify(out));
