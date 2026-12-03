import { decodeRegisteredProgram, type RegisteredProgram } from './contest-registered-targets.ts';
import { selectContestSourceRows } from './carryover-contracts.ts';
// nmc-contest-top-eligibility-v1

/**
 * contest-calculator.ts — Shared logic for contest (thi đua) result calculation.
 *
 * Extracted from src/app/thi-dua-chau/page.tsx to avoid duplication.
 * Both the Thi Đua page and the SavedContestInline component in Quản Lý use these
 * pure helpers + types so they always agree on how results are computed.
 */

// ===== Types =====
export interface Contract {
  id: string;
  contractNumber: string;
  agentCode: string;
  agentName: string;
  position: string;
  ban: string;
  nhom: string;
  maNhom: string;
  leaderAgentCode: string;
  recruiterCode: string;
  startDate: string | null;
  effectiveDate: string;
  issueDate: string;
  fyp: number;
  afyp: number;
  pdt10DT: number;
  tinhLuot3tr: number;
  maDaiLyTD: string;
  ngayBatDauLamViec: string | null;
  ad?: string;
  carryoverMonth?: string;
  nguonDuLieu?: string;
}

export interface BonusTier {
  id: string;
  minFYP: number;
  maxFYP: number | null;
  bonusAmount: number;
  bonusType: 'money' | 'gift' | 'percent' | 'percent_total_ip' | 'money_per_round' | 'money_per_tvv' | 'percent_fyc';
  bonusText: string;
  bonusPercent: number;
}

export interface GroupLeader {
  agentCode: string;
  agentName: string;
  position: string;
}

export interface GroupData {
  maNhom: string;
  nhom: string;
  leader: GroupLeader | null;
  totalFYP: number;
  totalAFYP: number;
  contractCount: number;
  activityRounds: number;
  contracts: Contract[];
  memberCount: number;
  /** Mã TVV thuộc phạm vi xét riêng, ví dụ TVV do một TTN tuyển trực tiếp. */
  memberAgentCodes?: string[];
}

export interface NYDData {
  nydCode: string;
  nydName: string;
  nhom: string;
  position: string;
  startDate: string | null;
  recruitCount: number;
  recruitFYP: number;
  ownFYP: number;
  ownActivityRounds: number;
  contracts: Contract[];
}

export interface NYDPhaseOutcome {
  value: number;
  recruitCount: number;
  baseIP: number;
  bonus: number;
  tier: BonusTier | null;
}

export interface StaffMember {
  id: string;
  nhom: string;
  maNhom: string;
  agentCode: string;
  agentName: string;
  position: string;
  startDate: string | null;
}

export interface RecruiterMember {
  id: string;
  nhom: string;
  agentCode: string;
  agentName: string;
  position: string;
  startDate: string | null;
  ngayHieuLuc?: string | null; // Ngày hiệu lực chức vụ gần nhất (mỗi lần thăng/hạ thì ghi đè)
}

// DS TVV (Cấu trúc) — dùng cho filterByEffectiveDate (lookup ngày bắt đầu LV của TVV)
// và cho Top N mode (hiển thị TẤT CẢ TVV tham gia, kể cả k có doanh số)
export interface TVVStructMember {
  id: string;
  agentCode: string;
  agentName: string;
  maBanNhom: string;
  chucVu: string;
  ngayBatDau: string | null; // Ngày bắt đầu làm việc của TVV
  ngayHieuLuc?: string | null; // Ngày hiệu lực chức vụ của chính TVV/TVVm
  maTVVTuyendung?: string;
  note?: string;
  ghiChu?: string;
}

export type RecruitmentSubjectScope = 'ttn' | 'leader' | 'both';
export type RecruitmentActivityMetric = 'total_ip' | 'contract_ip';
export type RecruitmentComparator = 'gte' | 'lte';

export interface RecruitmentContestConfig {
  subjectScope: RecruitmentSubjectScope;
  filterByEffectiveDate: boolean;
  activityEnabled: boolean;
  activityMetric: RecruitmentActivityMetric;
  activityComparator: RecruitmentComparator;
  activityThreshold: number;
  activityBonusAmount: number;
  recruitEffectiveDateFrom?: string | null;
}

export interface RecruitmentContestRow {
  recruiter: RecruiterMember;
  recruits: TVVStructMember[];
  recruitCount: number;
  activityQualifiedCount: number;
  baseBonus: number;
  activityBonus: number;
  totalBonus: number;
  tier: BonusTier | null;
}

export type ConditionType =
  | 'per_contract_ip'
  | 'per_contract_afyp'
  | 'total_ip'
  | 'total_afyp'
  | 'activity_round'
  | 'activity_round_tvvm'
  | 'activity_round_standard'
  | 'activity_round_standard_tvvm'
  | 'activity_round_tvv90'
  | 'tvv_pass_count'
  | 'pass_count_ip_afyp'
  | 'pass_count_contracts'
  | 'pass_count_tvvm_nyd'
  | 'top_n_ip'
  | 'recruitment_count';

export type TargetType = 'tvv' | 'nhom' | 'nyd';
export type RecruitedAgentScope = 'all' | 'tvvm' | 'date_range';

/** Config snapshot extracted from a saved Contest row. */
export interface ContestConfig {
  registeredProgram?: RegisteredProgram | null;
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  issueDate?: string | null;
  issueEndDate?: string | null;
  conditionType: ConditionType;
  targetType: TargetType;
  bonusTiers: BonusTier[];
  posterUrl?: string;
  participants: string[]; // parsed from `participants` JSON
  usePhase2?: boolean;
  phase2StartDate?: string | null;
  phase2EndDate?: string | null;
  bonusTiers2: BonusTier[];
  useSecondaryCondition?: boolean;
  secondaryAFYPMin?: number;
  secondaryIPMin?: number;
  secondaryLuotHDMin?: number;
  secondaryLuotHDCMin?: number;
  secondaryLuotHDFilter?: string;
  secondaryLuotHDCFilter?: string;
  secondaryTotalAFYPMin?: number;
  secondaryTotalIPMin?: number;
  secondaryContractCountMin?: number;
  secondaryContractIPMin?: number;
  secondaryContractAFYPMin?: number;
  tvvmStartYear?: number;
  hideNotAchieved?: boolean;
  includeIndividualNTD?: boolean;
  includeIndividualTN?: boolean;
  luotHDThreshold: number;
  luotHDCTThreshold: number;
  tvv90MaxMonths: number;
  tvv90MinIP: number;
  referenceContestId?: string;
  includeTNInPassCount?: boolean;
  tvvContractCountMin?: number;
  groupLeaderScope?: 'leader' | 'ttn';
  topN?: number;
  topNMinIP?: number;
  topNValueType?: 'ip' | 'afyp' | 'contracts'; // Loại chỉ tiêu xét Top N
  // ${MARKER}: TOP bổ sung; thưởng TOP tách khỏi bonusTiers của điều kiện chính
  useTopRanking?: boolean;
  topRewardAmounts: number[];
  // ${MARKER}: điều kiện đủ riêng trước khi đưa đối tượng vào pool xét TOP
  topEligibilityType?: 'none' | 'per_contract_ip' | 'per_contract_afyp' | 'contract_count' | 'total_ip' | 'total_afyp';
  topEligibilityMin?: number;
  filterByEffectiveDate?: boolean; // true: chỉ tính TVV có ngày LV >= ngày hiệu lực chức vụ gần nhất của NTD recruiter
  recruitedAgentScope?: RecruitedAgentScope; // NTD: toàn bộ TVV / chỉ TVVm (≤12 tháng) / TVV theo khoảng ngày BĐLV do chính NTD tuyển
  recruitedAgentDateFrom?: string | null; // scope date_range: ngày BĐLV từ
  recruitedAgentDateTo?: string | null; // scope date_range: ngày BĐLV đến
  recruitedAgentEffectiveDateFrom?: string | null; // mốc cố định theo ngày hiệu lực chức vụ của TVV/TVVm
}

// ===== Helpers — mode detection =====
export function isActivityRoundMode(ct: ConditionType): boolean {
  return (
    ct === 'activity_round' ||
    ct === 'activity_round_tvvm' ||
    ct === 'activity_round_standard' ||
    ct === 'activity_round_standard_tvvm' ||
    ct === 'activity_round_tvv90'
  );
}
export function isTVVPassCountMode(ct: ConditionType): boolean {
  return ct === 'tvv_pass_count' || ct === 'pass_count_ip_afyp' || ct === 'pass_count_contracts';
}
export function isPerContractMode(ct: ConditionType): boolean {
  return ct === 'per_contract_ip' || ct === 'per_contract_afyp';
}
export function isTotalMode(ct: ConditionType): boolean {
  return ct === 'total_ip' || ct === 'total_afyp';
}
export function isTVVmMode(ct: ConditionType): boolean {
  return ct === 'activity_round_tvvm' || ct === 'activity_round_standard_tvvm';
}
export function isStandardMode(ct: ConditionType): boolean {
  return ct === 'activity_round_standard' || ct === 'activity_round_standard_tvvm';
}
export function isTopNMode(ct: ConditionType): boolean {
  return ct === 'top_n_ip';
}

export function isRecruitmentMode(ct: ConditionType): boolean {
  return ct === 'recruitment_count';
}

function dateOnlyTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function computeRecruitmentContestRows(args: {
  startDate: string;
  endDate: string;
  recruiters: RecruiterMember[];
  tvvStructList: TVVStructMember[];
  contracts: Contract[];
  bonusTiers: BonusTier[];
  selectedRecruiterCodes?: string[];
  config: RecruitmentContestConfig;
}): RecruitmentContestRow[] {
  const { startDate, endDate, recruiters, tvvStructList, contracts, bonusTiers, config } = args;
  const from = dateOnlyTime(startDate);
  const to = dateOnlyTime(endDate);
  if (from === null || to === null) return [];
  const selected = new Set((args.selectedRecruiterCodes || []).map(normalizeAgentCode).filter(Boolean));
  const isTtn = (position: string) => /TTN|TIEN TRUONG NHOM/u.test(
    String(position || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(),
  );
  const eligibleRecruiters = recruiters.filter((person) => {
    const code = normalizeAgentCode(person.agentCode);
    if (!code || (selected.size > 0 && !selected.has(code))) return false;
    const ttn = isTtn(person.position);
    return config.subjectScope === 'both' || (config.subjectScope === 'ttn' ? ttn : !ttn);
  });
  const contractsByAgent = new Map<string, Contract[]>();
  for (const contract of contracts) {
    const code = normalizeAgentCode(contract.agentCode);
    if (!code) continue;
    const list = contractsByAgent.get(code) || [];
    list.push(contract);
    contractsByAgent.set(code, list);
  }
  const sortedTiers = [...bonusTiers].sort((a, b) => a.minFYP - b.minFYP);
  return eligibleRecruiters.map((recruiter) => {
    const recruiterCode = normalizeAgentCode(recruiter.agentCode);
    const effectiveFrom = config.filterByEffectiveDate ? dateOnlyTime(recruiter.ngayHieuLuc) : null;
    const recruits = tvvStructList.filter((member) => {
      if (normalizeAgentCode(member.maTVVTuyendung) !== recruiterCode) return false;
      if (String(member.ghiChu || '').trim().toLowerCase() === 'x') return false;
      const joinedAt = dateOnlyTime(member.ngayBatDau);
      if (joinedAt === null || joinedAt < from || joinedAt > to) return false;
      const fixedEffectiveFrom = dateOnlyTime(config.recruitEffectiveDateFrom);
      if (fixedEffectiveFrom !== null) {
        const memberEffectiveDate = dateOnlyTime(member.ngayHieuLuc);
        if (memberEffectiveDate === null || memberEffectiveDate < fixedEffectiveFrom) return false;
      }
      return effectiveFrom === null || joinedAt >= effectiveFrom;
    });
    const activityQualifiedCount = config.activityEnabled
      ? recruits.filter((member) => {
          const rows = contractsByAgent.get(normalizeAgentCode(member.agentCode)) || [];
          const value = config.activityMetric === 'total_ip'
            ? rows.reduce((sum, contract) => sum + Number(contract.pdt10DT || 0), 0)
            : Math.max(0, ...rows.map(contract => Number(contract.pdt10DT || 0)));
          return config.activityComparator === 'lte'
            ? value <= config.activityThreshold
            : value >= config.activityThreshold;
        }).length
      : 0;
    const tier = [...sortedTiers].reverse().find(item => (
      recruits.length >= item.minFYP && (item.maxFYP == null || recruits.length <= item.maxFYP)
    )) || null;
    const baseBonus = tier
      ? tier.bonusType === 'money_per_tvv'
        ? tier.bonusAmount * recruits.length
        : tier.bonusAmount
      : 0;
    const activityBonus = activityQualifiedCount * Math.max(0, config.activityBonusAmount || 0);
    return {
      recruiter,
      recruits,
      recruitCount: recruits.length,
      activityQualifiedCount,
      baseBonus,
      activityBonus,
      totalBonus: baseBonus + activityBonus,
      tier,
    };
  }).sort((a, b) => b.recruitCount - a.recruitCount || a.recruiter.agentName.localeCompare(b.recruiter.agentName, 'vi'));
}

/** Nhãn chỉ tiêu dùng chung cho bảng kết quả và file Excel. */
export function getContestMetricLabel(
  conditionType: ConditionType,
  topNValueType: 'ip' | 'afyp' | 'contracts' = 'ip',
  targetType: TargetType = 'tvv'
): string {
  if (targetType !== 'tvv' && isPerContractMode(conditionType)) {
    return conditionType === 'per_contract_afyp' ? 'Tổng AFYP' : 'Tổng IP';
  }
  if (conditionType === 'top_n_ip') {
    return topNValueType === 'afyp' ? 'Tổng AFYP' : topNValueType === 'contracts' ? 'Số lượng HĐ' : 'Tổng IP';
  }
  return getConditionLabel(conditionType);
}

// ===== Helpers — entity eligibility =====
export function isTVVm(startDate: string | null, maxMonths: number = 12): boolean {
  if (!startDate) return false;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return false;
  const now = new Date();
  if (start.getTime() > now.getTime()) return false;
  const diffMonths =
    (now.getFullYear() - start.getFullYear()) * 12 +
    (now.getMonth() - start.getMonth());
  return diffMonths >= 0 && diffMonths <= maxMonths;
}

const normalizeAgentCode = (value: string | null | undefined) =>
  String(value || '').trim().toUpperCase();

/** Ngày BĐLV chuẩn luôn lấy từ DS TVV Cấu trúc, không suy ra từ dòng hợp đồng. */
export function buildStructureStartDateMap(
  tvvStructList: ReadonlyArray<Pick<TVVStructMember, 'agentCode' | 'ngayBatDau'>> = []
): Map<string, string | null> {
  const map = new Map<string, string | null>();
  for (const member of tvvStructList) {
    const key = normalizeAgentCode(member.agentCode);
    if (key && !map.has(key)) map.set(key, member.ngayBatDau || null);
  }
  return map;
}

/**
 * Tập hợp đồng của TVV do đúng một NTD tuyển. Khi chọn TVVm, ngày bắt đầu
 * làm việc chỉ lấy từ Cấu trúc để Trang Thi đua và bảng chương trình đã lưu
 * không tự suy diễn từ dữ liệu hợp đồng theo hai cách khác nhau.
 */
export function scopeDateRangeOf(config: Pick<ContestConfig, 'recruitedAgentScope' | 'recruitedAgentDateFrom' | 'recruitedAgentDateTo'>): { from: string | null; to: string | null } | undefined {
  if ((config.recruitedAgentScope ?? 'all') !== 'date_range') return undefined;
  return { from: config.recruitedAgentDateFrom ?? null, to: config.recruitedAgentDateTo ?? null };
}

export function filterRecruitedContractsByScope(
  contracts: Contract[],
  nydCode: string,
  scope: RecruitedAgentScope = 'all',
  structureStartDates?: ReadonlyMap<string, string | null>,
  dateRange?: { from: string | null; to: string | null }
): Contract[] {
  const normalizedNYDCode = normalizeAgentCode(nydCode);
  return contracts.filter((contract) => {
    if (
      normalizeAgentCode(contract.maDaiLyTD) !== normalizedNYDCode ||
      normalizeAgentCode(contract.agentCode) === normalizedNYDCode
    ) return false;
    if (scope === 'date_range') {
      // TVV do NTD tuyển có ngày BĐLV trong khoảng (từ → đến); không rõ ngày BĐLV thì loại
      const joinedAt = dateOnlyTime(structureStartDates?.get(normalizeAgentCode(contract.agentCode)) || null);
      if (joinedAt === null) return false;
      const from = dateOnlyTime(dateRange?.from ?? null);
      const to = dateOnlyTime(dateRange?.to ?? null);
      if (from !== null && joinedAt < from) return false;
      if (to !== null && joinedAt > to) return false;
      return true;
    }
    if (scope !== 'tvvm') return true;
    const startDate = structureStartDates?.get(normalizeAgentCode(contract.agentCode)) || null;
    return isTVVm(startDate);
  });
}

/** One source of truth for NTD/TTN contributions, including exports and totals. */
export function getNYDContributingContracts(
  contracts: Contract[], nydCode: string, includeIndividualNTD = false,
  scope: RecruitedAgentScope = 'all', structureStartDates?: ReadonlyMap<string, string | null>,
  dateRange?: { from: string | null; to: string | null }
): Contract[] {
  const recruited = filterRecruitedContractsByScope(contracts, nydCode, scope, structureStartDates, dateRange);
  const own = includeIndividualNTD
    ? contracts.filter(row => normalizeAgentCode(row.agentCode) === normalizeAgentCode(nydCode))
    : [];
  return [...recruited, ...own];
}

export function filterNYDDisplayContracts(
  contracts: Contract[], config: Pick<ContestConfig, 'participants' | 'includeIndividualNTD' | 'recruitedAgentScope' | 'recruitedAgentEffectiveDateFrom' | 'recruitedAgentDateFrom' | 'recruitedAgentDateTo'>,
  recruiters: RecruiterMember[], structure: ReadonlyArray<Pick<TVVStructMember, 'agentCode' | 'ngayBatDau' | 'ngayHieuLuc'>> = []
): Contract[] {
  const selected = recruiters.filter(person => !norm(person.nhom || '').toLowerCase().includes('dso')
    && (!config.participants.length || config.participants.some(value => normalizeAgentCode(value) === normalizeAgentCode(person.agentCode) || norm(value) === norm(person.agentName))));
  const starts = buildStructureStartDateMap(structure);
  const fixedEffectiveFrom = dateOnlyTime(config.recruitedAgentEffectiveDateFrom);
  const effectiveDates = new Map(structure.map(member => [normalizeAgentCode(member.agentCode), dateOnlyTime(member.ngayHieuLuc)]));
  const dateFilteredContracts = fixedEffectiveFrom === null ? contracts : contracts.filter(contract => {
    // Chỉ lọc người được tuyển; kết quả cá nhân của NTD (nếu bật) không chịu mốc này.
    if (!contract.maDaiLyTD || normalizeAgentCode(contract.agentCode) === normalizeAgentCode(contract.maDaiLyTD)) return true;
    const effectiveDate = effectiveDates.get(normalizeAgentCode(contract.agentCode));
    return effectiveDate !== null && effectiveDate !== undefined && effectiveDate >= fixedEffectiveFrom;
  });
  const included = new Set(selected.flatMap(person => getNYDContributingContracts(dateFilteredContracts, person.agentCode,
    config.includeIndividualNTD ?? false, config.recruitedAgentScope, starts, scopeDateRangeOf(config))));
  return dateFilteredContracts.filter(row => included.has(row));
}

export function isTVV90Agent(
  contracts: Contract[],
  agentCode: string,
  maxMonths: number = 3,
  _minIP?: number,
  structureStartDate?: string | null
): boolean {
  const agentContract = contracts.find((c) => c.agentCode === agentCode);
  const startDate = structureStartDate || agentContract?.ngayBatDauLamViec || agentContract?.startDate;
  if (!startDate) return false;
  return isTVVm(startDate, maxMonths);
}

/**
 * Một dòng hợp đồng thực sự tạo lượt theo đúng cùng quy tắc dùng để tính tổng.
 * Điều kiện từng HĐ vẫn xét cột TÍNH LƯỢT; khử trùng mã TVV ở bộ lọc bên dưới.
 */
export function isQualifyingActivityContract(
  contract: Contract,
  contracts: Contract[],
  luotThreshold: number,
  conditionType: ConditionType,
  tvv90MaxMonths?: number,
  tvv90MinIP?: number,
  structureStartDates?: ReadonlyMap<string, string | null>
): boolean {
  if (!isActivityRoundMode(conditionType)) return false;

  const structureStartDate = structureStartDates?.get(
    normalizeAgentCode(contract.agentCode)
  );
  if (isTVVmMode(conditionType)) {
    const startDate = structureStartDates
      ? structureStartDate || null
      : contract.ngayBatDauLamViec || contract.startDate;
    if (!isTVVm(startDate)) return false;
  }
  if (conditionType === 'activity_round_tvv90') {
    if (!isTVV90Agent(
      contracts,
      contract.agentCode,
      tvv90MaxMonths,
      tvv90MinIP,
      structureStartDate
    )) return false;
  }

  // Không cộng IP/AFYP: so trực tiếp với cột TÍNH LƯỢT 3tr đã xử lý sẵn.
  return contract.tinhLuot3tr >= luotThreshold;
}

export function filterQualifyingActivityContracts(
  contracts: Contract[],
  luotThreshold: number,
  conditionType: ConditionType,
  tvv90MaxMonths?: number,
  tvv90MinIP?: number,
  structureStartDates?: ReadonlyMap<string, string | null>
): Contract[] {
  const seen = new Set<string>();
  // A program can span source months. Assign a TVV's one round to its earliest
  // qualifying HĐ so splitting phases or appending carryovers cannot count twice.
  const representatives = [...contracts].sort((a, b) => {
    const time = (value: string) => { const t = Date.parse(value); return Number.isFinite(t) ? t : Infinity; };
    return time(a.effectiveDate) - time(b.effectiveDate)
      || time(a.issueDate) - time(b.issueDate)
      || (a.contractNumber || a.id || '').localeCompare(b.contractNumber || b.id || '');
  }).filter(contract => {
    const code = normalizeAgentCode(contract.agentCode);
    if (!code || seen.has(code) || !isQualifyingActivityContract(contract, contracts, luotThreshold,
      conditionType, tvv90MaxMonths, tvv90MinIP, structureStartDates)) return false;
    seen.add(code);
    return true;
  });
  const selected = new Set(representatives);
  return contracts.filter(contract => selected.has(contract));
}

/** One qualifying round per normalized TVV code in the complete contest period. */
export function calculateLuot(
  contracts: Contract[],
  luotThreshold: number,
  conditionType: ConditionType,
  tvv90MaxMonths?: number,
  tvv90MinIP?: number,
  structureStartDates?: ReadonlyMap<string, string | null>,
  periodContracts: Contract[] = contracts
): number {
  const included = new Set(contracts);
  return filterQualifyingActivityContracts(
    periodContracts,
    luotThreshold,
    conditionType,
    tvv90MaxMonths,
    tvv90MinIP,
    structureStartDates
  ).filter(contract => included.has(contract)).length;
}

export interface SecondaryConditionOptions {
  useSecondaryCondition?: boolean;
  secondaryTotalAFYPMin?: number;
  secondaryTotalIPMin?: number;
  secondaryContractCountMin?: number;
  secondaryContractIPMin?: number;
  secondaryContractAFYPMin?: number;
  secondaryLuotHDMin?: number;
  secondaryLuotHDCMin?: number;
  secondaryLuotHDFilter?: string;
  secondaryLuotHDCFilter?: string;
  luotHDThreshold?: number;
  luotHDCTThreshold?: number;
}

export interface SecondaryConditionResult {
  passed: boolean;
  totalAFYP: number;
  totalIP: number;
  luotHD: number;
  luotHDC: number;
  qualifyingContractCount: number;
}

/**
 * Kiểm tra tất cả chỉ tiêu bổ sung trên cùng một đơn vị đối tượng.
 * Caller chịu trách nhiệm truyền đúng tập HĐ của TVV, Nhóm hoặc NTD đang xét.
 *
 * Tổng IP/AFYP luôn cộng toàn bộ HĐ trong tập đó. Bộ lọc TVVm chỉ áp
 * cho chỉ tiêu lượt; vì vậy TVVm có IP dưới ngưỡng HĐC vẫn được cộng
 * vào Tổng IP nhưng không tạo lượt HĐC.
 */
export function evaluateSecondaryConditions(
  contracts: Contract[],
  options: SecondaryConditionOptions,
  tvvStructList: TVVStructMember[] = []
): SecondaryConditionResult {
  const totalAFYP = contracts.reduce((sum, contract) => sum + contract.afyp, 0);
  const totalIP = contracts.reduce((sum, contract) => sum + contract.pdt10DT, 0);
  // Một số hợp đồng có thể xuất hiện nhiều dòng nhập; chỉ đếm 1 lần theo số HĐ.
  const qualifyingContractKeys = new Set<string>();
  const contractIPMin = Math.max(0, Number(options.secondaryContractIPMin) || 0);
  const contractAFYPMin = Math.max(0, Number(options.secondaryContractAFYPMin) || 0);
  contracts.forEach((contract, index) => {
    if (contract.pdt10DT < contractIPMin || contract.afyp < contractAFYPMin) return;
    const number = (contract.contractNumber || '').trim().toUpperCase();
    qualifyingContractKeys.add(number ? `number:${number}` : `row:${contract.id || index}`);
  });
  const qualifyingContractCount = qualifyingContractKeys.size;
  const structureStartDates = buildStructureStartDateMap(tvvStructList);

  const luotHDMode: ConditionType = options.secondaryLuotHDFilter === 'tvvm'
    ? 'activity_round_tvvm'
    : 'activity_round';
  const luotHDCMode: ConditionType = options.secondaryLuotHDCFilter === 'tvvm'
    ? 'activity_round_standard_tvvm'
    : 'activity_round_standard';
  const luotHD = calculateLuot(
    contracts,
    options.luotHDThreshold ?? 3_000_000,
    luotHDMode,
    undefined,
    undefined,
    structureStartDates
  );
  const luotHDC = calculateLuot(
    contracts,
    options.luotHDCTThreshold ?? 12_000_000,
    luotHDCMode,
    undefined,
    undefined,
    structureStartDates
  );

  if (!options.useSecondaryCondition) {
    return { passed: true, totalAFYP, totalIP, luotHD, luotHDC, qualifyingContractCount };
  }

  const passed =
    totalAFYP >= (options.secondaryTotalAFYPMin ?? 0) &&
    totalIP >= (options.secondaryTotalIPMin ?? 0) &&
    luotHD >= (options.secondaryLuotHDMin ?? 0) &&
    luotHDC >= (options.secondaryLuotHDCMin ?? 0) &&
    qualifyingContractCount >= (options.secondaryContractCountMin ?? 0);

  return { passed, totalAFYP, totalIP, luotHD, luotHDC, qualifyingContractCount };
}

export type ContestConditionUnit = 'money' | 'contract' | 'round';

const contestConditionDecimalFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const contestConditionIntegerFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** Build stable day boundaries for date inputs, independent of the device timezone. */
export function getContestDateBoundary(value: string, endOfDay = false): Date {
  const trimmed = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  const parsed = new Date(trimmed);
  if (endOfDay && !Number.isNaN(parsed.getTime())) parsed.setUTCHours(23, 59, 59, 999);
  return parsed;
}

/**
 * Compact, Vietnamese-friendly values used by contest result condition columns.
 * Headers stay explicit (triệu/tỷ), while row values remain short enough for
 * image export and small result popups.
 */
export function formatContestConditionValue(value: number, unit: ContestConditionUnit = 'money'): string {
  const safeValue = Math.max(0, Number(value) || 0);
  if (unit === 'contract') return `${Math.ceil(safeValue)} HĐ`;
  if (unit === 'round') return `${Math.ceil(safeValue)} lượt`;
  if (safeValue >= 1_000_000_000) return `${contestConditionDecimalFormatter.format(safeValue / 1_000_000_000)} tỷ`;
  if (safeValue >= 1_000_000) return `${contestConditionDecimalFormatter.format(safeValue / 1_000_000)} triệu`;
  if (safeValue >= 1_000) return `${contestConditionIntegerFormatter.format(safeValue / 1_000)} nghìn`;
  return `${contestConditionIntegerFormatter.format(safeValue)} đ`;
}

export function formatContestConditionProgress(
  actual: number,
  target: number,
  unit: ContestConditionUnit = 'money',
): string {
  const safeActual = Math.max(0, Number(actual) || 0);
  const safeTarget = Math.max(0, Number(target) || 0);
  const deficit = Math.max(0, safeTarget - safeActual);
  if (deficit <= 0) return formatContestConditionValue(safeActual, unit);
  if (unit === 'money') return `- ${formatContestConditionValue(deficit, unit)}`;
  const label = unit === 'contract' ? 'HĐ' : 'lượt';
  return `- ${String(Math.ceil(deficit)).padStart(2, '0')} ${label}`;
}

export function formatSecondaryConditionDeficit(
  result: SecondaryConditionResult,
  options: SecondaryConditionOptions,
): string {
  const deficits: string[] = [];
  const afypDeficit = Math.max(0, (options.secondaryTotalAFYPMin ?? 0) - result.totalAFYP);
  const ipDeficit = Math.max(0, (options.secondaryTotalIPMin ?? 0) - result.totalIP);
  const contractDeficit = Math.max(0, (options.secondaryContractCountMin ?? 0) - result.qualifyingContractCount);
  const luotHDDeficit = Math.max(0, (options.secondaryLuotHDMin ?? 0) - result.luotHD);
  const luotHDCDeficit = Math.max(0, (options.secondaryLuotHDCMin ?? 0) - result.luotHDC);
  if (afypDeficit > 0) deficits.push(`- ${formatContestConditionValue(afypDeficit)} AFYP`);
  if (ipDeficit > 0) deficits.push(`- ${formatContestConditionValue(ipDeficit)} IP`);
  if (contractDeficit > 0) deficits.push(`- ${String(Math.ceil(contractDeficit)).padStart(2, '0')} HĐ`);
  if (luotHDDeficit > 0) deficits.push(`- ${String(Math.ceil(luotHDDeficit)).padStart(2, '0')} lượt HĐ`);
  if (luotHDCDeficit > 0) deficits.push(`- ${String(Math.ceil(luotHDCDeficit)).padStart(2, '0')} lượt HĐC`);
  return deficits.join(' · ');
}

// ===== Unicode normalize (NFC vs NFD Vietnamese) =====
export function norm(s: string): string {
  return s.normalize('NFC');
}

function isPAGroup(nhom?: string | null, maNhom?: string | null): boolean {
  const values = [nhom, maNhom]
    .map(value => norm(value || '').toUpperCase().trim())
    .filter(Boolean);
  return values.some(value =>
    value === 'U104101014' ||
    /(^|[\s._\/-])PA(?:$|[\s._\/-]|\d)/.test(value)
  );
}

// ===== Bonus computation =====
export function computeBonusFromTier(
  tier: BonusTier,
  ipBase: number,
  rounds?: number,
  totalIPBase = ipBase
): number {
  if (tier.bonusType === 'percent') return (tier.bonusPercent / 100) * ipBase;
  if (tier.bonusType === 'percent_total_ip') return (tier.bonusPercent / 100) * totalIPBase;
  if (tier.bonusType === 'percent_fyc')
    return (tier.bonusPercent / 100) * (ipBase * 0.25);
  if (tier.bonusType === 'money_per_round')
    return tier.bonusAmount * (rounds || 0);
  if (tier.bonusType === 'money_per_tvv')
    return tier.bonusAmount * (rounds || 0);
  return tier.bonusAmount;
}

/**
 * Reward bases are always derived from IP columns. Qualification may use AFYP,
 * IP, rounds, or counts, but it must never be reused as the percentage base.
 */
export function sumContractIP(
  contracts: ReadonlyArray<Pick<Contract, 'pdt10DT'>>
): number {
  return contracts.reduce((sum, contract) => sum + (contract.pdt10DT || 0), 0);
}

export function computeBonusFromContracts(
  tier: BonusTier,
  rewardContracts: ReadonlyArray<Pick<Contract, 'pdt10DT'>>,
  rounds?: number,
  totalIPContracts: ReadonlyArray<Pick<Contract, 'pdt10DT'>> = rewardContracts
): number {
  return computeBonusFromTier(
    tier,
    sumContractIP(rewardContracts),
    rounds,
    sumContractIP(totalIPContracts)
  );
}

/** Inclusive milestone range used by every contest calculation surface. */
export function matchesBonusTier(
  value: number,
  tier: Pick<BonusTier, 'minFYP' | 'maxFYP'>
): boolean {
  return value >= tier.minFYP && (tier.maxFYP == null || value <= tier.maxFYP);
}

export function calculateBonusWithTiers(
  fyp: number,
  tiers: BonusTier[]
): { tier: BonusTier | null; tierIndex: number } {
  const sorted = [...tiers].sort((a, b) => a.minFYP - b.minFYP);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tier = sorted[i];
    if (matchesBonusTier(fyp, tier)) return { tier, tierIndex: i };
  }
  return { tier: null, tierIndex: -1 };
}

