import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '@/lib/admin-session';
import QuanLyClientPage from './client-page';

export const dynamic = 'force-dynamic';

const VIEWER_SHEETS = new Set(['report', 'saoviet', 'clb-saoviet', 'cskk-2026']);
type QuanLySearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

export default async function QuanLyPage({
  searchParams,
}: {
  searchParams: Promise<QuanLySearchParams>;
}) {
  const params = await searchParams;
  const from = firstParam(params.from);
  const sheet = firstParam(params.sheet);
  const adminCookie = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  const isAdmin = verifyAdminSession(adminCookie);

  // Các sheet chương trình là chế độ xem công khai. Cho phép cả URL có
  // `from=kpi` lẫn URL được điều hướng nội bộ chỉ còn `sheet=...`; quyền
  // quản lý và các sheet dữ liệu khác vẫn bắt buộc phải có phiên admin.
  const isKpiViewer = VIEWER_SHEETS.has(sheet);
  if (!isAdmin && !isKpiViewer) redirect('/kpi');

  return <QuanLyClientPage />;
}
