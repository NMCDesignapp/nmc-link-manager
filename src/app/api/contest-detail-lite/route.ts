import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const recruitedAgentScopeKey = (id: string) => `contest-recruited-agent-scope-${id}`;
const groupLeaderScopeKey = (id: string) => `contest-group-leader-scope-${id}`;
const recruitedAgentEffectiveDateFromKey = (id: string) => `contest-recruited-agent-effective-date-from-${id}`;
const recruitedAgentDateKey = (id: string) => `contest-recruited-agent-date-${id}`;
const secondaryContractCountKey = (id: string) => `contest-secondary-contract-count-${id}`;
const issueEndDateKey = (id: string) => `contest-issue-end-date-${id}`;

const contestDetailSelect = {
  id: true, title: true, startDate: true, endDate: true, issueDate: true,
  conditionType: true, targetType: true, bonusTiers: true, participants: true,
  usePhase2: true, phase2StartDate: true, phase2EndDate: true, bonusTiers2: true,
  useSecondaryCondition: true, secondaryAFYPMin: true, secondaryIPMin: true,
  secondaryLuotHDMin: true, secondaryLuotHDCMin: true, secondaryLuotHDFilter: true,
  secondaryLuotHDCFilter: true, secondaryTotalAFYPMin: true, secondaryTotalIPMin: true,
  hideNotAchieved: true, includeIndividualNTD: true, includeIndividualTN: true,
  luotHDThreshold: true, luotHDCTThreshold: true, tvv90MaxMonths: true,
  tvv90MinIP: true, referenceContestId: true, includeTNInPassCount: true,
  topN: true, topNMinIP: true, topNValueType: true,
  useTopRanking: true, topRewardAmounts: true,
  filterByEffectiveDate: true,
  csvContractUrl: true, csvStaffUrl: true, csvRecruiterUrl: true,
  createdAt: true, updatedAt: true,
} as const;

/**
 * Trả cấu hình đầy đủ của một chương trình nhưng không đưa poster base64 lớn
 * vào JSON. recruitedAgentScope được lưu tương thích trong Setting vì DB production
 * hiện chưa có cột tương ứng trên Contest.
 */
export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Thiếu ID chương trình thi đua' }, { status: 400 });
    }

    const contest = await db.contest.findUnique({ where: { id }, select: contestDetailSelect });
    if (!contest) {
      return NextResponse.json({ error: 'Không tìm thấy chương trình thi đua' }, { status: 404 });
    }

    let recruitedAgentScope = 'all';
    try {
      const setting = await db.setting.findUnique({
        where: { key: recruitedAgentScopeKey(id) },
        select: { value: true },
      });
      if (setting?.value === 'tvvm' || setting?.value === 'date_range') recruitedAgentScope = setting.value;
    } catch (error) {
      console.warn('[contest-detail-lite] recruitedAgentScope fallback read failed:', (error as Error)?.message);
    }
    const groupLeaderSetting = await db.setting.findUnique({ where: { key: groupLeaderScopeKey(id) }, select: { value: true } }).catch(() => null);
    const groupLeaderScope = groupLeaderSetting?.value === 'ttn' ? 'ttn' : 'leader';
    const recruitEffectiveDateSetting = await db.setting.findUnique({ where: { key: recruitedAgentEffectiveDateFromKey(id) }, select: { value: true } }).catch(() => null);
    const recruitedAgentEffectiveDateFrom = /^\d{4}-\d{2}-\d{2}$/.test(recruitEffectiveDateSetting?.value || '') ? recruitEffectiveDateSetting!.value : null;
    const recruitedAgentDateSetting = await db.setting.findUnique({ where: { key: recruitedAgentDateKey(id) }, select: { value: true } }).catch(() => null);
    let recruitedAgentDateFrom: string | null = null;
    let recruitedAgentDateTo: string | null = null;
    try {
      const parsedDates = JSON.parse(recruitedAgentDateSetting?.value || 'null');
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(parsedDates?.from || ''))) recruitedAgentDateFrom = String(parsedDates.from);
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(parsedDates?.to || ''))) recruitedAgentDateTo = String(parsedDates.to);
    } catch {}

    let tvvContractCountMin = 2;
    let secondaryContractCountMin = 0;
    let secondaryContractIPMin = 0;
    let secondaryContractAFYPMin = 0;
    let tvvmStartYear = 2026;
    try {
      const setting = await db.setting.findUnique({ where: { key: secondaryContractCountKey(id) }, select: { value: true } });
      const parsed = JSON.parse(setting?.value || 'null');
      const tvvCount = Number(parsed?.tvvContractCountMin);
      if (Number.isFinite(tvvCount) && tvvCount >= 1) tvvContractCountMin = Math.floor(tvvCount);
      const count = Number(parsed?.secondaryContractCountMin);
      const ip = Number(parsed?.secondaryContractIPMin);
      const afyp = Number(parsed?.secondaryContractAFYPMin);
      if (Number.isFinite(count)) secondaryContractCountMin = Math.max(0, Math.floor(count));
      if (Number.isFinite(ip)) secondaryContractIPMin = Math.max(0, ip);
      if (Number.isFinite(afyp)) secondaryContractAFYPMin = Math.max(0, afyp);
      const tvvmYear = Number(parsed?.tvvmStartYear);
      if (Number.isFinite(tvvmYear) && tvvmYear >= 2000) tvvmStartYear = Math.floor(tvvmYear);
    } catch (error) {
      console.warn('[contest-detail-lite] secondary contract count read failed:', (error as Error)?.message);
    }

    // Luôn đọc cùng mốc Ngày phát hành đến mà trang Thi đua đã lưu.
    // Không tự đoán mốc này từ ngày hiệu lực hoặc ngày phát hành bắt đầu.
    const storedIssueEnd = await db.setting.findUnique({
      where: { key: issueEndDateKey(id) }, select: { value: true },
    });
    const issueEndDate = storedIssueEnd?.value && /^\d{4}-\d{2}-\d{2}$/.test(storedIssueEnd.value)
      ? storedIssueEnd.value
      : null;

    const version = contest.updatedAt instanceof Date
      ? contest.updatedAt.getTime()
      : new Date(contest.updatedAt).getTime();

    return NextResponse.json(
      {
        ...contest,
        issueEndDate,
        recruitedAgentScope,
        groupLeaderScope,
        recruitedAgentEffectiveDateFrom,
        recruitedAgentDateFrom,
        recruitedAgentDateTo,
        tvvContractCountMin,
        secondaryContractCountMin,
        secondaryContractIPMin,
        secondaryContractAFYPMin,
        tvvmStartYear,
        posterUrl: `/api/contest-poster/${encodeURIComponent(contest.id)}?v=${Number.isFinite(version) ? version : 0}`,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } },
    );
  } catch (error: any) {
    console.error('[contest-detail-lite] GET failed:', error?.message || error);
    return NextResponse.json(
      { error: 'Không thể tải chương trình thi đua', details: error?.message || String(error) },
      { status: 500 },
    );
  }
}

