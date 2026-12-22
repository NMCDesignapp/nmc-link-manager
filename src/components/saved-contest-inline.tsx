'use client';

// nmc-contest-top-eligibility-v1

// nmc-contest-combined-top-ranking-v2

// nmc-contest-combined-top-ranking-v1

/**
 * SavedContestInline — Hiển thị kết quả chi tiết của 1 saved contest
 * trực tiếp trong trang Quản Lý (mục Sao Việt), KHÔNG dùng iframe.
 *
 * Cách hoạt động:
 *   1. Lấy saved contest object (đã parse thành ContestConfig)
 *   2. Lấy contracts / staff / recruiters từ useAppData()
 *   3. Tính toán kết quả bằng contest-calculator (cùng logic với Trang Thi Đua)
 *   4. Render bảng chi tiết theo targetType × conditionType, bọc trong
 *      renderSaovietDetailShell để có filter + footer + responsive CSS
 *      đồng nhất với 3 chương trình ca-nhan / tn-ktm / tn-td.
 *
 * Bảng được render theo đúng logic của Trang Thi Đua (thi-dua-chau/page.tsx)
 * để kết quả khớp 100% với popup "Kết quả chi tiết" trên trang đó.
 */

import { RegisteredTargetResults } from '@/components/registered-target-contest';
import { TVVContractCountTable } from '@/components/tvv-contract-count-table';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { Trophy, Search, ChevronDown, ChevronRight, X, Award, Gift, Percent, FileDown, Crown, Medal, LoaderCircle, Camera } from 'lucide-react';
import { useAppData } from '@/lib/app-data-context';
import { buildCombinedTopRanking, passesCombinedTopEligibility, supportsCombinedTopRanking } from '@/lib/contest-combined-top-ranking';
import { achievedFirstThenIp, usesMienTayDaySongTvvOrder } from '@/lib/contest-result-order';
import {
  ContestConfig,
  Contract,
  StaffMember,
  RecruiterMember,
  TVVStructMember,
  BonusTier,
  GroupData,
  NYDData,
  NYDResultRow,
  parseContestConfig,
  filterContractsByContest,
  filterDisplayContracts,
  matchesContestGroupFilter,
  computeGroupedData,
  computeTVVTotalRows,
  computeTVVPerContractRows,
  computeContestStats,
  computeNYDData,
  getNYDContributingContracts,
  computeNYDResultRows,
  evaluateSecondaryConditions,
  getGroupTVVAgentCodes,
  getReferenceContestPassingAgentCodes,
  getGroupTVVPassCountIPAFYP,
  calculateEntityPhaseOutcome,
  calculateNYDPhaseOutcome,
  calculateBonusWithTiers,
  getRemainingToNextTier,
  calculateActivityRoundBonusWithTiers,
  calculateLuot,
  buildStructureStartDateMap,
  computeBonusFromTier,
  computeBonusFromContracts,
  isActivityRoundMode,
  isPerContractMode,
  isTotalMode,
  isTVVPassCountMode,
  isStandardMode,
  isTVVmMode,
  isTopNMode,
  hasPercentBonus,
  usesPerContractIPPercentReward,
  formatContestConditionValue,
  formatContestConditionProgress,
  formatSecondaryConditionDeficit,
  formatCurrency,
  formatNumber,
  formatDate,
  formatBonusAmountFromContracts,
  formatRate,
  getConditionLabel,
  getTargetLabel,
  norm,
  type TVVTotalRow,
  type TVVPerContractRow,
} from '@/lib/contest-calculator';

interface SavedContestInlineProps {
  /** Raw saved contest object (from /api/contests). Will be parsed internally. */
  contest: any;
  /** Optional: child render-prop or shell function — if you want to wrap with
   *  renderSaovietDetailShell from parent, pass tableJsx via this. Unused here
   *  because this component renders its own shell-agnostic table block. */
}

// ============================================================
// Helper: build a row phase bonus for TVV total rows (already
// computed in calculator — re-exported here just for clarity).
// ============================================================

