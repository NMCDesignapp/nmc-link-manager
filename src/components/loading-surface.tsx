'use client';

import { AlertCircle, RotateCw } from 'lucide-react';

type LoadingSurfaceProps = {
  message?: string;
  error?: string | null;
  onRetry?: () => void | Promise<void>;
  compact?: boolean;
};

/** One visual language for page entry, linked sheets and in-page requests.
 * The caller owns readiness: this surface never estimates percentage or delays completion.
 */
export function LoadingSurface({ message = 'Đang tải, vui lòng chờ...', error, onRetry, compact = false }: LoadingSurfaceProps) {
  return (
    <div className={`nmc-loading-surface${compact ? ' nmc-loading-surface--compact' : ''}`} role="status" aria-live="polite" aria-label={error ? 'Không thể tải dữ liệu' : message}>
      <div className="nmc-loading-logo" aria-hidden="true">
        <img src="/kpi-tech-logo.webp" alt="" width={96} height={96} decoding="async" />
      </div>
      <div className="nmc-loading-copy">
        {!compact && <><h2>Tiến Độ Kinh Doanh</h2><p className="nmc-loading-brand">Bảo Việt Nhân Thọ An Giang</p></>}
        {error ? (
          <div className="nmc-loading-error">
            <AlertCircle size={22} aria-hidden="true" />
            <p>{error}</p>
            {onRetry && <button type="button" onClick={() => { void Promise.resolve().then(onRetry).catch(() => {}); }}><RotateCw size={15} aria-hidden="true" /> Thử lại</button>}
          </div>
        ) : (
          <><div className="nmc-loading-track" aria-hidden="true"><span /></div><p className="nmc-loading-message">{message}</p></>
        )}
      </div>
    </div>
  );
}
