// Draws profile/streak.svg from GitHub contribution data. No dependencies.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

const USER = process.env.STREAK_USER || "krish2213";
const TIMEZONE = "Asia/Kolkata";
const OUT = "profile/streak.svg";

const addDays = (date, n) =>
  new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const fmt = (date, opts = { month: "short", day: "numeric" }) =>
  new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
const plural = (n, word) => `${word}${n === 1 ? "" : "s"}`;

async function query(text, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.TOKEN}`, "Content-Type": "application/json", "User-Agent": "streak-card" },
    body: JSON.stringify({ query: text, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API returned ${res.status}: ${await res.text()}`);
  const body = await res.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  if (!body.data.user) throw new Error(`User ${USER} not found`);
  return body.data.user;
}

async function fetchDays(today) {
  const { contributionsCollection } = await query(
    `query($u:String!){user(login:$u){contributionsCollection{contributionYears}}}`, { u: USER });
  const days = new Map();
  for (const year of contributionsCollection.contributionYears) {
    const user = await query(
      `query($u:String!,$f:DateTime!,$t:DateTime!){user(login:$u){contributionsCollection(from:$f,to:$t){
        contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
      { u: USER, f: `${year}-01-01T00:00:00Z`, t: `${year}-12-31T23:59:59Z` });
    for (const week of user.contributionsCollection.contributionCalendar.weeks)
      for (const d of week.contributionDays)
        if (d.date <= today) days.set(d.date, d.contributionCount);
  }
  return days;
}

export function getStats(days, today) {
  const count = (d) => days.get(d) || 0;
  const active = [...days.keys()].filter((d) => count(d) > 0).sort();
  let total = 0, longest = { length: 0 }, run = null;
  for (const d of active) {
    total += count(d);
    run = run && addDays(run.end, 1) === d
      ? { start: run.start, end: d, length: run.length + 1 }
      : { start: d, end: d, length: 1 };
    if (run.length >= longest.length) longest = run;
  }
  // A streak stays alive until today is over, even with nothing counted yet.
  const alive = run && run.end >= addDays(today, -1);
  return { total, longest, current: alive ? run : { length: 0 }, first: active[0], count };
}

const range = (s) => {
  if (!s.length) return "";
  if (s.start === s.end) return fmt(s.start);
  // Streaks that cross a year show month and year instead of the day.
  const opts = s.start.slice(0, 4) === s.end.slice(0, 4) ? undefined : { month: "short", year: "numeric" };
  return `${fmt(s.start, opts)} – ${fmt(s.end, opts)}`;
};

export function render({ current, longest, total, first }) {
  const W = 764, H = 176, MID = W / 2;
  const n = String(current.length), lit = current.length > 0;
  const numW = n.length * 33, btnH = 76, btnW = 58 + numW + 12 + 62 + 34;
  const L = MID - btnW / 2, T = 40, numX = L + 72;
  const side = (x, name, value, note) =>
    `<text class="faint" x="${x}" y="58" text-anchor="middle" font-size="12" font-weight="600" letter-spacing="1.4">${name}</text>` +
    `<text class="ink" x="${x}" y="98" text-anchor="middle" font-size="34" font-weight="700" letter-spacing="-1">${value}</text>` +
    `<text class="soft" x="${x}" y="123" text-anchor="middle" font-size="13" font-weight="500">${note}</text>`;

  const since = first ? `since ${fmt(first, { month: "short", year: "numeric" })}` : "";
  const label = `${total} total contributions, ${current.length} day current streak, longest ${longest.length} days`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
<title>${label}</title>
<style>
  text { font-family: Poppins, "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif; }
  .bg { fill: #f5f4f0; } .ink { fill: #1a1916; } .soft { fill: #55534d; } .faint { fill: #75726a; }
  .dot { fill: rgba(26,25,22,.14); } .on { fill: #3a1204; } .off { fill: #dddbd2; }
  .glow { opacity: .5; }
  @media (prefers-color-scheme: dark) {
    .bg { fill: #0d1117; } .ink { fill: #e6edf3; } .soft { fill: #b7bdc6; } .faint { fill: #8d96a0; }
    .dot { fill: #30363d; } .off { fill: #21262d; } .glow { opacity: .42; }
  }
  .flame { transform-box: fill-box; transform-origin: 50% 100%; animation: flicker 2.4s infinite ease-in-out; }
  .core { transform-box: fill-box; transform-origin: 50% 100%; animation: flicker 1.7s infinite ease-in-out reverse; }
  .breathe { animation: breathe 3.2s infinite ease-in-out; }
  @keyframes flicker { 0%, 100% { transform: scale(1) rotate(0); } 30% { transform: scale(.96,1.05) rotate(-1.5deg); } 65% { transform: scale(1.03,.96) rotate(1.5deg); } }
  @keyframes breathe { 50% { opacity: .65; } }
  @media (prefers-reduced-motion: reduce) { .flame, .core, .breathe { animation: none; } }
</style>
<defs>
<pattern id="d" width="16" height="16" patternUnits="userSpaceOnUse"><circle class="dot" cx="2" cy="2" r="1.1"/></pattern>
<linearGradient id="btn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc163"/><stop offset=".5" stop-color="#ff9142"/><stop offset="1" stop-color="#f4662c"/></linearGradient>
<linearGradient id="fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e2380f"/><stop offset="1" stop-color="#b8240a"/></linearGradient>
<linearGradient id="co" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#ffc94d"/></linearGradient>
<filter id="blur" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="15"/></filter>
</defs>
<rect class="bg" width="${W}" height="${H}" rx="14"/>
<rect fill="url(#d)" width="${W}" height="${H}" rx="14"/>
${side(124, "TOTAL", total.toLocaleString("en-US"), since)}
${side(W - 124, "LONGEST", `${longest.length} ${plural(longest.length, "day")}`, range(longest))}
${lit ? `<g class="glow"><rect class="breathe" x="${L + 4}" y="${T + 8}" width="${btnW - 8}" height="${btnH - 6}" rx="35" fill="#ff7a2f" filter="url(#blur)"/></g>
<rect x="${L}" y="${T + 4}" width="${btnW}" height="${btnH}" rx="${btnH / 2}" fill="#b93c12"/>` : ""}
<rect ${lit ? 'fill="url(#btn)"' : 'class="off"'} x="${L}" y="${T}" width="${btnW}" height="${btnH}" rx="${btnH / 2}"/>
${lit ? `<rect x="${L + 1.5}" y="${T + 1.5}" width="${btnW - 3}" height="${btnH - 3}" rx="${btnH / 2 - 1.5}" fill="none" stroke="#ffe3ae" stroke-opacity=".7" stroke-width="1.5"/>` : ""}
<g transform="translate(${L + 24} ${T + 15})"${lit ? "" : ' opacity=".35"'}>
<path class="flame" fill="url(#fl)" d="M21 0C23 9 37 15 37 29C37 39.500 29.500 46 19 46C8.500 46 1 39.500 1 29.500C1 22 5.500 17.500 8 11.500C11 13.500 12.500 16.500 12.800 19.500C17 15 20.500 8 21 0Z"/>
<path class="core" fill="url(#co)" d="M20 22C21.500 27 28 29.500 28 36C28 41 24.500 44 19.200 44C14 44 10.500 41 10.500 36.200C10.500 32.500 12.800 30.500 14 27.800C15.500 28.800 16.200 30 16.500 31.200C18.500 28.800 20 25.500 20 22Z"/>
</g>
<text class="${lit ? "on" : "soft"}" x="${numX + numW / 2}" y="${T + 57}" text-anchor="middle" font-size="54" font-weight="700" letter-spacing="-2">${n}</text>
<text class="${lit ? "on" : "soft"}" x="${numX + numW + 9}" y="${T + 36}" font-size="17" font-weight="700">day</text>
<text class="${lit ? "on" : "soft"}" x="${numX + numW + 9}" y="${T + 55}" font-size="17" font-weight="700">streak</text>
<text class="soft" x="${MID}" y="147" text-anchor="middle" font-size="13" font-weight="500">${lit ? range(current) : "Light it with your next commit"}</text>
</svg>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const stats = getStats(await fetchDays(today), today);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, render(stats));
  console.log(`Current ${stats.current.length}, longest ${stats.longest.length}, total ${stats.total}`);
}
