// Checks that every external URL used by the app still responds.
// Run with: npm run links
//
// HEAD first; some servers (the BCRA API, for example) reject HEAD with 404
// while serving GET fine, so retry with GET before reporting a failure.
import { readFileSync } from 'node:fs';
import { SOURCES } from '../src/lib/content.js';
import { API } from '../src/lib/calc.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const TIMEOUT_MS = 20_000;
const UA = 'Mozilla/5.0 (compatible; fundwith-link-check/1.0)';
// Bot protection, not a dead link: report it without failing the check.
const BLOCKED = new Set([401, 403, 405, 429]);

const targets = [
  ...Object.entries(SOURCES).map(([name, source]) => ({ name, url: source.u })),
  ...Object.entries(API).map(([name, url]) => ({ name: `api.${name}`, url })),
  { name: 'app', url: pkg.homepage },
];

const unique = [...new Map(targets.map((target) => [target.url, target])).values()];

async function request(url, method) {
  const res = await fetch(url, {
    method,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'user-agent': UA,
      ...(method === 'GET' ? { range: 'bytes=0-0' } : {}),
    },
  });
  // We only need the status: do not download the body (PDFs, HTML).
  await res.body?.cancel();
  return res;
}

async function check(url) {
  try {
    let res = await request(url, 'HEAD');
    if (!res.ok) res = await request(url, 'GET');
    if (res.status < 400) return { ok: true, status: res.status };
    if (BLOCKED.has(res.status)) return { blocked: true, status: res.status };
    return { ok: false, status: res.status };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'timeout' : err.message };
  }
}

const results = await Promise.all(unique.map(async (target) => ({ ...target, result: await check(target.url) })));

let failed = 0;
let blocked = 0;
for (const { name, url, result } of results) {
  let label;
  if (result.error) label = `FAIL ${result.error}`;
  else if (result.ok) label = `OK   ${result.status}`;
  else if (result.blocked) label = `WARN ${result.status}`;
  else label = `FAIL ${result.status}`;

  console.log(`${label.padEnd(14)} ${name.padEnd(20)} ${url}`);
  if (result.blocked) blocked++;
  else if (!result.ok) failed++;
}

const ok = results.length - failed - blocked;
console.log(
  `\n${ok}/${results.length} links OK` +
    (blocked ? `, ${blocked} blocked (not verified)` : '') +
    (failed ? `, ${failed} failed` : ''),
);

process.exitCode = failed ? 1 : 0;
