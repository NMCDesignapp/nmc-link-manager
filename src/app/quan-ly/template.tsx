import type { ReactNode } from 'react';
import { CompactSyncStatus } from './sync-status-compact';

const KPI_EMBED_LOADER_OVERRIDES = `
/*
 * Khi /quan-ly chạy trong iframe của KPI, parent KPI đã có popup loading ngang.
 * Ẩn hai loader nội bộ (mounted guard + sheet data guard) để tránh nhiều lớp loading
 * chồng lên nhau. Khi mở /quan-ly độc lập, các loader này vẫn hoạt động bình thường.
 */
html[data-kpi-embed='1'] .nmc-kpi-embedded-internal-loader,
html.nmc-kpi-linked-page .nmc-kpi-embedded-internal-loader,
body.nmc-kpi-linked-page .nmc-kpi-embedded-internal-loader,
/* The default AppLoader is rendered before React detects the iframe. Hide it
   synchronously from the template so it cannot flash or stack above the KPI
   parent's single linked-sheet loader during hydration. */
html[data-kpi-embed='1'] .nmc-compact-loader-overlay,
html.nmc-kpi-linked-page .nmc-compact-loader-overlay,
body.nmc-kpi-linked-page .nmc-compact-loader-overlay {
  display: none !important;
  animation: none !important;
}

/* nmc-kpi-embedded-desktop-tables-v1
 * Trong iframe KPI, chỉ vùng bảng được cuộn. Nếu cả trang /quan-ly cùng cuộn,
 * thead sticky sẽ nổi lên trên poster + bộ lọc và tạo đúng lỗi desktop đã gặp.
 */
@media (min-width: 768px) {
  /* Desktop: poster và bộ lọc nằm thành một panel bên trái, bảng chi tiết
     cuộn riêng bên phải. Giữ panel bộ lọc trên cùng lớp để menu không bị cắt. */
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout,
  .nmc-desktop-detail-layout,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop],
  [data-nmc-kpi-detail-desktop] {
    display: grid !important;
    grid-template-columns: minmax(300px, 0.9fr) minmax(0, 1.7fr) !important;
    grid-template-rows: minmax(0, 1fr) auto !important;
    gap: 8px !important;
    overflow: visible !important;
    min-height: 0 !important;
    height: 100% !important;
    align-items: stretch !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls {
    grid-column: 1 !important;
    grid-row: 1 / span 2 !important;
    display: flex !important;
    flex-direction: column !important;
    width: auto !important;
    height: 100% !important;
    min-height: 0 !important;
    margin: 0 !important;
    overflow: visible !important;
    position: relative !important;
    z-index: 50 !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster {
    width: 100% !important;
    height: 36% !important;
    min-height: 150px !important;
    flex: 0 0 36% !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters {
    width: 100% !important;
    height: auto !important;
    min-height: 0 !important;
    flex: 1 1 auto !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: flex-start !important;
    gap: 10px !important;
    padding: 14px !important;
    overflow: visible !important;
    position: relative !important;
    z-index: 60 !important;
    border-left: 0 !important;
    border-top: 2px solid rgba(30, 64, 80, .28) !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls {
    border-radius: 12px !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster {
    border-radius: 10px 10px 0 0;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters {
    border-radius: 0 0 10px 10px;
    background: linear-gradient(155deg, #eef3f7 0%, #cbd6df 58%, #aebdca 100%) !important;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.72), inset 0 -2px 4px rgba(30,45,60,.13) !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > div {
    min-width: 0 !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters::before {
    content: 'BỘ LỌC VÀ TỔNG HỢP';
    display: block;
    flex: 0 0 auto;
    color: #23364a;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .07em;
  }

  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .policy-detail-table-wrapper,
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper,
  .nmc-desktop-detail-layout > .policy-detail-table-wrapper,
  .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper,
  .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper {
    grid-column: 2 !important;
    grid-row: 1 !important;
    min-width: 0 !important;
    min-height: 0 !important;
    height: auto !important;
    overflow: auto !important;
    overscroll-behavior: contain;
  }

  html[data-kpi-embed='1'] .nmc-desktop-detail-layout > div:last-child,
  .nmc-desktop-detail-layout > div:last-child {
    grid-column: 2 !important;
    grid-row: 2 !important;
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

  /* Bộ lọc nhóm mở trong panel bên trái, không bị vùng bảng hoặc panel cắt. */
  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'] {
    z-index: 1000 !important;
    left: 0 !important;
    right: 0 !important;
    max-height: min(240px, 32vh) !important;
    overflow-y: auto !important;
    box-shadow: 0 14px 32px rgba(0,0,0,.55) !important;
  }
  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'][data-open-up='1'] {
    top: auto !important;
    bottom: calc(100% + 4px) !important;
    margin-top: 0 !important;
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
    display: flex !important;
    flex-direction: column !important;
    justify-content: flex-start !important;
    align-items: stretch !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:not(:has(.policy-month-trigger)) > div {
    min-width: 0 !important;
    width: 100% !important;
    flex: 0 0 auto !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters > div > span {
    font-size: 12px !important;
    margin-bottom: 5px !important;
  }
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters > div > button,
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters input {
    min-height: 42px !important;
    font-size: 14px !important;
    padding: 8px 12px !important;
  }
  .nmc-desktop-detail-layout .policy-detail-table-wrapper,
  .nmc-desktop-detail-layout .saoviet-detail-table-wrapper,
  .nmc-desktop-detail-layout .clbsv-detail-table-wrapper {
    overflow: auto !important;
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
    overflow: visible !important;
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

  /* Keep the poster and its controls together at the top of the left column.
     The left panel must size to its content instead of stretching to the full
     table height, which otherwise leaves a blank block and pushes filters down. */
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls {
    grid-row: 1 !important;
    align-self: start !important;
    height: auto !important;
    min-height: 0 !important;
    flex: 0 0 auto !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1.62 / 1 !important;
    min-height: 0 !important;
    flex: 0 0 auto !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters {
    width: 100% !important;
    height: auto !important;
    min-height: 0 !important;
    flex: 0 0 auto !important;
    justify-content: flex-start !important;
    gap: 10px !important;
    padding: 12px !important;
    overflow: visible !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > div,
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > div {
    flex: 0 0 auto !important;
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
}
`;

const KPI_EMBED_DETECTOR = `
(function () {
  try {
    var params = new URLSearchParams(window.location.search || '');
    var isKpiEmbed = params.get('from') === 'kpi' || window.self !== window.top;
    if (!isKpiEmbed) return;
    document.documentElement.setAttribute('data-kpi-embed', '1');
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
