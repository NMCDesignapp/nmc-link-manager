import { NextRequest, NextResponse } from 'next/server';
import { decideApiGuard, inspectApiRequest } from '@/lib/api-write-guard';

/**
 * proxy.ts = middleware của Next 16 chạy trên Node runtime (cần node:crypto và process.env
 * lúc chạy; middleware.ts sẽ bị đóng gói cho Edge, nơi biến môi trường của Render không có
 * sẵn lúc build Docker). Tên hàm export `proxy` là quy ước mới; `middleware` giữ để tương thích.
 *
 * 1. Các màn hình KPI/Sao Việt đang gọi /api/contests?id=... để lấy cấu hình.
 *    Chuyển riêng GET có id sang endpoint nhẹ để JSON không còn mang poster base64
 *    dung lượng lớn. POST/PATCH/DELETE và danh sách summary vẫn giữ nguyên.
 * 2. Mọi request ghi/xóa tới /api phải có phiên quản trị (cookie nmc_contest_admin),
 *    token Data Hub, hoặc thuộc nhóm route ghi dùng chung cùng origin.
 *    Chính sách nằm ở src/lib/api-write-guard.ts; GET dữ liệu cho người xem vẫn công khai.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    request.method === 'GET'
    && pathname === '/api/contests'
    && request.nextUrl.searchParams.has('id')
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/api/contest-detail-lite';
    return NextResponse.rewrite(url);
  }

  // Chỉ can thiệp /api/*; trang giao diện và _next/* đi thẳng.
  if (!pathname.startsWith('/api/')) return NextResponse.next();

  const result = decideApiGuard(inspectApiRequest(request));
  if (result.allowed) return NextResponse.next();

  console.warn('[api-guard] blocked', JSON.stringify({ method: request.method, path: pathname, reason: result.reason }));
  return NextResponse.json(
    { error: result.status === 403 ? 'Yêu cầu không hợp lệ' : 'Cần đăng nhập quản trị' },
    { status: result.status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export const middleware = proxy;

export const config = {
  matcher: ['/api/:path*'],
};
