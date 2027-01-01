import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLuot, evaluateSecondaryConditions, parseContestConfig,
  resolveActivityRoundThreshold, computeTVVTotalRows, computeContestStats,
  type Contract,
} from '../src/lib/contest-calculator.ts';

const row = (code: string, value: number): Contract => ({
  id: code, contractNumber: code, agentCode: code, agentName: code,
  effectiveDate: '2026-09-10', issueDate: '2026-09-15', nhom: 'G', maNhom: 'G',
  pdt10DT: value, afyp: value * 2, tinhLuot3tr: value,
} as Contract);
const rows = [row('BELOW', 4_999_999), row('AT', 5_000_000), row('STANDARD', 12_000_000)];

test('new default and legacy 3m become 5m; custom thresholds and standard stay independent', () => {
  for (const value of [undefined, null, 3_000_000, 5_000_000]) {
    assert.equal(resolveActivityRoundThreshold(value), 5_000_000);
    const config = parseContestConfig({ luotHDThreshold: value });
    assert.equal(config.luotHDThreshold, 5_000_000);
    assert.equal(config.luotHDCTThreshold, 12_000_000);
  }
  assert.equal(resolveActivityRoundThreshold(7_000_000), 7_000_000);
  assert.equal(parseContestConfig({ luotHDThreshold: 7_000_000, luotHDCTThreshold: 15_000_000 }).luotHDCTThreshold, 15_000_000);
});

test('5m boundary applies without summing subthreshold HĐ; normalized TVV counts only once', () => {
  assert.equal(calculateLuot(rows, 3_000_000, 'activity_round'), 2);
  assert.equal(calculateLuot(rows, 12_000_000, 'activity_round_standard'), 1);
  assert.equal(calculateLuot([row('A', 3_000_000), row('A', 3_000_000)], 5_000_000, 'activity_round'), 0);
  assert.equal(calculateLuot([row(' a ', 5_000_000), row('A', 6_000_000)], 5_000_000, 'activity_round'), 1);
});

test('supplementary activity threshold changes but IP/AFYP and standard rounds stay complete', () => {
  const result = evaluateSecondaryConditions(rows, { useSecondaryCondition: true, secondaryLuotHDMin: 3, luotHDThreshold: 3_000_000 });
  assert.equal(result.luotHD, 2);
  assert.equal(result.luotHDC, 1);
  assert.equal(result.totalIP, rows.reduce((sum, item) => sum + item.pdt10DT, 0));
  assert.equal(result.passed, false);
});

test('saved result rows and summary pay only the two agents reaching 5m', () => {
  const config = parseContestConfig({
    conditionType: 'activity_round', targetType: 'tvv', luotHDThreshold: 3_000_000,
    bonusTiers: JSON.stringify([{ id: 'round', minFYP: 1, maxFYP: null, bonusType: 'money_per_round', bonusAmount: 100 }]),
  });
  const details = computeTVVTotalRows(rows, config, [], []);
  assert.equal(details.reduce((sum, detail) => sum + detail.value, 0), 2);
  assert.equal(computeContestStats(rows, [], details, [], config).totalBonus, 200);
});
