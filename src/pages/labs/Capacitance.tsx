import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import StudentIdentityForm from '../../components/StudentIdentityForm'
import CapacitanceApparatus from '../../components/CapacitanceApparatus'
import CapacitanceReport, { capFormat, type CapSubmission } from '../../components/CapacitanceReport'
import { useAuth } from '../../context/AuthContext'
import { studentRequest, useStudentProfile, type StudentProfile } from '../../lib/studentProfile'
import { CAP_LABELS, CAP_MODES, CAP_VOLTAGES, blankCapNotebook, capAction, capValue, capVariant, freshCap, parseCapNotebook, stepCap, type CapAction, type CapNotebook } from '../../lib/capacitance'
import '../../styles/student-profile.css'
import '../../styles/atwood.css'
import '../../styles/clement-desormes.css'
import '../../styles/capacitance.css'
type Assignment = { profile: StudentProfile; variant: { number: number; reference: number }; canUsePro: boolean; canMonitor: boolean; history: CapSubmission[] }
const endpoint = '/api/student-profile?lab=capacitance'
function Experiment({ assignment, authFetch }: { assignment: Assignment; authFetch: (input: string, init: RequestInit) => Promise<Response> }) {
  const { isPremium } = useAuth()
  const pro = assignment.canUsePro && isPremium
  const variant = capVariant(assignment.variant.number)
  const storageKey = `physez-capacitance-v1:${assignment.profile.id}:${variant.number}`
  const [book,setBook] = useState<CapNotebook>(()=>{try { const local=parseCapNotebook(JSON.parse(localStorage.getItem(storageKey)||'null')); if(local)return local } catch { /* Fall back to the server copy. */ } return assignment.history[0]?.notebook || blankCapNotebook() })
  const [state,setState] = useState(freshCap)
  const [row,setRow] = useState(0)
  const [focus,setFocus] = useState<'circuit'|'v1'|'v2'>('circuit')
  const [notice,setNotice] = useState('')
  const [storageError,setStorageError] = useState('')
  const [saving,setSaving] = useState(false)
  const [saved,setSaved] = useState<CapSubmission|null>(assignment.history[0]||null)
  const [history,setHistory] = useState(assignment.history)
  const pending = useRef<{ snapshot: string; id: string }|null>(null)
  const liveBook = useRef(book); liveBook.current=book
  useEffect(()=>{try {localStorage.setItem(storageKey,JSON.stringify(book));setStorageError('')}catch {setStorageError('Не удалось сохранить черновик в браузере. Отправьте отчёт перед уходом со страницы.')}},[book,storageKey])
  useEffect(()=>{const timer=window.setInterval(()=>setState(s=>stepCap(variant,s,.05)),50);return ()=>clearInterval(timer)},[variant.number,variant.reference,variant.k,variant.c1,variant.c2])
  const act = (a:CapAction) => {setState(s=>capAction(variant,s,a));setNotice('')}
  const voltage = state.power && state.position==='A' ? state.charge/capValue(variant,state.mode) : 0
  const ready = state.power && state.position==='B' && state.discharged && !state.overload && !state.reset && state.output>0
  const record = () => {
    if(!pro||!ready)return
    setBook(b=>({...b,rows:{...b.rows,[state.mode]:b.rows[state.mode].map((r,i)=>i===row?{...r,u:String(Math.round(state.input*1000)/1000),integral:String(state.output),result:''}:r)}}))
    setNotice(`Отсчёты записаны: ${CAP_LABELS[state.mode]}, опыт ${row+1}. Рассчитайте ${state.mode==='reference'?'kᵢ':'Cᵢ'} самостоятельно.`)
  }
  const submit = async () => {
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
  let hint='Выберите конденсатор при выключенной сети, затем включите питание.'
  if(state.power)hint=state.overload?'Перегрузка интегратора. Нажмите «Сброс», верните ключ в A и уменьшите напряжение.':state.position==='B'?state.reset?'Разряд прошёл при замкнутом сбросе. Верните ключ в A и повторите опыт.':'Снимите максимальный отсчёт V₂ и запишите его. Для повторения: сброс, ключ A, затем разряд.':Math.abs(voltage-state.voltage)>.002?'Конденсатор заряжается. Подождите установления V₁.':state.reset?'Снимите отсчёт V₁. Разомкните «Сброс» перед переводом ключа в B.':'Ключ A, сброс разомкнут. Переведите ключ в B для разряда через интегратор.'
  return <main className="atwood-page cd-page cap-page"><div className="atwood-container cd-container">
    <header className="atwood-header cd-header"><div className="atwood-eyebrow">ИНТЕРАКТИВНАЯ ЛАБОРАТОРИЯ №7</div><h1>Определение ёмкости конденсатора</h1></header>
    <div className="atwood-grid cap-experiment-grid"><section className="atwood-card cd-panel cap-scene"><div className="cd-panel-title"><h2 className="atwood-card-title"><span>1</span> Схема установки</h2><div className="cap-zoom" aria-label="Увеличение приборов">{(['circuit','v1','v2'] as const).map(f=><button key={f} aria-pressed={focus===f} title={f==='circuit'?'Вся схема':f==='v1'?'Увеличить вольтметр V₁':'Увеличить вольтметр V₂'} onClick={()=>setFocus(f)}>{f==='circuit'?'Схема':f==='v1'?'V₁':'V₂'}</button>)}</div></div><CapacitanceApparatus state={state} variant={variant} digital={pro} focus={focus}/><div className="cap-readings"><span>{CAP_LABELS[state.mode]}</span><span>{pro?'Цифровые отсчёты · PRO':'Аналоговые шкалы · В'}</span></div></section>
      <section className="atwood-card cd-panel cd-controls"><h2 className="atwood-card-title"><span>2</span> Параметры опыта</h2><div className="cd-participant"><span>{assignment.profile.lastName} {assignment.profile.firstName} · {assignment.profile.group}</span><b>Вариант №{variant.number}</b><Link to="/account">Мой профиль</Link></div>
      <label>Подключение · Cэ = {capFormat(variant.reference)} мкФ<select value={state.mode} disabled={state.power} onChange={e=>act({type:'mode',mode:e.target.value as typeof state.mode})}>{CAP_MODES.map(m=><option key={m} value={m}>{CAP_LABELS[m]}</option>)}</select></label>
      <button type="button" className={state.power?'':'cd-primary'} aria-pressed={state.power} onClick={()=>act({type:'power'})}>Сеть · {state.power?'выключить':'включить'}</button>
      <label>Напряжение источника · В<input aria-label="Напряжение источника" type="number" min="0" max="15" step="0.01" value={state.voltage} disabled={!state.power||state.position!=='A'} onChange={e=>act({type:'voltage',voltage:Number(e.target.value)})}/></label><div className="cap-presets" aria-label="Напряжения из методички">{CAP_VOLTAGES.map(u=><button key={u} disabled={!state.power||state.position!=='A'} aria-pressed={state.voltage===u} onClick={()=>act({type:'voltage',voltage:u})}>{capFormat(u,1)}</button>)}</div>
      <div className="cd-valve-buttons"><button disabled={!state.power} aria-pressed={state.reset} onClick={()=>act({type:state.reset?'release':'reset'})}>{state.reset?'Разомкнуть сброс':'Замкнуть сброс'}</button><button disabled={!state.power} onClick={()=>act({type:state.position==='A'?'discharge':'charge'})}>Ключ → {state.position==='A'?'B · разряд':'A · заряд'}</button></div>
      <div className="cd-status" role="status"><b>{state.overload?'Перегрузка':!state.power?'Подготовка':state.position==='A'?'Ключ A · заряд':'Ключ B · разряд'}</b><p>{hint}</p></div>
      {pro&&<div className="cap-record"><label>Строка таблицы<select value={row} onChange={e=>setRow(Number(e.target.value))}>{CAP_VOLTAGES.map((u,i)=><option key={u} value={i}>Опыт {i+1} · {capFormat(u,1)} В</option>)}</select></label><button className="cd-primary" disabled={!ready} onClick={record}>Записать отсчёты <span className="atwood-pro-badge">PRO</span></button></div>}
      {assignment.canMonitor&&<Link to="/admin/capacitance-monitor">Мониторинг студентов</Link>}</section></div>
    {(notice||storageError)&&<p className="cd-notice" role="status">{storageError||notice}</p>}
    <section className="cd-panel cd-theory cap-instructions"><h2>Порядок работы</h2><p>Откалибруйте интегратор по Cэ при 0,2; 0,5; 1; 1,5 и 2 В. Затем повторите пять опытов с Cₓ₁, Cₓ₂ и двумя соединениями. Перед каждым разрядом: замкните сброс, установите ключ A и напряжение, дождитесь зарядки, разомкните сброс, переведите ключ в B.</p><details><summary>Теория, формулы и допущения</summary><p>q = CU = kUинт; kᵢ = CэU / Uинт; Cₓ = ⟨k⟩Uинт / U. Постоянная k имеет единицу мкФ = мкКл/В. Среднее: ⟨C⟩ = ΣCᵢ/5; отклонения: |ΔCᵢ| = |Cᵢ − ⟨C⟩|; средняя абсолютная погрешность: Σ|ΔCᵢ|/5.</p><p>Cпар = Cₓ₁ + Cₓ₂; Cпос = Cₓ₁Cₓ₂ / (Cₓ₁ + Cₓ₂). δ = (Cэксп − Cтеор) / Cтеор · 100%. Сравните |δ| с относительной погрешностью измерений.</p><p>Для плоского конденсатора C = εε₀S/d, для уединённого шара C = 4πεε₀R. Ёмкость измеряется в фарадах; 1 мкФ = 10⁻⁶ Ф.</p><p>Учебная модель: зарядка имеет постоянную времени 0,22 с, полный заряд переносится в идеальный интегратор. Максимальный отсчёт удерживается до сброса; медленная утечка не моделируется. Разброс V₂ до ±0,002 В, округление до 0,001 В; перегрузка свыше 10 В. Номиналы неизвестных конденсаторов и k постоянны для вашего варианта. Выбор соединения заменяет ручную коммутацию проводов.</p></details></section>
    <CapacitanceReport book={book} reference={variant.reference} onChange={setBook} analysis={pro}/>
    <section className="cd-panel"><div className="cd-save-row"><div><h2>Сохранить результаты</h2><p className="cd-muted">Черновик сохраняется на этом устройстве. Отправленный отчёт доступен преподавателю и на других устройствах. Изменённый отчёт сохраняется отдельной копией.</p></div><div className="cd-actions"><button disabled={saving} className="cd-primary" onClick={()=>void submit()}>{saving?'Сохраняем…':'Отправить отчёт'}</button>{pro&&<button onClick={exportCsv}>Скачать CSV · PRO</button>}</div></div>
    {saved&&<div className="cap-saved" role="status"><p>Последняя отправка: {new Date(saved.createdAt).toLocaleString('ru-RU')} · {saved.status==='accepted'?'Принято':saved.status==='revision'?'На доработку':'Ожидает проверки'}.</p><p>Автопроверка: {saved.grade.correct} из {saved.grade.total} расчётов. {saved.comment}</p></div>}
    {history.length>0&&<details><summary>Отправленные отчёты · {history.length}</summary>{history.map(s=><details key={s.id}><summary>{new Date(s.createdAt).toLocaleString('ru-RU')} · {s.grade.correct}/{s.grade.total} · {s.status==='accepted'?'Принято':s.status==='revision'?'На доработку':'Отправлено'}</summary>{s.comment&&<p>{s.comment}</p>}<CapacitanceReport book={s.notebook} reference={s.variant.reference} analysis={pro} grade={s.grade}/></details>)}</details>}
    {!pro&&<p className="cd-muted">Basic: шкалы приборов, ручное заполнение и отправка отчёта. PRO: цифровые отсчёты, запись измерений, обработка погрешностей и экспорт CSV.</p>}</section>
  </div></main>
}
export default function Capacitance() {
  const { profile,loading,error,refresh,setProfile,authFetch }=useStudentProfile()
  const [result,setResult]=useState<{id:string; assignment?:Assignment; error?:string}|null>(null)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    if(!profile)return
    const controller=new AbortController()
    void studentRequest<Assignment>(endpoint,undefined,(p,init)=>authFetch(p,{...init,signal:controller.signal})).then(assignment=>{if(!controller.signal.aborted)setResult({id:profile.id,assignment})}).catch(e=>{if(!controller.signal.aborted)setResult({id:profile.id,error:e instanceof Error?e.message:'Не удалось загрузить установку.'})})
    return ()=>controller.abort()
  },[profile,authFetch,retry])
  if(!loading&&profile&&result?.id===profile.id&&result.assignment)return <Experiment key={profile.id} assignment={result.assignment} authFetch={authFetch}/>
  return <main className="student-page"><section className="student-panel"><h1>Определение ёмкости конденсатора · №7</h1>{loading?<p role="status">Загружаем профиль…</p>:error?<><p role="alert">{error}</p><button onClick={()=>void refresh()}>Повторить</button></>:profile?<><p role={result?.error?'alert':'status'}>{result?.id===profile.id&&result.error||'Загружаем индивидуальную установку…'}</p><button onClick={()=>setRetry(n=>n+1)}>Повторить загрузку</button></>:<StudentIdentityForm start onComplete={setProfile}/>}</section></main>
}
