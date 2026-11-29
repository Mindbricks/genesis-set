// The genesis-set MCP server (#9183) against a local stub of the Genesis
// Compiler API: the MCP handshake, the five genesis_* tools, what each one
// sends (and only that), the local size check, where the API key comes from
// (environment or the home config file, never the project folder) and the
// pass-through of Genesis errors.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, beforeEach, describe, test } from 'node:test';
import { PKG_DIR, cleanup, makeHome, tempDir } from './helpers.mjs';

after(cleanup);

const SERVER = path.join(PKG_DIR, 'mcp', 'server.mjs');
const KEY = 'fake-key-aaaa';
const API = '/genesis/compiler/v1';

// ── the stub Genesis API ────────────────────────────────────────────

let stub;
let requests = [];
let respond = () => [200, { ok: true }];

before(async () => {
  stub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const rec = { method: req.method, url: req.url, headers: req.headers, body: body ? JSON.parse(body) : undefined };
      requests.push(rec);
      const [status, json, raw] = respond(rec);
      res.writeHead(status, { 'content-type': raw ? 'text/html' : 'application/json' });
      res.end(raw ?? JSON.stringify(json));
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
});
after(() => new Promise((r) => stub.close(r)));
beforeEach(() => {
  requests = [];
  respond = () => [200, { ok: true }];
});
const base = () => `http://127.0.0.1:${stub.address().port}`;

// ── an MCP client over the server's stdio ───────────────────────────

function startServer({ env = {}, cwd } = {}) {
  const home = env.HOME ?? makeHome();
  const child = spawn(process.execPath, [SERVER], {
    cwd: cwd ?? home,
    env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH, GENESIS_API_BASE: base(), ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let buf = '';
  let nextId = 1;
  const waiting = new Map();
  const lines = [];
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      lines.push(line);
      const msg = JSON.parse(line);
      waiting.get(msg.id)?.(msg);
      waiting.delete(msg.id);
    }
  });
  let stderr = '';
  child.stderr.on('data', (c) => (stderr += c));
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      setTimeout(() => reject(new Error(`no answer to ${method}; stderr: ${stderr}`)), 10_000).unref();
    });
  const notify = (method, params) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  const close = () =>
    new Promise((resolve) => {
      child.on('exit', (code) => resolve(code));
      child.stdin.end();
    });
  return { child, request, notify, close, lines, home, stderr: () => stderr };
}

async function session(opts) {
  const s = startServer(opts);
  const init = await s.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  s.notify('notifications/initialized', {});
  return { ...s, init };
}

async function call(s, name, args) {
  const msg = await s.request('tools/call', { name, arguments: args });
  assert.ok(msg.result, JSON.stringify(msg));
  return { isError: msg.result.isError, data: JSON.parse(msg.result.content[0].text) };
}

function blueprintFile(dir, obj = { projectSettings: { basicSettings: { name: 'shop' } }, services: [] }, name = 'blueprint.json') {
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify(obj, null, 2));
  return file;
}

// ── tests ───────────────────────────────────────────────────────────

describe('MCP protocol', () => {
  test('initialize negotiates the version, tools/list names the five tools, ping answers', async () => {
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    assert.equal(s.init.result.protocolVersion, '2025-06-18');
    assert.equal(s.init.result.serverInfo.name, 'genesis-set');
    assert.ok(s.init.result.capabilities.tools);
    const list = await s.request('tools/list', {});
    assert.deepEqual(
      list.result.tools.map((t) => t.name).sort(),
      [
        'genesis_applyDesignSystem',
        'genesis_buildDiagrams',
        'genesis_buildService',
        'genesis_deliverService',
        'genesis_getBuilds',
        'genesis_getServiceBuild',
        'genesis_listDesignSystems',
        'genesis_listKeys',
        'genesis_openBoard',
        'genesis_openKeyManager',
        'genesis_requestKey',
        'genesis_validateApplication',
        'genesis_validateService',
        'genesis_writeKeyToEnvFile',
      ],
    );
    for (const t of list.result.tools) assert.equal(t.inputSchema.additionalProperties, false, t.name);
    assert.deepEqual((await s.request('ping')).result, {});
    assert.equal((await s.request('nope/method', {})).error.code, -32601);
    assert.equal((await s.request('tools/call', { name: 'genesis_nope', arguments: {} })).error.code, -32602);
    const old = startServer({ env: { GENESIS_API_KEY: KEY } });
    assert.equal((await old.request('initialize', { protocolVersion: '2024-11-05', capabilities: {} })).result.protocolVersion, '2024-11-05');
    const odd = startServer({ env: { GENESIS_API_KEY: KEY } });
    assert.equal((await odd.request('initialize', { protocolVersion: '1999-01-01', capabilities: {} })).result.protocolVersion, '2025-06-18');
    for (const x of [s, old, odd]) assert.equal(await x.close(), 0);
    assert.ok(s.lines.every((l) => JSON.parse(l).jsonrpc === '2.0'), 'stdout carries JSON-RPC only');
    assert.equal(requests.length, 0, 'no API call without a tool call');
  });

  test('a line that is not JSON is a parse error, the server keeps serving', async () => {
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    s.child.stdin.write('not json\n');
    assert.deepEqual((await s.request('ping')).result, {});
    assert.ok(s.lines.some((l) => JSON.parse(l).error?.code === -32700));
    await s.close();
  });
});

