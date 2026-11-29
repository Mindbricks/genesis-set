// The genesis_* tools of the genesis-set MCP server and what each one sends.
//
//   genesis_validateApplication  POST /validate
//   genesis_validateService      POST /validate/service
//   genesis_buildService         POST /builds (exactly one service)
//   genesis_getBuilds            GET  /builds
//   genesis_getServiceBuild      GET  /jobs/:jobId
//   genesis_listDesignSystems    GET  /design-systems
//   genesis_applyDesignSystem    GET  /design-systems/:slug, written to design/DESIGN_SYSTEM.md
//   genesis_deliverService       GET  /jobs/:jobId/archive, downloaded and applied to the local service folder
//   genesis_buildDiagrams        POST /diagrams, the whole set written to diagrams/diagrams.json of the project
//
// and the local key tools of ./key-tools.mjs (genesis_requestKey,
// genesis_listKeys, genesis_openKeyManager, genesis_writeKeyToEnvFile), which
// never call the API and work without a Genesis API key.
//
// A tool sends the blueprint (read from the local file and sent inline, or the
// repository source passed through as given) and the parameters its schema
// names, nothing else: unknown arguments are refused before any call.

import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { readLocalJson, LocalBlueprintError } from './blueprint.mjs';
import { callGenesis, downloadGenesis, genesisError } from './client.mjs';
import { applyDelivery, planDelivery, planSummary } from './deliver.mjs';
import { ArchiveError, readTarGz } from './tar-read.mjs';

/** The largest archive genesis_deliverService downloads (gzip bytes). */
const MAX_ARCHIVE_BYTES = 300 * 1024 * 1024;
import { missingKeyMessage } from './config.mjs';
import { KEY_TOOLS, isKeyTool, runKeyTool } from './key-tools.mjs';
import { findProject } from './project.mjs';
import { DIAGRAMS_FILE } from './board-diagrams.mjs';
import { corpusWarningFor, keepFindings, keptFindings, sessionOf } from './session.mjs';

/** genesis_getServiceBuild (#9598): the file-list page and the log lines a succeeded job keeps by default. */
const FILES_LIMIT_DEFAULT = 200;
const FILES_LIMIT_MAX = 2000;
const TOP_DIRS = 10;
const SUCCEEDED_LOG_LINES = 10;

/** The folder a path counts under in topDirs: its first two folders, its first, or "." (the repo root). */
function topDirOf(p) {
  const parts = String(p).split('/');
  if (parts.length >= 3) return `${parts[0]}/${parts[1]}/`;
  if (parts.length === 2) return `${parts[0]}/`;
  return '.';
}

const lines = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/**
 * The job as genesis_getServiceBuild answers it (#9598). The server answer is
 * unchanged; this view keeps an agent's context small: `fileList` becomes
 * `fileSummary` unless the caller asks for a page of it, and a succeeded job
 * keeps the last lines of its log unless the caller asks for all of it.
 */
export function serviceBuildView(job, args = {}) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) return job;
  const { fileList, fileListTruncated, ...rest } = job;
  const out = { ...rest };
  const list = Array.isArray(fileList) ? fileList.filter((f) => f && typeof f.path === 'string') : null;
  if (list) {
    const dirs = new Map();
    let added = 0;
    let deleted = 0;
    for (const f of list) {
      added += lines(f.addedLines);
      deleted += lines(f.deletedLines);
      const key = topDirOf(f.path);
      const d = dirs.get(key) ?? { dir: key, files: 0, addedLines: 0, deletedLines: 0 };
      d.files += 1;
      d.addedLines += lines(f.addedLines);
      d.deletedLines += lines(f.deletedLines);
      dirs.set(key, d);
    }
    const topDirs = [...dirs.values()]
      .sort((a, b) => b.files - a.files || (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0))
      .slice(0, TOP_DIRS);
    out.fileSummary = { count: list.length, truncated: fileListTruncated === true, addedLines: added, deletedLines: deleted, topDirs };
    const wantFiles =
      args.includeFiles === true ||
      (args.includeFiles !== false && (args.filesPrefix !== undefined || args.filesOffset !== undefined || args.filesLimit !== undefined));
    if (wantFiles) {
      const matching = args.filesPrefix ? list.filter((f) => f.path.startsWith(args.filesPrefix)) : list;
      const offset = args.filesOffset ?? 0;
      const page = matching.slice(offset, offset + (args.filesLimit ?? FILES_LIMIT_DEFAULT));
      out.fileList = page;
      out.filesTotal = matching.length;
      out.filesOffset = offset;
      out.nextOffset = offset + page.length < matching.length ? offset + page.length : null;
    }
  } else if (fileList === null) {
    out.fileSummary = null;
  }
  if (rest.status === 'succeeded' && Array.isArray(rest.logTail) && args.includeLog !== true && rest.logTail.length > SUCCEEDED_LOG_LINES) {
    out.logTail = rest.logTail.slice(-SUCCEEDED_LOG_LINES);
    out.logLinesOmitted = rest.logTail.length - SUCCEEDED_LOG_LINES;
  }
  return out;
}

const ERRORS_LIMIT_DEFAULT = 50;
const ERRORS_LIMIT_MAX = 1000;
const WARNING_PATHS = 5;
const NOT_CHECKED_REFERENCES = 20;

