import { db } from '@/lib/db'

let schemaPromise: Promise<void> | null = null

const statements = [
  'ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "Staff" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "Recruiter" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "LeaderInfo" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "MonthlyRevenue" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "Phong" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "AD" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "BanNhom" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "TVVStruct" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'ALTER TABLE "TuyenNgang" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026',
  'DROP INDEX IF EXISTS "Contract_contractNumber_key"',
  'DROP INDEX IF EXISTS "Staff_agentCode_key"',
  'DROP INDEX IF EXISTS "Recruiter_agentCode_key"',
  'DROP INDEX IF EXISTS "LeaderInfo_agentCode_key"',
  'DROP INDEX IF EXISTS "Phong_maPhong_key"',
  'DROP INDEX IF EXISTS "AD_maAD_key"',
  'DROP INDEX IF EXISTS "BanNhom_maBanNhom_key"',
  'DROP INDEX IF EXISTS "TVVStruct_agentCode_key"',
  'DROP INDEX IF EXISTS "TuyenNgang_agentCode_key"',
  'CREATE UNIQUE INDEX IF NOT EXISTS "Contract_contractNumber_year_key" ON "Contract"("contractNumber", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "Staff_agentCode_year_key" ON "Staff"("agentCode", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "Recruiter_agentCode_year_key" ON "Recruiter"("agentCode", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "LeaderInfo_agentCode_year_key" ON "LeaderInfo"("agentCode", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "Phong_maPhong_year_key" ON "Phong"("maPhong", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "AD_maAD_year_key" ON "AD"("maAD", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "BanNhom_maBanNhom_year_key" ON "BanNhom"("maBanNhom", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "TVVStruct_agentCode_year_key" ON "TVVStruct"("agentCode", "year")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "TuyenNgang_agentCode_year_key" ON "TuyenNgang"("agentCode", "year")',
]

export function ensureManagementYearSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      for (const sql of statements) await db.$executeRawUnsafe(sql)
    })().catch(error => {
      schemaPromise = null
      throw error
    })
  }
  return schemaPromise
}
