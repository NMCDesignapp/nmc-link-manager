import type { ReactNode } from 'react';
import { CompactSyncStatus } from './sync-status-compact';

const KPI_EMBED_LOADER_OVERRIDES = `
/* Direct KPI entry replaces the old parent iframe bar with the same compact
   navigation chrome. The sheet body and its detail tables remain the existing
   components and keep the data-kpi-embed rules below. */
.kpi-direct-entry {
  position: fixed !important;
  inset: 0 !important;
  z-index: 9999 !important;
  padding-top: env(safe-area-inset-top) !important;
  height: 100dvh !important;
  min-height: 0 !important;
  background: #0a1424 !important;
  animation: kpiDirectEntryIn .22s ease-out;
}
@keyframes kpiDirectEntryIn { from { opacity: 0; } to { opacity: 1; } }
.kpi-direct-entry .nmc-section-header {
  flex: 0 0 48px !important;
  min-height: 48px !important;
  height: 48px !important;
  padding: 0 10px !important;
  gap: 8px !important;
  background: linear-gradient(135deg, #0f2040, #15264a) !important;
  border-bottom: 1px solid #2a5a8a !important;
  box-shadow: 0 2px 8px rgba(0,0,0,.4) !important;
}
.kpi-direct-entry .nmc-section-header h1 {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  color: #e0f4ff !important;
  font-size: 13px !important;
  font-weight: 900 !important;
  letter-spacing: .04em !important;
  text-shadow: none !important;
  text-transform: uppercase !important;
}
.kpi-direct-entry .nmc-section-header h1 svg { flex: 0 0 auto; color: #ffd76b; }
.kpi-direct-entry .nmc-section-header > button:first-of-type {
  height: 34px !important;
  min-width: 44px !important;
  gap: 4px !important;
  padding: 0 12px 0 8px !important;
  border: 1px solid #2a5a8a !important;
  border-radius: 8px !important;
  color: #6cc78a !important;
  font-size: 12px !important;
  font-weight: 800 !important;
  background: rgba(108,199,138,.08) !important;
  transition: all .15s !important;
}
.kpi-direct-entry .nmc-section-header > button:first-of-type:hover {
  background: rgba(108,199,138,.18) !important;
  border-color: #6cc78a !important;
  color: #8ee0a8 !important;
}
.kpi-direct-entry .nmc-section-header > button:first-of-type:active,
.kpi-direct-entry .kpi-direct-open:active { transform: scale(.96); }
.kpi-direct-entry .kpi-direct-open {
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #2a5a8a;
  border-radius: 8px;
  background: rgba(108,168,232,.08);
  color: #6ca8e8;
  cursor: pointer;
  transition: all .15s;
}
.kpi-direct-entry .kpi-direct-open:hover {
  background: rgba(108,168,232,.18);
  border-color: #6ca8e8;
  color: #8ec0f0;
}
/* The direct route has its own KPI-style header. Keep the sheet viewport in the
   remaining space instead of giving it another 100% height below that header. */
@media (max-width: 480px) {
  .kpi-direct-entry .nmc-section-header { height: 44px !important; min-height: 44px !important; flex-basis: 44px !important; padding: 0 8px !important; gap: 6px !important; }
  .kpi-direct-entry .nmc-section-header h1 { font-size: 12px !important; }
  .kpi-direct-entry .nmc-section-header > button:first-of-type { height: 38px !important; min-width: 44px !important; padding: 0 10px 0 6px !important; font-size: 11px !important; }
  .kpi-direct-entry .nmc-section-header > button:first-of-type span { display: none !important; }
  .kpi-direct-entry .nmc-section-header > button:first-of-type::after { content: 'Quay lại'; font-size: 11px; font-weight: 800; }
  .kpi-direct-entry .kpi-direct-open { width: 30px; height: 30px; flex-basis: 30px; }
}

/*
 * Khi /quan-ly chạy trong iframe của KPI, parent KPI đã có popup loading ngang.
 * Ẩn hai loader nội bộ (mounted guard + sheet data guard) để tránh nhiều lớp loading
 * chồng lên nhau. Khi mở /quan-ly độc lập, các loader này vẫn hoạt động bình thường.
 */
html[data-kpi-embed='1']:not([data-kpi-direct='1']) .nmc-kpi-embedded-internal-loader,
html.nmc-kpi-linked-page:not([data-kpi-direct='1']) .nmc-kpi-embedded-internal-loader,
body.nmc-kpi-linked-page:not([data-kpi-direct='1']) .nmc-kpi-embedded-internal-loader,
/* The default AppLoader is rendered before React detects the iframe. Hide it
   synchronously from the template so it cannot flash or stack above the KPI
   parent's single linked-sheet loader during hydration. */
html[data-kpi-embed='1']:not([data-kpi-direct='1']) .nmc-compact-loader-overlay,
html.nmc-kpi-linked-page:not([data-kpi-direct='1']) .nmc-compact-loader-overlay,
body.nmc-kpi-linked-page:not([data-kpi-direct='1']) .nmc-compact-loader-overlay {
  display: none !important;
  animation: none !important;
}

/* nmc-kpi-embedded-desktop-tables-v1
 * Trong iframe KPI, chỉ vùng bảng được cuộn. Nếu cả trang /quan-ly cùng cuộn,
 * thead sticky sẽ nổi lên trên poster + bộ lọc và tạo đúng lỗi desktop đã gặp.
 */
@media (min-width: 768px) {
  /* nmc-three-detail-desktop-columns-v1
   * Desktop: poster + bộ lọc cố định ở 1/3 bên trái; bảng chi tiết chiếm 2/3
   * bên phải. Chỉ vùng bảng nhận cuộn ngang/dọc, không kéo cả trang theo bảng.
   */
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout,
  .nmc-desktop-detail-layout {
    display: grid !important;
    grid-template-columns: minmax(250px, 1fr) minmax(0, 2fr) !important;
    grid-template-rows: auto auto minmax(0, 1fr) !important;
    gap: 8px !important;
    overflow: hidden !important;
    min-height: 0 !important;
  }

  .nmc-desktop-detail-layout > .nmc-desktop-detail-controls {
    display: contents !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-poster {
    grid-column: 1 !important;
    grid-row: 1 !important;
    width: 100% !important;
    height: 160px !important;
    min-height: 0 !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-filters {
    grid-column: 1 !important;
    grid-row: 2 !important;
    width: 100% !important;
    min-height: 0 !important;
    height: auto !important;
  }

  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .policy-detail-table-wrapper,
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper,
  .nmc-desktop-detail-layout > .policy-detail-table-wrapper,
  .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper,
  .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper {
    grid-column: 2 !important;
    grid-row: 1 / span 2 !important;
    min-width: 0 !important;
    min-height: 0 !important;
    height: 100% !important;
    overflow: auto !important;
    overscroll-behavior: contain;
  }

  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > div:last-child,
  .nmc-desktop-detail-layout > div:last-child {
    grid-column: 2 !important;
    grid-row: 3 !important;
    min-width: 0 !important;
  }

  html[data-kpi-embed='1'],
  html[data-kpi-embed='1'] body {
    height: 100% !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] body > div:first-child {
    height: 100% !important;
    min-height: 0 !important;
  }

  html[data-kpi-embed='1'] .nmc-management-skin {
    height: 100% !important;
    min-height: 0 !important;
  }

  html[data-kpi-embed='1'] .nmc-management-content {
    flex: 1 1 0% !important;
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
    padding: 8px !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] {
    min-height: 0 !important;
    height: 100% !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] > div {
    height: 100% !important;
    min-height: 0 !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] {
    display: none !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] .clbsv-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] .policy-detail-table-wrapper {
    min-height: 0 !important;
    overflow: auto !important;
    overscroll-behavior: contain;
    scrollbar-gutter: stable both-edges;
    position: relative;
    isolation: isolate;
    contain: paint;
    border-radius: 4px;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] .clbsv-detail-table-wrapper {
    flex: 1 1 0% !important;
    min-height: 0 !important;
    overflow: auto !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] table {
    border-collapse: separate;
    border-spacing: 0;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] thead th {
    position: sticky !important;
    top: 0 !important;
    z-index: 25 !important;
    white-space: normal;
    line-height: 1.15;
    vertical-align: middle;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] tbody tr:nth-child(even) td {
    filter: brightness(.985);
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] tbody tr:hover td {
    filter: brightness(.95);
  }

  /* nmc-desktop-detail-polish-v2: desktop mở trực tiếp và desktop trong KPI
   * dùng cùng một khung. Bộ lọc phải nằm gọn ở đầu panel, còn tiêu đề bảng
   * phải giữ nguyên khi người dùng kéo nội dung theo chiều dọc/ngang. */
  .nmc-desktop-detail-layout .nmc-desktop-detail-controls {
    height: 220px !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-poster {
    height: 100% !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters {
    height: 100% !important;
    justify-content: flex-start !important;
    gap: 12px !important;
    padding: 14px !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
    align-items: end !important;
    gap: 10px !important;
    padding: 0 !important;
    min-height: 0 !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child::before {
    grid-column: 1 / -1 !important;
    display: block !important;
    color: #374151 !important;
    font-size: 12px !important;
    font-weight: 900 !important;
    letter-spacing: .06em !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) .policy-month-trigger,
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative > button {
    width: 100% !important;
    min-height: 48px !important;
    font-size: 14px !important;
    padding: 10px 13px !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:not(:has(.policy-month-trigger)) {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
    align-content: center !important;
    align-items: end !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:not(:has(.policy-month-trigger)) > div {
    min-width: 0 !important;
  }
  .nmc-desktop-detail-layout .policy-detail-table-wrapper,
  .nmc-desktop-detail-layout .saoviet-detail-table-wrapper,
  .nmc-desktop-detail-layout .clbsv-detail-table-wrapper {
    overflow-x: auto !important;
    overflow-y: visible !important;
    max-height: none !important;
  }
  .nmc-desktop-detail-layout .policy-detail-table-wrapper thead th,
  .nmc-desktop-detail-layout .saoviet-detail-table-wrapper thead th,
  .nmc-desktop-detail-layout .clbsv-detail-table-wrapper thead th {
    position: sticky !important;
    top: 0 !important;
    z-index: 25 !important;
  }

  /* Desktop: poster + filters cố định bên trái 1/3, bảng chi tiết cuộn riêng bên phải 2/3. */
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] {
    display: grid !important;
    grid-template-columns: minmax(250px, 1fr) minmax(0, 2fr);
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 8px;
    min-height: 0 !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls {
    grid-column: 1;
    grid-row: 1 / 3;
    display: flex !important;
    flex-direction: column !important;
    width: auto !important;
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > div:first-child,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster {
    width: 100% !important;
    height: 42% !important;
    min-height: 120px;
    flex: 0 0 42% !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > div:nth-child(2),
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters {
    width: 100% !important;
    min-height: 0;
    flex: 1 1 auto !important;
    border-left: 0 !important;
    border-top: 2px solid currentColor;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .policy-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .clbsv-detail-table-wrapper {
    grid-column: 2;
    grid-row: 1;
    min-width: 0 !important;
    min-height: 0 !important;
    overflow: auto !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .policy-detail-table-wrapper + .flex-shrink-0,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .saoviet-detail-table-wrapper + .flex-shrink-0,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .clbsv-detail-table-wrapper + .flex-shrink-0 {
    grid-column: 2;
    grid-row: 2;
  }
}

/* nmc-kpi-embedded-mobile-scroll-v1
 * KPI tách mở /quan-ly trong iframe toàn màn hình. Ở mobile, main trước đây
 * dùng overflow-hidden nhưng không truyền chiều cao còn lại xuống detail shell,
 * khiến bảng chi tiết bị cắt và không còn vùng nhận thao tác vuốt. Giữ khung
 * iframe cố định, rồi giao quyền cuộn cho detail content/table bên trong.
 */
@media (max-width: 767px) {
  html[data-kpi-embed='1'],
  html[data-kpi-embed='1'] body {
    height: 100% !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] body > div:first-child,
  html[data-kpi-embed='1'] .nmc-management-skin {
    height: 100% !important;
    min-height: 0 !important;
  }

  html[data-kpi-embed='1'] .nmc-management-content {
    flex: 1 1 0% !important;
    height: 100% !important;
    min-height: 0 !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    padding: 0 !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] {
    min-height: 0 !important;
    height: auto !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] > div {
    min-height: 0 !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] {
    display: flex !important;
    flex: 0 0 auto !important;
    min-height: 0 !important;
    overflow: visible !important;
    overflow-x: hidden !important;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] .clbsv-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] .policy-detail-table-wrapper {
    flex: 0 0 auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow-x: auto !important;
    overflow-y: visible !important;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }

  /* Direct KPI routes show the KPI-style header above this content. Let the
     page body use only the remaining viewport and scroll through the full
     poster, filters and table instead of clipping the bottom rows. */
  html[data-kpi-embed='1'] .kpi-direct-entry .nmc-management-content {
    flex: 1 1 0% !important;
    height: auto !important;
    min-height: 0 !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    padding: 0 !important;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }
}

@media (min-width: 768px) {
  html[data-kpi-embed='1'] .kpi-direct-entry .nmc-management-content {
    flex: 1 1 0% !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: hidden !important;
    padding: 8px !important;
  }
}
`;

const KPI_EMBED_DETECTOR = `
(function () {
  try {
    var params = new URLSearchParams(window.location.search || '');
    var isKpiEmbed = params.get('from') === 'kpi' || window.self !== window.top;
    if (!isKpiEmbed) return;
    document.documentElement.setAttribute('data-kpi-embed', '1');
    if (params.get('direct') === '1') {
      document.documentElement.setAttribute('data-kpi-direct', '1');
      if (document.body) document.body.setAttribute('data-kpi-direct', '1');
    }
    document.documentElement.classList.add('nmc-kpi-linked-page');
    if (document.body) document.body.classList.add('nmc-kpi-linked-page');
  } catch (_) {}
})();
`;

export default function QuanLyTemplate({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: KPI_EMBED_DETECTOR }} />
      <style dangerouslySetInnerHTML={{ __html: KPI_EMBED_LOADER_OVERRIDES }} />
      <CompactSyncStatus />
      {children}
    </>
  );
}
