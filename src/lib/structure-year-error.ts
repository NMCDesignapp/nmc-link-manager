/** A legacy single-code index is different from a valid duplicate within a year. */
export function isLegacyStructureYearConflict(error: unknown, codeField: string): boolean {
  const prisma = error as { code?: string; meta?: { target?: unknown } } | null;
  if (prisma?.code !== 'P2002') return false;
  const target = prisma.meta?.target;
  return Array.isArray(target)
    ? target.length === 1 && target[0] === codeField
    : typeof target === 'string' && target.endsWith(`_${codeField}_key`) && !target.includes('_year_');
}
export const STRUCTURE_YEAR_MIGRATION_MESSAGE = 'Database vẫn còn ràng buộc mã chung giữa các năm. Cần áp dụng migration tách năm; không đổi mã hoặc xóa dữ liệu năm 2026 để thử lại.';
