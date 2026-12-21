import { db } from '@/lib/db'

// Namespace riêng cho ĐÁNH DẤU 2003: bắt đầu trống khi triển khai.
// Không nạp Ghi chú cũ, không xóa dữ liệu cũ (giữ khả năng khôi phục).
// Dấu mới chỉ được nhập/chỉnh sửa thủ công theo Mã TVV.
const SETTING_KEY = 'tvv-danh-dau-2003-v1'
const yearSettingKey = (year: number) => `${SETTING_KEY}:year-${year}`

export type TVVStructureNotes = Record<string, string>

export async function getTVVStructureNotes(year = 2026): Promise<TVVStructureNotes> {
  const row = await db.setting.findUnique({ where: { key: yearSettingKey(year) }, select: { value: true } })
  if (!row?.value) return {}
  try {
    const parsed = JSON.parse(row.value)
    return parsed && typeof parsed === 'object' ? parsed as TVVStructureNotes : {}
  } catch {
    return {}
  }
}

export async function saveTVVStructureNotes(notes: TVVStructureNotes, year = 2026) {
  const cleaned = Object.fromEntries(
    Object.entries(notes)
      .map(([code, note]) => [String(code).trim(), String(note ?? '').trim()])
      .filter(([code, note]) => code && note),
  )
  await db.setting.upsert({
    where: { key: yearSettingKey(year) },
    update: { value: JSON.stringify(cleaned) },
    create: { key: yearSettingKey(year), value: JSON.stringify(cleaned) },
  })
}

export async function setTVVStructureNote(agentCode: string, note: string, year = 2026) {
  const notes = await getTVVStructureNotes(year)
  const code = String(agentCode || '').trim()
  if (!code) return
  const value = String(note ?? '').trim()
  if (value) notes[code] = value
  else delete notes[code]
  await saveTVVStructureNotes(notes, year)
}

export async function removeTVVStructureNote(agentCode: string, year = 2026) {
  const notes = await getTVVStructureNotes(year)
  delete notes[String(agentCode || '').trim()]
  await saveTVVStructureNotes(notes, year)
}
