import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTVVContractProgressNote, getTVVQualifyingContractMap, getGroupTVVContractDetails, getGroupTVVContractProgress, getGroupTVVPassCountIPAFYP, isTVVPassCountMode, parseContestConfig, computeContestStats, computeGroupedData, filterDisplayContracts } from '../src/lib/contest-calculator.ts';
import type { Contract, GroupData } from '../src/lib/contest-calculator.ts';

function contract(agent: string, number: string, ip = 6, afyp = 12): Contract {
  return { id: `${agent}:${number}`, contractNumber: number, agentCode: agent, agentName: agent,
    maNhom: 'G1', nhom: 'Group 1', effectiveDate: '2026-10-10', pdt10DT: ip, afyp } as Contract;
}
const group: GroupData = { maNhom: 'G1', nhom: 'Group 1', leader: { agentCode: 'TN', agentName: 'Leader', position: 'TN' }, contracts: [], totalFYP: 0, totalAFYP: 0, contractCount: 0, activityRounds: 0, memberCount: 0 };
const config = parseContestConfig({ conditionType: 'pass_count_contracts', targetType: 'nhom', secondaryIPMin: 6, secondaryAFYPMin: 12, tvvContractCountMin: 2 });
const structureFor = (rows: Contract[]) => rows.map((row, index) => ({
  id: `apm01-${row.agentCode}-${index}`,
  agentCode: row.agentCode,
  agentName: row.agentName,
  maBanNhom: row.maNhom,
  chucVu: 'TVV',
  ngayBatDau: '2026-01-01',
  maTVVTuyendung: row.recruiterCode || '',
}));

test('each HĐ must meet BOTH inclusive thresholds; totals cannot substitute', () => {
  const rows = [contract('A', '1'), contract('A', '2'), contract('B', '3', 20, 11), contract('B', '4', 5, 30), contract('C', '5', 100, 100)];
  assert.deepEqual([...getTVVQualifyingContractMap(rows, 6, 12, 2).keys()], ['A']);
});
test('distinct contracts, each TVV once, adjustable minimum', () => {
  const a = contract('A', '1');
  assert.equal(getTVVQualifyingContractMap([a, { ...a, id: 'duplicate' }], 6, 12, 2).size, 0);
  const rows = [a, contract('A', '2'), contract('A', '3')];
  assert.equal(getTVVQualifyingContractMap(rows, 6, 12, 3).size, 1);
  assert.equal(getTVVQualifyingContractMap(rows, 6, 12, 4).size, 0);
  assert.equal(getTVVQualifyingContractMap([], 0, 0, 1).size, 0);
});
test('leader switch and group boundaries agree with shared count', () => {
  const rows = [contract('A', '1'), contract('A', '2'), contract('TN', '1'), contract('TN', '2'), { ...contract('OTHER', '1'), maNhom: 'G2' }, { ...contract('OTHER', '2'), maNhom: 'G2' }];
  const structure = structureFor(rows);
  assert.equal(getGroupTVVContractDetails(group, rows, [], config, structure).length, 1);
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], config, structure), 1);
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], { ...config, includeTNInPassCount: true }, structure), 2);
  assert.equal(isTVVPassCountMode('pass_count_contracts'), true);
});
test('old total-IP+AFYP mode keeps counting totals', () => {
  const rows = [contract('A', '1', 3, 6), contract('A', '2', 3, 6)];
  const structure = structureFor(rows);
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], { ...config, conditionType: 'pass_count_ip_afyp' }, structure), 1);
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], config, structure), 0);
});
test('missing contract numbers keep distinct source rows; zero sales never invent TVV', () => {
  const rows = [{ ...contract('A', ''), id: 'row-1' }, { ...contract('A', ''), id: 'row-2' }];
  assert.equal(getTVVQualifyingContractMap(rows, 0, 0, 2).size, 1);
  assert.equal(getGroupTVVContractDetails(group, [], [{ maNhom: 'G1', agentCode: 'A' } as never], { ...config, secondaryIPMin: 0, secondaryAFYPMin: 0 }).length, 0);
});

