import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {useApiClient} from '../lib/apiClient'
import {useAuth} from '../context/AuthContext'
import {LABS} from '../data/labs'
import {FIELD_LABELS,generateLabParameters,type EditableLab,type LabParameters} from '../lib/labVariantEditing'
import {toDisplayPoint,toModelPoint,type Electrode,type ElectroVariant} from '../lib/electrostatics'
import type {ElectroDrawing} from '../lib/electrostaticsInstrument'
import type {StudentProfile} from '../lib/studentProfile'
import ElectroExpectedField from '../components/ElectroExpectedField'
import {LabMonitorToolbar} from '../components/LabMonitorLayout'
import {useLabMonitorFilters} from '../lib/useLabMonitorFilters'
import '../styles/assessment-monitor.css'
import '../styles/lab-variant-editor.css'
type StudentList={key:string;students:StudentProfile[];groups:string[];total:number;hasMore:boolean}
type Assignment={student:StudentProfile;parameters:LabParameters;revision:number;history?:Array<{revision:number;previousParameters:LabParameters;parameters:LabParameters;reason:string;createdAt:string}>}
export default function LabVariantEditor(){
  const [params,setParams]=useSearchParams(),{authFetch}=useApiClient(),{user,isLoading}=useAuth()
  const userId=user?.id
  const lab=(LABS.some(l=>l.id===params.get('lab'))?params.get('lab'):'electrostatics') as EditableLab,id=params.get('student')??''
  const {filters,setFilters}=useLabMonitorFilters()
  const [studentList,setStudentList]=useState<StudentList|null>(null),[loadingMore,setLoadingMore]=useState(false)
  const [assignment,setAssignment]=useState<Assignment|null>(null),[draft,setDraft]=useState<LabParameters>({}),[preview,setPreview]=useState<{signature:string;parameters:LabParameters;drawing?:ElectroDrawing}|null>(null)
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reason,setReason]=useState(''),[confirmName,setConfirmName]=useState('')
  const endpoint=`/api/student-profile?lab=variant-administration&kind=${lab}`
  const listQuery=new URLSearchParams({q:filters.q,variant:filters.variant,group:filters.group,sort:filters.sort}).toString()
  const listKey=JSON.stringify([userId,endpoint,listQuery])
  const list=studentList?.key===listKey?studentList:null,students=list?.students??[]
  useEffect(()=>{if(isLoading||!userId)return;const controller=new AbortController(),timer=window.setTimeout(()=>{authFetch(`${endpoint}&view=students&${listQuery}`,{signal:controller.signal}).then(async r=>{const p=await r.json();if(!r.ok)throw Error(p.error);if(!controller.signal.aborted){setStudentList({key:listKey,...p});setError('')}}).catch(e=>{if(!controller.signal.aborted)setError(e.message)})},200);return()=>{clearTimeout(timer);controller.abort()}},[authFetch,isLoading,userId,endpoint,listQuery,listKey])
  const loadMore=async()=>{
    if(!list?.hasMore||loadingMore)return;setLoadingMore(true)
    try{const response=await authFetch(`${endpoint}&view=students&${listQuery}&page=${Math.floor(list.students.length/50)}`),payload=await response.json();if(!response.ok)throw Error(payload.error);setStudentList(previous=>previous?.key===listKey?{...previous,students:[...previous.students,...payload.students],hasMore:payload.hasMore,total:payload.total}:previous)}catch(e){setError(e instanceof Error?e.message:'Не удалось загрузить список.')}finally{setLoadingMore(false)}
  }

  useEffect(()=>{if(isLoading||!userId||!id)return;const controller=new AbortController();authFetch(`${endpoint}&id=${encodeURIComponent(id)}`,{signal:controller.signal}).then(async r=>{const p=await r.json();if(!r.ok)throw Error(p.error);if(!controller.signal.aborted){setAssignment(p);setDraft(p.parameters);setPreview(null);setError('');setNotice('');setReason('');setConfirmName('')}}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[authFetch,isLoading,userId,id,endpoint])
  const choose=(nextLab:string,nextId:string)=>{setAssignment(null);setPreview(null);const next=new URLSearchParams(params);next.set('lab',nextLab);if(nextId)next.set('student',nextId);else next.delete('student');setParams(next)}
  const act=async(action:'preview'|'replace')=>{
    if(!assignment||busy)return;setBusy(true);setError('');setNotice('')
    try{const response=await authFetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,studentId:assignment.student.id,parameters:draft,revision:assignment.revision,reason,confirmName})}),payload=await response.json();if(!response.ok)throw Error(payload.error)
      if(action==='preview')setPreview({signature:JSON.stringify(draft),parameters:payload.parameters,drawing:payload.drawing})
      else{setAssignment({...payload,history:[{revision:payload.revision,previousParameters:assignment.parameters,parameters:payload.parameters,reason,createdAt:new Date().toISOString()},...(assignment.history??[])]});setDraft(payload.parameters);setPreview(null);setReason('');setConfirmName('');setNotice('Новая установка сохранена. Студент получит её при следующем открытии лабораторной.')}
    }catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить вариант.')}finally{setBusy(false)}
  }
  const current=assignment?.student.id===id?assignment:null,conductors=(draft.conductors??[]) as Electrode[]
  const patchElectrode=(index:number,change:Partial<Electrode>)=>setDraft(d=>({...d,conductors:conductors.map((e,i)=>i===index?{...e,...change}:e)}))
  const fields=Object.keys(draft).filter(k=>typeof draft[k]==='number'&&!['number','version','revision'].includes(k)&&(lab!=='electrostatics'||['voltage','interval'].includes(k)))
  const validPreview=preview?.signature===JSON.stringify(draft)?preview:null
  return <main className="monitor-page monitor-page--narrow monitor-page--variants lab-variant-editor"><div className="monitor-container">
    <header className="monitor-header"><div><span className="monitor-kicker">Администратор</span><h1>Варианты лабораторных</h1></div><Link className="monitor-export" to="/admin/lab-monitor">К мониторингу</Link></header>
    <section className="monitor-panel lab-variant-picker">
      <LabMonitorToolbar filters={filters} onChange={setFilters} groups={list?.groups??studentList?.groups??[]} visible={students.length} total={list?.total??0} loading={!list&&!error}/>
      <div className="lab-variant-selection"><label>Лабораторная<select value={lab} onChange={e=>choose(e.target.value,id)}>{LABS.map(l=><option key={l.id} value={l.id}>№{l.number} · {l.title}</option>)}</select></label><label>Студент<select value={id} onChange={e=>choose(lab,e.target.value)}><option value="">Выберите студента</option>{current&&!students.some(s=>s.id===id)&&<optgroup label="Выбранный студент"><option value={current.student.id}>{current.student.lastName} {current.student.firstName} · {current.student.group} · №{current.student.variantNumber}</option></optgroup>}{students.map(s=><option key={s.id} value={s.id}>{s.lastName} {s.firstName} · {s.group} · №{s.variantNumber}</option>)}</select></label></div>
      {list?.hasMore&&<button className="monitor-export" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?'Загружаем…':'Показать ещё студентов'}</button>}
      {list&&!students.length&&<p className="lab-variant-empty">Студенты не найдены. <button className="monitor-export" onClick={()=>setFilters({q:'',variant:'',group:'',sort:'name'})}>Сбросить фильтры</button></p>}
    </section>
    {error&&<p className="monitor-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {isLoading?<p role="status">Проверяем доступ…</p>:!user?<p>Войдите в аккаунт администратора.</p>:id&&!current&&!error?<p role="status">Загружаем установку…</p>:current&&<>
      <section className="monitor-panel"><div className="monitor-header"><h2>{current.student.lastName} {current.student.firstName} · №{current.student.variantNumber}</h2><button className="monitor-export lab-variant-button--accent" disabled={busy} onClick={()=>{setDraft(generateLabParameters(lab,current.student.variantNumber??1));setPreview(null);setNotice('Случайные параметры подготовлены. Проверьте их перед сохранением.');setError('')}}>Случайные параметры</button></div>
        <div className="lab-variant-fields">{fields.map(k=><label key={k}>{lab==='oberbeck'&&k==='length'?'Длина, м':FIELD_LABELS[k]??k}<input type="number" step="any" value={String(draft[k])} onChange={e=>setDraft(d=>({...d,[k]:Number(e.target.value)}))}/></label>)}{lab==='capacitance'&&((draft.voltages??[]) as number[]).map((u,i)=><label key={i}>Опыт {i+1}, В<input type="number" step=".01" value={u} onChange={e=>setDraft(d=>({...d,voltages:(d.voltages as number[]).map((n,j)=>j===i?Number(e.target.value):n)}))}/></label>)}{lab==='oberbeck'&&(draft.radii as number[]).map((r,i)=><label key={i}>Радиус {i+1}, м<input type="number" step="any" value={r} onChange={e=>setDraft(d=>({...d,radii:(d.radii as number[]).map((n,j)=>j===i?Number(e.target.value):n)}))}/></label>)}</div>
        {lab==='electrostatics'&&<div className="lab-variant-electrodes">{conductors.map((e,i)=>{const point=toDisplayPoint(e);return <fieldset key={i}><legend>Электрод {i+1}</legend><div className="lab-variant-fields"><label>Форма<select value={e.shape} onChange={v=>patchElectrode(i,{shape:v.target.value as Electrode['shape']})}><option value="plate">Пластина</option><option value="disc">Круглый</option></select></label><label>Потенциал<select value={e.potential} onChange={v=>patchElectrode(i,{potential:Number(v.target.value) as 0|1})}><option value={0}>0 В</option><option value={1}>+U</option></select></label>{(['x','y'] as const).map(axis=><label key={axis}>{axis}, мм<input type="number" value={point[axis]} onChange={v=>patchElectrode(i,toModelPoint({...point,[axis]:Number(v.target.value)}))}/></label>)}<label>{e.shape==='disc'?'Радиус, мм':'Длина, мм'}<input type="number" value={e.shape==='disc'?e.radius:e.length} onChange={v=>patchElectrode(i,{[e.shape==='disc'?'radius':'length']:Number(v.target.value)})}/></label>{e.shape==='plate'&&<label>Угол к оси x, °<input type="number" min={0} max={179} value={(90-e.angle+180)%180} onChange={v=>patchElectrode(i,{angle:(90-Number(v.target.value)+180)%180})}/></label>}</div><button className="monitor-export lab-variant-button--danger" disabled={conductors.length<=2} onClick={()=>setDraft(d=>({...d,conductors:conductors.filter((_,j)=>i!==j)}))}>Убрать электрод</button></fieldset>})}<button className="monitor-export lab-variant-button--accent" disabled={conductors.length>=4} onClick={()=>setDraft(d=>({...d,conductors:[...conductors,{x:90,y:120,potential:0,shape:'disc',radius:10,length:40,angle:0}]}))}>Добавить электрод</button></div>}
        <button className="monitor-export lab-variant-button--primary" disabled={busy} onClick={()=>void act('preview')}>Проверить и показать</button>
      </section>
      {!!current.history?.length&&<details className="monitor-panel"><summary>История изменений · {current.history.length}</summary>{current.history.map(h=><div key={h.revision}><p>№{h.revision} · {new Date(h.createdAt).toLocaleString('ru-RU')} · {h.reason}</p><button className="monitor-export" onClick={()=>{setDraft(h.previousParameters);setPreview(null)}}>Восстановить условия до этой правки</button></div>)}</details>}
      {validPreview?.drawing&&<ElectroExpectedField variant={validPreview.parameters as ElectroVariant} drawing={validPreview.drawing}/>}
      {validPreview&&<section className="monitor-panel lab-variant-save"><h2>Заменить назначенную установку</h2><p>Номер студента сохраняется. Старые отчёты и черновики остаются с прежними условиями.</p><label>Причина изменения<input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label><label>Подтвердите ФИО: {current.student.lastName} {current.student.firstName}<input value={confirmName} onChange={e=>setConfirmName(e.target.value)}/></label><button className="monitor-export lab-variant-button--primary" disabled={busy||reason.trim().length<3||confirmName!==`${current.student.lastName} ${current.student.firstName}`} onClick={()=>void act('replace')}>{busy?'Сохраняем…':'Сохранить студенту'}</button></section>}
    </>}
  </div></main>
}
