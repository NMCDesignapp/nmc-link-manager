import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const migration = fs.readFileSync('prisma/migrations/20270101030000_drop_legacy_structure_code_indexes/migration.sql', 'utf8');
const models = [['Phong', 'maPhong'], ['AD', 'maAD'], ['BanNhom', 'maBanNhom'], ['TVVStruct', 'agentCode']];
for (const constraint of [false, true]) test(`migration handles legacy ${constraint ? 'constraints' : 'standalone indexes'}, keeps 2026 rows and year uniqueness`, async () => {
  const db = new PGlite();
  try {
    for (const [table, code] of models) {
      await db.exec(`CREATE TABLE "${table}" (id TEXT PRIMARY KEY, year INTEGER NOT NULL DEFAULT 2026, "${code}" TEXT NOT NULL, note TEXT);`);
      await db.exec(constraint
        ? `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_${code}_key" UNIQUE ("${code}");`
        : `CREATE UNIQUE INDEX "${table}_${code}_key" ON "${table}"("${code}");`);
      await db.query(`INSERT INTO "${table}" VALUES ($1, 2026, $2, $3)`, ['old', 'DEMO', 'original']);
      await assert.rejects(db.query(`INSERT INTO "${table}" VALUES ('new', 2027, 'DEMO', 'new')`));
    }
    await db.exec(migration);
    await db.exec(migration); // idempotent maintenance/recovery script
    for (const [table, code] of models) {
      await db.exec(`INSERT INTO "${table}" VALUES ('new', 2027, 'DEMO', 'new');`);
      const rows = await db.query(`SELECT * FROM "${table}" WHERE year=2026`);
      assert.deepEqual(rows.rows, [{ id: 'old', year: 2026, [code]: 'DEMO', note: 'original' }]);
      await assert.rejects(db.exec(`INSERT INTO "${table}" VALUES ('duplicate', 2027, 'DEMO', 'bad')`));
    }
  } finally { await db.close(); }
});
test('invalid duplicate year data aborts migration before legacy protection is removed', async () => {
  const db = new PGlite();
  try {
    for (const [table, code] of models) await db.exec(`CREATE TABLE "${table}" (year INTEGER, "${code}" TEXT);`);
    await db.exec(`CREATE UNIQUE INDEX "Phong_maPhong_key" ON "Phong"("maPhong");
      INSERT INTO "Phong" VALUES (2026, 'P'); INSERT INTO "AD" VALUES (2027,'D'),(2027,'D');`);
    await assert.rejects(db.exec(migration));
    await db.exec('ROLLBACK');
    const result = await db.query(`SELECT indexname FROM pg_indexes WHERE indexname='Phong_maPhong_key'`);
    assert.equal(result.rows.length, 1);
    assert.deepEqual((await db.query('SELECT * FROM "Phong"')).rows, [{ year: 2026, maPhong: 'P' }]);
  } finally { await db.close(); }
});
