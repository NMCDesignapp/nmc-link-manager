/** Only this allowlisted description may leave the server. Never return a URL,
 * username, password, query string, database records or raw database exceptions. */
export type DatabaseConnectionInfo = {
  configured: boolean;
  provider: 'Supabase' | 'Neon' | 'PostgreSQL khác' | 'Chưa xác định';
  hostname: string | null;
  projectReference: string | null;
};
export function describeDatabaseConnection(value: string): DatabaseConnectionInfo {
  const unknown: DatabaseConnectionInfo = { configured: false, provider: 'Chưa xác định', hostname: null, projectReference: null };
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return unknown;
    const hostname = url.hostname.toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(hostname)) return unknown;
    const supabase = hostname.endsWith('.supabase.com') || hostname.endsWith('.supabase.co');
    const neon = hostname.endsWith('.neon.tech');
    // Supabase pooled hostnames identify a region, not a project. Extract only
    // a strictly validated project reference, never the full connection username.
    const directRef = /^db\.([a-z]{20})\.supabase\.co$/.exec(hostname)?.[1];
    const pooledRef = hostname.endsWith('.pooler.supabase.com')
      ? /^postgres\.([a-z]{20})$/.exec(decodeURIComponent(url.username))?.[1] : undefined;
    return { configured: true, provider: supabase ? 'Supabase' : neon ? 'Neon' : 'PostgreSQL khác', hostname, projectReference: supabase ? directRef || pooledRef || null : null };
  } catch { return unknown; }
}
export const STRUCTURE_TABLES = [
  { table: 'Phong', code: 'maPhong' }, { table: 'AD', code: 'maAD' },
  { table: 'BanNhom', code: 'maBanNhom' }, { table: 'TVVStruct', code: 'agentCode' },
] as const;
export type StructureDiagnostic = { table: string; exists: boolean; hasYear: boolean; hasYearUnique: boolean; hasLegacyUnique: boolean };
export type DatabaseDiagnosticReport = {
  checkedAt: string;
  connection: DatabaseConnectionInfo;
  connected: boolean;
  tables: StructureDiagnostic[];
  error: string | null;
};
export function describeStructureSchema(
  columns: { table_name: string; column_name: string }[],
  indexes: { table_name: string; columns: string[]; partial: boolean; expression: boolean }[],
): StructureDiagnostic[] {
  return STRUCTURE_TABLES.map(({ table, code }) => {
    const fields = columns.filter(row => row.table_name === table).map(row => row.column_name);
    const unique = indexes.filter(row => row.table_name === table && !row.partial && !row.expression).map(row => row.columns);
    return {
      table, exists: fields.length > 0, hasYear: fields.includes('year'),
      hasYearUnique: unique.some(keys => keys.length === 2 && keys.includes('year') && keys.includes(code)),
      hasLegacyUnique: unique.some(keys => keys.length === 1 && keys[0] === code),
    };
  });
}