export function getBonusAmountWithTiers(
  fyp: number,
  tiers: BonusTier[],
  rounds?: number
): number {
  const { tier } = calculateBonusWithTiers(fyp, tiers);
  if (!tier) return 0;
  return computeBonusFromTier(tier, fyp, rounds);
}

export function getRemainingToNextTier(
  fyp: number,
  tiers: BonusTier[]
): number | null {
  const sorted = [...tiers].sort((a, b) => a.minFYP - b.minFYP);
  for (const tier of sorted) {
    if (tier.minFYP > fyp) return tier.minFYP - fyp;
  }
  return null;
}

export function calculateActivityRoundBonusWithTiers(
  activityRounds: number,
  tiers: BonusTier[]
): { tier: BonusTier | null; tierIndex: number } {
  const sorted = [...tiers].sort((a, b) => a.minFYP - b.minFYP);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tier = sorted[i];
    if (matchesBonusTier(activityRounds, tier)) return { tier, tierIndex: i };
  }
  return { tier: null, tierIndex: -1 };
}

/**
 * Kết quả một giai đoạn của NTD. Với chỉ tiêu lượt, mức đạt dựa trên số lượt
 * nhưng thưởng phần trăm luôn dựa trên toàn bộ IP của TVV do NTD tuyển (và IP
 * cá nhân NTD khi được bật), giống cách tính của TVV/Nhóm.
 */
export function calculateNYDPhaseOutcome(
  contracts: Contract[],
  nydCode: string,
  tiers: BonusTier[],
  conditionType: ConditionType,
  includeIndividualNTD: boolean,
  luotThreshold: number,
  tvv90MaxMonths?: number,
  tvv90MinIP?: number,
  structureStartDates?: ReadonlyMap<string, string | null>,
  recruitedAgentScope: RecruitedAgentScope = 'all',
  periodContracts: Contract[] = contracts,
  dateRange?: { from: string | null; to: string | null }
): NYDPhaseOutcome {
  const recruitedContracts = filterRecruitedContractsByScope(contracts, nydCode, recruitedAgentScope, structureStartDates, dateRange);
  const relevantContracts = getNYDContributingContracts(contracts, nydCode, includeIndividualNTD, recruitedAgentScope, structureStartDates, dateRange);
  const baseIP = relevantContracts.reduce((sum, contract) => sum + contract.pdt10DT, 0);

  if (isActivityRoundMode(conditionType)) {
    const value = calculateLuot(
      relevantContracts,
      luotThreshold,
      conditionType,
      tvv90MaxMonths,
      tvv90MinIP,
      structureStartDates,
      getNYDContributingContracts(periodContracts, nydCode, includeIndividualNTD, recruitedAgentScope, structureStartDates, dateRange)
    );
    const { tier } = calculateActivityRoundBonusWithTiers(value, tiers);
    return {
      value,
      recruitCount: value,
      baseIP,
      bonus: tier ? computeBonusFromTier(tier, baseIP, value) : 0,
      tier,
    };
  }

  const useAFYP = conditionType === 'total_afyp' || conditionType === 'per_contract_afyp';
  const metricOf = (contract: Contract): number => useAFYP ? contract.afyp : contract.pdt10DT;
  const value = relevantContracts.reduce((sum, contract) => sum + metricOf(contract), 0);
  const recruitedByAgent = new Map<string, number>();
  for (const contract of recruitedContracts) {
    const agentCode = normalizeAgentCode(contract.agentCode);
    recruitedByAgent.set(
      agentCode,
      (recruitedByAgent.get(agentCode) || 0) + metricOf(contract)
    );
  }
  const recruitCount = [...recruitedByAgent.values()]
    .filter(agentValue => agentValue >= luotThreshold)
    .length;
  const { tier } = calculateBonusWithTiers(value, tiers);
  return {
    value,
    recruitCount,
    baseIP,
    bonus: tier ? computeBonusFromTier(tier, baseIP, recruitCount) : 0,
    tier,
  };
}

export function hasPercentBonus(tiers: BonusTier[]): boolean {
  return tiers.some(
    (t) => t.bonusType === 'percent' || t.bonusType === 'percent_total_ip' || t.bonusType === 'percent_fyc'
  );
}

/**
 * AFYP/HĐ is the qualification metric, while all percentage reward variants
 * use IP (directly, as total IP, or through FYC). Result and export surfaces
 * use this helper to show both AFYP and IP and avoid hiding the reward base.
 */
export function usesPerContractIPPercentReward(
  conditionType: ConditionType,
  tiers: BonusTier[],
  phase2Tiers: BonusTier[] = [],
): boolean {
  return conditionType === 'per_contract_afyp'
    && [...tiers, ...phase2Tiers].some((tier) => (
      tier.bonusType === 'percent'
      || tier.bonusType === 'percent_total_ip'
      || tier.bonusType === 'percent_fyc'
    ));
}

// ===== Formatters =====
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount);
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
}

export function formatBonusAmount(
  tier: BonusTier,
  ipBase?: number,
  rounds?: number,
  totalIPBase?: number
): string {
  if (tier.bonusType === 'gift' && tier.bonusText) return tier.bonusText;
  const amount = computeBonusFromTier(tier, ipBase || 0, rounds, totalIPBase ?? ipBase ?? 0);
  return formatCurrency(amount);
}

export function formatBonusAmountFromContracts(
  tier: BonusTier,
  rewardContracts: ReadonlyArray<Pick<Contract, 'pdt10DT'>>,
  rounds?: number,
  totalIPContracts: ReadonlyArray<Pick<Contract, 'pdt10DT'>> = rewardContracts
): string {
  if (tier.bonusType === 'gift' && tier.bonusText) return tier.bonusText;
  return formatCurrency(computeBonusFromContracts(tier, rewardContracts, rounds, totalIPContracts));
}

export function formatRate(tier: BonusTier): string {
  if (tier.bonusType === 'percent') return `${tier.bonusPercent}%`;
  if (tier.bonusType === 'percent_total_ip') return `${tier.bonusPercent}%`;
  if (tier.bonusType === 'percent_fyc') return `${tier.bonusPercent}%`;
  return '';
}

// nmc-contest-combined-top-ranking-v1
// Additive TOP ranking is implemented in contest-combined-top-ranking.ts so the
// live page, saved-result view and Excel export can share exactly one rule set.

// ===== Labels =====
export function getConditionLabel(ct: ConditionType): string {
  switch (ct) {
    case 'per_contract_ip': return 'IP/HĐ';
    case 'per_contract_afyp': return 'AFYP/HĐ';
    case 'total_ip': return 'Tổng IP';
    case 'total_afyp': return 'Tổng AFYP';
    case 'activity_round': return 'Lượt HĐ';
    case 'activity_round_tvvm': return 'Lượt TVVm HĐ';
    case 'activity_round_standard': return 'Lượt HĐ Chuẩn';
    case 'activity_round_standard_tvvm': return 'Lượt TVVm HĐC';
    case 'activity_round_tvv90': return 'Lượt TVV90';
    case 'tvv_pass_count': return 'TVV đạt CTĐK';
    case 'pass_count_contracts': return 'Đếm TVV đủ số HĐ';
    case 'pass_count_ip_afyp': return 'Đếm TVV đạt IP+AFYP';
    case 'pass_count_tvvm_nyd': return 'Đếm TVVm đạt IP (NTD/TTN)';
    case 'top_n_ip': return 'Xét Top N IP';
    case 'recruitment_count': return 'Tuyển dụng TVVm';
  }
}

export function getIndividualMetricLabel(ct: ConditionType): string {
  if (isActivityRoundMode(ct)) return `${getConditionLabel(ct)} cá nhân`;
  if (ct === 'total_afyp' || ct === 'per_contract_afyp') return 'AFYP cá nhân';
  return 'IP cá nhân';
}

export function getTargetLabel(tt: TargetType): string {
  switch (tt) {
    case 'tvv': return 'TVV';
    case 'nhom': return 'Nhóm';
    case 'nyd': return 'NTD';
  }
}

// ===== Config parsing =====
/** Parse a raw SavedContest row (from /api/contests) into a ContestConfig object. */
export function parseContestConfig(raw: any): ContestConfig {
  let bonusTiers: BonusTier[] = [];
  try {
    const parsed = JSON.parse(raw.bonusTiers || '[]');
    if (Array.isArray(parsed)) bonusTiers = parsed;
  } catch { /* ignore */ }

  let bonusTiers2: BonusTier[] = [];
  try {
    const parsed = JSON.parse(raw.bonusTiers2 || '[]');
    if (Array.isArray(parsed)) bonusTiers2 = parsed;
  } catch { /* ignore */ }

  let topRewardAmounts: number[] = [];
  let topEligibilityType: 'none' | 'per_contract_ip' | 'per_contract_afyp' | 'contract_count' | 'total_ip' | 'total_afyp' = 'none';
  let topEligibilityMin = 0;
  try {
    const parsed = JSON.parse(raw.topRewardAmounts || '[]');
    if (Array.isArray(parsed)) {
      // Dữ liệu cũ: chỉ có mảng thưởng TOP, không có điều kiện đủ.
      topRewardAmounts = parsed.map((value: unknown) => Math.max(0, Number(value) || 0));
    } else if (parsed && typeof parsed === 'object') {
      const rewards = Array.isArray(parsed.rewards) ? parsed.rewards : [];
      topRewardAmounts = rewards.map((value: unknown) => Math.max(0, Number(value) || 0));
      const rawType = parsed.eligibilityType;
      if (rawType === 'per_contract_ip' || rawType === 'per_contract_afyp' || rawType === 'contract_count' || rawType === 'total_ip' || rawType === 'total_afyp') {
        topEligibilityType = rawType;
      }
      topEligibilityMin = Math.max(0, Number(parsed.eligibilityMin) || 0);
    }
  } catch { /* ignore */ }

  let participants: string[] = [];
  try {
    const parsed = JSON.parse(raw.participants || '[]');
    if (Array.isArray(parsed)) participants = parsed;
    else if (parsed?.kind === 'registered-target-v1') participants = decodeRegisteredProgram(parsed)!.rows.map(row => row.code);
  } catch { /* ignore */ }

  return {
    id: raw.id,
    title: raw.title || 'Chương trình thi đua',
    startDate: raw.startDate,
    endDate: raw.endDate,
    issueDate: raw.issueDate,
    issueEndDate: raw.issueEndDate ?? null,
    conditionType: (raw.conditionType || 'per_contract_ip') as ConditionType,
    targetType: (raw.targetType || 'tvv') as TargetType,
    bonusTiers,
    posterUrl: raw.posterUrl || '',
    participants,
    registeredProgram: decodeRegisteredProgram(raw.participants || '[]'),
    usePhase2: raw.usePhase2 ?? false,
    phase2StartDate: raw.phase2StartDate ?? null,
    phase2EndDate: raw.phase2EndDate ?? null,
    bonusTiers2,
    useSecondaryCondition: raw.useSecondaryCondition ?? false,
    secondaryAFYPMin: raw.secondaryAFYPMin ?? 0,
    secondaryIPMin: raw.secondaryIPMin ?? 0,
    secondaryLuotHDMin: raw.secondaryLuotHDMin ?? 0,
    secondaryLuotHDCMin: raw.secondaryLuotHDCMin ?? 0,
    secondaryLuotHDFilter: raw.secondaryLuotHDFilter ?? 'all',
    secondaryLuotHDCFilter: raw.secondaryLuotHDCFilter ?? 'all',
    secondaryTotalAFYPMin: raw.secondaryTotalAFYPMin ?? 0,
    secondaryTotalIPMin: raw.secondaryTotalIPMin ?? 0,
    secondaryContractCountMin: raw.secondaryContractCountMin ?? 0,
    secondaryContractIPMin: raw.secondaryContractIPMin ?? 0,
    secondaryContractAFYPMin: raw.secondaryContractAFYPMin ?? 0,
    tvvmStartYear: Math.max(2000, Math.floor(Number(raw.tvvmStartYear) || 2026)),
    hideNotAchieved: raw.hideNotAchieved ?? false,
    includeIndividualNTD: raw.includeIndividualNTD ?? false,
    includeIndividualTN: raw.includeIndividualTN ?? false,
    luotHDThreshold: raw.luotHDThreshold ?? 3_000_000,
    luotHDCTThreshold: raw.luotHDCTThreshold ?? 12_000_000,
    tvv90MaxMonths: raw.tvv90MaxMonths ?? 3,
    tvv90MinIP: raw.tvv90MinIP ?? 12_000_000,
    referenceContestId: raw.referenceContestId || '',
    tvvContractCountMin: Math.max(1, Math.floor(Number(raw.tvvContractCountMin) || 2)),
    includeTNInPassCount: raw.includeTNInPassCount ?? false,
    groupLeaderScope: raw.groupLeaderScope === 'ttn' ? 'ttn' : 'leader',
    topN: raw.topN ?? 3,
    topNMinIP: raw.topNMinIP ?? 50_000_000,
    topNValueType: raw.topNValueType === 'afyp' || raw.topNValueType === 'contracts' ? raw.topNValueType : 'ip',
    useTopRanking: raw.useTopRanking ?? false,
    topRewardAmounts,
    topEligibilityType,
    topEligibilityMin,
    filterByEffectiveDate: raw.filterByEffectiveDate ?? false,
    recruitedAgentScope: raw.recruitedAgentScope === 'tvvm' ? 'tvvm' : raw.recruitedAgentScope === 'date_range' ? 'date_range' : 'all',
    recruitedAgentDateFrom: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.recruitedAgentDateFrom || '')) ? String(raw.recruitedAgentDateFrom) : null,
    recruitedAgentDateTo: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.recruitedAgentDateTo || '')) ? String(raw.recruitedAgentDateTo) : null,
    recruitedAgentEffectiveDateFrom: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.recruitedAgentEffectiveDateFrom || '')) ? String(raw.recruitedAgentEffectiveDateFrom) : null,
  };
}

