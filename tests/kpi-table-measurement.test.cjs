/* eslint-disable @typescript-eslint/no-require-imports -- Node test harness uses CommonJS. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync('public/kpi-table-runtime-v27.js', 'utf8');
const ast = ts.createSourceFile('runtime.js', source, ts.ScriptTarget.Latest, true);
let measurement;
let mode;
function visit(node) {
  if (ts.isVariableDeclaration(node)) {
    if (node.name.getText(ast) === 'measureNaturalRows') measurement = node.initializer.getText(ast);
    if (node.name.getText(ast) === 'mode') mode = node.initializer.getText(ast);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(measurement);
assert.ok(mode);
function setup(heights, mirror = false) {
  let reads = 0;
  const properties = {};
  const table = {
    tBodies: [{ rows: heights.map(height => ({
      cells: [{}, {}],
      getBoundingClientRect() { reads++; return { height }; },
    })) }],
    dataset: {}, style: { setProperty(key, value) { properties[key] = value; } },
  };
  const measured = new WeakSet();
  const measure = new Function('isMirrorTable', 'measuredTables', 'getComputedStyle',
    `const mode = ${mode}; return (${measurement});`)(() => mirror, measured,
    () => ({ paddingTop: '4px', paddingBottom: '4px' }));
  return { table, measure, properties, reads: () => reads };
}
test('large table bounds layout reads while preserving measured row geometry', () => {
  const fixture = setup(Array(10_000).fill(32));
  fixture.measure(fixture.table, false);
  assert.equal(fixture.properties['--nmc-natural-row-h'], '32px');
  assert.equal(fixture.properties['--nmc-natural-pad-top'], '4px');
  assert.ok(fixture.reads() <= 60, `${fixture.reads()} layout reads`);
});
test('hidden table layout checks are bounded, then measured when it becomes visible', () => {
  const fixture = setup(Array(10_000).fill(0));
  fixture.measure(fixture.table, false);
  assert.ok(fixture.reads() <= 60);
  assert.equal(fixture.properties['--nmc-natural-row-h'], undefined);
  fixture.table.tBodies[0].rows[0].getBoundingClientRect = () => ({ height: 28 });
  fixture.measure(fixture.table, false);
  assert.equal(fixture.properties['--nmc-natural-row-h'], '28px');
});
test('measured table skips repeat reads unless resize forces measurement', () => {
  const fixture = setup(Array(10).fill(30));
  fixture.measure(fixture.table, false);
  const reads = fixture.reads();
  fixture.measure(fixture.table, false);
  assert.equal(fixture.reads(), reads);
  fixture.measure(fixture.table, true);
  assert.ok(fixture.reads() > reads);
});
test('header mirror never triggers body measurement', () => {
  const fixture = setup(Array(50).fill(32), true);
  fixture.measure(fixture.table, true);
  assert.equal(fixture.reads(), 0);
});
test('mixed hidden and visible rows keep the complete sample with bounded reads', () => {
  const fixture = setup([...Array(29).fill(0), ...Array(10_000).fill(36)]);
  fixture.measure(fixture.table, false);
  assert.equal(fixture.properties['--nmc-natural-row-h'], '36px');
  assert.ok(fixture.reads() <= 90);
});