/** Counts of a list by one key, in first-seen order (the order the validator reported them). */
function groupBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    const g = groups.get(key);
    if (g) g.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const findingsOf = (v) => (Array.isArray(v) ? v.filter((f) => f && typeof f === 'object') : null);

/**
 * The answer of genesis_validateApplication / genesis_validateService as the
 * tool gives it (#9622). The API answer itself is unchanged; this view keeps
 * an agent's context small, and never hides a finding's kind:
 *
 *   - errors: in full, the first 50 (`errorsOffset` / `errorsLimit` page them),
 *     with `errorsTotal`, `nextErrorsOffset` and, when a page leaves some out,
 *     `errorCodes` ({ code, count } of every error);
 *   - warnings: grouped by code ({ code, count, paths: the first 5, message: the
 *     first }) under `warningsByCode`, with `warningsTotal`; `includeWarnings`
 *     answers the whole list as `warnings`;
 *   - notChecked (a fragment check): grouped by context ({ context, count,
 *     references: the distinct references, at most 20, referencesTotal })
 *     under `notCheckedByContext`, with `notCheckedTotal`; `includeNotChecked`
 *     answers the whole list.
 *
 * A 422 of POST /validate carries its findings in `error.details`; the view
 * lifts them to the top level and leaves `error` with its code and message.
 *
 * #9681: a delta answer (the call named `previousBlueprintHash`) holds only
 * the NEW findings in these lists; its `delta` block (totals, unchanged
 * counts, resolved findings) is passed through, the resolved findings as
 * { code, path } only.
 */
export function validationView(body, args = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const out = { ...body };
  const details = body.error && typeof body.error === 'object' ? body.error.details : undefined;
  const fromDetails = details && typeof details === 'object' && !Array.isArray(details) ? details : {};
  const errors = findingsOf(body.errors) ?? findingsOf(fromDetails.errors);
  const warnings = findingsOf(body.warnings) ?? findingsOf(fromDetails.warnings);
  if (body.error && typeof body.error === 'object' && (fromDetails.errors !== undefined || fromDetails.warnings !== undefined)) {
    const { errors: _e, warnings: _w, ...restDetails } = fromDetails;
    const { details: _d, ...error } = body.error;
    out.error = Object.keys(restDetails).length ? { ...error, details: restDetails } : error;
  }

  if (errors) {
    const offset = args.errorsOffset ?? 0;
    const limit = args.errorsLimit ?? ERRORS_LIMIT_DEFAULT;
    const page = errors.slice(offset, offset + limit);
    out.errorsTotal = errors.length;
    out.errors = page;
    if (offset > 0) out.errorsOffset = offset;
    out.nextErrorsOffset = offset + page.length < errors.length ? offset + page.length : null;
    if (page.length < errors.length) {
      out.errorCodes = [...groupBy(errors, (f) => f.code ?? 'UNSPECIFIED')].map(([code, list]) => ({ code, count: list.length }));
    }
  }

  if (warnings) {
    out.warningsTotal = warnings.length;
    if (args.includeWarnings === true) {
      out.warnings = warnings;
    } else {
      delete out.warnings;
      out.warningsByCode = [...groupBy(warnings, (f) => f.code ?? 'UNSPECIFIED')].map(([code, list]) => ({
        code,
        count: list.length,
        paths: list.slice(0, WARNING_PATHS).map((f) => f.path),
        message: list[0].message,
      }));
    }
  }

  if (body.delta && typeof body.delta === 'object') {
    const r = body.delta.resolved ?? {};
    const brief = (list) => (Array.isArray(list) ? list.map((f) => ({ code: f.reason ?? f.code ?? null, path: f.path })) : []);
    out.delta = { ...body.delta, resolved: { errors: brief(r.errors), warnings: brief(r.warnings), notChecked: brief(r.notChecked) } };
  }

  const notChecked = findingsOf(body.notChecked);
  if (notChecked) {
    out.notCheckedTotal = notChecked.length;
    if (args.includeNotChecked !== true) {
      delete out.notChecked;
      out.notCheckedByContext = [...groupBy(notChecked, (f) => f.context ?? 'unknown')].map(([context, list]) => {
        const refs = [...new Set(list.map((f) => f.reference).filter((r) => typeof r === 'string' && r))];
        return {
          context,
          count: list.length,
          references: refs.slice(0, NOT_CHECKED_REFERENCES),
          referencesTotal: refs.length,
          reasons: [...new Set(list.map((f) => f.reason).filter(Boolean))],
        };
      });
    }
  }
  return out;
}

function checkErrorsPage(args) {
  if (args.errorsOffset !== undefined && args.errorsOffset < 0) throw new ArgumentError('"errorsOffset" must be 0 or more');
  if (args.errorsLimit !== undefined && (args.errorsLimit < 1 || args.errorsLimit > ERRORS_LIMIT_MAX)) {
    throw new ArgumentError(`"errorsLimit" must be between 1 and ${ERRORS_LIMIT_MAX}`);
  }
}

/** The file the chosen design system is written to, and the marker line it starts with. */
export const DESIGN_SYSTEM_FILE = path.join('design', 'DESIGN_SYSTEM.md');
export const DESIGN_SYSTEM_MARKER = '<!-- genesis design system:';
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

