import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { isDmsSource, isKpi04Source, readDmsSource, readKpi04Source } from './dms-auto-source.mjs';
import { auditAll } from './source-audit.mjs';

const AGENT_VERSION = '2.6.1-20270101';
const root = path.dirname(fileURLToPath(import.meta.url));
const configPath = process.env.NMC_DATA_HUB_CONFIG || path.join(root, 'data-hub.config.json');
const statePath = path.join(root, '.nmc-data-hub-state.json');
const activateOnly = process.argv.includes('--activate');
const diagnoseOnly = process.argv.includes('--diagnose');
const dmsShadowOnly = process.argv.includes('--dms-shadow');
const once = process.argv.includes('--once') || activateOnly || diagnoseOnly;
const force = process.argv.includes('--force') || process.argv.includes('--once');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const REVENUE_HISTORY_HEADERS = [
  'STT', 'Ban', 'Nhóm', 'Mã Ban/Nhóm', 'Mã ĐL', 'Tên', 'Chức vụ',
  'Ngày bắt đầu làm việc', 'Số hợp đồng', 'Ngày hiệu lực', 'Ngày phát hành',
  'PĐT + 10% ĐT', 'AFYP', 'AD', 'TÍNH LƯỢT 3 tr', 'MÃ ĐL TD',
];

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch { return fallback; }
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function normalizeSource(source) {
  const normalized = { ...source };
  if (!normalized.kind && normalized.id === 'tamthu-detail-view') normalized.kind = 'tamthu-detail';
  if (normalized.kind === 'tamthu-detail-view') normalized.kind = 'tamthu-detail';
  return normalized;
}

