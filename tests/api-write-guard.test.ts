import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminSession } from '../src/lib/admin-session.ts';
import {
  DATA_HUB_TOKEN_HEADER,
  decideApiGuard,
  inspectApiRequest,
  isAdminOnlyPath,
  isValidDataHubToken,
  type ApiGuardInput,
} from '../src/lib/api-write-guard.ts';

const base = (patch: Partial<ApiGuardInput>): ApiGuardInput => ({
  method: 'POST',
  pathname: '/api/unknown',
  isAdmin: false,
  hasDataHubToken: false,
  isSameOrigin: true,
  ...patch,
});

// Giả lập NextRequest vừa đủ cho inspectApiRequest.
function fakeRequest(input: { method: string; pathname: string; cookie?: string; token?: string; origin?: string; host?: string }) {
  const host = input.host || 'nmc-link-manager-wcxi.onrender.com';
  return {
    method: input.method,
    nextUrl: { pathname: input.pathname, host },
    cookies: { get: (name: string) => (name === 'nmc_contest_admin' && input.cookie ? { value: input.cookie } : undefined) },
    headers: { get: (key: string) => (key.toLowerCase() === DATA_HUB_TOKEN_HEADER ? input.token ?? null : key.toLowerCase() === 'origin' ? input.origin ?? null : null) },
  } as never;
}

test('GET dữ liệu cho người xem vẫn công khai, kể cả kế hoạch khung', () => {
  for (const pathname of ['/api/revenue', '/api/contracts', '/api/quan-ly/all', '/api/contests', '/api/kpi-target-registrations', '/api/settings']) {
    assert.equal(decideApiGuard(base({ method: 'GET', pathname })).allowed, true, pathname);
    assert.equal(decideApiGuard(base({ method: 'HEAD', pathname })).allowed, true, pathname);
  }
});

test('route phá hủy và ghi nghiệp vụ cần phiên quản trị', () => {
  const paths = [
    ['/POST', '/api/cleanup-all'], ['POST', '/api/cleanup-duplicates'], ['POST', '/api/seed'], ['POST', '/api/migrate'],
    ['POST', '/api/contracts/delete-by-range'], ['POST', '/api/revenue/sync-from-contracts'], ['POST', '/api/backfill'],
    ['PUT', '/api/settings'], ['POST', '/api/kpi-target-registrations'], ['PUT', '/api/kpi-target-registrations/abc'],
    ['DELETE', '/api/contracts?id=1'], ['POST', '/api/contracts'], ['DELETE', '/api/staff'], ['POST', '/api/structure/tvv'],
    ['POST', '/api/poster-image'], ['DELETE', '/api/saoviet-data'], ['POST', '/api/clb-members'], ['POST', '/api/links'],
    ['PATCH', '/api/leaders/1'], ['POST', '/api/contests'], ['POST', '/api/quan-ly/export'], ['POST', '/api/files/x'],
  ];
  for (const [method, raw] of paths) {
    const pathname = raw.split('?')[0];
    // /api/contests thuộc nhóm ghi dùng chung: không cùng origin thì vẫn phải chặn.
    const isSameOrigin = pathname !== '/api/contests';
    const result = decideApiGuard(base({ method, pathname, isSameOrigin }));
    assert.equal(result.allowed, false, `${method} ${pathname}`);
    assert.equal((result as { status: number }).status, pathname === '/api/contests' ? 403 : 401, `${method} ${pathname}`);
  }
});

test('nhóm chỉ admin đọc bị chặn cả GET; có phiên quản trị thì đi tiếp', () => {
  for (const pathname of ['/api/admin/fix-schema', '/api/admin/restore-data', '/api/admin/create-tables', '/api/import-csv', '/api/proxy', '/api/admin/migrate-posters']) {
    assert.equal(isAdminOnlyPath(pathname), true, pathname);
    assert.equal(decideApiGuard(base({ method: 'GET', pathname })).allowed, false, pathname);
    assert.equal(decideApiGuard(base({ method: 'GET', pathname, isAdmin: true })).allowed, true, pathname);
  }
  assert.equal(isAdminOnlyPath('/api/admin/session'), false);
});

test('đăng nhập/đăng xuất quản trị và health check luôn mở', () => {
  for (const [method, pathname] of [['POST', '/api/admin/session'], ['DELETE', '/api/admin/session'], ['GET', '/api/admin/session'], ['GET', '/api/health']]) {
    assert.equal(decideApiGuard(base({ method, pathname, isSameOrigin: false })).allowed, true, `${method} ${pathname}`);
  }
});

test('cookie phiên quản trị mở khóa ghi kế hoạch khung và mọi route khác', () => {
  for (const [method, pathname] of [['POST', '/api/kpi-target-registrations'], ['PUT', '/api/kpi-target-registrations/abc'], ['DELETE', '/api/kpi-target-registrations/abc'], ['POST', '/api/cleanup-all'], ['PUT', '/api/settings']]) {
    assert.equal(decideApiGuard(base({ method, pathname, isAdmin: true, isSameOrigin: false })).allowed, true, `${method} ${pathname}`);
  }
});

