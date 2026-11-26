import {useLabVariantOverride} from '../../components/LabVariantBoundary'
import type {CapVariant} from '../../lib/capacitance'
import LabPageHeader from '../../components/LabPageHeader'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import StudentIdentityForm from '../../components/StudentIdentityForm'
import CapacitanceControls from '../../components/CapacitanceControls'
import CapacitanceApparatus from '../../components/CapacitanceApparatus'
import LabComments from '../../components/LabComments'
import CapacitanceManualReading from '../../components/CapacitanceManualReading'
import CapacitanceReport, { capFormat, type CapSubmission } from '../../components/CapacitanceReport'
import { useAuth } from '../../context/AuthContext'
import { studentRequest, useStudentProfile, type StudentProfile } from '../../lib/studentProfile'
import { CAP_LABELS, CAP_MODES, capNotebookVoltages, capHasEnteredWork, blankCapNotebook, capAction, capCircuit, capValue, capVariant, freshCap, parseCapNotebook, stepCap, type CapAction, type CapNotebook } from '../../lib/capacitance'
import '../../styles/student-profile.css'
import '../../styles/atwood.css'
import '../../styles/clement-desormes.css'
import '../../styles/capacitance.css'
type Assignment = { profile: StudentProfile; variant: { number: number; reference: number }; canUsePro: boolean; canUseLite:boolean; canModerateComments:boolean; canMonitor: boolean; history: CapSubmission[] }
const endpoint = '/api/student-profile?lab=capacitance'
function Experiment({ assignment, authFetch }: { assignment: Assignment; authFetch: (input: string, init: RequestInit) => Promise<Response> }) {
  const { isPremium, isLite } = useAuth()
  const pro = assignment.canUsePro && isPremium
  const lite = assignment.canUseLite && isLite
  const override=useLabVariantOverride()
  const variant = useMemo(()=>override?override.parameters as CapVariant:capVariant(assignment.variant.number),[assignment.variant.number,override])
  const storageKey = `physez-capacitance-v1:${assignment.profile.id}:${variant.number}${override?`:assignment-${override.revision}`:''}`
  const [book,setBook] = useState<CapNotebook>(()=>{try { const local=parseCapNotebook(JSON.parse(localStorage.getItem(storageKey)||'null')); if(local&&(local.version===2||capHasEnteredWork(local)))return local } catch { /* Fall back to the server copy. */ } return (!override?assignment.history[0]?.notebook:null) || blankCapNotebook(variant.number,variant.voltages) })
  const voltages=capNotebookVoltages(book,variant.number,variant.voltages)
  const [state,setState] = useState(freshCap)
  const [row,setRow] = useState(0)
  const [focus,setFocus] = useState<'circuit'|'v1'|'v2'>('circuit')
  const [notice,setNotice] = useState('')
  const [storageError,setStorageError] = useState('')
  const [saving,setSaving] = useState(false)
  const [saved,setSaved] = useState<CapSubmission|null>(assignment.history[0]||null)
  const [history,setHistory] = useState(assignment.history)
  const workspace=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const panel=workspace.current
    if(!panel)return
    let live=true
    const measure=()=>{if(live)panel.style.setProperty('--cap-workspace-height',`${Math.max(460,window.innerHeight-panel.getBoundingClientRect().top-window.scrollY-20)}px`)}
    measure()
    const observer=new ResizeObserver(measure)
    if(panel.previousElementSibling)observer.observe(panel.previousElementSibling)
    window.addEventListener('resize',measure)
    void document.fonts.ready.then(measure)
    return()=>{live=false;observer.disconnect();window.removeEventListener('resize',measure)}
  },[])
  const pending = useRef<{ snapshot: string; id: string }|null>(null)
  const liveBook = useRef(book); liveBook.current=book
  useEffect(()=>{try {localStorage.setItem(storageKey,JSON.stringify(book));setStorageError('')}catch {setStorageError('Не удалось сохранить черновик в браузере. Отправьте отчёт перед уходом со страницы.')}},[book,storageKey])
  useEffect(()=>{const timer=window.setInterval(()=>setState(s=>stepCap(variant,s,.05)),50);return ()=>clearInterval(timer)},[variant])
  const act = (a:CapAction) => {setState(s=>capAction(variant,s,a));setNotice('')}
  const connection = capCircuit(state.sockets,state.leads)
  const voltage = state.power && state.position==='A' ? state.charge/capValue(variant,state.mode) : 0
  const ready = state.power && state.position==='B' && state.discharged && !state.overload && !state.reset && state.output>0
  const record = () => {
    if(!pro||!ready)return
    setBook(b=>({...b,rows:{...b.rows,[state.mode]:b.rows[state.mode].map((r,i)=>i===row?{...r,u:String(Math.round(state.input*1000)/1000),integral:String(state.output),result:''}:r)}}))
    setNotice(`Отсчёты записаны: ${CAP_LABELS[state.mode]}, опыт ${row+1}. Рассчитайте ${state.mode==='reference'?'kᵢ':'Cᵢ'} самостоятельно.`)
  }
  const manualRecord=(u:string,integral:string)=>{
    if(!lite||!ready)return
    setBook(b=>({...b,rows:{...b.rows,[state.mode]:b.rows[state.mode].map((r,i)=>i===row?{...r,u,integral,result:''}:r)}}))
    setNotice(`Ваши отсчёты записаны: опыт ${row+1}.`)
  }
  const submit = async () => {
    if(!lite)return
    const snapshot=JSON.stringify(book)
    if(pending.current?.snapshot!==snapshot)pending.current={snapshot,id:crypto.randomUUID()}
    setSaving(true);setNotice('')
    try { const r=await studentRequest<{submission:CapSubmission}>(endpoint,{action:'submit',id:pending.current.id,notebook:book},authFetch);setSaved(r.submission);setHistory(h=>[r.submission,...h.filter(s=>s.id!==r.submission.id)].slice(0,20));setNotice(liveBook.current===book?'Отчёт сохранён на сервере и доступен преподавателю.':'Предыдущая копия сохранена на сервере. Новые правки остаются в черновике.') }
    catch(e){setNotice(e instanceof Error?e.message:'Не удалось отправить отчёт.')}
    finally{setSaving(false)}
  }
  const exportCsv = () => {
    if(!pro)return
    const safe=(s:string)=>`"${(/^[=+\-@\t\r]/.test(s)?"'"+s:s).replaceAll('"','""')}"`
    const rows=[['Серия','Опыт','U, В','Uинт, В','Результат, мкФ'],...CAP_MODES.flatMap(m=>book.rows[m].map((r,i)=>[CAP_LABELS[m],String(i+1),r.u,r.integral,r.result]))]
    const blob=new Blob(['\ufeff'+rows.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`capacitance-${variant.number}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const hint = !connection?'Соберите цепь':!state.power?'Включите сеть':state.overload?'Перегрузка: сбросьте V₂':state.position==='A'?Math.abs(voltage-state.voltage)>.002?'Заряжается…':state.reset?'Сброс → Измерение, ключ → B':'Переведите ключ в B':state.reset?'Верните ключ в A':state.targetOutput!==null?'Измерение…':'Максимум V₂ удерживается'
  return <main className="atwood-page lab-page-shell cd-page cap-page"><div className="atwood-container cd-container">
    <LabPageHeader number={7} title="Определение ёмкости конденсатора"/>
    <div ref={workspace} className="atwood-grid cap-experiment-grid"><section className="atwood-card cd-panel cap-scene"><div className="cd-panel-title"><h2 className="atwood-card-title"><span>1</span> Лабораторный стенд</h2><div className="cap-zoom" aria-label="Увеличение приборов">{(['circuit','v1','v2'] as const).map(f=><button key={f} aria-pressed={focus===f} title={f==='circuit'?'Вся схема':f==='v1'?'Увеличить вольтметр V₁':'Увеличить вольтметр V₂'} onClick={()=>setFocus(f)}>{f==='circuit'?'Стенд':f==='v1'?'V₁':'V₂'}</button>)}</div></div><CapacitanceApparatus state={state} variant={variant} digital={pro} focus={focus} onAction={act}/></section>
      <section className="atwood-card cd-panel cd-controls"><h2 className="atwood-card-title"><span>2</span> Параметры опыта</h2><div className="cd-participant"><span>{assignment.profile.lastName} {assignment.profile.firstName} · {assignment.profile.group}</span><b>Вариант №{variant.number}</b></div>
      <div className="cap-connected-summary"><b>{connection?CAP_LABELS[connection]:'Стенд не собран'}</b><span>Cэ = {capFormat(variant.reference)} мкФ</span></div>
      <CapacitanceControls state={state} onAction={act}/>
      <label>Опыт · напряжение<select value={row} onChange={e=>setRow(Number(e.target.value))}>{voltages.map((u,i)=><option key={u} value={i}>Опыт {i+1} · {capFormat(u,2)} В</option>)}</select></label>
      <div className={`cd-status cap-live-status${state.power?' is-powered':''}`} role="status">{hint}</div>
      {lite&&<details className="cap-help"><summary>Как выполнить</summary><div className="cap-help-body"><p>Вставьте Cэ и соедините его выводы с A и B. Включите сеть, задайте напряжение. Ключ A → дождитесь зарядки → сброс в «Измерение» → ключ B. Запишите максимум V₂. Перед повтором — сброс.</p><p>Для параллельного соединения: A → левые выводы обоих модулей, B → правые. Для последовательного: A → первый модуль → второй → B. Повторное соединение тех же контактов убирает провод.</p></div></details>}
      {pro&&<button className="cd-primary" disabled={!ready} onClick={record}>Записать максимум V₂ <span className="atwood-pro-badge">PRO</span></button>}

      {lite&&!pro&&<CapacitanceManualReading disabled={!ready} onRecord={manualRecord}/>}
      {!lite&&<Link to="/premium">Таблица и сдача · Lite</Link>}
      {assignment.canMonitor&&<Link className="cap-monitor-link" to="/admin/capacitance-monitor" aria-label="Мониторинг студентов" title="Мониторинг студентов"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 4v16h16M8 16v-5m5 5V7m5 9v-8"/></svg></Link>}</section></div>
    {(notice||storageError)&&<p className="cd-notice" role="status">{storageError||notice}</p>}
    {lite&&<><section className="cd-panel cd-theory cap-instructions"><details><summary>Методика и формулы</summary><p>При выключенной сети вставьте Cэ в гнездо и откалибруйте интегратор при {voltages.map(u=>capFormat(u,2)).join('; ')} В. Выключите сеть, выньте Cэ и повторите пять опытов с Cₓ₁, затем с Cₓ₂. Для двух соединений установите оба неизвестных модуля и соедините их проводами. Перед каждым разрядом: замкните сброс, установите ключ A и напряжение, дождитесь зарядки, разомкните сброс, переведите ключ в B.</p><details><summary>Теория, формулы и допущения</summary><p>q = CU = kUинт; kᵢ = CэU / Uинт; Cₓ = ⟨k⟩Uинт / U. Постоянная k имеет единицу мкФ = мкКл/В. Среднее: ⟨C⟩ = ΣCᵢ/5; отклонения: |ΔCᵢ| = |Cᵢ − ⟨C⟩|; средняя абсолютная погрешность: Σ|ΔCᵢ|/5.</p><p>Cпар = Cₓ₁ + Cₓ₂; Cпос = Cₓ₁Cₓ₂ / (Cₓ₁ + Cₓ₂). δ = (Cэксп − Cтеор) / Cтеор · 100%. Сравните |δ| с относительной погрешностью измерений.</p><p>Для плоского конденсатора C = εε₀S/d, для уединённого шара C = 4πεε₀R. Ёмкость измеряется в фарадах; 1 мкФ = 10⁻⁶ Ф.</p><p>Учебная модель: зарядка имеет постоянную времени 0,22 с, заряд переносится в интегратор с плавным нарастанием показания V₂. Записывается установившийся максимум и соответствующее ему напряжение V₁. Максимальный отсчёт удерживается до сброса; медленная утечка не моделируется. Разброс V₂ до ±0,002 В, округление до 0,001 В; перегрузка свыше 10 В. Номиналы неизвестных конденсаторов и k постоянны для вашего варианта. Соединения определяются установленными модулями и проводами между контактами.</p></details></details></section>
    <CapacitanceReport book={book} reference={variant.reference} onChange={setBook} analysis={pro}/>
    <section className="cd-panel"><div className="cd-save-row"><div><h2>Сохранить результаты</h2><p className="cd-muted">Черновик сохраняется на этом устройстве. Отправленный отчёт доступен преподавателю и на других устройствах. Изменённый отчёт сохраняется отдельной копией.</p></div><div className="cd-actions"><button disabled={saving} className="cd-primary" onClick={()=>void submit()}>{saving?'Сохраняем…':'Отправить отчёт'}</button>{pro&&<button onClick={exportCsv}>Скачать CSV · PRO</button>}</div></div>
    {saved&&<div className="cap-saved" role="status"><p>Последняя отправка: {new Date(saved.createdAt).toLocaleString('ru-RU')} · {saved.status==='accepted'?'Принято':saved.status==='revision'?'На доработку':'Ожидает проверки'}.</p><p>Автопроверка: {saved.grade.correct} из {saved.grade.total} расчётов. {saved.comment}</p></div>}
    {history.length>0&&<details><summary>Отправленные отчёты · {history.length}</summary>{history.map(s=><details key={s.id}><summary>{new Date(s.createdAt).toLocaleString('ru-RU')} · {s.grade.correct}/{s.grade.total} · {s.status==='accepted'?'Принято':s.status==='revision'?'На доработку':'Отправлено'}</summary>{s.comment&&<p>{s.comment}</p>}<CapacitanceReport book={s.notebook} reference={s.variant.reference} analysis={pro} grade={s.grade}/></details>)}</details>}
    </section><LabComments authFetch={authFetch} admin={assignment.canModerateComments}/></>}
  </div></main>
}
export default function Capacitance() {
  const {isLite,isPremium}=useAuth()
  const { profile,loading,error,refresh,setProfile,authFetch }=useStudentProfile()
  const [result,setResult]=useState<{id:string; assignment?:Assignment; error?:string}|null>(null)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    if(!profile)return
    const controller=new AbortController()
    void studentRequest<Assignment>(endpoint,undefined,(p,init)=>authFetch(p,{...init,signal:controller.signal})).then(assignment=>{if(!controller.signal.aborted)setResult({id:profile.id,assignment})}).catch(e=>{if(!controller.signal.aborted)setResult({id:profile.id,error:e instanceof Error?e.message:'Не удалось загрузить установку.'})})
    return ()=>controller.abort()
  },[profile,authFetch,retry,isLite,isPremium])
  if(!loading&&profile&&result?.id===profile.id&&result.assignment)return <Experiment key={profile.id} assignment={result.assignment} authFetch={authFetch}/>
  return <main className="student-page"><section className="student-panel"><h1>Определение ёмкости конденсатора · №7</h1>{loading?<p role="status">Загружаем профиль…</p>:error?<><p role="alert">{error}</p><button onClick={()=>void refresh()}>Повторить</button></>:profile?<><p role={result?.error?'alert':'status'}>{result?.id===profile.id&&result.error||'Загружаем индивидуальную установку…'}</p><button onClick={()=>setRetry(n=>n+1)}>Повторить загрузку</button></>:<StudentIdentityForm start onComplete={setProfile}/>}</section></main>
}
