// Version 1 component assignments are immutable. Units throughout: V, µF, µC, seconds.
export const CAP_VOLTAGES = [.2, .5, 1, 1.5, 2] as const
export const CAP_MODES = ['reference', 'c1', 'c2', 'parallel', 'series'] as const
export type CapMode = typeof CAP_MODES[number]
export const CAP_LABELS: Record<CapMode, string> = { reference: 'Эталон Cэ', c1: 'Неизвестный Cₓ₁', c2: 'Неизвестный Cₓ₂', parallel: 'Параллельное соединение', series: 'Последовательное соединение' }
export type CapVariant = { voltages?: number[]; version: 1; number: number; reference: number; c1: number; c2: number; k: number }
export function capVariant(number: number): CapVariant {
  if (!Number.isSafeInteger(number) || number < 1) throw Error('Некорректный вариант.')
  let seed = 2166136261
  for (const c of `capacitance:v1:${number}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return { version: 1, number, reference: random() < .5 ? .1 : 1, c1: (.25 + Math.floor(random() * 36) * .01), c2: (.4 + Math.floor(random() * 46) * .01), k: .4 + Math.floor(random() * 31) * .01 }
}
/** Stable target voltages: 80 distinct first readings for consecutive student numbers. */
export function capVoltages(number:number):number[] {
  if(!Number.isSafeInteger(number)||number<1)throw Error('Некорректный вариант.')
  const bands=[[20,80],[105,20],[130,20],[155,20],[180,21]] as const
  const period=bands.reduce((product,[,count])=>product*BigInt(count),1n)
  let code=((BigInt(number)-1n)*104729n+1729n)%period
  return bands.map(([start,count])=>{const digit=Number(code%BigInt(count));code/=BigInt(count);return (start+digit)/100})
}
export const capValue = (v: CapVariant, mode: CapMode) => mode === 'reference' ? v.reference : mode === 'c1' ? v.c1 : mode === 'c2' ? v.c2 : mode === 'parallel' ? v.c1 + v.c2 : v.c1 * v.c2 / (v.c1 + v.c2)
export type CapPart = 'reference' | 'c1' | 'c2'
export type CapWiring = 'parallel' | 'series'
export type CapSockets = [CapPart | null, CapPart | null]
export function capConnection(sockets: CapSockets, wiring: CapWiring): CapMode | null {
  const parts = sockets.filter((part): part is CapPart => part !== null)
  if (parts.length === 1) return parts[0]
  if (parts.length === 2 && parts.includes('c1') && parts.includes('c2')) return wiring
  return null
}
export const CAP_TERMINALS = ['a','b','0a','0b','1a','1b'] as const
export type CapTerminal = typeof CAP_TERMINALS[number]
export type CapLead = [CapTerminal, CapTerminal]
export function capCircuit(sockets: CapSockets, leads: CapLead[]): CapMode | null {
  const roots = new Map<CapTerminal,CapTerminal>(CAP_TERMINALS.map(t=>[t,t]))
  const root = (t:CapTerminal):CapTerminal => roots.get(t)===t?t:root(roots.get(t)!)
  for (const [a,b] of leads) {
    if (!roots.has(a)||!roots.has(b)) return null
    if ((a.length===2&&!sockets[Number(a[0])])||(b.length===2&&!sockets[Number(b[0])])) return null
    roots.set(root(a),root(b))
  }
  const a=root('a'),b=root('b')
  if(a===b)return null
  const installed=sockets.flatMap((part,i)=>part?[{part,left:root(`${i}a` as CapTerminal),right:root(`${i}b` as CapTerminal)}]:[])
  if(!installed.length||installed.some(p=>p.left===p.right))return null
  const across=(l:CapTerminal,r:CapTerminal)=>l===a&&r===b||l===b&&r===a
  if(installed.length===1)return across(installed[0].left,installed[0].right)?installed[0].part:null
  if(!installed.some(p=>p.part==='c1')||!installed.some(p=>p.part==='c2'))return null
  const [x,y]=installed
  if(across(x.left,x.right)&&across(y.left,y.right))return 'parallel'
  for(const [outer,mid] of [[x.left,x.right],[x.right,x.left]]) {
    if(mid===a||mid===b)continue
    if(y.left===mid&&across(outer,y.right)||y.right===mid&&across(outer,y.left))return 'series'
  }
  return null
}
function capModeLeads(sockets:CapSockets,wiring:CapWiring):CapLead[] {
  if(sockets[0]&&sockets[1])return wiring==='parallel'?[['a','0a'],['b','0b'],['a','1a'],['b','1b']]:[['a','0a'],['0b','1a'],['1b','b']]
  const i=sockets[0]?0:1
  return sockets[i]?[['a',`${i}a` as CapTerminal],[`${i}b` as CapTerminal,'b']]:[]
}
/** output retains the captured peak; reading is the transient value shown by V₂. */
export type CapState = { power: boolean; mode: CapMode; sockets: CapSockets; leads: CapLead[]; wiring: CapWiring; voltage: number; position: 'A' | 'B'; reset: boolean; charge: number; input: number; output: number; reading: number; targetOutput: number | null; overload: boolean; discharged: boolean; run: number }
export const freshCap = (): CapState => ({ power: false, mode: 'reference', sockets: [null, null], leads: [], wiring: 'parallel', voltage: 0, position: 'A', reset: true, charge: 0, input: 0, output: 0, reading: 0, targetOutput: null, overload: false, discharged: false, run: 0 })
export type CapAction = { type: 'lead'; from: CapTerminal; to: CapTerminal } | { type: 'clearLeads' } | { type: 'mount'; slot: 0 | 1; part: CapPart | null } | { type: 'wiring'; wiring: CapWiring } | { type: 'power' } | { type: 'mode'; mode: CapMode } | { type: 'voltage'; voltage: number } | { type: 'reset' } | { type: 'release' } | { type: 'charge' } | { type: 'discharge' }
export function capAction(v: CapVariant, state: CapState, action: CapAction): CapState {
  const s = { ...state }
  if (action.type === 'lead' || action.type === 'clearLeads') {
    if(s.power)return s
    let leads:CapLead[]=[]
    if(action.type==='lead') {
      const {from,to}=action
      if(from===to||!CAP_TERMINALS.includes(from)||!CAP_TERMINALS.includes(to))return s
      if([from,to].some(t=>t.length===2&&!s.sockets[Number(t[0])]))return s
      const existing=s.leads.some(([a,b])=>a===from&&b===to||a===to&&b===from)
      leads=existing?s.leads.filter(([a,b])=>!(a===from&&b===to||a===to&&b===from)):[...s.leads,[from,to]]
    }
    const mode=capCircuit(s.sockets,leads)
    return {...freshCap(),sockets:s.sockets,leads,wiring:mode==='parallel'||mode==='series'?mode:s.wiring,mode:mode??s.mode,voltage:s.voltage,run:s.run}
  }
  if (action.type === 'mount' || action.type === 'wiring') {
    if (s.power) return s
    const sockets: CapSockets = [...s.sockets]
    let wiring = s.wiring
    if (action.type === 'mount') {
      if (![0,1].includes(action.slot) || (action.part !== null && !['reference','c1','c2'].includes(action.part))) return s
      const other = action.slot === 0 ? 1 : 0
      // Move a physical module; a reference cannot be combined with the unknown pair.
      if (action.part !== null && sockets[other] === action.part) sockets[other] = null
      if (action.part !== null && sockets[other] !== null && (action.part === 'reference' || sockets[other] === 'reference')) return s
      sockets[action.slot] = action.part
    } else {
      if (!['parallel','series'].includes(action.wiring)) return s
      wiring = action.wiring
    }
    const leads = action.type === 'wiring' ? capModeLeads(sockets,wiring) : s.leads.filter(pair=>pair.every(t=>t.length===1 || Number(t[0])!==action.slot && sockets[Number(t[0])]===s.sockets[Number(t[0])]))
    return { ...freshCap(), sockets, leads, wiring, mode: capCircuit(sockets,leads) ?? s.mode, voltage: s.voltage, run: s.run }
  }
  if (action.type === 'power') {
    const connection = capCircuit(s.sockets,s.leads)
    if (!s.power && !connection) return s
    return { ...freshCap(), sockets: s.sockets, leads:s.leads, wiring: s.wiring, mode: connection ?? s.mode, voltage: s.voltage, power: !s.power, run: s.run }
  }
  if (action.type === 'mode') {
    if (s.power || !CAP_MODES.includes(action.mode)) return s
    const sockets: CapSockets = action.mode === 'parallel' || action.mode === 'series' ? ['c1','c2'] : [action.mode,null]
    const wiring = action.mode === 'parallel' || action.mode === 'series' ? action.mode : s.wiring
    return { ...freshCap(), sockets, leads:capModeLeads(sockets,wiring), wiring, mode: action.mode, voltage: s.voltage, run: s.run }
  }
  if (action.type === 'voltage') return s.power && s.position === 'A' && Number.isFinite(action.voltage) ? { ...s, voltage: Math.max(0, Math.min(2, Math.round(action.voltage * 100) / 100)), discharged: false } : s
  if (!s.power || !capCircuit(s.sockets,s.leads)) return s
  if (action.type === 'reset') return { ...s, reset: true, output: 0, reading: 0, targetOutput: null, overload: false, discharged: false }
  if (action.type === 'release') return { ...s, reset: false }
  if (action.type === 'charge') return { ...s, position: 'A', charge: 0, targetOutput: null, discharged: false, run: s.run + 1 }
  if (action.type === 'discharge' && s.position === 'A') {
    // Integrate all stored charge. A closed damping key shunts the integrator.
    const input = s.voltage
    const ideal = s.charge / v.k
    const offset = Math.sin(v.number * 1.71 + s.run * 2.39996 + CAP_MODES.indexOf(s.mode)) * .002
    const output = s.reset ? 0 : Math.max(0, ideal + offset)
    const peak = Math.max(s.output, Math.min(10, Math.round(output * 1000) / 1000))
    return { ...s, position: 'B', input: s.reset || output >= s.output ? input : s.input, charge: 0, output: s.reset ? 0 : s.output, targetOutput: s.reset ? null : peak, overload: s.overload || output > 10, discharged: false }
  }
  return s
}
export function stepCap(v: CapVariant, s: CapState, dt: number): CapState {
  if (!s.power || !capCircuit(s.sockets,s.leads) || !Number.isFinite(dt) || dt <= 0) return s
  if (s.position === 'B') {
    if (s.reset) return s
    // Ease the first 10% of the return sweep so the peak remains readable briefly.
    // It still falls immediately; the stored PRO peak is unchanged.
    if (s.targetOutput === null) {
      const slowRange = .9 * s.output
      const slowTime = slowRange > 0 && s.reading > slowRange ? 2 * Math.log(s.reading / slowRange) : 0
      const slowDt = Math.min(dt, slowTime)
      const reading = s.reading * Math.exp(-slowDt / 2 - (dt - slowDt) / .65)
      return { ...s, reading: reading < .0001 ? 0 : reading }
    }
    const output = s.targetOutput + (s.output - s.targetOutput) * Math.exp(-dt / .1)
    const settled = Math.abs(s.targetOutput - output) < .0005
    return { ...s, output: settled ? s.targetOutput : output, reading: output, targetOutput: settled ? null : s.targetOutput, discharged: settled && s.input > .05 }
  }
  const target = capValue(v, s.mode) * s.voltage
  const charge = target + (s.charge - target) * Math.exp(-dt / .22)
  return { ...s, charge: Math.abs(target - charge) < .00001 ? target : charge, reading: s.reset || s.reading < .0001 ? 0 : s.reading * Math.exp(-dt / .65) }
}
export type CapRow = { u: string; integral: string; result: string }
export type CapNotebook = { version: 1 | 2; rows: Record<CapMode, CapRow[]>; conclusion: string; questions: string[] }
export const blankCapNotebook = (number?:number,voltages?:readonly number[]):CapNotebook => ({version:number===undefined?1:2,rows:Object.fromEntries(CAP_MODES.map(m=>[m,(number===undefined?CAP_VOLTAGES:voltages??capVoltages(number)).map(u=>({u:String(u),integral:'',result:''}))])) as CapNotebook['rows'],conclusion:'',questions:Array(7).fill('')})
export const capNotebookVoltages=(book:CapNotebook,number:number,voltages?:readonly number[]):readonly number[]=>book.version===1?CAP_VOLTAGES:voltages??capVoltages(number)
/** Auto-created legacy placeholders may migrate; a student's entered work must survive. */
export function capHasEnteredWork(book:CapNotebook):boolean {
  return !!book.conclusion.trim()||book.questions.some(q=>q.trim())||CAP_MODES.some(m=>book.rows[m].some((r,i)=>r.integral.trim()||r.result.trim()||r.u!==String(CAP_VOLTAGES[i])))
}
export const capNumber = (s: string) => s.trim() ? Number(s.replace(',', '.')) : NaN
export function parseCapNotebook(value: unknown): CapNotebook | null {
  if (!value || typeof value !== 'object') return null
  const b = value as CapNotebook
  if (![1,2].includes(b.version) || typeof b.conclusion !== 'string' || b.conclusion.length > 5000 || !Array.isArray(b.questions) || b.questions.length !== 7 || b.questions.some(s => typeof s !== 'string' || s.length > 3000) || !b.rows) return null
  if (!CAP_MODES.every(m => Array.isArray(b.rows[m]) && b.rows[m].length === 5 && b.rows[m].every(r => r && ['u', 'integral', 'result'].every(k => typeof r[k as keyof CapRow] === 'string' && r[k as keyof CapRow].length <= 32)))) return null
  // Construct a whitelist: client-supplied scores, roles and student IDs are discarded.
  return { version: b.version, rows: Object.fromEntries(CAP_MODES.map(m => [m, b.rows[m].map(r => ({ u: r.u, integral: r.integral, result: r.result }))])) as CapNotebook['rows'], conclusion: b.conclusion, questions: [...b.questions] }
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
  const voltages=capNotebookVoltages(book,v.number,v.voltages)
  let correct = 0
  const checks = CAP_MODES.flatMap(mode => book.rows[mode].map((r, index) => {
    const u = capNumber(r.u), integral = capNumber(r.integral), result = capNumber(r.result)
    const expected = mode === 'reference' ? v.reference * u / integral : analysis.k * integral / u
    const plausible = Math.abs(u - voltages[index]) <= .01 && integral > 0 && integral < 10 && Math.abs(integral - capValue(v, mode) * u / v.k) <= .015
    const valid = plausible && Number.isFinite(result) && Math.abs(result - expected) <= Math.max(.003, Math.abs(expected) * .025)
    if (valid) correct++
    return { mode, index, valid }
  }))
  return { correct, total: 25, checks }
}
export const CAP_QUESTIONS = ['Что такое электроёмкость уединённого проводника и в каких единицах она измеряется?', 'Как найти ёмкость уединённого шара?', 'Что называют конденсатором?', 'Как определяется электроёмкость конденсатора?', 'Как рассчитывают ёмкость при параллельном и последовательном соединениях?', 'Как в этой работе определяют заряд и неизвестную ёмкость?', 'Согласуются ли результаты с законами соединения конденсаторов с учётом погрешности?']
