/**
 * Cấu hình nghiệp vụ dạng cây cho chương trình Thi đua.
 *
 * Đây là lớp giao tiếp của giao diện mới. Các trường conditionType/targetType
 * cũ vẫn được giữ để đọc chương trình hiện có; lớp này không tự tính thưởng.
 */

export type TreeProgramType =
  | 'sales'
  | 'qualified_tvv_count'
  | 'two_phase'
  | 'recruitment'
  | 'top_ranking'
  | 'plan_data'
  | 'reference_contest';

export type TreeTargetType = 'tvv' | 'tvvm' | 'ttn' | 'nhom' | 'nyd';

export type QualifiedTvvSource = 'recruited_by_subject' | 'group_members' | 'reference_contest';
export type QualifiedTvvPopulation = 'all' | 'tvvm' | 'date_range';
export type QualifiedTvvMetric =
  | 'per_contract_ip'
  | 'total_ip'
  | 'per_contract_afyp'
  | 'total_afyp'
  | 'contract_count'
  | 'activity_round'
  | 'activity_round_standard'
  | 'reference_contest';

export interface QualifiedTvvRule {
  type: 'count_qualified_tvv';
  minimumCount: number;
  source: QualifiedTvvSource;
  population: QualifiedTvvPopulation;
  dateFrom: string | null;
  dateTo: string | null;
  metric: QualifiedTvvMetric;
  minimum: number;
  contractCountMinimum: number;
  contractIpMinimum: number;
  contractAfypMinimum: number;
  referenceContestId: string | null;
}

export interface ContestTreeConfig {
  version: 1;
  programType: TreeProgramType;
  targetType: TreeTargetType;
  primaryCondition: string;
  secondaryEnabled: boolean;
  qualifiedTvvRule: QualifiedTvvRule | null;
}

const numberOrZero = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
};

const dateOrNull = (value: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : null;

export function parseContestTreeConfig(value: unknown): ContestTreeConfig | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1) return null;
  const programTypes: TreeProgramType[] = ['sales', 'qualified_tvv_count', 'two_phase', 'recruitment', 'top_ranking', 'plan_data', 'reference_contest'];
  const targetTypes: TreeTargetType[] = ['tvv', 'tvvm', 'ttn', 'nhom', 'nyd'];
  if (!programTypes.includes(raw.programType as TreeProgramType) || !targetTypes.includes(raw.targetType as TreeTargetType)) return null;
  const rawRule = raw.qualifiedTvvRule;
  let qualifiedTvvRule: QualifiedTvvRule | null = null;
  if (rawRule && typeof rawRule === 'object') {
    const rule = rawRule as Record<string, unknown>;
    const metrics: QualifiedTvvMetric[] = ['per_contract_ip', 'total_ip', 'per_contract_afyp', 'total_afyp', 'contract_count', 'activity_round', 'activity_round_standard', 'reference_contest'];
    const sources: QualifiedTvvSource[] = ['recruited_by_subject', 'group_members', 'reference_contest'];
    const populations: QualifiedTvvPopulation[] = ['all', 'tvvm', 'date_range'];
    if (rule.type === 'count_qualified_tvv' && sources.includes(rule.source as QualifiedTvvSource) && populations.includes(rule.population as QualifiedTvvPopulation) && metrics.includes(rule.metric as QualifiedTvvMetric)) {
      qualifiedTvvRule = {
        type: 'count_qualified_tvv',
        minimumCount: Math.max(1, Math.floor(numberOrZero(rule.minimumCount))),
        source: rule.source as QualifiedTvvSource,
        population: rule.population as QualifiedTvvPopulation,
        dateFrom: dateOrNull(rule.dateFrom),
        dateTo: dateOrNull(rule.dateTo),
        metric: rule.metric as QualifiedTvvMetric,
        minimum: numberOrZero(rule.minimum),
        contractCountMinimum: Math.max(1, Math.floor(numberOrZero(rule.contractCountMinimum))) || 1,
        contractIpMinimum: numberOrZero(rule.contractIpMinimum),
        contractAfypMinimum: numberOrZero(rule.contractAfypMinimum),
        referenceContestId: typeof rule.referenceContestId === 'string' && rule.referenceContestId ? rule.referenceContestId : null,
      };
    }
  }
  return {
    version: 1,
    programType: raw.programType as TreeProgramType,
    targetType: raw.targetType as TreeTargetType,
    primaryCondition: typeof raw.primaryCondition === 'string' ? raw.primaryCondition : '',
    secondaryEnabled: raw.secondaryEnabled === true,
    qualifiedTvvRule,
  };
}

export function describeContestTreeConfig(config: ContestTreeConfig): string {
  const target = config.targetType === 'nhom' ? 'Nhóm' : config.targetType === 'nyd' ? 'NTD' : config.targetType === 'ttn' ? 'Trưởng nhóm' : config.targetType === 'tvvm' ? 'TVVm' : 'TVV';
  const rule = config.qualifiedTvvRule;
  if (!config.secondaryEnabled || !rule) return `${target} · điều kiện chính: ${config.primaryCondition || 'chưa chọn'}`;
  const metric: Record<QualifiedTvvMetric, string> = {
    per_contract_ip: 'IP từng hợp đồng', total_ip: 'Tổng IP', per_contract_afyp: 'AFYP từng hợp đồng', total_afyp: 'Tổng AFYP',
    contract_count: 'số lượng hợp đồng', activity_round: 'lượt HĐ', activity_round_standard: 'lượt HĐ chuẩn', reference_contest: 'chương trình tham chiếu',
  };
  return `${target} · ${config.primaryCondition || 'chưa chọn'} · ít nhất ${rule.minimumCount} TVV đạt ${metric[rule.metric]}`;
}
