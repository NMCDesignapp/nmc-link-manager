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
};

const dateText = (value?: string) => value ? new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'medium',
}).format(new Date(value)) : 'Chưa có';

export default function DataHubPage() {
  const [status, setStatus] = useState<HubStatus>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sync-source', { cache: 'no-store' });
      setStatus(await response.json());
    } catch { setMessage('Không đọc được trạng thái DataHub'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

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

  const online = status.dataHubOnline === true;
  const enabled = status.source === 'data-hub' || status.dataHubEnabled === true;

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
    </div>
  </main>;
}