test('saved configuration and group reward stats use the TVV count', () => {
  const rows = [contract('A', '1'), contract('A', '2')];
  const saved = parseContestConfig({ ...config, bonusTiers: JSON.stringify([{ id: '1', minFYP: 1, maxFYP: null, bonusAmount: 500, bonusType: 'money_per_tvv', bonusText: '', bonusPercent: 0 }]) });
  assert.equal(saved.tvvContractCountMin, 2);
  const stats = computeContestStats(rows, [{ ...group, contracts: rows }], [], [], saved, [], structureFor(rows));
  assert.equal(stats.achievedCount, 1);
  assert.equal(stats.totalBonus, 500);
});

test('show pending TVV with valid HĐ, but count and reward only TVV reaching the required HĐ', () => {
  const rows = [contract('PASS', '1'), contract('PASS', '2'), contract('PENDING', '1'), contract('INVALID', '1', 5, 99), contract('INVALID', '2', 99, 11)];
  const structure = structureFor(rows);
  const progress = getGroupTVVContractProgress(group, rows, [], config, structure);
  assert.deepEqual(progress.map(agent => [agent.agentCode, agent.contracts.length, agent.qualified]), [
    ['PASS', 2, true], ['PENDING', 1, false],
  ]);
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], config, structure), 1);
  const saved = { ...config, bonusTiers: [{ id: '1', minFYP: 1, maxFYP: null, bonusAmount: 500, bonusType: 'money_per_tvv' as const, bonusText: '', bonusPercent: 0 }] };
  assert.equal(computeContestStats(rows, [{ ...group, contracts: rows }], [], [], saved, [], structureFor(rows)).totalBonus, 500);
});

test('valid HĐ of pending TVV stay visible and names sort inside the group', () => {
  const rows = [
    { ...contract('CODE-A', '1'), agentName: 'TVV Châu' },
    { ...contract('CODE-Z', '1'), agentName: 'TVV An' },
    { ...contract('CODE-Z', '2', 5, 12), agentName: 'TVV An' },
    { ...contract('CODE-M', '1'), agentName: 'TVV Bình' },
  ];
  const structure = structureFor(rows);
  const progress = getGroupTVVContractProgress(group, rows, [], config, structure);
  assert.deepEqual(progress.map(agent => agent.contracts[0].agentName), ['TVV An', 'TVV Bình', 'TVV Châu']);
  assert.deepEqual(progress.map(agent => agent.contracts.length), [1, 1, 1]);
  assert.ok(progress.every(agent => !agent.qualified));
  assert.equal(getGroupTVVPassCountIPAFYP(group, rows, [], config, structure), 0);
  assert.ok(getGroupTVVContractProgress(group, rows, [], { ...config, tvvContractCountMin: 1 }, structure).every(agent => agent.qualified));
});

test('pending TVV obey group membership, TN switch and distinct-HĐ rule', () => {
  const a = contract('A', '1');
  const rows = [a, { ...a, id: 'duplicate-row' }, contract('TN', '1'), { ...contract('OTHER', '1'), maNhom: 'G2' }];
  const structure = structureFor(rows);
  assert.deepEqual(getGroupTVVContractProgress(group, rows, [], config, structure).map(agent => [agent.agentCode, agent.contracts.length, agent.qualified]), [['A', 1, false]]);
  assert.deepEqual(getGroupTVVContractProgress(group, rows, [], { ...config, includeTNInPassCount: true }, structure).map(agent => agent.agentCode), ['A', 'TN']);
  assert.deepEqual(getGroupTVVContractProgress(group, [], [], config, structure), []);
});

