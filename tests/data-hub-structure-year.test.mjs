import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import XLSX from 'xlsx';
import { importOne } from '../data-hub/index.mjs';

// Exercise actual requests with a synthetic workbook. No production config,
// source files or database are used by this test.
test('unchanged structure is resent to 2027 at Bangkok midnight, then skipped in the same year', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nmc-year-'));
  const file = path.join(dir, 'synthetic.xlsx');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Mã TVV', 'Tên TVV'], ['DEMO', 'Synthetic'],
  ]), 'TVV');
  XLSX.writeFile(workbook, file);
  const originalFetch = globalThis.fetch;
  const requests = [];
  let wrongYear = false;
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    return { ok: true, json: async () => ({ collection: body.collection, count: 1, year: wrongYear ? 2026 : body.year }) };
  };
  const source = { id: 'structure-tvv', kind: 'structure', collection: 'tvv', file, sheet: 'TVV' };
  const state = { sources: {} };
  const config = { appUrl: 'https://synthetic.invalid', token: 'synthetic-test-value' };
  try {
    await importOne(config, source, state, false, new Date('2026-12-31T16:59:59Z'));
    assert.equal(requests.at(-1).year, 2026);
    await importOne(config, source, state, false, new Date('2026-12-31T17:00:00Z'));
    assert.equal(requests.at(-1).year, 2027);
    assert.equal(state.sources[source.id].year, 2027);
    const sameYear = await importOne(config, source, state, false, new Date('2027-01-01T10:00:00Z'));
    assert.equal(sameYear.changed, false);
    assert.equal(requests.length, 2);

    const savedState = JSON.stringify(state);
    wrongYear = true;
    await assert.rejects(importOne(config, source, state, true, new Date('2027-01-01T10:00:00Z')), /sai năm Cấu trúc/);
    assert.equal(JSON.stringify(state), savedState, 'wrong acknowledgement cannot mark the year synced');

    wrongYear = false;
    const globalSource = { ...source, id: 'members', collection: 'clb-members' };
    await importOne(config, globalSource, state, false, new Date('2026-12-31T16:59:59Z'));
    assert.equal(requests.at(-1).year, undefined);
    const unchangedMembership = await importOne(config, globalSource, state, false, new Date('2026-12-31T17:00:00Z'));
    assert.equal(unchangedMembership.changed, false, 'global club membership is not duplicated by year');
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
