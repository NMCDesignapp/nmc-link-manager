/** Preserve server validation/auth errors so a failed create never looks like a no-op. */
export async function createStructureRecord(collection: string, year: number, record: Record<string, string>) {
  const response = await fetch(`/api/structure/${collection}?year=${year}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record),
  });
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  if (response.status === 401) throw new Error('Phiên quản trị đã hết hạn. Vui lòng đăng nhập lại; nội dung đang nhập vẫn được giữ.');
  throw new Error(data?.error || `Không thể lưu Cấu trúc (HTTP ${response.status}). Vui lòng thử lại.`);
}
