'use client';

import { useCallback, useEffect, useState } from 'react';
import { DataHubAudit } from '@/components/data-hub-audit';

type HubStatus = {
  source?: string;
  dataHubEnabled?: boolean;
  dataHubOnline?: boolean;
  lastSeenAt?: string;
  lastSyncAt?: string;
  lastResult?: string;
  serverTime?: string;
  config?: { appUrl?: string; observedAppUrl?: string; watchIntervalSeconds?: number; activationSource?: string; sources?: Array<Record<string, unknown>> };
  forceRequestedAt?: string;
  forceSource?: string;
  targetAppUrl?: string;
  appCounts?: Record<string, number | null>;
  sourceCounts?: Record<string, number | null>;
  appliedSourceSettings?: Array<{ id: string; filters: Array<{ column: string; operator: string; value: string }> }>;
  sourceSettings?: Array<{ id: string; label?: string; filters?: Array<{ column: string; operator: string; value: string }> }>;
};

const SOURCE_LABELS: Record<string, string> = {
  'structure-tvv': 'Cấu trúc TVV', 'structure-leaders': 'Danh sách Trưởng nhóm', 'structure-recruiters': 'Danh sách Người tuyển dụng',
  'structure-clb-members': 'Thành viên Câu lạc bộ', 'structure-tuyen-ngang': 'Tuyển ngang', 'saoviet-ca-nhan': 'Sao Việt cá nhân',
  'saoviet-tn-ktm': 'Sao Việt – Trưởng nhóm khai thác mới', 'saoviet-tn-td': 'Sao Việt – Trưởng nhóm tuyển dụng', 'revenue-completed-months': 'KPI04 – Doanh số các tháng đã chốt',
  'revenue-current-month': 'BC02 – Doanh số tháng hiện tại', 'tamthu-detail-view': 'BC02 – Chi tiết tạm thu',
  'revenue-completed-months-carryover': 'KPI04 – Hợp đồng tồn tháng trước',
};
const KIND_LABELS: Record<string, string> = { structure: 'Cấu trúc nhân sự', saoviet: 'Dữ liệu Sao Việt', revenue: 'Doanh số tháng', 'revenue-history': 'Lịch sử doanh số', 'revenue-carryover': 'Hợp đồng tồn', 'tamthu-detail': 'Chi tiết tạm thu' };
const COLLECTION_LABELS: Record<string, string> = { tvv: 'Danh sách TVV', leaders: 'Danh sách Trưởng nhóm', recruiters: 'Danh sách Người tuyển dụng', 'clb-members': 'Thành viên Câu lạc bộ', 'tuyen-ngang': 'Danh sách Tuyển ngang' };

const dateText = (value?: string) => value ? new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'medium',
}).format(new Date(value)) : 'Chưa có';

