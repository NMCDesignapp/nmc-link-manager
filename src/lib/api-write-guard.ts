import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
// Nhập tương đối để `node --experimental-strip-types --test` chạy trực tiếp được (không qua alias).
import { ADMIN_COOKIE_NAME, hasSameOrigin, verifyAdminSession } from './admin-session.ts';

/**
 * Chính sách chặn ghi/xóa dữ liệu qua /api khi không có phiên quản trị.
 * Hàm quyết định là thuần (decideApiGuard) để test được; proxy.ts mới trả response.
 *
 * Thứ tự ưu tiên khi một request đến /api:
 * 1. Route công khai (/api/admin/session, /api/health): luôn đi tiếp.
 * 2. GET/HEAD/OPTIONS: đi tiếp, trừ nhóm chỉ admin được đọc (GET /api/admin/fix-schema
 *    thực thi như POST; GET /api/import-csv và /api/proxy gọi ra ngoài theo URL truyền vào).
 * 3. Có cookie phiên quản trị (HMAC do /api/admin/session cấp): đi tiếp.
 * 4. Route Data Hub + header x-nmc-data-hub-token đúng: đi tiếp.
 * 5. Route "ghi dùng chung" (lịch trang chủ, đồng bộ Google, chương trình thi đua):
 *    chỉ cần request cùng origin với app (chống gọi chéo từ site khác).
 * 6. Còn lại: 401. Người dùng đã đăng nhập admin vẫn thao tác bình thường.
 *
 * Tham chiếu: AGENTS.md mục "Xác thực API".
 */

export const DATA_HUB_TOKEN_HEADER = 'x-nmc-data-hub-token';

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Luôn mở: đăng nhập/đăng xuất quản trị (route tự kiểm tra origin) và health check. */
const PUBLIC_PATHS = new Set(['/api/admin/session', '/api/health']);

/** Chỉ phiên quản trị được gọi, kể cả GET. Bao gồm mọi /api/admin/* trừ /api/admin/session. */
const ADMIN_ONLY_PATHS = new Set(['/api/import-csv', '/api/proxy']);
const ADMIN_ONLY_PREFIX = '/api/admin/';

/** Route Data Hub trên máy quản trị gọi kèm token; token chỉ được chấp nhận trên các route này. */
const DATA_HUB_PATHS = new Set([
  '/api/sync',
  '/api/structure/sync',
  '/api/saoviet-data/sync',
  '/api/tamthu-detail',
  '/api/data-hub/status',
  '/api/data-hub/activate',
  '/api/sync-source',
]);

/**
 * Ghi dùng chung cho người xem thường, không cần phiên quản trị:
 * - /api/calendar: lịch dùng chung trên trang chủ (ai cũng thêm sự kiện của mình).
 * - /api/saoviet-data/sync, /api/saoviet-data/sync-all: AppDataContext gọi khi nguồn là Google.
 * - /api/contests: trang Thi đua lưu/cập nhật/xóa chương trình (dấu duyệt vẫn do admin kiểm tra).
 * Route này vẫn tự kiểm tra nguồn/token; ở đây chỉ chặn gọi cross-origin.
 */
const SHARED_WRITE_PATHS = new Set([
  '/api/calendar',
  '/api/saoviet-data/sync',
  '/api/saoviet-data/sync-all',
  '/api/contests',
]);

export function normalizeApiPath(pathname: string): string {
  const lower = pathname.trim().toLowerCase();
  if (lower.length > 1 && lower.endsWith('/')) return lower.slice(0, -1);
  return lower;
}

export function isAdminOnlyPath(pathname: string): boolean {
  const path = normalizeApiPath(pathname);
  if (PUBLIC_PATHS.has(path)) return false;
  return ADMIN_ONLY_PATHS.has(path) || path.startsWith(ADMIN_ONLY_PREFIX);
}

export function isDataHubPath(pathname: string): boolean {
  return DATA_HUB_PATHS.has(normalizeApiPath(pathname));
}

export function isSharedWritePath(pathname: string): boolean {
  return SHARED_WRITE_PATHS.has(normalizeApiPath(pathname));
}

/** So sánh token Data Hub thời gian hằng để không lộ thông tin qua thời gian phản hồi. */
export function isValidDataHubToken(supplied: string | null | undefined): boolean {
  const expected = process.env.NMC_DATA_HUB_IMPORT_TOKEN;
  if (!expected || !supplied) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type ApiGuardInput = {
  method: string;
  pathname: string;
  isAdmin: boolean;
  hasDataHubToken: boolean;
  isSameOrigin: boolean;
};

export type ApiGuardResult = { allowed: true } | { allowed: false; status: 401 | 403; reason: 'admin' | 'origin' };

export function decideApiGuard(input: ApiGuardInput): ApiGuardResult {
  const path = normalizeApiPath(input.pathname);
  if (PUBLIC_PATHS.has(path)) return { allowed: true };

  const adminOnly = isAdminOnlyPath(path);
  if (READ_ONLY_METHODS.has(input.method.toUpperCase()) && !adminOnly) return { allowed: true };

  if (input.isAdmin) return { allowed: true };
  if (isDataHubPath(path) && input.hasDataHubToken) return { allowed: true };
  if (!adminOnly && isSharedWritePath(path)) {
    return input.isSameOrigin ? { allowed: true } : { allowed: false, status: 403, reason: 'origin' };
  }
  return { allowed: false, status: 401, reason: 'admin' };
}

/** Đọc cookie/header cần thiết từ request; chỉ tính origin khi route cần, tránh log thừa. */
export function inspectApiRequest(request: NextRequest): ApiGuardInput {
  const pathname = request.nextUrl.pathname;
  const sharedWrite = isSharedWritePath(pathname);
  return {
    method: request.method,
    pathname,
    isAdmin: verifyAdminSession(request.cookies.get(ADMIN_COOKIE_NAME)?.value),
    hasDataHubToken: isDataHubPath(pathname) && isValidDataHubToken(request.headers.get(DATA_HUB_TOKEN_HEADER)),
    isSameOrigin: sharedWrite && hasSameOrigin(request),
  };
}