describe('the tools and what they send', () => {
  test('genesis_validateApplication reads the local file and sends it inline with the bearer key, nothing else', async () => {
    const dir = tempDir();
    const bp = { projectSettings: { basicSettings: { name: 'shop' } }, services: [{ serviceSettings: { serviceBasics: { name: 'orders' } } }] };
    const file = blueprintFile(dir, bp);
    respond = () => [200, { valid: true, codename: 'shop', language: 'nodejs', blueprintHash: 'h', services: ['orders'] }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_validateApplication', { blueprintPath: file, language: 'nodejs' });
    assert.equal(r.isError, false);
    assert.equal(r.data.httpStatus, 200);
    assert.equal(r.data.valid, true);
    assert.equal(requests.length, 1);
    const [q] = requests;
    assert.equal(q.method, 'POST');
    assert.equal(q.url, `${API}/validate`);
    assert.equal(q.headers.authorization, `Bearer ${KEY}`);
    assert.match(q.headers['user-agent'], /^genesis-set\/\d+\.\d+\.\d+ \(mcp\)$/);
    assert.deepEqual(q.body, { blueprint: { inline: bp }, language: 'nodejs' });
    assert.ok(!JSON.stringify(q.body).includes(dir), 'the local path is never sent');
    await s.close();
  });

  test('a relative blueprint path resolves against the folder the server runs in', async () => {
    const dir = tempDir();
    blueprintFile(dir);
    const s = await session({ env: { GENESIS_API_KEY: KEY }, cwd: dir });
    const r = await call(s, 'genesis_validateApplication', { blueprintPath: 'blueprint.json' });
    assert.equal(r.isError, false, JSON.stringify(r.data));
    assert.equal(requests.length, 1);
    await s.close();
  });

  test('genesis_validateService: whole blueprint, fragment, and exactly one source', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    const fragment = { serviceSettings: { serviceBasics: { name: 'orders' } } };
    const frag = blueprintFile(dir, fragment, 'orders.json');
    respond = () => [200, { valid: true, serviceName: 'orders', notChecked: [] }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    await call(s, 'genesis_validateService', { serviceName: 'orders', blueprintPath: file });
    await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag });
    assert.equal(requests[0].url, `${API}/validate/service`);
    assert.deepEqual(Object.keys(requests[0].body.blueprint), ['inline']);
    assert.deepEqual(requests[1].body, { serviceName: 'orders', blueprint: { fragment } });
    const both = await call(s, 'genesis_validateService', { serviceName: 'orders', blueprintPath: file, fragmentPath: frag });
    assert.equal(both.isError, true);
    assert.equal(both.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    const none = await call(s, 'genesis_validateService', { serviceName: 'orders' });
    assert.equal(none.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    const noName = await call(s, 'genesis_validateService', { blueprintPath: file });
    assert.match(noName.data.error.message, /"serviceName" is required/);
    assert.equal(requests.length, 2, 'a refused call sends nothing');
    await s.close();
  });

  test('genesis_buildService posts ONE service as a dry run with an Idempotency-Key it returns; a retry reuses it', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    respond = (q) => [202, { build: { id: 'b1', status: 'queued', services: [{ serviceName: q.body.services[0], jobId: 'j1' }] }, jobId: 'j1' }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', deployTargets: ['docker-compose', 'railway'] });
    assert.equal(r.isError, false);
    assert.equal(r.data.httpStatus, 202);
    assert.equal(r.data.jobId, 'j1');
    const [q] = requests;
    assert.equal(q.url, `${API}/builds`);
    assert.equal(q.body.dryRun, true);
    assert.deepEqual(q.body.services, ['orders']);
    assert.deepEqual(q.body.deployTargets, ['docker-compose', 'railway']);
    assert.deepEqual(Object.keys(q.body).sort(), ['blueprint', 'deployTargets', 'dryRun', 'services']);
    assert.equal(q.headers['idempotency-key'], r.data.idempotencyKey);
    assert.match(r.data.idempotencyKey, /^[0-9a-f-]{36}$/);
    await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', idempotencyKey: r.data.idempotencyKey });
    assert.equal(requests[1].headers['idempotency-key'], r.data.idempotencyKey);
    const extra = await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', push: 'direct' });
    assert.equal(extra.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    assert.match(extra.data.error.message, /unknown argument\(s\): push/);
    assert.equal(requests.length, 2);
    await s.close();
  });

  test('genesis_buildService with a target pushes (dryRun false by default); dryRun true with a target only measures', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    respond = () => [202, { build: { id: 'b2', status: 'queued', services: [{ serviceName: 'orders', jobId: 'j2' }] }, jobId: 'j2' }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const target = { provider: 'gitlab', namespace: 'acme/platform', baseBranch: 'develop' };
    const r = await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', target });
    assert.equal(r.isError, false);
    assert.deepEqual(requests[0].body.target, target);
    assert.equal(requests[0].body.dryRun, false);
    await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', target, dryRun: true });
    assert.equal(requests[1].body.dryRun, true);
    assert.deepEqual(requests[1].body.target, target);
    await s.close();
  });

  test('genesis_getBuilds passes the filters as the query; genesis_getServiceBuild reads the job', async () => {
    respond = (q) => (q.url.startsWith(`${API}/jobs/`) ? [200, { job: { id: 'j/1', status: 'running' } }] : [200, { builds: [], nextCursor: null }]);
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_getBuilds', { codename: 'shop', status: 'failed', serviceName: 'orders', since: '2026-11-01', limit: 5, cursor: 'abc' });
    assert.equal(r.isError, false);
    const u = new URL(requests[0].url, 'http://x');
    assert.equal(u.pathname, `${API}/builds`);
    assert.deepEqual(Object.fromEntries(u.searchParams), { codename: 'shop', status: 'failed', serviceName: 'orders', since: '2026-11-01', limit: '5', cursor: 'abc' });
    assert.equal(requests[0].method, 'GET');
    assert.equal(requests[0].body, undefined);
    const bad = await call(s, 'genesis_getBuilds', { status: 'done' });
    assert.equal(bad.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    const j = await call(s, 'genesis_getServiceBuild', { jobId: 'j/1' });
    assert.equal(j.data.job.status, 'running');
    assert.equal(requests[1].url, `${API}/jobs/j%2F1`);
    await s.close();
  });

  test('#9598 genesis_getServiceBuild is compact by default: a file summary instead of 2000 paths, the last 10 log lines of a succeeded job', async () => {
    // A 2000-file job the way GET /jobs/:jobId answers it (the list is capped at 2000).
    const dirs = ['src/controllers', 'src/models', 'src/routes', 'test', 'deploy/fly', 'src/a', 'src/b', 'src/c', 'src/d', 'src/e', 'src/f', 'lib'];
    const fileList = Array.from({ length: 2000 }, (_, i) => {
      const dir = i < 600 ? dirs[0] : i < 1000 ? dirs[1] : dirs[2 + (i % 10)];
      return { path: `${dir}/file-${String(i).padStart(4, '0')}-with-a-long-generated-name.js`, addedLines: i % 7, deletedLines: i % 3 === 0 ? 1 : 0 };
    });
    const logTail = Array.from({ length: 50 }, (_, i) => `2026-11-26T10:00:${String(i).padStart(2, '0')}Z line ${i}`);
    const job = (status) => ({ id: 'j1', status, serviceName: 'agentHub', addedLines: 12345, deletedLines: 67, files: 2400, fileList, fileListTruncated: true, logTail, error: status === 'failed' ? { code: 'GENESIS_BUILD_FAILED', message: 'x' } : null });
    let status = 'succeeded';
    respond = () => [200, { job: job(status) }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    // A failed assertion must not leave the server running (the test file would never end).
    try {
      const raw = JSON.stringify({ job: job('succeeded') });
      assert.ok(raw.length > 100_000, `the server answer is large (${raw.length})`);
      const msg = await s.request('tools/call', { name: 'genesis_getServiceBuild', arguments: { jobId: 'j1' } });
      const text = msg.result.content[0].text;
      assert.ok(text.length < 5000, `the default answer is small (${text.length} characters)`);
      const d = JSON.parse(text).job;
      assert.equal(d.fileList, undefined);
      assert.equal(d.fileListTruncated, undefined);
      assert.equal(d.files, 2400, 'the server counts stay');
      assert.equal(d.fileSummary.count, 2000);
      assert.equal(d.fileSummary.truncated, true);
      assert.equal(d.fileSummary.addedLines, fileList.reduce((n, f) => n + f.addedLines, 0));
      assert.equal(d.fileSummary.deletedLines, fileList.reduce((n, f) => n + (f.deletedLines ?? 0), 0));
      assert.equal(d.fileSummary.topDirs.length, 10);
      assert.deepEqual(d.fileSummary.topDirs.slice(0, 2).map((t) => [t.dir, t.files]), [['src/controllers/', 600], ['src/models/', 400]]);
      const counted = (dir) => fileList.filter((f) => f.path.startsWith(dir));
      for (const t of d.fileSummary.topDirs) {
        assert.equal(t.files, counted(t.dir).length, t.dir);
        assert.equal(t.addedLines, counted(t.dir).reduce((n, f) => n + f.addedLines, 0), t.dir);
      }
      assert.ok(d.fileSummary.topDirs.every((t, i, a) => i === 0 || a[i - 1].files >= t.files), 'most files first');
      assert.deepEqual(d.logTail, logTail.slice(-10));
      assert.equal(d.logLinesOmitted, 40);
      assert.equal(requests[0].url, `${API}/jobs/j1`, 'nothing of the view is sent to the server');

      // A page of the list, narrowed to a folder, walked with nextOffset.
      const p1 = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1', includeFiles: true, filesPrefix: 'src/models/', filesLimit: 150 })).data.job;
      assert.equal(p1.filesTotal, 400);
      assert.equal(p1.fileList.length, 150);
      assert.ok(p1.fileList.every((f) => f.path.startsWith('src/models/')));
      assert.deepEqual(p1.fileList[0], counted('src/models/')[0]);
      assert.equal(p1.nextOffset, 150);
      const p3 = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1', filesPrefix: 'src/models/', filesOffset: 300, filesLimit: 150 })).data.job;
      assert.equal(p3.fileList.length, 100);
      assert.deepEqual(p3.fileList.at(-1), counted('src/models/').at(-1));
      assert.equal(p3.nextOffset, null);
      const all = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1', includeFiles: true })).data.job;
      assert.equal(all.fileList.length, 200, 'default page');
      assert.equal(all.filesTotal, 2000);
      assert.equal(all.nextOffset, 200);
      assert.equal(requests.length, 4);
      assert.ok(requests.every((r) => r.url === `${API}/jobs/j1`), 'paging is local');
      // Paging edges: an offset at or past the end and a prefix that matches nothing answer an
      // empty last page, never the whole list or its last entry.
      for (const filesOffset of [2000, 5000]) {
        const past = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1', filesOffset })).data.job;
        assert.deepEqual([past.fileList, past.filesTotal, past.filesOffset, past.nextOffset], [[], 2000, filesOffset, null], `offset ${filesOffset}`);
      }
      const none = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1', filesPrefix: 'no/such/folder/' })).data.job;
      assert.deepEqual([none.fileList, none.filesTotal, none.nextOffset], [[], 0, null], 'a prefix with no match');

      // includeLog keeps the whole tail; a failed job keeps it by default.
      assert.deepEqual((await call(s, 'genesis_getServiceBuild', { jobId: 'j1', includeLog: true })).data.job.logTail, logTail);
      status = 'failed';
      const failed = (await call(s, 'genesis_getServiceBuild', { jobId: 'j1' })).data.job;
      assert.deepEqual(failed.logTail, logTail);
      assert.equal(failed.logLinesOmitted, undefined);
      assert.equal(failed.error.code, 'GENESIS_BUILD_FAILED');

      // Bad paging arguments are refused before any call.
      const before = requests.length;
      for (const bad of [{ filesLimit: 0 }, { filesLimit: 2001 }, { filesOffset: -1 }, { filesLimit: 2.5 }]) {
        const r = await call(s, 'genesis_getServiceBuild', { jobId: 'j1', ...bad });
        assert.equal(r.data.error.code, 'GENESIS_BAD_ARGUMENTS', JSON.stringify(bad));
      }
      assert.equal(requests.length, before);
      await s.close();
    } finally {
      if (s.child.exitCode === null) s.child.kill();
    }

    // Folders: the first two levels, the first, or "." for a root file; a binary file (null lines) counts 0.
    const { serviceBuildView } = await import(pathToFileURL(path.join(PKG_DIR, 'mcp', 'tools.mjs')).href);
    const v = serviceBuildView({ status: 'running', fileList: [{ path: 'README.md', addedLines: 3, deletedLines: null }, { path: 'src/index.js', addedLines: 2, deletedLines: 1 }, { path: 'src/a/b/c.js', addedLines: 1, deletedLines: 0 }], fileListTruncated: false, logTail: ['a'] });
    assert.deepEqual(v.fileSummary, { count: 3, truncated: false, addedLines: 6, deletedLines: 1, topDirs: [{ dir: '.', files: 1, addedLines: 3, deletedLines: 0 }, { dir: 'src/', files: 1, addedLines: 2, deletedLines: 1 }, { dir: 'src/a/', files: 1, addedLines: 1, deletedLines: 0 }] });
    assert.equal(serviceBuildView({ status: 'failed', fileList: null, logTail: [] }).fileSummary, null);
  });

  test('#9622 genesis_validateService answers a large invalid fragment small, every error and warning code present', async () => {
    const dir = tempDir();
    const frag = blueprintFile(dir, { serviceSettings: { serviceBasics: { name: 'orders' } } }, 'orders.json');
    const errors = Array.from({ length: 120 }, (_, i) => ({ path: `project.services.{orders}.dataObjects[${i}]`, code: ['INVALID_ENUM_VALUE', 'REQUIRED_FIELD_MISSING', 'TYPE_MISMATCH'][i % 3], message: `error ${i} with a long explanation of what is wrong and how to fix it`.repeat(2) }));
    const warnings = Array.from({ length: 300 }, (_, i) => ({ path: `project.services.{orders}.businessLogic[${i}]`, code: `W_${i % 4}`, message: `warning ${i % 4}: the same advice for every api of the service, repeated` }));
    const notChecked = Array.from({ length: 80 }, (_, i) => ({ code: 'GENESIS_NOT_CHECKED', context: i % 2 ? 'service' : 'authentication', reference: `ref${i % 30}`, path: `project.services.{orders}.x[${i}]`, reason: i % 2 ? 'TARGET_SERVICE_NOT_FOUND' : 'ROLE_NOT_FOUND', message: `the reference ref${i % 30} lives outside the fragment` }));
    const answer = { valid: false, serviceName: 'orders', scope: 'fragment', codename: '', language: 'nodejs', blueprintHash: 'h', errors, warnings, notChecked, error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'Service "orders" failed validation (120 errors)' } };
    respond = () => [422, answer];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    try {
      const msg = await s.request('tools/call', { name: 'genesis_validateService', arguments: { serviceName: 'orders', fragmentPath: frag } });
      const text = msg.result.content[0].text;
      assert.ok(!text.includes('\n'), 'compact JSON: one line');
      const raw = JSON.stringify(answer, null, 2);
      assert.ok(text.length * 4 < raw.length, `the view is small (${text.length} of ${raw.length} characters)`);
      const v = JSON.parse(text);
      assert.equal(msg.result.isError, true);
      assert.equal(v.httpStatus, 422);
      assert.equal(v.error.code, 'GENESIS_BLUEPRINT_INVALID');
      assert.equal(v.errorsTotal, 120);
      assert.equal(v.errors.length, 50);
      assert.deepEqual(v.errors[0], errors[0], 'an error is answered in full');
      assert.equal(v.nextErrorsOffset, 50);
      assert.deepEqual(v.errorCodes, [{ code: 'INVALID_ENUM_VALUE', count: 40 }, { code: 'REQUIRED_FIELD_MISSING', count: 40 }, { code: 'TYPE_MISMATCH', count: 40 }]);
      assert.equal(v.warnings, undefined);
      assert.equal(v.warningsTotal, 300);
      assert.deepEqual(v.warningsByCode.map((w) => [w.code, w.count, w.paths.length]), [['W_0', 75, 5], ['W_1', 75, 5], ['W_2', 75, 5], ['W_3', 75, 5]]);
      assert.equal(v.warningsByCode[1].message, warnings[1].message);
      assert.deepEqual(v.warningsByCode[0].paths, warnings.filter((w) => w.code === 'W_0').slice(0, 5).map((w) => w.path));
      assert.equal(v.notChecked, undefined);
      assert.equal(v.notCheckedTotal, 80);
      const svc = v.notCheckedByContext.find((g) => g.context === 'service');
      assert.deepEqual([svc.count, svc.references.length, svc.referencesTotal, svc.reasons], [40, 15, 15, ['TARGET_SERVICE_NOT_FOUND']]);

      // The full lists on request, and the next page of errors.
      const full = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, includeWarnings: true, includeNotChecked: true, errorsOffset: 100, errorsLimit: 50 });
      assert.deepEqual(full.data.warnings, warnings);
      assert.deepEqual(full.data.notChecked, notChecked);
      assert.equal(full.data.warningsByCode, undefined);
      assert.deepEqual(full.data.errors, errors.slice(100));
      assert.equal(full.data.errorsOffset, 100);
      assert.equal(full.data.nextErrorsOffset, null);
      const bad = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, errorsLimit: 0 });
      assert.equal(bad.data.error.code, 'GENESIS_BAD_ARGUMENTS');
      assert.equal(requests.length, 2, 'a refused call sends nothing');
      await s.close();
    } finally {
      if (s.child.exitCode === null) s.child.kill();
    }
  });

  test('#9622 genesis_validateApplication lifts a 422 out of error.details and groups the warnings of a 200', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    const warnings = [
      { path: 'a', code: 'W', message: 'm' },
      { path: 'b', code: 'W', message: 'm' },
    ];
    respond = () => (requests.length === 1
      ? [200, { valid: true, codename: 'shop', language: 'nodejs', blueprintHash: 'h', services: ['orders'], warnings }]
      : [422, { valid: false, error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'The blueprint failed validation (1 error)', details: { errors: [{ path: 'p', code: 'E', message: 'bad' }], warnings } } }]);
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    after(() => { if (s.child.exitCode === null) s.child.kill(); });
    const ok = await call(s, 'genesis_validateApplication', { blueprintPath: file });
    assert.equal(ok.data.valid, true);
    assert.deepEqual(ok.data.services, ['orders']);
    assert.equal(ok.data.warningsTotal, 2);
    assert.deepEqual(ok.data.warningsByCode, [{ code: 'W', count: 2, paths: ['a', 'b'], message: 'm' }]);
    const bad = await call(s, 'genesis_validateApplication', { blueprintPath: file });
    assert.equal(bad.isError, true);
    assert.deepEqual(bad.data.error, { code: 'GENESIS_BLUEPRINT_INVALID', message: 'The blueprint failed validation (1 error)' });
    assert.deepEqual(bad.data.errors, [{ path: 'p', code: 'E', message: 'bad' }]);
    assert.equal(bad.data.errorsTotal, 1);
    assert.equal(bad.data.errorCodes, undefined, 'every error is on the page');
    assert.deepEqual(bad.data.warningsByCode, [{ code: 'W', count: 2, paths: ['a', 'b'], message: 'm' }]);
    await s.close();
  });

  test('#9631 #9632 #9633 genesis_buildService sends buildOptions only when given, and checks them first', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    respond = () => [202, { build: { id: 'b3', status: 'queued', services: [{ serviceName: 'orders', jobId: 'j3' }] }, jobId: 'j3' }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    after(() => { if (s.child.exitCode === null) s.child.kill(); });
    await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders' });
    assert.equal('buildOptions' in requests[0].body, false);
    const options = { stripComments: false, includeUnitTests: true };
    await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', buildOptions: options });
    assert.deepEqual(requests[1].body.buildOptions, options);
    // #9633: the runtime-package opt-out is a known option.
    await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', buildOptions: { runtimePackage: false } });
    assert.deepEqual(requests[2].body.buildOptions, { runtimePackage: false });
    for (const buildOptions of [{ minify: true }, { stripComments: 'no' }, { runtimePackage: 'off' }]) {
      const r = await call(s, 'genesis_buildService', { blueprintPath: file, serviceName: 'orders', buildOptions });
      assert.equal(r.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    }
    assert.equal(requests.length, 3, 'a refused call sends nothing');
    await s.close();
  });

  test('design systems: the list (theme filter is local), and apply writes design/DESIGN_SYSTEM.md of the project', async () => {
    const rows = [
      { slug: 'airy', name: 'Airy', tagline: 'light and calm', theme: 'light', summary: 's', similarBrands: [], colors: [], bytes: 10 },
      { slug: 'nightowl', name: 'Night Owl', tagline: 'dark ops', theme: 'dark', summary: 's', similarBrands: [], colors: [], bytes: 12 },
    ];
    respond = (q) => {
      if (q.url === `${API}/design-systems`) return [200, { designSystems: rows, count: 2, catalogVersion: 'abc123' }];
      if (q.url === `${API}/design-systems/nightowl`) return [200, { designSystem: { ...rows[1], markdown: '# Night Owl \u2014 Style Reference\r\n\r\nTokens.\r\n' } }];
      return [404, { error: { code: 'GENESIS_DESIGN_SYSTEM_NOT_FOUND', message: 'no such design system' } }];
    };
    const root = tempDir();
    fs.mkdirSync(path.join(root, '.genesis'));
    fs.writeFileSync(path.join(root, '.genesis', 'project.json'), JSON.stringify({ id: 'proj-1234abcd', name: 'shop' }));
    const sub = path.join(root, 'web');
    fs.mkdirSync(sub);
    const s = await session({ env: { GENESIS_API_KEY: KEY }, cwd: sub });
    const all = await call(s, 'genesis_listDesignSystems', {});
    assert.equal(all.data.count, 2);
    assert.equal(all.data.compact, true);
    assert.deepEqual(Object.keys(all.data.designSystems[0]), ['slug', 'name', 'tagline', 'theme', 'similarBrands', 'colors'], 'the compact row');
    const short = await call(s, 'genesis_listDesignSystems', { slugs: ['nightowl'] });
    assert.equal(short.data.compact, false);
    assert.equal(short.data.designSystems[0].summary, 's');
    const dark = await call(s, 'genesis_listDesignSystems', { theme: 'dark' });
    assert.deepEqual(dark.data.designSystems.map((d) => d.slug), ['nightowl']);
    assert.equal(dark.data.count, 1);
    assert.equal(requests[2].url, `${API}/design-systems`, 'the filter is not sent');

    const applied = await call(s, 'genesis_applyDesignSystem', { slug: 'nightowl' });
    assert.equal(applied.isError, false);
    assert.equal(applied.data.applied.slug, 'nightowl');
    const file = path.join(root, 'design', 'DESIGN_SYSTEM.md');
    assert.equal(fs.realpathSync(applied.data.applied.file), fs.realpathSync(file));
    const text = fs.readFileSync(file, 'utf8');
    assert.match(text, /^<!-- genesis design system: nightowl \(Night Owl\), applied \d{4}-\d{2}-\d{2} by genesis_applyDesignSystem\./);
    assert.ok(text.endsWith('# Night Owl \u2014 Style Reference\n\nTokens.\n'), 'the markdown follows the marker, with LF line ends');
    assert.equal(JSON.stringify(applied.data).includes('Tokens.'), false, 'the text stays in the file');

    const missing = await call(s, 'genesis_applyDesignSystem', { slug: 'nope' });
    assert.equal(missing.data.error.code, 'GENESIS_DESIGN_SYSTEM_NOT_FOUND');
    const bad = await call(s, 'genesis_applyDesignSystem', { slug: '../x' });
    assert.equal(bad.data.error.code, 'GENESIS_BAD_ARGUMENTS');
    await s.close();

    const outside = await session({ env: { GENESIS_API_KEY: KEY }, cwd: tempDir() });
    const none = await call(outside, 'genesis_applyDesignSystem', { slug: 'nightowl' });
    assert.equal(none.data.error.code, 'GENESIS_NO_PROJECT');
    await outside.close();
  });

  test('the repo source is passed through as given; the API answers that it is not available yet', async () => {
    respond = () => [422, { error: { code: 'GENESIS_BLUEPRINT_SOURCE_NOT_AVAILABLE', message: 'Reading the blueprint from a git repository is not available yet; send it inline' } }];
    const repo = { provider: 'github', repo: 'acme/shop-blueprint', ref: 'main', path: 'blueprint.json' };
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_validateApplication', { repo });
    assert.deepEqual(requests[0].body, { blueprint: { git: repo } });
    assert.equal(r.isError, true);
    assert.equal(r.data.httpStatus, 422);
    assert.equal(r.data.error.code, 'GENESIS_BLUEPRINT_SOURCE_NOT_AVAILABLE');
    const b = await call(s, 'genesis_buildService', { repo, serviceName: 'orders' });
    assert.deepEqual(requests[1].body.blueprint, { git: repo });
    assert.equal(b.data.error.code, 'GENESIS_BLUEPRINT_SOURCE_NOT_AVAILABLE');
    await s.close();
  });
});

