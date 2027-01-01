/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const source = fs.readFileSync('src/app/kpi/page.tsx', 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const navs = [];
let renderDailyNews;
function visit(node) {
  if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'nav'
      && node.openingElement.getText(ast).includes('nav-grid')) navs.push(node);
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'renderDailyNews') renderDailyNews = node.initializer;
  ts.forEachChild(node, visit);
}
visit(ast);
for (const [index, nav] of navs.entries()) {
  test(`navigation ${index}: DOM order matches the requested 3 + 2 layout and handlers`, () => {
    const actions = nav.children.filter(node => ts.isJsxElement(node)
      && /className="nav-btn /.test(node.openingElement.getText(ast)));
    assert.equal(actions.length, 5);
    const expected = ['nav-race', 'nav-policy-year', 'nav-clb', 'nav-target-reg', 'nav-detail'];
    actions.forEach((node, i) => assert.ok(node.openingElement.getText(ast).includes(expected[i])));
    assert.match(actions[0].getText(ast), /openKpiSheet\('saoviet'\)/);
    assert.match(actions[1].getText(ast), /openKpiSheet\('report'\)/);
    assert.match(actions[1].getText(ast), /Chính sách \{calYear\}/);
    assert.match(actions[2].getText(ast), /openKpiSheet\('clb-saoviet'\)/);
    assert.match(actions[3].getText(ast), /setView\('tamthu-detail'\)/);
    assert.match(actions[4].getText(ast), /setView\('detail'\)/);
  });
}
function renderNews(data) {
  assert.ok(renderDailyNews);
  const js = ts.transpileModule(`return (${renderDailyNews.getText(ast)});`, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const render = new Function('React', 'dailyNews', 'Trophy', 'fmt', js)(React, data,
    () => React.createElement('svg'), value => String(value));
  return render('mobile-only');
}
test('empty daily honours return null, even when calendar plans exist', () => {
  assert.equal(renderNews({ hasSales: false, topGroups: [], tvvRows: [], markedPlans: [{ id: 1 }] }), null);
});
test('daily honours appear as soon as sales exist and show both group and TVV', () => {
  const html = renderToStaticMarkup(renderNews({
    hasSales: true, topGroups: [{ name: 'Synthetic group', afyp: 100 }],
    tvvRows: [{ name: 'Synthetic agent', group: 'Synthetic group', afyp: 100 }], markedPlans: [],
  }));
  assert.match(html, /Vinh danh trong ngày/);
  assert.match(html, /Synthetic group/);
  assert.match(html, /Synthetic agent/);
  assert.doesNotMatch(html, /chưa có dữ liệu/i);
});

test('seven metallic palettes keep text contrast across every color stop', () => {
  const css = fs.readFileSync('src/app/kpi/kpi-modern-ui.css', 'utf8');
  const palettes = [...css.matchAll(/--metal-low: (#[0-9a-f]+); --metal-mid: (#[0-9a-f]+); --metal-high: (#[0-9a-f]+); --metal-ink: (#[0-9a-f]+);/g)];
  assert.equal(palettes.length, 7);
  const luminance = hex => {
    const rgb = hex.match(/[0-9a-f]{2}/gi).map(value => parseInt(value, 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  };
  for (const palette of palettes) for (const background of palette.slice(1, 4)) {
    const a = luminance(background), b = luminance(palette[4]);
    assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5);
  }
});
