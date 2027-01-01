/* eslint-disable @typescript-eslint/no-require-imports -- Node harness executes real callbacks with synthetic data. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
function compile(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'module', 'exports', code)(id => { if (!(id in mocks)) throw Error(`Unexpected dependency ${id}`); return mocks[id]; }, loaded, loaded.exports);
  return loaded.exports;
}
const years = compile('src/lib/business-year.ts');
const plans = compile('src/lib/plan-settings.ts', { './business-year.ts': years });
const structure = compile('src/lib/structure-write.ts');
const yearError = compile('src/lib/structure-year-error.ts');
const source = fs.readFileSync('src/app/quan-ly/client-page.tsx', 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function callback(name, scope) {
  let fn;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) fn = ts.isCallExpression(node.initializer) ? node.initializer.arguments[0] : node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(fn, name);
  const code = ts.transpileModule(`return (${fn.getText(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(scope), code)(...Object.values(scope));
}
const state = initial => { let value = initial; return { get: () => value, set: update => { value = typeof update === 'function' ? update(value) : update; } }; };
for (const [name, record, refresh, open] of [
  ['Phong', { maPhong: ' P ', tenPhong: ' Synthetic ' }, 'fetchPhong', 'setAddPhongOpen'],
  ['AD', { maAD: ' A ', tenAD: ' Synthetic ', maPhong: 'P' }, 'fetchAD', 'setAddADOpen'],
  ['BanNhom', { maBanNhom: ' G ', tenBanNhom: ' Synthetic ', maAD: 'A' }, 'fetchBanNhom', 'setAddBanNhomOpen'],
]) {
  for (const failure of [false, true]) test(`${name}: ${failure ? 'server error stays visible and form retained' : 'success resets form only after acknowledgement'}`, async () => {
    const error = state(''), saving = state(false), form = state(record), opened = state(true), notifications = [];
    let writes = 0;
    const scope = { dataYear: 2027, [`new${name}`]: record, [`setNew${name}`]: form.set,
      structureSavingRef: { current: false }, setStructureError: error.set, setStructureSaving: saving.set,
      [open]: opened.set, [refresh]: async () => {}, toast: value => notifications.push(value),
      createStructureRecord: async (_collection, year, payload) => {
        writes++; assert.equal(year, 2027);
        assert.ok(Object.values(payload).every(value => value.trim() === value));
        if (failure) throw Error('Cần migration tách năm');
      },
    };
    await callback(`handleAdd${name}`, scope)();
    assert.equal(writes, 1); assert.equal(saving.get(), false);
    assert.equal(opened.get(), failure);
    if (failure) { assert.equal(error.get(), 'Cần migration tách năm'); assert.deepEqual(form.get(), record); assert.equal(notifications.length, 0); }
    else { assert.equal(notifications.length, 1); assert.equal(error.get(), ''); }
  });
}
test('empty required fields show a validation error without a request', async () => {
  const errors = [];
  await callback('handleAddPhong', { newPhong: { maPhong: '', tenPhong: '' }, structureSavingRef: { current: false }, setStructureError: value => errors.push(value) })();
  assert.match(errors.at(-1), /đầy đủ/);
});
test('year-specific plan keys do not overwrite AFYP or 2026', () => {
  assert.equal(plans.adPlanKey('afyp', 'A', 1), 'nmc-kh-ad-A-t01');
  const activityKey = plans.adPlanKey('activity', 'A', 1);
  assert.equal(activityKey, 'nmc-kh-luot-ad-A-t01');
  const settings = { [activityKey]: '999', [years.yearScopedSettingKey(2027, activityKey)]: '10', [years.yearScopedSettingKey(2027, plans.adPlanKey('afyp', 'A', 1))]: '1000000' };
  assert.equal(plans.annualActivityPlan(settings, 2027, ['A']), 10);
  assert.equal(plans.annualActivityPlan(settings, 2026, ['A']), 0);
  assert.equal(plans.groupPlanKey('activity', 'G'), 'nmc-kh-luot-nhom-G');
});
test('count plans reject negative/fractional/nonfinite values; AFYP can keep decimals', () => {
  for (const value of ['-1', '0.5', 'NaN', 'Infinity', '']) assert.throws(() => plans.validatePlanChanges({ 'nmc-year-2027:nmc-kh-luot-ad-A-t01': value }));
  assert.doesNotThrow(() => plans.validatePlanChanges({ 'nmc-kh-ad-A-t01': '1.25', 'nmc-kh-luot-ad-A-t01': '0' }));
  assert.throws(() => plans.validatePlanChanges({ 'nmc-kh-ratio-01': '101' }));
});
for (const failed of [false, true]) test(`plan confirmation ${failed ? 'retains drafts on failure' : 'commits all edits after server acknowledges'}`, async () => {
  const key = years.yearScopedSettingKey(2027, plans.adPlanKey('activity', 'A', 1));
  const draft = state({ [key]: '10', 'nmc-kh-ad-A-t01': '500' });
  const saved = state({}), status = state(''), error = state('');
  const calls = [];
  await callback('confirmPlanSettings', {
    planSavingRef: { current: false }, currentPlanDraft: { [key]: '10' },
    khEditRatio: null, khEditRatioVal: '', dataYear: 2027,
    setPlanSaving: () => {}, setPlanSaveError: error.set, setPlanSaveStatus: status.set,
    setOnlineSettings: saved.set, setPlanDraft: draft.set, setKhEditRatio: () => {}, toast: () => {},
    persistPlanChanges: async changes => { calls.push(changes); assert.equal(Object.keys(saved.get()).length, 0); if (failed) throw Error('Failed to save'); },
  })();
  assert.deepEqual(calls, [{ [key]: '10' }]);
  assert.equal(saved.get()[key], failed ? undefined : '10');
  assert.equal(draft.get()[key], failed ? '10' : undefined);
  assert.equal(draft.get()['nmc-kh-ad-A-t01'], '500');
  assert.equal(error.get(), failed ? 'Failed to save' : '');
  if (!failed) assert.match(status.get(), /2027/);
});
test('legacy single-code conflict differs from a duplicate in the same year', () => {
  assert.equal(yearError.isLegacyStructureYearConflict({ code: 'P2002', meta: { target: ['maPhong'] } }, 'maPhong'), true);
  assert.equal(yearError.isLegacyStructureYearConflict({ code: 'P2002', meta: { target: ['year', 'maPhong'] } }, 'maPhong'), false);
});
test('structure and plan request helpers report HTTP failures, including expired login', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: 'Apply migration' }) });
    await assert.rejects(structure.createStructureRecord('phong', 2027, {}), /Apply migration/);
    await assert.rejects(plans.persistPlanChanges({ 'nmc-kh-luot-ad-A-t01': '10' }), /Apply migration/);
    global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
    await assert.rejects(structure.createStructureRecord('phong', 2027, {}), /hết hạn/);
  } finally { global.fetch = original; }
});
for (const [collection, field] of [['phong', 'maPhong'], ['ad', 'maAD'], ['bannhom', 'maBanNhom']]) {
  test(`${collection} API explains legacy uniqueness failure but keeps valid year-scoped duplicates as 409`, async () => {
    let target = [field];
    const model = collection === 'phong' ? 'phong' : collection === 'ad' ? 'aD' : 'banNhom';
    const route = compile(`src/app/api/structure/${collection}/route.ts`, {
      '@/lib/business-year': years, '@/lib/structure-year-error': yearError,
      '@/lib/db': { db: { [model]: { upsert: async () => { throw { code: 'P2002', meta: { target } }; } } } },
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    });
    const title = collection === 'phong' ? 'tenPhong' : collection === 'ad' ? 'tenAD' : 'tenBanNhom';
    const request = { json: async () => ({ [field]: 'SYNTHETIC', [title]: 'Demo' }), nextUrl: new URL('https://synthetic.invalid/api?year=2027') };
    const legacy = await route.POST(request);
    assert.equal(legacy.status, 503);
    assert.equal(legacy.body.code, 'STRUCTURE_YEAR_MIGRATION_REQUIRED');
    target = ['year', field];
    assert.equal((await route.POST(request)).status, 409);
  });
}
test('duplicate clicks do not send another structure create while the first request is pending', async () => {
  let finish;
  let writes = 0;
  const callbackScope = {
    newPhong: { maPhong: 'P', tenPhong: 'Demo' }, dataYear: 2027,
    structureSavingRef: { current: false }, setStructureError: () => {}, setStructureSaving: () => {},
    createStructureRecord: async () => { writes++; await new Promise(resolve => { finish = resolve; }); },
    setAddPhongOpen: () => {}, setNewPhong: () => {}, fetchPhong: async () => {}, toast: () => {},
  };
  const handler = callback('handleAddPhong', callbackScope);
  const pending = handler();
  await handler();
  assert.equal(writes, 1);
  finish(); await pending;
});