describe('wave 4: root, delta answers and the corpus version gate (#9677 #9681 #9676)', () => {
  test('#9677 genesis_validateService sends the projectSettings and authentication of rootPath as blueprint.root, nothing else of it', async () => {
    const dir = tempDir();
    const fragment = { serviceSettings: { serviceBasics: { name: 'orders' } } };
    const frag = blueprintFile(dir, fragment, 'orders.json');
    const whole = { projectSettings: { basicSettings: { name: 'shop' } }, authentication: { accessControl: { roles: ['manager'] } }, services: [fragment], codename: 'shop' };
    const rootFile = blueprintFile(dir, whole, 'blueprint.json');
    const onlySettings = blueprintFile(dir, { projectSettings: whole.projectSettings }, 'settings.json');
    const neither = blueprintFile(dir, { services: [] }, 'neither.json');
    respond = () => [200, { valid: true, serviceName: 'orders', scope: 'fragment', blueprintHash: 'h', errors: [], warnings: [], notChecked: [] }];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    try {
      await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, rootPath: rootFile });
      assert.deepEqual(requests[0].body, {
        serviceName: 'orders',
        blueprint: { fragment, root: { projectSettings: whole.projectSettings, authentication: whole.authentication } },
      });
      await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, rootPath: onlySettings });
      assert.deepEqual(requests[1].body.blueprint.root, { projectSettings: whole.projectSettings });
      const noFragment = await call(s, 'genesis_validateService', { serviceName: 'orders', blueprintPath: rootFile, rootPath: rootFile });
      assert.equal(noFragment.data.error.code, 'GENESIS_BAD_ARGUMENTS');
      assert.match(noFragment.data.error.message, /rootPath.*fragmentPath only/);
      const empty = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, rootPath: neither });
      assert.equal(empty.data.error.code, 'GENESIS_BAD_ARGUMENTS');
      assert.equal(requests.length, 2, 'a refused call sends nothing');
      await s.close();
    } finally {
      if (s.child.exitCode === null) s.child.kill();
    }
  });

  test('#9681 previousBlueprintHash sends the kept findings as previous and folds the delta for the next call; an unknown hash says so', async () => {
    const dir = tempDir();
    const frag = blueprintFile(dir, { serviceSettings: { serviceBasics: { name: 'orders' } } }, 'orders.json');
    const e = (code, p) => ({ path: p, code, message: `${code} at ${p}` });
    const nc = { code: 'GENESIS_NOT_CHECKED', context: 'service', reference: 'billing', path: 'n1', reason: 'TARGET_SERVICE_NOT_FOUND', message: 'outside' };
    const full1 = { valid: false, serviceName: 'orders', scope: 'fragment', blueprintHash: 'h1', errors: [e('E1', 'a'), e('E2', 'b')], warnings: [e('W1', 'w')], notChecked: [nc], error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'x' } };
    // The server's delta of h2 against h1: E1 resolved, E3 new, W1 and the notChecked entry unchanged.
    const delta2 = {
      valid: false, serviceName: 'orders', scope: 'fragment', blueprintHash: 'h2', errors: [e('E3', 'c')], warnings: [], notChecked: [],
      delta: { previousBlueprintHash: 'h1', totals: { errors: 2, warnings: 1, notChecked: 1 }, unchanged: { errors: 1, warnings: 1, notChecked: 1 }, resolved: { errors: [e('E1', 'a')], warnings: [], notChecked: [] } },
      error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'x' },
    };
    const answers = [full1, delta2, { ...delta2, blueprintHash: 'h3', errors: [], delta: { ...delta2.delta, previousBlueprintHash: 'h2' } }];
    respond = () => [422, answers[requests.length - 1] ?? full1];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    try {
      const first = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag });
      assert.equal(requests[0].body.previous, undefined, 'no hash, no previous: the call is as before');
      assert.equal(first.data.delta, undefined);
      const second = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, previousBlueprintHash: 'h1' });
      assert.deepEqual(requests[1].body.previous, { blueprintHash: 'h1', errors: full1.errors, warnings: full1.warnings, notChecked: full1.notChecked });
      assert.deepEqual(second.data.errors, [e('E3', 'c')]);
      assert.deepEqual(second.data.delta.resolved, { errors: [{ code: 'E1', path: 'a' }], warnings: [], notChecked: [] });
      assert.deepEqual(second.data.delta.unchanged, { errors: 1, warnings: 1, notChecked: 1 });
      // The next delta is computed against the FULL findings of h2: h1 minus the resolved plus the new.
      await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, previousBlueprintHash: 'h2' });
      assert.deepEqual(requests[2].body.previous, { blueprintHash: 'h2', errors: [e('E2', 'b'), e('E3', 'c')], warnings: [e('W1', 'w')], notChecked: [nc] });
      const unknown = await call(s, 'genesis_validateService', { serviceName: 'orders', fragmentPath: frag, previousBlueprintHash: 'nope' });
      assert.equal(requests[3].body.previous, undefined);
      assert.match(unknown.data.deltaNote, /no answer of genesis_validateService with blueprintHash nope/);
      await s.close();
    } finally {
      if (s.child.exitCode === null) s.child.kill();
    }
  });

  test('#9681 a session keeps the findings of its last 20 validate answers: the 21st evicts the oldest, a re-answered hash moves to the end', async () => {
    const { createSession, keepFindings, keptFindings } = await import(pathToFileURL(path.join(PKG_DIR, 'mcp', 'session.mjs')).href);
    const tool = 'genesis_validateService';
    const answer = (h) => ({ blueprintHash: h, errors: [{ code: 'E', path: h, message: h }], warnings: [], notChecked: [] });
    const s = createSession();
    for (let i = 0; i < 20; i++) keepFindings(s, tool, 'orders', answer(`h${i}`), null);
    assert.ok(keptFindings(s, tool, 'orders', 'h0'), 'twenty answers are all kept');
    keepFindings(s, tool, 'orders', answer('h0'), null); // h0 answered again: now the newest
    keepFindings(s, tool, 'orders', answer('h20'), null); // the 21st distinct answer
    assert.equal(keptFindings(s, tool, 'orders', 'h1'), null, 'the oldest is evicted');
    assert.deepEqual(keptFindings(s, tool, 'orders', 'h0').errors, answer('h0').errors);
    assert.ok(keptFindings(s, tool, 'orders', 'h2'));
    assert.ok(keptFindings(s, tool, 'orders', 'h20'));
    assert.equal(keptFindings(s, tool, 'billing', 'h2'), null, 'kept per service');
    assert.equal(keptFindings(s, 'genesis_validateApplication', 'orders', 'h2'), null, 'kept per tool');
  });

  test('#9676 the corpus warning: once per session on an older corpus, none on an equal one; the compiler version is kept for mindset doctor', async () => {
    const corpusAt = (version) => {
      const mindSet = tempDir('genesis-set-mindset-home-');
      fs.mkdirSync(path.join(mindSet, version), { recursive: true });
      fs.writeFileSync(path.join(mindSet, version, 'openappl.json'), JSON.stringify({ __patternsVersion: version, classes: {} }));
      fs.symlinkSync(path.join(mindSet, version), path.join(mindSet, 'current'), 'junction');
      return mindSet;
    };
    const dir = tempDir();
    const file = blueprintFile(dir);
    respond = () => [200, { valid: true, codename: 'shop', language: 'nodejs', openapplVersion: '1.106.0', blueprintHash: 'h', services: ['orders'], warnings: [] }];

    const older = corpusAt('1.105.0');
    const s = await session({ env: { GENESIS_API_KEY: KEY, MIND_SET_HOME: older } });
    try {
      const msg = await s.request('tools/call', { name: 'genesis_validateApplication', arguments: { blueprintPath: file } });
      const text = msg.result.content[0].text;
      assert.ok(text.startsWith('{"corpusWarning":'), 'the warning comes first');
      const v = JSON.parse(text);
      assert.match(v.corpusWarning, /OpenAPPL 1\.105\.0; this compiler runs OpenAPPL 1\.106\.0/);
      assert.match(v.corpusWarning, /mindset update/);
      assert.equal(msg.result.isError, false, 'a warning is not an error');
      const again = await call(s, 'genesis_validateApplication', { blueprintPath: file });
      assert.equal(again.data.corpusWarning, undefined, 'once per session');
      const recorded = JSON.parse(fs.readFileSync(path.join(older, 'compiler.json'), 'utf8'));
      assert.equal(recorded.openapplVersion, '1.106.0');
      assert.match(recorded.reportedBy, /^genesis-set\//);
      await s.close();
    } finally {
      if (s.child.exitCode === null) s.child.kill();
    }

    // A new session warns again; a build answer (build.openapplVersion) is read the same way.
    respond = () => [202, { build: { id: 'b1', status: 'queued', openapplVersion: '1.106.0' }, jobId: 'j1' }];
    const s2 = await session({ env: { GENESIS_API_KEY: KEY, MIND_SET_HOME: older } });
    try {
      const built = await call(s2, 'genesis_buildService', { serviceName: 'orders', blueprintPath: file });
      assert.match(built.data.corpusWarning, /1\.105\.0/);
      await s2.close();
    } finally {
      if (s2.child.exitCode === null) s2.child.kill();
    }

    for (const version of ['1.106.0', '1.107.0']) {
      respond = () => [200, { valid: true, openapplVersion: '1.106.0', blueprintHash: 'h', services: [], warnings: [] }];
      const s3 = await session({ env: { GENESIS_API_KEY: KEY, MIND_SET_HOME: corpusAt(version) } });
      try {
        const same = await call(s3, 'genesis_validateApplication', { blueprintPath: file });
        assert.equal(same.data.corpusWarning, undefined, `no warning on a ${version} corpus`);
        await s3.close();
      } finally {
        if (s3.child.exitCode === null) s3.child.kill();
      }
    }
  });
});