export default function DataHubPage() {
  const [status, setStatus] = useState<HubStatus>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [targetUrl, setTargetUrl] = useState('');
  const [filterDraft, setFilterDraft] = useState<Record<string, Array<{ column: string; operator: string; value: string }>>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sync-source', { cache: 'no-store' });
      const next = await response.json();
      setStatus(next);
      setTargetUrl(next.targetAppUrl || next.config?.observedAppUrl || next.config?.appUrl || '');
      setFilterDraft(Object.fromEntries((next.sourceSettings || []).map((s: any) => [s.id, s.filters || []])));
    } catch { setMessage('Không đọc được trạng thái DataHub'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(response => response.ok ? response.json() : { authenticated: false })
      .then(result => setAuthenticated(result?.authenticated === true))
      .catch(() => setAuthenticated(false));
  }, []);

  async function toggle(enabled: boolean) {
    setMessage('Đang cập nhật...');
    const response = await fetch('/api/data-hub/activate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled, source: 'all' }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) setMessage(body.error || 'Không cập nhật được');
    else { setMessage(enabled ? 'Đã bật DataHub' : 'Đã tắt DataHub'); await load(); }
  }

  async function forceSync(source = 'all') {
    setMessage('Đã gửi lệnh đồng bộ lại; DataHub trên máy sẽ thực hiện ở nhịp kế tiếp...');
    const response = await fetch('/api/data-hub/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) });
    if (!response.ok) setMessage('Không gửi được lệnh đồng bộ lại');
    await load();
  }

  async function saveSetup() {
    setMessage('Đang lưu cài đặt và gửi về máy DataHub...');
    const unsupported = (status.config?.sources || []).find(source => ['revenue-history','revenue-carryover'].includes(String(source.kind)) && (filterDraft[String(source.id)] || []).length);
    if (unsupported) { setMessage('Bộ lọc theo cột đang khóa cho KPI04/lịch sử đã chốt để tránh thay thiếu dữ liệu.'); return; }
    const sourceSettings = Object.entries(filterDraft).map(([id, filters]) => ({ id, filters }));
    const response = await fetch('/api/data-hub/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: '__settings__', appUrl: targetUrl, sourceSettings }) });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? 'Đã lưu cấu hình. Máy DataHub sẽ nhận trong lần kết nối kế tiếp.' : body.error || 'Không lưu được cài đặt');
    if (response.ok) await load();
  }

  const online = status.dataHubOnline === true;
  const enabled = status.source === 'data-hub' || status.dataHubEnabled === true;

  if (authenticated !== true) return <main className="relative z-10 min-h-screen bg-slate-950 text-white p-8" style={{ isolation: 'isolate' }}><div className="mx-auto mt-24 max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-center"><h1 className="text-xl font-bold">DataHub</h1><p className="mt-2 text-sm text-slate-400">Trang này chỉ dành cho quyền admin.</p><a className="mt-5 inline-block rounded-lg bg-cyan-600 px-4 py-2 font-medium" href="/quan-ly?admin=1">Đăng nhập quản trị</a></div></main>;

  return <main className="relative z-10 min-h-screen bg-slate-950 text-white p-4 sm:p-8" style={{ isolation: 'isolate' }}>
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs uppercase tracking-[.25em] text-cyan-300">NMC DataHub</p><h1 className="text-2xl font-bold">Trung tâm đồng bộ dữ liệu</h1></div>
        <button onClick={() => void load()} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800">Làm mới</button>
      </header>
      <DataHubAudit />
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-5"><p className="text-sm text-slate-400">Trạng thái tiến trình</p><p className={online ? 'mt-2 text-xl font-semibold text-emerald-400' : 'mt-2 text-xl font-semibold text-amber-400'}>{loading ? 'Đang kiểm tra...' : online ? 'Đang kết nối' : 'Chưa kết nối'}</p></div>
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-5"><p className="text-sm text-slate-400">Nguồn đang dùng</p><p className="mt-2 text-xl font-semibold">{status.source === 'data-hub' ? 'DataHub' : status.source || 'Chưa xác định'}</p></div>
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-5"><p className="text-sm text-slate-400">Lần đồng bộ hoàn tất</p><p className="mt-2 text-sm font-semibold">{dateText(status.lastSyncAt)}</p></div>
      </section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4">
        <div><h2 className="font-semibold">Điều khiển DataHub</h2><p className="mt-1 text-sm text-slate-400">Bật/tắt nguồn DataHub cho toàn bộ app. Đây là thao tác thật trên cấu hình máy chủ.</p></div>
        <div className="flex flex-wrap gap-3"><button onClick={() => void toggle(true)} disabled={enabled} className="rounded-lg bg-emerald-600 px-4 py-2 font-medium disabled:opacity-40">Bật DataHub</button><button onClick={() => void toggle(false)} disabled={!enabled} className="rounded-lg bg-rose-700 px-4 py-2 font-medium disabled:opacity-40">Tắt DataHub</button></div>
        {message && <p className="text-sm text-cyan-300">{message}</p>}
      </section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5"><h2 className="font-semibold">Nơi nhận dữ liệu</h2><div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]"><label className="text-sm text-slate-300">Địa chỉ app nhận dữ liệu<input value={targetUrl} onChange={e => setTargetUrl(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-white" placeholder="https://...vercel.app" /></label><button onClick={() => void saveSetup()} className="self-end rounded-lg bg-cyan-700 px-4 py-3 font-semibold">Lưu cài đặt</button></div><p className="mt-3 text-sm text-slate-400">Các file được đọc trên máy quản trị, gửi đến app ở địa chỉ trên và lưu vào dữ liệu dùng chung.</p></section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Ép đồng bộ</h2><p className="mt-1 text-sm text-slate-400">Gửi lệnh cho DataHub trên máy đọc lại file, bỏ qua checksum cũ và đưa dữ liệu lên app.</p></div><button onClick={() => void forceSync()} className="rounded-lg bg-cyan-600 px-4 py-2 font-medium hover:bg-cyan-500">Ép đồng bộ toàn bộ</button></div><div className="flex flex-wrap gap-2">{(status.config?.sources || []).map(source => <button key={String(source.id)} onClick={() => void forceSync(String(source.id))} className="rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800">Đồng bộ lại: {SOURCE_LABELS[String(source.id)] || String(source.label || 'nguồn dữ liệu')}</button>)}</div></section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4"><div><h2 className="font-semibold">Từng file và nơi dữ liệu đi vào</h2><p className="mt-1 text-sm text-slate-400">Đối chiếu số dòng file đọc, gửi thành công và số dòng hiện có trong đúng bảng app.</p></div><div className="space-y-3">{(status.config?.sources || []).map(source => { const result = (() => { try { return JSON.parse(status.lastResult || '[]').find((item: any) => item.id === source.id); } catch { return null; } })(); const filters = filterDraft[String(source.id)] || []; const applied = status.appliedSourceSettings?.find(item => item.id === source.id)?.filters || []; const collection = String(source.collection || ''); const program = String(source.program || '').replace(/^saoviet-/, ''); const appCount = status.appCounts?.[String(source.id)] ?? status.sourceCounts?.[String(source.id)] ?? result?.appCount; const prohibited = ['revenue-history','revenue-carryover'].includes(String(source.kind)); return <article key={String(source.id)} className="rounded-lg border border-slate-700 bg-slate-800/70 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-cyan-100">{SOURCE_LABELS[String(source.id)] || String(source.label || 'Nguồn dữ liệu')}</h3><p className="text-xs text-slate-400">{KIND_LABELS[String(source.kind)] || 'Dữ liệu'} · Đưa vào: {COLLECTION_LABELS[collection] || (program ? `Sao Việt ${program}` : String(source.kind || 'Dữ liệu app'))}</p></div><button onClick={() => void forceSync(String(source.id))} className="min-h-10 rounded-lg border border-cyan-600 px-3 text-sm text-cyan-100">Đồng bộ lại file này</button></div><dl className="mt-3 grid gap-3 text-sm md:grid-cols-2"><div><dt className="text-xs text-slate-400">File trên máy</dt><dd className="mt-1 break-all">{String(source.file || source.apmFile || 'Chưa cấu hình')}</dd></div><div><dt className="text-xs text-slate-400">Sheet nguồn</dt><dd className="mt-1">{String(source.sheet || 'Tự nhận sheet tháng')}</dd></div><div><dt className="text-xs text-slate-400">Lần xử lý file</dt><dd className="mt-1">{dateText(result?.syncedAt || status.lastSyncAt)}</dd></div><div><dt className="text-xs text-slate-400">Đối chiếu số dòng</dt><dd className={result?.ok === false ? 'mt-1 text-rose-300' : 'mt-1 text-emerald-300'}>{result?.ok === false ? result.error : result ? `${result.readCount ?? '—'} dòng đọc · ${result.sentCount ?? result.count ?? '—'} dòng app nhận · ${appCount ?? 'chưa có số đối chiếu'} dòng trong app${appCount != null && (result.sentCount ?? result.count) != null ? ` · chênh ${Number(result.sentCount ?? result.count) - Number(appCount)}` : ''}` : 'Chưa có kết quả gần đây'}</dd></div></dl><div className="mt-4 border-t border-slate-700 pt-3"><p className="mb-2 text-sm font-semibold">Lọc dòng theo cột</p><p className="mb-2 text-xs text-slate-400">Đang áp dụng: {applied.length ? applied.map(f => `${f.column} ${f.operator} ${f.value}`).join("; ") : "Không có điều kiện lọc"}</p>{prohibited ? <p className="text-sm text-amber-200">Đã khóa bộ lọc cho lịch sử đã chốt để bảo vệ dữ liệu cả tháng.</p> : <>{filters.map((filter,index) => <div key={index} className="mb-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"><label className="text-xs text-slate-400">Tên cột trong file<input aria-label="Tên cột cần lọc" value={filter.column} onChange={e => setFilterDraft(prev => ({...prev,[String(source.id)]:filters.map((f,i)=>i===index?{...f,column:e.target.value}:f)}))} className="mt-1 min-h-10 w-full rounded border border-slate-600 bg-slate-900 px-2 text-sm text-white" placeholder="Gõ đúng tiêu đề cột" /></label><label className="text-xs text-slate-400">Điều kiện<select aria-label="Điều kiện lọc" value={filter.operator} onChange={e => setFilterDraft(prev=>({...prev,[String(source.id)]:filters.map((f,i)=>i===index?{...f,operator:e.target.value}:f)}))} className="mt-1 min-h-10 w-full rounded border border-slate-600 bg-slate-900 px-2 text-sm text-white"><option value="equals">Bằng</option><option value="not-empty">Không để trống</option><option value="contains">Có chứa</option><option value="greater-than">Lớn hơn</option><option value="less-than">Nhỏ hơn</option></select></label><label className="text-xs text-slate-400">Giá trị cần khớp<input aria-label="Giá trị điều kiện" value={filter.value} onChange={e=>setFilterDraft(prev=>({...prev,[String(source.id)]:filters.map((f,i)=>i===index?{...f,value:e.target.value}:f)}))} className="mt-1 min-h-10 w-full rounded border border-slate-600 bg-slate-900 px-2 text-sm text-white" /></label><button onClick={()=>setFilterDraft(prev=>({...prev,[String(source.id)]:filters.filter((_,i)=>i!==index)}))} className="self-end min-h-10 px-3 text-rose-300">Xóa</button></div>)}<div className="flex flex-wrap gap-2"><button onClick={()=>setFilterDraft(prev=>({...prev,[String(source.id)]:[...filters,{column:'',operator:'not-empty',value:''}]}))} className="min-h-10 rounded border border-slate-600 px-3 text-sm">Thêm điều kiện</button><button onClick={()=>void saveSetup()} className="min-h-10 rounded bg-emerald-700 px-3 text-sm font-semibold">Lưu bộ lọc</button></div></>}</div></article>})}</div></section>
    </div>
  </main>;
}
