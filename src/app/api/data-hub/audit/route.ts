import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isAuthorizedDataHubRequest } from '@/lib/data-hub-auth';
import { isAdminRequest } from '@/lib/admin-session';
import { CARRYOVER_SETTING_PREFIX } from '@/lib/carryover-contracts';

const REPORT_KEY = 'nmc-data-hub-audit-report';

export async function GET(request: NextRequest) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Cần đăng nhập quản trị' }, { status: 401 });
  const row = await db.setting.findUnique({ where: { key: REPORT_KEY } });
  return NextResponse.json(row ? JSON.parse(row.value || '{}') : {}, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedDataHubRequest(request)) return NextResponse.json({ error: 'Không được phép' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.sources) || body.sources.length > 100) return NextResponse.json({ error: 'Báo cáo không hợp lệ' }, { status: 400 });
  const report: Array<Record<string, unknown>> = [];
  for (const source of body.sources) {
    const item: Record<string, unknown> = {
      id: String(source.id || '').slice(0, 120), file: String(source.file || '').slice(0, 1000),
      kind: String(source.kind || ''), supportingFiles: Array.isArray(source.supportingFiles) ? source.supportingFiles.slice(0, 10) : [],
      sheet: String(source.sheet || '').slice(0, 200), outputCount: source.outputCount ?? null,
      inputAfterTransformCount: source.inputAfterTransformCount ?? null,
      filters: Array.isArray(source.filters) ? source.filters.slice(0, 20) : [],
      rules: Array.isArray(source.rules) ? source.rules.slice(0, 20).map(String) : [],
      details: source.details || {}, error: source.error ? String(source.error).slice(0, 1000) : undefined,
    };
    if (Array.isArray(source.keys) && source.keys.length <= 100000) {
      try {
        const collection = source.collection;
        const records = collection === 'tvv' ? await db.tVVStruct.findMany({ select: { agentCode: true } })
          : collection === 'leaders' ? await db.leaderInfo.findMany({ select: { agentCode: true } })
          : collection === 'recruiters' ? await db.recruiter.findMany({ select: { agentCode: true } })
          : source.kind === 'revenue-history' ? await db.contract.findMany({ where: { nguonDuLieu: { contains: 'NMC_DOANHSO:' } }, select: { contractNumber: true } })
          : source.kind === 'revenue-carryover' ? await db.setting.findMany({ where: { key: { startsWith: CARRYOVER_SETTING_PREFIX } }, select: { value: true } }).then(rows => rows.flatMap(row => {
            try { return (JSON.parse(row.value || '{}').contracts || []).map((contract: { contractNumber?: string }) => ({ contractNumber: contract.contractNumber })); }
            catch { return []; }
          })) : null;
        if (records) {
          const normalize = (value: unknown) => String(value ?? '').trim().toUpperCase();
          const sourceKeys: string[] = Array.isArray(source.keys)
            ? source.keys.map(normalize).filter((key: string) => key.length > 0) : [];
          const expected = new Set<string>(sourceKeys);
          const actualKeys: string[] = records.map(row => normalize('agentCode' in row ? row.agentCode : row.contractNumber))
            .filter((key: string) => key.length > 0);
          const actual = new Set<string>(actualKeys);
          const missing = [...expected].filter(key => !actual.has(key));
          const extra = [...actual].filter(key => !expected.has(key));
          item.comparison = { expected: expected.size, actual: actual.size, matched: expected.size - missing.length,
            missing, extra, duplicateSourceKeys: sourceKeys.length - expected.size };
        }
      } catch { item.comparisonError = 'Chưa đọc được danh sách trong app'; }
    }
    report.push(item);
  }
  const value = JSON.stringify({ checkedAt: new Date().toISOString(), sources: report });
  await db.setting.upsert({ where: { key: REPORT_KEY }, update: { value }, create: { key: REPORT_KEY, value } });
  return NextResponse.json({ ok: true });
}