const REPO_SOURCE = {
  type: 'object',
  description:
    'The blueprint in a git repository: { "provider": "github" | "gitlab", "repo": "<owner>/<name>", "ref": "<branch, tag or sha>", "path": "<file in the repo>" }. ' +
    'Passed to the API as it is. Not available yet: the API answers GENESIS_BLUEPRINT_SOURCE_NOT_AVAILABLE until reading from git ships; use blueprintPath.',
  properties: {
    provider: { type: 'string', enum: ['github', 'gitlab'] },
    repo: { type: 'string' },
    ref: { type: 'string' },
    path: { type: 'string' },
  },
};
const BLUEPRINT_PATH = {
  type: 'string',
  description:
    'Path of the blueprint JSON file on this machine (absolute, or relative to the folder the agent was started in). The file is read locally, size-checked and sent inline.',
};
const LANGUAGE = {
  type: 'string',
  description: 'Build language (default nodejs). The API answers GENESIS_LANGUAGE_NOT_ALLOWED for a language it has not enabled.',
};
const SERVICE_NAME = { type: 'string', description: 'The service name as the blueprint writes it (serviceSettings.serviceBasics.name).' };
const PREVIOUS_HASH = {
  type: 'string',
  description:
    'The blueprintHash of an earlier answer of this tool (same service) in this session: the answer then lists only the NEW findings, ' +
    'with delta { previousBlueprintHash, totals, unchanged: counts, resolved: { errors, warnings, notChecked } as { code, path } }. ' +
    'A hash this session has not answered gives the full answer and deltaNote.',
};
const DELTA_DOC =
  ' Pass the blueprintHash of your last answer as previousBlueprintHash to get only what changed since then (delta: new findings in the lists, resolved ones and the unchanged counts in delta).';

