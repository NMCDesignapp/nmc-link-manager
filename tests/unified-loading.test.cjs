/* eslint-disable @typescript-eslint/no-require-imports -- Execute real React components with stubbed router. */
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');
const postcss = require('postcss');
function compile(file, dependencies) {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'module', 'exports', js)(id => {
    if (id in dependencies) return dependencies[id];
    if (id === 'react/jsx-runtime' || id === 'react' || id === 'lucide-react') return require(id);
    throw Error(`Unexpected dependency ${id}`);
  }, loaded, loaded.exports);
  return loaded.exports;
}
const surface = compile('src/components/loading-surface.tsx', {});
const { AppLoader } = compile('src/components/app-loader.tsx', { '@/components/loading-surface': surface });
const { ProgramLoading } = compile('src/components/program-loading.tsx', { '@/components/loading-surface': surface });
const html = (component, props) => renderToStaticMarkup(React.createElement(component, props));
test('default, KPI and route fallback all use the same logo and surface without legacy percentages', () => {
  const normal = html(AppLoader, { show: true });
  assert.equal(normal, html(AppLoader, { show: true, variant: 'kpi' }));
  assert.match(normal, /kpi-tech-logo.webp/);
  assert.match(normal, /nmc-loading-surface/);
  assert.doesNotMatch(normal, /Main App|nmc-compact-loader|[0-9]+%/);
  const { default: Fallback } = compile('src/app/loading.tsx', { '@/components/app-loader': { AppLoader } });
  assert.equal(html(Fallback, {}), normal);
});
test('readiness dismisses immediately and a later request can show the loader again', () => {
  assert.equal(html(AppLoader, { show: false }), '');
  assert.match(html(AppLoader, { show: true }), /role="status"/);
  assert.equal(html(AppLoader, { show: false }), '');
  assert.match(html(AppLoader, { show: true }), /nmc-loading-surface/);
  const code = fs.readFileSync('src/components/app-loader.tsx', 'utf8');
  assert.doesNotMatch(code, /setTimeout|setInterval|performance.now|useEffect/);
});
test('failed load remains visible with retry instead of a misleading success/progress value', async () => {
  const result = html(AppLoader, { show: false, error: 'Synthetic server error', onRetry: () => {} });
  assert.match(result, /Synthetic server error/);
  assert.match(result, /Thử lại/);
  assert.doesNotMatch(result, /nmc-loading-track/);
  const retry = surface.LoadingSurface({ error: 'Error', onRetry: () => { throw Error('network retry failed'); } });
  // Rendering the callback must not execute a write or promise until clicked.
  assert.ok(retry);
});
test('program loaders use the same surface, retain message and overlay ownership', () => {
  for (const overlay of [false, true]) {
    const output = html(ProgramLoading, { message: 'Loading synthetic policy', tone: 'amber', overlay });
    assert.match(output, /Loading synthetic policy/);
    assert.match(output, /nmc-loading-surface--compact/);
    assert.equal(output.includes('nmc-program-loading--overlay'), overlay);
    assert.equal((output.match(/role="status"/g) || []).length, 1);
  }
});
test('shared CSS supports reduced motion and paint-friendly loading/transition styles', () => {
  const css = postcss.parse(fs.readFileSync('src/components/loading-surface.css', 'utf8'));
  const rules = [];
  css.walkAtRules('media', rule => { if (rule.params.includes('prefers-reduced-motion')) rules.push(rule); });
  assert.equal(rules.length, 1);
  assert.match(rules[0].toString(), /animation: none/);
  assert.doesNotMatch(css.toString(), /backdrop-filter|setInterval/);
});
test('admin navigation is client-side and keeps existing destinations/auth checks', () => {
  const src = fs.readFileSync('src/components/admin-bottom-nav.tsx', 'utf8');
  assert.match(src, /import Link, \{ useLinkStatus \} from 'next\/link'/);
  assert.doesNotMatch(src, /<a /);
  for (const path of ['/quan-ly?admin=1', '/nc-link', '/thi-dua-chau', '/data-hub']) assert.ok(src.includes(path));
  assert.match(src, /if \(!authenticated\) return null/);
  assert.match(src, /prefetch=\{false\}/);
  const bridge = fs.readFileSync('src/components/embedded-program-data-loader.tsx', 'utf8');
  assert.match(bridge, /usePathname/);
  assert.match(bridge, /\}, \[pathname\]\)/);
});
function extractCallback(file, name, scope) {
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.arguments[0].getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(expression);
  const code = ts.transpileModule(`return (${expression});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(scope), code)(...Object.values(scope));
}
for (const stale of [false, true]) test(`management data readiness has no artificial hold; stale=${stale} cannot dismiss the current request`, async () => {
  const frames = [], loading = [], ready = [];
  const request = { current: 0 };
  let finish;
  const fakeFetch = () => new Promise(resolve => { finish = resolve; });
  const scope = {
    isKpiViewerRequest: () => false,
    appDataReady: true,
    sheetLoadRequestRef: request,
    setSheetLoadCompleted: value => ready.push(value),
    setLoadingMessage: () => {},
    setIsLoading: value => loading.push(value),
    fetchAllData: fakeFetch,
    window: { requestAnimationFrame: action => frames.push(action), setTimeout: () => { throw Error('No artificial loading timeout expected'); } },
  };
  // Run one of the real sheet loaders; secondary callbacks are supplied but not invoked.
  for (const name of ['fetchLeaders','fetchStaff','fetchRevenue','fetchContracts','fetchTvvStruct','fetchPhong','fetchAD','fetchBanNhom','fetchRecruiters','fetchTuyenNgang','fetchClbMembers','fetchPendingMembers']) scope[name] = async () => {};
  const load = extractCallback('src/app/quan-ly/client-page.tsx', 'loadSheet', scope);
  load('overview');
  assert.deepEqual(loading, [true]);
  while (frames.length) frames.shift()();
  if (stale) request.current++;
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(loading, stale ? [true] : [true, false]);
  assert.deepEqual(ready, stale ? [false] : [false, true]);
});
test('authenticated navigation exposes active route while anonymous navigation stays hidden', () => {
  function Nav(authenticated, pathname) {
    return compile('src/components/admin-bottom-nav.tsx', {
      react: { useState: () => [authenticated], useEffect: () => {} },
      'next/navigation': { usePathname: () => pathname },
      '@/components/database-diagnostics-button': { DatabaseDiagnosticsButton: () => null },
      'next/link': { useLinkStatus: () => ({ pending: false }), default: ({ href, children, prefetch: _prefetch, ...props }) => React.createElement('a', { href, ...props }, children) },
    }).AdminBottomNav;
  }
  assert.equal(html(Nav(false, '/'), {}), '');
  const output = html(Nav(true, '/nc-link'), {});
  assert.match(output, /href="\/nc-link"[^>]*aria-current="page"/);
  assert.equal((output.match(/aria-current="page"/g) || []).length, 1);
});
test('NC-Link legacy entry now delegates to the same loader and honors readiness', () => {
  for (const loading of [true, false]) {
    const { MainSplashGate } = compile('src/components/main-splash-gate.tsx', {
      '@/components/app-loader': { AppLoader },
      '@/lib/app-data-context': { useAppData: () => ({ isLoading: loading, loadError: null, reload: async () => {} }) },
      swr: { default: () => ({ isLoading: false }), mutate: async () => {} },
    });
    const output = html(MainSplashGate, {});
    if (loading) assert.match(output, /kpi-tech-logo.webp/);
    else assert.equal(output, '');
  }
  assert.doesNotMatch(fs.readFileSync('src/components/main-splash-gate.tsx', 'utf8'), /requestAnimationFrame|setProgress|setTimeout|ECG_PATH/);
});
test('NC-Link iframe finishes loading on load/error and keeps Back controls above its loader', () => {
  const values = [];
  let index = 0;
  const hooks = {
    useState: initial => { const slot = index++; if (!(slot in values)) values[slot] = initial; return [values[slot], value => { values[slot] = value; }]; },
    useEffect: () => {}, useCallback: fn => fn, useRef: value => ({ current: value }),
  };
  const box = ({ children }) => React.createElement('div', {}, children);
  const { IframeModal } = compile('src/components/iframe-modal.tsx', {
    react: hooks, '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
    '@/components/loading-surface': surface,
    '@/components/back-button': { BackButton: () => React.createElement('button', {}, 'Back') },
    '@/lib/animations': { motion: { div: box, button: box }, AnimatePresence: box },
  });
  const render = () => { index = 0; return IframeModal({ link: { id: 'synthetic', link_type: 'web', url: 'https://synthetic.invalid' }, onClose: () => {} }); };
  function findIframe(node) {
    if (!node || typeof node !== 'object') return null;
    if (node.type === 'iframe') return node;
    return React.Children.toArray(node.props?.children).map(findIframe).find(Boolean);
  }
  let element = render();
  assert.match(renderToStaticMarkup(element), /nmc-link-content-loading/);
  findIframe(element).props.onLoad();
  assert.doesNotMatch(renderToStaticMarkup(render()), /nmc-link-content-loading/);
  values[0] = true;
  element = render();
  findIframe(element).props.onError();
  assert.doesNotMatch(renderToStaticMarkup(render()), /nmc-link-content-loading/);
  const css = postcss.parse(fs.readFileSync('src/components/loading-surface.css', 'utf8'));
  let z;
  css.walkRules('.nmc-link-content-loading', rule => rule.walkDecls('z-index', decl => { z = Number(decl.value); }));
  assert.ok(z < 100, 'Back/Open buttons must remain above the loading layer');
});

test('pending navigation label responds without a fake timer or hiding the destination', () => {
  for (const pending of [false, true]) {
    const { AdminNavLabel } = compile('src/components/admin-bottom-nav.tsx', {
      '@/components/database-diagnostics-button': { DatabaseDiagnosticsButton: () => null },
      'next/navigation': {}, 'next/link': { useLinkStatus: () => ({ pending }) },
    });
    const output = html(AdminNavLabel, { label: 'Quản lý' });
    assert.match(output, pending ? /Đang mở/ : /Quản lý/);
    assert.match(output, new RegExp(`aria-busy="${pending}"`));
  }
});
