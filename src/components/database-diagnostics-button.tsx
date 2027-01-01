'use client';

import { useRef, useState } from 'react';
import { Database, LoaderCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { DatabaseDiagnosticReport } from '@/lib/database-diagnostics';

export function DatabaseDiagnosticsButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<DatabaseDiagnosticReport | null>(null);
  const [error, setError] = useState('');
  const requestInFlight = useRef(false);
  const check = async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setOpen(true); setLoading(true); setError(''); setReport(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('/api/admin/database-diagnostics', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      if (response.status === 401 || response.status === 403) throw new Error('Phiên quản trị đã hết hạn. Vui lòng đăng nhập quản trị rồi kiểm tra lại.');
      if (!response.ok) throw new Error('Không kiểm tra được database lúc này. Vui lòng thử lại.');
      setReport(await response.json());
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== 'AbortError' ? failure.message : 'Máy chủ phản hồi quá lâu. Bạn có thể bấm Kiểm tra lại.');
    } finally { window.clearTimeout(timer); requestInFlight.current = false; setLoading(false); }
  };
  return (
    <>
      <button type="button" className={compact ? 'nmc-database-check-nav' : 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-sky-800 px-3 py-2 text-sm font-bold text-white'} onClick={() => void check()} title="Kiểm tra database (chỉ đọc)" aria-label="Kiểm tra database">
        <Database size={16} aria-hidden="true" /><span>{compact ? 'Database' : 'Kiểm tra database'}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="z-[3100] max-h-[85dvh] max-w-xl overflow-y-auto border-sky-500/40 bg-slate-950 text-slate-100">
          <DialogHeader><DialogTitle>Kiểm tra database đang dùng</DialogTitle><DialogDescription className="text-slate-300">Chỉ đọc cấu hình kết nối và cấu trúc bảng. Không sửa dữ liệu, không hiển thị mật khẩu.</DialogDescription></DialogHeader>
          {loading && <p role="status" className="flex items-center gap-2 py-3"><LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" /> Đang kiểm tra...</p>}
          {error && <p role="alert" className="text-amber-200">{error}</p>}
          {report && <div className="space-y-3 text-sm">
            <dl className="space-y-2 rounded-lg border border-slate-700 bg-slate-900 p-3">
              <div><dt className="text-slate-400">Nhà cung cấp</dt><dd className="font-bold">{report.connection.provider}</dd></div>
              <div><dt className="text-slate-400">Hostname (không phải chuỗi kết nối)</dt><dd className="break-all font-mono">{report.connection.hostname || 'Chưa xác định'}</dd></div>
              {report.connection.projectReference && <div><dt className="text-slate-400">Mã project Supabase để đối chiếu</dt><dd className="break-all font-mono">{report.connection.projectReference}</dd></div>}
              <div><dt className="text-slate-400">Kết nối / đọc cấu trúc</dt><dd>{report.connected ? 'Thành công' : 'Chưa xác minh được'}</dd></div>
            </dl>
            {report.error && <p role="alert" className="text-amber-200">{report.error}</p>}
            {report.connected && <ul className="space-y-2">{report.tables.map(table => <li key={table.table} className="rounded-lg border border-slate-700 p-3">
              <strong>{table.table}</strong>
              <p>{!table.exists ? 'Không tìm thấy bảng trong public.' : !table.hasYear ? 'Chưa có cột năm (year).' : 'Đã có cột năm (year).'}</p>
              {table.exists && <><p>{table.hasYearUnique ? 'Có mã duy nhất theo năm.' : 'Chưa có chỉ mục mã duy nhất theo năm.'}</p><p className={table.hasLegacyUnique ? 'text-amber-200' : 'text-emerald-300'}>{table.hasLegacyUnique ? 'Còn mã duy nhất chung: có thể chặn thêm mã ở 2027.' : 'Không thấy ràng buộc mã đơn cũ.'}</p></>}
            </li>)}</ul>}
            <p className="text-xs text-slate-400">Thời điểm kiểm tra: {new Date(report.checkedAt).toLocaleString('vi-VN')}. Không có thao tác sao lưu hoặc sửa database nào được thực hiện.</p>
          </div>}
          <button type="button" disabled={loading} onClick={() => void check()} className="min-h-10 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Kiểm tra lại</button>
        </DialogContent>
      </Dialog>
    </>
  );
}
