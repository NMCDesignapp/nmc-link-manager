import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { db, withRetry } from '@/lib/db';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '@/lib/admin-session';
import { getSyncSource } from '@/lib/sync-source';

const KEYS = [
  'nmc-data-hub-last-seen-at',
  'nmc-data-hub-last-sync-at',
  'nmc-data-hub-last-result',
  'nmc-sync-source-updated-at',
  'nmc-sync-source-reason',
];

const LABELS: Record<string, string> = {
  'bc02-sheet2': 'Doanh số tháng hiện tại',
  bc02: 'Doanh số tháng hiện tại',
  kpi04: 'Doanh số các tháng trước',
  apm01: 'Thông tin TVV',
  cautruc: 'Cấu trúc tổ chức',
  'tamthu-detail-view': 'Chi tiết tạm thu',
  'revenue-current-month': 'Số dùng tính tiến độ tháng này',
  'saoviet-ca-nhan': 'Sao Việt cá nhân',
  'saoviet-tn-ktm': 'Sao Việt tuyển mới',
  'saoviet-tn-td': 'Sao Việt tuyển dụng',
};

function labelFor(value: unknown) {
  const key = String(value || '').trim().toLowerCase();
  return LABELS[key] || 'Nguồn dữ liệu khác';
}

export async function GET() {
  const cookie = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminSession(cookie)) {
    return NextResponse.json({ error: 'Bạn không có quyền xem trạng thái Data Hub' }, { status: 403 });
  }

  try {
    const rows = await withRetry(() => db.setting.findMany({
      where: { key: { in: KEYS } },
      select: { key: true, value: true },
    }));
    const values = Object.fromEntries(rows.map(row => [row.key, row.value || '']));
    let results: Array<Record<string, unknown>> = [];
    try {
      const parsed = JSON.parse(values['nmc-data-hub-last-result'] || '[]');
      if (Array.isArray(parsed)) results = parsed.filter(item => item && typeof item === 'object') as Array<Record<string, unknown>>;
    } catch {
      // Giữ màn hình vẫn đọc được khi lượt đồng bộ cũ không phải JSON.
    }
    const seenAt = values['nmc-data-hub-last-seen-at'] || '';
    const seenMs = Date.parse(seenAt);
    const online = Number.isFinite(seenMs) && Date.now() - seenMs < 90_000;
    const source = await getSyncSource();
    return NextResponse.json({
      source: source === 'data-hub' ? 'Excel trên máy tính' : 'Google Sheets',
      sourceKey: source,
      online,
      seenAt,
      syncedAt: values['nmc-data-hub-last-sync-at'] || '',
      sourceChangedAt: values['nmc-sync-source-updated-at'] || '',
      sourceReason: values['nmc-sync-source-reason'] || '',
      results: results.map(item => ({
        ...item,
        label: labelFor(item.name || item.key || item.source || item.type),
      })),
      rules: [
        'Chi tiết tạm thu: ghi nhận toàn bộ dòng có trong BC02, không loại theo tình trạng hợp đồng.',
        'Tính tiến độ: loại Từ chối, Hết hiệu lực và YCBH hết hiệu lực.',
        'Thông tin TVV: mỗi mã TVV chỉ giữ một dòng duy nhất.',
      ],
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/admin/data-hub/overview error:', error);
    return NextResponse.json({ error: 'Không đọc được tình trạng Data Hub' }, { status: 500 });
  }
}