function readWorkbook(file) {
  try {
    return XLSX.readFile(file, { raw: true, cellDates: true });
  } catch (error) {
    throw new Error(`Không đọc được file ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function compactWorksheetValues(sheet) {
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: false })
    .filter(row => row.some(cell => String(cell ?? '').trim() !== ''));
}

function normalizedHeader(value) {
  return String(value ?? '').trim().toLocaleLowerCase('vi-VN');
}

function applyColumnFilters(input, source, settings) {
  const filters = settings?.find(item => item.id === source.id)?.filters || [];
  const structured = Array.isArray(input);
  const rawCsv = typeof input === 'string' ? input : input?.csv;
  const countRows = () => structured ? input.length : csvDataRowCount(rawCsv);
  if (!filters.length) return { input, readCount: countRows(), sentCount: countRows() };
  if (['revenue-history', 'revenue-carryover'].includes(source.kind) || isKpi04Source(source) || isDmsSource(source)) {
    throw new Error('Chưa áp dụng lọc cho KPI04/DMS đã chốt để tránh thay thế thiếu dữ liệu lịch sử.');
  }
  let headers, rows;
  if (structured) {
    headers = input.length ? Object.keys(input[0]) : [];
    rows = input;
  } else {
    if (typeof rawCsv !== 'string') throw new Error('Định dạng dữ liệu không hỗ trợ lọc theo cột.');
    const workbook = XLSX.read(rawCsv, { type: 'string', raw: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const matrix = sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false }) : [];
    headers = (matrix[0] || []).map(String);
    rows = matrix.slice(1).map(row => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ''])));
  }
  const checks = filters.map(filter => {
    const key = headers.find(header => normalizedHeader(header) === normalizedHeader(filter.column));
    if (key === undefined) throw new Error(`Không tìm thấy cột “${filter.column}” trong file ${source.file || source.id}.`);
    return { ...filter, key };
  });
  const filtered = rows.filter(row => checks.every(filter => {
    const actual = String(row[filter.key] ?? '').trim();
    const expected = String(filter.value ?? '').trim();
    if (filter.operator === 'not-empty') return actual !== '';
    if (filter.operator === 'contains') return actual.toLocaleLowerCase('vi-VN').includes(expected.toLocaleLowerCase('vi-VN'));
    if (filter.operator === 'greater-than' || filter.operator === 'less-than') {
      const left = Number(actual.replace(/[^\d,.-]/g, '').replace(',', '.'));
      const right = Number(expected.replace(',', '.'));
      if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
      return filter.operator === 'greater-than' ? left > right : left < right;
    }
    return actual.toLocaleLowerCase('vi-VN') === expected.toLocaleLowerCase('vi-VN');
  }));
  if (structured) return { input: filtered, readCount: rows.length, sentCount: filtered.length };
  const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet([headers, ...filtered.map(row => headers.map(header => row[header]))]), { FS: ',', RS: '\n', forceQuotes: true });
  return { input: typeof input === 'string' ? csv : { ...input, csv }, readCount: rows.length, sentCount: filtered.length };
}
function findHeaderIndex(headers, candidates) {
  const accepted = new Set(candidates.map(normalizedHeader));
  return headers.findIndex(value => accepted.has(normalizedHeader(value)));
}

function revenueWorksheetValues(sheet, options = {}) {
  const values = compactWorksheetValues(sheet);
  if (values.length === 0) return values;

  const headers = values[0];
  const contractNumberIndex = findHeaderIndex(headers, ['Số hợp đồng', 'Số HĐ', 'contractNumber']);
  const effectiveDateIndex = findHeaderIndex(headers, ['Ngày hiệu lực', 'Ngày HL', 'effectiveDate']);
  const agentCodeIndex = findHeaderIndex(headers, ['Mã ĐL', 'Mã đại lý', 'Mã số', 'agentCode']);
  // Sheet 4 (Tạm thu) và từng sheet Doanhso là tập hợp HĐ gốc: chỉ bỏ hàng hoàn toàn trống.
  // Không lọc theo Mã ĐL, ngày hiệu lực, ngày phát hành hay giá trị thưởng.
  const requiredIndex = options.allNonEmptyRows
    ? -1
    : (options.requireAgentCode ? agentCodeIndex : effectiveDateIndex);

  if (!options.allNonEmptyRows && options.requireAgentCode && agentCodeIndex < 0) {
    throw new Error('Không tìm thấy cột "Mã ĐL" trong sheet doanh số tháng hiện tại.');
  }

  const rows = values.slice(1)
    // Mọi hàng dữ liệu thực của sheet đều được giữ, không lọc theo cột ngày hay mã.
    .filter(row => requiredIndex < 0 || String(row[requiredIndex] ?? '').trim() !== '')
    .map(row => {
      const next = [...row];
      // Số hợp đồng là mã định danh. Khi Excel lưu mã 14 chữ số dưới dạng số,
      // SheetJS sẽ đổi thành 1E+13 nếu dựng lại CSV với định dạng General.
      // Ép riêng cột này thành chuỗi, giữ nguyên toàn bộ chữ số đang lưu.
      if (contractNumberIndex >= 0 && typeof next[contractNumberIndex] === 'number') {
        next[contractNumberIndex] = String(next[contractNumberIndex]);
      }
      return next;
    });

  return [headers, ...rows];
}

function csvFromWorkbook(file, sheetName, options = {}) {
  const workbook = readWorkbook(file);
  const name = sheetName || workbook.SheetNames[0];
  const sheet = workbook.Sheets[name];
  if (!sheet) throw new Error(`Không tìm thấy sheet "${name}" trong ${file}. Có: ${workbook.SheetNames.join(', ')}`);

  // Excel có thể giữ used-range tới hàng nghìn dòng chỉ vì định dạng cũ.
  // Nếu sheet_to_csv trực tiếp, các hàng trống vẫn thành CSV có dấu phẩy và
  // bị bộ đếm hiểu nhầm là dữ liệu. Chỉ xuất các hàng thực sự có giá trị.
  let values = options.revenueRowsOnly
    ? revenueWorksheetValues(sheet, { allNonEmptyRows: options.allNonEmptyRows === true, requireAgentCode: options.requireAgentCode === true })
    : compactWorksheetValues(sheet);
  if (values.length === 0) return '';
  if (options.isoDates) values = values.map(row => row.map(value => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` : value));
  return XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(values), { FS: ',', RS: '\n', forceQuotes: true });
}

