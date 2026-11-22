// Version 1 assignments are immutable. Units throughout: V, µF, µC, seconds.
export const CAP_VOLTAGES = [.2, .5, 1, 1.5, 2] as const
export const CAP_MODES = ['reference', 'c1', 'c2', 'parallel', 'series'] as const
export type CapMode = typeof CAP_MODES[number]
export const CAP_LABELS: Record<CapMode, string> = { reference: 'Эталон Cэ', c1: 'Неизвестный Cₓ₁', c2: 'Неизвестный Cₓ₂', parallel: 'Параллельное соединение', series: 'Последовательное соединение' }
export type CapVariant = { version: 1; number: number; reference: number; c1: number; c2: number; k: number }
export function capVariant(number: number): CapVariant {
  if (!Number.isSafeInteger(number) || number < 1) throw Error('Некорректный вариант.')
  let seed = 2166136261
  for (const c of `capacitance:v1:${number}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return { version: 1, number, reference: random() < .5 ? .1 : 1, c1: (.25 + Math.floor(random() * 36) * .01), c2: (.4 + Math.floor(random() * 46) * .01), k: .4 + Math.floor(random() * 31) * .01 }
}
export const capValue = (v: CapVariant, mode: CapMode) => mode === 'reference' ? v.reference : mode === 'c1' ? v.c1 : mode === 'c2' ? v.c2 : mode === 'parallel' ? v.c1 + v.c2 : v.c1 * v.c2 / (v.c1 + v.c2)
export type CapState = { power: boolean; mode: CapMode; voltage: number; position: 'A' | 'B'; reset: boolean; charge: number; input: number; output: number; overload: boolean; discharged: boolean; run: number }
export const freshCap = (): CapState => ({ power: false, mode: 'reference', voltage: .2, position: 'A', reset: true, charge: 0, input: 0, output: 0, overload: false, discharged: false, run: 0 })
export type CapAction = { type: 'power' } | { type: 'mode'; mode: CapMode } | { type: 'voltage'; voltage: number } | { type: 'reset' } | { type: 'release' } | { type: 'charge' } | { type: 'discharge' }
export function capAction(v: CapVariant, state: CapState, action: CapAction): CapState {
  const s = { ...state }
  if (action.type === 'power') return { ...freshCap(), mode: s.mode, voltage: s.voltage, power: !s.power, run: s.run }
  if (action.type === 'mode') return !s.power && CAP_MODES.includes(action.mode) ? { ...freshCap(), mode: action.mode, voltage: s.voltage, run: s.run } : s
  if (action.type === 'voltage') return s.power && s.position === 'A' && Number.isFinite(action.voltage) ? { ...s, voltage: Math.max(0, Math.min(15, Math.round(action.voltage * 100) / 100)), discharged: false } : s
  if (!s.power) return s
  if (action.type === 'reset') return { ...s, reset: true, output: 0, overload: false, discharged: false }
  if (action.type === 'release') return { ...s, reset: false }
  if (action.type === 'charge') return { ...s, position: 'A', charge: 0, input: 0, discharged: false, run: s.run + 1 }
  if (action.type === 'discharge' && s.position === 'A') {
    // Integrate all stored charge. A closed damping key shunts the integrator.
    const input = s.charge / capValue(v, s.mode)
    const ideal = s.charge / v.k
    const offset = Math.sin(v.number * 1.71 + s.run * 2.39996 + CAP_MODES.indexOf(s.mode)) * .002
    const output = s.reset ? 0 : Math.max(0, ideal + offset)
    return { ...s, position: 'B', input, charge: 0, output: Math.min(10, Math.round(output * 1000) / 1000), overload: output > 10, discharged: !s.reset && input > .05 }
  }
  return s
}
export function stepCap(v: CapVariant, s: CapState, dt: number): CapState {
  if (!s.power || s.position !== 'A' || !Number.isFinite(dt) || dt <= 0) return s
  const target = capValue(v, s.mode) * s.voltage
  const charge = target + (s.charge - target) * Math.exp(-dt / .22)
  return { ...s, charge: Math.abs(target - charge) < .00001 ? target : charge }
}
export type CapRow = { u: string; integral: string; result: string }
export type CapNotebook = { version: 1; rows: Record<CapMode, CapRow[]>; conclusion: string; questions: string[] }
export const blankCapNotebook = (): CapNotebook => ({ version: 1, rows: Object.fromEntries(CAP_MODES.map(m => [m, CAP_VOLTAGES.map(u => ({ u: String(u), integral: '', result: '' }))])) as CapNotebook['rows'], conclusion: '', questions: Array(7).fill('') })
export const capNumber = (s: string) => s.trim() ? Number(s.replace(',', '.')) : NaN
export function parseCapNotebook(value: unknown): CapNotebook | null {
  if (!value || typeof value !== 'object') return null
  const b = value as CapNotebook
  if (b.version !== 1 || typeof b.conclusion !== 'string' || b.conclusion.length > 5000 || !Array.isArray(b.questions) || b.questions.length !== 7 || b.questions.some(s => typeof s !== 'string' || s.length > 3000) || !b.rows) return null
  if (!CAP_MODES.every(m => Array.isArray(b.rows[m]) && b.rows[m].length === 5 && b.rows[m].every(r => r && ['u', 'integral', 'result'].every(k => typeof r[k as keyof CapRow] === 'string' && r[k as keyof CapRow].length <= 32)))) return null
  // Construct a whitelist: client-supplied scores, roles and student IDs are discarded.
  return { version: 1, rows: Object.fromEntries(CAP_MODES.map(m => [m, b.rows[m].map(r => ({ u: r.u, integral: r.integral, result: r.result }))])) as CapNotebook['rows'], conclusion: b.conclusion, questions: [...b.questions] }
}
export const capMean = (values: number[]) => values.length && values.every(Number.isFinite) ? values.reduce((s, n) => s + n, 0) / values.length : NaN
export function capAnalysis(book: CapNotebook, reference: number) {
  const k = capMean(book.rows.reference.map(r => reference * capNumber(r.u) / capNumber(r.integral)))
  const series = Object.fromEntries(CAP_MODES.map(m => {
    const values = book.rows[m].map(r => m === 'reference' ? reference * capNumber(r.u) / capNumber(r.integral) : k * capNumber(r.integral) / capNumber(r.u))
    const mean = capMean(values), deviations = values.map(c => Math.abs(c - mean))
    return [m, { values, mean, deviations, error: capMean(deviations) }]
  })) as Record<CapMode, { values: number[]; mean: number; deviations: number[]; error: number }>
  const parallel = series.c1.mean + series.c2.mean, sequential = series.c1.mean * series.c2.mean / parallel
  return { k, series, parallel, sequential, deltaParallel: (series.parallel.mean - parallel) / parallel * 100, deltaSeries: (series.series.mean - sequential) / sequential * 100 }
}
export function capGrade(book: CapNotebook, v: CapVariant) {
  const analysis = capAnalysis(book, v.reference)
  let correct = 0
  const checks = CAP_MODES.flatMap(mode => book.rows[mode].map((r, index) => {
    const u = capNumber(r.u), integral = capNumber(r.integral), result = capNumber(r.result)
    const expected = mode === 'reference' ? v.reference * u / integral : analysis.k * integral / u
    const plausible = Math.abs(u - CAP_VOLTAGES[index]) <= .01 && integral > 0 && integral < 10 && Math.abs(integral - capValue(v, mode) * u / v.k) <= .015
    const valid = plausible && Number.isFinite(result) && Math.abs(result - expected) <= Math.max(.003, Math.abs(expected) * .025)
    if (valid) correct++
    return { mode, index, valid }
  }))
  return { correct, total: 25, checks }
}
export const CAP_QUESTIONS = ['Что такое электроёмкость уединённого проводника и в каких единицах она измеряется?', 'Как найти ёмкость уединённого шара?', 'Что называют конденсатором?', 'Как определяется электроёмкость конденсатора?', 'Как рассчитывают ёмкость при параллельном и последовательном соединениях?', 'Как в этой работе определяют заряд и неизвестную ёмкость?', 'Согласуются ли результаты с законами соединения конденсаторов с учётом погрешности?']
