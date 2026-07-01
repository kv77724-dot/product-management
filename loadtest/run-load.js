'use strict';

/**
 * Concurrency load runner for the bulk-upload pipeline.
 *
 * Simulates N users that each: sign up (or log in) → upload the CSV → poll the
 * status endpoint until the job reaches a terminal state. Reports latency
 * percentiles, processing throughput, and failures.
 *
 *   node loadtest/run-load.js --users 1000 --concurrency 100 --csv loadtest/data/products.csv
 *
 * Flags:
 *   --base         API base URL (default http://localhost:3000)
 *   --users        total virtual users / uploads (default 100)
 *   --concurrency  max uploads in flight at once (default 50)
 *   --csv          CSV file to upload (default loadtest/data/products.csv)
 *   --poll         status poll interval ms (default 1000)
 *   --timeout      per-job poll timeout ms (default 900000 = 15 min)
 *   --password     password for the synthetic users (default Password123!)
 *
 * NOTE: run the server with the rate limiter relaxed or disabled, e.g.
 *   RATE_LIMIT_MAX=100000000 npm start      (or NODE_ENV=test npm start)
 * otherwise 1000 uploads from one IP will hit 429.
 */

const fs = require('fs');
const path = require('path');
const { openAsBlob } = require('fs');

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

const CONFIG = {
  base: arg('base', process.env.BASE_URL || 'http://localhost:3000'),
  users: parseInt(arg('users', '100'), 10),
  concurrency: parseInt(arg('concurrency', '50'), 10),
  csv: path.resolve(arg('csv', path.join(__dirname, 'data', 'products.csv'))),
  pollIntervalMs: parseInt(arg('poll', '1000'), 10),
  pollTimeoutMs: parseInt(arg('timeout', '900000'), 10),
  password: arg('password', 'Password123!'),
};

const RUN_ID = Date.now().toString(36);
const TERMINAL = ['SUCCESS', 'PARTIAL_SUCCESS', 'FAILED'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RATE_LIMIT_HINT =
  'rate limited (429) — the server rate limiter is throttling the test. Restart the server with it relaxed:\n' +
  '     RATE_LIMIT_MAX=100000000 npm start     (or: NODE_ENV=test npm start)';

async function jsonReq(method, url, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function authUser(i) {
  const email = `load_${RUN_ID}_${i}@example.com`;
  let r = await jsonReq('POST', `${CONFIG.base}/api/auth/signup`, {
    body: { email, password: CONFIG.password },
  });
  if (r.status === 201) return r.data.data.accessToken;
  if (r.status === 409) {
    r = await jsonReq('POST', `${CONFIG.base}/api/auth/login`, {
      body: { email, password: CONFIG.password },
    });
    if (r.status === 200) return r.data.data.accessToken;
  }
  if (r.status === 429) throw new Error(RATE_LIMIT_HINT);
  throw new Error(`auth failed (${r.status}): ${JSON.stringify(r.data)}`);
}

async function upload(token) {
  // openAsBlob streams the file from disk — it is NOT read fully into memory.
  const blob = await openAsBlob(CONFIG.csv, { type: 'text/csv' });
  const form = new FormData();
  form.append('file', blob, 'products.csv');
  const res = await fetch(`${CONFIG.base}/api/bulk-uploads`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => null);
  if (res.status !== 202) throw new Error(`upload failed (${res.status}): ${JSON.stringify(data)}`);
  return data.data.uploadId;
}

async function pollUntilDone(token, uploadId) {
  const deadline = Date.now() + CONFIG.pollTimeoutMs;
  while (Date.now() < deadline) {
    const r = await jsonReq('GET', `${CONFIG.base}/api/bulk-uploads/${uploadId}`, { token });
    // Fail fast on unexpected responses instead of silently polling forever.
    if (r.status === 429) throw new Error(RATE_LIMIT_HINT);
    if (r.status >= 500) throw new Error(`server error ${r.status} while polling`);
    if (r.status !== 200) throw new Error(`unexpected ${r.status} while polling: ${JSON.stringify(r.data)}`);
    const s = r.data?.data;
    if (s && TERMINAL.includes(s.status)) return s;
    await sleep(CONFIG.pollIntervalMs);
  }
  throw new Error('poll timeout');
}

async function runUser(i) {
  const m = { i };
  const tAuth = performance.now();
  const token = await authUser(i);
  m.authMs = performance.now() - tAuth;

  const tUp = performance.now();
  const uploadId = await upload(token);
  m.acceptMs = performance.now() - tUp; // time for server to accept (202)

  const final = await pollUntilDone(token, uploadId);
  m.e2eMs = performance.now() - tUp; // accept-start → terminal status
  m.status = final.status;
  m.totalRows = final.totalRows;
  m.successRows = final.successRows;
  m.failedRows = final.failedRows;
  if (final.startedAt && final.finishedAt) {
    m.procMs = new Date(final.finishedAt) - new Date(final.startedAt);
  }
  return m;
}

// Bounded-concurrency pool: at most `limit` runUser() in flight.
async function pool(count, limit, fn) {
  const results = new Array(count);
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const idx = next++;
      try {
        results[idx] = await fn(idx);
      } catch (err) {
        results[idx] = { i: idx, error: err.message };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, count) }, worker));
  return results;
}