function bangkokYearMonth() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date());
  return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}`;
}

function historicalRevenueFromWorkbook(file) {
  const workbook = readWorkbook(file);
  const currentMonth = bangkokYearMonth();
  const year = currentMonth.slice(0, 4);
  const rows = [];
  const months = [];
  let exportedHeaders = null;
  let baseHeaders = null;
  let sourceIndex = -1;

  for (const name of workbook.SheetNames) {
    if (!/^(?:[1-9]|1[0-2])$/.test(name)) continue;
    const month = `${year}-${name.padStart(2, '0')}`;
    // Tháng hiện tại CHỈ đến từ Tamthu.xlsx/Sheet 4.
    // Những sheet Doanhso còn lại được gắn tháng theo TÊN sheet, không theo ngày trong dòng.
    if (month === currentMonth) continue;
    months.push(month);
    const values = revenueWorksheetValues(workbook.Sheets[name], { allNonEmptyRows: true });
    if (values.length === 0) continue;
    const headers = values[0];
    if (baseHeaders === null) {
      baseHeaders = headers;
      sourceIndex = findHeaderIndex(headers, ['Nguồn dữ liệu', 'Nguồn DL', 'nguonDuLieu']);
      exportedHeaders = sourceIndex < 0 ? [...headers, 'Nguồn dữ liệu'] : [...headers];
    } else if (
      headers.length !== baseHeaders.length ||
      headers.some((header, i) => normalizedHeader(header) !== normalizedHeader(baseHeaders[i]))
    ) {
      throw new Error(`Tiêu đề Sheet ${name} trong Doanhso không đồng nhất các tháng trước; dừng đồng bộ để tránh lệch cột.`);
    }
    for (const sourceRow of values.slice(1)) {
      const row = [...sourceRow];
      const original = sourceIndex >= 0 ? String(row[sourceIndex] ?? '').trim() : '';
      const value = `NMC_DOANHSO:${month}${original ? `|${original}` : ''}`;
      if (sourceIndex < 0) row.push(value);
      else row[sourceIndex] = value;
      rows.push(row);
    }
  }

  if (!exportedHeaders) exportedHeaders = [...REVENUE_HISTORY_HEADERS, 'Nguồn dữ liệu'];
  const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet([exportedHeaders, ...rows]), {
    FS: ',', RS: '\n', forceQuotes: true,
  });
  return { csv, months };
}

function rowsFromWorkbook(file, sheetName) {
  const workbook = readWorkbook(file);
  const name = sheetName || workbook.SheetNames[0];
  const sheet = workbook.Sheets[name];
  if (!sheet) throw new Error(`Không tìm thấy sheet "${name}" trong ${file}. Có: ${workbook.SheetNames.join(', ')}`);
  return XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
}

async function inputFromSource(source) {
  if (isKpi04Source(source)) return (await readKpi04Source(source)).input;
  if (isDmsSource(source)) return (await readDmsSource(source)).input;
  if (!source?.file) throw new Error(`Nguồn "${source?.id || 'không tên'}" chưa khai báo file.`);
  try {
    await fs.access(source.file);
  } catch {
    throw new Error(`Không tìm thấy file: ${source.file}`);
  }

  if (source.kind === 'revenue-history') return historicalRevenueFromWorkbook(source.file);
  if (source.kind === 'revenue-carryover') {
    const month = bangkokYearMonth();
    return { month, csv: csvFromWorkbook(source.file, String(Number(month.slice(5))), { revenueRowsOnly: true, allNonEmptyRows: true, isoDates: true }) };
  }
  if (source.kind === 'structure' || source.kind === 'tamthu-detail') return rowsFromWorkbook(source.file, source.sheet);

  const extension = path.extname(source.file).toLowerCase();
  if (extension === '.csv') return fs.readFile(source.file, 'utf8');
  if (extension === '.xlsx' || extension === '.xls' || extension === '.xlsm') {
    return csvFromWorkbook(source.file, source.sheet, {
      revenueRowsOnly: source.kind === 'revenue',
      allNonEmptyRows: source.kind === 'revenue' && source.replaceCurrentMonth === true,
    });
  }
  throw new Error(`Định dạng chưa hỗ trợ: ${extension}. Hãy dùng CSV hoặc Excel.`);
}

function hasData(input, source) {
  if (source.kind === 'structure' || source.kind === 'tamthu-detail') return Array.isArray(input) && input.length > 0;
  if (source.kind === 'revenue-carryover') return typeof input?.csv === 'string' && input.csv.trim().length > 0 && /^\d{4}-\d{2}$/.test(input.month);
  if (source.kind === 'revenue-history') {
    return Array.isArray(input?.months) && input.months.length > 0 && typeof input?.csv === 'string';
  }
  const csv = source.kind === 'revenue-history' ? input?.csv : input;
  if (typeof csv !== 'string') return false;
  const rows = csv.split(/\r?\n/).filter(line => line.trim() !== '');
  const minimum = (source.kind === 'revenue' || source.kind === 'revenue-history') ? 2 : 1;
  return rows.length >= minimum;
}

function csvDataRowCount(csv) {
  if (typeof csv !== 'string') return 0;
  const lines = csv.split(/\r?\n/).filter(line => line.trim() !== '');
  return Math.max(0, lines.length - 1);
}

function getToken(config) {
  return config.token || process.env[config.tokenEnv || 'NMC_DATA_HUB_TOKEN'];
}

async function postJson(config, endpoint, body, options = {}) {
  const token = getToken(config);
  if (!token) throw new Error(`Chưa có khóa kết nối. Thiết lập ${config.tokenEnv || 'NMC_DATA_HUB_TOKEN'} trên Windows.`);

  const attempts = Math.max(1, Number(options.attempts) || 3);
  const timeoutMs = Math.max(5_000, Number(options.timeoutMs) || 120_000);
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(new URL(endpoint, config.appUrl), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-nmc-data-hub-token': token,
          'x-nmc-data-hub-version': AGENT_VERSION,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) return payload;

      const message = payload?.error || payload?.details || `Máy chủ trả lỗi HTTP ${response.status}`;
      const retryable = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
      if (!retryable || attempt === attempts) throw new Error(message);
      lastError = new Error(message);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === attempts) throw lastError;
    } finally {
      clearTimeout(timer);
    }
    await sleep(1200 * attempt);
  }

  throw lastError || new Error('Không kết nối được Main App.');
}

function validateRevenuePayload(source, input, payload) {
  if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
    throw new Error(`Máy chủ báo lỗi đồng bộ doanh số: ${payload.errors.join('; ')}`);
  }

  if (source.replaceCurrentMonth === true) {
    const expectedMonth = bangkokYearMonth();
    const expectedRows = csvDataRowCount(input);
    const importedRows = Number(payload?.contracts ?? 0);
    if (payload?.currentMonth !== expectedMonth) {
      throw new Error(`Máy chủ xác nhận sai tháng hiện tại: cần ${expectedMonth}, nhận ${payload?.currentMonth || 'trống'}.`);
    }
    if (importedRows !== expectedRows) {
      throw new Error(`Sheet ${source.sheet || ''} có ${expectedRows} dòng nhưng máy chủ nhận ${importedRows}; sẽ tự thử lại.`);
    }
  }
}

async function importOne(config, rawSource, state, forceImport, now = new Date()) {
  const source = normalizeSource(rawSource);
  // Capture the destination once, so a request crossing midnight cannot be
  // recorded as synced for a different year. Club membership is not year-scoped.
  const structureYear = source.kind === 'structure' && source.collection !== 'clb-members'
    ? Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric' }).format(now))
    : null;
  // Fail closed: DMS transformations may replace live structure/revenue snapshots.
  // A configured DMS source is readable by --dms-shadow, but NEVER writable
  // until both the global and the per-source guard are explicitly enabled.
  if (isDmsSource(source) && !(config.enableDmsWrites === true && source.enableWrite === true)) {
    throw new Error('Nguồn DMS chỉ được chạy shadow; chưa bật đồng thời enableDmsWrites và enableWrite.');
  }
  const originalInput = await inputFromSource(source);
  const filtering = applyColumnFilters(originalInput, source, config.sourceSettings || []);
  const rawInput = filtering.input;
  const historyInput = ['revenue-history', 'revenue-carryover'].includes(source.kind) ? rawInput : null;
  const input = historyInput ? historyInput.csv : rawInput;

  if ((!source.allowEmpty || source.kind === 'revenue-carryover') && !hasData(rawInput, source)) {
    throw new Error(`Nguồn "${source.id}" không có dữ liệu hợp lệ; không công bố bản rỗng.`);
  }

  const checksumPayload = historyInput ? JSON.stringify(historyInput) : (typeof input === 'string' ? input : JSON.stringify(input));
  // Quy tắc nguồn doanh số thay đổi: force lại 1 vòng đồng bộ khi cập nhật Data Hub,
  // ngay cả khi Tamthu.xlsx và Doanhso.xlsx chưa được sửa từ lần nhập cũ.
  const sourceSchemaVersion = isDmsSource(source) ? 'dms-v1:' + source.dmsTransform
    : isKpi04Source(source) ? 'kpi04-v1:' + source.kpi04Transform
    : ['revenue', 'revenue-history', 'revenue-carryover'].includes(source.kind)
    ? 'authoritative-sheet-month-v2'
    : 'unchanged';
  const destinationSchema = structureYear === null ? sourceSchemaVersion : `${sourceSchemaVersion}|structure-year:${structureYear}`;
  const checksum = sha256(`${destinationSchema}|${checksumPayload}`);
  if (!forceImport && state.sources?.[source.id]?.checksum === checksum) {
    return { id: source.id, changed: false, ok: true, count: state.sources[source.id].count ?? null };
  }

  let payload;
  if (source.kind === 'revenue') {
    payload = await postJson(config, '/api/sync', {
      source: 'nmc-data-hub', contractCsv: input, staffCsv: '', recruiterCsv: '',
      replaceCurrentRevenueMonth: source.replaceCurrentMonth === true,
    });
    validateRevenuePayload(source, input, payload);
  } else if (source.kind === 'revenue-history') {
    payload = await postJson(config, '/api/sync', {
      source: 'nmc-data-hub', contractCsv: input, staffCsv: '', recruiterCsv: '',
      replaceHistoricalRevenueMonths: historyInput.months,
      preserveHistoricalMetadata: source.kpi04Transform === 'history',
    });
    if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
      throw new Error(`Máy chủ báo lỗi đồng bộ doanh số lịch sử: ${payload.errors.join('; ')}`);
    }
  } else if (source.kind === 'revenue-carryover') {
    // Completely separate storage: this request cannot replace revenue months.
    payload = await postJson(config, '/api/sync', { source: 'nmc-data-hub', carryoverCsv: input, carryoverMonth: historyInput.month });
    if (payload?.carryoverMonth !== historyInput.month || payload?.count !== csvDataRowCount(input) || payload?.errors?.length) throw new Error('Máy chủ chưa xác nhận đủ dữ liệu HĐ tồn.');
  } else if (source.kind === 'saoviet') {
    payload = await postJson(config, '/api/saoviet-data/sync', { source: 'nmc-data-hub', program: source.program, csv: input });
  } else if (source.kind === 'structure') {
    payload = await postJson(config, '/api/structure/sync', {
      source: 'nmc-data-hub', collection: source.collection, rows: input,
      ...(structureYear === null ? {} : { year: structureYear }),
    });
    if (structureYear !== null && payload?.year !== structureYear) {
      throw new Error(`Máy chủ xác nhận sai năm Cấu trúc: cần ${structureYear}, nhận ${payload?.year ?? 'trống'}. Không ghi nhận đã đồng bộ.`);
    }
  } else if (source.kind === 'tamthu-detail') {
    const monthKey = new Date().toISOString().slice(0, 7);
    payload = await postJson(config, '/api/tamthu-detail', { source: 'nmc-data-hub', monthKey, rows: input });
  } else {
    throw new Error(`Nguồn "${source.id}" có kind không hợp lệ: ${source.kind}`);
  }

  state.sources ||= {};
  state.sources[source.id] = {
    checksum,
    syncedAt: new Date().toISOString(),
    count: payload.count ?? payload.contracts ?? null,
    sourceFile: source.file,
    agentVersion: AGENT_VERSION,
    ...(structureYear === null ? {} : { year: structureYear }),
  };
  console.log(`✓ ${source.id}: đã đồng bộ`, payload.count ?? payload.contracts ?? '');
  return { id: source.id, changed: true, ok: true, count: payload.count ?? payload.contracts ?? null };
}

async function heartbeat(config, phase = 'heartbeat', results = undefined) {
  const response = await postJson(config, '/api/data-hub/status', {
    phase,
    ...(results ? { results } : {}),
    appliedSourceSettings: JSON.stringify(config.sourceSettings || []),
    agentVersion: AGENT_VERSION,
    machine: os.hostname(),
    config: {
      appUrl: config.appUrl, watchIntervalSeconds: Number(config.watchIntervalSeconds) || 15,
      activationSource: config.activationSource || 'all',
      sources: config.sources.map(source => Object.fromEntries(
        ['id','kind','file','sheet','collection','program','apmFile','structureReferenceFile','bc02File','legacyAdReferenceFile','replaceCurrentMonth','allowEmpty','minRows','dmsTransform','kpi04Transform'].filter(key => source[key] !== undefined).map(key => [key,source[key]])
      )),
    },
  }, { attempts: 2, timeoutMs: 30_000 });
  if (response?.sourceSettings) {
    try { config.sourceSettings = JSON.parse(response.sourceSettings); } catch {}
  }
  return response;
}

async function activate(config) {
  const result = await postJson(config, '/api/data-hub/activate', {
    enabled: true,
    source: config.activationSource || 'all',
    agentVersion: AGENT_VERSION,
  });
  if (!result.enabled) throw new Error('Main App chưa bật Data Hub.');
  console.log('✓ Data Hub đã được bật trên Main App.');
  return result;
}

async function diagnose(config) {
  console.log(`NMC Data Hub v${AGENT_VERSION}`);
  console.log('Máy:', os.hostname());
  console.log('Cấu hình:', configPath);
  console.log('Main App:', config.appUrl);
  if (!getToken(config)) throw new Error(`Thiếu ${config.tokenEnv || 'NMC_DATA_HUB_TOKEN'}.`);

  const status = await heartbeat(config);
  console.log(`✓ Xác thực Main App thành công. Nguồn hiện tại: ${status.source}`);

  let failed = 0;
  for (const rawSource of config.sources) {
    const source = normalizeSource(rawSource);
    try {
      const input = await inputFromSource(source);
      if (!source.allowEmpty && !hasData(input, source)) throw new Error('không có dữ liệu hợp lệ');
      let count;
      if (source.kind === 'structure' || source.kind === 'tamthu-detail') count = Array.isArray(input) ? input.length : 0;
      else if (['revenue-history', 'revenue-carryover'].includes(source.kind)) count = csvDataRowCount(input.csv);
      else count = csvDataRowCount(input);
      console.log(`✓ ${source.id}: đọc được ${count} dòng — ${source.file}${source.sheet ? ` [${source.sheet}]` : ''}`);
    } catch (error) {
      failed++;
      console.error(`✗ ${source.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failed) throw new Error(`Chẩn đoán có ${failed} nguồn lỗi.`);
  console.log('✓ Toàn bộ nguồn Excel đã sẵn sàng.');
}

