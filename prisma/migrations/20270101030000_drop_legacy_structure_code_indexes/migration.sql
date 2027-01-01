-- Older Prisma migrations created UNIQUE INDEX, not UNIQUE CONSTRAINT.
-- DROP CONSTRAINT alone left those indexes blocking reuse of codes in 2027.
-- No rows or year values are changed. Keep per-year uniqueness throughout.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE UNIQUE INDEX IF NOT EXISTS "Phong_year_maPhong_key" ON "Phong"("year", "maPhong");
CREATE UNIQUE INDEX IF NOT EXISTS "AD_year_maAD_key" ON "AD"("year", "maAD");
CREATE UNIQUE INDEX IF NOT EXISTS "BanNhom_year_maBanNhom_key" ON "BanNhom"("year", "maBanNhom");
CREATE UNIQUE INDEX IF NOT EXISTS "TVVStruct_year_agentCode_key" ON "TVVStruct"("year", "agentCode");
ALTER TABLE "Phong" DROP CONSTRAINT IF EXISTS "Phong_maPhong_key";
ALTER TABLE "AD" DROP CONSTRAINT IF EXISTS "AD_maAD_key";
ALTER TABLE "BanNhom" DROP CONSTRAINT IF EXISTS "BanNhom_maBanNhom_key";
ALTER TABLE "TVVStruct" DROP CONSTRAINT IF EXISTS "TVVStruct_agentCode_key";
DROP INDEX IF EXISTS "Phong_maPhong_key";
DROP INDEX IF EXISTS "AD_maAD_key";
DROP INDEX IF EXISTS "BanNhom_maBanNhom_key";
DROP INDEX IF EXISTS "TVVStruct_agentCode_key";
COMMIT;