function pct(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}
const ms = (n) => `${(n / 1000).toFixed(2)}s`;

async function main() {
  if (!fs.existsSync(CONFIG.csv)) {
    console.error(`CSV not found: ${CONFIG.csv}\nGenerate one first, e.g.:\n  node loadtest/generate-csv.js --rows 1000000`);
    process.exit(1);
  }
  const sizeMb = (fs.statSync(CONFIG.csv).size / 1048576).toFixed(1);

  console.log('— Load test —');
  console.log(`  target       ${CONFIG.base}`);
  console.log(`  users        ${CONFIG.users}`);
  console.log(`  concurrency  ${CONFIG.concurrency}`);
  console.log(`  csv          ${CONFIG.csv} (${sizeMb} MB)`);
  console.log('');

  // Quick reachability check.
  try {
    const h = await fetch(`${CONFIG.base}/health`);
    if (h.status === 429) {
      console.error(`Server is already ${RATE_LIMIT_HINT}`);
      process.exit(1);
    }
    if (!h.ok) throw new Error(`health ${h.status}`);
  } catch (err) {
    console.error(`Server not reachable at ${CONFIG.base} (${err.message}). Start it first.`);
    process.exit(1);
  }

  const wallStart = performance.now();
  let done = 0;
  const results = await pool(CONFIG.users, CONFIG.concurrency, async (i) => {
    const r = await runUser(i);
    done++;
    process.stdout.write(`  completed ${done}/${CONFIG.users}\r`);
    return r;
  });
  const wallMs = performance.now() - wallStart;

  const ok = results.filter((r) => r && !r.error);
  const failed = results.filter((r) => !r || r.error);
  const byStatus = ok.reduce((acc, r) => ((acc[r.status] = (acc[r.status] || 0) + 1), acc), {});
  const totalRows = ok.reduce((s, r) => s + (r.totalRows || 0), 0);
  const successRows = ok.reduce((s, r) => s + (r.successRows || 0), 0);
  const failedRows = ok.reduce((s, r) => s + (r.failedRows || 0), 0);

  const accept = ok.map((r) => r.acceptMs);
  const e2e = ok.map((r) => r.e2eMs);
  const proc = ok.map((r) => r.procMs).filter((x) => x != null);

  console.log('\n\n— Results —');
  console.log(`  wall clock        ${ms(wallMs)}`);
  console.log(`  uploads ok        ${ok.length}/${CONFIG.users}`);
  console.log(`  uploads failed    ${failed.length}`);
  console.log(`  job status        ${JSON.stringify(byStatus)}`);
  console.log('');
  console.log(`  rows processed    ${totalRows} (ok ${successRows} / failed ${failedRows})`);
  console.log(`  throughput        ${Math.round(totalRows / (wallMs / 1000))} rows/sec (overall)`);
  console.log('');
  console.log('  accept latency (request → 202):');
  console.log(`     p50 ${ms(pct(accept, 50))}  p95 ${ms(pct(accept, 95))}  p99 ${ms(pct(accept, 99))}  max ${ms(Math.max(0, ...accept))}`);
  console.log('  end-to-end (upload → terminal status):');
  console.log(`     p50 ${ms(pct(e2e, 50))}  p95 ${ms(pct(e2e, 95))}  p99 ${ms(pct(e2e, 99))}  max ${ms(Math.max(0, ...e2e))}`);
  if (proc.length) {
    console.log('  server processing (startedAt → finishedAt):');
    console.log(`     p50 ${ms(pct(proc, 50))}  p95 ${ms(pct(proc, 95))}  p99 ${ms(pct(proc, 99))}  max ${ms(Math.max(0, ...proc))}`);
  }

  if (failed.length) {
    console.log('\n  sample failures:');
    failed.slice(0, 5).forEach((f) => console.log(`     user ${f?.i}: ${f?.error}`));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
