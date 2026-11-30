// The native run environment of run-locally.md: what a service started outside compose needs.
// Reads the page from GENESIS_SET_PACKAGE (a built package), from the corpus source of a source
// checkout, or from the corpus of the built tree these tests ship in; the card and its section pages.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PAGE = process.env.GENESIS_SET_PACKAGE
  ? path.join(path.resolve(process.env.GENESIS_SET_PACKAGE), 'corpus', 'genesis', 'run-locally.md')
  : [path.join(here, '..', 'corpus-src', 'genesis', 'run-locally.md'), path.join(here, '..', 'corpus', 'genesis', 'run-locally.md')].find((f) =>
      fs.existsSync(f),
    ) ?? path.join(here, '..', 'corpus-src', 'genesis', 'run-locally.md');
// #9736: run-locally.md is a card; its sections are the pages of run-locally/ next to it.
const PAGES = PAGE.replace(/\.md$/, '');
const text = [PAGE, ...(fs.existsSync(PAGES) ? fs.readdirSync(PAGES).filter((f) => f.endsWith('.md')).sort().map((f) => path.join(PAGES, f)) : [])]
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

describe('run-locally.md native run environment', () => {
  test('a native start sets TZ=UTC, in both start commands and on the database-only path', () => {
    assert.match(text, /TZ=UTC npm run dev/);
    assert.match(text, /TZ=UTC npm run start-dev/);
    assert.match(text, /start with `TZ=UTC` as in 4b/);
  });

  test('it names the Elasticsearch major, Gotenberg and the S3-compatible store settings', () => {
    assert.match(text, /\*\*Elasticsearch 9\.x\.\*\*/);
    assert.match(text, /gotenberg\/gotenberg:8/);
    assert.match(text, /GOTENBERG_URL/);
    for (const k of ['NATIVEBUCKET_ENDPOINT', 'NATIVEBUCKET_ACCESS_KEY_ID', 'NATIVEBUCKET_SECRET_ACCESS_KEY', 'NATIVEBUCKET_DEFAULT_BUCKET', 'NATIVEBUCKET_PUBLIC_PRESIGN_BASE']) {
      assert.ok(text.includes(k), k);
    }
  });

  test('it says the machine-token mint needs no FRAMEWORK_URL, and the compose stack has no PDF engine or S3 store', () => {
    assert.match(text, /machine-token mint needs no `FRAMEWORK_URL`/);
    assert.match(text, /There is no PDF engine and no S3 store/);
  });
});
