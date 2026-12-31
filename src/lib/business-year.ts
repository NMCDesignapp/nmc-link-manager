/**
 * Năm nghiệp vụ dùng chung cho client và server.
 *
 * Mỗi năm có bộ khung riêng (Phòng/AD/Ban-Nhóm, TVV, lãnh đạo, kế hoạch,
 * ngưỡng lượt hoạt động...). Năm mặc định luôn là năm hiện tại theo giờ
 * Việt Nam, để server Render (UTC) và trình duyệt không lệch nhau lúc giao thừa.
 */

export const FIRST_DATA_YEAR = 2026
const BUSINESS_TIME_ZONE = 'Asia/Bangkok'

export function getCurrentBusinessYear(now: Date = new Date()): number {
  const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric' }).format(now))
  return Number.isInteger(year) && year >= FIRST_DATA_YEAR ? year : FIRST_DATA_YEAR
}

/** Các năm có thể xem: từ năm đầu tiên tới năm sau năm hiện tại (để chuẩn bị khung). */
export function getDataYearOptions(now: Date = new Date()): number[] {
  const last = getCurrentBusinessYear(now) + 1
  return Array.from({ length: last - FIRST_DATA_YEAR + 1 }, (_, index) => FIRST_DATA_YEAR + index)
}

/** Năm hợp lệ được yêu cầu, hoặc năm hiện tại khi không truyền/không hợp lệ. */
export function resolveDataYear(raw: unknown, now: Date = new Date()): number {
  const year = Number(raw)
  if (!Number.isInteger(year) || year === 0) return getCurrentBusinessYear(now)
  return getDataYearOptions(now).includes(year) ? year : getCurrentBusinessYear(now)
}

/** Đọc ?year= trên URL trình duyệt; mặc định là năm hiện tại. */
export function readYearFromLocation(): number {
  if (typeof window === 'undefined') return getCurrentBusinessYear()
  return resolveDataYear(new URLSearchParams(window.location.search).get('year'))
}

/** Từ 2027 lượt hoạt động thường tính từ 5 triệu; 2026 giữ ngưỡng 3 triệu. */
export function getActivityRoundThreshold(year: number): number {
  return year >= 2027 ? 5_000_000 : 3_000_000
}

/**
 * Khóa Setting theo năm. 2026 dùng khóa gốc (dữ liệu cũ), các năm sau dùng
 * tiền tố `nmc-year-YYYY:` để kế hoạch từng năm không ghi đè lên nhau.
 */
export function yearScopedSettingKey(year: number, key: string): string {
  return year === FIRST_DATA_YEAR ? key : `nmc-year-${year}:${key}`
}