describe('local checks before any call', () => {
  test('a blueprint over the limit is refused locally and nothing is sent', async () => {
    const dir = tempDir();
    const big = blueprintFile(dir, { projectSettings: {}, blob: 'x'.repeat(5000) });
    const s = await session({ env: { GENESIS_API_KEY: KEY, GENESIS_MAX_BLUEPRINT_BYTES: '4096' } });
    const r = await call(s, 'genesis_validateApplication', { blueprintPath: big });
    assert.equal(r.isError, true);
    assert.equal(r.data.httpStatus, null);
    assert.equal(r.data.error.code, 'GENESIS_BLUEPRINT_TOO_LARGE');
    assert.equal(r.data.error.details.checkedLocally, true);
    assert.equal(r.data.error.details.limit, 4096);
    const b = await call(s, 'genesis_buildService', { blueprintPath: big, serviceName: 'orders' });
    assert.equal(b.data.error.code, 'GENESIS_BLUEPRINT_TOO_LARGE');
    assert.equal(requests.length, 0);
    await s.close();
  });

  test('the default limit is the server limit (10 MiB of compact JSON)', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir, { projectSettings: {}, blob: 'x'.repeat(10 * 1024 * 1024) });
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_validateApplication', { blueprintPath: file });
    assert.equal(r.data.error.code, 'GENESIS_BLUEPRINT_TOO_LARGE');
    assert.equal(r.data.error.details.limit, 10 * 1024 * 1024);
    assert.equal(requests.length, 0);
    await s.close();
  });

  test('a missing file, a file that is not JSON and a JSON array are clear local errors', async () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, 'bad.json'), '{ nope');
    fs.writeFileSync(path.join(dir, 'list.json'), '[]');
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    assert.equal((await call(s, 'genesis_validateApplication', { blueprintPath: path.join(dir, 'missing.json') })).data.error.code, 'GENESIS_BLUEPRINT_FILE_NOT_FOUND');
    assert.equal((await call(s, 'genesis_validateApplication', { blueprintPath: path.join(dir, 'bad.json') })).data.error.code, 'GENESIS_BLUEPRINT_FILE_INVALID');
    assert.equal((await call(s, 'genesis_validateApplication', { blueprintPath: path.join(dir, 'list.json') })).data.error.code, 'GENESIS_BLUEPRINT_FILE_INVALID');
    assert.equal(requests.length, 0);
    await s.close();
  });
});

