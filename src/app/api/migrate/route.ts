import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/migrate - Run structure table creation
export async function POST() {
  try {
    // Check if Phong table exists by trying to count
    try {
      await db.phong.count();
      return NextResponse.json({ message: 'Tables already exist', status: 'ok' });
    } catch {
      // Tables don't exist yet, need to create them
    }

    // Use raw SQL to create tables
    const sqls = [
      `CREATE TABLE IF NOT EXISTS "Phong" (
        "id" TEXT NOT NULL,
        "maPhong" TEXT NOT NULL,
        "tenPhong" TEXT NOT NULL,
        "note" TEXT NOT NULL DEFAULT '',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "Phong_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "Phong_maPhong_key" ON "Phong"("maPhong")`,

      `CREATE TABLE IF NOT EXISTS "AD" (
        "id" TEXT NOT NULL,
        "maAD" TEXT NOT NULL,
        "tenAD" TEXT NOT NULL,
        "maPhong" TEXT NOT NULL DEFAULT '',
        "note" TEXT NOT NULL DEFAULT '',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "AD_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "AD_maAD_key" ON "AD"("maAD")`,

      `CREATE TABLE IF NOT EXISTS "BanNhom" (
        "id" TEXT NOT NULL,
        "maBanNhom" TEXT NOT NULL,
        "tenBanNhom" TEXT NOT NULL,
        "maAD" TEXT NOT NULL DEFAULT '',
        "note" TEXT NOT NULL DEFAULT '',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "BanNhom_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "BanNhom_maBanNhom_key" ON "BanNhom"("maBanNhom")`,

      `CREATE TABLE IF NOT EXISTS "TVVStruct" (
        "id" TEXT NOT NULL,
        "agentCode" TEXT NOT NULL,
        "agentName" TEXT NOT NULL,
        "maBanNhom" TEXT NOT NULL DEFAULT '',
        "chucVu" TEXT NOT NULL DEFAULT '',
        "ngayBatDau" TIMESTAMP(3),
        "note" TEXT NOT NULL DEFAULT '',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "TVVStruct_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "TVVStruct_agentCode_key" ON "TVVStruct"("agentCode")`,
    ];

    for (const sql of sqls) {
      await db.$executeRawUnsafe(sql);
    }

    return NextResponse.json({ message: 'Structure tables created successfully', status: 'created' });
  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { error: 'Migration failed: ' + String(error) },
      { status: 500 }
    );
  }
}

// PATCH /api/migrate - Add missing columns to existing tables
export async function PATCH() {
  try {
    const results: string[] = [];

    // Year partition: preserve every existing row as 2026 and allow an
    // independent 2027 structure/data set without changing the 2026 rows.
    const yearTables = ['CalendarEvent', 'Contract', 'Staff', 'Recruiter', 'LeaderInfo', 'MonthlyRevenue', 'Phong', 'AD', 'BanNhom', 'TVVStruct', 'TuyenNgang'];
    for (const table of yearTables) {
      await db.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL DEFAULT 2026`);
    }
    const oldKeys = ['Contract_contractNumber_key', 'Staff_agentCode_key', 'Recruiter_agentCode_key', 'LeaderInfo_agentCode_key', 'Phong_maPhong_key', 'AD_maAD_key', 'BanNhom_maBanNhom_key', 'TVVStruct_agentCode_key', 'TuyenNgang_agentCode_key'];
    for (const key of oldKeys) await db.$executeRawUnsafe(`ALTER TABLE IF EXISTS "${key.split('_')[0]}" DROP CONSTRAINT IF EXISTS "${key}"`);
    const uniqueIndexes = [
      ['Contract', 'year', 'contractNumber'], ['Staff', 'year', 'agentCode'], ['Recruiter', 'year', 'agentCode'],
      ['LeaderInfo', 'year', 'agentCode'], ['Phong', 'year', 'maPhong'], ['AD', 'year', 'maAD'],
      ['BanNhom', 'year', 'maBanNhom'], ['TVVStruct', 'year', 'agentCode'], ['TuyenNgang', 'year', 'agentCode'],
    ];
    for (const [table, year, code] of uniqueIndexes) {
      await db.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "${table}_${year}_${code}_key" ON "${table}"("${year}", "${code}")`);
    }
    results.push('Year partition ready: existing data remains 2026; 2027 has independent keys');

    // Add secondaryTotalAFYPMin and secondaryTotalIPMin to Contest if missing
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "Contest" ADD COLUMN IF NOT EXISTS "secondaryTotalAFYPMin" DOUBLE PRECISION NOT NULL DEFAULT 0`);
      results.push('Added secondaryTotalAFYPMin to Contest');
    } catch (e: any) {
      if (e?.message?.includes('already exists')) results.push('secondaryTotalAFYPMin already exists');
      else results.push('Error adding secondaryTotalAFYPMin: ' + String(e));
    }
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "Contest" ADD COLUMN IF NOT EXISTS "secondaryTotalIPMin" DOUBLE PRECISION NOT NULL DEFAULT 0`);
      results.push('Added secondaryTotalIPMin to Contest');
    } catch (e: any) {
      if (e?.message?.includes('already exists')) results.push('secondaryTotalIPMin already exists');
      else results.push('Error adding secondaryTotalIPMin: ' + String(e));
    }
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "Contest" ADD COLUMN IF NOT EXISTS "referenceContestId" TEXT NOT NULL DEFAULT ''`);
      results.push('Added referenceContestId to Contest');
    } catch (e: any) {
      if (e?.message?.includes('already exists')) results.push('referenceContestId already exists');
      else results.push('Error adding referenceContestId: ' + String(e));
    }
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "Contest" ADD COLUMN IF NOT EXISTS "includeTNInPassCount" BOOLEAN NOT NULL DEFAULT false`);
      results.push('Added includeTNInPassCount to Contest');
    } catch (e: any) {
      if (e?.message?.includes('already exists')) results.push('includeTNInPassCount already exists');
      else results.push('Error adding includeTNInPassCount: ' + String(e));
    }

    return NextResponse.json({ message: 'Column migration completed', results });
  } catch (error) {
    console.error('Column migration error:', error);
    return NextResponse.json(
      { error: 'Column migration failed: ' + String(error) },
      { status: 500 }
    );
  }
}
