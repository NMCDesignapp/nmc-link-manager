import { yearScopedSettingKey } from './business-year.ts';

export type PlanMetric = 'afyp' | 'activity';
export function adPlanKey(metric: PlanMetric, code: string, month: number): string {
  return `nmc-kh-${metric === 'activity' ? 'luot-' : ''}ad-${code}-t${String(month).padStart(2, '0')}`;
}
export function groupPlanKey(metric: PlanMetric, code: string): string {
  return `nmc-kh-${metric === 'activity' ? 'luot-' : ''}nhom-${code}`;
}
export function validatePlanChanges(changes: Record<string, string>): void {
  for (const [key, value] of Object.entries(changes)) {
    const number = Number(value);
    if (value.trim() === '' || !Number.isFinite(number) || number < 0) throw new Error('Kế hoạch phải là số không âm hợp lệ.');
    if (key.includes('nmc-kh-luot-') || key.includes('nmc-target-luot-')) {
      if (!Number.isSafeInteger(number)) throw new Error('Kế hoạch lượt HĐ phải là số nguyên không âm.');
    }
    if (key.includes('nmc-kh-ratio-') && number > 100) throw new Error('Tỷ lệ tháng phải từ 0 đến 100%.');
  }
}
export async function persistPlanChanges(changes: Record<string, string>): Promise<void> {
  validatePlanChanges(changes);
  const response = await fetch('/api/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(response.status === 401 ? 'Phiên quản trị đã hết hạn. Đăng nhập lại rồi xác nhận lưu; bản nháp vẫn được giữ.' : result?.error || `Lưu kế hoạch thất bại (HTTP ${response.status}).`);
  }
}
export function annualActivityPlan(settings: Record<string, string>, year: number, codes: string[]): number {
  if (year < 2027) return 0;
  return codes.reduce((total, code) => total + Array.from({ length: 12 }, (_, index) =>
    Number(settings[yearScopedSettingKey(year, adPlanKey('activity', code, index + 1))]) || 0,
  ).reduce((sum, value) => sum + value, 0), 0);
}