async function run(config, forceImport = false) {
  const sourceStatus = await heartbeat(config);
  if (!sourceStatus.enabled || sourceStatus.source !== 'data-hub') {
    console.log('⏸ Data Hub tạm dừng vì Google Sheets đang là nguồn đồng bộ.');
    return [{ id: 'data-hub', ok: true, changed: false, skipped: true, reason: 'google-active' }];
  }

  const state = await readJson(statePath, { sources: {} });
  const results = [];
  for (const rawSource of config.sources) {
    const source = normalizeSource(rawSource);
    try {
      results.push(await importOne(config, source, state, forceImport));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`✗ ${source.id}: ${message}`);
      results.push({ id: source.id, ok: false, error: message });
    }
  }

  await fs.writeFile(statePath, JSON.stringify(state, null, 2), 'utf8');
  await heartbeat(config, 'sync-complete', results);
  return results;
}

async function loadConfig() {
  const config = await readJson(configPath, null);
  if (!config?.appUrl || !Array.isArray(config.sources) || config.sources.length === 0) {
    throw new Error(`Thiếu hoặc sai cấu hình: ${configPath}`);
  }
  config.sources = config.sources.map(normalizeSource);
  if (config.requiredSourceRoot) {
    const requiredRoot = path.win32.resolve(String(config.requiredSourceRoot));
    for (const source of config.sources) {
      for (const field of ['file', 'apmFile', 'structureReferenceFile', 'bc02File', 'legacyAdReferenceFile']) {
        const configured = source[field];
        if (!configured) continue;
        const candidate = path.win32.resolve(configured.includes('*')
          ? path.win32.dirname(configured)
          : configured);
        const relative = path.win32.relative(requiredRoot, candidate);
        if (relative.startsWith('..') || path.win32.isAbsolute(relative)) {
          throw new Error(`Nguồn "${source.id}" (${field}) nằm ngoài thư mục bắt buộc ${requiredRoot}: ${configured}`);
        }
      }
    }
  }
  // Reuse the configured Doanhso file; no local path/token/config edits required.
  const carryoverSources = config.sources.filter(source => source.kind === 'revenue-history')
    .map(source => ({ ...source, id: `${source.id}-carryover`, kind: 'revenue-carryover',
      kpi04Transform: source.kpi04Transform === 'history' ? 'carryover' : source.kpi04Transform,
      allowEmpty: true }));
  if (!config.sources.some(source => source.kind === 'revenue-carryover')) config.sources.push(...carryoverSources);
  return config;
}

