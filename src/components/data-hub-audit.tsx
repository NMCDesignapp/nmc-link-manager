'use client';

import { useCallback, useEffect, useState } from 'react';

type AuditSource = {
  id: string; file: string; sheet: string; outputCount: number | null;
  supportingFiles?: Array<{ label: string; path: string }>;
  inputAfterTransformCount: number | null; rules: string[]; error?: string;
  filters?: Array<{ column: string; operator: string; value: string }>;
  comparison?: { expected: number; actual: number; matched: number; missing: string[]; extra: string[]; duplicateSourceKeys: number };
  comparisonError?: string;
  details?: Record<string, unknown>;
};
type Report = { checkedAt?: string; sources?: AuditSource[] };
const labels: Record<string, string> = {
  'structure-tvv': 'Danh sách TVV', 'structure-leaders': 'Trưởng nhóm',
  'structure-recruiters': 'Người tuyển dụng', 'structure-clb-members': 'Thành viên CLB',
  'structure-tuyen-ngang': 'Tuyển ngang', 'revenue-current-month': 'BC02 – Doanh số',
  'tamthu-detail-view': 'BC02 – Chi tiết tạm thu', 'revenue-completed-months': 'KPI04 – Lịch sử',
  'revenue-completed-months-carryover': 'KPI04 – Hợp đồng tồn',
  'saoviet-ca-nhan': 'Sao Việt cá nhân', 'saoviet-tn-ktm': 'Sao Việt trưởng nhóm khai thác',
  'saoviet-tn-td': 'Sao Việt trưởng nhóm tuyển dụng',
};
const operators: Record<string, string> = { equals: 'bằng', 'not-empty': 'không trống', contains: 'có chứa', 'greater-than': 'lớn hơn', 'less-than': 'nhỏ hơn' };

export function DataHubAudit() {
  const [report, setReport] = useState<Report>({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [requestedAt, setRequestedAt] = useState(0);
  const refresh = useCallback(async () => {
    const response = await fetch('/api/data-hub/audit', { cache: 'no-store' });
    if (!response.ok) return;
    const next: Report = await response.json();
    setReport(next);
    return next;
  }, []);
  useEffect(() => { void refresh().catch(() => {}); }, [refresh]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      void refresh().then(next => {
        if (next?.checkedAt && Date.parse(next.checkedAt) >= requestedAt) {
          setPending(false); setMessage('Đã nhận báo cáo đối chiếu mới.');
        }
      }).catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [pending, refresh, requestedAt]);
  async function requestAudit() {
    setMessage('Đang gửi yêu cầu đối chiếu…');
    try {
      const response = await fetch('/api/data-hub/command', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: '__audit__' }),
      });
      if (!response.ok) throw new Error();
      setRequestedAt(Date.now()); setPending(true);
      setMessage('Đang chờ DataHub trên máy đọc file và gửi báo cáo. Có thể làm mới để xem kết quả.');
    } catch { setMessage('Không gửi được yêu cầu đối chiếu.'); }
  }
  return <section className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Đối chiếu từng nguồn</h2><p className="mt-1 text-sm text-slate-400">Đọc file và so sánh với app. Lượt kiểm tra này không ghi lại dữ liệu nguồn.</p></div>
      <button disabled={pending} onClick={() => void requestAudit()} className="rounded-lg bg-cyan-700 px-4 py-2 font-medium disabled:opacity-50">Kiểm tra tất cả nguồn</button>
    </div>
    {message && <p className="text-sm text-cyan-300">{message}</p>}
    <p className="text-xs text-slate-400">Lần kiểm tra gần nhất {report.checkedAt ? new Date(report.checkedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Bangkok' }) : 'Chưa có báo cáo'}</p>
    <button onClick={() => void refresh()} className="text-sm text-cyan-300 underline">Làm mới báo cáo</button>
    {(report.sources || []).map(source => <details key={source.id} className="rounded-lg border border-slate-700 bg-slate-800 p-4">
      <summary className="cursor-pointer font-semibold text-cyan-100">{labels[source.id] || source.id} {source.error ? '· Có lỗi' : source.comparison && (source.comparison.missing.length || source.comparison.extra.length) ? '· Có chênh lệch' : ''}</summary>
      <div className="mt-3 space-y-2 text-sm">
        <p>File trên máy {source.file || 'Chưa xác định'}</p>
        {(source.supportingFiles || []).map(file => <p key={file.label}>{file.label} dùng để đối chiếu {file.path}</p>)}
        <p>Sheet {source.sheet || 'Theo quy tắc nguồn'}</p>
        {source.error ? <p className="text-rose-300">{source.error}</p> : <>
          <p>Sau xử lý nguồn {source.inputAfterTransformCount ?? 'Chưa rõ'} dòng · Sau lọc bổ sung {source.outputCount ?? 'Chưa rõ'} dòng</p>
          {(source.rules || []).map(rule => <p key={rule} className="text-slate-300">{rule}</p>)}
          {source.id.includes('revenue-completed-months') && source.details && <div className="rounded border border-slate-700 bg-slate-900/70 p-3">
            <p className="mb-1 font-semibold">Số dòng theo bước xử lý KPI04</p>
            <p>Dòng nguồn đủ điều kiện đọc {String(source.details.sourceRows ?? '—')}</p>
            <p>Loại vì “Số hợp đồng nhóm” có dữ liệu {String(source.details.excludedGroupContract ?? '—')}</p>
            <p>Còn lại sau các điều kiện kỳ, IP và ngày hiệu lực {String(source.details.selected ?? '—')}</p>
          </div>}
          <p>Lọc bổ sung {source.filters?.length ? source.filters.map(f => `${f.column} ${operators[f.operator] || f.operator} ${f.value}`).join(' · ') : 'Không có'}</p>
          {source.comparison ? <>
            <p>Đối chiếu mã · Nguồn {source.comparison.expected} · App {source.comparison.actual} · Khớp {source.comparison.matched}</p>
            <p className="text-amber-200">Thiếu trên app ({source.comparison.missing.length}) {source.comparison.missing.join(', ') || 'Không'}</p>
            <p className="text-amber-200">Chỉ có trên app ({source.comparison.extra.length}) {source.comparison.extra.join(', ') || 'Không'}</p>
            {source.comparison.duplicateSourceKeys > 0 && <p>Mã trùng trong nguồn {source.comparison.duplicateSourceKeys}</p>}
          </> : <p className="text-slate-400">{source.comparisonError || 'Nguồn này chưa hỗ trợ đối chiếu từng mã.'}</p>}
        </>}
      </div>
    </details>)}
  </section>;
}
