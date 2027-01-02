// Checks site/news.json, the news line at the top of the page. Prints OK, or what is wrong and ends with an error.
// A notice is one line of plain text per language, in our own words. The page makes the link itself from the number (u) of Blizzard's post.
// l names the languages in which Blizzard's own page has the same news. In all other languages the link opens the English post.
import { readFile } from 'node:fs/promises';
const LANGS = ['en', 'de', 'es', 'mx', 'fr', 'pt', 'ru', 'ko', 'cn', 'tw'], OWN = ['de', 'es', 'mx', 'fr', 'pt', 'ko', 'tw'], bad = [];
let list;
try { list = JSON.parse(await readFile(new URL('../site/news.json', import.meta.url), 'utf8')); } catch (e) { console.error('news.json cannot be read:', e.message); process.exit(1); }
if (!Array.isArray(list) || list.length > 6) bad.push('It must be a list of at most 6 notices.');
else list.forEach((x, i) => {
  const say = t => bad.push(`Notice ${i + 1} (${x?.u}): ${t}`);
  const extra = Object.keys(x ?? {}).filter(k => !['d', 'u', 'l', ...LANGS].includes(k));
  if (extra.length) say(`unknown entries ${extra.join(', ')}`);
  if (!/^20\d\d-\d\d-\d\d$/.test(x?.d) || !(Date.parse(x.d) <= Date.now() + 864e5)) say('d must be the date of the post, such as 2027-01-02');
  if (!/^\d{6,10}$/.test(x?.u)) say('u must be the number from the address of the post');
  if (typeof x?.l !== 'string' || x.l.split(' ').some(k => k && !OWN.includes(k))) say(`l must name languages out of ${OWN.join(' ')}, or be empty`);
  if (list.findIndex(y => y?.u === x?.u) !== i) say('the same post is there twice');
  if (i && !(x?.d <= list[i - 1]?.d)) say('the newest post comes first');
  for (const l of LANGS) {
    const t = x?.[l];
    if (typeof t !== 'string' || t !== t.trim() || t.length < 6 || t.length > 130) say(`${l} must be a text of 6 to 130 characters`);
    else if (/[<>{}\n\r\t]|https?:|www\.|\.(com|net|org)\b|@/i.test(t)) say(`${l} must be plain text without links`);
  }
});
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`OK, ${list.length} notices`);
