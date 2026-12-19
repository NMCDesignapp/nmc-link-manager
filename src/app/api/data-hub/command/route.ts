import { NextRequest, NextResponse } from 'next/server';
import { db, withRetry } from '@/lib/db';
import { hasSameOrigin, isAdminRequest } from '@/lib/admin-session';

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request) || !hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cần đăng nhập quản trị' }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const source = typeof body?.source === 'string' && body.source.trim() ? body.source.trim() : 'all';
  const updates: Array<{ key: string; value: string }> = [];
  if (typeof body?.appUrl === 'string' && /^https:\/\//.test(body.appUrl.trim())) updates.push({ key: 'nmc-data-hub-target-app-url', value: body.appUrl.trim() });
  if (Array.isArray(body?.sourceSettings)) updates.push({ key: 'nmc-data-hub-source-settings', value: JSON.stringify(body.sourceSettings) });
  const now = new Date().toISOString();
  updates.push(
    { key: 'nmc-data-hub-force-requested-at', value: now },
    { key: 'nmc-data-hub-force-source', value: source },
  );
  await withRetry(() => db.$transaction(updates.map(({ key, value }) =>
    db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  )));
  return NextResponse.json({ ok: true, requestedAt: now, source });
}
