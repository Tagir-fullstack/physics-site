/** Lite is deliberately scoped to lab 7; it never implies teacher/PRO access. */
export function activeLiteUntil(value: unknown, now = Date.now()): string | null {
  if (typeof value !== 'string') return null
  const time=Date.parse(value)
  return Number.isFinite(time)&&time>now?new Date(time).toISOString():null
}
export function validLiteGrant(value:unknown,now=Date.now()):string|null {
  return activeLiteUntil(value,now)
}
