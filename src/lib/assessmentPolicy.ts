export type AssessmentEvent = { type: string; at: string; id?: string; points?: number; reason?: string; actor?: string; visibilityId?: string }
export type AssessmentPolicy = {
  version: 1 | 2
  waiver?: { reason: string; at: string; actor: string }
}
export type PenaltySummary = {
  policyVersion: number | null
  penaltyPoints: number
  manualPenaltyCount: number
  calculatedPenaltyPoints: number
  finalPercent: number | null
  waiverReason: string | null
}

// Separate categories have one free warning each. Related signals within
// ten seconds of the first signal count as one episode (not a sliding window).
export function assessmentPenalty(policy: AssessmentPolicy | undefined, events: AssessmentEvent[], score: number | null, maxScore = 3): PenaltySummary {
  const groups = new Map<string, { at: number; count: number }>()
  let points = 0
  if (policy?.version === 1) {
    const ordered = events.map(e => ({ ...e, time: Date.parse(e.at) })).filter(e => Number.isFinite(e.time)).sort((a, b) => a.time - b.time)
    for (const event of ordered) {
      const category = ['tab-hidden', 'fullscreen-exit'].includes(event.type) ? 'visibility'
        : ['copy', 'cut', 'paste', 'print-shortcut'].includes(event.type) ? 'clipboard' : null
      if (!category) continue
      const previous = groups.get(category)
      if (previous && event.time - previous.at <= 10_000) continue
      const count = (previous?.count ?? 0) + 1
      groups.set(category, { at: event.time, count })
      if (count > 1) points += category === 'visibility' ? 1 : 2
    }
  }
  if (policy?.version === 2) {
    const last = new Map<string, number>()
    for (const event of [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
      const time = Date.parse(event.at)
      if (!Number.isFinite(time)) continue
      const category = assessmentEventCategory(event.type)
      const cost = STRICT_PENALTIES[category]
      if (!cost) continue
      if (time - (last.get(category) ?? -Infinity) <= 1200) continue
      last.set(category, time)
      points += cost
    }
  }
  // Manual events are accepted only by the authenticated administrator endpoint.
  const manual = policy ? events.filter(e => e.type === 'manual-penalty' && e.actor && Number.isInteger(e.points) && e.points! > 0 && e.points! <= 100).reduce((sum, e) => sum + e.points!, 0) : 0
  const calculatedPenaltyPoints = Math.min(100, Math.min(policy?.version === 2 ? 100 : 10, points) + manual)
  const penaltyPoints = policy?.waiver ? 0 : calculatedPenaltyPoints
  return {
    policyVersion: policy?.version ?? null,
    penaltyPoints,
    calculatedPenaltyPoints,
    manualPenaltyCount: events.filter(e => e.type === 'manual-penalty').length,
    finalPercent: score === null ? null : Math.round(Math.max(0, score / maxScore * 100 - penaltyPoints) * 100) / 100,
    waiverReason: policy?.waiver?.reason ?? null,
  }
}

export const STRICT_PENALTIES: Record<string, number> = { exit: 25, selection: 5, copy: 10, cut: 10, paste: 10, 'print-shortcut': 10, 'context-menu': 5 }
export const EVENT_LABELS = {
  ru: { 'tab-hidden': 'Страница скрыта', 'fullscreen-exit': 'Выход из полного экрана', 'navigation-attempt': 'Попытка ухода со страницы', selection: 'Выделение условия', copy: 'Копирование', cut: 'Вырезание', paste: 'Вставка', 'print-shortcut': 'Печать', 'context-menu': 'Контекстное меню', 'manual-penalty': 'Штраф преподавателя' },
  kk: { 'tab-hidden': 'Бет жасырылды', 'fullscreen-exit': 'Толық экраннан шығу', 'navigation-attempt': 'Беттен шығу әрекеті', selection: 'Шартты белгілеу', copy: 'Көшіру', cut: 'Қиып алу', paste: 'Қою', 'print-shortcut': 'Басып шығару', 'context-menu': 'Контекстік мәзір', 'manual-penalty': 'Оқытушы айыбы' },
}

// Long-press on mobile emits selection and contextmenu for one gesture.
export function assessmentEventCategory(type: string) {
  if (['tab-hidden', 'fullscreen-exit', 'navigation-attempt'].includes(type)) return 'exit'
  if (type === 'selection' || type === 'context-menu') return 'selection'
  return type
}