describe('the API key', () => {
  test('no key: one clear error naming how to set it, and nothing is sent', async () => {
    const dir = tempDir();
    const file = blueprintFile(dir);
    const s = await session();
    for (const [name, args] of [
      ['genesis_validateApplication', { blueprintPath: file }],
      ['genesis_getBuilds', {}],
      ['genesis_getServiceBuild', { jobId: 'j1' }],
    ]) {
      const r = await call(s, name, args);
      assert.equal(r.isError, true);
      assert.equal(r.data.error.code, 'GENESIS_API_KEY_MISSING');
      assert.match(r.data.error.message, /GENESIS_API_KEY/);
      assert.match(r.data.error.message, /genesis config set-key/);
      assert.match(r.data.error.message, /portal\.genesiscompiler\.com\/keys/);
      assert.match(r.data.error.message, /Never put the key in the project folder/);
    }
    assert.equal(requests.length, 0);
    await s.close();
  });

  test('the home config file holds the key; a project-folder config or .env is never read', async () => {
    const home = makeHome();
    const project = tempDir();
    fs.mkdirSync(path.join(project, '.genesis-set'));
    fs.writeFileSync(path.join(project, '.genesis-set', 'config.json'), JSON.stringify({ apiKey: 'sk_project_folder' }));
    fs.writeFileSync(path.join(project, 'config.json'), JSON.stringify({ apiKey: 'sk_project_folder' }));
    fs.writeFileSync(path.join(project, '.env'), 'GENESIS_API_KEY=sk_project_folder\n');
    const s = await session({ env: { HOME: home }, cwd: project });
    assert.equal((await call(s, 'genesis_getBuilds', {})).data.error.code, 'GENESIS_API_KEY_MISSING');
    // stored later in the home config: picked up on the next call, no restart
    fs.mkdirSync(path.join(home, '.genesis-set'), { recursive: true });
    fs.writeFileSync(path.join(home, '.genesis-set', 'config.json'), JSON.stringify({ apiKey: 'sk_home_file' }));
    const r = await call(s, 'genesis_getBuilds', {});
    assert.equal(r.isError, false);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].headers.authorization, 'Bearer sk_home_file');
    await s.close();
  });

  test('GENESIS_API_KEY wins over the config file', async () => {
    const home = makeHome();
    fs.mkdirSync(path.join(home, '.genesis-set'));
    fs.writeFileSync(path.join(home, '.genesis-set', 'config.json'), JSON.stringify({ apiKey: 'sk_home_file' }));
    const s = await session({ env: { HOME: home, GENESIS_API_KEY: KEY } });
    await call(s, 'genesis_getBuilds', {});
    assert.equal(requests[0].headers.authorization, `Bearer ${KEY}`);
    await s.close();
  });

  test('a rejected key passes the Genesis 401 through, with a hint on how to set the right one', async () => {
    respond = () => [401, { error: { code: 'GENESIS_UNAUTHENTICATED', message: 'Genesis Compiler API authentication failed: invalid API key' } }];
    const s = await session({ env: { GENESIS_API_KEY: 'sk_wrong' } });
    const r = await call(s, 'genesis_getBuilds', {});
    assert.equal(r.isError, true);
    assert.equal(r.data.httpStatus, 401);
    assert.equal(r.data.error.code, 'GENESIS_UNAUTHENTICATED');
    assert.equal(r.data.error.message, 'Genesis Compiler API authentication failed: invalid API key');
    assert.match(r.data.hint, /GENESIS_API_KEY/);
    await s.close();
  });
});