const API_TOOLS = [
  {
    name: 'genesis_validateApplication',
    title: 'Validate a blueprint with Genesis',
    description:
      'Validate a whole OpenAPPL blueprint with the Genesis compiler (POST /validate). Free and rate limited. ' +
      'Answers valid: true with the codename and the services Genesis would build, or a 422 GENESIS_BLUEPRINT_INVALID with the errors. ' +
      'The answer is compact: errors in full up to 50 (errorsTotal; errorsOffset / errorsLimit page them, nextErrorsOffset; errorCodes counts every code when a page leaves some out), warnings grouped by code as warningsByCode { code, count, paths: the first 5, message } with warningsTotal (includeWarnings: true answers every warning)' + '. ' +
      'openapplVersion names the OpenAPPL version the compiler runs.' + DELTA_DOC + ' ' +
      'Give exactly one of blueprintPath or repo.',
    inputSchema: {
      type: 'object',
      properties: {
        blueprintPath: BLUEPRINT_PATH,
        repo: REPO_SOURCE,
        language: LANGUAGE,
        services: { type: 'array', items: { type: 'string' }, description: 'Only check that these services exist and can be built (default: all).' },
        errorsOffset: { type: 'integer', minimum: 0, description: 'First error of the page (default 0); pass nextErrorsOffset back for the next page.' },
        errorsLimit: { type: 'integer', minimum: 1, maximum: ERRORS_LIMIT_MAX, description: `Errors per page (default ${ERRORS_LIMIT_DEFAULT}, at most ${ERRORS_LIMIT_MAX}).` },
        includeWarnings: { type: 'boolean', description: 'Answer every warning (warnings) instead of warningsByCode.' },
        previousBlueprintHash: PREVIOUS_HASH,
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_validateService',
    title: 'Validate one service with Genesis',
    description:
      'Validate ONE service (POST /validate/service), from the whole blueprint (blueprintPath or repo) or from that service\'s JSON alone (fragmentPath: one entry of the blueprint\'s services list). ' +
      'A fragment check reports references it cannot see (other services, roles, user properties, providers) under notChecked, never as errors; with rootPath (a JSON file with the blueprint\'s projectSettings and authentication, the whole blueprint will do) the fragment is judged inside that root, so roles, user properties and providers are checked and a wrong one is an error. Same rate limit as genesis_validateApplication. ' +
      'The answer is compact: errors in full up to 50 (errorsTotal; errorsOffset / errorsLimit page them, nextErrorsOffset; errorCodes counts every code when a page leaves some out), warnings grouped by code as warningsByCode { code, count, paths: the first 5, message } with warningsTotal (includeWarnings: true answers every warning)' + ', ' +
      'and notChecked grouped by context as notCheckedByContext { context, count, references: at most 20, referencesTotal, reasons } with notCheckedTotal (includeNotChecked: true answers every entry). ' +
      'openapplVersion names the OpenAPPL version the compiler runs.' + DELTA_DOC + ' ' +
      'Give exactly one of blueprintPath, fragmentPath or repo.',
    inputSchema: {
      type: 'object',
      properties: {
        serviceName: SERVICE_NAME,
        blueprintPath: BLUEPRINT_PATH,
        fragmentPath: { type: 'string', description: 'Path of a JSON file holding one service (one services[] entry). Read locally and sent inline.' },
        rootPath: {
          type: 'string',
          description:
            'With fragmentPath only: a JSON file holding the blueprint\'s projectSettings and / or authentication (the whole blueprint file will do; only those two members are sent, as blueprint.root). ' +
            'Roles, user properties and providers are then judged; other services stay under notChecked.',
        },
        repo: REPO_SOURCE,
        language: LANGUAGE,
        errorsOffset: { type: 'integer', minimum: 0, description: 'First error of the page (default 0); pass nextErrorsOffset back for the next page.' },
        errorsLimit: { type: 'integer', minimum: 1, maximum: ERRORS_LIMIT_MAX, description: `Errors per page (default ${ERRORS_LIMIT_DEFAULT}, at most ${ERRORS_LIMIT_MAX}).` },
        includeWarnings: { type: 'boolean', description: 'Answer every warning (warnings) instead of warningsByCode.' },
        includeNotChecked: { type: 'boolean', description: 'Answer every notChecked entry instead of notCheckedByContext.' },
        previousBlueprintHash: PREVIOUS_HASH,
      },
      required: ['serviceName'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_buildService',
    title: 'Compile one service with Genesis',
    description:
      'Start compiling ONE service of the blueprint (POST /builds with that service). Asynchronous: answers the build and its jobId; follow it with genesis_getServiceBuild. ' +
      'With target ({ provider: "github" | "gitlab", namespace, baseBranch? }) the build pushes the service to <codename>-<service>-service in the user\'s own account, organization or GitLab group (connected in the Genesis portal; GENESIS_GIT_NOT_CONNECTED / GENESIS_GIT_RECONNECT_REQUIRED: the user connects there, then builds again), creating the repository when missing, one commit straight to the base branch. ' +
      'Without a target the build is a dry run (generated and measured, nothing pushed); dryRun: true with a target measures against the repository and writes nothing. Confirm the target with the user before the first push. A pushed service is charged 1 credit per 1000 added lines; a dry run is never charged. A 402 (GENESIS_ACCESS_REQUIRED, GENESIS_INSUFFICIENT_CREDIT) is the account plan: the user chooses a plan or tops up on the Genesis portal. ' +
      'The tool sends a fresh Idempotency-Key and returns it: to retry the SAME build after a lost answer, pass that key back. Give exactly one of blueprintPath or repo.',
    inputSchema: {
      type: 'object',
      properties: {
        serviceName: SERVICE_NAME,
        blueprintPath: BLUEPRINT_PATH,
        repo: REPO_SOURCE,
        deployTargets: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Deploy artifacts to emit into the service (deploy/<target>/): "docker-compose", "railway", "fly", "render" (the API answers GENESIS_UNKNOWN_DEPLOY_TARGET with the allowed list). Genesis never deploys.',
        },
        language: LANGUAGE,
        target: {
          type: 'object',
          description: 'Where to push: the user\'s GitHub / GitLab namespace. Omit for a dry run.',
          properties: {
            provider: { type: 'string', enum: ['github', 'gitlab'] },
            namespace: { type: 'string', description: 'The account, organization or GitLab group path (e.g. "acme/platform").' },
            baseBranch: { type: 'string', description: 'The branch to push to (default: the repository default branch, main for a new one).' },
          },
          required: ['provider', 'namespace'],
          additionalProperties: false,
        },
        dryRun: { type: 'boolean', description: 'Default: true without a target, false with one. true with a target measures against the repository and writes nothing.' },
        buildOptions: {
          type: 'object',
          description:
            'What the generated nodejs code carries. Default { stripComments: true, includeUnitTests: false, runtimePackage: true }: comments are stripped from src/**/*.ts (tool directives such as @ts-expect-error, biome-ignore, eslint-disable and license headers stay), no unit tests are shipped (npm test passes with none) and the runtime is the npm package @mindbricks/genesis-common at one exact version instead of a src/common/ copy (a build that cannot pin a published version copies it; the job says why in runtimeMode). ' +
            'Pass stripComments: false to keep the comments, includeUnitTests: true to ship the generated tests and the runtime\'s own suites, runtimePackage: false to copy the runtime into src/common/. Nodejs builds only: another language answers GENESIS_BUILD_OPTION_NOT_SUPPORTED.',
          properties: {
            stripComments: { type: 'boolean', description: 'Strip comments from src/**/*.ts (default true).' },
            includeUnitTests: { type: 'boolean', description: 'Ship the generated unit tests and the runtime suites (default false).' },
            runtimePackage: { type: 'boolean', description: 'Depend on the runtime as the npm package (default true); false copies it into src/common/.' },
          },
          additionalProperties: false,
        },
        idempotencyKey: { type: 'string', description: 'Reuse the key a previous call returned to retry that same build; omit for a new build.' },
      },
      required: ['serviceName'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_getBuilds',
    title: 'List your Genesis builds',
    description:
      'Your builds, newest first (GET /builds), with per service the jobId, status and added / deleted lines. Pass nextCursor back as cursor for the next page.',
    inputSchema: {
      type: 'object',
      properties: {
        codename: { type: 'string', description: 'Only builds of this project codename (projectSettings.basicSettings.name).' },
        status: { type: 'string', enum: ['queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled'] },
        serviceName: { type: 'string', description: 'Only builds that include this service.' },
        since: { type: 'string', description: 'ISO 8601: builds created at or after.' },
        until: { type: 'string', description: 'ISO 8601: builds created before.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Page size (default 20, at most 100).' },
        cursor: { type: 'string', description: 'The nextCursor of the previous page.' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_getServiceBuild',
    title: 'Read one service build',
    description:
      'One service build job (GET /jobs/:jobId): status, times, added / deleted lines, files, tokens (the job credit: added lines / 1000), deploy artifacts, the archive, the error and the tail of the build log. ' +
      'Compact by default: instead of the file list (up to 2000 paths) it answers fileSummary { count, truncated, addedLines, deletedLines, topDirs: the 10 folders with the most files }, and a succeeded job keeps the last 10 log lines (a failed job keeps its whole log tail). ' +
      'includeFiles: true answers a page of the list (filesPrefix narrows it to paths under a folder, filesOffset / filesLimit page it, default 200, at most 2000) with filesTotal and nextOffset; includeLog: true keeps the whole log tail. ' +
      'Poll with a growing interval (5 s, 10 s, then 30 s) until the status is succeeded, failed, cancelled or skipped; poll with the compact default.',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'The jobId genesis_buildService or genesis_getBuilds gave.' },
        includeFiles: { type: 'boolean', description: 'Answer a page of the file list (fileList, filesTotal, nextOffset). Implied by filesPrefix, filesOffset or filesLimit.' },
        filesPrefix: { type: 'string', description: 'Only paths that start with this (e.g. "src/controllers/").' },
        filesOffset: { type: 'integer', minimum: 0, description: 'First entry of the page (default 0); pass nextOffset back for the next page.' },
        filesLimit: { type: 'integer', minimum: 1, maximum: FILES_LIMIT_MAX, description: `Entries per page (default ${FILES_LIMIT_DEFAULT}, at most ${FILES_LIMIT_MAX}).` },
        includeLog: { type: 'boolean', description: 'Keep the whole log tail of a succeeded job (default: its last 10 lines).' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_listDesignSystems',
    title: 'List the design systems',
    description:
      'The design system catalog of Genesis (GET /design-systems), compact: per system its slug, name, tagline, theme (light, dark or mixed), similar brands and two key colors. ' +
      'Pass slugs (your shortlist) for those systems with their summary and four colors; full: true gives every system in full (large). ' +
      'Use it before frontend work: propose the five that fit design/frontend-spec.md best, one reason each, and let the user pick (the genesis-design-system skill).',
    inputSchema: {
      type: 'object',
      properties: {
        theme: { type: 'string', enum: ['light', 'dark', 'mixed'], description: 'Only systems of this theme.' },
        slugs: { type: 'array', description: 'Only these systems, each with its summary and key colors.' },
        full: { type: 'boolean', description: 'Every field of every listed system (about 30k tokens for the whole catalog).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_applyDesignSystem',
    title: 'Apply a design system to the project',
    description:
      'Fetch one design system (GET /design-systems/:slug) and write it to design/DESIGN_SYSTEM.md of the current genesis project, replacing the one there. ' +
      'Only after the user picked it. Frontend work then follows that file. Answers the file written; the text itself stays in the file.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'The slug genesis_listDesignSystems gave.' } },
      required: ['slug'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_deliverService',
    title: 'Deliver a service build to this machine',
    description:
      'Download the generated tree of one succeeded service build (GET /jobs/:jobId/archive) and apply it to the local service folder with the manifest rule: ' +
      'generated files are written, generated files the build no longer makes are deleted, every other file (yours, service-files/, .git) is kept. No git command runs; the user reviews and commits. ' +
      'Default folder: <project root>/<the service repo name>. dryRun: true reports the same plan and writes nothing. ' +
      'The answer lists the files deleted and any edit of a generated file that was overwritten. Delivery is open to every Genesis account; where Genesis turned it off for the account (GENESIS_DELIVERY_NOT_ENABLED) the build stays a dry run.',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'The jobId of a succeeded service build (genesis_buildService, genesis_getBuilds).' },
        target: { type: 'string', description: 'The service folder to apply it to (default: <project root>/<service repo name>).' },
        dryRun: { type: 'boolean', description: 'Report the plan only; write nothing.' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'genesis_buildDiagrams',
    title: 'Draw the project diagrams',
    description:
      'Draw every Mermaid diagram of the blueprint with Genesis (POST /diagrams): the architecture, the data model and the event flow, each with the diagrams they open on a click (services, data objects, business APIs, topics, sagas). ' +
      'Free (no credit) and rate limited. Answers the whole set at once and writes it to diagrams/diagrams.json of the project, replacing the one there: run it again after a blueprint change to refresh the diagrams. ' +
      'The answer is a summary; the board shows the diagrams on its Diagrams tab (genesis_openBoard). A blueprint that does not validate is still drawn: the answer says valid: false with the first errors. ' +
      'Default blueprint: blueprint.json of the project. A build of the document service carries the same set (its diagrams/diagrams.json).',
    inputSchema: {
      type: 'object',
      properties: {
        blueprintPath: { ...BLUEPRINT_PATH, description: `${BLUEPRINT_PATH.description} Default: blueprint.json of the current genesis project.` },
        repo: REPO_SOURCE,
        language: LANGUAGE,
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
];

export const TOOLS = [...API_TOOLS, ...KEY_TOOLS];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

class ArgumentError extends Error {}

function checkArguments(tool, args) {
  if (args === undefined || args === null) args = {};
  if (typeof args !== 'object' || Array.isArray(args)) throw new ArgumentError('the arguments must be an object');
  const props = tool.inputSchema.properties;
  const unknown = Object.keys(args).filter((k) => !(k in props));
  if (unknown.length) throw new ArgumentError(`unknown argument(s): ${unknown.join(', ')}; allowed: ${Object.keys(props).join(', ')}`);
  for (const k of tool.inputSchema.required ?? []) {
    if (args[k] === undefined || args[k] === null || args[k] === '') throw new ArgumentError(`"${k}" is required`);
  }
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined) continue;
    const s = props[k];
    const okType =
      s.type === 'string' ? typeof v === 'string'
      : s.type === 'boolean' ? typeof v === 'boolean'
      : s.type === 'integer' ? Number.isInteger(v)
      : s.type === 'array' ? Array.isArray(v) && v.every((x) => typeof x === 'string')
      : s.type === 'object' ? Boolean(v) && typeof v === 'object' && !Array.isArray(v)
      : true;
    if (!okType) throw new ArgumentError(`"${k}" must be ${s.type === 'array' ? 'a list of strings' : `a${s.type === 'integer' ? 'n' : ''} ${s.type}`}`);
    if (s.enum && !s.enum.includes(v)) throw new ArgumentError(`"${k}" must be one of: ${s.enum.join(', ')}`);
  }
  return args;
}

/** The `blueprint` member of a request body from exactly one of the given source arguments. */
function blueprintSource(args, settings, sources) {
  const given = sources.filter((s) => args[s] !== undefined);
  if (given.length !== 1) throw new ArgumentError(`give exactly one of: ${sources.join(', ')}`);
  const [which] = given;
  if (which === 'repo') return { git: args.repo };
  const kind = which === 'fragmentPath' ? 'fragment' : 'blueprint';
  const value = readLocalJson(args[which], { maxBytes: settings.maxBlueprintBytes, kind, cwd: settings.cwd });
  return which === 'fragmentPath' ? { fragment: value } : { inline: value };
}

const BUILD_OPTION_NAMES = ['stripComments', 'includeUnitTests', 'runtimePackage'];

/** #9631 / #9632 / #9633: buildOptions names known options with true / false values, nothing else. */
function checkBuildOptions(options) {
  const unknown = Object.keys(options).filter((k) => !BUILD_OPTION_NAMES.includes(k));
  if (unknown.length) throw new ArgumentError(`unknown build option(s): ${unknown.join(', ')}; allowed: ${BUILD_OPTION_NAMES.join(', ')}`);
  for (const [k, v] of Object.entries(options)) {
    if (typeof v !== 'boolean') throw new ArgumentError(`"buildOptions.${k}" must be true or false`);
  }
}

function withDefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

/** #9677: the root members a fragment check sends (the API refuses any other). */
const ROOT_MEMBERS = ['projectSettings', 'authentication'];

function fragmentRoot(args, settings) {
  if (args.rootPath === undefined) return undefined;
  if (args.fragmentPath === undefined) throw new ArgumentError('"rootPath" goes with fragmentPath only: a whole blueprint carries its own root');
  const value = readLocalJson(args.rootPath, { maxBytes: settings.maxBlueprintBytes, kind: 'root', cwd: settings.cwd });
  const root = Object.fromEntries(ROOT_MEMBERS.filter((m) => value[m] !== undefined).map((m) => [m, value[m]]));
  if (Object.keys(root).length === 0) throw new ArgumentError(`"rootPath" holds neither ${ROOT_MEMBERS.join(' nor ')}`);
  return root;
}

/**
 * #9681: a validate call with its delta. The kept findings of the named
 * answer go as `previous`; the full findings of this answer are kept for the
 * next call. Returns the tool's answer (the compact view).
 */
async function validateCall(tool, route, args, settings, signal, body) {
  const session = sessionOf(settings);
  const kept = args.previousBlueprintHash ? keptFindings(session, tool, args.serviceName, args.previousBlueprintHash) : null;
  const previous = kept ? { blueprintHash: args.previousBlueprintHash, ...kept } : undefined;
  const res = await callGenesis(settings, route, { method: 'POST', body: withDefined({ ...body, previous }), signal });
  if (res.body && typeof res.body === 'object') keepFindings(session, tool, args.serviceName, res.body, kept);
  const view = validationView(res.body, args);
  if (args.previousBlueprintHash && !kept && view && typeof view === 'object') {
    view.deltaNote = `This session has no answer of ${tool} with blueprintHash ${args.previousBlueprintHash}${args.serviceName ? ` for ${args.serviceName}` : ''}: this is the full answer. Pass its blueprintHash next time.`;
  }
  return { ...res, body: view };
}

const HANDLERS = {
  async genesis_validateApplication(args, settings, signal) {
    checkErrorsPage(args);
    const body = withDefined({
      blueprint: blueprintSource(args, settings, ['blueprintPath', 'repo']),
      language: args.language,
      services: args.services,
    });
    return validateCall('genesis_validateApplication', '/validate', args, settings, signal, body);
  },
  async genesis_validateService(args, settings, signal) {
    checkErrorsPage(args);
    const root = fragmentRoot(args, settings);
    const source = blueprintSource(args, settings, ['blueprintPath', 'fragmentPath', 'repo']);
    const body = withDefined({
      serviceName: args.serviceName,
      blueprint: root ? { ...source, root } : source,
      language: args.language,
    });
    return validateCall('genesis_validateService', '/validate/service', args, settings, signal, body);
  },
  async genesis_buildService(args, settings, signal) {
    if (args.buildOptions !== undefined) checkBuildOptions(args.buildOptions);
    const idempotencyKey = args.idempotencyKey ?? randomUUID();
    const body = withDefined({
      blueprint: blueprintSource(args, settings, ['blueprintPath', 'repo']),
      services: [args.serviceName],
      language: args.language,
      deployTargets: args.deployTargets,
      target: args.target,
      dryRun: args.dryRun ?? !args.target,
      buildOptions: args.buildOptions,
    });
    const res = await callGenesis(settings, '/builds', {
      method: 'POST',
      body,
      headers: { 'idempotency-key': idempotencyKey },
      signal,
    });
    return { ...res, extra: { idempotencyKey } };
  },
  async genesis_getBuilds(args, settings, signal) {
    return callGenesis(settings, '/builds', { query: args, signal });
  },
  async genesis_getServiceBuild(args, settings, signal) {
    if (args.filesOffset !== undefined && args.filesOffset < 0) throw new ArgumentError('"filesOffset" must be 0 or more');
    if (args.filesLimit !== undefined && (args.filesLimit < 1 || args.filesLimit > FILES_LIMIT_MAX)) {
      throw new ArgumentError(`"filesLimit" must be between 1 and ${FILES_LIMIT_MAX}`);
    }
    const res = await callGenesis(settings, `/jobs/${encodeURIComponent(args.jobId)}`, { signal });
    if (!res.ok || !res.body?.job || typeof res.body.job !== 'object') return res;
    return { ...res, body: { ...res.body, job: serviceBuildView(res.body.job, args) } };
  },
  async genesis_listDesignSystems(args, settings, signal) {
    const res = await callGenesis(settings, '/design-systems', { signal });
    if (!res.ok || !Array.isArray(res.body?.designSystems)) return res;
    let rows = res.body.designSystems;
    if (args.theme) rows = rows.filter((d) => d.theme === args.theme);
    if (args.slugs) rows = rows.filter((d) => args.slugs.includes(d.slug));
    const detailed = args.full === true || Boolean(args.slugs);
    const designSystems = detailed
      ? rows
      : rows.map((d) => ({
          slug: d.slug,
          name: d.name,
          tagline: d.tagline,
          theme: d.theme,
          similarBrands: d.similarBrands,
          colors: Array.isArray(d.colors) ? d.colors.slice(0, 2).map((c) => c.value) : [],
        }));
    return { ...res, body: { ...res.body, designSystems, count: designSystems.length, compact: !detailed } };
  },
  async genesis_deliverService(args, settings, signal) {
    const fail = (code, message, details) => ({ ok: false, httpStatus: null, body: genesisError(code, message, details) });
    const link = await callGenesis(settings, `/jobs/${encodeURIComponent(args.jobId)}/archive`, { signal });
    if (!link.ok) return link;
    const a = link.body?.archive;
    if (!a || typeof a.url !== 'string' || !/^[0-9a-f]{64}$/.test(String(a.sha256 ?? '')) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(String(a.root ?? ''))) {
      return fail('GENESIS_BAD_RESPONSE', 'The archive answer is missing its link, sha256 or service folder name');
    }
    const cwd = settings.cwd ?? process.cwd();
    const base = findProject(cwd)?.root ?? cwd;
    const target = args.target ? path.resolve(cwd, args.target) : path.join(base, a.root);
    if (fs.existsSync(target) && !fs.statSync(target).isDirectory()) return fail('GENESIS_BAD_ARGUMENTS', `${target} is not a folder`);
    const dl = await downloadGenesis(settings, a.url, { auth: a.auth, maxBytes: MAX_ARCHIVE_BYTES, signal });
    if (!dl.ok) return dl;
    const sha = createHash('sha256').update(dl.bytes).digest('hex');
    if (sha !== a.sha256) return fail('GENESIS_ARCHIVE_CORRUPT', 'The downloaded archive does not match its sha256; nothing was written. Try again.');
    let read;
    let plan;
    try {
      read = readTarGz(dl.bytes);
      plan = planDelivery(read.entries, target);
    } catch (e) {
      if (e instanceof ArchiveError) return fail('GENESIS_ARCHIVE_INVALID', `${e.message}; nothing was written.`);
      throw e;
    }
    if (!args.dryRun) {
      try {
        applyDelivery(plan, target);
      } catch (e) {
        return fail('GENESIS_DELIVERY_FAILED', `Writing into ${target} failed part way: ${e.message}. Re-run the delivery after fixing the cause; it is safe to repeat.`);
      }
    }
    return {
      ok: true,
      httpStatus: link.httpStatus,
      body: {
        delivery: planSummary(plan, { target, applied: !args.dryRun }),
        ...(read.skipped.length ? { skippedEntries: read.skipped } : {}),
        next: args.dryRun
          ? 'Nothing was written. Show the user the plan; run again without dryRun to apply it.'
          : 'Review the change in the service folder (git status / git diff there) and let the user commit it. Then run and test the service (genesis-run-and-test).',
      },
    };
  },
  async genesis_buildDiagrams(args, settings, signal) {
    const cwd = settings.cwd ?? process.cwd();
    const project = findProject(cwd);
    let source;
    if (args.blueprintPath === undefined && args.repo === undefined) {
      if (!project) {
        return { ok: false, httpStatus: null, body: genesisError('GENESIS_NO_PROJECT', 'This folder is not a genesis project: pass blueprintPath, or run "genesis init" in the project folder first.') };
      }
      source = { inline: readLocalJson(path.join(project.root, 'blueprint.json'), { maxBytes: settings.maxBlueprintBytes, kind: 'blueprint', cwd }) };
    } else {
      source = blueprintSource(args, settings, ['blueprintPath', 'repo']);
    }
    const res = await callGenesis(settings, '/diagrams', { method: 'POST', body: withDefined({ blueprint: source, language: args.language }), signal });
    const set = res.body?.diagrams;
    if (!res.ok || !set || typeof set !== 'object' || !set.diagrams) return res;
    const file = path.join(project?.root ?? cwd, DIAGRAMS_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(set, null, 2)}\n`);
    fs.renameSync(tmp, file);
    const errors = Array.isArray(set.validation?.errors) ? set.validation.errors : [];
    return {
      ok: true,
      httpStatus: res.httpStatus,
      body: {
        diagrams: {
          file,
          count: set.count,
          valid: set.valid,
          roots: (set.roots ?? []).map((r) => r.title),
          others: Array.isArray(set.others) ? set.others.length : 0,
          generatedAt: set.generatedAt,
          blueprintHash: set.blueprintHash,
        },
        ...(set.valid === false ? { validation: { errorCount: set.validation?.errorCount ?? errors.length, firstErrors: errors.slice(0, 10) } } : {}),
        next: project
          ? 'The board shows them on its Diagrams tab (genesis_openBoard): start at Architecture, Data model or Event flow and click a box to open the diagram under it.'
          : `Written to ${file}. In a genesis project the board shows them on its Diagrams tab.`,
      },
    };
  },
  async genesis_applyDesignSystem(args, settings, signal) {
    if (!SLUG.test(args.slug)) throw new ArgumentError('"slug" must be a catalog slug (lowercase letters, digits and dashes)');
    const project = findProject(settings.cwd ?? process.cwd());
    if (!project) {
      return { ok: false, httpStatus: null, body: genesisError('GENESIS_NO_PROJECT', 'This folder is not a genesis project: run "genesis init" in the project folder first.') };
    }
    const res = await callGenesis(settings, `/design-systems/${encodeURIComponent(args.slug)}`, { signal });
    const ds = res.body?.designSystem;
    if (!res.ok || !ds || typeof ds.markdown !== 'string') return res;
    const file = path.join(project.root, DESIGN_SYSTEM_FILE);
    const head = `${DESIGN_SYSTEM_MARKER} ${ds.slug} (${ds.name}), applied ${new Date().toISOString().slice(0, 10)} by genesis_applyDesignSystem. Apply another one to replace it; edits here are kept until then. -->\n\n`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, head + ds.markdown.replace(/\r\n/g, '\n'));
    return {
      ok: true,
      httpStatus: res.httpStatus,
      body: {
        applied: { slug: ds.slug, name: ds.name, theme: ds.theme, file, bytes: Buffer.byteLength(ds.markdown) },
        next: 'Frontend work reads design/DESIGN_SYSTEM.md and follows it (its Agent Prompt Guide and Quick Start first). The board lists it under Documents.',
      },
    };
  },
};

/**
 * The MCP `tools/call` result of one call: the API answer (or the Genesis
 * error) as JSON text, compact (#9622: one line; the indentation of a
 * pretty-printed answer was a fifth of its tokens).
 */
function toolResult({ ok, httpStatus, body, extra }) {
  const payload = { httpStatus, ...(extra ?? {}), ...body };
  // #9676: the once-per-session corpus warning goes first, where it is read.
  if (extra?.corpusWarning) return { content: [{ type: 'text', text: JSON.stringify({ corpusWarning: extra.corpusWarning, ...payload }) }], isError: !ok };
  return { content: [{ type: 'text', text: JSON.stringify(payload) }], isError: !ok };
}

export function hasTool(name) {
  return BY_NAME.has(name);
}

/** Runs a tool. `settings` = resolveSettings() plus { cwd, userAgent }. Never throws. */
export async function runTool(name, rawArgs, settings, signal) {
  const tool = BY_NAME.get(name);
  try {
    const args = checkArguments(tool, rawArgs);
    if (isKeyTool(name)) return toolResult(await runKeyTool(name, args, settings));
    if (!settings.apiKey) {
      return toolResult({ ok: false, httpStatus: null, body: genesisError('GENESIS_API_KEY_MISSING', missingKeyMessage(settings.configFile, settings.apiBase)) });
    }
    const result = await HANDLERS[name](args, settings, signal);
    // #9676: an answer that names the compiler's OpenAPPL version is checked against the local corpus.
    const corpusWarning = corpusWarningFor(sessionOf(settings), settings, result?.body);
    return toolResult(corpusWarning ? { ...result, extra: { ...(result.extra ?? {}), corpusWarning } } : result);
  } catch (err) {
    if (err instanceof ArgumentError) {
      return toolResult({ ok: false, httpStatus: null, body: genesisError('GENESIS_BAD_ARGUMENTS', `${name}: ${err.message}`) });
    }
    if (err instanceof LocalBlueprintError) return toolResult({ ok: false, httpStatus: null, body: err.body });
    return toolResult({
      ok: false,
      httpStatus: null,
      body: genesisError('GENESIS_TOOL_FAILED', `${name} failed before reaching the API: ${err?.message ?? String(err)}`),
    });
  }
}
