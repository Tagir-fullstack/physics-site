import type { ElectroDrawing } from '../lib/electrostaticsInstrument'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useApiClient } from '../lib/apiClient'
import type { ElectroVariant } from '../lib/electrostatics'
import type { StudentProfile } from '../lib/studentProfile'
import MonitorActionIcon from '../components/MonitorActionIcon'
import ElectroExpectedField from '../components/ElectroExpectedField'
import '../styles/assessment-monitor.css'
type Expected={student:StudentProfile;variant:ElectroVariant;drawing:ElectroDrawing;canEditVariant?:boolean}
export default function ElectrostaticsExpected() {
  const {studentId}=useParams(),{user,isLoading}=useAuth(),{authFetch}=useApiClient(),location=useLocation()
  const base=location.pathname.startsWith('/teacher/')?'/teacher/electrostatics-monitor':'/admin/electrostatics-monitor'
  const [retry,setRetry]=useState(0),[result,setResult]=useState<{key:string;data?:Expected;error?:string}|null>(null)
  const key=JSON.stringify([user?.id,studentId,retry])
  useEffect(()=>{
    if(isLoading||!user||!studentId)return
    const controller=new AbortController()
    authFetch(`/api/student-profile?lab=electrostatics&view=expected&id=${encodeURIComponent(studentId)}`,{signal:controller.signal}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error);if(!controller.signal.aborted)setResult({key,data})}).catch(e=>{if(!controller.signal.aborted)setResult({key,error:e instanceof Error?e.message:'Не удалось открыть вариант.'})})
    return()=>controller.abort()
  },[authFetch,isLoading,user,studentId,retry,key])
  const current=result?.key===key?result:null
  return <main className="monitor-page es-monitor-page es-reference-page"><div className="monitor-container">

    {!isLoading&&!user?<p>Войдите в аккаунт.</p>:!current?<p role="status">Загружаем вариант…</p>:current.error?<section className="monitor-panel"><p className="monitor-error" role="alert">{current.error}</p><button className="monitor-export" onClick={()=>setRetry(n=>n+1)}>Повторить</button></section>:current.data&&<>
      <ElectroExpectedField key={key} variant={current.data.variant} drawing={current.data.drawing} focus sidebar={<header className="monitor-header es-reference-header"><div><span className="monitor-kicker">№6 · Эталон</span><h1>{current?.data ? `${current.data.student.lastName} ${current.data.student.firstName} · ${current.data.student.group}` : 'Карта поля'}</h1>{current?.data&&<p>№{current.data.variant.number} · {current.data.variant.voltage} В · Δφ {current.data.variant.interval} В</p>}</div><nav className="es-reference-actions" aria-label="Действия с вариантом">{current.data.canEditVariant&&<Link className="monitor-icon-action" to={`/admin/lab-variants?lab=electrostatics&student=${encodeURIComponent(current.data.student.id)}`}>Изменить вариант</Link>}{current?.data&&<Link className="monitor-icon-action" aria-label="Открыть установку студента" title="Открыть установку студента" to={`/labs/electrostatics?student=${encodeURIComponent(current.data.student.id)}&monitor=${base.startsWith('/teacher')?'teacher':'admin'}`}><MonitorActionIcon action="open"/><span>Открыть установку</span></Link>}<Link className="monitor-icon-action" aria-label="Все студенты" title="Все студенты" to={base}><MonitorActionIcon action="back"/><span>К студентам</span></Link></nav></header>}/>
    </>}
  </div></main>
}
