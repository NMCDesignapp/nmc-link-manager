import { resolveDataYear } from "@/lib/business-year"
import { NextResponse } from 'next/server'
import { db, withRetry } from '@/lib/db'
import { readCarryoverSnapshots } from '@/lib/carryover-store'

const contractSelect = {
  id: true, year: true, stt: true, contractNumber: true, agentCode: true, agentName: true,
  position: true, ban: true, maTruongBan: true, nhom: true, maBanNhom: true,
  maTruongBanNhom: true, maDL: true, maNhom: true, leaderAgentCode: true,
  ngayBatDauLamViec: true, effectiveDate: true, issueDate: true,
  pdt10DT: true, fyp: true, nguonDuLieu: true, hopDongToChuc: true,
  dkDongPhi: true, phiDongThem: true, afypChuaTru10DT: true, afyp: true,
  ad: true, nhom2: true, ngayBatDauLamViec2: true,
  thangTD: true, namTD: true, thangHL: true,
  tinhLuot3tr: true, maDaiLyTD: true, danhDauTVV: true,
  chucVu2: true, recruiterCode: true, startDate: true,
} as const

function isMissingContractStatusColumn(error: unknown) {
  const prismaError = error as { code?: string; meta?: { column?: string } }
  return prismaError?.code === 'P2022'
    && String(prismaError.meta?.column || '').includes('contractStatus')
}

async function fetchContracts(year: number) {
  try {
    return await db.contract.findMany({
      where: { year },
      select: { ...contractSelect, contractStatus: true },
      orderBy: { effectiveDate: 'asc' },
    })
  } catch (error) {
    if (!isMissingContractStatusColumn(error)) throw error

    console.warn('[quan-ly/all] Contract.contractStatus is not migrated; using empty values')
    const contracts = await db.contract.findMany({
      where: { year },
      select: contractSelect,
      orderBy: { effectiveDate: 'asc' },
    })
    return contracts.map(contract => ({ ...contract, contractStatus: '' }))
  }
}

// GET /api/quan-ly/all - Fetch all data in one request for faster page load
export async function GET(request: Request) {
  try {
    const rawYear = Number(new URL(request.url).searchParams.get('year'))
    const year = resolveDataYear(rawYear)
    const [leaders, revenue, contracts, staff, recruiters, tvvStruct, carryoverSnapshots] = await withRetry(() =>
      Promise.all([
        db.leaderInfo.findMany({ where: { year }, orderBy: { agentName: 'asc' } }),
        db.monthlyRevenue.findMany({ where: { year }, orderBy: [{ month: 'desc' }, { nhom: 'asc' }] }),
        fetchContracts(year),
        db.staff.findMany({
          where: { year },
          select: {
            id: true, nhom: true, maNhom: true, agentCode: true, agentName: true,
            position: true, startDate: true,
          },
          orderBy: [{ nhom: 'asc' }, { agentName: 'asc' }],
        }),
        db.recruiter.findMany({
          where: { year },
          select: {
            id: true, nhom: true, agentCode: true, agentName: true,
            position: true, startDate: true,
          },
          orderBy: [{ nhom: 'asc' }, { agentName: 'asc' }],
        }),
        db.tVVStruct.findMany({
          where: { year },
          select: {
            id: true, agentCode: true, agentName: true, maBanNhom: true,
            chucVu: true, ngayBatDau: true, maTVVTuyendung: true, note: true,
          },
          orderBy: { agentName: 'asc' },
        }),
        readCarryoverSnapshots(),
      ])
    )
    const yearCarryoverSnapshots = year === 2026
      ? carryoverSnapshots.filter(snapshot => String(snapshot.month).startsWith(`${year}-`))
      : []

    return NextResponse.json({ year, leaders, revenue, contracts, staff, recruiters, tvvStruct, carryoverContracts: yearCarryoverSnapshots.flatMap(s => s.contracts), carryoverSnapshots: yearCarryoverSnapshots.map(({ month, updatedAt, contracts }) => ({ month, updatedAt, count: contracts.length })) }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('Error fetching all data:', error)
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 })
  }
}