// ============================================================
// Main component
// ============================================================
export const SavedContestInline: React.FC<SavedContestInlineProps> = ({ contest }) => {
  const { data: appData, isLoading, isReloading } = useAppData();
  // nmc-multi-group-filter-v1
  // nmc-multi-group-filter-ux-v1
  const [nhomFilter, setNhomFilter] = useState<string[]>([]);
  // nmc-saved-contest-multigroup-filter-fix-v1
  const [nameFilter, setNameFilter] = useState('');
  const exportPosterRef = useRef<HTMLDivElement>(null);
  const exportTableRef = useRef<HTMLDivElement>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingImages, setExportingImages] = useState(false);
  // Danh sáº¡ch card táº£i nhanh khÃ´ng kÃ¨m base64 poster. Khi má»Ÿ chi tiáº¿t,
  // láº¥y poster cá»§a Ä‘Ãºng chÆ°Æ¡ng trÃ¬nh nÃ y tá»« server Ä‘á»ƒ khÃ´ng bao giá» máº¥t áº£nh.
  const suppliedPosterUrl = contest?.posterUrl || '';
  const [fetchedPoster, setFetchedPoster] = useState<{ contestId: string; url: string } | null>(null);
  const posterUrl = suppliedPosterUrl
    || (fetchedPoster && fetchedPoster.contestId === contest?.id ? fetchedPoster.url : '');

  useEffect(() => {
    if (suppliedPosterUrl) return;
    if (!contest?.id) return;
    const contestId = contest.id;
    let cancelled = false;
    fetch(`/api/contests?id=${encodeURIComponent(contestId)}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((detail) => {
        if (!cancelled) setFetchedPoster({ contestId, url: detail?.posterUrl || '' });
      })
      .catch(() => {
        if (!cancelled) setFetchedPoster({ contestId, url: '' });
      });
    return () => { cancelled = true; };
  }, [contest?.id, suppliedPosterUrl]);

  // Parse contest into config
  const config = useMemo<ContestConfig>(() => parseContestConfig(contest), [contest]);

  // Data from app context (cast to typed arrays)
  const allContracts = useMemo(() => [...(appData.contracts || []), ...(appData.carryoverContracts || [])] as Contract[], [appData.contracts, appData.carryoverContracts]);
  const staffList = (appData.staff || []) as StaffMember[];
  const recruiterList = useMemo(() => {
    const map = new Map<string, RecruiterMember>();
    for (const r of (appData.recruiters || []) as RecruiterMember[]) map.set(r.agentCode, r);
    for (const l of appData.leaders || []) if (l.agentCode && !map.has(l.agentCode)) map.set(l.agentCode, {
      ...l, startDate: l.startDate || l.ngayBatDau || null, position: l.position || l.chucVu || '',
    } as RecruiterMember);
    return [...map.values()];
  }, [appData.recruiters, appData.leaders]);
  // DS TVV (Cấu trúc) — cần cho filterByEffectiveDate mode và TopN mode
  const tvvStructList = (appData.structureTvv || []) as TVVStructMember[];
  const structureStartDates = useMemo(
    () => buildStructureStartDateMap(tvvStructList),
    [tvvStructList]
  );
  // DS TB/TN (Cấu trúc) — nguồn ĐÚNG cho danh sách nhóm thi đua
  const leadersList = (appData.leaders || []) as any[];
  // Ưu tiên TVV thuộc các Phòng đã khai báo trong Cấu trúc khi đồng điểm.
  const priorityTvvCodes = useMemo(() => {
    const phongCodes = new Set((appData.structurePhong || []).map((p: any) => p.maPhong).filter(Boolean));
    const adCodes = new Set((appData.structureAd || []).filter((ad: any) => phongCodes.has(ad.maPhong)).map((ad: any) => ad.maAD).filter(Boolean));
    const banNhomCodes = new Set((appData.structureBanNhom || []).filter((bn: any) => adCodes.has(bn.maAD)).map((bn: any) => bn.maBanNhom).filter(Boolean));
    return new Set(tvvStructList.filter((tvv: any) => banNhomCodes.has(tvv.maBanNhom)).map((tvv: any) => tvv.agentCode).filter(Boolean));
  }, [appData.structurePhong, appData.structureAd, appData.structureBanNhom, tvvStructList]);

  // Dùng cùng nguồn Cấu trúc như trang Thi đua để mọi TVV luôn có đúng nhóm.
  // Ưu tiên DS TVV → DS TB/TN → Nhân sự/NTD → dữ liệu hợp đồng.
  const resolveTvvGroup = useCallback((agentCode: string, fallbackNhom = '', fallbackMaNhom = '') => {
    const normalizedCode = norm(agentCode || '').toLowerCase();
    const clean = (value: unknown) => String(value ?? '').trim();
    const structureMember = tvvStructList.find(
      (item) => norm(item.agentCode || '').toLowerCase() === normalizedCode,
    );
    const leaderMember = leadersList.find(
      (item: any) => norm(item?.agentCode || '').toLowerCase() === normalizedCode,
    );
    const staffMember = staffList.find(
      (item) => norm(item.agentCode || '').toLowerCase() === normalizedCode,
    );
    const recruiterMember = recruiterList.find(
      (item) => norm(item.agentCode || '').toLowerCase() === normalizedCode,
    );

    const groupCode = clean(
      structureMember?.maBanNhom
      || leaderMember?.maNhom
      || leaderMember?.maBanNhom
      || leaderMember?.maDonVi
      || leaderMember?.maDV
      || staffMember?.maNhom
      || fallbackMaNhom,
    );
    const groupRecord = (appData.structureBanNhom || []).find(
      (item: any) => norm(item?.maBanNhom || '').toLowerCase() === norm(groupCode).toLowerCase(),
    );
    const groupName = clean(
      groupRecord?.tenBanNhom
      || leaderMember?.nhom
      || leaderMember?.tenBanNhom
      || leaderMember?.tenNhom
      || staffMember?.nhom
      || recruiterMember?.nhom
      || fallbackNhom
      || groupCode
      || 'CHƯA XÁC ĐỊNH',
    );

    const agentName = clean(
      structureMember?.agentName
      || staffMember?.agentName
      || leaderMember?.agentName
      || recruiterMember?.agentName,
    );

    return { groupName, groupCode: groupCode || groupName, agentName };
  }, [appData.structureBanNhom, leadersList, recruiterList, staffList, tvvStructList]);

  const isPAGroupLabel = useCallback((groupName: string, groupCode: string) => {
    const value = norm(`${groupName || ''} ${groupCode || ''}`).toUpperCase();
    return /(^|[\s_-])PA(?:[\s_-]|\d|$)/.test(value);
  }, []);

  // Step 1: filter contracts by contest dates
  const filteredContracts = useMemo(
    () => filterContractsByContest(allContracts, config),
    [allContracts, config]
  );

  // Step 2: filter by target (TVV / Nhóm / NTD) — pass tvvStructList for filterByEffectiveDate
  const displayContracts = useMemo(
    () => filterDisplayContracts(filteredContracts, config, staffList, recruiterList, tvvStructList, leadersList),
    [filteredContracts, config, staffList, recruiterList, tvvStructList, leadersList]
  );

  // Step 3: compute groupedData / tvvTotalRows / tvvPerContractRows / nydData
  const groupedData = useMemo(
    () => computeGroupedData(displayContracts, config, staffList, recruiterList, leadersList, tvvStructList),
    [displayContracts, config, staffList, recruiterList, leadersList, tvvStructList]
  );
  const tvvTotalRows = useMemo(() => {
    const rows = computeTVVTotalRows(
      displayContracts, config, staffList, recruiterList, tvvStructList, priorityTvvCodes,
    );
    return rows
      .map((row) => {
        const resolved = resolveTvvGroup(row.agent.agentCode, row.agent.nhom, row.agent.maNhom);
        return {
          ...row,
          agent: {
            ...row.agent,
            agentName: resolved.agentName || row.agent.agentName || row.agent.agentCode,
            nhom: resolved.groupName,
            maNhom: resolved.groupCode,
          },
        };
      })
      .sort((a, b) => {
        const valueDiff = b.value - a.value;
        if (valueDiff !== 0) return valueDiff;
        if (a.value === 0) {
          const aPA = isPAGroupLabel(a.agent.nhom, a.agent.maNhom);
          const bPA = isPAGroupLabel(b.agent.nhom, b.agent.maNhom);
          if (aPA !== bPA) return aPA ? 1 : -1;
        }
        const aPriority = priorityTvvCodes.has(a.agent.agentCode) ? 1 : 0;
        const bPriority = priorityTvvCodes.has(b.agent.agentCode) ? 1 : 0;
        if (aPriority !== bPriority) return bPriority - aPriority;
        return (a.agent.agentName || a.agent.agentCode).localeCompare(
          b.agent.agentName || b.agent.agentCode, 'vi',
        );
      });
  }, [displayContracts, config, staffList, recruiterList, tvvStructList, priorityTvvCodes, resolveTvvGroup, isPAGroupLabel]);

  const tvvPerContractRows = useMemo(() => {
    const rows = computeTVVPerContractRows(displayContracts, config, tvvStructList);
    return rows
      .map((row) => {
        const resolved = resolveTvvGroup(
          row.contract.agentCode, row.contract.nhom, row.contract.maNhom,
        );
        return {
          ...row,
          contract: {
            ...row.contract,
            agentName: resolved.agentName || row.contract.agentName || row.contract.agentCode,
            nhom: resolved.groupName,
            maNhom: resolved.groupCode,
          },
        };
      })
      .sort((a, b) => {
        const valueDiff = b.cValue - a.cValue;
        if (valueDiff !== 0) return valueDiff;
        if (a.cValue === 0) {
          const aPA = isPAGroupLabel(a.contract.nhom, a.contract.maNhom);
          const bPA = isPAGroupLabel(b.contract.nhom, b.contract.maNhom);
          if (aPA !== bPA) return aPA ? 1 : -1;
        }
        return (a.contract.agentName || a.contract.agentCode).localeCompare(
          b.contract.agentName || b.contract.agentCode, 'vi',
        );
      });
  }, [displayContracts, config, tvvStructList, resolveTvvGroup, isPAGroupLabel]);
  // NYD data — tính cho targetType='nyd' (trước đây báo "chưa hỗ trợ")
  const nydData = useMemo(
    () => computeNYDData(displayContracts, config, recruiterList, staffList, tvvStructList),
    [displayContracts, config, recruiterList, staffList, tvvStructList]
  );
  const nydResultRows = useMemo(
    () => computeNYDResultRows(nydData, config, tvvStructList),
    [nydData, config, tvvStructList]
  );

  const combinedTopRankByKey = useMemo(() => {
    if (!config.useTopRanking || !supportsCombinedTopRanking(config.conditionType)) return new Map();
    const passesSecondaryConditions = (rows: Contract[]) => evaluateSecondaryConditions(rows, config, tvvStructList).passed;
    const passesTopEligibility = (rows: Contract[], focusContract?: Contract) =>
      passesCombinedTopEligibility(config.topEligibilityType ?? 'none', config.topEligibilityMin ?? 0, rows, focusContract);
    const candidates: { key: string; value: number; qualified: boolean }[] = [];
    if (config.targetType === 'tvv' && isPerContractMode(config.conditionType)) {
      for (const row of tvvPerContractRows) {
        const agentRows = displayContracts.filter(contract => contract.agentCode === row.contract.agentCode);
        candidates.push({ key: `contract:${row.contract.id}`, value: row.cValue, qualified: Boolean(row.effectiveTier) && passesSecondaryConditions(agentRows) && passesTopEligibility(agentRows, row.contract) });
      }
    } else if (config.targetType === 'tvv') {
      for (const row of tvvTotalRows) {
        const agentRows = displayContracts.filter(contract => contract.agentCode === row.agent.agentCode);
        candidates.push({ key: `tvv:${row.agent.agentCode}`, value: row.value, qualified: Boolean(row.tier) && passesSecondaryConditions(agentRows) && passesTopEligibility(agentRows) });
      }
    } else if (config.targetType === 'nhom') {
      for (const group of groupedData) {
        const value = config.conditionType === 'total_afyp' || config.conditionType === 'per_contract_afyp' ? group.totalAFYP : group.totalFYP;
        const phase = config.usePhase2 && config.phase2StartDate ? calculateEntityPhaseOutcome(group.contracts, config, tvvStructList) : null;
        const tier = phase ? phase.phase1Tier || phase.phase2Tier : calculateBonusWithTiers(value, config.bonusTiers).tier;
        candidates.push({ key: `nhom:${group.maNhom}`, value, qualified: Boolean(tier) && passesSecondaryConditions(group.contracts || []) && passesTopEligibility(group.contracts || []) });
      }
    } else if (config.targetType === 'nyd') {
      for (const row of nydResultRows) {
        const personRows = getNYDContributingContracts(row.nyd.contracts, row.nyd.nydCode, config.includeIndividualNTD, config.recruitedAgentScope, structureStartDates);
        candidates.push({ key: `nyd:${row.nyd.nydCode}`, value: row.value, qualified: Boolean(row.effectiveTier) && passesSecondaryConditions(personRows) && passesTopEligibility(personRows) });
      }
    }
    return buildCombinedTopRanking(candidates, config.topN ?? 3, config.topRewardAmounts || []);
  }, [config, displayContracts, groupedData, tvvTotalRows, tvvPerContractRows, nydResultRows, tvvStructList]);

  const getCombinedTopNote = (key: string) => combinedTopRankByKey.get(key)?.note || '';

  const referenceContest = useMemo(
    () => (appData.contests || []).find((item: any) => item.id === config.referenceContestId) || null,
    [appData.contests, config.referenceContestId]
  );
  // Tránh tính lại kết quả CTĐK cho từng TVV/từng nhóm khi mở Sao Việt.
  const referencePassingCodes = useMemo(() => {
    if (config.conditionType !== 'tvv_pass_count' || !referenceContest) return new Set<string>();
    return getReferenceContestPassingAgentCodes(
      referenceContest, allContracts, staffList, recruiterList, tvvStructList, priorityTvvCodes,
    );
  }, [config.conditionType, referenceContest, allContracts, staffList, recruiterList, tvvStructList, priorityTvvCodes]);

  const referencePassCountByGroup = useMemo(() => {
    const counts = new Map<string, number>();
    if (config.conditionType !== 'tvv_pass_count' || !referenceContest) return counts;
    for (const group of groupedData) {
      const leaderCode = group.leader?.agentCode || '';
      let count = 0;
      for (const code of getGroupTVVAgentCodes(group, allContracts, staffList, tvvStructList)) {
        if (!(config.includeTNInPassCount ?? false) && leaderCode && code === leaderCode) continue;
        if (referencePassingCodes.has(code)) count++;
      }
      counts.set(group.maNhom, count);
    }
    return counts;
  }, [config.conditionType, config.includeTNInPassCount, referenceContest, referencePassingCodes, groupedData, allContracts, staffList, tvvStructList]);
  const resolveGroupMetricValue = useCallback((group: GroupData): number => {
    if (config.conditionType === 'tvv_pass_count') {
      return referencePassCountByGroup.get(group.maNhom) || 0;
    }
    if (config.conditionType === 'pass_count_ip_afyp' || config.conditionType === 'pass_count_contracts') {
      return getGroupTVVPassCountIPAFYP(group, displayContracts, staffList, config, tvvStructList);
    }
    if (isActivityRoundMode(config.conditionType)) return group.activityRounds;
    if (config.conditionType === 'total_afyp' || config.conditionType === 'per_contract_afyp') return group.totalAFYP;
    return group.totalFYP;
  }, [
    config,
    referencePassCountByGroup,
    displayContracts,
    staffList,
    tvvStructList,
  ]);

  // Step 4: stats summary
  const stats = useMemo(
    () =>
      computeContestStats(
        displayContracts,
        groupedData,
        tvvTotalRows,
        tvvPerContractRows,
        config,
        nydResultRows,
        tvvStructList,
        config.targetType === 'nhom' ? resolveGroupMetricValue : undefined
      ),
    [displayContracts, groupedData, tvvTotalRows, tvvPerContractRows, config, nydResultRows, tvvStructList, resolveGroupMetricValue]
  );

  // ===== Apply local filters (nhom + name) =====
  // Note: filter on top of computed results to keep calculator logic untouched
  const q = nameFilter.trim().toLowerCase();

  const safeExportName = useCallback((extension: string, page?: number) => {
    const base = String(config.title || 'ket_qua_thi_dua')
      .trim().replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ')
      .replace(/[. ]+$/g, '').slice(0, 110) || 'ket_qua_thi_dua';
    return `${base}${page ? `_${page}` : ''}.${extension}`;
  }, [config.title]);

  const handleExportExcel = useCallback(async () => {
    const table = exportTableRef.current?.querySelector('table');
    if (!table) return;
    setExportingExcel(true);
    try {
      const XLSX = await import('xlsx-js-style');
      const worksheet = XLSX.utils.table_to_sheet(table, { raw: true });
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1:A1');
      const widths: Array<{ wch: number }> = [];
      for (let column = range.s.c; column <= range.e.c; column += 1) {
        let maximum = 10;
        for (let row = range.s.r; row <= range.e.r; row += 1) {
          const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: column })];
          maximum = Math.max(maximum, String(cell?.v ?? '').length);
          if (!cell) continue;
          cell.s = row === range.s.r
            ? { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '047857' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: { top: { style: 'thin', color: { rgb: '065F46' } }, bottom: { style: 'thin', color: { rgb: '065F46' } }, left: { style: 'thin', color: { rgb: '065F46' } }, right: { style: 'thin', color: { rgb: '065F46' } } } }
            : { fill: { fgColor: { rgb: row % 2 ? 'FFFFFF' : 'ECFDF5' } }, alignment: { vertical: 'center', wrapText: false }, border: { top: { style: 'hair', color: { rgb: 'D1D5DB' } }, bottom: { style: 'hair', color: { rgb: 'D1D5DB' } }, left: { style: 'hair', color: { rgb: 'D1D5DB' } }, right: { style: 'hair', color: { rgb: 'D1D5DB' } } } };
        }
        widths.push({ wch: Math.min(36, maximum + 2) });
      }
      worksheet['!cols'] = widths;
      worksheet['!rows'] = [{ hpt: 34 }];
      worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };
      worksheet['!autofilter'] = { ref: worksheet['!ref'] || 'A1:A1' };
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Kết quả thi đua');
      XLSX.writeFile(workbook, safeExportName('xlsx'));
    } catch (error) {
      console.error('[saved-contest] Excel export failed:', error);
      window.alert('Không thể xuất Excel. Vui lòng thử lại.');
    } finally {
      setExportingExcel(false);
    }
  }, [safeExportName]);

  const handleExportImages = useCallback(async () => {
    const poster = exportPosterRef.current;
    const sourceTable = exportTableRef.current?.querySelector('table');
    if (!poster || !sourceTable) return;
    setExportingImages(true);
    const captureHost = document.createElement('div');
    captureHost.style.cssText = 'position:fixed;left:-100000px;top:0;z-index:-1;background:#fff;pointer-events:none;';
    document.body.appendChild(captureHost);
    try {
      const { getFontEmbedCSS, toBlob } = await import('html-to-image');
      const bodyRows = Array.from(sourceTable.querySelectorAll('tbody > tr'));
      const rowsPerImage = 20;
      const imageCount = Math.max(1, Math.min(2, Math.ceil(bodyRows.length / rowsPerImage)));
      const preserveAppearance = (source: Element, target: Element) => {
        if (source instanceof HTMLElement && target instanceof HTMLElement) {
          const style = window.getComputedStyle(source);
          for (const property of ['background-color', 'background-image', 'color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-align', 'vertical-align', 'white-space']) {
            target.style.setProperty(property, style.getPropertyValue(property), 'important');
          }
        }
        Array.from(source.children).forEach((child, index) => {
          if (target.children[index]) preserveAppearance(child, target.children[index]);
        });
      };
      for (let page = 0; page < imageCount; page += 1) {
        const root = document.createElement('div');
        root.style.cssText = 'width:max-content;min-width:1100px;background:#fff;font-family:Arial,"Segoe UI",sans-serif;';
        const posterClone = poster.cloneNode(true) as HTMLElement;
        posterClone.querySelectorAll('button').forEach(button => button.remove());
        posterClone.style.cssText += ';width:100%;height:310px;aspect-ratio:auto;overflow:hidden;';
        preserveAppearance(poster, posterClone);
        const tableClone = sourceTable.cloneNode(true) as HTMLTableElement;
        const clonedRows = Array.from(tableClone.querySelectorAll('tbody > tr'));
        clonedRows.forEach((row, index) => {
          if (index < page * rowsPerImage || index >= (page + 1) * rowsPerImage) row.remove();
        });
        preserveAppearance(sourceTable, tableClone);
        tableClone.style.setProperty('width', 'max-content', 'important');
        tableClone.style.setProperty('min-width', '1100px', 'important');
        tableClone.style.setProperty('table-layout', 'auto', 'important');
        tableClone.querySelectorAll<HTMLElement>('th,td').forEach(cell => {
          cell.style.setProperty('font-family', 'Arial,"Segoe UI",sans-serif', 'important');
          cell.style.setProperty('font-size', cell.tagName === 'TH' ? '16px' : '14px', 'important');
          cell.style.setProperty('line-height', '1.3', 'important');
          cell.style.setProperty('padding', cell.tagName === 'TH' ? '11px 9px' : '7px 9px', 'important');
          cell.style.setProperty('white-space', cell.tagName === 'TH' ? 'normal' : 'nowrap', 'important');
          cell.style.setProperty('max-width', 'none', 'important');
        });
        const tableFrame = document.createElement('div');
        tableFrame.style.cssText = 'width:max-content;min-width:1100px;overflow:visible;border:2px solid #047857;background:#fff;';
        tableFrame.appendChild(tableClone);
        root.append(posterClone, tableFrame);
        captureHost.appendChild(root);
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const width = Math.ceil(Math.max(1100, tableClone.scrollWidth, tableClone.getBoundingClientRect().width));
        root.style.width = `${width}px`;
        posterClone.style.width = `${width}px`;
        tableFrame.style.width = `${width}px`;
        tableClone.style.width = `${width}px`;
        const fontEmbedCSS = await getFontEmbedCSS(root, { preferredFontFormat: 'woff2' }).catch(() => '');
        const blob = await toBlob(root, { backgroundColor: '#ffffff', quality: 1, pixelRatio: Math.min(2, Math.max(1, 7600 / width)), cacheBust: false, ...(fontEmbedCSS ? { fontEmbedCSS } : { skipFonts: true }) });
        root.remove();
        if (!blob) throw new Error('Không thể tạo dữ liệu ảnh');
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = safeExportName('png', imageCount > 1 ? page + 1 : undefined);
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        if (page + 1 < imageCount) await new Promise(resolve => window.setTimeout(resolve, 350));
      }
    } catch (error) {
      console.error('[saved-contest] Image export failed:', error);
      window.alert('Không thể tải ảnh. Vui lòng thử lại.');
    } finally {
      captureHost.remove();
      setExportingImages(false);
    }
  }, [safeExportName]);

  const exportActions = (mobile = false) => (
    <div className={`flex items-center gap-1 ${mobile ? 'absolute right-2 top-2 z-30' : ''}`} data-contest-export-actions>
      <button type="button" onClick={() => void handleExportExcel()} disabled={exportingExcel || exportingImages || isContestDataLoading} className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300/70 bg-[#047857]/95 px-2 text-[9px] font-black text-white shadow-md hover:bg-[#065F46] disabled:opacity-50" title="Tải file Excel theo bộ lọc hiện tại">
        {exportingExcel ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}<span>Excel</span>
      </button>
      <button type="button" onClick={() => void handleExportImages()} disabled={exportingExcel || exportingImages || isContestDataLoading} className="inline-flex h-7 items-center gap-1 rounded border border-amber-200/80 bg-[#92400E]/95 px-2 text-[9px] font-black text-white shadow-md hover:bg-[#78350F] disabled:opacity-50" title="Tải tối đa 2 ảnh, 20 dòng mỗi ảnh, theo bộ lọc hiện tại">
        {exportingImages ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}<span>Ảnh</span>
      </button>
    </div>
  );
  const applyLocalFilter = <T extends { matchesName?: boolean; nhomLabel?: string }>(rows: T[]): T[] => {
    return rows.filter((r) => {
      if (nhomFilter.length > 0 && !nhomFilter.includes(r.nhomLabel || '')) return false;
      if (q && !(r as any).matchesName) return false;
      return true;
    });
  };

  // Build list of unique nhom for filter dropdown
  const uniqueNhomList = useMemo(() => {
    const set = new Set<string>();
    if (config.registeredProgram) {
      for (const row of config.registeredProgram.rows) if (row.group) set.add(row.group);
      return Array.from(set).sort((a,b)=>a.localeCompare(b,'vi'));
    }
    if (config.targetType === 'nhom') {
      for (const g of groupedData) if (g.nhom) set.add(g.nhom);
    } else if (config.targetType === 'tvv') {
      for (const c of displayContracts) if (c.nhom) set.add(c.nhom);
      // Also from both result modes after resolving group from Cấu trúc.
      for (const r of tvvTotalRows) if (r.agent.nhom) set.add(r.agent.nhom);
      for (const r of tvvPerContractRows) if (r.contract.nhom) set.add(r.contract.nhom);
    } else if (config.targetType === 'nyd') {
      // NYD uses nydData — collect nhom from NTD records
      for (const n of nydData) if (n.nhom) set.add(n.nhom);
    }
    return Array.from(set).sort();
  }, [groupedData, displayContracts, tvvTotalRows, tvvPerContractRows, nydData, config.targetType, config.registeredProgram]);

  // ===== Build table header + body based on targetType × conditionType =====
  // Hỗ trợ TẤT CẢ target: tvv (per-contract + total) / nhom (total/activity/pass-count) / nyd (NTD)
  const isAFYP = config.conditionType === 'per_contract_afyp' || config.conditionType === 'total_afyp';
  const showRateColumn = hasPercentBonus(config.bonusTiers) && !config.usePhase2;
  const showPerContractIPRewardBase = usesPerContractIPPercentReward(
    config.conditionType,
    config.bonusTiers,
    config.usePhase2 ? config.bonusTiers2 : [],
  );
  const showSecondaryContractCountColumn = (config.useSecondaryCondition ?? false) && (config.secondaryContractCountMin ?? 0) > 0;
  const showSecondaryRoundColumn =
    (config.useSecondaryCondition ?? false) &&
    ((config.secondaryLuotHDMin ?? 0) > 0 || (config.secondaryLuotHDCMin ?? 0) > 0);
  // Mỗi điều kiện bổ sung có một cột riêng, kể cả trùng loại với chỉ tiêu chính,
  // để người xem luôn biết rõ từng ngưỡng đang được xét.
  const showSecondaryAFYPColumn = Boolean(config.useSecondaryCondition) && (config.secondaryTotalAFYPMin ?? 0) > 0;
  const showSecondaryIPColumn = Boolean(config.useSecondaryCondition) && (config.secondaryTotalIPMin ?? 0) > 0;
  const showSecondaryPerContractAFYPColumn = Boolean(config.useSecondaryCondition)
    && (config.secondaryAFYPMin ?? 0) > 0
    && config.conditionType !== 'per_contract_afyp';
  const showSecondaryPerContractIPColumn = Boolean(config.useSecondaryCondition)
    && (config.secondaryIPMin ?? 0) > 0
    && config.conditionType !== 'per_contract_ip'
    && !showPerContractIPRewardBase;
  const supplementaryColumnCount = [
    showSecondaryAFYPColumn, showSecondaryIPColumn, showSecondaryContractCountColumn,
    Boolean(config.useSecondaryCondition) && (config.secondaryLuotHDMin ?? 0) > 0,
    Boolean(config.useSecondaryCondition) && (config.secondaryLuotHDCMin ?? 0) > 0,
  ].filter(Boolean).length;
  const renderSupplementaryHeadings = () => (<>
    {showSecondaryAFYPColumn && <TableHead className="text-[10px] font-bold uppercase text-center whitespace-nowrap" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}><div>Tổng AFYP</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {formatContestConditionValue(config.secondaryTotalAFYPMin ?? 0)})</div></TableHead>}
    {showSecondaryIPColumn && <TableHead className="text-[10px] font-bold uppercase text-center whitespace-nowrap" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}><div>Tổng IP</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {formatContestConditionValue(config.secondaryTotalIPMin ?? 0)})</div></TableHead>}
    {showSecondaryContractCountColumn && <TableHead className="text-[10px] font-bold uppercase text-center whitespace-nowrap" style={{ backgroundColor: '#9A3412', color: '#FEF3C7' }}><div>SL HĐ đạt</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {config.secondaryContractCountMin ?? 0} HĐ · IP/HĐ ≥ {formatContestConditionValue(config.secondaryContractIPMin ?? 0)} · AFYP/HĐ ≥ {formatContestConditionValue(config.secondaryContractAFYPMin ?? 0)})</div></TableHead>}
    {showSecondaryRoundColumn && (config.secondaryLuotHDMin ?? 0) > 0 && <TableHead className="text-[10px] font-bold uppercase text-center whitespace-nowrap" style={{ backgroundColor: '#9A3412', color: '#FEF3C7' }}><div>Lượt HĐ</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {config.secondaryLuotHDMin} lượt)</div></TableHead>}
    {showSecondaryRoundColumn && (config.secondaryLuotHDCMin ?? 0) > 0 && <TableHead className="text-[10px] font-bold uppercase text-center whitespace-nowrap" style={{ backgroundColor: '#9A3412', color: '#FEF3C7' }}><div>Lượt HĐC</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {config.secondaryLuotHDCMin} lượt)</div></TableHead>}
  </>);
  const renderSupplementaryValues = (sc: ReturnType<typeof evaluateSecondaryConditions>) => (<>
    {showSecondaryAFYPColumn && <TableCell className={`text-right text-xs whitespace-nowrap ${sc.totalAFYP >= (config.secondaryTotalAFYPMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(sc.totalAFYP, config.secondaryTotalAFYPMin ?? 0)}</TableCell>}
    {showSecondaryIPColumn && <TableCell className={`text-right text-xs whitespace-nowrap ${sc.totalIP >= (config.secondaryTotalIPMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(sc.totalIP, config.secondaryTotalIPMin ?? 0)}</TableCell>}
    {showSecondaryContractCountColumn && <TableCell className={`text-center text-xs font-semibold whitespace-nowrap ${sc.qualifyingContractCount >= (config.secondaryContractCountMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(sc.qualifyingContractCount, config.secondaryContractCountMin ?? 0, 'contract')}</TableCell>}
    {showSecondaryRoundColumn && (config.secondaryLuotHDMin ?? 0) > 0 && <TableCell className={`text-center text-xs whitespace-nowrap ${sc.luotHD >= (config.secondaryLuotHDMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(sc.luotHD, config.secondaryLuotHDMin ?? 0, 'round')}</TableCell>}
    {showSecondaryRoundColumn && (config.secondaryLuotHDCMin ?? 0) > 0 && <TableCell className={`text-center text-xs whitespace-nowrap ${sc.luotHDC >= (config.secondaryLuotHDCMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(sc.luotHDC, config.secondaryLuotHDCMin ?? 0, 'round')}</TableCell>}
  </>);
  const secondaryDeficitNote = (sc: ReturnType<typeof evaluateSecondaryConditions>) => formatSecondaryConditionDeficit(sc, config);
  const usePhase2 = config.usePhase2 ?? false;
  const nydPhaseBonusByCode = useMemo(() => {
    const result = new Map<string, { phase1Bonus: number; phase2Bonus: number }>();
    if (!usePhase2 || !config.phase2StartDate || config.targetType !== 'nyd') return result;
    const phase2Start = new Date(config.phase2StartDate);
    const phase1Contracts = displayContracts.filter(contract => new Date(contract.effectiveDate) < phase2Start);
    const phase2Contracts = displayContracts.filter(contract => new Date(contract.effectiveDate) >= phase2Start);
    const threshold = isStandardMode(config.conditionType) ? config.luotHDCTThreshold : config.luotHDThreshold;
    for (const row of nydResultRows) {
      const phase1 = calculateNYDPhaseOutcome(
        phase1Contracts, row.nyd.nydCode, config.bonusTiers, config.conditionType,
        config.includeIndividualNTD ?? false, threshold, config.tvv90MaxMonths,
        config.tvv90MinIP, structureStartDates, config.recruitedAgentScope, displayContracts,
      );
      const phase2 = calculateNYDPhaseOutcome(
        phase2Contracts, row.nyd.nydCode, config.bonusTiers2, config.conditionType,
        config.includeIndividualNTD ?? false, threshold, config.tvv90MaxMonths,
        config.tvv90MinIP, structureStartDates, config.recruitedAgentScope, displayContracts,
      );
      result.set(row.nyd.nydCode, {
        phase1Bonus: row.secondaryPassed ? phase1.bonus : 0,
        phase2Bonus: row.secondaryPassed ? phase2.bonus : 0,
      });
    }
    return result;
  }, [usePhase2, config, displayContracts, nydResultRows, structureStartDates]);
  const hideNotAchieved = config.hideNotAchieved ?? false;
  // The contest card can be opened while the shared AppDataProvider is still
  // fetching its source arrays. Keep the table in an explicit loading state
  // instead of briefly showing a misleading empty-result message.
  const isContestDataLoading = isLoading || isReloading;
  const renderLoadingTableRow = (colSpan: number) => (
    <TableRow>
      <TableCell colSpan={colSpan} className="bg-white py-10 text-center">
        <span className="inline-flex items-center justify-center gap-2 text-xs font-bold text-emerald-700">
          <LoaderCircle className="h-5 w-5 animate-spin text-emerald-500" aria-hidden="true" />
          Đang tải dữ liệu...
        </span>
      </TableCell>
    </TableRow>
  );
  const sortedTiers = useMemo(
    () => [...config.bonusTiers].sort((a, b) => a.minFYP - b.minFYP),
    [config.bonusTiers]
  );

  // ===== Render functions =====
  const renderPosterBlock = () => {
    const currentPosterUrl = posterUrl || config.posterUrl || '';
    const startDateStr = config.startDate ? formatDate(config.startDate) : '...';
    const endDateStr = config.endDate ? formatDate(config.endDate) : '...';
    return (
      <div ref={exportPosterRef} className="relative flex-shrink-0 w-full overflow-hidden" style={{ aspectRatio: '16 / 9', backgroundColor: '#0F1729' }} data-contest-export-poster>
        {currentPosterUrl ? (
          <img src={currentPosterUrl} alt={config.title} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 text-[10px] text-center p-3 gap-1">
            <Trophy className="w-8 h-8 text-emerald-400/70" />
            <span className="text-emerald-300 text-[11px] font-bold">{config.title}</span>
            <span className="text-[8px] italic text-gray-500">Chưa có poster</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/80 to-transparent flex items-end px-2 pb-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-white text-[10px] font-black uppercase tracking-wider truncate">{config.title}</span>
            <span className="text-amber-200 text-[9px] font-semibold whitespace-nowrap">{startDateStr} — {endDateStr}</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              {getConditionLabel(config.conditionType)}
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
              {getTargetLabel(config.targetType)}
            </span>
          </div>
        </div>
        {exportActions(true)}
      </div>
    );
  };

  const renderFilterRow = () => (
    <>
      {/* Nhóm KD dropdown */}
      <div className="relative z-[200] flex-1 min-w-0">
        <button
          onClick={(e) => {
            const dd = e.currentTarget.nextElementSibling as HTMLElement;
            if (dd) dd.classList.toggle('hidden');
          }}
          className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-bold"
          style={{ backgroundColor: '#FFFFFF', border: '1px solid #92400E', color: '#374151' }}
        >
          <span className="truncate flex items-center gap-1">
            <span className="text-amber-700/70 text-[8px] uppercase tracking-wider">Nhóm</span>
            <span className="truncate">{nhomFilter.length === 0 ? 'Tất cả' : nhomFilter.length === 1 ? nhomFilter[0] : `${nhomFilter.length} nhóm`}</span>
          </span>
          <ChevronDown className="w-3 h-3 flex-shrink-0" />
        </button>
        <div data-nmc-multi-group-menu="1" aria-multiselectable="true" className="hidden absolute top-full left-0 right-0 mt-0.5 z-[300] bg-[#1a2332] border border-amber-500/40 max-h-[120px] overflow-y-auto rounded-[2px] shadow-2xl">
          <button
            onClick={(e) => { setNhomFilter([]); (e.currentTarget.closest('.relative')?.querySelector('.absolute') as HTMLElement)?.classList.add('hidden'); }}
            className={`w-full flex items-center justify-between gap-2 text-left px-2 py-1 text-[10px] hover:bg-amber-500/20 ${nhomFilter.length === 0 ? 'text-amber-300 font-bold' : 'text-amber-200/70'}`}
          >Tất cả nhóm</button>
          {uniqueNhomList.map((n) => (
            <button
              key={n} aria-pressed={nhomFilter.includes(n)}
              onClick={(e) => { setNhomFilter(prev => prev.includes(n) ? prev.filter(value => value !== n) : [...prev, n]); }}
              className={`w-full flex items-center justify-between gap-2 text-left px-2 py-1 text-[10px] hover:bg-amber-500/20 ${nhomFilter.includes(n) ? 'text-amber-300 font-bold' : 'text-amber-200/70'}`}
            ><span className="flex-1 truncate">{n}</span>{nhomFilter.includes(n) && <span aria-hidden="true" className="ml-2 flex-shrink-0 text-[11px] font-black leading-none">✓</span>}</button>
          ))}
        </div>
      </div>
      {/* Tên / Mã search */}
      <div className="relative z-[200] flex-1 min-w-0">
        <div className="flex items-center gap-1 px-2 py-1" style={{ backgroundColor: '#FFFFFF', border: '1px solid #92400E' }}>
          <Search className="w-3 h-3 text-amber-700 flex-shrink-0" />
          <input
            type="text"
            placeholder="Tìm tên / mã..."
            value={nameFilter}
            onChange={(e) => setNameFilter(e.target.value)}
            className="text-[10px] bg-transparent outline-none flex-1 min-w-0 text-gray-800 placeholder:text-gray-500"
          />
          {nameFilter && (
            <button onClick={() => setNameFilter('')} className="text-gray-500 hover:text-red-600 flex-shrink-0">
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </>
  );

  // ===== Render: TVV per-contract table (per_contract_ip / per_contract_afyp) =====
  const renderTVVPerContractTable = () => {
    const filteredRows = tvvPerContractRows.filter((row) => {
      if (hideNotAchieved && !row.effectiveTier) return false;
      if (!row.contract.nhom && !row.contract.maNhom) return false;
      if (!matchesContestGroupFilter(nhomFilter, row.contract.nhom, row.contract.maNhom)) return false;
      if (q && !((row.contract.agentName || '').toLowerCase().includes(q) || (row.contract.agentCode || '').toLowerCase().includes(q))) return false;
      return true;
    });

    return (
      <Table>
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="border-b" style={{ backgroundColor: '#065F46', borderColor: '#047857' }}>
            <TableHead className="w-[40px] max-w-[40px] text-[10px] font-bold uppercase text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>STT</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>NHÓM KD</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>MÃ SỐ ĐẠI LÝ</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>HỌ TÊN TVV</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>NGÀY HL</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>
              <div>{isAFYP ? 'AFYP/HĐ' : 'IP/HĐ'}</div>
              {(sortedTiers[0]?.minFYP ?? 0) > 0 && <div className="text-[9px] italic font-normal normal-case" style={{ color: '#FCD34D' }}>(≥ {formatContestConditionValue(sortedTiers[0].minFYP)})</div>}
            </TableHead>
            {showSecondaryPerContractAFYPColumn && (
              <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#92400E' }}><div>AFYP/HĐ</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {formatContestConditionValue(config.secondaryAFYPMin ?? 0)})</div></TableHead>
            )}
            {showPerContractIPRewardBase && (
              <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#047857' }}><div>IP/HĐ</div><div className="text-[9px] italic font-normal normal-case" style={{ color: '#FCD34D' }}>{(config.secondaryIPMin ?? 0) > 0 ? `(≥ ${formatContestConditionValue(config.secondaryIPMin ?? 0)})` : '(căn cứ thưởng)'}</div></TableHead>
            )}
            {showSecondaryPerContractIPColumn && (
              <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#92400E' }}><div>IP/HĐ</div><div className="text-[9px] italic font-normal normal-case text-amber-200">(≥ {formatContestConditionValue(config.secondaryIPMin ?? 0)})</div></TableHead>
            )}
            {renderSupplementaryHeadings()}
            {showRateColumn && (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle bg-violet-100 whitespace-nowrap" style={{ color: '#5B21B6' }}><Percent className="w-3 h-3 inline -mt-0.5" /> Tỷ lệ</TableHead>
            )}
            {usePhase2 ? (
              <>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD1</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD2</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}>Tổng Thưởng</TableHead>
              </>
            ) : (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng</TableHead>
            )}
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isContestDataLoading ? renderLoadingTableRow((usePhase2 ? 11 : 9) + (showPerContractIPRewardBase ? 1 : 0) + (showSecondaryPerContractAFYPColumn ? 1 : 0) + (showSecondaryPerContractIPColumn ? 1 : 0) + supplementaryColumnCount) : filteredRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={(usePhase2 ? 11 : 9) + (showPerContractIPRewardBase ? 1 : 0) + (showSecondaryPerContractAFYPColumn ? 1 : 0) + (showSecondaryPerContractIPColumn ? 1 : 0) + supplementaryColumnCount} className="text-center text-gray-400 py-10 italic text-xs bg-white">
                Không có dữ liệu phù hợp.
              </TableCell>
            </TableRow>
          ) : filteredRows.map((row, idx) => (
            <TableRow key={`${row.contract.id}-${idx}`} className="border-b border-gray-200">
              <TableCell className="text-center text-gray-400 text-xs whitespace-nowrap">{idx + 1}</TableCell>
              <TableCell className="text-xs text-emerald-700 font-semibold whitespace-nowrap">{row.contract.nhom || '—'}</TableCell>
              <TableCell className="text-xs text-gray-600 font-mono whitespace-nowrap">{row.contract.agentCode}</TableCell>
              <TableCell className="text-xs text-gray-800 whitespace-nowrap">{row.contract.agentName}</TableCell>
              <TableCell className="text-center text-xs text-gray-600 whitespace-nowrap">{formatDate(row.contract.effectiveDate)}</TableCell>
              <TableCell className="text-center text-xs text-gray-900 whitespace-nowrap">{formatNumber(row.cValue)}</TableCell>
              {showSecondaryPerContractAFYPColumn && (
                <TableCell className={`text-center text-xs whitespace-nowrap ${row.contract.afyp >= (config.secondaryAFYPMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(row.contract.afyp, config.secondaryAFYPMin ?? 0)}</TableCell>
              )}
              {showPerContractIPRewardBase && (
                <TableCell className={`text-center text-xs whitespace-nowrap ${row.contract.pdt10DT >= (config.secondaryIPMin ?? 0) ? 'text-emerald-600' : 'text-gray-900'}`}>{formatNumber(row.contract.pdt10DT)}</TableCell>
              )}
              {showSecondaryPerContractIPColumn && (
                <TableCell className={`text-center text-xs whitespace-nowrap ${row.contract.pdt10DT >= (config.secondaryIPMin ?? 0) ? 'text-emerald-600' : 'text-red-500'}`}>{formatContestConditionProgress(row.contract.pdt10DT, config.secondaryIPMin ?? 0)}</TableCell>
              )}
              {renderSupplementaryValues(row.secondaryCheck)}
              {showRateColumn && (
                <TableCell className="text-center bg-violet-50 text-xs whitespace-nowrap">
                  {row.effectiveTier ? <span className="font-bold text-violet-600">{formatRate(row.effectiveTier)}</span> : <span className="text-gray-400">—</span>}
                </TableCell>
              )}
              {usePhase2 ? (
                <>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{row.effectiveTier && row.phaseInfo.phase1Bonus > 0 ? formatCurrency(row.phaseInfo.phase1Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{row.effectiveTier && row.phaseInfo.phase2Bonus > 0 ? formatCurrency(row.phaseInfo.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-amber-50 text-xs font-bold text-amber-600 whitespace-nowrap">{row.effectiveTier ? formatCurrency(row.phaseInfo.phase1Bonus + row.phaseInfo.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                </>
              ) : (
                <TableCell className="text-center bg-emerald-50 whitespace-nowrap">
                  {row.effectiveTier ? (
                    <span className="inline-flex items-center gap-1">
                      {row.effectiveTier.bonusType === 'gift' ? <Gift className="w-4 h-4 text-pink-500" /> : <Award className="w-4 h-4 text-amber-500" />}
                      <span className="font-bold text-emerald-600 text-sm">{formatBonusAmountFromContracts(
                        row.effectiveTier,
                        [row.contract],
                        undefined,
                        displayContracts
                          .filter((contract) => contract.agentCode === row.contract.agentCode),
                      )}</span>
                    </span>
                  ) : <span className="text-gray-400 text-xs">—</span>}
                </TableCell>
              )}
              <TableCell className="whitespace-nowrap">
                {getCombinedTopNote(`contract:${row.contract.id}`) ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-sm"><Crown className="w-4 h-4" />{getCombinedTopNote(`contract:${row.contract.id}`)}</span>
                ) : !row.effectiveTier && row.remaining !== null ? (
                  <span className="text-[10px] italic text-gray-400">{!row.secondaryPassed && row.tier ? secondaryDeficitNote(row.secondaryCheck) : `- ${formatNumber(row.remaining)}`}</span>
                ) : !row.effectiveTier ? (
                  <span className="text-[10px] italic text-gray-400">{!row.secondaryPassed && row.tier ? secondaryDeficitNote(row.secondaryCheck) : 'Chưa đạt'}</span>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  // ===== Render: TVV total table (total_ip / total_afyp / activity_round*) =====
  const renderTVVTotalTable = () => {
    const contractsByAgent = new Map<string, Contract[]>();
    for (const contract of displayContracts) {
      const rows = contractsByAgent.get(contract.agentCode);
      if (rows) rows.push(contract);
      else contractsByAgent.set(contract.agentCode, [contract]);
    }
    let filteredRows = tvvTotalRows.filter((row) => {
      const entityContracts = contractsByAgent.get(row.agent.agentCode) || [];
      const secondaryPassed = evaluateSecondaryConditions(entityContracts, config, tvvStructList).passed;
      if (hideNotAchieved && (!row.tier || !secondaryPassed)) return false;
      if (!row.agent.nhom && !row.agent.maNhom) return false;
      if (!matchesContestGroupFilter(nhomFilter, row.agent.nhom, row.agent.maNhom)) return false;
      if (q && !((row.agent.agentName || '').toLowerCase().includes(q) || (row.agent.agentCode || '').toLowerCase().includes(q))) return false;
      return true;
    });
    if (usesMienTayDaySongTvvOrder(config.title, config.conditionType, config.targetType)) {
      filteredRows = achievedFirstThenIp(
        filteredRows,
        row => Boolean(row.tier) && evaluateSecondaryConditions(
          contractsByAgent.get(row.agent.agentCode) || [],
          config,
          tvvStructList,
        ).passed,
        row => row.value,
      );
    }
    const isActivity = isActivityRoundMode(config.conditionType);
    const isTopN = isTopNMode(config.conditionType);
    const isPassCount = isTVVPassCountMode(config.conditionType);
    const topNValueType = config.topNValueType === 'afyp' ? 'afyp' : 'ip';
    const valueLabel = isActivity ? 'LƯỢT HĐ' : (isTopN ? (topNValueType === 'afyp' ? 'TỔNG AFYP' : 'TỔNG IP') : (isAFYP ? 'TỔNG AFYP' : 'TỔNG IP'));

    return (
      <Table>
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="border-b" style={{ backgroundColor: '#065F46', borderColor: '#047857' }}>
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle w-[40px]" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>STT</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>NHÓM KD</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>MÃ SỐ ĐẠI LÝ</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>HỌ TÊN TVV</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-normal leading-tight text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}><div className="mx-auto max-w-[92px]">{valueLabel}</div></TableHead>
            {renderSupplementaryHeadings()}
            {showRateColumn && (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle bg-violet-100 whitespace-nowrap" style={{ color: '#5B21B6' }}><Percent className="w-3 h-3 inline -mt-0.5" /> Tỷ lệ</TableHead>
            )}
            {usePhase2 ? (
              <>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD1</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD2</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}>Tổng Thưởng</TableHead>
              </>
            ) : (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng</TableHead>
            )}
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isContestDataLoading ? renderLoadingTableRow((usePhase2 ? 10 : 8) + supplementaryColumnCount) : filteredRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={(usePhase2 ? 10 : 8) + supplementaryColumnCount} className="text-center text-gray-400 py-10 italic text-xs bg-white">
                Không có dữ liệu phù hợp.
              </TableCell>
            </TableRow>
          ) : filteredRows.map((row, idx) => {
            // Secondary check
            const agentContracts = contractsByAgent.get(row.agent.agentCode) || [];
            const secondaryCheck = evaluateSecondaryConditions(agentContracts, config, tvvStructList);
            const secondaryPassed = secondaryCheck.passed;
            const effectiveTier = secondaryPassed ? row.tier : null;
            // Top N mode: tính label hạng để ghi vào cột Ghi chú (KHÔNG có cột HẠNG riêng)
            let noteLabel: React.ReactNode = null;
            if (isTopN) {
              if (effectiveTier) {
                const qualifierRank = filteredRows
                  .slice(0, idx)
                  .filter(r => r.tier).length;
                if (qualifierRank === 0) {
                  noteLabel = <span className="inline-flex items-center gap-1 text-amber-600 font-bold text-sm"><Crown className="w-4 h-4" />Quán quân</span>;
                } else if (qualifierRank === 1) {
                  noteLabel = <span className="inline-flex items-center gap-1 text-slate-500 font-bold text-sm"><Medal className="w-4 h-4" />Á quân</span>;
                } else {
                  noteLabel = <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-sm"><Trophy className="w-4 h-4" />Hạng {qualifierRank + 1}</span>;
                }
              } else if (row.remaining !== null) {
                noteLabel = <span className="text-[10px] italic text-gray-400">{!secondaryPassed && row.tier ? secondaryDeficitNote(secondaryCheck) : `- ${formatNumber(row.remaining)}`}</span>;
              } else {
                noteLabel = <span className="text-[10px] italic text-gray-400">{!secondaryPassed && row.tier ? secondaryDeficitNote(secondaryCheck) : 'Chưa đạt'}</span>;
              }
            } else {
              // Non-Top N: giữ nguyên logic cột Ghi chú
              noteLabel = !effectiveTier && row.remaining !== null
                ? <span className="text-[10px] italic text-gray-400">{!secondaryPassed && row.tier ? secondaryDeficitNote(secondaryCheck) : `- ${formatNumber(row.remaining)}`}</span>
                : !effectiveTier
                  ? <span className="text-[10px] italic text-gray-400">{!secondaryPassed && row.tier ? secondaryDeficitNote(secondaryCheck) : 'Chưa đạt'}</span>
                  : null;
            }
            const combinedTopNote = getCombinedTopNote(`tvv:${row.agent.agentCode}`);
            if (combinedTopNote) noteLabel = <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-sm"><Crown className="w-4 h-4" />{combinedTopNote}</span>;
            return (
              <TableRow key={row.agent.agentCode} className="border-b border-gray-200">
                <TableCell className="text-center text-xs whitespace-nowrap text-gray-400">{idx + 1}</TableCell>
                <TableCell className="text-xs text-emerald-700 font-semibold whitespace-nowrap">{row.agent.nhom || '—'}</TableCell>
                <TableCell className="text-xs text-gray-600 font-mono whitespace-nowrap">{row.agent.agentCode}</TableCell>
                <TableCell className="text-xs text-gray-800 whitespace-nowrap">{row.agent.agentName}</TableCell>
                <TableCell className="text-center text-xs text-gray-900 whitespace-nowrap font-semibold">{isPassCount ? `${row.value} TVV` : isActivity ? row.value : formatNumber(row.value)}</TableCell>
                {renderSupplementaryValues(secondaryCheck)}
              {showRateColumn && (
                  <TableCell className="text-center bg-violet-50 text-xs whitespace-nowrap">
                    {effectiveTier ? <span className="font-bold text-violet-600">{formatRate(effectiveTier)}</span> : <span className="text-gray-400">—</span>}
                  </TableCell>
                )}
                {usePhase2 ? (
                  <>
                    <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{effectiveTier && row.phaseInfo.phase1Bonus > 0 ? formatCurrency(row.phaseInfo.phase1Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                    <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{effectiveTier && row.phaseInfo.phase2Bonus > 0 ? formatCurrency(row.phaseInfo.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                    <TableCell className="text-center bg-amber-50 text-xs font-bold text-amber-600 whitespace-nowrap">{effectiveTier ? formatCurrency(row.phaseInfo.phase1Bonus + row.phaseInfo.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  </>
                ) : (
                  <TableCell className="text-center bg-emerald-50 whitespace-nowrap">
                    {effectiveTier ? (
                      <span className="inline-flex items-center gap-1">
                        {effectiveTier.bonusType === 'gift' ? <Gift className="w-4 h-4 text-pink-500" /> : <Award className="w-4 h-4 text-amber-500" />}
                        <span className="font-bold text-emerald-600 text-sm">{formatBonusAmountFromContracts(effectiveTier, agentContracts, isActivity ? row.value : undefined)}</span>
                      </span>
                    ) : <span className="text-gray-400 text-xs">—</span>}
                  </TableCell>
                )}
                <TableCell className="whitespace-nowrap">{noteLabel}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  // ===== Render: Nhóm (group) table =====
  // Hỗ trợ TẤT CẢ mode: total_ip / total_afyp / activity_round* / tvv_pass_count / pass_count_ip_afyp
  // - total_ip / total_afyp: value = tổng FYP/AFYP nhóm
  // - activity_round*: value = tổng lượt HĐ nhóm
  // - tvv_pass_count: value = số TVV đạt CTĐK tham chiếu, dùng cùng calculator với Trang Thi đua
  // - pass_count_ip_afyp: value = số TVV trong nhóm đạt IP >= secondaryIPMin AND AFYP >= secondaryAFYPMin
  const renderNhomTable = () => {
    // Sort groups by value desc
    const isActivity = isActivityRoundMode(config.conditionType);
    const isPassCountIPAFYP = config.conditionType === 'pass_count_ip_afyp';
    const isPassCount = isTVVPassCountMode(config.conditionType);
    const sortedGroups = [...groupedData]
      .map((g) => {
        let value: number;
        value = resolveGroupMetricValue(g);
        const { tier } = isActivity
          ? calculateActivityRoundBonusWithTiers(value, config.bonusTiers)
          : calculateBonusWithTiers(value, config.bonusTiers);
        // Secondary check
        const secondaryCheck = evaluateSecondaryConditions(g.contracts, config, tvvStructList);
        const { totalAFYP, totalIP } = secondaryCheck;
        const secondaryPassed = secondaryCheck.passed;
        const phase = usePhase2 && config.phase2StartDate && !isPassCount
          ? calculateEntityPhaseOutcome(g.contracts, config, tvvStructList) : null;
        const effectiveTier = phase ? phase.phase1Tier || phase.phase2Tier : secondaryPassed ? tier : null;
        const phase1Bonus = phase?.phase1Bonus || 0, phase2Bonus = phase?.phase2Bonus || 0;
        return { g, value, tier, effectiveTier, secondaryCheck, secondaryPassed, totalAFYP, totalIP, phase1Bonus, phase2Bonus };
      })
      .filter((row) => {
        if (hideNotAchieved && !row.effectiveTier) return false;
        if (nhomFilter.length > 0 && !nhomFilter.includes(row.g.nhom || '')) return false;
        if (q) {
          const leaderName = row.g.leader?.agentName || '';
          const leaderCode = row.g.leader?.agentCode || '';
          if (!(leaderName.toLowerCase().includes(q) || leaderCode.toLowerCase().includes(q) || row.g.nhom.toLowerCase().includes(q) || row.g.maNhom.toLowerCase().includes(q))) return false;
        }
        return true;
      })
      .sort((a, b) => b.value - a.value);

    if (config.conditionType === 'pass_count_contracts') return <TVVContractCountTable
      groups={sortedGroups.map(row => row.g)} contracts={displayContracts} staff={staffList} structure={tvvStructList}
      config={config} loading={isContestDataLoading}
      reward={(group, count) => { const row = sortedGroups.find(row => row.g === group); return row?.effectiveTier ? formatBonusAmountFromContracts(row.effectiveTier, group.contracts, count) : null; }}
    />;

    const normalizedContestTitle = String(config.title || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
    const isAnhTaiToaSang = normalizedContestTitle.includes('anh tai toa sang')
      || normalizedContestTitle.includes('an tai toa sang');
    const valueLabel = config.includeIndividualTN && !isPassCount
      ? 'TỔNG CỘNG'
      : isPassCountIPAFYP
      ? 'SL TVV ĐẠT'
      : isPassCount
      ? isAnhTaiToaSang
        ? 'SL TVV ĐẠT MTDS'
        : 'SL TVV ĐẠT CTĐK'
      : isActivity
      ? 'LƯỢT HĐ'
      : isAFYP
      ? 'TỔNG AFYP'
      : 'TỔNG IP';
    const passConditions = [
      (config.secondaryIPMin ?? 0) > 0 ? `IP ≥ ${formatCurrency(config.secondaryIPMin ?? 0)}` : '',
      (config.secondaryAFYPMin ?? 0) > 0 ? `AFYP ≥ ${formatCurrency(config.secondaryAFYPMin ?? 0)}` : '',
    ].filter(Boolean).join(' + ');
    const valueSubLabel = isPassCountIPAFYP
      ? passConditions
      : isPassCount && !isAnhTaiToaSang
      ? (referenceContest?.title || '')
      : '';

    return (
      <Table className="table-fixed">
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="border-b" style={{ backgroundColor: '#065F46', borderColor: '#047857' }}>
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle w-[40px]" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>STT</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>NHÓM</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>MÃ TN</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>TÊN TRƯỞNG NHÓM</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>CHỨC VỤ</TableHead>
            <TableHead className="w-[120px] max-w-[120px] whitespace-normal break-words text-[10px] font-bold uppercase text-center align-middle leading-tight" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>
              <div className="mx-auto max-w-[92px]">{valueLabel}</div>
              {valueSubLabel && <div className="mx-auto max-w-[110px] whitespace-normal break-words text-[9px] italic font-normal normal-case leading-tight" style={{ color: '#F87171' }}>{valueSubLabel}</div>}
            </TableHead>
            {renderSupplementaryHeadings()}
            {showRateColumn && (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle bg-violet-100 whitespace-nowrap" style={{ color: '#5B21B6' }}><Percent className="w-3 h-3 inline -mt-0.5" /> Tỷ lệ</TableHead>
            )}
            {usePhase2 ? (
              <>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD1</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng GD2</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}>Tổng Thưởng</TableHead>
              </>
            ) : (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#047857', color: '#FEF3C7' }}>Thưởng</TableHead>
            )}
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ color: '#FEF3C7', backgroundColor: '#065F46' }}>Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isContestDataLoading ? renderLoadingTableRow((usePhase2 ? 11 : 9) + supplementaryColumnCount) : sortedGroups.length === 0 ? (
            <TableRow>
              <TableCell colSpan={(usePhase2 ? 11 : 9) + supplementaryColumnCount} className="text-center text-gray-400 py-10 italic text-xs bg-white">
                Không có dữ liệu phù hợp.
              </TableCell>
            </TableRow>
          ) : sortedGroups.map((row, idx) => (
            <TableRow key={row.g.maNhom} className="border-b border-gray-200">
              <TableCell className="text-center text-gray-400 text-xs whitespace-nowrap">{idx + 1}</TableCell>
              <TableCell className="text-xs text-emerald-700 font-semibold whitespace-nowrap">{row.g.nhom || '—'}</TableCell>
              <TableCell className="text-xs text-gray-600 font-mono whitespace-nowrap">{row.g.leader?.agentCode || '—'}</TableCell>
              <TableCell className="text-xs text-gray-800 whitespace-nowrap">{row.g.leader?.agentName || '—'}</TableCell>
              <TableCell className="text-xs text-gray-600 whitespace-nowrap">{row.g.leader?.position || '—'}</TableCell>
              <TableCell className="text-right text-xs text-gray-900 whitespace-nowrap font-semibold">{(isActivity || isPassCountIPAFYP || isPassCount) ? row.value : formatNumber(row.value)}</TableCell>
              {renderSupplementaryValues(row.secondaryCheck)}
              {showRateColumn && (
                <TableCell className="text-center bg-violet-50 text-xs whitespace-nowrap">
                  {row.effectiveTier ? <span className="font-bold text-violet-600">{formatRate(row.effectiveTier)}</span> : <span className="text-gray-400">—</span>}
                </TableCell>
              )}
              {usePhase2 ? (
                <>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{row.effectiveTier && row.phase1Bonus > 0 ? formatCurrency(row.phase1Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{row.effectiveTier && row.phase2Bonus > 0 ? formatCurrency(row.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-amber-50 text-xs font-bold text-amber-600 whitespace-nowrap">{row.effectiveTier ? formatCurrency(row.phase1Bonus + row.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                </>
              ) : (
                <TableCell className="text-center bg-emerald-50 whitespace-nowrap">
                  {row.effectiveTier ? (
                    <span className="inline-flex items-center gap-1">
                      {row.effectiveTier.bonusType === 'gift' ? <Gift className="w-4 h-4 text-pink-500" /> : <Award className="w-4 h-4 text-amber-500" />}
                      <span className="font-bold text-emerald-600 text-sm">{formatBonusAmountFromContracts(row.effectiveTier, row.g.contracts, (isActivity || isPassCountIPAFYP || isPassCount) ? row.value : undefined)}</span>
                    </span>
                  ) : <span className="text-gray-400 text-xs">—</span>}
                </TableCell>
              )}
              <TableCell className="whitespace-nowrap">
                {getCombinedTopNote(`nhom:${row.g.maNhom}`) ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-sm"><Crown className="w-4 h-4" />{getCombinedTopNote(`nhom:${row.g.maNhom}`)}</span>
                ) : !row.effectiveTier ? (
                  <span className="text-[10px] italic text-gray-400">{!row.secondaryPassed && row.tier ? secondaryDeficitNote(row.secondaryCheck) : 'Chưa đạt'}</span>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  // ===== Render: NYD (NTD) table — hỗ trợ TẤT CẢ mode =====
  // Trước đây targetType='nyd' báo "chưa hỗ trợ" → giờ render đầy đủ.
  // Cột VALUE:
  //   - activity_round*: số lượt HĐ của TVV do NTD tuyển (recruitCount)
  //   - total_ip / total_afyp: tổng FYP/AFYP tuyển dụng (+ ownFYP nếu includeIndividualNTD)
  //   - pass_count_*: recruitCount (số TVV do NTD tuyển có FYP ≥ luotHDThreshold)
  const renderNYDTable = () => {
    const isActivity = isActivityRoundMode(config.conditionType);
    const includeIndividualNTD = config.includeIndividualNTD ?? false;
    const getSecondaryDeficitNote = (row: (typeof nydResultRows)[number]): string => secondaryDeficitNote(row.secondaryCheck);
    const filteredRows = nydResultRows.filter((row) => {
      if (hideNotAchieved && !row.effectiveTier) return false;
      if (!row.nyd.nhom) return false;
      if (nhomFilter.length > 0 && !nhomFilter.includes(row.nyd.nhom || '')) return false;
      if (q && !((row.nyd.nydName || '').toLowerCase().includes(q) || (row.nyd.nydCode || '').toLowerCase().includes(q))) return false;
      return true;
    });
    const baseValueLabel = isActivity
      ? getConditionLabel(config.conditionType)
      : config.conditionType === 'total_afyp' || config.conditionType === 'per_contract_afyp'
        ? 'TỔNG AFYP TUYỂN'
        : 'TỔNG IP TUYỂN';
    const valueLabel = includeIndividualNTD ? 'TỔNG CỘNG' : baseValueLabel;

    return (
      <Table className="saved-contest-nyd-table">
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="border-b" style={{ backgroundColor: '#D1FAE5', borderColor: '#10B981' }}>
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle w-[40px]" style={{ color: '#065F46', backgroundColor: '#D1FAE5' }}>STT</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#065F46', backgroundColor: '#D1FAE5' }}>NHÓM</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#065F46', backgroundColor: '#D1FAE5' }}>MÃ NTD</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#065F46', backgroundColor: '#D1FAE5' }}>TÊN NTD</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-nowrap text-center align-middle" style={{ color: '#065F46', backgroundColor: '#D1FAE5' }}>CHỨC VỤ</TableHead>
            <TableHead className="text-[10px] font-bold uppercase whitespace-normal leading-tight text-center align-middle" style={{ color: '#ECFDF5', backgroundColor: '#047857' }}><div className="mx-auto max-w-[92px]">{valueLabel}</div></TableHead>
            {renderSupplementaryHeadings()}
            {showRateColumn && (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle whitespace-nowrap" style={{ color: '#ECFDF5', backgroundColor: '#047857' }}><Percent className="w-3 h-3 inline -mt-0.5" /> Tỷ lệ</TableHead>
            )}
            {usePhase2 ? (
              <>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#065F46', color: '#FEF3C7' }}>Thưởng GD1</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#065F46', color: '#FEF3C7' }}>Thưởng GD2</TableHead>
                <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#92400E', color: '#FEF3C7' }}>Tổng Thưởng</TableHead>
              </>
            ) : (
              <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ backgroundColor: '#065F46', color: '#FEF3C7' }}>Thưởng</TableHead>
            )}
            <TableHead className="text-[10px] font-bold uppercase text-center align-middle" style={{ color: '#ECFDF5', backgroundColor: '#047857' }}>Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isContestDataLoading ? renderLoadingTableRow((usePhase2 ? 10 : 8) + supplementaryColumnCount) : filteredRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={(usePhase2 ? 10 : 8) + supplementaryColumnCount} className="text-center text-gray-400 py-10 italic text-xs bg-white">
                Không có dữ liệu phù hợp.
              </TableCell>
            </TableRow>
          ) : filteredRows.map((row, idx) => (
            <TableRow key={row.nyd.nydCode} className="border-b border-gray-200">
              <TableCell className="text-center text-gray-400 text-xs whitespace-nowrap">{idx + 1}</TableCell>
              <TableCell className="text-xs text-emerald-700 font-semibold whitespace-nowrap">{row.nyd.nhom || '—'}</TableCell>
              <TableCell className="text-xs text-gray-600 font-mono whitespace-nowrap">{row.nyd.nydCode}</TableCell>
              <TableCell className="text-xs text-gray-800 whitespace-nowrap">{row.nyd.nydName}</TableCell>
              <TableCell className="text-xs text-gray-600 whitespace-nowrap">{row.nyd.position || '—'}</TableCell>
              <TableCell className="text-center text-xs text-gray-900 whitespace-nowrap font-semibold">{isActivity ? row.value : formatNumber(row.value)}</TableCell>
              {renderSupplementaryValues(row.secondaryCheck)}
              {showRateColumn && (
                <TableCell className="text-center bg-violet-50 text-xs whitespace-nowrap">
                  {row.effectiveTier ? <span className="font-bold text-violet-600">{formatRate(row.effectiveTier)}</span> : <span className="text-gray-400">—</span>}
                </TableCell>
              )}
              {usePhase2 ? (
                <>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{(nydPhaseBonusByCode.get(row.nyd.nydCode)?.phase1Bonus ?? 0) > 0 ? formatCurrency(nydPhaseBonusByCode.get(row.nyd.nydCode)!.phase1Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-emerald-50 text-xs font-semibold text-emerald-600 whitespace-nowrap">{(nydPhaseBonusByCode.get(row.nyd.nydCode)?.phase2Bonus ?? 0) > 0 ? formatCurrency(nydPhaseBonusByCode.get(row.nyd.nydCode)!.phase2Bonus) : <span className="text-gray-400">—</span>}</TableCell>
                  <TableCell className="text-center bg-amber-50 text-xs font-bold text-amber-600 whitespace-nowrap">{row.secondaryPassed ? formatCurrency((nydPhaseBonusByCode.get(row.nyd.nydCode)?.phase1Bonus ?? 0) + (nydPhaseBonusByCode.get(row.nyd.nydCode)?.phase2Bonus ?? 0)) : <span className="text-gray-400">—</span>}</TableCell>
                </>
              ) : (
                <TableCell className="text-center bg-emerald-50 whitespace-nowrap">
                  {row.effectiveTier ? (
                    <span className="flex items-center justify-center gap-1">
                      {row.effectiveTier.bonusType === 'gift' ? <Gift className="w-4 h-4 text-pink-500" /> : <Award className="w-4 h-4 text-amber-500" />}
                      <span className="font-bold text-emerald-600 text-sm">{formatBonusAmountFromContracts(
                        row.effectiveTier,
                        getNYDContributingContracts(row.nyd.contracts, row.nyd.nydCode, includeIndividualNTD, config.recruitedAgentScope, structureStartDates),
                        isActivity ? row.value : row.nyd.recruitCount,
                      )}</span>
                    </span>
                  ) : <span className="text-gray-400 text-xs">—</span>}
                </TableCell>
              )}
              <TableCell className="text-left px-3 whitespace-nowrap">
                {getCombinedTopNote(`nyd:${row.nyd.nydCode}`) ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-sm"><Crown className="w-4 h-4" />{getCombinedTopNote(`nyd:${row.nyd.nydCode}`)}</span>
                ) : !row.effectiveTier && row.tier && !row.secondaryPassed ? (
                  <span className="text-[10px] italic text-gray-400">{getSecondaryDeficitNote(row)}</span>
                ) : !row.effectiveTier && row.remaining !== null ? (
                  <span className="text-[10px] italic text-gray-400">{isActivity ? `- ${String(Math.ceil(row.remaining)).padStart(2, '0')} lượt` : `- ${formatNumber(row.remaining)}`}</span>
                ) : !row.effectiveTier ? (
                  <span className="text-[10px] italic text-gray-400">Chưa đạt</span>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  // ===== Choose table based on targetType × conditionType =====
  const renderTable = () => {
    if (config.targetType === 'nyd') {
      return renderNYDTable();
    }
    if (config.targetType === 'tvv') {
      if (isPerContractMode(config.conditionType)) return renderTVVPerContractTable();
      return renderTVVTotalTable();
    }
    if (config.targetType === 'nhom') {
      return renderNhomTable();
    }
    return null;
  };

  // ===== Build the shell layout (mobile + desktop) =====
  // Reuse the same structure as renderSaovietDetailShell — poster + filters + table + footer
  // Use emerald color theme (saved contest) instead of amber (3 main SV programs)
  const SHELL_COLOR = '#10B981'; // emerald-500
  const FOOTER_BG = '#10B981';
  const FOOTER_BORDER = '#047857';

  const tableBlock = (
    <div
      ref={exportTableRef}
      className="flex-1 min-h-0 overflow-auto border bg-white saoviet-detail-table-wrapper"
      style={{ borderColor: '#9CA3AF', boxShadow: '0 4px 14px rgba(0,0,0,0.4)' }}
      data-saoviet-table={`saved-${config.id}`}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        const row = target.closest('tr');
        if (!row) return;
        if (row.closest('thead')) return;
        if (row.cells.length < 2) return;
        const wrapper = e.currentTarget;
        wrapper.querySelectorAll('tr.sv-row-highlighted').forEach((r) => {
          if (r !== row) r.classList.remove('sv-row-highlighted');
        });
        row.classList.toggle('sv-row-highlighted');
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: `
        .saoviet-detail-table-wrapper thead {
          position: sticky;
          top: 0;
          z-index: 20;
          box-shadow: 0 2px 5px rgba(6, 95, 70, .26);
        }
        .saoviet-detail-table-wrapper .saved-contest-nyd-table thead tr:first-child th {
          background-color: #065F46 !important;
          color: #FEF3C7 !important;
        }
        @media (max-width: 767px) {
          .saoviet-detail-table-wrapper table { font-size: 9px !important; }
          .saoviet-detail-table-wrapper th,
          .saoviet-detail-table-wrapper td {
            padding: 3px !important;
            min-width: auto !important;
            width: auto !important;
            font-size: 9px !important;
          }
          .saoviet-detail-table-wrapper th span,
          .saoviet-detail-table-wrapper td span,
          .saoviet-detail-table-wrapper th br + span,
          .saoviet-detail-table-wrapper td br + span {
            font-size: 8px !important;
          }
          .saoviet-detail-table-wrapper td[style*="13px"],
          .saoviet-detail-table-wrapper td[style*="13px"] span {
            font-size: 10px !important;
          }
          .saoviet-detail-table-wrapper th.w-\\[32px\\] { width: 20px !important; min-width: 20px !important; }
        }
        .saoviet-detail-table-wrapper tr.sv-row-highlighted > td {
          background-color: #DCEFE1 !important;
          color: #14532D !important;
          font-weight: 700 !important;
        }
      `}} />
      {config.registeredProgram
        ? <RegisteredTargetResults program={config.registeredProgram} contracts={allContracts} config={config} title={config.title} structure={tvvStructList} leaders={leadersList} tableOnly groupFilter={nhomFilter} searchText={nameFilter} />
        : renderTable()}
    </div>
  );

  const footerBlock = (
    <div
      className="flex-shrink-0 flex items-center justify-between px-3 text-white"
      style={{ height: '32px', backgroundColor: FOOTER_BG, borderTop: `2px solid ${FOOTER_BORDER}` }}
    >
      <span className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
        <span className="text-emerald-100">ĐẠT / TỔNG:</span>
        <span className="text-white">{stats.achievedCount} / {stats.filteredCount}</span>
      </span>
      <span className="text-[11px] font-bold flex items-center gap-1.5">
        <span className="text-emerald-100 uppercase">Tổng thưởng:</span>
        <span className="text-white font-black">{formatCurrency(stats.totalBonus)}</span>
      </span>
    </div>
  );

  return (
    <div className="flex flex-col h-full gap-2" data-saoviet-table={`saved-${config.id}`} data-nmc-kpi-detail-shell="saved-contest">
      <div
        className="flex-1 min-h-0 flex flex-col relative"
        style={{ backgroundColor: '#0F172A', boxShadow: '0 6px 24px rgba(0,0,0,0.55), 0 0 0 1px rgba(16, 185, 129, 0.10)' }}
      >
        {/* ====== MOBILE LAYOUT ====== */}
        <div className="md:hidden flex flex-col flex-1 min-h-0" data-nmc-kpi-detail-stack>
          {renderPosterBlock()}
          <div
            className="flex flex-shrink-0 items-center gap-1 px-1 py-1 border-b"
            style={{ backgroundColor: '#A7F3D0', borderColor: SHELL_COLOR }}
          >
            {renderFilterRow()}
          </div>
          {tableBlock}
          {!config.registeredProgram && footerBlock}
        </div>

        {/* ====== DESKTOP LAYOUT ====== */}
        <div className="hidden md:flex flex-col flex-1 min-h-0 nmc-desktop-detail-layout" data-nmc-kpi-detail-desktop>
          <div
            className="nmc-desktop-detail-controls flex flex-shrink-0 border mb-1.5"
            style={{ height: '160px', backgroundColor: '#C0C0C0', boxShadow: '0 4px 14px rgba(0,0,0,0.4)' }}
          >
            {/* Left: poster */}
            <div ref={exportPosterRef} className="relative overflow-hidden flex-shrink-0" style={{ backgroundColor: '#0F1729', width: '100%' }} data-contest-export-poster>
              {(posterUrl || config.posterUrl) ? (
                <img src={posterUrl || config.posterUrl} alt={config.title} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'fill' }} />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 text-[10px] text-center p-3 gap-1">
                  <Trophy className="w-5 h-5 text-emerald-400/70" />
                  <span className="text-emerald-300">{config.title}</span>
                  <span className="text-[8px] italic text-gray-500">Chưa có poster</span>
                </div>
              )}
              <div className="absolute right-2 top-2 z-10">{exportActions()}</div>
            </div>
            {/* Right: filter nhóm + search tên TVV */}
            <div
              className="nmc-desktop-detail-filters nmc-saoviet-detail-filters flex flex-row items-end gap-1.5 p-2 overflow-visible relative z-[200] border-l-2 [&>div]:min-w-0 [&>div]:flex-1"
              style={{ backgroundColor: '#D1D5DB', width: '100%', boxShadow: 'inset 2px 0 6px rgba(0,0,0,0.18), 0 2px 6px rgba(0,0,0,0.15)', borderColor: '#9CA3AF' }}
            >
              <div className="relative z-[200] flex min-w-0 flex-1 flex-col">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-gray-700 mb-0.5">Nhóm KD</span>
                <button
                  onClick={(e) => {
                    const dd = e.currentTarget.nextElementSibling as HTMLElement;
                    if (dd) dd.classList.toggle('hidden');
                  }}
                  className="h-8 min-h-8 w-full flex items-center justify-between px-1.5 py-1 text-[9px] font-bold"
                  style={{ backgroundColor: '#F9FAFB', border: '1px solid #6B7280', color: '#374151', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }}
                >
                  <span className="truncate">{nhomFilter.length === 0 ? 'Tất cả nhóm' : nhomFilter.length === 1 ? nhomFilter[0] : `${nhomFilter.length} nhóm`}</span>
                  <ChevronDown className="w-3 h-3 flex-shrink-0" />
                </button>
                <div data-nmc-multi-group-menu="1" aria-multiselectable="true" className="hidden absolute top-full left-0 right-0 mt-0.5 z-[300] bg-[#1a2332] border border-emerald-500/40 max-h-[120px] overflow-y-auto rounded-[2px] shadow-2xl">
                  <button
                    onClick={(e) => { setNhomFilter([]); (e.currentTarget.closest('.relative')?.querySelector('.absolute') as HTMLElement)?.classList.add('hidden'); }}
                    className={`w-full flex items-center justify-between gap-2 text-left px-2 py-0.5 text-[9px] hover:bg-emerald-500/20 ${nhomFilter.length === 0 ? 'text-emerald-300 font-bold' : 'text-emerald-200/70'}`}
                  >Tất cả nhóm</button>
                  {uniqueNhomList.map((n) => (
                    <button
                      key={n} aria-pressed={nhomFilter.includes(n)}
                      onClick={(e) => { setNhomFilter(prev => prev.includes(n) ? prev.filter(value => value !== n) : [...prev, n]); }}
                      className={`w-full flex items-center justify-between gap-2 text-left px-2 py-0.5 text-[9px] hover:bg-emerald-500/20 ${nhomFilter.includes(n) ? 'text-emerald-300 font-bold' : 'text-emerald-200/70'}`}
                    ><span className="flex-1 truncate">{n}</span>{nhomFilter.includes(n) && <span aria-hidden="true" className="ml-2 flex-shrink-0 text-[11px] font-black leading-none">✓</span>}</button>
                  ))}
                </div>
              </div>
              <div className="relative z-[200] flex min-w-0 flex-1 flex-col">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-gray-700 mb-0.5">Tên / Mã</span>
                <div className="flex h-8 min-h-8 items-center gap-1 px-1.5 py-1" style={{ backgroundColor: '#F9FAFB', border: '1px solid #6B7280', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }}>
                  <Search className="w-2.5 h-2.5 text-gray-600 flex-shrink-0" />
                  <input
                    type="text"
                    placeholder="Tìm tên / mã..."
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                    className="text-[9px] bg-transparent outline-none flex-1 min-w-0 text-gray-800 placeholder:text-gray-500"
                  />
                  {nameFilter && (
                    <button onClick={() => setNameFilter('')} className="text-gray-500 hover:text-red-600 flex-shrink-0">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {tableBlock}
          {!config.registeredProgram && footerBlock}
        </div>
      </div>
    </div>
  );
};

export default SavedContestInline;

