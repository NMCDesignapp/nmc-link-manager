import { resolveDataYear } from "@/lib/business-year";
import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

// Helper: safe date parse - ensures date string is treated as UTC midnight
function safeDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T00:00:00Z');
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) return new Date(Date.UTC(parseInt(dmy[3]), parseInt(dmy[2]) - 1, parseInt(dmy[1])));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// GET /api/tuyen-ngang - List all TTN Tuyển Ngang
export async function GET(request: NextRequest) {
  try {
    const year = resolveDataYear(request.nextUrl.searchParams.get('year'));
    const rows = await db.tuyenNgang.findMany({
      where: { year },
      select: {
        id: true, nhom: true, agentCode: true, agentName: true,
        ngayBatDau: true, ngayHieuLuc: true,
        maNguoiTuyenDung: true, tenNguoiTuyenDung: true,
      },
      orderBy: [{ nhom: 'asc' }, { agentName: 'asc' }],
    });
    return NextResponse.json(rows, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Error fetching tuyen-ngang:', error);
    return NextResponse.json(
      { error: 'Không thể tải danh sách TTN Tuyển Ngang' },
      { status: 500 }
    );
  }
}

// POST /api/tuyen-ngang - Bulk upsert from CSV or members array
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const year = resolveDataYear(request.nextUrl.searchParams.get('year') || body?.year);
    const { members, csvData } = body as {
      members?: Array<{
        nhom?: string;
        agentCode: string;
        agentName: string;
        ngayBatDau?: string;
        ngayHieuLuc?: string;
        maNguoiTuyenDung?: string;
        tenNguoiTuyenDung?: string;
      }>;
      csvData?: string;
    };

    // CSV import mode — use upsert by agentCode
    // Columns: STT, NHÓM, MÃ TVV, HỌ TÊN, Ngày bắt đầu LV, Ngày hiệu lực CV, MÃ NGƯỜI TD, TÊN NGƯỜI TD
    if (csvData) {
      const lines = csvData.split('\n').filter((line: string) => line.trim() !== '');
      const dataLines = lines.slice(1); // Skip header

      const rows: Array<{
        year: number;
        nhom: string;
        agentCode: string;
        agentName: string;
        ngayBatDau: Date | null;
        ngayHieuLuc: Date | null;
        maNguoiTuyenDung: string;
        tenNguoiTuyenDung: string;
      }> = [];

      for (const line of dataLines) {
        const columns: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (char === '"') { inQuotes = !inQuotes; }
          else if (char === ',' && !inQuotes) { columns.push(current.trim()); current = ''; }
          else { current += char; }
        }
        columns.push(current.trim());

        // Column mapping (8 columns):
        // 0: STT, 1: Nhóm, 2: Mã TVV, 3: Họ tên, 4: Ngày bắt đầu LV, 5: Ngày hiệu lực CV, 6: Mã người TD, 7: Tên người TD
        const nhom = columns[1] || '';
        const agentCode = columns[2] || '';
        const agentName = columns[3] || '';
        const ngayBatDauStr = columns[4] || '';
        const ngayHieuLucStr = columns[5] || '';
        const maNguoiTuyenDung = columns[6] || '';
        const tenNguoiTuyenDung = columns[7] || '';

        if (!agentCode || !agentName) continue;

        rows.push({
          year,
          nhom,
          agentCode,
          agentName,
          ngayBatDau: safeDate(ngayBatDauStr),
          ngayHieuLuc: safeDate(ngayHieuLucStr),
          maNguoiTuyenDung,
          tenNguoiTuyenDung,
        });
      }

      if (rows.length === 0) {
        return NextResponse.json(
          { error: 'Không tìm thấy dữ liệu hợp lệ trong CSV TTN Tuyển Ngang' },
          { status: 400 }
        );
      }

      let created = 0;
      let updated = 0;
      let errored = 0;
      const errors: string[] = [];
      for (const r of rows) {
        try {
          const existing = await db.tuyenNgang.findFirst({ where: { year, agentCode: r.agentCode } });
          if (existing) {
            await db.tuyenNgang.update({ where: { id: existing.id }, data: r });
            updated++;
          } else {
            await db.tuyenNgang.create({ data: r });
            created++;
          }
        } catch (e: any) {
          errored++;
          if (errors.length < 3) errors.push(`${r.agentCode}: ${e?.message || String(e)}`);
        }
      }

      return NextResponse.json({
        message: `Đã nhập ${created} mới, cập nhật ${updated} TTN Tuyển Ngang`,
        count: created + updated,
        created,
        updated,
        errored,
        errors,
      });
    }

    // Bulk upsert mode (from members array)
    if (members && Array.isArray(members)) {
      // Loosen filter: chỉ cần agentCode (agentName sẽ được fill mặc định nếu trống)
      const data = members
        .filter((m) => m && m.agentCode && String(m.agentCode).trim())
        .map((m) => ({
          year,
          nhom: m.nhom || '',
          agentCode: String(m.agentCode).trim(),
          agentName: (m.agentName && String(m.agentName).trim()) || 'Chưa nhập',
          ngayBatDau: safeDate(m.ngayBatDau),
          ngayHieuLuc: safeDate(m.ngayHieuLuc),
          maNguoiTuyenDung: m.maNguoiTuyenDung || '',
          tenNguoiTuyenDung: m.tenNguoiTuyenDung || '',
        }));

      // Detect duplicate agentCodes within the same upload batch
      const seenCodes = new Set<string>();
      const dedupedData = data.filter((d) => {
        if (seenCodes.has(d.agentCode)) return false;
        seenCodes.add(d.agentCode);
        return true;
      });

      if (dedupedData.length === 0) {
        return NextResponse.json({
          error: `Không có dữ liệu hợp lệ (gốc: ${members.length} dòng, sau lọc: 0). Có thể header file không khớp — đảm bảo có cột MÃ TVV / HỌ TÊN.`,
          received: members.length,
        }, { status: 400 });
      }

      let created = 0;
      let updated = 0;
      let errored = 0;
      const errors: string[] = [];
      for (const item of dedupedData) {
        try {
          const existing = await db.tuyenNgang.findFirst({ where: { year, agentCode: item.agentCode } });
          if (existing) {
            await db.tuyenNgang.update({ where: { id: existing.id }, data: item });
            updated++;
          } else {
            await db.tuyenNgang.create({ data: item });
            created++;
          }
        } catch (e: any) {
          errored++;
          if (errors.length < 3) errors.push(`${item.agentCode}: ${e?.message || String(e)}`);
        }
      }

      // Nếu mọi dòng đều lỗi → trả 4xx để frontend hiển thị lỗi thực
      if (created + updated === 0 && errored > 0) {
        return NextResponse.json({
          error: `Tất cả ${errored} dòng đều lỗi. Lỗi mẫu: ${errors.join(' | ')}`,
          created,
          updated,
          errored,
          errors,
        }, { status: 500 });
      }

      return NextResponse.json({
        message: `Đã nhập ${created} mới, cập nhật ${updated} TTN Tuyển Ngang`,
        count: created + updated,
        created,
        updated,
        errored,
        errors,
        duplicatesSkipped: data.length - dedupedData.length,
      });
    }

    // Single create mode
    const { nhom, agentCode, agentName, ngayBatDau, ngayHieuLuc, maNguoiTuyenDung, tenNguoiTuyenDung } = body;
    if (!agentCode || !agentName) {
      return NextResponse.json({ error: 'Vui lòng nhập mã TVV và họ tên' }, { status: 400 });
    }

    const row = await db.tuyenNgang.create({
      data: {
        year,
        nhom: nhom || '',
        agentCode,
        agentName,
        ngayBatDau: safeDate(ngayBatDau),
        ngayHieuLuc: safeDate(ngayHieuLuc),
        maNguoiTuyenDung: maNguoiTuyenDung || '',
        tenNguoiTuyenDung: tenNguoiTuyenDung || '',
      },
    });

    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    console.error('Error creating tuyen-ngang:', error);
    return NextResponse.json({ error: 'Không thể thêm TTN Tuyển Ngang: ' + String(error) }, { status: 500 });
  }
}

// DELETE /api/tuyen-ngang - Delete all
export async function DELETE(request: NextRequest) {
  try {
    const year = resolveDataYear(request.nextUrl.searchParams.get('year'));
    await db.tuyenNgang.deleteMany({ where: { year } });
    return NextResponse.json({ message: 'Đã xóa toàn bộ danh sách TTN Tuyển Ngang' });
  } catch (error) {
    console.error('Error deleting tuyen-ngang:', error);
    return NextResponse.json({ error: 'Không thể xóa danh sách TTN Tuyển Ngang' }, { status: 500 });
  }
}
