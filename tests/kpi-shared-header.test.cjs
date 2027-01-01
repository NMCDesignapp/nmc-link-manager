/* eslint-disable @typescript-eslint/no-require-imports -- Node integration checks. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const postcss = require('postcss');
const css = postcss.parse(fs.readFileSync('src/app/kpi/kpi-shared-header.css', 'utf8'));
const screenHeaders = [
  '#view-main > header',
  '#view-detail.active > .detail-shell > .sub-header',
  '#view-calendar.active > .sub-header',
  '#view-tamthu-detail.active > .tamthu-detail-shell > .sub-header',
];
const rulesFor = (selector, mobile = false) => {
  const declarations = {};
  css.walkRules(rule => {
    const inMedia = rule.parent.type === 'atrule';
    if (inMedia !== mobile || !rule.selectors.includes(`html body .kpi-app.kpi-app ${selector}`)) return;
    rule.walkDecls(decl => { declarations[decl.prop] = decl.value; });
  });
  return declarations;
};
test('both root and /kpi use the component that imports shared header CSS', () => {
  const root = fs.readFileSync('src/app/page.tsx', 'utf8');
  const page = fs.readFileSync('src/app/kpi/page.tsx', 'utf8');
  assert.match(root, /KPIDashboard/);
  assert.match(page, /import '\.\/kpi-shared-header\.css'/);
  const template = fs.readFileSync('src/app/kpi/template.tsx', 'utf8');
  assert.doesNotMatch(template, /#view-main > header|#view-calendar\.active > \.sub-header/);
  const rulesOnly = css.clone();
  rulesOnly.walkComments(comment => comment.remove());
  assert.doesNotMatch(rulesOnly.toString(), /hostname|angiang2026|kpiangiang/);
});
for (const selector of screenHeaders) test(`${selector}: shared surface, sticky header and mobile gutters`, () => {
  const desktop = rulesFor(selector);
  assert.equal(desktop.background, 'var(--kpi-header-surface)');
  assert.equal(desktop.position, 'sticky');
  assert.equal(desktop['box-shadow'], 'var(--kpi-header-shadow)');
  const mobile = rulesFor(selector, true);
  assert.equal(mobile.width, 'calc(100% + 32px)');
  assert.equal(mobile['margin-left'], '-16px');
  assert.equal(rulesFor(`${selector}::after`)['pointer-events'], 'none');
});
test('main header leaves explicit space before Company without changing card/data', () => {
  assert.equal(rulesFor('#view-main > header')['margin-bottom'], '24px');
  assert.doesNotMatch(css.toString(), /\.kpi-cty|display:\s*none/);
});

test('dashboard does not trap sticky headers inside a non-scrolling overflow ancestor', () => {
  const declarations = {};
  css.walkRules(rule => {
    if (rule.parent.type !== 'root' || !rule.selectors.includes('html body .kpi-app.kpi-app')) return;
    rule.walkDecls(decl => { declarations[decl.prop] = { value: decl.value, important: decl.important }; });
  });
  assert.equal(declarations['overflow-x'].value, 'clip');
  assert.equal(declarations['overflow-y'].value, 'visible');
  assert.ok(declarations['overflow-x'].important);
  assert.ok(declarations['overflow-y'].important);
});
