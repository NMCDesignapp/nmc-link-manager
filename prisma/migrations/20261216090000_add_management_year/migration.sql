-- Partition Management/Data Hub records by business year.
-- Existing rows remain in 2026 via the column defaults.
ALTER TABLE "Contract" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "Staff" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "Recruiter" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "LeaderInfo" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "MonthlyRevenue" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "Phong" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "AD" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "BanNhom" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "TVVStruct" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "TuyenNgang" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;

DROP INDEX IF EXISTS "Contract_contractNumber_key";
DROP INDEX IF EXISTS "Staff_agentCode_key";
DROP INDEX IF EXISTS "Recruiter_agentCode_key";
DROP INDEX IF EXISTS "LeaderInfo_agentCode_key";
DROP INDEX IF EXISTS "Phong_maPhong_key";
DROP INDEX IF EXISTS "AD_maAD_key";
DROP INDEX IF EXISTS "BanNhom_maBanNhom_key";
DROP INDEX IF EXISTS "TVVStruct_agentCode_key";
DROP INDEX IF EXISTS "TuyenNgang_agentCode_key";

CREATE UNIQUE INDEX "Contract_contractNumber_year_key" ON "Contract"("contractNumber", "year");
CREATE UNIQUE INDEX "Staff_agentCode_year_key" ON "Staff"("agentCode", "year");
CREATE UNIQUE INDEX "Recruiter_agentCode_year_key" ON "Recruiter"("agentCode", "year");
CREATE UNIQUE INDEX "LeaderInfo_agentCode_year_key" ON "LeaderInfo"("agentCode", "year");
CREATE UNIQUE INDEX "Phong_maPhong_year_key" ON "Phong"("maPhong", "year");
CREATE UNIQUE INDEX "AD_maAD_year_key" ON "AD"("maAD", "year");
CREATE UNIQUE INDEX "BanNhom_maBanNhom_year_key" ON "BanNhom"("maBanNhom", "year");
CREATE UNIQUE INDEX "TVVStruct_agentCode_year_key" ON "TVVStruct"("agentCode", "year");
CREATE UNIQUE INDEX "TuyenNgang_agentCode_year_key" ON "TuyenNgang"("agentCode", "year");

CREATE INDEX "Contract_year_idx" ON "Contract"("year");
CREATE INDEX "Staff_year_idx" ON "Staff"("year");
CREATE INDEX "Recruiter_year_idx" ON "Recruiter"("year");
CREATE INDEX "LeaderInfo_year_idx" ON "LeaderInfo"("year");
CREATE INDEX "MonthlyRevenue_year_idx" ON "MonthlyRevenue"("year");
CREATE INDEX "Phong_year_idx" ON "Phong"("year");
CREATE INDEX "AD_year_idx" ON "AD"("year");
CREATE INDEX "BanNhom_year_idx" ON "BanNhom"("year");
CREATE INDEX "TVVStruct_year_idx" ON "TVVStruct"("year");
CREATE INDEX "TuyenNgang_year_idx" ON "TuyenNgang"("year");
