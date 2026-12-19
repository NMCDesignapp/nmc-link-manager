import { NextRequest, NextResponse } from 'next/server';
import { db, withRetry } from '@/lib/db';
import { hasSameOrigin, isAdminRequest } from '@/lib/admin-session';

export async function POST(request: NextRequest) {
  if (!isAdminRequest(request) || !hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cần đăng nhập quản trị' }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const source = typeof body?.source === 'string' && body.source.trim() ? body.source.trim() : 'all';
  const now = new Date().toISOString();
  await withRetry(() => db.$transaction([
    db.setting.upsert({ where: { key: 'nmc-data-hub-force-requested-at' }, update: { value: now }, create: { key: 'nmc-data-hub-force-requested-at', value: now } }),
    db.setting.upsert({ where: { key: 'nmc-data-hub-force-source' }, update: { value: source }, create: { key: 'nmc-data-hub-force-source', value: source } }),
  ]));
  return NextResponse.json({ ok: true, requestedAt: now, source });
}
