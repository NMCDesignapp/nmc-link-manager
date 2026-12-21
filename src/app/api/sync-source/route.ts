import { NextRequest, NextResponse } from 'next/server';
import { db, withRetry } from '@/lib/db';
import { getSyncSource, setSyncSource, type SyncSource } from '@/lib/sync-source';
import { CARRYOVER_SETTING_PREFIX, bangkokMonth } from '@/lib/carryover-contracts';

async function carryoverCount() {
  const row = await db.setting.findUnique({
    where: { key: `${CARRYOVER_SETTING_PREFIX}${bangkokMonth()}` },
    select: { value: true },
  });
  try { return JSON.parse(row?.value || '{}').contracts?.length ?? 0; } catch { return 0; }
}

const STATUS_KEYS = [
  'nmc-data-hub-last-seen-at',
  'nmc-data-hub-last-sync-at',
  'nmc-data-hub-last-result',
  'nmc-data-hub-config',
  'nmc-data-hub-source-settings',
  'nmc-data-hub-target-app-url',
  'nmc-data-hub-app-counts',
  'nmc-data-hub-applied-source-settings',
  'nmc-google-last-sync-at',
  'nmc-sync-source-updated-at',
  'nmc-sync-source-reason',
];

async function readStatus() {
  const source = await getSyncSource();
  const rows = await withRetry(() => db.setting.findMany({
    where: { key: { in: STATUS_KEYS } },
    select: { key: true, value: true },
  }));
  const values = Object.fromEntries(rows.map(item => [item.key, item.value || '']));
  const config = (() => { try { return JSON.parse(values['nmc-data-hub-config'] || '{}'); } catch { return {}; } })();
  const sourceSettings = (() => { try { return JSON.parse(values['nmc-data-hub-source-settings'] || '[]'); } catch { return []; } })();
  const resultRows = (() => { try { return JSON.parse(values['nmc-data-hub-last-result'] || '[]'); } catch { return []; } })();
  const appCounts = (() => { try { return JSON.parse(values['nmc-data-hub-app-counts'] || '{}'); } catch { return {}; } })();
  const appliedSourceSettings = (() => { try { return JSON.parse(values['nmc-data-hub-applied-source-settings'] || '[]'); } catch { return []; } })();
  const sourceCounts: Record<string, number | null> = {};
  await Promise.all((config.sources || []).map(async (item: any) => {
    try {
      const count = item.collection === 'tvv' ? await db.tVVStruct.count()
        : item.collection === 'leaders' ? await db.leaderInfo.count()
        : item.collection === 'recruiters' ? await db.recruiter.count()
        : item.collection === 'clb-members' ? await db.clbMember.count()
        : item.collection === 'tuyen-ngang' ? await db.tuyenNgang.count()
        : item.kind === 'revenue' ? await db.contract.count({ where: { nguonDuLieu: { contains: 'NMC_TAMTHU:' } } })
        : item.kind === 'revenue-history' ? await db.contract.count({ where: { nguonDuLieu: { contains: 'NMC_DOANHSO' } } })
        : item.kind === 'revenue-carryover' ? await carryoverCount()
        : item.kind === 'tamthu-detail' ? await db.tamthuDetail.count({ where: { monthKey: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' }).format(new Date()) } })
        : item.kind === 'saoviet' ? await db.saoVietData.count({ where: { program: String(item.program || '').replace('saoviet-', '') } })
        : null;
      sourceCounts[item.id] = count;
    } catch { sourceCounts[item.id] = null; }
  }));
  const lastSeenAt = values['nmc-data-hub-last-seen-at'] || '';
  const seenMs = lastSeenAt ? Date.parse(lastSeenAt) : Number.NaN;
  const dataHubOnline = source === 'data-hub' && Number.isFinite(seenMs) && Date.now() - seenMs < 90_000;
  const lastSyncAt = source === 'google'
    ? (values['nmc-google-last-sync-at'] || '')
    : (values['nmc-data-hub-last-sync-at'] || '');
  const targetUrl = await db.setting.findUnique({ where: { key: 'nmc-data-hub-target-app-url' }, select: { value: true } });
  const sourceFilterSettings = await db.setting.findUnique({ where: { key: 'nmc-data-hub-source-settings' }, select: { value: true } });
  return {
    source,
    googleEnabled: source === 'google',
    dataHubEnabled: source === 'data-hub',
    dataHubOnline,
    lastSeenAt,
    lastSyncAt,
    lastResult: values['nmc-data-hub-last-result'] || '',
    config,
    sourceSettings: sourceFilterSettings?.value ? (() => { try { return JSON.parse(sourceFilterSettings.value); } catch { return sourceSettings; } })() : sourceSettings,
    sourceCounts,
    appCounts,
    appliedSourceSettings,
    lastResult: JSON.stringify(resultRows),
    targetAppUrl: targetUrl?.value || '',
    sourceUpdatedAt: values['nmc-sync-source-updated-at'] || '',
    sourceReason: values['nmc-sync-source-reason'] || '',
  };
}

export async function GET() {
  try {
    return NextResponse.json(await readStatus(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('GET /api/sync-source error:', error);
    return NextResponse.json({ error: 'Không đọc được trạng thái đồng bộ' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const source = body?.source as SyncSource;
    if (source !== 'data-hub' && source !== 'google') {
      return NextResponse.json({ error: 'source phải là data-hub hoặc google' }, { status: 400 });
    }
    await setSyncSource(source, body?.reason === 'data-hub-agent' ? 'data-hub-agent' : 'main-app-toggle');
    return NextResponse.json(await readStatus());
  } catch (error) {
    console.error('POST /api/sync-source error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Không đổi được nguồn đồng bộ' }, { status: 500 });
  }
}
