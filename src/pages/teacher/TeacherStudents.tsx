import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useApiClient } from '../../lib/apiClient'
import type { TeacherStudent, TeacherStudentsPage } from '../../lib/teacherStudents'
import '../../styles/assessment-monitor.css'
import '../../styles/teacher-students.css'

const defaultUntil = () => {
  const date=new Date(Date.now()+30*86400000)
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
export default function TeacherStudents(){
  const {user}=useAuth(),{authFetch}=useApiClient()
  const [params,setParams]=useSearchParams(),[revision,setRevision]=useState(0)
  const q=params.get('q')??'',group=params.get('group')??'',page=Math.max(0,Number(params.get('page'))||0)
  const key=JSON.stringify([user?.id,q,group,page,revision])
  const [result,setResult]=useState<{key:string;data?:TeacherStudentsPage;error?:string}|null>(null)
  const current=result?.key===key?result:null,data=current?.data,loading=!current
  const [selected,setSelected]=useState<Record<string,string>>({}),[until,setUntil]=useState(defaultUntil)
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failures,setFailures]=useState<string[]>([])
  const search=useRef<HTMLInputElement>(null),count=Object.keys(selected).length
  const updateParams=(changes:Record<string,string>)=>{const next=new URLSearchParams(params);next.delete('page');for(const [k,v]of Object.entries(changes)){if(v)next.set(k,v);else next.delete(k)}setParams(next,{replace:true})}
  useEffect(()=>{
    const controller=new AbortController()
    const timer=window.setTimeout(()=>{
      const query=new URLSearchParams({view:'students',q,group,page:String(page)})
      void authFetch('/api/teacher-platform?'+query,{signal:controller.signal,cache:'no-store'}).then(async r=>{
        const payload=await r.json();if(!r.ok)throw Error(payload.error||'Не удалось загрузить студентов.')
        if(!controller.signal.aborted)setResult({key,data:payload})
      }).catch(e=>{if(!controller.signal.aborted)setResult({key,error:e instanceof Error?e.message:'Не удалось загрузить студентов.'})})
    },200)
    return()=>{clearTimeout(timer);controller.abort()}
  },[authFetch,key,q,group,page])
  const toggle=(student:TeacherStudent)=>setSelected(previous=>{const next={...previous};if(next[student.userId])delete next[student.userId];else if(Object.keys(next).length<50)next[student.userId]=`${student.lastName} ${student.firstName}`;return next})
  const allSelected=Boolean(data?.students.length&&data.students.filter(s=>s.accountAvailable).every(s=>selected[s.userId]))
  const run=async(action:'grant'|'revoke')=>{
    if(!count||busy)return
    if(action==='revoke'&&!window.confirm(`Отозвать Lite у выбранных студентов (${count})?`))return
    setBusy(true);setMessage('');setFailures([])
    try{
      const date=action==='grant'?new Date(until):null
      if(date&&(!Number.isFinite(date.getTime())||date.getTime()<=Date.now()))throw Error('Укажите будущую дату окончания Lite.')
      const response=await authFetch('/api/teacher-platform?view=students',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,userIds:Object.keys(selected),until:date?.toISOString()??null})})
      const payload=await response.json() as {error?:string;results:Array<{userId:string;ok:boolean;error?:string}>}
      if(!response.ok)throw Error(payload.error||'Не удалось изменить доступ.')
      const success=payload.results.filter(r=>r.ok)
      setFailures(payload.results.filter(r=>!r.ok).map(r=>`${selected[r.userId]}: ${r.error}`))
      setSelected(previous=>{const next={...previous};success.forEach(r=>delete next[r.userId]);return next})
      setMessage(`${action==='grant'?'Lite назначен':'Lite отозван'}: ${success.length} из ${payload.results.length}.`)
      setRevision(n=>n+1)
    }catch(e){setMessage(e instanceof Error?e.message:'Не удалось изменить доступ.')}finally{setBusy(false)}
  }
  return <main className="monitor-page monitor-page--variants teacher-students"><div className="monitor-container">
    <header className="monitor-header"><div><span className="monitor-kicker">Кабинет преподавателя</span><h1>Мои студенты</h1><p>Студенты, которые выбрали вас преподавателем.</p></div><div className="monitor-header-actions"><button disabled={loading||busy} onClick={()=>setRevision(n=>n+1)}>Обновить</button><Link to="/teacher">В кабинет</Link></div></header>
    <section className="monitor-panel">
      <div className="monitor-toolbar teacher-students-filters"><label className="monitor-search">Поиск<div className="lab-monitor-search-field"><input ref={search} type="search" value={q} maxLength={120} placeholder="ФИО или группа" onChange={e=>updateParams({q:e.target.value})}/>{q&&<button type="button" aria-label="Очистить поиск" onClick={()=>{updateParams({q:''});search.current?.focus()}}>×</button>}</div></label><label>Группа<select aria-label="Группа" value={group} onChange={e=>updateParams({group:e.target.value})}><option value="">Все группы</option>{(data?.groups??(group?[group]:[])).map(g=><option key={g}>{g}</option>)}</select></label><span role="status">{loading?'Загрузка…':`Найдено: ${data?.total??0}`}</span></div>
      <form className="teacher-students-lite" onSubmit={(e:FormEvent)=>{e.preventDefault();void run('grant')}}>
        <div><b>Доступ Lite · лабораторная №7</b><span>Выбрано: {count} / 50</span></div>
        <label>Доступ до<input type="datetime-local" value={until} required disabled={busy} onChange={e=>setUntil(e.target.value)}/></label>
        <button className="monitor-export" disabled={!count||busy}>{busy?'Обновляем…':'Назначить Lite'}</button><button type="button" className="monitor-export" disabled={!count||busy} onClick={()=>void run('revoke')}>Отозвать</button>{count>0&&<button type="button" className="monitor-export" disabled={busy} onClick={()=>setSelected({})}>Снять выбор</button>}
      </form>
      {message&&<p className="teacher-students-message" role="status">{message}</p>}
      {!!failures.length&&<ul className="teacher-students-failures" role="alert">{failures.map((f,i)=><li key={i}>{f}</li>)}</ul>}
      {current?.error?<div className="monitor-error" role="alert">{current.error} <button className="monitor-export" onClick={()=>setRevision(n=>n+1)}>Повторить</button></div>:<div className="monitor-table-scroll"><table className="monitor-table teacher-students-table" aria-label="Мои студенты" aria-busy={loading}><thead><tr><th><input type="checkbox" aria-label="Выбрать всех на странице" checked={allSelected} disabled={loading||busy||!data?.students.some(s=>s.accountAvailable)} onChange={()=>setSelected(previous=>{const next={...previous};data?.students.filter(s=>s.accountAvailable).forEach(s=>{if(allSelected)delete next[s.userId];else if(Object.keys(next).length<50)next[s.userId]=`${s.lastName} ${s.firstName}`});return next})}/></th><th scope="col">Студент</th><th scope="col">Группа</th><th scope="col">Вариант</th><th scope="col">Lite</th></tr></thead><tbody>
        {data?.students.map(s=><tr key={s.userId}><td><input type="checkbox" aria-label={`Выбрать: ${s.lastName} ${s.firstName}`} disabled={busy||!s.accountAvailable||count>=50&&!selected[s.userId]} checked={Boolean(selected[s.userId])} onChange={()=>toggle(s)}/></td><th scope="row">{s.lastName} {s.firstName}</th><td>{s.group||'—'}</td><td>{s.variantNumber??'—'}</td><td>{!s.accountAvailable?'Аккаунт недоступен':s.liteUntil?<span className="teacher-students-active">До {new Date(s.liteUntil).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}</span>:'Не назначен'}</td></tr>)}
        {!data?.students.length&&<tr><td colSpan={5}>{loading?'Загружаем студентов…':q||group?'По этим фильтрам студентов нет.':'Пока ни один студент не выбрал вас преподавателем.'}</td></tr>}
      </tbody></table></div>}
      {data&&(page>0||data.hasMore)&&<nav className="teacher-students-pagination" aria-label="Страницы студентов"><button className="monitor-export" disabled={page===0||busy} onClick={()=>updateParams({page:String(page-1)})}>Назад</button><span>Страница {page+1}</span><button className="monitor-export" disabled={!data.hasMore||busy} onClick={()=>updateParams({page:String(page+1)})}>Далее</button></nav>}
    </section>
  </div></main>
}
