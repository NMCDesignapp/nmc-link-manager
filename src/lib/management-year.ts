/**
 * Năm dữ liệu của module Quản lý/DataHub.
 *
 * Trước 01/01/2027, dữ liệu hiện hành vẫn là năm 2026. Từ đầu năm 2027
 * theo giờ Việt Nam, luồng đồng bộ tự chuyển sang năm 2027.
 */
export const MANAGEMENT_FIRST_YEAR = 2026;
export const MANAGEMENT_NEXT_YEAR = 2027;
export const MANAGEMENT_TIME_ZONE = 'Asia/Bangkok';

export function getManagementYear(now = new Date()): number {
  const year = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: MANAGEMENT_TIME_ZONE,
    year: 'numeric',
  }).format(now));
  return Math.max(MANAGEMENT_FIRST_YEAR, year);
}

export function parseManagementYear(value: string | null | undefined, now = new Date()): number {
  const current = getManagementYear(now);
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < MANAGEMENT_FIRST_YEAR || parsed > current) {
    return current;
  }
  return parsed;
}

export function isManagementYearOpen(year: number, now = new Date()): boolean {
  return year >= MANAGEMENT_FIRST_YEAR && year <= getManagementYear(now);
}
