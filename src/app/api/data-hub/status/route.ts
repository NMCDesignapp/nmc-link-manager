import { NextRequest, NextResponse } from 'next/server';
import { db, withRetry } from '@/lib/db';
import { isAuthorizedDataHubRequest } from '@/lib/data-hub-auth';
import { getSyncSource } from '@/lib/sync-source';
import { CARRYOVER_SETTING_PREFIX, bangkokMonth } from '@/lib/carryover-contracts';

async function carryoverCount() {
  const row = await db.setting.findUnique({
    where: { key: `${CARRYOVER_SETTING_PREFIX}${bangkokMonth()}` },
    select: { value: true },
  });
  try { return JSON.parse(row?.value || '{}').contracts?.length ?? 0; } catch { return 0; }
}

export async function POST(request: NextRequest) {
  try {
    if (!isAuthorizedDataHubRequest(request)) {
      return NextResponse.json({ error: 'Không được phép cập nhật trạng thái Data Hub' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const now = new Date();
    const phase = body?.phase === 'sync-complete' ? 'sync-complete' : 'heartbeat';
    const updates: Record<string, string> = {
      'nmc-data-hub-last-seen-at': now.toISOString(),
    };
    if (phase === 'sync-complete' && body?.appliedSourceSettings !== undefined) {
      updates['nmc-data-hub-applied-source-settings'] = String(body.appliedSourceSettings).slice(0, 100000);
    }
    if (body?.config && typeof body.config === 'object') {
      const safeConfig = { ...body.config, observedAppUrl: body.config.appUrl, appUrl: undefined };
      updates['nmc-data-hub-config'] = JSON.stringify(safeConfig);
    }
    let successful = false;

    if (phase === 'sync-complete') {
      const results = Array.isArray(body?.results) ? body.results : [];
      for (const result of results as any[]) {
        if (!result || typeof result !== 'object') continue;
        result.syncedAt = result.ok ? now.toISOString() : undefined;
        if (result.ok && result.readCount == null) result.readCount = result.count ?? null;
        if (result.ok && result.sentCount == null) result.sentCount = result.count ?? null;
        if (result.ok) {
          const sourceConfig = (body?.config?.sources || []).find((item: any) => item.id === result.id);
          try {
            result.appCount = sourceConfig?.collection === 'tvv' ? await db.tVVStruct.count()
              : sourceConfig?.collection === 'leaders' ? await db.leaderInfo.count()
              : sourceConfig?.collection === 'recruiters' ? await db.recruiter.count()
              : sourceConfig?.collection === 'clb-members' ? await db.clbMember.count()
              : sourceConfig?.collection === 'tuyen-ngang' ? await db.tuyenNgang.count()
              : sourceConfig?.kind === 'tamthu-detail' ? await db.tamthuDetail.count({ where: { monthKey: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' }).format(now) } })
              : sourceConfig?.kind === 'saoviet' ? await db.saoVietData.count({ where: { program: String(sourceConfig.program || '').replace(/^saoviet-/, '') } })
              : sourceConfig?.kind === 'revenue' ? await db.contract.count({ where: { nguonDuLieu: { contains: 'NMC_TAMTHU:' } } })
              : sourceConfig?.kind === 'revenue-history' ? await db.contract.count({ where: { nguonDuLieu: { contains: 'NMC_DOANHSO' } } })
              : sourceConfig?.kind === 'revenue-carryover' ? await carryoverCount()
              : null;
          } catch { result.appCount = null; }
        }
      }
      successful = results.length > 0 && results.every((result: unknown) => {
        if (!result || typeof result !== 'object') return false;
        return (result as { ok?: unknown }).ok === true;
      });

      // Luôn lưu kết quả gần nhất để chẩn đoán, nhưng chỉ dịch chuyển mốc thời
      // gian hiển thị khi toàn bộ nguồn của lượt đồng bộ đều thành công.
      updates['nmc-data-hub-last-result'] = JSON.stringify(results);
      updates['nmc-data-hub-app-counts'] = JSON.stringify(Object.fromEntries(results.map((result: any) => [result.id, result?.appCount ?? null])));
      if (successful) updates['nmc-data-hub-last-sync-at'] = now.toISOString();
    }

    await withRetry(() => db.$transaction(
      Object.entries(updates).map(([key, value]) => db.setting.upsert({
        where: { key },
        update: { value, updated_at: now },
        create: { key, value, updated_at: now },
      }))
    ));

    const source = await getSyncSource();
    const command = await db.setting.findUnique({ where: { key: 'nmc-data-hub-force-requested-at' }, select: { value: true } });
    const commandSource = await db.setting.findUnique({ where: { key: 'nmc-data-hub-force-source' }, select: { value: true } });
    const targetUrl = await db.setting.findUnique({ where: { key: 'nmc-data-hub-target-app-url' }, select: { value: true } });
    const sourceSettings = await db.setting.findUnique({ where: { key: 'nmc-data-hub-source-settings' }, select: { value: true } });
    const appliedSourceSettings = await db.setting.findUnique({ where: { key: 'nmc-data-hub-applied-source-settings' }, select: { value: true } });
    return NextResponse.json({
      source,
      enabled: source === 'data-hub',
      successful,
      serverTime: now.toISOString(),
      forceRequestedAt: command?.value || '',
      forceSource: commandSource?.value || 'all',
      targetAppUrl: targetUrl?.value || '',
      sourceSettings: sourceSettings?.value || '[]',
      appliedSourceSettings: appliedSourceSettings?.value || '[]',
    });
  } catch (error) {
    console.error('POST /api/data-hub/status error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Không cập nhật được Data Hub' }, { status: 500 });
  }
}
