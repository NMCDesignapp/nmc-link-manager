-- Allow the same business code to exist independently in 2026 and 2027.
ALTER TABLE "Contract" DROP CONSTRAINT IF EXISTS "Contract_contractNumber_key";
ALTER TABLE "Staff" DROP CONSTRAINT IF EXISTS "Staff_agentCode_key";
ALTER TABLE "Recruiter" DROP CONSTRAINT IF EXISTS "Recruiter_agentCode_key";
ALTER TABLE "LeaderInfo" DROP CONSTRAINT IF EXISTS "LeaderInfo_agentCode_key";
ALTER TABLE "Phong" DROP CONSTRAINT IF EXISTS "Phong_maPhong_key";
ALTER TABLE "AD" DROP CONSTRAINT IF EXISTS "AD_maAD_key";
ALTER TABLE "BanNhom" DROP CONSTRAINT IF EXISTS "BanNhom_maBanNhom_key";
ALTER TABLE "TVVStruct" DROP CONSTRAINT IF EXISTS "TVVStruct_agentCode_key";
ALTER TABLE "TuyenNgang" DROP CONSTRAINT IF EXISTS "TuyenNgang_agentCode_key";

CREATE UNIQUE INDEX IF NOT EXISTS "Contract_year_contractNumber_key" ON "Contract"("year", "contractNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "Staff_year_agentCode_key" ON "Staff"("year", "agentCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Recruiter_year_agentCode_key" ON "Recruiter"("year", "agentCode");
CREATE UNIQUE INDEX IF NOT EXISTS "LeaderInfo_year_agentCode_key" ON "LeaderInfo"("year", "agentCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Phong_year_maPhong_key" ON "Phong"("year", "maPhong");
CREATE UNIQUE INDEX IF NOT EXISTS "AD_year_maAD_key" ON "AD"("year", "maAD");
CREATE UNIQUE INDEX IF NOT EXISTS "BanNhom_year_maBanNhom_key" ON "BanNhom"("year", "maBanNhom");
CREATE UNIQUE INDEX IF NOT EXISTS "TVVStruct_year_agentCode_key" ON "TVVStruct"("year", "agentCode");
CREATE UNIQUE INDEX IF NOT EXISTS "TuyenNgang_year_agentCode_key" ON "TuyenNgang"("year", "agentCode");