describe('errors pass through in the Genesis shape', () => {
  test('#9622 a 422 with findings keeps its code and every finding, lifted out of error.details', async () => {
    const body = {
      valid: false,
      error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'The blueprint failed validation (1 error)', details: { errors: [{ path: 'services[0]', code: 'X', message: 'm' }], warnings: [] } },
    };
    respond = () => [422, body];
    const dir = tempDir();
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_validateApplication', { blueprintPath: blueprintFile(dir) });
    assert.equal(r.isError, true);
    assert.deepEqual(r.data, {
      httpStatus: 422,
      valid: false,
      error: { code: 'GENESIS_BLUEPRINT_INVALID', message: 'The blueprint failed validation (1 error)' },
      errorsTotal: 1,
      errors: [{ path: 'services[0]', code: 'X', message: 'm' }],
      nextErrorsOffset: null,
      warningsTotal: 0,
      warningsByCode: [],
    });
    await s.close();
  });

  test('a non-JSON answer and an unreachable API are written in the same shape', async () => {
    respond = () => [502, null, '<html>Bad gateway</html>'];
    const s = await session({ env: { GENESIS_API_KEY: KEY } });
    const r = await call(s, 'genesis_getBuilds', {});
    assert.equal(r.data.httpStatus, 502);
    assert.equal(r.data.error.code, 'GENESIS_BAD_RESPONSE');
    await s.close();
    const down = await session({ env: { GENESIS_API_KEY: KEY, GENESIS_API_BASE: 'http://127.0.0.1:9' } });
    const u = await call(down, 'genesis_getBuilds', {});
    assert.equal(u.isError, true);
    assert.equal(u.data.error.code, 'GENESIS_UNREACHABLE');
    assert.match(u.data.error.message, /could not be reached/);
    assert.doesNotMatch(u.data.error.message, /pre-release|not reachable yet/);
    await down.close();
  });

  test('a plain-http API base on a non-local host is refused: no call, no fallback to another host', async () => {
    const s = await session({ env: { GENESIS_API_KEY: KEY, GENESIS_API_BASE: 'http://api.example.com' } });
    const r = await call(s, 'genesis_getServiceBuild', { jobId: 'j1' });
    assert.equal(r.isError, true);
    assert.equal(r.data.error.code, 'GENESIS_BAD_API_BASE');
    assert.match(r.data.error.message, /plain http on a non-local host/);
    assert.equal(requests.length, 0);
    await s.close();
  });

  test('an API base given with the API path is not doubled', async () => {
    const s = await session({ env: { GENESIS_API_KEY: KEY, GENESIS_API_BASE: `${base()}/genesis/compiler/v1/` } });
    await call(s, 'genesis_getBuilds', {});
    assert.equal(requests[0].url, `${API}/builds`);
    await s.close();
  });
});

describe('closing stdin', () => {
  test('every answer is written out in full before the server exits', () => {
    // Many requests and then end of input: the server must flush every answer before it exits
    // (a process.exit on a pipe drops unwritten output; it once cut a tools/list at 8 KiB).
    const home = makeHome();
    const requests = [{ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } }];
    for (let i = 1; i <= 40; i++) requests.push({ jsonrpc: '2.0', id: i, method: 'tools/list' });
    const res = spawnSync(process.execPath, [SERVER], {
      input: requests.map((m) => JSON.stringify(m)).join('\n') + '\n',
      encoding: 'utf8',
      env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH },
      maxBuffer: 64 * 1024 * 1024,
    });
    assert.equal(res.status, 0, res.stderr);
    const answers = res.stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(answers.length, 41);
    assert.ok(res.stdout.length > 256 * 1024, `the answers are large enough to fill a pipe (${res.stdout.length} bytes)`);
    for (const a of answers.slice(1)) assert.equal(a.result.tools.length, 14);
  });
});
