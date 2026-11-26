import type { AssessmentEvent } from './assessmentPolicy'

export function assessmentAbsence(events: AssessmentEvent[], now: number, endedAt?: string | null) {
  const end = Math.min(now, endedAt ? Date.parse(endedAt) : now)
  const episodes = events.flatMap<{ index: number; start: number; end: number | null; durationMs: number | null; ongoing: boolean }>((event, index) => {
    if (event.type !== 'tab-hidden') return []
    const start = Date.parse(event.at)
    if (!Number.isFinite(start) || start > end) return []
    // Old events never recorded a matching return. Do not invent a duration.
    if (!event.visibilityId) return [{ index, start, end: null, durationMs: null, ongoing: false }]
    const returned = events.filter(e => e.type === 'tab-visible' && e.visibilityId === event.visibilityId).map(e => Date.parse(e.at)).filter(t => Number.isFinite(t) && t >= start).sort((a, b) => a - b)[0]
    const stop = Math.min(returned ?? end, end)
    return [{ index, start, end: returned ?? null, durationMs: Math.max(0, stop - start), ongoing: returned === undefined && end === now }]
  })
  // Union overlapping intervals (for example, multiple open browser tabs).
  const intervals = episodes.filter(e => e.durationMs !== null).map(e => [e.start, e.start + e.durationMs!]).sort((a,b) => a[0]-b[0])
  let totalMs = 0, until = -Infinity
  for (const [start, stop] of intervals) { totalMs += Math.max(0, stop - Math.max(start, until)); until = Math.max(until, stop) }
  return { episodes, totalMs, ongoing: episodes.some(e => e.ongoing), unknownCount: episodes.filter(e => e.durationMs === null).length }
}

export function formatAbsence(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return seconds < 60 ? `${seconds} с` : `${Math.floor(seconds / 60)} мин ${seconds % 60} с`
}
export const violationCount = (events: AssessmentEvent[]) => events.filter(e => e.type !== 'tab-visible').length
