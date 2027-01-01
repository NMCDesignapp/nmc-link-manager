import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import ts from 'typescript';

// Execute real handlers/calculations with synthetic state, not a copied implementation.
const source = fs.readFileSync(new URL('../src/app/kpi/page.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function codeFor(name: string): string {
  let expression = '';
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name && node.initializer) {
      expression = ts.isCallExpression(node.initializer) ? node.initializer.arguments[0].getText(ast) : node.initializer.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(expression, name);
  return ts.transpileModule(`return (${expression});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}
function withScope(name: string, scope: Record<string, unknown>) {
  return new Function(...Object.keys(scope), codeFor(name))(...Object.values(scope));
}

test('calendar year button changes only calendar state, not KPI year or URL', () => {
  let handler = '';
  function visit(node: ts.Node) {
    if (ts.isJsxAttribute(node) && node.name.getText(ast) === 'title' && node.getText(ast).includes('Xem kế hoạch khung năm')) {
      const attributes = node.parent;
      const click = attributes.properties.find(item => ts.isJsxAttribute(item) && item.name.getText(ast) === 'onClick') as ts.JsxAttribute;
      handler = (click.initializer as ts.JsxExpression).expression!.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(handler);
  let calendarYear = 2026;
  let kpiYear = 2026;
  const execute = ts.transpileModule(`return (${handler});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('y', 'setCalendarYear', 'selectYear', execute)(2027,
    (value: number) => { calendarYear = value; }, (value: number) => { kpiYear = value; })();
  assert.equal(calendarYear, 2027);
  assert.equal(kpiYear, 2026);
});

test('new calendar entry uses calendar year, not the KPI filter year', () => {
  let date = '';
  withScope('openCalEditForNew', {
    calendarYear: 2027, calYear: 2026, calMonth: '02',
    setCalEditForm: (form: { date: string }) => { date = form.date; },
    setCalEditError: () => {}, setCalEditOpen: () => {},
  })();
  assert.equal(date, '2027-02-01');
});

test('calendar rows use chosen year for leap days and weekday calculations', () => {
  const rows = withScope('calendarRows', {
    calendarYear: 2028, calYear: 2026, calMonth: '02', calScope: 'Công ty',
    calendarEvents: [], CUR_YEAR: 2026, CUR_MONTH: '12', NOW: new Date('2026-12-31'),
    eventMatchesCalScope: () => true,
  })();
  assert.equal(rows.length, 29);
  assert.equal(rows[28].weekday, new Date(2028, 1, 29).getDay());
});

test('late calendar response cannot overwrite a newly selected year-month', async () => {
  let resolve!: (value: unknown[]) => void;
  let writes = 0;
  const ref = { current: '2026-12' };
  const refresh = withScope('refreshCalendarEvents', {
    calendarMonthKey: '2026-12', calendarMonthKeyRef: ref,
    loadCalendarMonth: () => new Promise(r => { resolve = r; }),
    setCalendarEvents: () => { writes++; },
  });
  const pending = refresh();
  ref.current = '2027-12';
  resolve([]);
  await pending;
  assert.equal(writes, 0);
});
