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
  /* One desktop layout: compact poster and filters at left, independently
     scrolling detail table at right. The filters size to their contents. */
  .nmc-desktop-detail-layout,
  [data-nmc-kpi-detail-desktop] {
    display: grid !important;
    grid-template-columns: minmax(280px, .9fr) minmax(0, 1.7fr) !important;
    grid-template-rows: minmax(0, 1fr) auto !important;
    gap: 8px !important;
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
    align-items: stretch !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls {
    grid-column: 1 !important;
    grid-row: 1 / span 2 !important;
    display: flex !important;
    flex-direction: column !important;
    align-self: stretch !important;
    width: 100% !important;
    height: 100% !important;
    min-height: 0 !important;
    margin: 0 !important;
    flex: 1 1 auto !important;
    overflow: visible !important;
    position: relative !important;
    z-index: 50 !important;
    border-radius: 12px !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-poster {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1.62 / 1 !important;
    min-height: 0 !important;
    flex: 0 0 auto !important;
    border-radius: 10px 10px 0 0;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters {
    display: flex !important;
    flex: 1 1 auto !important;
    flex-direction: column !important;
    justify-content: flex-start !important;
    align-items: stretch !important;
    gap: 10px !important;
    width: 100% !important;
    height: auto !important;
    min-height: 0 !important;
    padding: 12px !important;
    overflow: visible !important;
    position: relative !important;
    z-index: 200 !important;
    border-left: 0 !important;
    border-top: 2px solid rgba(30, 64, 80, .28) !important;
    border-radius: 0 0 10px 10px;
    background: linear-gradient(155deg, #eef3f7 0%, #cbd6df 58%, #aebdca 100%) !important;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.72), inset 0 -2px 4px rgba(30,45,60,.13) !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > div {
    width: 100% !important;
    min-width: 0 !important;
    flex: 0 0 auto !important;
  }

  /* Thi đua dùng cùng bố cục bộ lọc của Chính sách: hai bộ lọc cùng một hàng. */
  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-saoviet-detail-filters {
    flex-direction: row !important;
    align-items: flex-start !important;
    gap: 10px !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-saoviet-detail-filters > div {
    width: 50% !important;
    min-width: 0 !important;
    flex: 0 0 50% !important;
    height: fit-content !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-saoviet-detail-filters {
    box-sizing: border-box !important;
    padding: 12px !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-saoviet-detail-filters::before {
    display: none !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-saoviet-detail-filters [data-nmc-multi-group-menu='1'] {
    width: 100% !important;
    max-height: min(420px, calc(100vh - 220px)) !important;
    overflow-y: auto !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > .nmc-saoviet-detail-filters {
    display: flex !important;
    flex-direction: row !important;
    align-items: flex-start !important;
    gap: 10px !important;
    width: 100% !important;
  }

  [data-nmc-kpi-detail-desktop] > .nmc-desktop-detail-controls > .nmc-desktop-detail-filters > .nmc-saoviet-detail-filters > div {
    width: 50% !important;
    min-width: 0 !important;
    flex: 0 0 50% !important;
    height: fit-content !important;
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

  .nmc-desktop-detail-layout > .policy-detail-table-wrapper,
  .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper,
  .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper {
    grid-column: 2 !important;
    grid-row: 1 !important;
    min-width: 0 !important;
    min-height: 0 !important;
    height: 100% !important;
    max-height: none !important;
    overflow: auto !important;
    overscroll-behavior: contain !important;
    position: relative !important;
    border: 0 !important;
    outline: 0 !important;
    box-shadow: none !important;
    border-radius: 0 !important;
  }

  [data-nmc-kpi-detail-desktop] > .clbsv-detail-table-wrapper {
    height: 100% !important;
    min-height: 0 !important;
    overflow: auto !important;
    overscroll-behavior: contain !important;
  }

  .nmc-desktop-detail-layout > .policy-detail-table-wrapper + .flex-shrink-0,
  .nmc-desktop-detail-layout > .saoviet-detail-table-wrapper + .flex-shrink-0,
  .nmc-desktop-detail-layout > .clbsv-detail-table-wrapper + .flex-shrink-0,
  .nmc-desktop-detail-layout > div:last-child {
    grid-column: 2 !important;
    grid-row: 2 !important;
    min-width: 0 !important;
  }

  [data-nmc-kpi-detail-shell] {
    padding: 0 !important;
    overflow: hidden !important;
    background: transparent !important;
    box-shadow: none !important;
  }

  [data-nmc-kpi-detail-shell] table {
    border-collapse: separate;
    border-spacing: 0;
  }

  [data-nmc-kpi-detail-shell] thead th {
    position: sticky !important;
    top: 0 !important;
    z-index: 40 !important;
    white-space: normal;
    line-height: 1.15;
    vertical-align: middle;
  }

  [data-nmc-kpi-detail-shell] tbody tr:nth-child(even) td { filter: brightness(.985); }
  [data-nmc-kpi-detail-shell] tbody tr:hover td { filter: brightness(.95); }

  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'] {
    z-index: 1000 !important;
    overflow-y: auto !important;
    overscroll-behavior: contain !important;
    background: linear-gradient(155deg, #f1f5f8, #d5e0e7 58%, #c1d0da) !important;
    border: 1px solid #6b8798 !important;
    border-radius: 10px !important;
    box-shadow: 0 14px 32px rgba(8, 25, 43, .34) !important;
    padding: 5px !important;
  }

  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'] > button {
    min-height: 36px !important;
    padding: 7px 10px !important;
    border-bottom: 1px solid rgba(44, 68, 86, .16) !important;
    color: #23384b !important;
    font-size: 13px !important;
  }

  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'] > button:hover,
  [data-nmc-kpi-detail-desktop] [data-nmc-multi-group-menu='1'] > button[aria-pressed='true'] {
    background: rgba(20, 184, 166, .2) !important;
    color: #075b59 !important;
    border-radius: 5px !important;
  }

  .nmc-desktop-detail-layout .policy-month-menu {
    overflow-y: auto !important;
    overscroll-behavior: contain !important;
    pointer-events: auto !important;
    z-index: 1200 !important;
    border: 1px solid #36cbb7 !important;
    border-radius: 10px !important;
    background: linear-gradient(155deg, #f1f5f8, #d5e0e7 58%, #c1d0da) !important;
    box-shadow: 0 14px 32px rgba(8, 25, 43, .34) !important;
    padding: 5px !important;
  }

  .nmc-desktop-detail-layout .policy-month-menu button {
    min-height: 36px !important;
    padding: 7px 10px !important;
    border-bottom: 1px solid rgba(44, 68, 86, .16) !important;
    color: #23384b !important;
    font-size: 13px !important;
  }

  .nmc-desktop-detail-layout .policy-month-menu button:hover,
  .nmc-desktop-detail-layout .policy-month-menu button.is-selected {
    border-radius: 5px !important;
    background: rgba(20, 184, 166, .28) !important;
    color: #075b59 !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    align-items: stretch !important;
    gap: 10px !important;
    width: 100% !important;
    padding: 0 !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative {
    display: block !important;
    width: auto !important;
    min-width: 0 !important;
    flex: 0 0 auto !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative > .policy-month-popup {
    width: 100% !important;
    min-width: 0 !important;
    z-index: 1200 !important;
  }

  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative > .policy-month-popup,
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative > .policy-month-popup > .policy-month-trigger,
  .nmc-desktop-detail-layout .nmc-desktop-detail-filters:has(.policy-month-trigger) > div:last-child > .relative > button {
    width: 100% !important;
    min-width: 0 !important;
    box-sizing: border-box !important;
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

  .nmc-desktop-detail-layout .policy-detail-table-wrapper thead th,
  .nmc-desktop-detail-layout .saoviet-detail-table-wrapper thead th,
  .nmc-desktop-detail-layout .clbsv-detail-table-wrapper thead th {
    position: sticky !important;
    top: 0 !important;
    z-index: 40 !important;
  }

  html[data-kpi-embed='1'],
  html[data-kpi-embed='1'] body,
  html[data-kpi-embed='1'] body > div:first-child,
  html[data-kpi-embed='1'] .nmc-management-skin {
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
    overscroll-behavior: none !important;
  }

  html[data-kpi-embed='1'] .nmc-management-content {
    flex: 1 1 0% !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: hidden !important;
    padding: 8px !important;
    box-sizing: border-box !important;
  }

  html[data-kpi-embed='1'] .kpi-app {
    height: 100% !important;
    min-height: 0 !important;
    max-height: 100% !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] body:has([data-nmc-kpi-detail-shell]) {
    position: fixed !important;
    inset: 0 !important;
    width: 100% !important;
    overflow: hidden !important;
    overscroll-behavior: none !important;
  }

  /* The embedded page itself must be a fixed viewport. The detail table is
     the only descendant allowed to scroll vertically. */
  html[data-kpi-embed='1'] body:has([data-nmc-kpi-detail-shell]) > .kpi-app {
    position: fixed !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    min-height: 0 !important;
    max-height: 100% !important;
    overflow: hidden !important;
    overscroll-behavior: none !important;
  }

  html[data-kpi-embed='1'] .nmc-management-content[data-nmc-linked-program-list='1'] {
    overflow: hidden !important;
    overflow-x: hidden !important;
    overscroll-behavior: none !important;
  }

  html[data-kpi-embed='1'] .nmc-linked-program-grid {
    max-height: calc(100vh - 72px) !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    overscroll-behavior: contain !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] {
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-shell] > div {
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] {
    height: 100% !important;
    min-height: 0 !important;
    overflow: hidden !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .policy-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .saoviet-detail-table-wrapper,
  html[data-kpi-embed='1'] [data-nmc-kpi-detail-desktop] > .clbsv-detail-table-wrapper {
    height: 100% !important;
    min-height: 0 !important;
    max-height: 100% !important;
    overflow-y: auto !important;
    overflow-x: auto !important;
    overscroll-behavior: contain !important;
    scrollbar-gutter: stable !important;
  }

  html[data-kpi-embed='1'] [data-nmc-kpi-detail-mobile] { display: none !important; }
}
/* nmc-kpi-embedded-mobile-scroll-v1
 * KPI tách mở /quan-ly trong iframe toàn màn hình. Ở mobile, main trước đây
 * dùng overflow-hidden nhưng không truyền chiều cao còn lại xuống detail shell,
 * khiến bảng chi tiết bị cắt và không còn vùng nhận thao tác vuốt. Giữ khung
 * iframe cố định, rồi giao quyền cuộn cho detail content/table bên trong.
 */
@media (max-width: 767px) {
  [data-nmc-kpi-detail-mobile] .policy-month-popup {
    position: relative !important;
    flex: 1 1 0% !important;
    min-width: 0 !important;
    z-index: 1200 !important;
  }

  [data-nmc-kpi-detail-mobile] .policy-month-trigger {
    width: 100% !important;
    min-height: 34px !important;
    padding: 6px 8px !important;
    border: 1px solid #6B7280 !important;
    border-radius: 6px !important;
    background: linear-gradient(155deg, #F1F5F8, #D5E0E7 58%, #C1D0DA) !important;
    color: #23384B !important;
    font-size: 10px !important;
    font-weight: 800 !important;
    text-align: left !important;
  }

  [data-nmc-kpi-detail-mobile] .policy-month-menu {
    position: absolute !important;
    top: calc(100% + 4px) !important;
    left: 0 !important;
    right: auto !important;
    width: 100% !important;
    min-width: 0 !important;
    max-height: 45vh !important;
    overflow-y: auto !important;
    z-index: 1300 !important;
    padding: 4px !important;
    border: 1px solid #6B8798 !important;
    border-radius: 8px !important;
    background: linear-gradient(155deg, #F1F5F8, #D5E0E7 58%, #C1D0DA) !important;
    box-shadow: 0 12px 28px rgba(8, 25, 43, .34) !important;
  }

  [data-nmc-kpi-detail-mobile] .policy-month-menu button,
  [data-nmc-kpi-detail-mobile] [data-nmc-multi-group-menu='1'] > button {
    width: 100% !important;
    min-height: 32px !important;
    padding: 6px 8px !important;
    border-bottom: 1px solid rgba(44, 68, 86, .16) !important;
    color: #23384B !important;
    font-size: 10px !important;
    text-align: left !important;
  }

  [data-nmc-kpi-detail-mobile] .policy-month-menu button:hover,
  [data-nmc-kpi-detail-mobile] .policy-month-menu button.is-selected,
  [data-nmc-kpi-detail-mobile] [data-nmc-multi-group-menu='1'] > button:hover,
  [data-nmc-kpi-detail-mobile] [data-nmc-multi-group-menu='1'] > button[aria-pressed='true'] {
    border-radius: 5px !important;
    background: rgba(20, 184, 166, .2) !important;
    color: #075B59 !important;
  }

  [data-nmc-kpi-detail-mobile] [data-nmc-multi-group-menu='1'] {
    position: absolute !important;
    top: calc(100% + 4px) !important;
    left: 0 !important;
    right: auto !important;
    width: 100% !important;
    max-height: 45vh !important;
    overflow-y: auto !important;
    z-index: 1300 !important;
    padding: 4px !important;
    border: 1px solid #6B8798 !important;
    border-radius: 8px !important;
    background: linear-gradient(155deg, #F1F5F8, #D5E0E7 58%, #C1D0DA) !important;
    box-shadow: 0 12px 28px rgba(8, 25, 43, .34) !important;
  }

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