async function main() {
  console.log(`NMC Data Hub v${AGENT_VERSION} — đồng bộ Excel với Main App`);
  const config = await loadConfig();

  if (dmsShadowOnly) {
    const sources = config.sources.filter(source => isDmsSource(source) || isKpi04Source(source));
    if (!sources.length) throw new Error('Không có nguồn DMS trong cấu hình shadow');
    let failures = 0;
    for (const source of sources) {
      try {
        const { audit } = isKpi04Source(source)
          ? await readKpi04Source(source)
          : await readDmsSource(source);
        console.log(JSON.stringify({ id: source.id, mode: 'SHADOW_ONLY', audit }));
      } catch (error) {
        failures++;
        console.error(source.id + ': ' + (error instanceof Error ? error.message : String(error)));
      }
    }
    if (failures) throw new Error('Chưa đạt đối chiếu ' + failures + ' nguồn DMS');
    console.log('SHADOW ONLY: không gọi API, không ghi cơ sở dữ liệu.');
    return;
  }
  if (activateOnly) return activate(config);
  if (diagnoseOnly) return diagnose(config);

  if (once) {
    const results = await run(config, force);
    if (results?.some(result => !result.ok)) process.exitCode = 1;
    return;
  }

  let stopped = false;
  let auditRequestedAt = '';
  const heartbeatLoop = (async () => {
    while (!stopped) {
      try {
        const status = await heartbeat(config);
        if (status.forceSource === '__audit__' && status.forceRequestedAt && status.forceRequestedAt !== auditRequestedAt) {
          auditRequestedAt = status.forceRequestedAt;
          await auditAll(config, inputFromSource, postJson, applyColumnFilters);
        }
      }
      catch (error) { console.error('Heartbeat lỗi:', error instanceof Error ? error.message : String(error)); }
      await sleep(20_000);
    }
  })();

  try {
    for (;;) {
      try { await run(config, false); }
      catch (error) { console.error('Lỗi Data Hub:', error instanceof Error ? error.message : String(error)); }
      const seconds = Math.max(5, Number(config.watchIntervalSeconds) || 15);
      await sleep(seconds * 1000);
    }
  } finally {
    stopped = true;
    await heartbeatLoop.catch(() => {});
  }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main().catch(error => {
    console.error('Không thể khởi động Data Hub:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

export { csvDataRowCount, revenueWorksheetValues, inputFromSource, importOne, loadConfig };
