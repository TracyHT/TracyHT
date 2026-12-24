/**
 * Draws Assets/languages.svg: the languages in TracyHT's repos, by size of code.
 * The "Update language chart" workflow runs it every day. Forks and this profile repo don't count.
 * To check the numbers on your own computer, run it with --list. It prints every repo, and draws nothing.
 */
import { readFile, writeFile } from 'node:fs/promises';

const USER = 'TracyHT';
const FILE = new URL('../../Assets/languages.svg', import.meta.url);
/** Languages to leave out, such as 'Jupyter Notebook' */
const HIDE = [];
/** How many languages get their own color. The rest become "Other". */
const TOP = 5;
/** Redraw at least this often, so the date on the chart stays fresh */
const MAX_AGE_DAYS = 30;
const COLORS = { TypeScript: '#0664d6', JavaScript: '#ff9a3d', Java: '#ff7db0', CSS: '#bba4ff', Python: '#22a35a', Go: '#6fb0fb', 'Jupyter Notebook': '#d92b74', HTML: '#8a3a00', Astro: '#6a45d9', Dart: '#8ccf1f' };
const SPARE = ['#0b2a55', '#4a0826', '#8a3a00', '#6a45d9', '#1f3300'];
const OTHER = '#98a3b5';

const token = process.env.GH_TOKEN;
/** Private repos only count when the STATS_TOKEN secret is set */
const withPrivate = process.env.WITH_PRIVATE === 'true';

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': USER, ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${withPrivate ? 'a request' : path}`);
  return res.json();
}

async function repos() {
  const all = [];
  for (let page = 1; ; page++) {
    const list = await api(`${withPrivate ? '/user/repos?affiliation=owner' : `/users/${USER}/repos?type=owner`}&per_page=100&page=${page}`);
    all.push(...list);
    if (list.length < 100) return all.filter((r) => !r.fork && r.name !== USER);
  }
}

const list = process.argv.includes('--list');
/* The workflow's log is public, so private repo names stay out of it */
if (list && process.env.GITHUB_ACTIONS) throw new Error('--list only runs on your own computer');

const sizes = {};
const table = [];
for (const repo of await repos()) {
  const found = Object.entries(await api(`/repos/${repo.full_name}/languages`)).filter(([name]) => !HIDE.includes(name)).sort((a, b) => b[1] - a[1]);
  for (const [name, bytes] of found) sizes[name] = (sizes[name] ?? 0) + bytes;
  table.push({ repo: repo.name, private: repo.private, bytes: found.reduce((sum, [, b]) => sum + b, 0), languages: found.slice(0, 3).map(([name, b]) => `${name} ${Math.round(b / 1000)} KB`).join(', ') });
}
const total = Object.values(sizes).reduce((a, b) => a + b, 0);
if (!total) throw new Error('No languages found, so the old chart stays');

const sorted = Object.entries(sizes).sort((a, b) => b[1] - a[1]);
const spare = [...SPARE];
const rows = sorted.slice(0, TOP).map(([name, bytes]) => ({ name, share: bytes / total, color: COLORS[name] ?? spare.shift() ?? OTHER }));
const rest = sorted.slice(TOP).reduce((sum, [, bytes]) => sum + bytes, 0);
if (rest) rows.push({ name: 'Other', share: rest / total, color: OTHER });

const percent = (share) => (share < 0.001 ? '<0.1%' : `${(share * 100).toFixed(1)}%`);
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
if (list) {
  console.table(table.sort((a, b) => b.bytes - a.bytes).map(({ bytes, ...row }) => ({ ...row, share: percent(bytes / total) })));
  console.table(sorted.map(([name, bytes]) => ({ language: name, share: percent(bytes / total) })));
  process.exit();
}
const data = escape(rows.map((r) => `${r.name} ${percent(r.share)}`).join(', '));

const now = new Date();
const date = now.toLocaleDateString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', month: 'short', day: 'numeric', year: 'numeric' });
const W = 480, PAD = 24, BAR = W - PAD * 2, COLS = 2, BAR_Y = 58, TOP_Y = 106, ROW = 28;
const H = TOP_Y + (Math.ceil(rows.length / COLS) - 1) * ROW + 26;
let x = PAD;
const bar = rows.map((r) => {
  const w = r.share * BAR;
  const rect = `<rect x="${x.toFixed(2)}" y="${BAR_Y}" width="${Math.max(w - 2, 1).toFixed(2)}" height="12" fill="${r.color}"/>`;
  x += w;
  return rect;
}).join('\n');
const legend = rows.map((r, i) => {
  const cx = PAD + (i % COLS) * (BAR / COLS), cy = TOP_Y + Math.floor(i / COLS) * ROW;
  return `<circle cx="${cx + 5}" cy="${cy - 5}" r="5" fill="${r.color}"/><text x="${cx + 18}" y="${cy}"><tspan class="name">${escape(r.name)}</tspan> <tspan>${escape(percent(r.share))}</tspan></text>`;
}).join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t" data-drawn="${now.toISOString()}">
<title id="t">Languages in my repos</title>
<desc>${data}</desc>
<style>
text{font:400 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#52607a}
.title{font-size:16px;font-weight:600;fill:#0b1b33}.name{font-weight:600;fill:#0b1b33}.date{font-size:12px}
.fill{transform-origin:${PAD}px 0;animation:grow 1s cubic-bezier(.2,.8,.2,1) backwards}
@keyframes grow{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.fill{animation:none}}
</style>
<clipPath id="bar"><rect x="${PAD}" y="${BAR_Y}" width="${BAR - 2}" height="12" rx="6"/></clipPath>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="#fff" stroke="#d8dee6"/>
<text class="title" x="${PAD}" y="36">Languages in my repos</text>
<text class="date" x="${W - PAD}" y="36" text-anchor="end">Updated ${date}</text>
<g clip-path="url(#bar)"><g class="fill">
${bar}
</g></g>
${legend}
</svg>
`;

/* Same numbers, same look, and still recent: leave the file alone, so there's no empty commit */
const old = (await readFile(FILE, 'utf8').catch(() => '')).replaceAll('\r\n', '\n');
const undated = (text) => text.replace(/data-drawn="[^"]*"/, '').replace(/Updated [^<]*/, '');
const drawn = Date.parse(old.match(/data-drawn="([^"]+)"/)?.[1] ?? '');
if (undated(old) === undated(svg) && now - drawn < MAX_AGE_DAYS * 864e5) {
  console.log('No change:', data);
} else {
  await writeFile(FILE, svg);
  console.log('Drawn:', data);
}
