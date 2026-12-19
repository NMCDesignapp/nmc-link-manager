'use client';

import { useCallback, useEffect, useState } from 'react';

type HubStatus = {
  source?: string;
  dataHubEnabled?: boolean;
  dataHubOnline?: boolean;
  lastSeenAt?: string;
  lastSyncAt?: string;
  lastResult?: string;
  serverTime?: string;
  config?: { appUrl?: string; watchIntervalSeconds?: number; activationSource?: string; sources?: Array<Record<string, unknown>> };
  forceRequestedAt?: string;
  forceSource?: string;
};

const dateText = (value?: string) => value ? new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'medium',
}).format(new Date(value)) : 'Chưa có';

export default function DataHubPage() {
  const [status, setStatus] = useState<HubStatus>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sync-source', { cache: 'no-store' });
      setStatus(await response.json());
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

  const online = status.dataHubOnline === true;
  const enabled = status.source === 'data-hub' || status.dataHubEnabled === true;

  if (authenticated !== true) return <main className="relative z-10 min-h-screen bg-slate-950 text-white p-8" style={{ isolation: 'isolate' }}><div className="mx-auto mt-24 max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-center"><h1 className="text-xl font-bold">DataHub</h1><p className="mt-2 text-sm text-slate-400">Trang này chỉ dành cho quyền admin.</p><a className="mt-5 inline-block rounded-lg bg-cyan-600 px-4 py-2 font-medium" href="/quan-ly?admin=1">Đăng nhập quản trị</a></div></main>;

  return <main className="relative z-10 min-h-screen bg-slate-950 text-white p-4 sm:p-8" style={{ isolation: 'isolate' }}>
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs uppercase tracking-[.25em] text-cyan-300">NMC DataHub</p><h1 className="text-2xl font-bold">Trung tâm đồng bộ dữ liệu</h1></div>
        <button onClick={() => void load()} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800">Làm mới</button>
      </header>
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
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5"><h2 className="font-semibold">Đầu vào và đầu ra</h2><div className="mt-4 grid gap-4 md:grid-cols-2"><div className="rounded-lg bg-slate-800 p-4"><p className="text-xs uppercase text-slate-400">Đầu vào</p><p className="mt-2">File dữ liệu trên máy quản trị → tiến trình DataHub</p></div><div className="rounded-lg bg-slate-800 p-4"><p className="text-xs uppercase text-slate-400">Đầu ra</p><p className="mt-2">API Vercel → database dùng chung → KPI / Thi đua / Chính sách</p></div></div><p className="mt-4 text-sm text-slate-400">Heartbeat gần nhất: {dateText(status.lastSeenAt)}</p></section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Ép đồng bộ</h2><p className="mt-1 text-sm text-slate-400">Gửi lệnh cho DataHub trên máy đọc lại file, bỏ qua checksum cũ và đưa dữ liệu lên app.</p></div><button onClick={() => void forceSync()} className="rounded-lg bg-cyan-600 px-4 py-2 font-medium hover:bg-cyan-500">Ép đồng bộ toàn bộ</button></div><div className="flex flex-wrap gap-2">{(status.config?.sources || []).map(source => <button key={String(source.id)} onClick={() => void forceSync(String(source.id))} className="rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800">Đồng bộ lại: {String(source.id)}</button>)}</div></section>
      <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-4"><div><h2 className="font-semibold">Cấu hình nguồn đang chạy</h2><p className="mt-1 text-sm text-slate-400">Thông tin được DataHub trên máy gửi lên sau mỗi heartbeat; token không bao giờ hiển thị.</p></div><div className="grid gap-3 md:grid-cols-2"><div className="rounded-lg bg-slate-800 p-4"><p className="text-xs uppercase text-slate-400">App nhận dữ liệu</p><p className="mt-2 break-all text-cyan-200">{status.config?.appUrl || 'Chưa nhận cấu hình'}</p><p className="mt-2 text-sm text-slate-400">Chu kỳ kiểm tra: {status.config?.watchIntervalSeconds || '—'} giây</p></div><div className="rounded-lg bg-slate-800 p-4"><p className="text-xs uppercase text-slate-400">Lệnh gần nhất</p><p className="mt-2 text-sm">{status.forceRequestedAt ? `${dateText(status.forceRequestedAt)} — ${status.forceSource || 'toàn bộ'}` : 'Chưa có'}</p></div></div><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="text-xs uppercase text-slate-400"><tr><th className="p-2">Nguồn</th><th className="p-2">Loại</th><th className="p-2">File đầu vào</th><th className="p-2">Sheet / collection</th><th className="p-2">Bộ lọc / điều kiện</th><th className="p-2">Kết quả</th></tr></thead><tbody>{(status.config?.sources || []).map(source => { const result = (() => { try { return JSON.parse(status.lastResult || '[]').find((item: any) => item.id === source.id); } catch { return null; } })(); const filters = Object.entries(source).filter(([key, value]) => !['id','file','sheet','collection','kind','program','apmFile','structureReferenceFile'].includes(key) && value !== undefined && value !== '' && value !== false).map(([key, value]) => `${key}: ${String(value)}`).join(' • '); return <tr key={String(source.id)} className="border-t border-slate-800 align-top"><td className="p-2 font-semibold text-cyan-200">{String(source.id)}</td><td className="p-2">{String(source.kind || '—')}</td><td className="p-2 break-all text-slate-300">{String(source.file || source.apmFile || '—')}</td><td className="p-2">{String(source.sheet || source.collection || source.program || '—')}</td><td className="p-2 max-w-[320px] text-slate-400">{filters || 'Không có bộ lọc cấu hình'}</td><td className={result?.ok === false ? 'p-2 text-rose-300' : 'p-2 text-emerald-300'}>{result ? (result.ok === false ? result.error : `OK${result.count != null ? ` — ${result.count} dòng` : ''}`) : 'Chưa có kết quả'}</td></tr>; })}</tbody></table></div></section>
    </div>
  </main>;
}
