'use client';

import { LoadingSurface } from '@/components/loading-surface';

export interface AppLoaderProps {
  show: boolean;
  error?: string | null;
  onRetry?: () => void | Promise<void>;
  /** Compatibility for existing callers; both entry points now use KPI design. */
  variant?: 'default' | 'kpi';
}

// nmc-kpi-loader-icon-safe: the canonical logo lives in LoadingSurface.
// Actual readiness dismisses immediately. A later request can show the loader again.
export function AppLoader({ show, error, onRetry }: AppLoaderProps) {
  if (!show && !error) return null;
  return (
    <div className="nmc-loading-overlay">
      <LoadingSurface error={error} onRetry={onRetry} />
    </div>
  );
}
