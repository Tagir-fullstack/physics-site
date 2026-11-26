// Only the correlation ID comes from the browser. Times are set by the server.
export function visibilityMetadata(type: string, value: unknown) {
  if (!['tab-hidden', 'tab-visible'].includes(type)) return {}
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? { visibilityId: value } : {}
}
