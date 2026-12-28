import type { ReactNode } from 'react';

type KpiEmbeddedHeaderProps = {
  title: string;
  icon?: ReactNode;
  onBack: () => void;
  onOpenNewTab?: () => void;
  showOpenButton?: boolean;
};

export function KpiEmbeddedHeader({
  title,
  icon,
  onBack,
  onOpenNewTab,
  showOpenButton = false,
}: KpiEmbeddedHeaderProps) {
  return (
    <header className="kpi-embed-header">
      <button type="button" className="kpi-embed-back" onClick={onBack} aria-label="Quay lại KPI">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        <span>Quay lại</span>
      </button>
      <div className="kpi-embed-title">
        {icon}
        <span>{title}</span>
      </div>
      {showOpenButton && onOpenNewTab && (
        <button
          type="button"
          className="kpi-embed-open"
          onClick={onOpenNewTab}
          aria-label="Mở trong tab mới"
          title="Mở trong tab mới"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </button>
      )}
    </header>
  );
}
