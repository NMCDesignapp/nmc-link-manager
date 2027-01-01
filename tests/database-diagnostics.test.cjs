/* eslint-disable @typescript-eslint/no-require-imports -- Node route/component harness with mocked admin context. */
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function compile(file, mocks = {}) {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'module', 'exports', js)(id => {
    if (id in mocks) return mocks[id];
    if (['react', 'react/jsx-runtime', 'lucide-react'].includes(id)) return require(id);
    throw Error(`Unexpected dependency: ${id}`);
  }, loaded, loaded.exports);
  return loaded.exports;
}
const pure = compile('src/lib/database-diagnostics.ts');
const reference = 'abcdefghijklmnopqrst';
const syntheticUrl = `postgresql://postgres.${reference}:synthetic-password@aws-0-demo.pooler.supabase.com:6543/postgres?token=synthetic-query`;
const connection = pure.describeDatabaseConnection(syntheticUrl);
test('safe identity reports only provider/hostname/strict project ref, never URL credentials or query', () => {
  assert.deepEqual(connection, { configured: true, provider: 'Supabase', hostname: 'aws-0-demo.pooler.supabase.com', projectReference: reference });
  const payload = JSON.stringify(connection);
  for (const prohibited of ['synthetic-password','synthetic-query','postgresql://','postgres.','6543','token=']) assert.ok(!payload.includes(prohibited));
  assert.equal(pure.describeDatabaseConnection(`postgresql://user:pass@db.${reference}.supabase.co:5432/postgres`).projectReference, reference);
  assert.equal(pure.describeDatabaseConnection('postgres://demo:fake@ep-demo.neon.tech/neondb').provider, 'Neon');
  assert.equal(pure.describeDatabaseConnection('postgres://demo:fake@supabase.com.attacker.invalid/db').provider, 'PostgreSQL khác');
  for (const value of ['', 'invalid synthetic password', 'https://demo.supabase.com', 'postgresql://']) assert.equal(pure.describeDatabaseConnection(value).configured, false);
  const unrelatedUser = pure.describeDatabaseConnection('postgres://private-user:fake@aws-demo.pooler.supabase.com/db');
  assert.equal(unrelatedUser.projectReference, null);
  assert.ok(!JSON.stringify(unrelatedUser).includes('private-user'));
});
function routeFor({ authorized = true, configured = connection, query = async () => [] } = {}) {
  let infoReads = 0;
  const route = compile('src/app/api/admin/database-diagnostics/route.ts', {
    '@/lib/admin-session': { isAdminRequest: () => authorized },
    '@/lib/db': { db: { $queryRaw: query }, getDatabaseConnectionInfo: () => { infoReads++; return configured; } },
    '@/lib/database-diagnostics': pure,
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200, headers: options.headers }) } },
  });
  return { ...route, infoReads: () => infoReads };
}
test('unauthenticated access returns no metadata and never touches database or connection info', async () => {
  let reads = 0;
  const route = routeFor({ authorized: false, query: async () => { reads++; } });
  const result = await route.GET({});
  assert.equal(result.status, 401); assert.equal(reads, 0); assert.equal(route.infoReads(), 0);
  assert.deepEqual(Object.keys(result.body), ['error']);
  assert.match(result.headers['Cache-Control'], /no-store/);
});
test('missing config is reported without querying; database exceptions never leak details', async () => {
  const missing = await routeFor({ configured: pure.describeDatabaseConnection(''), query: async () => { throw Error('should not query'); } }).GET({});
  assert.equal(missing.body.connected, false);
  assert.equal(missing.body.connection.configured, false);
  const failed = await routeFor({ query: async () => { throw Error(syntheticUrl); } }).GET({});
  assert.equal(failed.body.connected, false); assert.deepEqual(failed.body.tables, []);
  assert.ok(!JSON.stringify(failed).includes('synthetic-password'));
  assert.match(failed.headers['Cache-Control'], /private.*no-store/);
});
test('real PostgreSQL catalog queries correctly diagnose mixed schema/index states without reading business records', async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      CREATE TABLE "Phong" (id TEXT PRIMARY KEY, "maPhong" TEXT UNIQUE);
      CREATE TABLE "AD" (id TEXT PRIMARY KEY, year INTEGER, "maAD" TEXT, UNIQUE(year,"maAD"));
      CREATE TABLE "BanNhom" (id TEXT PRIMARY KEY, year INTEGER, "maBanNhom" TEXT UNIQUE);
      CREATE UNIQUE INDEX "BanNhom_year_code" ON "BanNhom"(year,"maBanNhom");
      CREATE TABLE "TVVStruct" (id TEXT PRIMARY KEY, year INTEGER, "agentCode" TEXT);
      CREATE UNIQUE INDEX "TVV_partial" ON "TVVStruct"(year,"agentCode") WHERE year=2027;
      INSERT INTO "Phong" VALUES ('private-customer-id', 'PRIVATE-CODE');
    `);
    const statements = [];
    const route = routeFor({ query: async (parts, ...args) => {
      const text = parts.join('?'); statements.push(text);
      assert.match(text.trim(), /^SELECT /);
      assert.equal(args.length, 0);
      return (await pg.query(text)).rows;
    } });
    const result = await route.GET({});
    assert.equal(result.body.connected, true);
    assert.equal(statements.length, 2);
    assert.deepEqual(result.body.tables, [
      { table:'Phong', exists:true, hasYear:false, hasYearUnique:false, hasLegacyUnique:true },
      { table:'AD', exists:true, hasYear:true, hasYearUnique:true, hasLegacyUnique:false },
      { table:'BanNhom', exists:true, hasYear:true, hasYearUnique:true, hasLegacyUnique:true },
      { table:'TVVStruct', exists:true, hasYear:true, hasYearUnique:false, hasLegacyUnique:false },
    ]);
    assert.ok(!JSON.stringify(result.body).includes('PRIVATE-CODE'));
    assert.equal((await pg.query('SELECT count(*) FROM "Phong"')).rows[0].count, 1);
  } finally { await pg.close(); }
});
test('missing tables are explicit, not mistaken for healthy schema', () => {
  assert.ok(pure.describeStructureSchema([], []).every(row => !row.exists && !row.hasYear));
});

const report = { checkedAt: '2027-01-01T20:00:00Z', connection, connected: true, tables: pure.describeStructureSchema([], []), error: null };
function clientHarness() {
  const values = [];
  let index = 0;
  const hooks = {
    useState: initial => { const slot=index++; if (!(slot in values)) values[slot]=initial; return [values[slot], value => { values[slot]=value; }]; },
    useRef: initial => { const slot=index++; if (!(slot in values)) values[slot]={current:initial}; return values[slot]; },
  };
  const box = ({children}) => React.createElement('div',{},children);
  const dialog = { Dialog: ({open, children}) => open ? React.createElement('div',{},children):null, DialogContent:box, DialogHeader:box, DialogTitle:box, DialogDescription:box };
  const { DatabaseDiagnosticsButton } = compile('src/components/database-diagnostics-button.tsx', { react:hooks, '@/components/ui/dialog':dialog });
  const render = () => { index=0; return DatabaseDiagnosticsButton({}); };
  return { render, values };
}
test('diagnostic button runs only on click, reports the connected provider, and uses a read-only request', async () => {
  const oldFetch=global.fetch, oldWindow=global.window;
  const requests=[];
  global.window={setTimeout:()=>1, clearTimeout:()=>{}};
  global.fetch=async (url, options)=>{ requests.push({url,options});return {ok:true,status:200,json:async()=>report}; };
  try {
    const view=clientHarness(); let node=view.render();
    assert.equal(requests.length,0);
    node.props.children[0].props.onClick();
    await new Promise(resolve=>setImmediate(resolve));
    node=view.render();
    const html=renderToStaticMarkup(node);
    assert.match(html,/Supabase/);assert.match(html,/aws-0-demo.pooler.supabase.com/);
    assert.equal(requests.length,1);assert.equal(requests[0].url,'/api/admin/database-diagnostics');
    assert.equal(requests[0].options.method,undefined);assert.equal(requests[0].options.body,undefined);
    assert.equal(requests[0].options.cache,'no-store');
    assert.ok(!html.includes('synthetic-password'));
  } finally {global.fetch=oldFetch;global.window=oldWindow;}
});
test('expired session has actionable feedback and can be retried without displaying stale diagnostics', async () => {
  const oldFetch=global.fetch, oldWindow=global.window;
  global.window={setTimeout:()=>1,clearTimeout:()=>{}};
  global.fetch=async()=>({ok:false,status:401});
  try {
    const view=clientHarness();view.render().props.children[0].props.onClick();
    await new Promise(resolve=>setImmediate(resolve));
    const node=view.render();assert.match(renderToStaticMarkup(node),/hết hạn/);
    global.fetch=async()=>({ok:true,status:200,json:async()=>report});
    node.props.children[0].props.onClick();await new Promise(resolve=>setImmediate(resolve));
    assert.match(renderToStaticMarkup(view.render()),/Supabase/);
  } finally {global.fetch=oldFetch;global.window=oldWindow;}
});
test('diagnostic identity uses the same resolved connection passed to Prisma, not an unused fallback', () => {
  const names=['POSTGRES_PRISMA_URL','DATABASE_URL','DIRECT_URL'];
  const saved=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const cached=global.prisma;
  const exitListeners=new Set(process.listeners('beforeExit'));
  let passed;
  try {
    delete global.prisma;
    process.env.POSTGRES_PRISMA_URL=syntheticUrl;
    process.env.DATABASE_URL='postgres://demo:synthetic@ep-unused.neon.tech/db';
    delete process.env.DIRECT_URL;
    const moduleUnderTest=compile('src/lib/db.ts', {
      './database-diagnostics':pure,
      '@prisma/client':{PrismaClient:class {constructor(options){passed=options.datasources.db.url;} async $disconnect() {}}},
    });
    assert.deepEqual(moduleUnderTest.getDatabaseConnectionInfo(),pure.describeDatabaseConnection(passed));
    assert.equal(moduleUnderTest.getDatabaseConnectionInfo().provider,'Supabase');
  } finally {
    for(const name of names) if(saved[name]===undefined) delete process.env[name];else process.env[name]=saved[name];
    if(cached===undefined) delete global.prisma;else global.prisma=cached;
    for(const listener of process.listeners('beforeExit')) if(!exitListeners.has(listener)) process.removeListener('beforeExit',listener);
  }
});
test('double-clicking diagnostic action sends only one pending read', async () => {
  const oldFetch=global.fetch, oldWindow=global.window;
  global.window={setTimeout:()=>1,clearTimeout:()=>{}};
  let finish;let requests=0;
  global.fetch=()=>{requests++;return new Promise(resolve=>{finish=resolve;});};
  try {
    const view=clientHarness();const action=view.render().props.children[0].props.onClick;
    action();action();assert.equal(requests,1);
    finish({ok:true,status:200,json:async()=>report});
    await new Promise(resolve=>setImmediate(resolve));
    assert.match(renderToStaticMarkup(view.render()),/Supabase/);
  } finally {global.fetch=oldFetch;global.window=oldWindow;}
});
