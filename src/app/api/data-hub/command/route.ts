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
  const filters = Array.isArray(body?.sourceSettings) ? body.sourceSettings.flatMap((item: any) => Array.isArray(item?.filters) ? item.filters : []) : [];
  if (filters.length) {
    const config = await db.setting.findUnique({ where: { key: 'nmc-data-hub-config' }, select: { value: true } });
    const sources = (() => { try { return JSON.parse(config?.value || '{}').sources || []; } catch { return []; } })();
    const blocked = (body.sourceSettings || []).some((item: any) => {
      const source = sources.find((candidate: any) => candidate.id === item.id);
      return ['revenue-history', 'revenue-carryover'].includes(String(source?.kind));
    });
    if (blocked) return NextResponse.json({ error: 'Không bật lọc cho KPI04/lịch sử đã chốt để tránh ghi thiếu dữ liệu cả tháng.' }, { status: 400 });
  }
  if (typeof body?.appUrl === 'string') {
    try {
      const target = new URL(body.appUrl.trim());
      if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) {
        return NextResponse.json({ error: 'Địa chỉ nhận phải là HTTPS, không kèm tài khoản, tham số hoặc dấu #.' }, { status: 400 });
      }
      updates.push({ key: 'nmc-data-hub-target-app-url', value: target.origin });
    } catch { return NextResponse.json({ error: 'Địa chỉ app nhận dữ liệu không hợp lệ.' }, { status: 400 }); }
  }
  if (Array.isArray(body?.sourceSettings)) {
    if (body.sourceSettings.length > 100) return NextResponse.json({ error: 'Quá nhiều cấu hình nguồn.' }, { status: 400 });
    const settings = body.sourceSettings.map((item: any) => ({
      id: String(item?.id || '').slice(0, 120),
      filters: Array.isArray(item?.filters) ? item.filters.slice(0, 20).map((filter: any) => ({
        column: String(filter?.column || '').trim().slice(0, 120),
        operator: String(filter?.operator || 'equals'),
        value: String(filter?.value ?? '').slice(0, 300),
      })) : [],
    }));
    const configRow = await db.setting.findUnique({ where: { key: 'nmc-data-hub-config' }, select: { value: true } });
    const sources = (() => { try { return JSON.parse(configRow?.value || '{}').sources || []; } catch { return []; } })();
    if (settings.some((item: any) => ['revenue-history', 'revenue-carryover'].includes(String(sources.find((candidate: any) => candidate.id === item.id)?.kind)) && item.filters.length)) {
      return NextResponse.json({ error: 'Bộ lọc theo cột đang khóa cho KPI04/lịch sử đã chốt để bảo vệ dữ liệu cả tháng.' }, { status: 400 });
    }
    if (settings.some((item: any) => !item.id || item.filters.some((filter: any) => !filter.column || !['equals','not-empty','contains','greater-than','less-than'].includes(filter.operator)))) {
      return NextResponse.json({ error: 'Mỗi điều kiện cần tên cột và phép so sánh hợp lệ.' }, { status: 400 });
    }
    updates.push({ key: 'nmc-data-hub-source-settings', value: JSON.stringify(settings) });
  }
  const now = new Date().toISOString();
  if (source !== '__settings__') updates.push(
    { key: 'nmc-data-hub-force-requested-at', value: now },
    { key: 'nmc-data-hub-force-source', value: source },
  );
  await withRetry(() => db.$transaction(updates.map(({ key, value }) =>
    db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  )));
  return NextResponse.json({ ok: true, requestedAt: now, source });
}
