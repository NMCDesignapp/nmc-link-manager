import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/admin-session';
import { db, getDatabaseConnectionInfo } from '@/lib/db';
import { describeStructureSchema } from '@/lib/database-diagnostics';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store, max-age=0', 'Vary': 'Cookie' };

export async function GET(request: NextRequest) {
  // Defense in depth even if proxy routing changes later. Data Hub tokens do not qualify.
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Cần đăng nhập quản trị để kiểm tra database.' }, { status: 401, headers });
  const connection = getDatabaseConnectionInfo();
  const checkedAt = new Date().toISOString();
  if (!connection.configured) return NextResponse.json({ checkedAt, connection, connected: false, tables: [], error: 'Chưa có cấu hình PostgreSQL hợp lệ cho bản triển khai này.' }, { headers });
  try {
    // Catalog only, no business/customer rows. Use the app's existing Prisma connection.
    const columns = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('Phong', 'AD', 'BanNhom', 'TVVStruct')
    `;
    const indexes = await db.$queryRaw<{ table_name: string; columns: string[]; partial: boolean; expression: boolean }[]>`
      SELECT t.relname AS table_name,
        array_agg(a.attname::text ORDER BY k.ordinality) AS columns,
        (i.indpred IS NOT NULL) AS partial, (i.indexprs IS NOT NULL) AS expression
      FROM pg_index i
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ordinality)
      LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
      WHERE n.nspname = 'public' AND t.relname IN ('Phong', 'AD', 'BanNhom', 'TVVStruct')
        AND i.indisunique AND i.indisvalid AND k.ordinality <= i.indnkeyatts
      GROUP BY t.relname, i.indexrelid, (i.indpred IS NOT NULL), (i.indexprs IS NOT NULL)
    `;
    return NextResponse.json({ checkedAt, connection, connected: true, tables: describeStructureSchema(columns, indexes), error: null }, { headers });
  } catch {
    // Never return/log the Prisma exception: it may embed endpoint or connection details.
    return NextResponse.json({ checkedAt, connection, connected: false, tables: [], error: 'Không đọc được cấu trúc database. Chưa thực hiện thay đổi nào; hãy kiểm tra quyền kết nối hoặc tình trạng dịch vụ.' }, { headers });
  }
}
