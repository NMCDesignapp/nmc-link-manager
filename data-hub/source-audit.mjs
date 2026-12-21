import XLSX from 'xlsx';
import { isDmsSource, isKpi04Source, readDmsSource, readKpi04Source, testOnly } from './dms-auto-source.mjs';

const rules = {
  'apm01-tvv': ['Giữ các dòng APM01 có mã TVV. Mã trùng hoặc thiếu thông tin bắt buộc sẽ dừng xử lý.'],
  'apm01-leaders': ['Chọn chức vụ Trưởng nhóm hoặc Trưởng ban từ APM01.'],
  'apm01-recruiters': ['Chọn chức vụ Tiền trưởng nhóm từ APM01; áp dụng quy tắc Văn phòng theo cấu hình.'],
  'bc02-sheet2': ['Giữ dòng có mã đại lý hoặc số hợp đồng. Đối chiếu APM01 và cơ cấu.'],
  'bc02-sheet4': ['Giữ dòng có mã đại lý hoặc số hợp đồng. Loại trạng thái thuộc danh sách TRỪ HỦY. Đối chiếu APM01 và cơ cấu.'],
};

function outputCount(input) {
  if (Array.isArray(input)) return input.length;
  const csv = typeof input === 'string' ? input : input?.csv;
  if (typeof csv !== 'string' || !csv.trim()) return 0;
  const book = XLSX.read(csv, { type: 'string', raw: true });
  const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, blankrows: false });
  return Math.max(0, rows.length - 1);
}

// Read only. Uses the same transformations as synchronization.
export async function inspectSource(source, readInput, settings = [], applyFilters) {
  let input, details = {}, file = source.file || '';
  if (isDmsSource(source)) {
    const result = await readDmsSource(source);
    input = result.input;
    details = result.audit || {};
    if (source.dmsTransform?.startsWith('apm01')) file = await testOnly.latestApm(source.file);
  } else if (isKpi04Source(source)) {
    const result = await readKpi04Source(source);
    input = result.input;
    details = result.audit || {};
  } else {
    input = await readInput(source);
  }
  const before = outputCount(input);
  const filtering = applyFilters ? applyFilters(input, source, settings) : null;
  if (filtering) input = filtering.input;
  const count = outputCount(input);
  let keys = source.kind === 'structure' && Array.isArray(input) ? input.map(row => {
    if (source.collection === 'tvv') return row['Mã TVV'];
    if (['leaders', 'recruiters'].includes(source.collection)) return row['Mã số'];
    return undefined;
  }) : null;
  if (['revenue-history', 'revenue-carryover'].includes(source.kind)) {
    const csv = typeof input === 'string' ? input : input?.csv;
    const book = typeof csv === 'string' ? XLSX.read(csv, { type: 'string', raw: true }) : null;
    const matrix = book ? XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: '', blankrows: false }) : [];
    const header = (matrix[0] || []).map(value => String(value ?? '').trim().toLocaleLowerCase('vi-VN'));
    const contractIndex = header.indexOf('số hợp đồng');
    if (contractIndex >= 0) keys = matrix.slice(1).map(row => row[contractIndex]);
  }
  return {
    id: source.id, kind: source.kind, collection: source.collection || '', file, sheet: source.sheet || '',
    supportingFiles: [
      ['APM01', source.apmFile], ['Cấu trúc đối chiếu', source.structureReferenceFile],
      ['Doanh số tham chiếu', source.legacyAdReferenceFile],
    ].filter(([, value]) => value).map(([label, value]) => ({ label, path: value })),
    inputAfterTransformCount: before, outputCount: count,
    filters: settings.find(item => item.id === source.id)?.filters || [],
    rules: rules[source.dmsTransform] || (isKpi04Source(source)
      ? ['Chỉ giữ dòng có cột “Số hợp đồng nhóm” để trống.', 'Chọn kỳ theo quy tắc KPI04, đối chiếu APM01 và nguồn AD.']
      : ['Đọc sheet đã cấu hình, bỏ dòng hoàn toàn trống. Các quy tắc ghi tiếp tục áp dụng tại app.']),
    details,
    ...(keys && keys.every(key => typeof key === 'string' && key.trim()) ? { keys } : {}),
  };
}

export async function auditAll(config, readInput, postJson, applyFilters) {
  const sources = [];
  for (const source of config.sources) {
    try { sources.push(await inspectSource(source, readInput, config.sourceSettings || [], applyFilters)); }
    catch (error) {
      sources.push({ id: source.id, file: source.file || '', error: error instanceof Error ? error.message : String(error) });
    }
  }
  return postJson(config, '/api/data-hub/audit', { sources });
}
