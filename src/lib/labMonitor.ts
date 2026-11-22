import { normalizeMonitorGroup } from './monitorGrading'
import type { StudentProfile } from './studentProfile'

export type LabMonitorFilters = { q: string; variant: string; group: string; sort: string }
export const labMonitorGroup = (value: string) => (normalizeMonitorGroup(value) ?? value.trim()).replace(/^В(?=\d{3}$)/u, 'B')
export const compareMonitorText = (a: string, b: string) => a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' })
export function matchesMonitorVariant(number: number | undefined, query: string) {
  const value = query.trim()
  return !value || /^\d+$/.test(value) && number === Number(value)
}
export function filterLabStudents<T extends StudentProfile>(students: readonly T[], filters: LabMonitorFilters): T[] {
  const q = filters.q.trim().toLocaleLowerCase('ru')
  return students.filter(s => matchesMonitorVariant(s.variantNumber, filters.variant)
    && (!filters.group || labMonitorGroup(s.group) === labMonitorGroup(filters.group))
    && (!q || `${s.lastName} ${s.firstName} ${s.group} ${s.variantNumber ?? ''}`.toLocaleLowerCase('ru').includes(q)
      || Boolean(normalizeMonitorGroup(q) && labMonitorGroup(s.group) === labMonitorGroup(q))))
    .sort((a, b) => {
      const name = () => compareMonitorText(`${a.lastName} ${a.firstName}`, `${b.lastName} ${b.firstName}`) || compareMonitorText(a.id,b.id)
      if (filters.sort === 'number') return (a.variantNumber ?? 0) - (b.variantNumber ?? 0) || name()
      if (filters.sort === 'group') return compareMonitorText(labMonitorGroup(a.group),labMonitorGroup(b.group)) || name()
      return name()
    })
}
export function labMonitorGroups(students: readonly StudentProfile[]) {
  return [...new Set(students.map(s => labMonitorGroup(s.group)).filter(Boolean))].sort(compareMonitorText)
}