/** One phase outcome for group/detail/summary consumers. Secondary conditions apply to the whole entity. */
export function calculateEntityPhaseOutcome(contracts: Contract[], config: ContestConfig, structure: TVVStructMember[] = [], nydCode?: string) {
  const boundary = getContestDateBoundary(config.phase2StartDate || '');
  const evaluate = (rows: Contract[], tiers: BonusTier[]) => {
    if (nydCode) {
      const result = calculateNYDPhaseOutcome(rows, nydCode, tiers, config.conditionType, config.includeIndividualNTD ?? false,
        isStandardMode(config.conditionType) ? config.luotHDCTThreshold : config.luotHDThreshold,
        config.tvv90MaxMonths, config.tvv90MinIP, buildStructureStartDateMap(structure), config.recruitedAgentScope, contracts, scopeDateRangeOf(config));
      return { tier: result.tier, bonus: result.bonus };
    }
    const ip = sumContractIP(rows);
    const activity = isActivityRoundMode(config.conditionType);
    const value = activity ? calculateLuot(rows, isStandardMode(config.conditionType) ? config.luotHDCTThreshold : config.luotHDThreshold, config.conditionType, config.tvv90MaxMonths, config.tvv90MinIP, buildStructureStartDateMap(structure), contracts)
      : rows.reduce((sum, c) => sum + (config.conditionType.endsWith('afyp') ? c.afyp : c.pdt10DT), 0);
    const { tier } = activity ? calculateActivityRoundBonusWithTiers(value, tiers) : calculateBonusWithTiers(value, tiers);
    return { tier, bonus: tier ? computeBonusFromTier(tier, ip, activity ? value : undefined, ip) : 0 };
  };
  const first = evaluate(contracts.filter(c => new Date(c.effectiveDate) < boundary), config.bonusTiers);
  const second = evaluate(contracts.filter(c => new Date(c.effectiveDate) >= boundary), config.bonusTiers2);
  const passed = evaluateSecondaryConditions(contracts, config, structure).passed;
  return { phase1Tier: passed ? first.tier : null, phase2Tier: passed ? second.tier : null,
    phase1Bonus: passed ? first.bonus : 0, phase2Bonus: passed ? second.bonus : 0 };
}

// ===== Phase 1: filter contracts by dates + secondary per-contract condition =====
function contestIsStillActive(config: ContestConfig): boolean {
  if (!config.endDate) return false;
  const end = getContestDateBoundary(config.endDate, true).getTime();
  return Number.isFinite(end) && Date.now() <= end;
}

export function filterContractsByContest(
  contracts: Contract[],
  config: ContestConfig
): Contract[] {
  // Chỉ áp dụng fallback cho chương trình còn thời hạn. Chương trình đã kết
  // thúc phải giữ đúng dữ liệu lịch sử: ngày phát hành trống vẫn là trống.
  const useEffectiveDateAsIssueDate = contestIsStillActive(config);
  let results = contracts.map((contract) => (
    useEffectiveDateAsIssueDate && !contract.issueDate && contract.effectiveDate
      ? { ...contract, issueDate: contract.effectiveDate }
      : contract
  ));
  if (config.startDate) {
    const start = getContestDateBoundary(config.startDate);
    results = results.filter((c) => new Date(c.effectiveDate) >= start);
  }
  if (config.endDate) {
    const end = getContestDateBoundary(config.endDate, true);
    results = results.filter((c) => new Date(c.effectiveDate) <= end);
  }
  // GĐ2's explicit end is an additional upper bound inside the overall contest.
  if (config.usePhase2 && config.phase2StartDate && config.phase2EndDate) {
    const end = getContestDateBoundary(config.phase2EndDate, true);
    results = results.filter(c => new Date(c.effectiveDate) <= end);
  }
  if (config.issueDate) {
    const issueStart = getContestDateBoundary(config.issueDate);
    results = results.filter((c) => new Date(c.issueDate) >= issueStart);
  }
  if (config.issueEndDate) {
    // Giữ đúng phép lọc Ngày phát hành đến trên trang Thi đua khi mở lại.
    const issueEnd = getContestDateBoundary(config.issueEndDate, true);
    results = results.filter((c) => new Date(c.issueDate) <= issueEnd);
  }
  if (config.useSecondaryCondition && config.conditionType !== 'pass_count_ip_afyp') {
    if ((config.secondaryAFYPMin ?? 0) > 0)
      results = results.filter((c) => c.afyp >= (config.secondaryAFYPMin ?? 0));
    if ((config.secondaryIPMin ?? 0) > 0)
      results = results.filter((c) => c.pdt10DT >= (config.secondaryIPMin ?? 0));
  }
  results.sort(
    (a, b) =>
      new Date(a.effectiveDate).getTime() - new Date(b.effectiveDate).getTime()
  );
  return selectContestSourceRows(results, Boolean(config.issueDate || config.issueEndDate));
}

// ===== Phase 2: filter by target (TVV / Nhóm / NTD) + DSO exclusion =====

/**
 * Filter contracts theo "Ngày hiệu lực chức vụ" của NTD recruiter.
 *
 * Quy tắc (khi config.filterByEffectiveDate === true):
 * - Mỗi contract có TVV (c.agentCode) được tuyển bởi NTD (c.maDaiLyTD).
 * - Lấy ngày bắt đầu LV của TVV từ tvvStructList (TVVStruct.ngayBatDau).
 * - Lấy ngày hiệu lực chức vụ gần nhất của NTD từ recruiterList (Recruiter.ngayHieuLuc).
 * - Chỉ giữ contract nếu: TVV.ngayBatDau >= NTD.ngayHieuLuc
 *   (tức là TVV bắt đầu làm việc BẰNG HOẶC SAU ngày NTD được bổ nhiệm chức vụ hiện tại).
 * - Nếu TVV không có ngày bắt đầu LV → bỏ qua (không tính, do data thiếu).
 * - Nếu NTD không có ngày hiệu lực chức vụ → vẫn giữ contract (không có ràng buộc để loại).
 *
 * @param tvvStructList DS TVV từ /api/structure/tvv — chứa agentCode + ngayBatDau
 */
export function filterByEffectiveDateRule(
  contracts: Contract[],
  recruiterList: RecruiterMember[],
  tvvStructList: { agentCode: string; ngayBatDau: string | null }[]
): Contract[] {
  // Build map: agentCode → ngayHieuLuc (NTD recruiter)
  const ngayHieuLucMap = new Map<string, number>();
  for (const r of recruiterList) {
    if (r.agentCode && r.ngayHieuLuc) {
      const t = new Date(r.ngayHieuLuc).getTime();
      if (!isNaN(t)) ngayHieuLucMap.set(r.agentCode, t);
    }
  }
  // Build map: agentCode → ngayBatDau (TVV)
  const ngayBatDauMap = new Map<string, number>();
  for (const t of tvvStructList) {
    if (t.agentCode && t.ngayBatDau) {
      const ts = new Date(t.ngayBatDau).getTime();
      if (!isNaN(ts)) ngayBatDauMap.set(t.agentCode, ts);
    }
  }

  return contracts.filter((c) => {
    // Lấy NTD recruiter của contract này
    const recruiterCode = c.maDaiLyTD || '';
    if (!recruiterCode) return true; // Không có recruiter → không có ràng buộc → giữ
    const ngayHieuLucTs = ngayHieuLucMap.get(recruiterCode);
    if (!ngayHieuLucTs) return true; // NTD không có ngày hiệu lực → không có ràng buộc → giữ

    // Lấy ngày bắt đầu LV của TVV (người bán HĐ)
    const tvvCode = c.agentCode || '';
    const ngayBatDauTs = ngayBatDauMap.get(tvvCode);
    if (!ngayBatDauTs) return false; // TVV không có ngày LV → bỏ qua (theo yêu cầu user)

    // Giữ nếu TVV bắt đầu làm việc BẰNG HOẶC SAU ngày NTD được bổ nhiệm chức vụ
    return ngayBatDauTs >= ngayHieuLucTs;
  });
}

/** Group controls contain display names; tolerate group codes from older configurations. */
export function matchesContestGroupFilter(selected: string[], name: string, code: string): boolean {
  return !selected.length || selected.includes(name || '') || selected.includes(code || '');
}

