// What the genesis-set MCP server keeps for one session (one server process,
// one agent conversation), in memory only:
//
//   - #9681: the full findings of the recent validate answers, by tool,
//     service and blueprintHash, so that a call naming `previousBlueprintHash`
//     sends them as `previous` and gets a delta answer (only the new and the
//     resolved findings, and the count of the unchanged ones);
//   - #9676: whether the "your local OpenAPPL corpus is older than the
//     compiler" warning was already given (once per session), and the local
//     corpus version it compares with (~/.mind-set/current/openappl.json, or
//     MIND_SET_HOME). The compiler's version is also written to
//     ~/.mind-set/compiler.json (only when that folder exists), where
//     `mindset doctor` reads it.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** How many validate answers a session keeps for delta calls. */
const KEPT_ANSWERS = 20;

export function createSession() {
  return { answers: new Map(), corpusWarned: false, localCorpus: undefined, recordedCompiler: undefined };
}

// Used when a caller runs a tool without a session of its own (tests, scripts).
const DEFAULT_SESSION = createSession();
export const sessionOf = (settings) => settings?.session ?? DEFAULT_SESSION;

// ── #9681: delta answers ────────────────────────────────────────────────

const answerKey = (tool, serviceName, hash) => `${tool}\u0000${serviceName ?? ''}\u0000${hash}`;

const listsOf = (body) => {
  const details = body?.error && typeof body.error === 'object' && body.error.details && typeof body.error.details === 'object' ? body.error.details : {};
  const pick = (k) => (Array.isArray(body?.[k]) ? body[k] : Array.isArray(details[k]) ? details[k] : []);
  return { errors: pick('errors'), warnings: pick('warnings'), notChecked: pick('notChecked') };
};

/** The full findings this session keeps under that hash, or null. */
export function keptFindings(session, tool, serviceName, hash) {
  return session.answers.get(answerKey(tool, serviceName, hash)) ?? null;
}

const findingId = (f) => `${f.code ?? ''}\u0000${f.reason ?? ''}\u0000${f.path}\u0000${f.message ?? ''}`;

/**
 * Remembers the full findings of a validate answer (the raw API answer). A
 * delta answer is folded into the findings it was computed against: those
 * minus the resolved ones plus the new ones.
 */
export function keepFindings(session, tool, serviceName, body, previous) {
  const hash = typeof body?.blueprintHash === 'string' ? body.blueprintHash : null;
  if (!hash) return;
  const now = listsOf(body);
  let full = now;
  if (body.delta && previous) {
    full = {};
    for (const k of ['errors', 'warnings', 'notChecked']) {
      const resolved = new Map();
      for (const r of body.delta.resolved?.[k] ?? []) resolved.set(findingId(r), (resolved.get(findingId(r)) ?? 0) + 1);
      const kept = (previous[k] ?? []).filter((f) => {
        const n = resolved.get(findingId(f)) ?? 0;
        if (n === 0) return true;
        resolved.set(findingId(f), n - 1);
        return false;
      });
      full[k] = [...kept, ...now[k]];
    }
  }
  const key = answerKey(tool, serviceName, hash);
  session.answers.delete(key);
  session.answers.set(key, full);
  while (session.answers.size > KEPT_ANSWERS) session.answers.delete(session.answers.keys().next().value);
}

// ── #9676: the corpus / compiler version gate ───────────────────────────

const VERSION = /^(\d+)\.(\d+)\.(\d+)/;

/** -1, 0 or 1; null when either is not a version. */
export function compareOpenapplVersions(a, b) {
  const x = VERSION.exec(String(a ?? ''));
  const y = VERSION.exec(String(b ?? ''));
  if (!x || !y) return null;
  for (let i = 1; i <= 3; i++) if (+x[i] !== +y[i]) return +x[i] < +y[i] ? -1 : 1;
  return 0;
}

/** The mind-set data folder (MIND_SET_HOME, or ~/.mind-set), as mind-set resolves it. */
export function mindSetHome(env = process.env) {
  if (env.MIND_SET_HOME) return path.resolve(env.MIND_SET_HOME);
  return path.join(env.HOME || env.USERPROFILE || os.homedir(), '.mind-set');
}

/** The OpenAPPL version of the installed corpus (~/.mind-set/current), or null. */
export function localCorpusVersion(env = process.env) {
  const current = path.join(mindSetHome(env), 'current');
  for (const rel of ['openappl.json', path.join('schema', 'openappl.json')]) {
    let text;
    try {
      text = fs.readFileSync(path.join(current, rel), 'utf8');
    } catch {
      continue;
    }
    const m = /"__patternsVersion"\s*:\s*"([^"]+)"/.exec(text);
    if (m) return m[1];
  }
  return null;
}

export const COMPILER_FILE = 'compiler.json';

/** Writes the compiler's version where `mindset doctor` reads it; never creates the mind-set folder. */
function recordCompilerVersion(session, env, version, reportedBy) {
  if (session.recordedCompiler === version) return;
  session.recordedCompiler = version;
  const dir = mindSetHome(env);
  try {
    if (!fs.statSync(dir).isDirectory()) return;
    const file = path.join(dir, COMPILER_FILE);
    try {
      if (JSON.parse(fs.readFileSync(file, 'utf8')).openapplVersion === version) return;
    } catch {
      // absent or unreadable: write it
    }
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify({ openapplVersion: version, reportedBy, reportedAt: new Date().toISOString() }, null, 2)}\n`);
    fs.renameSync(tmp, file);
  } catch {
    // a read-only or missing home: the warning below still works
  }
}

/** The OpenAPPL version an API answer names (a validate answer, a build, a job). */
export function answeredOpenapplVersion(body) {
  for (const v of [body?.openapplVersion, body?.build?.openapplVersion, body?.job?.openapplVersion]) {
    if (typeof v === 'string' && VERSION.test(v)) return v;
  }
  return null;
}

/**
 * The warning to add to this answer, or null: once per session, when the
 * local corpus is OLDER than the compiler's OpenAPPL version (none on an
 * equal or newer one, none without a local corpus).
 */
export function corpusWarningFor(session, settings, body) {
  const compiler = answeredOpenapplVersion(body);
  if (!compiler) return null;
  const env = settings?.env ?? process.env;
  recordCompilerVersion(session, env, compiler, settings?.userAgent ?? 'genesis-set');
  if (session.corpusWarned) return null;
  if (session.localCorpus === undefined) session.localCorpus = localCorpusVersion(env);
  const local = session.localCorpus;
  if (!local || compareOpenapplVersions(local, compiler) !== -1) return null;
  session.corpusWarned = true;
  return (
    `Your local OpenAPPL corpus (mind-set, ${path.join(mindSetHome(env), 'current')}) is OpenAPPL ${local}; this compiler runs OpenAPPL ${compiler}. ` +
    'Fields and rules added since are missing from the corpus you author with: run "mindset update" ' +
    '(when that keeps the version, a mind-set with this corpus is not released yet: tell the user). This warning is given once per session.'
  );
}
