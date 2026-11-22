import StudentProfileMerge from '../components/StudentProfileMerge'
import { useLabMonitorFilters } from '../lib/useLabMonitorFilters'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useApiClient } from '../lib/apiClient'
import { studentRequest, type StudentProfile } from '../lib/studentProfile'
import type { ClementVariant, clementExpected } from '../lib/clementDesormes'
import { LabMonitorHeader, LabMonitorToolbar } from '../components/LabMonitorLayout'
import { filterLabStudents, labMonitorGroups } from '../lib/labMonitor'
import MonitorActionIcon from '../components/MonitorActionIcon'
import DeleteStudentButton from '../components/DeleteStudentButton'
import LabToast from '../components/LabToast'
import ClementManualControls from '../components/ClementManualControls'
import ClementExpectedTables from '../components/ClementExpectedTables'
import '../styles/assessment-monitor.css'
import '../styles/clement-desormes.css'

type Detail = { student: StudentProfile; variant: ClementVariant; expected: ReturnType<typeof clementExpected> }
const f = (n: number, digits = 3) => n.toLocaleString('ru-RU', { maximumFractionDigits: digits, minimumFractionDigits: digits })
export default function ClementVariants() {
  const { isLoading } = useAuth()
  const { authFetch } = useApiClient()
  const [students, setStudents] = useState<StudentProfile[]>([])
  const {filters,setFilters}=useLabMonitorFilters()
  const [retry,setRetry]=useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [preview, setPreview] = useState<ClementVariant | null>(null)
  const [opening, setOpening] = useState(false)
  const [issuing, setIssuing] = useState<string | null>(null)
  const [recovery, setRecovery] = useState<{ url: string; name: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const issueRecovery = async (student: StudentProfile) => {
    setIssuing(student.id); setError(''); setRecovery(null); setCopied(false)
    try {
      const result = await studentRequest<{ path: string }>('/api/student-profile', { action: 'issueRecovery', studentId: student.id }, authFetch)
      setRecovery({ url: new URL(result.path, window.location.origin).href, name: `${student.lastName} ${student.firstName}` })
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось выдать ссылку.') }
    finally { setIssuing(null) }
  }
  const sequence = useRef<symbol | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!detail || !node) return
    node.showModal()
    return () => node.close()
  }, [detail])
  useEffect(() => {
    if (isLoading) return
    const controller = new AbortController()
    void studentRequest<{ students: StudentProfile[] }>('/api/student-profile?lab=clement-desormes&view=list', undefined, (path,init)=>authFetch(path,{...init,signal:controller.signal})).then(r => { if (!controller.signal.aborted) setStudents(r.students) }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Не удалось загрузить список.') }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort(); sequence.current = null }
  }, [authFetch, isLoading, retry])
  const open = async (id: string) => {
    const current = Symbol(); sequence.current = current; setOpening(true); setError(''); setDetail(null); setPreview(null)
    try { const result = await studentRequest<Detail>(`/api/student-profile?lab=clement-desormes&view=expected&id=${encodeURIComponent(id)}`, undefined, authFetch); if (sequence.current === current) setDetail(result) }
    catch (e) { if (sequence.current === current) setError(e instanceof Error ? e.message : 'Не удалось открыть условия.') }
    finally { if (sequence.current === current) setOpening(false) }
  }
  const visible = filterLabStudents(students,filters)
  const groups = labMonitorGroups(students)
  return <main className="monitor-page monitor-page--narrow monitor-page--variants"><div className="monitor-container">
    <LabMonitorHeader actions={<StudentProfileMerge onMerged={()=>{setDetail(null);setRecovery(null);setLoading(true);setRetry(n=>n+1)}}/>} number={5} title="Метод Клемана—Дезорма" description="Индивидуальные условия и ожидаемые показания для проверки." loading={loading} onRefresh={()=>{setLoading(true);setError('');setRetry(n=>n+1)}}/>
    {error && <p className="monitor-error" role="alert">{error}</p>}
    {recovery && <section className="monitor-panel"><h2>Восстановление: {recovery.name}</h2><p>Передайте ссылку только этому студенту. Она одноразовая и действует 24 часа; профиль и вариант сохранятся.</p><input aria-label="Личная ссылка восстановления" readOnly value={recovery.url} onFocus={e => e.target.select()}/><button className="monitor-export" onClick={() => { void navigator.clipboard.writeText(recovery.url).then(() => setCopied(true)).catch(() => setError('Скопируйте ссылку вручную из поля.')) }}>{copied ? 'Скопировано' : 'Копировать ссылку'}</button><button className="monitor-export" onClick={() => setRecovery(null)}>Закрыть</button></section>}
    <section className="monitor-panel"><LabMonitorToolbar filters={filters} onChange={setFilters} groups={groups} visible={visible.length} total={students.length} loading={loading}/>
      <div className="monitor-table-scroll"><table className="monitor-table"><thead><tr>{['Студент', 'Группа', 'Вариант', 'Действия'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{visible.map(s => <tr key={s.id}><td>{s.lastName} {s.firstName}</td><td>{s.group}</td><td>{s.variantNumber}</td><td><div className="ob-variant-actions monitor-icon-actions"><button type="button" className="monitor-row-open monitor-icon-action" aria-label="Ожидаемые измерения" title="Ожидаемые измерения" onClick={() => void open(s.id)}><MonitorActionIcon action="preview"/></button><button type="button" className="monitor-row-open monitor-icon-action" aria-label={issuing === s.id ? 'Выдаём ссылку…' : 'Восстановить доступ'} title="Восстановить доступ" aria-busy={issuing === s.id} disabled={issuing !== null} onClick={() => void issueRecovery(s)}><MonitorActionIcon action="recovery"/></button><DeleteStudentButton iconOnly student={s} onDeleted={id => { sequence.current = null; setOpening(false); setDetail(null); setRecovery(null); setStudents(rows => rows.filter(row => row.id !== id)) }}/></div></td></tr>)}{!visible.length && <tr><td colSpan={4}>{loading ? 'Загружаем профили…' : 'Профили не найдены.'}</td></tr>}</tbody></table></div></section>
    {opening && <p role="status">Загружаем ожидаемые измерения…</p>}
    {detail && <dialog ref={dialog} className="cd-expected-dialog" aria-label="Ожидаемые измерения" onCancel={() => setDetail(null)} onClick={e => { if (e.target === e.currentTarget) setDetail(null) }}><div><header><h2>{detail.student.lastName} {detail.student.firstName} · вариант № {(preview || detail.variant).number}</h2><button type="button" className="monitor-export" onClick={() => setDetail(null)} aria-label="Закрыть измерения">Закрыть</button></header><p>H = {(preview || detail.variant).targetHead} мм воды · T₀ = {f((preview || detail.variant).ambientK - 273.15, 1)} °C · p₀ = {f((preview || detail.variant).pressurePa / 1000, 2)} кПа · a = {f((preview || detail.variant).heatLeak)} с⁻¹</p>{preview && <><span className="cd-variant-changed">Изменён для сверки</span><LabToast key={JSON.stringify(preview)} message="Условия сверки применены. Сохранённый вариант студента не изменён."/></>}<p>Это эталон без округления и погрешности отсчёта. В опытах учитывайте фактическое время и разрешение манометра: h′ = h · exp(−at). Отсчёты уровней округляются до 0,5 мм; моделируемое отклонение разности до ±1 мм перед округлением. С учётом округления расхождение с эталоном не превышает 1,5 мм. Поправка стабильна при чтении и меняется при повторном опыте.</p><ClementManualControls key={JSON.stringify(preview || detail.variant)} variant={preview || detail.variant} custom={!!preview} onApply={setPreview} onReset={() => setPreview(null)}/><ClementExpectedTables variant={preview || detail.variant}/><p>Процесс 1 → 2: приближённо адиабатическое расширение оставшейся массы газа, охлаждение; p₁ &gt; p₀, T₁ = T₀; p₂ = p₀, T₂ &lt; T₀. Процесс 2 → 3: изохорное нагревание, p₃ &gt; p₀, T₃ = T₀. При длительном открытии К₀ теплообмен нарушает идеальную адиабатичность — поэтому нужна экстраполяция к t = 0.</p></div></dialog>}
  </div></main>
}