export function filterDisplayContracts(
  filteredContracts: Contract[],
  config: ContestConfig,
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  tvvStructList?: TVVStructMember[],
  leadersList?: StaffMember[]
): Contract[] {
  const subjectCodes = config.participants;
  const targetType = config.targetType;
  let contractsNoDSO = filteredContracts.filter(
    (c) =>
      !norm(c.nhom || '').toLowerCase().includes('dso') &&
      !norm(c.maNhom || '').toLowerCase().includes('dso')
  );

  if (isDirectTTNContractCountMode(config)) {
    const isTTN = (position: string) => /TTN|TIEN TRUONG NHOM/u.test(
      String(position || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(),
    );
    const selectedRecruiters = new Set(
      recruiterList
        .filter(person => isTTN(person.position))
        .filter((person) => !subjectCodes.length || subjectCodes.some(value =>
          normalizeAgentCode(value) === normalizeAgentCode(person.agentCode) || norm(value) === norm(person.agentName)
        ))
        .map(person => normalizeAgentCode(person.agentCode))
        .filter(Boolean),
    );
    const directMemberCodes = new Set(
      (tvvStructList || [])
        .filter(member => selectedRecruiters.has(normalizeAgentCode(member.maTVVTuyendung)))
        .filter(member => String(member.ghiChu || member.note || '').trim().toLowerCase() !== 'x')
        .map(member => normalizeAgentCode(member.agentCode))
        .filter(Boolean),
    );
    return contractsNoDSO.filter(contract => directMemberCodes.has(normalizeAgentCode(contract.agentCode)));
  }

  // Áp dụng filter "ngày hiệu lực chức vụ" cho NTD và Nhóm (theo yêu cầu user)
  if (config.filterByEffectiveDate && tvvStructList && (targetType === 'nyd' || targetType === 'nhom')) {
    contractsNoDSO = filterByEffectiveDateRule(contractsNoDSO, recruiterList, tvvStructList);
  }

  if (targetType === 'tvv') {
    if (subjectCodes.length === 0) {
      // QUAN TRỌNG (fix user request): Khi không có DS đối tượng → dùng DS TVV
      // từ Cấu trúc Quản lý (tvvStructList) làm nguồn DS đối tượng, KHÔNG dùng
      // DS TVV từ file doanh số (Contracts). Lọc HĐ chỉ giữ lại HĐ của TVV có
      // trong Cấu trúc. Nếu tvvStructList rỗng (chưa load) → fallback cũ.
      if (tvvStructList && tvvStructList.length > 0) {
        const structCodes = new Set<string>();
        for (const t of tvvStructList) {
          if (t.agentCode) structCodes.add(t.agentCode);
        }
        return contractsNoDSO.filter((c) => structCodes.has(c.agentCode));
      }
      return contractsNoDSO;
    }
    const selected = new Set((tvvStructList || []).filter(t => subjectCodes.includes(t.agentCode) || subjectCodes.includes(t.agentName || '')).map(t => t.agentCode));
    return contractsNoDSO.filter(c => selected.has(c.agentCode));
  }
  if (targetType === 'nhom') {
    const groupSource = leadersList?.length ? leadersList : staffList;
    const allowedMaNhom = new Set<string>();
    if (subjectCodes.length > 0) {
      for (const code of subjectCodes) {
        const codeLower = norm(code).toLowerCase();
        if (codeLower.includes('dso')) continue;
        const staff = groupSource.find(
          (s) => norm(s.nhom || '').toLowerCase() === codeLower
        );
        if (staff?.maNhom) allowedMaNhom.add(staff.maNhom);
        else allowedMaNhom.add(code);
      }
    } else {
      for (const s of groupSource) {
        const nhomLower = norm(s.nhom || '').toLowerCase();
        if (
          s.maNhom &&
          !nhomLower.includes('dso') &&
          !s.maNhom.toLowerCase().includes('dso')
        ) {
          allowedMaNhom.add(s.maNhom);
        }
      }
    }
    return contractsNoDSO.filter(
      (c) =>
        allowedMaNhom.has(c.maNhom) &&
        !norm(c.nhom || '').toLowerCase().includes('dso')
    );
  }
  if (targetType === 'nyd') {
    const selectedStaff = subjectCodes.length ? staffList.filter(person => subjectCodes.some(value => normalizeAgentCode(value) === normalizeAgentCode(person.agentCode) || norm(value) === norm(person.agentName)) && !recruiterList.some(r => normalizeAgentCode(r.agentCode) === normalizeAgentCode(person.agentCode))) : [];
    return filterNYDDisplayContracts(contractsNoDSO, config, [...recruiterList, ...selectedStaff], tvvStructList);
  }
  return contractsNoDSO;
}

export function isDirectTTNContractCountMode(
  config: Pick<ContestConfig, 'conditionType' | 'targetType' | 'groupLeaderScope'>,
): boolean {
  return config.conditionType === 'pass_count_contracts'
    && config.targetType === 'nhom'
    && config.groupLeaderScope === 'ttn';
}

/**
 * Chương trình TTN không dùng nhóm kinh doanh. Mỗi TTN sở hữu đúng tập TVV
 * có Mã người tuyển dụng trùng Mã TTN trong Cấu trúc.
 */
export function computeDirectTTNContractGroups(
  displayContracts: Contract[],
  config: ContestConfig,
  recruiterList: RecruiterMember[],
  tvvStructList: TVVStructMember[] = [],
): GroupData[] {
  if (!isDirectTTNContractCountMode(config)) return [];
  const selected = new Set(config.participants.map(normalizeAgentCode).filter(Boolean));
  const selectedNames = new Set(config.participants.map(value => norm(value)).filter(Boolean));
  const isTTN = (position: string) => /TTN|TIEN TRUONG NHOM/u.test(
    String(position || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(),
  );
  const membersByRecruiter = new Map<string, string[]>();
  for (const member of tvvStructList) {
    const recruiterCode = normalizeAgentCode(member.maTVVTuyendung);
    const memberCode = normalizeAgentCode(member.agentCode);
    if (!recruiterCode || !memberCode || String(member.ghiChu || member.note || '').trim().toLowerCase() === 'x') continue;
    const members = membersByRecruiter.get(recruiterCode);
    if (members) members.push(member.agentCode);
    else membersByRecruiter.set(recruiterCode, [member.agentCode]);
  }
  const contractsByAgent = new Map<string, Contract[]>();
  for (const contract of displayContracts) {
    const code = normalizeAgentCode(contract.agentCode);
    if (!code) continue;
    const rows = contractsByAgent.get(code);
    if (rows) rows.push(contract);
    else contractsByAgent.set(code, [contract]);
  }

  return recruiterList
    .filter(person => isTTN(person.position))
    .filter(person => !selected.size || selected.has(normalizeAgentCode(person.agentCode)) || selectedNames.has(norm(person.agentName)))
    .map((ttn) => {
      const ttnCode = normalizeAgentCode(ttn.agentCode);
      const memberAgentCodes = (membersByRecruiter.get(ttnCode) || [])
        .filter(code => normalizeAgentCode(code) !== ttnCode);
      const contracts = memberAgentCodes.flatMap(code => contractsByAgent.get(normalizeAgentCode(code)) || []);
      return {
        maNhom: ttn.agentCode,
        // Chỉ dùng nhóm của TTN để hiển thị; phạm vi tính vẫn là các TVV
        // có mã người tuyển dụng trùng mã TTN.
        nhom: ttn.nhom || '—',
        leader: { agentCode: ttn.agentCode, agentName: ttn.agentName, position: ttn.position || 'Tiền trưởng nhóm' },
        totalFYP: contracts.reduce((sum, contract) => sum + contract.pdt10DT, 0),
        totalAFYP: contracts.reduce((sum, contract) => sum + contract.afyp, 0),
        contractCount: contracts.length,
        activityRounds: 0,
        contracts,
        memberCount: memberAgentCodes.length,
        memberAgentCodes,
      };
    })
    .sort((a, b) => (a.leader?.agentName || '').localeCompare(b.leader?.agentName || '', 'vi', { sensitivity: 'base' }));
}

// ===== Grouped data (for targetType = nhom) =====
export function computeGroupedData(
  displayContracts: Contract[],
  config: ContestConfig,
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  leadersList?: any[],
  tvvStructList?: TVVStructMember[]
): GroupData[] {
  if (config.targetType !== 'nhom') return [];
  if (isDirectTTNContractCountMode(config)) {
    return computeDirectTTNContractGroups(displayContracts, config, recruiterList, tvvStructList || []);
  }
  const subjectCodes = config.participants;
  const conditionType = config.conditionType;
  const structureStartDates = buildStructureStartDateMap(tvvStructList);
  const map = new Map<string, GroupData>();

  // NGUỒN ĐÚNG: DS TB/TN (leadersList) — 30 nhóm, mỗi nhóm có 1 TB hoặc TN
  // Fallback: staffList nếu không có leadersList (backward compat)
  const groupSource = leadersList && leadersList.length > 0 ? leadersList : staffList;

  const allowedMaNhom = new Set<string>();
  if (subjectCodes.length > 0) {
    for (const code of subjectCodes) {
      const codeLower = norm(code).toLowerCase();
      if (codeLower.includes('dso')) continue;
      const found = groupSource.find(
        (s: any) => norm(s.nhom || '').toLowerCase() === codeLower
      );
      if (found?.maNhom) allowedMaNhom.add(found.maNhom);
      else allowedMaNhom.add(code);
    }
  } else {
    for (const s of groupSource) {
      const nhomLower = norm(s.nhom || '').toLowerCase();
      const maNhomLower = (s.maNhom || '').toLowerCase();
      if (s.maNhom && !nhomLower.includes('dso') && !maNhomLower.includes('dso')) {
        allowedMaNhom.add(s.maNhom);
      }
    }
  }

  // Step 1: build groups from DS TB/TN (hoặc staffList fallback)
  for (const s of groupSource) {
    if (!s.maNhom) continue;
    if (map.has(s.maNhom)) continue;
    const nhomLower = norm(s.nhom || '').toLowerCase();
    const maNhomLower = (s.maNhom || '').toLowerCase();
    if (nhomLower.includes('dso') || maNhomLower.includes('dso')) continue;
    if (allowedMaNhom.size > 0 && !allowedMaNhom.has(s.maNhom)) continue;
    map.set(s.maNhom, {
      maNhom: s.maNhom,
      nhom: s.nhom,
      leader: null,
      totalFYP: 0,
      totalAFYP: 0,
      contractCount: 0,
      activityRounds: 0,
      contracts: [],
      memberCount: 0,
    });
  }
  // Add subjectCodes not in groupSource
  if (subjectCodes.length > 0) {
    for (const maNhom of allowedMaNhom) {
      if (!map.has(maNhom)) {
        const found = groupSource.find((s: any) => s.maNhom === maNhom);
        const nhomName = found?.nhom || maNhom;
        map.set(maNhom, {
          maNhom,
          nhom: nhomName,
          leader: null,
          totalFYP: 0,
          totalAFYP: 0,
          contractCount: 0,
          activityRounds: 0,
          contracts: [],
          memberCount: 0,
        });
      }
    }
  }

  // Find contest owner. Most group contests belong to TB/TN; some programs
  // explicitly reward the Tiền trưởng nhóm responsible for that group.
  for (const [maNhom, g] of map) {
    if (config.groupLeaderScope === 'ttn') {
      const ttn = recruiterList.find((r) => norm(r.nhom || '').toLowerCase() === norm(g.nhom || maNhom).toLowerCase());
      if (ttn) {
        g.leader = { agentCode: ttn.agentCode, agentName: ttn.agentName, position: ttn.position || 'Tiền trưởng nhóm' };
        continue;
      }
    }
    // Ưu tiên: tìm trực tiếp từ leadersList (mỗi dòng = TB hoặc TN của nhóm)
    const leader = leadersList?.find((l: any) => l.maNhom === maNhom);
    if (leader) {
      g.leader = {
        agentCode: leader.agentCode,
        agentName: leader.agentName,
        position: leader.position,
      };
      continue;
    }
    // Fallback: tìm từ staffList
    const groupStaff = staffList.filter((s) => s.maNhom === maNhom);
    const truongBan = groupStaff.find(
      (s) => norm(s.position || '').toLowerCase().trim() === 'trưởng ban'
    );
    if (truongBan) {
      g.leader = {
        agentCode: truongBan.agentCode,
        agentName: truongBan.agentName,
        position: truongBan.position,
      };
      continue;
    }
    const truongNhom = groupStaff.find(
      (s) => norm(s.position || '').toLowerCase().trim() === 'trưởng nhóm'
    );
    if (truongNhom) {
      g.leader = {
        agentCode: truongNhom.agentCode,
        agentName: truongNhom.agentName,
        position: truongNhom.position,
      };
      continue;
    }
    // Fallback: DS TTN (recruiterList)
    const groupRecruiters = recruiterList.filter(
      (r) => r.nhom === g.nhom || r.nhom === g.maNhom
    );
    const rBan = groupRecruiters.find(
      (r) => norm(r.position || '').toLowerCase().trim() === 'trưởng ban'
    );
    if (rBan) {
      g.leader = {
        agentCode: rBan.agentCode,
        agentName: rBan.agentName,
        position: rBan.position,
      };
      continue;
    }
    const rNhom = groupRecruiters.find(
      (r) => norm(r.position || '').toLowerCase().trim() === 'trưởng nhóm'
    );
    if (rNhom) {
      g.leader = {
        agentCode: rNhom.agentCode,
        agentName: rNhom.agentName,
        position: rNhom.position,
      };
    }
  }

  // Map revenue into groups
  const mapKeyIndex = new Map<string, string>();
  for (const key of map.keys()) mapKeyIndex.set(key.toLowerCase(), key);

  const luotThreshold = isStandardMode(conditionType)
    ? config.luotHDCTThreshold
    : config.luotHDThreshold;
  // Build set of leader agentCodes (TB/TN) để loại trừ khi includeIndividualTN = false
  const leaderCodes = new Set<string>();
  if (!config.includeIndividualTN) {
    for (const [, g] of map) {
      if (g.leader?.agentCode) leaderCodes.add(g.leader.agentCode);
    }
  }
  const contractByNhom = new Map<
    string,
    { totalFYP: number; totalAFYP: number; contractCount: number }
  >();
  for (const c of displayContracts) {
    if (!c.maNhom) continue;
    // Nếu includeIndividualTN = false → bỏ qua HĐ của TB/TN (leader)
    if (!config.includeIndividualTN && leaderCodes.has(c.agentCode)) continue;
    const existing = contractByNhom.get(c.maNhom);
    if (existing) {
      existing.totalFYP += c.pdt10DT;
      existing.totalAFYP += c.afyp;
      existing.contractCount += 1;
    } else {
      contractByNhom.set(c.maNhom, {
        totalFYP: c.pdt10DT,
        totalAFYP: c.afyp,
        contractCount: 1,
      });
    }
  }
  for (const [cNhom, cData] of contractByNhom) {
    const actualKey = map.get(cNhom)
      ? cNhom
      : mapKeyIndex.get(cNhom.toLowerCase());
    const g = actualKey ? map.get(actualKey) : null;
    if (g) {
      g.totalFYP += cData.totalFYP;
      g.totalAFYP += cData.totalAFYP;
      g.contractCount += cData.contractCount;
    }
  }
  for (const [maNhom, g] of map) {
    const groupContracts = displayContracts.filter(
      (c) => {
        if (c.maNhom !== maNhom && (!c.maNhom || c.maNhom.toLowerCase() !== maNhom.toLowerCase())) return false;
        if (!config.includeIndividualTN && leaderCodes.has(c.agentCode)) return false;
        return true;
      }
    );
    g.contracts = groupContracts;
    g.activityRounds = calculateLuot(
      groupContracts,
      luotThreshold,
      conditionType,
      config.tvv90MaxMonths,
      config.tvv90MinIP,
      structureStartDates
    );
  }
  for (const g of Array.from(map.values())) {
    g.memberCount = staffList.filter((s) => s.maNhom === g.maNhom).length;
  }
  return Array.from(map.values());
}

// ===== TVV total rows (for targetType = tvv + total/per-contract modes) =====
export interface TVVTotalRow {
  agent: {
    agentCode: string;
    agentName: string;
    nhom: string;
    maNhom: string;
  };
  value: number;
  tier: BonusTier | null;
  remaining: number | null;
  phaseInfo: {
    phase1Bonus: number;
    phase2Bonus: number;
    phase1Tier: BonusTier | null;
    phase2Tier: BonusTier | null;
  };
}

export function computeTVVTotalRows(
  displayContracts: Contract[],
  config: ContestConfig,
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  tvvStructList?: TVVStructMember[],
  priorityAgentCodes?: ReadonlySet<string>
): TVVTotalRow[] {
  if (config.targetType !== 'tvv' || isPerContractMode(config.conditionType)) {
    return [];
  }
  const subjectCodes = config.participants;
  const conditionType = config.conditionType;
  const bonusTiers = config.bonusTiers;
  const bonusTiers2 = config.bonusTiers2;
  const isTopN = isTopNMode(conditionType);
  const isAFYP = conditionType === 'total_afyp' || (isTopN && config.topNValueType === 'afyp');
  const isActivityMode = isActivityRoundMode(conditionType);
  const topN = config.topN ?? 3;
  const topNMinIP = config.topNMinIP ?? 50_000_000;
  // Top N value type: 'ip' (default) or 'afyp'
  const topNValueType = config.topNValueType === 'afyp' || config.topNValueType === 'contracts' ? config.topNValueType : 'ip';
  const luotThreshold = isStandardMode(conditionType)
    ? config.luotHDCTThreshold
    : config.luotHDThreshold;
  const structureStartDates = buildStructureStartDateMap(tvvStructList);

  const agentContractsByCode = new Map<string, Contract[]>();
  const knownAgentCodes = new Set<string>();
  const phase2Boundary = config.usePhase2 && config.phase2StartDate ? new Date(config.phase2StartDate) : null;
  const agentMap = new Map<
    string,
    {
      agentCode: string;
      agentName: string;
      nhom: string;
      maNhom: string;
      totalFYP: number;
      totalAFYP: number;
      contractCount: number;
      activityRounds: number;
    }
  >();
  for (const c of displayContracts) {
    const key = c.agentCode;
    if (!key) continue;
    const bucket = agentContractsByCode.get(key);
    if (bucket) bucket.push(c);
    else agentContractsByCode.set(key, [c]);
    knownAgentCodes.add(norm(key).toLowerCase());
    const existing = agentMap.get(key);
    if (existing) {
      existing.totalFYP += c.pdt10DT;
      existing.totalAFYP += c.afyp;
      existing.contractCount += 1;
    } else {
      agentMap.set(key, {
        agentCode: c.agentCode,
        agentName: c.agentName,
        nhom: c.nhom || c.maNhom || '',
        maNhom: c.maNhom || '',
        totalFYP: c.pdt10DT,
        totalAFYP: c.afyp,
        contractCount: 1,
        activityRounds: 0,
      });
    }
  }
  for (const [key, agent] of agentMap) {
    const agentContracts = agentContractsByCode.get(key) || [];
    agent.activityRounds = calculateLuot(
      agentContracts,
      luotThreshold,
      conditionType,
      config.tvv90MaxMonths,
      config.tvv90MinIP,
      structureStartDates
    );
  }
  // Add TVV from subjectCodes that have no contracts (value 0)
  if (subjectCodes.length > 0) {
    for (const code of subjectCodes) {
      const codeLower = norm(code).toLowerCase();
      const found = knownAgentCodes.has(codeLower);
      if (!found) {
        const structMember = tvvStructList?.find(
          (t) =>
            t.agentCode.toLowerCase() === codeLower ||
            norm(t.agentName || '').toLowerCase() === codeLower
        );
        const staff = staffList.find(
          (s) =>
            s.agentCode.toLowerCase() === codeLower ||
            norm(s.agentName || '').toLowerCase() === codeLower
        );
        const recruiter = !staff
          ? recruiterList.find(
              (r) =>
                r.agentCode.toLowerCase() === codeLower ||
                norm(r.agentName || '').toLowerCase() === codeLower
            )
          : null;
        const info = structMember || staff || recruiter;
        const resolvedCode = info?.agentCode || code;
        knownAgentCodes.add(norm(resolvedCode).toLowerCase());
        agentMap.set(resolvedCode, {
          agentCode: resolvedCode,
          agentName: info?.agentName || code,
          nhom: (info as StaffMember | RecruiterMember)?.nhom || '',
          maNhom: structMember?.maBanNhom || (info as StaffMember)?.maNhom || '',
          totalFYP: 0,
          totalAFYP: 0,
          contractCount: 0,
          activityRounds: 0,
        });
      }
    }
  } else if (isTopN && tvvStructList && tvvStructList.length > 0) {
    // Top N mode + KHÔNG có DS đối tượng → thêm TẤT CẢ TVV từ DS TVV (Cấu trúc) để hiển thị hết
    // Yêu cầu user: bảng kết quả phải hiển thị hết danh sách đối tượng tham gia thi đua,
    // không chỉ những người có doanh số. User dùng "Ẩn chưa đạt mức" để ẩn người k có doanh số.
    for (const t of tvvStructList) {
      if (!t.agentCode) continue;
      const codeLower = t.agentCode.toLowerCase();
      const found = knownAgentCodes.has(codeLower);
      if (!found) {
        knownAgentCodes.add(codeLower);
        agentMap.set(t.agentCode, {
          agentCode: t.agentCode,
          agentName: t.agentName || t.agentCode,
          nhom: '',
          maNhom: t.maBanNhom || '',
          totalFYP: 0,
          totalAFYP: 0,
          contractCount: 0,
          activityRounds: 0,
        });
      }
    }
  } else if (tvvStructList && tvvStructList.length > 0) {
    // FIX (user request): TẤT CẢ chế độ (total_ip / total_afyp / activity_round / ...)
    // khi KHÔNG có DS đối tượng → thêm TẤT CẢ TVV từ DS TVV (Cấu trúc Quản lý) vào
    // bảng kết quả. Trước đây chỉ TopN mode mới thêm → các chế độ khác chỉ hiện TVV
    // có doanh số, làm user tưởng "lấy DS đối tượng từ file doanh số".
    // TVV trong Cấu trúc mà không có HĐ → giá trị 0, sẽ hiện "chưa đạt" (user có thể
    // dùng "Ẩn chưa đạt mức" để ẩn).
    for (const t of tvvStructList) {
      if (!t.agentCode) continue;
      const codeLower = t.agentCode.toLowerCase();
      const found = knownAgentCodes.has(codeLower);
      if (!found) {
        knownAgentCodes.add(codeLower);
        agentMap.set(t.agentCode, {
          agentCode: t.agentCode,
          agentName: t.agentName || t.agentCode,
          nhom: '',
          maNhom: t.maBanNhom || '',
          totalFYP: 0,
          totalAFYP: 0,
          contractCount: 0,
          activityRounds: 0,
        });
      }
    }
  }
  // For top_n_ip mode: sort desc by value (IP or AFYP based on topNValueType), then assign tier by rank index
  // For other modes: use the standard calculateBonusWithTiers
  const allRows = Array.from(agentMap.values())
    .map((agent) => {
      // Top N mode: choose value source based on topNValueType ('ip' or 'afyp')
      const value = isTopN
        ? (topNValueType === 'afyp' ? agent.totalAFYP : topNValueType === 'contracts' ? agent.contractCount : agent.totalFYP)
        : isAFYP
        ? agent.totalAFYP
        : isActivityMode
        ? agent.activityRounds
        : agent.totalFYP;
      let tier: BonusTier | null = null;
      let remaining: number | null = null;
      if (isTopN) {
        // Tier will be assigned after sort by rank — placeholder null here
        // remaining = topNMinIP - value (how much more IP needed to qualify)
        remaining = value < topNMinIP ? topNMinIP - value : null;
      } else {
        const res = calculateBonusWithTiers(value, bonusTiers);
        tier = res.tier;
        remaining = getRemainingToNextTier(value, bonusTiers);
      }
      let phaseInfo = {
        phase1Bonus: 0,
        phase2Bonus: 0,
        phase1Tier: null as BonusTier | null,
        phase2Tier: null as BonusTier | null,
      };
      if (phase2Boundary) {
        const agentContracts = agentContractsByCode.get(agent.agentCode) || [];
        const p1Contracts = agentContracts.filter(
          (c) => new Date(c.effectiveDate) < phase2Boundary
        );
        const p2Contracts = agentContracts.filter(
          (c) => new Date(c.effectiveDate) >= phase2Boundary
        );
        const p1Revenue = p1Contracts.reduce((s, c) => s + c.pdt10DT, 0);
        const p2Revenue = p2Contracts.reduce((s, c) => s + c.pdt10DT, 0);
        const p1Value = isActivityMode
          ? calculateLuot(
              p1Contracts,
              luotThreshold,
              conditionType,
              config.tvv90MaxMonths,
              config.tvv90MinIP,
              structureStartDates,
              agentContracts
            )
          : isAFYP
            ? p1Contracts.reduce((s, c) => s + c.afyp, 0)
            : p1Revenue;
        const p2Value = isActivityMode
          ? calculateLuot(
              p2Contracts,
              luotThreshold,
              conditionType,
              config.tvv90MaxMonths,
              config.tvv90MinIP,
              structureStartDates,
              agentContracts
            )
          : isAFYP
            ? p2Contracts.reduce((s, c) => s + c.afyp, 0)
            : p2Revenue;
        const p1Res = isActivityMode
          ? calculateActivityRoundBonusWithTiers(p1Value, bonusTiers)
          : calculateBonusWithTiers(p1Value, bonusTiers);
        const p2Res = isActivityMode
          ? calculateActivityRoundBonusWithTiers(p2Value, bonusTiers2)
          : calculateBonusWithTiers(p2Value, bonusTiers2);
        phaseInfo = {
          phase1Bonus: p1Res.tier ? computeBonusFromTier(p1Res.tier, p1Revenue, isActivityMode ? p1Value : undefined, p1Revenue) : 0,
          phase2Bonus: p2Res.tier ? computeBonusFromTier(p2Res.tier, p2Revenue, isActivityMode ? p2Value : undefined, p2Revenue) : 0,
          phase1Tier: p1Res.tier,
          phase2Tier: p2Res.tier,
        };
      }
      if (phase2Boundary) tier = phaseInfo.phase1Tier || phaseInfo.phase2Tier;
      return { agent, value, tier, remaining, phaseInfo };
    })
    .sort((a, b) => {
      const valueDiff = b.value - a.value;
      if (valueDiff !== 0) return valueDiff;
      if (a.value === 0) {
        const aPA = isPAGroup(a.agent.nhom, a.agent.maNhom);
        const bPA = isPAGroup(b.agent.nhom, b.agent.maNhom);
        if (aPA !== bPA) return aPA ? 1 : -1;
      }
      const aPriority = priorityAgentCodes?.has(a.agent.agentCode) ? 1 : 0;
      const bPriority = priorityAgentCodes?.has(b.agent.agentCode) ? 1 : 0;
      if (aPriority !== bPriority) return bPriority - aPriority;
      return a.agent.agentName.localeCompare(b.agent.agentName, 'vi');
    });

  // For top_n_ip mode: assign tier by rank (only top N with IP >= topNMinIP get reward)
  if (isTopN) {
    // QUAN TRỌNG: Trong Top N mode, tier theo THỨ TỰ hạng (Mức 1 = Hạng 1, Mức 2 = Hạng 2, ...)
    // KHÔNG sort theo minFYP (sẽ sai: user setup Mức 1 minFYP=50M bonusAmount=1M,
    // Mức 2 minFYP=0 bonusAmount=500K → sort sẽ đặt Mức 2 lên trước → Hạng 1 nhận 500K thay vì 1M)
    const orderedTiers = [...bonusTiers];
    // Auto-create default tiers if user hasn't added any — Top N mode cần tier theo từng hạng
    // Nếu không có tier nào → Hạng 1 = 1 triệu, Hạng 2 = 500k, Hạng 3 = 300k (mặc định)
    const effectiveTiers = orderedTiers.length > 0
      ? orderedTiers
      : Array.from({ length: topN }, (_, i) => ({
          id: `default-tier-${i + 1}`,
          minFYP: 0,
          maxFYP: null,
          bonusAmount: i === 0 ? 1000000 : i === 1 ? 500000 : 300000,
          bonusType: 'money' as const,
          bonusText: '',
          bonusPercent: 0,
        }));
    return allRows.map((row, idx) => {
      const rank = idx + 1;
      const qualified = row.value >= topNMinIP && rank <= topN;
      const tierByRank = qualified && rank <= effectiveTiers.length ? effectiveTiers[rank - 1] : null;
      return {
        ...row,
        tier: tierByRank,
        remaining: row.value < topNMinIP ? topNMinIP - row.value : null,
      };
    });
  }

  return allRows;
}

// ===== Per-contract TVV rows (for isPerContractMode + targetType=tvv) =====
export interface TVVPerContractRow {
  contract: Contract;
  cValue: number;
  tier: BonusTier | null;
  remaining: number | null;
  phaseInfo: {
    phase1Bonus: number;
    phase2Bonus: number;
    phase1Tier: BonusTier | null;
    phase2Tier: BonusTier | null;
  };
  secondaryCheck: SecondaryConditionResult;
  secondaryPassed: boolean;
  effectiveTier: BonusTier | null;
}

export function computeTVVPerContractRows(
  displayContracts: Contract[],
  config: ContestConfig,
  tvvStructList?: TVVStructMember[]
): TVVPerContractRow[] {
  if (config.targetType !== 'tvv' || !isPerContractMode(config.conditionType)) {
    return [];
  }
  const conditionType = config.conditionType;
  const bonusTiers = config.bonusTiers;
  const bonusTiers2 = config.bonusTiers2;
  const usePhase2 = config.usePhase2 ?? false;
  const phase2StartDate = config.phase2StartDate;

  const getContractValue = (c: Contract): number =>
    conditionType === 'per_contract_afyp' ? c.afyp : c.pdt10DT;

  const contractsForRows = [...displayContracts];
  if (tvvStructList && tvvStructList.length > 0) {
    const participants = config.participants;
    const candidates = participants.length === 0
      ? tvvStructList
      : tvvStructList.filter((member) =>
          participants.includes(member.agentCode) || participants.includes(member.agentName)
        );
    const existingCodes = new Set(contractsForRows.map((row) => norm(row.agentCode || '').toLowerCase()));
    const uniqueCandidates = new Map<string, TVVStructMember>();
    for (const member of candidates) {
      const key = norm(member.agentCode || '').toLowerCase();
      if (key && !uniqueCandidates.has(key)) uniqueCandidates.set(key, member);
    }
    for (const [key, member] of uniqueCandidates) {
      if (existingCodes.has(key)) continue;
      contractsForRows.push({
        id: `zero-sales-${member.agentCode}`,
        contractNumber: '',
        agentCode: member.agentCode,
        agentName: member.agentName || member.agentCode,
        position: member.chucVu || '',
        ban: '',
        nhom: '',
        maNhom: member.maBanNhom || '',
        leaderAgentCode: '',
        recruiterCode: '',
        startDate: member.ngayBatDau || null,
        effectiveDate: '',
        issueDate: '',
        fyp: 0,
        afyp: 0,
        pdt10DT: 0,
        tinhLuot3tr: 0,
        maDaiLyTD: member.maTVVTuyendung || '',
        ngayBatDauLamViec: member.ngayBatDau || null,
        ad: '',
      });
    }
  }

  // Cache theo TVV: các phép tổng hợp hợp đồng không được quét toàn bộ
  // danh sách cho mỗi hợp đồng (trước đây O(HĐ²), gây đứng khi chọn CTĐK).
  const contractsByAgent = new Map<string, Contract[]>();
  const totalIPByAgent = new Map<string, number>();
  for (const contract of displayContracts) {
    const code = contract.agentCode;
    const agentRows = contractsByAgent.get(code);
    if (agentRows) agentRows.push(contract);
    else contractsByAgent.set(code, [contract]);
    totalIPByAgent.set(code, (totalIPByAgent.get(code) || 0) + contract.pdt10DT);
  }
  const secondaryByAgent = new Map<string, SecondaryConditionResult>();
  const secondaryFor = (code: string): SecondaryConditionResult => {
    let value = secondaryByAgent.get(code);
    if (!value) {
      value = evaluateSecondaryConditions(contractsByAgent.get(code) || [], config, tvvStructList);
      secondaryByAgent.set(code, value);
    }
    return value;
  };
  const phase2Date = usePhase2 && phase2StartDate ? new Date(phase2StartDate) : null;

  return contractsForRows
    .map((c) => {
      const cValue = getContractValue(c);
      const { tier } = calculateBonusWithTiers(cValue, bonusTiers);
      const remaining = getRemainingToNextTier(cValue, bonusTiers);
      // Phase info
      let phaseInfo = {
        phase1Bonus: 0,
        phase2Bonus: 0,
        phase1Tier: null as BonusTier | null,
        phase2Tier: null as BonusTier | null,
      };
      if (phase2Date) {
        const isPhase1 = new Date(c.effectiveDate) < phase2Date;
        if (isPhase1) {
          const p1Res = calculateBonusWithTiers(cValue, bonusTiers);
          const totalAgentIP = totalIPByAgent.get(c.agentCode) || 0;
          phaseInfo.phase1Bonus = p1Res.tier ? computeBonusFromTier(p1Res.tier, c.pdt10DT, undefined, totalAgentIP) : 0;
          phaseInfo.phase1Tier = p1Res.tier;
        } else {
          const p2Res = calculateBonusWithTiers(cValue, bonusTiers2);
          const totalAgentIP = totalIPByAgent.get(c.agentCode) || 0;
          phaseInfo.phase2Bonus = p2Res.tier ? computeBonusFromTier(p2Res.tier, c.pdt10DT, undefined, totalAgentIP) : 0;
          phaseInfo.phase2Tier = p2Res.tier;
        }
      }
      const secondaryCheck = secondaryFor(c.agentCode);
      const secondaryPassed = secondaryCheck.passed;
      const effectiveTier = secondaryPassed ? (phase2Date ? phaseInfo.phase1Tier || phaseInfo.phase2Tier : tier) : null;
      return {
        contract: c,
        cValue,
        tier,
        remaining,
        phaseInfo,
        secondaryCheck,
        secondaryPassed,
        effectiveTier,
      };
    })
    .sort((a, b) => {
      const valueDiff = b.cValue - a.cValue;
      if (valueDiff !== 0) return valueDiff;
      if (a.cValue === 0) {
        const aPA = isPAGroup(a.contract.nhom, a.contract.maNhom);
        const bPA = isPAGroup(b.contract.nhom, b.contract.maNhom);
        if (aPA !== bPA) return aPA ? 1 : -1;
      }
      return (a.contract.agentName || a.contract.agentCode).localeCompare(b.contract.agentName || b.contract.agentCode, 'vi');
    });
}

// ===== Stats summary =====
export interface ContestStats {
  totalFYP: number;
  totalBonus: number;
  achievedCount: number;
  notAchievedCount: number;
  filteredCount: number; // number of rows displayed
}

export function computeContestStats(
  displayContracts: Contract[],
  groupedData: GroupData[],
  tvvTotalRows: TVVTotalRow[],
  tvvPerContractRows: TVVPerContractRow[],
  config: ContestConfig,
  nydResultRows: NYDResultRow[] = [],
  tvvStructList: TVVStructMember[] = [],
  groupValueResolver?: (group: GroupData) => number
): ContestStats {
  const conditionType = config.conditionType;
  const targetType = config.targetType;
  const hideNotAchieved = config.hideNotAchieved ?? false;
  const usePhase2 = config.usePhase2 ?? false;

  const totalFYP = displayContracts.reduce((s, c) => s + c.pdt10DT, 0);
  let achievedCount = 0;
  let notAchievedCount = 0;
  let totalBonus = 0;
  let filteredCount = 0;

  if (targetType === 'nhom') {
    const groups = [...groupedData];
    for (const g of groups) {
      let value: number;
      if (groupValueResolver) value = groupValueResolver(g);
      else if (conditionType === 'pass_count_ip_afyp' || conditionType === 'pass_count_contracts') {
        value = getGroupTVVPassCountIPAFYP(g, displayContracts, [], config, tvvStructList);
      }
      else if (isActivityRoundMode(conditionType)) value = g.activityRounds;
      else if (conditionType === 'total_afyp' || conditionType === 'per_contract_afyp') value = g.totalAFYP;
      else value = g.totalFYP;
      const { tier } = isActivityRoundMode(conditionType)
        ? calculateActivityRoundBonusWithTiers(value, config.bonusTiers)
        : calculateBonusWithTiers(value, config.bonusTiers);
      const secondaryCheck = evaluateSecondaryConditions(g.contracts, config, tvvStructList);
      const phase = usePhase2 && config.phase2StartDate && !isTVVPassCountMode(conditionType)
        ? calculateEntityPhaseOutcome(g.contracts, config, tvvStructList) : null;
      const effectiveTier = phase ? phase.phase1Tier || phase.phase2Tier : secondaryCheck.passed ? tier : null;
      if (hideNotAchieved && !effectiveTier) continue;
      filteredCount++;
      if (effectiveTier) {
        achievedCount++;
        totalBonus += phase ? phase.phase1Bonus + phase.phase2Bonus : computeBonusFromTier(effectiveTier, g.totalFYP,
          (isActivityRoundMode(conditionType) || isTVVPassCountMode(conditionType)) ? value : undefined, g.totalFYP);
      } else notAchievedCount++;
    }
  } else if (isPerContractMode(conditionType) && targetType === 'tvv') {
    for (const row of tvvPerContractRows) {
      if (hideNotAchieved && !row.effectiveTier) continue;
      if (!row.contract.nhom && !row.contract.maNhom) continue;
      filteredCount++;
      if (row.effectiveTier) {
        achievedCount++;
        if (usePhase2) {
          totalBonus += row.phaseInfo.phase1Bonus + row.phaseInfo.phase2Bonus;
        } else {
          const agentContracts = displayContracts.filter(contract => contract.agentCode === row.contract.agentCode);
          const totalAgentIP = agentContracts.reduce((sum, contract) => sum + contract.pdt10DT, 0);
          totalBonus += computeBonusFromTier(row.effectiveTier, row.contract.pdt10DT, undefined, totalAgentIP);
        }
      } else {
        notAchievedCount++;
      }
    }
  } else if (targetType === 'tvv') {
    // total mode
    for (const row of tvvTotalRows) {
      const agentContracts = displayContracts.filter((c) => c.agentCode === row.agent.agentCode);
      const secondaryCheck = evaluateSecondaryConditions(agentContracts, config, tvvStructList);
      const effectiveTier = secondaryCheck.passed ? row.tier : null;
      if (hideNotAchieved && !effectiveTier) continue;
      if (!row.agent.nhom && !row.agent.maNhom) continue;
      filteredCount++;
      if (effectiveTier) {
        achievedCount++;
        if (usePhase2) {
          totalBonus += row.phaseInfo.phase1Bonus + row.phaseInfo.phase2Bonus;
        } else {
          const totalAgentIP = agentContracts.reduce((sum, contract) => sum + contract.pdt10DT, 0);
          totalBonus += computeBonusFromTier(effectiveTier, totalAgentIP, isActivityRoundMode(conditionType) ? row.value : undefined, totalAgentIP);
        }
      } else {
        notAchievedCount++;
      }
    }
  } else if (targetType === 'nyd') {
    const structureStartDates = buildStructureStartDateMap(tvvStructList);
    const phase2Start = usePhase2 && config.phase2StartDate ? new Date(config.phase2StartDate) : null;
    const phase1Contracts = phase2Start
      ? displayContracts.filter(contract => new Date(contract.effectiveDate) < phase2Start)
      : [];
    const phase2Contracts = phase2Start
      ? displayContracts.filter(contract => new Date(contract.effectiveDate) >= phase2Start)
      : [];
    const threshold = isStandardMode(conditionType) ? config.luotHDCTThreshold : config.luotHDThreshold;
    for (const row of nydResultRows) {
      if (phase2Start) {
        const phase1 = calculateNYDPhaseOutcome(
          phase1Contracts, row.nyd.nydCode, config.bonusTiers, conditionType,
          config.includeIndividualNTD ?? false, threshold, config.tvv90MaxMonths,
          config.tvv90MinIP, structureStartDates, config.recruitedAgentScope, displayContracts, scopeDateRangeOf(config),
        );
        const phase2 = calculateNYDPhaseOutcome(
          phase2Contracts, row.nyd.nydCode, config.bonusTiers2, conditionType,
          config.includeIndividualNTD ?? false, threshold, config.tvv90MaxMonths,
          config.tvv90MinIP, structureStartDates, config.recruitedAgentScope, displayContracts, scopeDateRangeOf(config),
        );
        const phaseAchieved = row.secondaryPassed && Boolean(phase1.tier || phase2.tier);
        if (hideNotAchieved && !phaseAchieved) continue;
        filteredCount++;
        if (phaseAchieved) achievedCount++;
        else notAchievedCount++;
        if (row.secondaryPassed) totalBonus += phase1.bonus + phase2.bonus;
      } else if (row.effectiveTier) {
        filteredCount++;
        achievedCount++;
        totalBonus += computeBonusFromTier(
          row.effectiveTier,
          row.nyd.contracts.reduce((sum, contract) => sum + contract.pdt10DT, 0),
          isActivityRoundMode(conditionType) ? row.value : row.nyd.recruitCount,
          row.nyd.contracts.reduce((sum, contract) => sum + contract.pdt10DT, 0)
        );
      } else {
        if (hideNotAchieved) continue;
        filteredCount++;
        notAchievedCount++;
      }
    }
  }

  return { totalFYP, totalBonus, achievedCount, notAchievedCount, filteredCount };
}

// ===== NYD data computation (extracted from thi-dua-chau/page.tsx) =====
// Compute NTD list with recruitCount / recruitFYP / ownFYP for targetType='nyd'.
// Used by SavedContestInline to render NYD table (previously "chưa hỗ trợ").
//
// Logic:
//   - For activity_round modes: recruitCount = tổng lượt HĐ của TVV do NTD tuyển
//     (lọc TVVm / TVV90 theo conditionType)
//   - For total modes: recruitCount = số TVV do NTD tuyển có FYP ≥ luotHDThreshold
//   - ownFYP = FYP cá nhân của NTD (chỉ tính vào value khi includeIndividualNTD=true)
//   - value = isActivityMode ? recruitCount : (recruitFYP + (includeIndividualNTD ? ownFYP : 0))
export function computeNYDData(
  displayContracts: Contract[],
  config: ContestConfig,
  recruiterList: RecruiterMember[],
  staffList: StaffMember[],
  tvvStructList?: TVVStructMember[]
): NYDData[] {
  if (config.targetType !== 'nyd') return [];
  const conditionType = config.conditionType;
  const subjectCodes = config.participants;
  const luotHDThreshold = config.luotHDThreshold ?? 3_000_000;
  const luotHDCTThreshold = config.luotHDCTThreshold ?? 12_000_000;
  const tvv90MaxMonths = config.tvv90MaxMonths ?? 3;
  const tvv90MinIP = config.tvv90MinIP ?? 12_000_000;
  const isAFYP = conditionType === 'total_afyp' || conditionType === 'per_contract_afyp';
  const isActivityMode = isActivityRoundMode(conditionType);
  const luotThreshold = isStandardMode(conditionType) ? luotHDCTThreshold : luotHDThreshold;
  const structureStartDates = buildStructureStartDateMap(tvvStructList);

  const nydMap = new Map<string, NYDData>();
  const eligibleRecruiters = recruiterList.filter(person => !norm(person.nhom || '').toLowerCase().includes('dso'));

  // Step 1: Load NTD from Recruiter table (or subjectCodes)
  if (subjectCodes.length > 0) {
    for (const r of eligibleRecruiters) {
      if (subjectCodes.some(value => normalizeAgentCode(value) === normalizeAgentCode(r.agentCode) || norm(value) === norm(r.agentName))) {
        nydMap.set(r.agentCode, {
          nydCode: r.agentCode,
          nydName: r.agentName,
          nhom: r.nhom,
          position: r.position || '',
          startDate: r.startDate,
          recruitCount: 0,
          recruitFYP: 0,
          ownFYP: 0,
          ownActivityRounds: 0,
          contracts: [],
        });
      }
    }
    // Add NTD from subjectCodes not in recruiterList
    for (const code of subjectCodes) {
      const codeLower = norm(code).toLowerCase();
      const found = Array.from(nydMap.values()).some(person => norm(person.nydCode).toLowerCase() === codeLower || norm(person.nydName).toLowerCase() === codeLower);
      if (!found) {
        const staff = staffList.find(
          (s) =>
            s.agentCode.toLowerCase() === codeLower ||
            norm(s.agentName || '').toLowerCase() === codeLower
        );
        if (!staff || norm(staff.nhom || '').toLowerCase().includes('dso')) continue;
        nydMap.set(staff.agentCode, {
          nydCode: staff?.agentCode || code,
          nydName: staff?.agentName || code,
          nhom: staff?.nhom || '',
          position: staff?.position || '',
          startDate: staff?.startDate || null,
          recruitCount: 0,
          recruitFYP: 0,
          ownFYP: 0,
          ownActivityRounds: 0,
          contracts: [],
        });
      }
    }
  } else {
    // No subject codes → all recruiters
    for (const r of eligibleRecruiters) {
      nydMap.set(r.agentCode, {
        nydCode: r.agentCode,
        nydName: r.agentName,
        nhom: r.nhom,
        position: r.position || '',
        startDate: r.startDate,
        recruitCount: 0,
        recruitFYP: 0,
        ownFYP: 0,
        ownActivityRounds: 0,
        contracts: [],
      });
    }
  }

  const summarizeAgents = (sourceContracts: Contract[]) => {
    // Step 2: Build FYP lookup by agentCode
    const agentFYPLookup = new Map<
      string,
      { totalFYP: number; totalAFYP: number; activityRounds: number }
    >();
    for (const c of sourceContracts) {
      const key = normalizeAgentCode(c.agentCode);
      if (!key) continue;
      const existing = agentFYPLookup.get(key);
      if (existing) {
        existing.totalFYP += c.pdt10DT;
        existing.totalAFYP += c.afyp;
      } else {
        agentFYPLookup.set(key, {
          totalFYP: c.pdt10DT,
          totalAFYP: c.afyp,
          activityRounds: 0,
        });
      }
    }
    // Calculate activityRounds per agent
    const agentContractsMap = new Map<string, Contract[]>();
    for (const c of sourceContracts) {
      const key = normalizeAgentCode(c.agentCode);
      if (!key) continue;
      if (!agentContractsMap.has(key)) agentContractsMap.set(key, []);
      agentContractsMap.get(key)!.push(c);
    }
    for (const [key, cList] of agentContractsMap) {
      const data = agentFYPLookup.get(key);
      if (data)
        data.activityRounds = calculateLuot(
          cList.map(row => ({ ...row, agentCode: normalizeAgentCode(row.agentCode) })),
          luotThreshold,
          conditionType,
          tvv90MaxMonths,
          tvv90MinIP,
          structureStartDates
        );
    }

    return agentFYPLookup;
  };

  // Step 3: For each NTD, find recruited TVV and compute recruit data
  // pass_count_tvvm_nyd: TVVm (định nghĩa mới) = TVV do NTD tuyển có ngày BĐLV trong năm tvvmStartYear,
  // được đếm khi Tổng IP trong kỳ >= secondaryIPMin. Nguồn TVVm = DS TVV (maTVVTuyendung + ngayBatDau).
  const isTVVmNydCount = conditionType === 'pass_count_tvvm_nyd';
  const tvvmNydStartYear = config.tvvmStartYear ?? 2026;
  const tvvmNydIPMin = config.secondaryIPMin ?? 0;
  const displayTotalsByAgent = new Map<string, { ip: number; afyp: number }>();
  for (const c of displayContracts) {
    const key = normalizeAgentCode(c.agentCode);
    if (!key) continue;
    const total = displayTotalsByAgent.get(key) || { ip: 0, afyp: 0 };
    total.ip += c.pdt10DT;
    total.afyp += c.afyp;
    displayTotalsByAgent.set(key, total);
  }
  for (const [nydCode, nyd] of nydMap) {
    if (isTVVmNydCount) {
      let tvvmPassCount = 0;
      const tvvmPassingContracts: Contract[] = [];
      const seenTvvmCodes = new Set<string>();
      for (const member of (tvvStructList || [])) {
        if (normalizeAgentCode(member.maTVVTuyendung) !== normalizeAgentCode(nydCode)) continue;
        if (String(member.ghiChu || '').trim().toLowerCase() === 'x') continue;
        const joinedAt = dateOnlyTime(member.ngayBatDau);
        if (joinedAt === null) continue;
        // Phạm vi: 'tvvm' = TVVm ≤ 12 tháng; 'date_range' = ngày BĐLV trong khoảng từ → đến; mặc định = năm BĐLV cấu hình
        if (config.recruitedAgentScope === 'tvvm') {
          if (!isTVVm(member.ngayBatDau)) continue;
        } else if (config.recruitedAgentScope === 'date_range') {
          const rangeFrom = dateOnlyTime(config.recruitedAgentDateFrom ?? null);
          const rangeTo = dateOnlyTime(config.recruitedAgentDateTo ?? null);
          if (rangeFrom !== null && joinedAt < rangeFrom) continue;
          if (rangeTo !== null && joinedAt > rangeTo) continue;
        } else if (new Date(joinedAt).getUTCFullYear() !== tvvmNydStartYear) continue;
        const code = normalizeAgentCode(member.agentCode);
        if (!code || seenTvvmCodes.has(code)) continue;
        seenTvvmCodes.add(code);
        if ((displayTotalsByAgent.get(code)?.ip || 0) < tvvmNydIPMin) continue;
        tvvmPassCount++;
        for (const c of displayContracts) {
          if (normalizeAgentCode(c.agentCode) === code) tvvmPassingContracts.push(c);
        }
      }
      nyd.recruitCount = tvvmPassCount;
      nyd.recruitFYP = 0;
      nyd.ownFYP = 0;
      nyd.ownActivityRounds = 0;
      nyd.contracts = tvvmPassingContracts;
      continue;
    }
    const recruitedContracts = filterRecruitedContractsByScope(
      displayContracts,
      nydCode,
      config.recruitedAgentScope,
      structureStartDates,
      scopeDateRangeOf(config)
    );
    const agentFYPLookup = summarizeAgents(recruitedContracts);

    if (isActivityMode) {
      let totalRounds = 0;
      let totalRecruitFYP = 0;
      let recruitedAgents = new Set(recruitedContracts.map((c) => normalizeAgentCode(c.agentCode)));
      // Filter TVVm if mode is TVVm
      if (isTVVmMode(conditionType)) {
        recruitedAgents = new Set(
          [...recruitedAgents].filter((agentCode) => {
            const structureStartDate = structureStartDates.get(normalizeAgentCode(agentCode));
            return isTVVm(structureStartDate || null);
          })
        );
      }
      // Filter TVV90 if mode is TVV90
      if (conditionType === 'activity_round_tvv90') {
        recruitedAgents = new Set(
          [...recruitedAgents].filter((agentCode) => {
            const contract = recruitedContracts.find((c) => normalizeAgentCode(c.agentCode) === agentCode);
            return contract
              ? isTVV90Agent(recruitedContracts.map(row => ({ ...row, agentCode: normalizeAgentCode(row.agentCode) })), agentCode, tvv90MaxMonths, tvv90MinIP, structureStartDates.get(normalizeAgentCode(agentCode)))
              : false;
          })
        );
      }
      for (const agentCode of recruitedAgents) {
        const rv = agentFYPLookup.get(agentCode);
        if (rv) {
          totalRounds += rv.activityRounds;
          totalRecruitFYP += rv.totalFYP;
        }
      }
      nyd.recruitCount = totalRounds;
      nyd.recruitFYP = totalRecruitFYP;
    } else {
      // NTD FYP mode: get FYP from agentFYPLookup
      let recruitCount = 0;
      let recruitFYP = 0;
      const recruitedAgents = new Set(recruitedContracts.map((c) => normalizeAgentCode(c.agentCode)));
      for (const agentCode of recruitedAgents) {
        const rv = agentFYPLookup.get(agentCode);
        const agentFYP = rv ? (isAFYP ? rv.totalAFYP : rv.totalFYP) : 0;
        if (agentFYP >= luotHDThreshold) recruitCount++;
        recruitFYP += agentFYP;
      }
      nyd.recruitCount = recruitCount;
      nyd.recruitFYP = recruitFYP;
    }

    // Disabled personal contributions must never enter entity contracts or bonus bases.
    const ownContracts = config.includeIndividualNTD
      ? displayContracts.filter(row => normalizeAgentCode(row.agentCode) === normalizeAgentCode(nydCode))
      : [];
    const ownRevenue = summarizeAgents(ownContracts).get(normalizeAgentCode(nydCode));
    nyd.ownFYP = ownRevenue ? (isAFYP ? ownRevenue.totalAFYP : ownRevenue.totalFYP) : 0;
    nyd.ownActivityRounds = ownRevenue?.activityRounds ?? 0;
    nyd.contracts = [...recruitedContracts, ...ownContracts];
  }

  return Array.from(nydMap.values());
}

// ===== NYD result rows (with tier + value) =====
export interface NYDResultRow {
  nyd: NYDData;
  value: number;
  tier: BonusTier | null;
  tierIndex: number;
  remaining: number | null;
  secondaryCheck: SecondaryConditionResult;
  secondaryPassed: boolean;
  effectiveTier: BonusTier | null;
}

export function computeNYDResultRows(
  nydData: NYDData[],
  config: ContestConfig,
  tvvStructList: TVVStructMember[] = []
): NYDResultRow[] {
  if (config.targetType !== 'nyd') return [];
  const conditionType = config.conditionType;
  const isActivityMode = isActivityRoundMode(conditionType);
  const includeIndividualNTD = config.includeIndividualNTD ?? false;
  const bonusTiers = config.bonusTiers;

  return nydData
    .map((n) => {
      const value = conditionType === 'pass_count_tvvm_nyd'
        ? n.recruitCount
        : isActivityMode
          ? n.recruitCount + (includeIndividualNTD ? n.ownActivityRounds : 0)
          : n.recruitFYP + (includeIndividualNTD ? n.ownFYP : 0);
      const { tier, tierIndex } = calculateBonusWithTiers(value, bonusTiers);
      const remaining = getRemainingToNextTier(value, bonusTiers);
      const entityContracts = conditionType === 'pass_count_tvvm_nyd'
        ? n.contracts
        : getNYDContributingContracts(n.contracts, n.nydCode, includeIndividualNTD, config.recruitedAgentScope, buildStructureStartDateMap(tvvStructList), scopeDateRangeOf(config));
      const secondaryCheck = evaluateSecondaryConditions(entityContracts, config, tvvStructList);
      const secondaryPassed = secondaryCheck.passed;
      const phase = config.usePhase2 && config.phase2StartDate ? calculateEntityPhaseOutcome(entityContracts, config, tvvStructList, n.nydCode) : null;
      const effectiveTier = phase ? phase.phase1Tier || phase.phase2Tier : secondaryPassed ? tier : null;
      return { nyd: n, value, tier, tierIndex, remaining, secondaryCheck, secondaryPassed, effectiveTier };
    })
    .sort((a, b) => b.value - a.value);
}

// ===== Group TVV pass count for 'pass_count_ip_afyp' mode =====
// Count TVV in group meeting BOTH:
//   - totalIP (pdt10DT) >= config.secondaryIPMin
//   - totalAFYP >= config.secondaryAFYPMin
// TVV list = unique agentCodes from displayContracts in group + staff in group
// (mimics thi-dua-chau/page.tsx getGroupTVVPassCountIPAFYP)
export function getGroupTVVPassCountIPAFYP(
  g: GroupData,
  displayContracts: Contract[],
  staffList: StaffMember[],
  config: ContestConfig,
  tvvStructList: TVVStructMember[] = []
): number {
  if (config.conditionType === 'pass_count_contracts') return getGroupTVVContractDetails(g, displayContracts, staffList, config, tvvStructList).length;
  if (config.conditionType !== 'pass_count_ip_afyp') return 0;
  const tnAgentCode = g.leader?.agentCode || '';
  const includeTNInPassCount = config.includeTNInPassCount ?? false;
  const passCountIPMin = config.secondaryIPMin ?? 0;
  const passCountAFYPMin = config.secondaryAFYPMin ?? 0;

  const agentCodes = getGroupTVVAgentCodes(g, displayContracts, staffList, tvvStructList);

  const totalsByAgent = new Map<string, { ip: number; afyp: number }>();
  for (const contract of displayContracts) {
    const total = totalsByAgent.get(contract.agentCode) || { ip: 0, afyp: 0 };
    total.ip += contract.pdt10DT;
    total.afyp += contract.afyp;
    totalsByAgent.set(contract.agentCode, total);
  }
  let count = 0;
  for (const code of agentCodes) {
    if (!includeTNInPassCount && tnAgentCode && code === tnAgentCode) continue;
    const total = totalsByAgent.get(code);
    if ((total?.ip || 0) >= passCountIPMin && (total?.afyp || 0) >= passCountAFYPMin) count++;
  }
  return count;
}

/**
 * Tính kết quả chương trình TVV tham chiếu đúng MỘT lần cho toàn bộ TVV.
 * Kết quả dùng lại trong từng nhóm/thống kê/bảng; tránh lọc & tính toàn bộ
 * dữ liệu hàng trăm/ngàn lần gây treo UI khi chọn điều kiện đếm TVV đạt.
 * Tập mã rỗng khi không có chương trình hợp lệ hoặc không đủ dữ liệu.
 */
export function getReferenceContestPassingAgentCodes(
  rawReferenceContest: any,
  allContracts: Contract[],
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  tvvStructList: TVVStructMember[] = [],
  priorityAgentCodes?: ReadonlySet<string>,
): Set<string> {
  const passing = new Set<string>();
  if (!rawReferenceContest) return passing;
  const referenceConfig = parseContestConfig(rawReferenceContest);
  if (referenceConfig.targetType !== 'tvv' || isTVVPassCountMode(referenceConfig.conditionType)) return passing;

  const dateFiltered = filterContractsByContest(allContracts, referenceConfig);
  const display = filterDisplayContracts(
    dateFiltered, referenceConfig, staffList, recruiterList, tvvStructList,
  );

  if (isPerContractMode(referenceConfig.conditionType)) {
    for (const row of computeTVVPerContractRows(display, referenceConfig, tvvStructList)) {
      if (row.effectiveTier) passing.add(row.contract.agentCode);
    }
    return passing;
  }

  const contractsByAgent = new Map<string, Contract[]>();
  for (const contract of display) {
    const found = contractsByAgent.get(contract.agentCode);
    if (found) found.push(contract);
    else contractsByAgent.set(contract.agentCode, [contract]);
  }
  const secondaryPassCache = new Map<string, boolean>();
  for (const row of computeTVVTotalRows(
    display, referenceConfig, staffList, recruiterList, tvvStructList, priorityAgentCodes,
  )) {
    if (!row.tier || !row.agent.agentCode) continue;
    const code = row.agent.agentCode;
    let passed = secondaryPassCache.get(code);
    if (passed === undefined) {
      passed = evaluateSecondaryConditions(
        contractsByAgent.get(code) || [], referenceConfig, tvvStructList,
      ).passed;
      secondaryPassCache.set(code, passed);
    }
    if (passed) passing.add(code);
  }
  return passing;
}

/** Backward-compatible single-TVV query; prefer the batched set above for groups. */
export function doesTVVPassReferenceContest(
  agentCode: string,
  rawReferenceContest: any,
  allContracts: Contract[],
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  tvvStructList: TVVStructMember[] = [],
  priorityAgentCodes?: ReadonlySet<string>
): boolean {
  if (!agentCode) return false;
  return getReferenceContestPassingAgentCodes(
    rawReferenceContest, allContracts, staffList, recruiterList,
    tvvStructList, priorityAgentCodes,
  ).has(agentCode);
}

/** Danh sách TVV của nhóm luôn ưu tiên nguồn Cấu trúc; chỉ fallback khi nguồn này trống. */
export function getGroupTVVAgentCodes(
  group: GroupData,
  allContracts: Contract[],
  staffList: StaffMember[],
  tvvStructList: TVVStructMember[] = []
): string[] {
  if (group.memberAgentCodes) return [...group.memberAgentCodes];
  const sameGroup = (value?: string | null) =>
    norm(value || '').toLowerCase() === norm(group.maNhom || '').toLowerCase();
  const codes = new Set<string>();

  if (tvvStructList.length > 0) {
    for (const member of tvvStructList) {
      if (member.agentCode && sameGroup(member.maBanNhom)) codes.add(member.agentCode);
    }
  } else {
    for (const contract of allContracts) {
      if (contract.agentCode && sameGroup(contract.maNhom)) codes.add(contract.agentCode);
    }
    for (const member of staffList) {
      if (member.agentCode && sameGroup(member.maNhom)) codes.add(member.agentCode);
    }
  }
  return Array.from(codes);
}

export function getGroupTVVPassCountForReference(
  group: GroupData,
  rawReferenceContest: any,
  allContracts: Contract[],
  staffList: StaffMember[],
  recruiterList: RecruiterMember[],
  tvvStructList: TVVStructMember[] = [],
  includeLeader = false,
  priorityAgentCodes?: ReadonlySet<string>
): number {
  if (!rawReferenceContest) return 0;
  const passing = getReferenceContestPassingAgentCodes(
    rawReferenceContest, allContracts, staffList, recruiterList, tvvStructList, priorityAgentCodes,
  );
  const leaderCode = group.leader?.agentCode || '';
  return getGroupTVVAgentCodes(group, allContracts, staffList, tvvStructList)
    .filter((agentCode) => (includeLeader || !leaderCode || agentCode !== leaderCode) && passing.has(agentCode)).length;
}



/** One TVV is counted once after enough distinct HĐ individually meet BOTH thresholds.
 * Rows without a contract number remain separate using their source row identity.
 */
export function getTVVQualifyingContractMap(
  contracts: Contract[], ipMin: number, afypMin: number, minimumContracts: number,
): Map<string, Contract[]> {
  const byAgent = new Map<string, Map<string, Contract>>();
  for (const [index, contract] of contracts.entries()) {
    if (!contract.agentCode || !Number.isFinite(contract.pdt10DT) || !Number.isFinite(contract.afyp)
      || contract.pdt10DT < ipMin || contract.afyp < afypMin) continue;
    const rows = byAgent.get(contract.agentCode) || new Map<string, Contract>();
    const key = contract.contractNumber?.trim() || contract.id || `row:${index}`;
    if (!rows.has(key)) rows.set(key, contract);
    byAgent.set(contract.agentCode, rows);
  }
  const passing = new Map<string, Contract[]>();
  const required = Math.max(1, Math.floor(Number(minimumContracts) || 2));
  for (const [code, rows] of byAgent) {
    if (rows.size >= required) passing.set(code, [...rows.values()].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate)));
  }
  return passing;
}