test('qualified TVV precede pending TVV; pending counts descend then Vietnamese names', () => {
  const rows = [contract('An', '1'), contract('Bình', '1'), contract('Bình', '2'), contract('Châu', '1'), contract('Châu', '2'), contract('Z', '1'), contract('Z', '2'), contract('Z', '3')];
  const progress = getGroupTVVContractProgress(group, rows, [], { ...config, tvvContractCountMin: 3 }, structureFor(rows));
  assert.deepEqual(progress.map(a => a.agentCode), ['Z', 'Bình', 'Châu', 'An']);
  assert.equal(progress.filter(a => a.qualified).length, 1);
  assert.equal(formatTVVContractProgressNote(1, false), '- 01 HĐ');
  assert.equal(formatTVVContractProgressNote(2, false), '- 02 HĐ');
  assert.equal(formatTVVContractProgressNote(3, true), '');
});

test('TTN contract tracker uses direct recruiter relation, never business-group membership', () => {
  const rows = [
    { ...contract('DIRECT', '1'), maNhom: 'OTHER-GROUP' },
    { ...contract('DIRECT', '2'), maNhom: 'OTHER-GROUP' },
    contract('SAME-GROUP-WRONG-RECRUITER', '3'),
    contract('SAME-GROUP-WRONG-RECRUITER', '4'),
  ];
  const leaders = [{ maNhom: 'G1', nhom: 'Group 1', agentCode: 'TN', agentName: 'Trưởng nhóm', position: 'Trưởng nhóm' }];
  const recruiters = [
    { id: 'ttn', nhom: 'Group 1', agentCode: 'TTN', agentName: 'Tiền trưởng nhóm', position: 'Tiền trưởng nhóm', startDate: null, ngayHieuLuc: null },
    { id: 'other', nhom: 'Group 1', agentCode: 'OTHER-TTN', agentName: 'TTN khác', position: 'Tiền trưởng nhóm', startDate: null, ngayHieuLuc: null },
  ];
  const structure = [
    { id: 'direct', agentCode: 'DIRECT', agentName: 'TVV trực tiếp', maBanNhom: 'OTHER-GROUP', chucVu: 'TVV', ngayBatDau: null, maTVVTuyendung: 'TTN' },
    { id: 'wrong', agentCode: 'SAME-GROUP-WRONG-RECRUITER', agentName: 'TVV khác', maBanNhom: 'G1', chucVu: 'TVV', ngayBatDau: null, maTVVTuyendung: 'OTHER-TTN' },
  ];
  const directConfig = { ...config, groupLeaderScope: 'ttn' as const, groupTVVSource: 'recruited_by_leader' as const, participants: ['TTN'] };
  const filtered = filterDisplayContracts(rows, directConfig, [], recruiters, structure, leaders as never[]);
  assert.deepEqual(filtered.map(row => row.agentCode), ['DIRECT', 'DIRECT']);
  const [result] = computeGroupedData(filtered, directConfig, [], recruiters, leaders, structure);
  assert.equal(result.leader?.agentCode, 'TTN');
  assert.equal(result.nhom, 'Group 1');
  assert.deepEqual(result.memberAgentCodes, ['DIRECT']);
  assert.equal(getGroupTVVPassCountIPAFYP(result, filtered, [], directConfig, structure), 1);
});

test('ngày bắt đầu cấu hình lọc đúng TVV APM01, kể cả khi phạm vi là tất cả TVV', () => {
  const rows = [contract('BEFORE', '1'), contract('AFTER', '1'), contract('AFTER', '2')];
  const structure = [
    { id: 'before', agentCode: 'BEFORE', agentName: 'Trước mốc', maBanNhom: 'G1', chucVu: 'TVV', ngayBatDau: '2026-08-31', maTVVTuyendung: '' },
    { id: 'after-1', agentCode: 'AFTER', agentName: 'Sau mốc', maBanNhom: 'G1', chucVu: 'TVV', ngayBatDau: '2026-09-01', maTVVTuyendung: '' },
  ];
  const filtered = getGroupTVVContractProgress(group, rows, [], {
    ...config,
    countedTVVScope: 'all',
    countedTVVStartDate: '2026-09-01',
  }, structure);
  assert.deepEqual(filtered.map(item => item.agentCode), ['AFTER']);
});
