export type ContestSubjectSelection = {
  key: string;
  targetType: 'tvv' | 'nhom' | 'nyd';
  participants: string[];
};

/** Rebuild a saved quick-pick subject set from current Management structure. */
export function resolveContestSubjectSelection(
  rawTypes: unknown,
  lists: Record<string, readonly string[] | undefined>,
  fallback: { targetType: 'tvv' | 'nhom' | 'nyd'; participants: readonly string[] },
): ContestSubjectSelection {
  let types: string[] = [];
  try {
    const parsed = typeof rawTypes === 'string' ? JSON.parse(rawTypes || '[]') : rawTypes;
    if (Array.isArray(parsed)) types = parsed.filter((value): value is string => typeof value === 'string');
  } catch { /* legacy/manual lists retain their saved codes */ }

  const key = types.find(value => Object.prototype.hasOwnProperty.call(lists, value));
  if (!key) return { key: '', targetType: fallback.targetType, participants: [...fallback.participants] };
  return {
    key,
    targetType: key === 'nhom' ? 'nhom' : ['ttn', 'leader', 'ntd'].includes(key) ? 'nyd' : 'tvv',
    participants: [...new Set((lists[key] || []).map(value => String(value || '').trim()).filter(Boolean))],
  };
}
