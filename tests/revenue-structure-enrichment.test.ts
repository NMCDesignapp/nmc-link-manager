import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRevenueStructureLookup, enrichRevenueRowFromStructure } from '../src/lib/revenue-structure-enrichment.ts';

test('enriches missing KPI04 metadata by Mã TVV', () => {
  const lookup = buildRevenueStructureLookup(
    [{ agentCode: 'D001', agentName: 'TVV Một', maBanNhom: 'G001', chucVu: 'Trưởng nhóm', ngayBatDau: '2026-01-02' as any, maTVVTuyendung: 'D002' }],
    [{ maBanNhom: 'G001', tenBanNhom: 'Nhóm Một', maAD: 'AD001' }],
    [{ maAD: 'AD001', tenAD: 'AD Một', maPhong: 'P001' }],
    [{ maPhong: 'P001', tenPhong: 'Phòng Một' }],
  );
  const row: any = { agentCode: 'd001', agentName: '', position: '', ban: '', nhom: '', maNhom: '', ad: '', recruiterCode: '', startDate: '' };
  enrichRevenueRowFromStructure(row, lookup.get('D001'));
  assert.equal(row.agentName, 'TVV Một'); assert.equal(row.position, 'Trưởng nhóm'); assert.equal(row.ban, 'Phòng Một');
  assert.equal(row.nhom, 'Nhóm Một'); assert.equal(row.maNhom, 'G001'); assert.equal(row.ad, 'AD Một');
  assert.equal(row.recruiterCode, 'D002'); assert.equal(row.startDate, '2026-01-02');
});

test('does not overwrite KPI04 metadata already present', () => {
  const row: any = { agentCode: 'D001', agentName: 'Tên KPI04', position: 'Chức vụ KPI04', ad: 'AD KPI04', startDate: '2026-03-03' };
  enrichRevenueRowFromStructure(row, { agentName: 'Tên cấu trúc', chucVu: 'Chức vụ cấu trúc', tenAD: 'AD cấu trúc', ngayBatDau: '2026-01-01' });
  assert.equal(row.agentName, 'Tên KPI04'); assert.equal(row.position, 'Chức vụ KPI04'); assert.equal(row.ad, 'AD KPI04'); assert.equal(row.startDate, '2026-03-03');
});
