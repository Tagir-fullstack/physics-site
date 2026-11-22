import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApiClient } from '../lib/apiClient'
import { parseElectroVariantNumber } from '../lib/electrostaticsSelection'
import { findElectroStudentsByNumber } from '../lib/electrostaticsStudentLookup'
import type { StudentProfile } from '../lib/studentProfile'

export default function ElectroVariantControls({ number, custom, onApply, onReset, monitorPath }: { number: number; custom: boolean; onApply: (number: number) => void; onReset: () => void; monitorPath?:string|null }) {
  const [draft,setDraft]=useState(String(number)),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [candidates,setCandidates]=useState<StudentProfile[]>([]),[selected,setSelected]=useState('')
  const request=useRef<AbortController|null>(null)
  const hintId=useId(),navigate=useNavigate(),{authFetch}=useApiClient()
  useEffect(()=>()=>request.current?.abort(),[])
  const openStudent=(id:string)=>navigate(`/labs/electrostatics?student=${encodeURIComponent(id)}&monitor=${monitorPath?.startsWith('/teacher')?'teacher':'admin'}`)
  const resetLookup=()=>{request.current?.abort();setCandidates([]);setSelected('');setBusy(false);setError('')}
  return <details className="es-variant-controls">
    <summary>{monitorPath?'Вариант студента':'Учебный вариант'} <span className="es-pro-badge">PRO</span></summary>
    <form onSubmit={async event=>{
      event.preventDefault()
      const next=parseElectroVariantNumber(draft)
      if(next===null){setError('Введите целый номер от 1 до 1 000 000.');return}
      if(monitorPath===undefined || busy)return
      resetLookup()
      if(!monitorPath){onApply(next);return}
      const controller=new AbortController();request.current=controller;setBusy(true)
      try{
        const matches=await findElectroStudentsByNumber(next,authFetch,controller.signal)
        if(controller.signal.aborted)return
        if(matches.length===1)openStudent(matches[0].id)
        else if(matches.length>1)setCandidates(matches)
        else setError(`Вариант №${next} среди доступных студентов не найден. Проверьте номер в мониторинге.`)
      }catch(reason){if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Не удалось найти студента.')}
      finally{if(!controller.signal.aborted)setBusy(false)}
    }}>
      <label>{monitorPath?'Номер варианта студента':'Номер учебного варианта'}<input inputMode="numeric" value={draft} aria-describedby={hintId} aria-invalid={!!error} onChange={event=>{resetLookup();setDraft(event.target.value)}}/></label>
      <button className="es-primary" type="submit" disabled={busy||monitorPath===undefined}>{busy?'Ищем студента…':monitorPath===undefined?'Проверяем доступ…':monitorPath?'Открыть вариант студента':'Загрузить тренировку'}</button>
      {candidates.length>1&&<><label>Выберите студента · найдено {candidates.length}<select value={selected} onChange={event=>setSelected(event.target.value)}><option value="">Выберите студента</option>{candidates.map(s=><option key={s.id} value={s.id}>{s.lastName} {s.firstName} · {s.group} · №{s.variantNumber}</option>)}</select></label><button className="es-primary" type="button" disabled={!selected} onClick={()=>openStudent(selected)}>Открыть выбранную установку</button></>}
      {custom&&<button type="button" onClick={()=>{resetLookup();onReset()}}>Вернуть мой вариант</button>}
      {error&&<p role="alert">{error}</p>}
      <p id={hintId} className="es-hint">{monitorPath?'Номер ищется среди студентов вашего мониторинга. При совпадении номеров выберите студента — откроется его точная схема.':'Тренировка использует ваш профиль и не является вариантом другого студента. Измерения назначенного варианта сохраняются отдельно.'}</p>
    </form>
  </details>
}