export function getGroupTVVContractDetails(
  group: GroupData, contracts: Contract[], staff: StaffMember[],
  config: Pick<ContestConfig, 'secondaryIPMin' | 'secondaryAFYPMin' | 'tvvContractCountMin' | 'includeTNInPassCount'>,
  structure: TVVStructMember[] = [],
): { agentCode: string; contracts: Contract[] }[] {
  return getGroupTVVContractProgress(group, contracts, staff, config, structure)
    .filter(agent => agent.qualified)
    .map(({ agentCode, contracts }) => ({ agentCode, contracts }));
}

/** Display every TVV with at least one valid HĐ, without adding pending TVV to rewards. */
export function getGroupTVVContractProgress(
  group: GroupData, contracts: Contract[], staff: StaffMember[],
  config: Pick<ContestConfig, 'secondaryIPMin' | 'secondaryAFYPMin' | 'tvvContractCountMin' | 'includeTNInPassCount'>,
  structure: TVVStructMember[] = [],
): { agentCode: string; contracts: Contract[]; qualified: boolean }[] {
  const qualifying = getTVVQualifyingContractMap(contracts, config.secondaryIPMin ?? 0,
    config.secondaryAFYPMin ?? 0, 1);
  const required = Math.max(1, Math.floor(Number(config.tvvContractCountMin) || 2));
  const members = new Set(getGroupTVVAgentCodes(group, contracts, staff, structure));
  if (config.includeTNInPassCount && group.leader?.agentCode) members.add(group.leader.agentCode);
  return [...members].filter(code => (config.includeTNInPassCount || code !== group.leader?.agentCode) && qualifying.has(code))
    .map(agentCode => ({ agentCode, contracts: qualifying.get(agentCode)!, qualified: qualifying.get(agentCode)!.length >= required }))
    .sort((a, b) => Number(b.qualified) - Number(a.qualified)
      || (!a.qualified ? b.contracts.length - a.contracts.length : 0)
      || (a.contracts[0].agentName || a.agentCode).localeCompare(b.contracts[0].agentName || b.agentCode, 'vi', { sensitivity: 'base' })
      || a.agentCode.localeCompare(b.agentCode));
}

/** Pending note shows the number of valid contracts already held by this TVV. */
export function formatTVVContractProgressNote(count: number, qualified: boolean): string {
  return qualified ? '' : `- ${String(count).padStart(2, '0')} HĐ`;
}