test('token Data Hub chỉ được chấp nhận trên route Data Hub', () => {
  for (const pathname of ['/api/sync', '/api/structure/sync', '/api/saoviet-data/sync', '/api/tamthu-detail', '/api/data-hub/status', '/api/data-hub/activate']) {
    assert.equal(decideApiGuard(base({ pathname, hasDataHubToken: true })).allowed, true, pathname);
    // Không token: chỉ /api/saoviet-data/sync (đồng bộ Google từ trình duyệt) còn đi tiếp nhờ same-origin.
    assert.equal(decideApiGuard(base({ pathname, hasDataHubToken: false, isSameOrigin: false })).allowed, false, pathname);
  }
  assert.equal(decideApiGuard(base({ pathname: '/api/cleanup-all', hasDataHubToken: true })).allowed, false);
  assert.equal(decideApiGuard(base({ pathname: '/api/seed', hasDataHubToken: true })).allowed, false);
  assert.equal(decideApiGuard(base({ pathname: '/api/saoviet-data/sync-all', hasDataHubToken: true, isSameOrigin: false })).allowed, false);
});

test('ghi dùng chung (lịch, đồng bộ Google, chương trình thi đua) cần cùng origin', () => {
  const shared = [['POST', '/api/calendar'], ['DELETE', '/api/calendar'], ['POST', '/api/saoviet-data/sync-all'], ['POST', '/api/saoviet-data/sync'], ['PATCH', '/api/contests'], ['DELETE', '/api/contests']];
  for (const [method, pathname] of shared) {
    assert.equal(decideApiGuard(base({ method, pathname, isSameOrigin: true })).allowed, true, `${method} ${pathname}`);
    const blocked = decideApiGuard(base({ method, pathname, isSameOrigin: false }));
    assert.equal(blocked.allowed, false, `${method} ${pathname}`);
    assert.equal((blocked as { status: number }).status, 403, `${method} ${pathname}`);
  }
  // Route không nằm trong danh sách không được "th hưởng" quy tắc same-origin.
  assert.equal(decideApiGuard(base({ pathname: '/api/calendarx', isSameOrigin: true })).allowed, false);
  assert.equal(decideApiGuard(base({ pathname: '/api/settings', isSameOrigin: true })).allowed, false);
});

test('chuẩn hóa đường dẫn: chữ hoa và dấu gạch chéo cuối không lách được', () => {
  assert.equal(decideApiGuard(base({ pathname: '/API/Cleanup-All/' })).allowed, false);
  assert.equal(decideApiGuard(base({ pathname: '/api/calendar/' })).allowed, true);
  assert.equal(decideApiGuard(base({ method: 'GET', pathname: '/API/Admin/Fix-Schema/' })).allowed, false);
});

test('inspectApiRequest đọc cookie phiên quản trị thật do createAdminSession cấp', () => {
  const previous = process.env.NMC_ADMIN_SESSION_SECRET;
  try {
    process.env.NMC_ADMIN_SESSION_SECRET = 'test-secret-with-at-least-32-chars!!';
    const token = createAdminSession();
    assert.ok(token);
    const allowed = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/kpi-target-registrations', cookie: token! })));
    assert.equal(allowed.allowed, true);
    const tampered = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/kpi-target-registrations', cookie: `${token!.slice(0, -1)}x` })));
    assert.equal(tampered.allowed, false);
    const missing = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/kpi-target-registrations' })));
    assert.equal(missing.allowed, false);
  } finally {
    if (previous === undefined) delete process.env.NMC_ADMIN_SESSION_SECRET;
    else process.env.NMC_ADMIN_SESSION_SECRET = previous;
  }
});

test('inspectApiRequest: lịch trang chủ từ trình duyệt cùng origin đi tiếp, thiếu Origin bị chặn', () => {
  const ok = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/calendar', origin: 'https://nmc-link-manager-wcxi.onrender.com' })));
  assert.equal(ok.allowed, true);
  const none = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/calendar' })));
  assert.equal(none.allowed, false);
  assert.equal((none as { status: number }).status, 403);
  const cross = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/calendar', origin: 'https://evil.example' })));
  assert.equal((cross as { status: number }).status, 403);
});

test('isValidDataHubToken so sánh đúng giá trị, sai độ dài và sai giá trị đều từ chối', () => {
  const previous = process.env.NMC_DATA_HUB_IMPORT_TOKEN;
  try {
    process.env.NMC_DATA_HUB_IMPORT_TOKEN = 'hub-secret-token-value-1234567890';
    assert.equal(isValidDataHubToken('hub-secret-token-value-1234567890'), true);
    assert.equal(isValidDataHubToken('hub-secret-token-value-1234567891'), false);
    assert.equal(isValidDataHubToken('short'), false);
    assert.equal(isValidDataHubToken(null), false);
    assert.equal(isValidDataHubToken(undefined), false);
    delete process.env.NMC_DATA_HUB_IMPORT_TOKEN;
    assert.equal(isValidDataHubToken('hub-secret-token-value-1234567890'), false);
    const viaHeader = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/sync', token: 'hub-secret-token-value-1234567890' })));
    assert.equal(viaHeader.allowed, false, 'không có env token thì header cũng không được chấp nhận');
  } finally {
    if (previous === undefined) delete process.env.NMC_DATA_HUB_IMPORT_TOKEN;
    else process.env.NMC_DATA_HUB_IMPORT_TOKEN = previous;
  }
  process.env.NMC_DATA_HUB_IMPORT_TOKEN = 'hub-secret-token-value-1234567890';
  try {
    const ok = decideApiGuard(inspectApiRequest(fakeRequest({ method: 'POST', pathname: '/api/sync', token: 'hub-secret-token-value-1234567890' })));
    assert.equal(ok.allowed, true);
  } finally {
    delete process.env.NMC_DATA_HUB_IMPORT_TOKEN;
  }
});
