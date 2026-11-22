import { useEffect,useRef,useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useApiClient } from '../lib/apiClient'
import { studentRequest,type StudentProfile } from '../lib/studentProfile'

type Plan={primaryId:string;ids:string[];version:string;profiles:StudentProfile[];primaryNumber:number;accounts:number}
/** Administrative identity repair. Similar names are suggestions, never an automatic ownership claim. */
export default function StudentProfileMerge({onMerged}:{onMerged:()=>void}){
  const {user,isLoading}=useAuth(),{authFetch}=useApiClient()
  const [access,setAccess]=useState<string|null>(null),[open,setOpen]=useState(false),[query,setQuery]=useState(''),[revision,setRevision]=useState(0)
  const [result,setResult]=useState<{key:string;students:StudentProfile[];error?:string}|null>(null)
  const [ids,setIds]=useState<string[]>([]),[primaryId,setPrimaryId]=useState(''),[plan,setPlan]=useState<Plan|null>(null),[confirmation,setConfirmation]=useState(''),[sameStudent,setSameStudent]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const dialog=useRef<HTMLDialogElement>(null),pending=useRef(false),accountRef=useRef(user?.id),search=useRef<HTMLInputElement>(null)
  const allowed=!!user&&access===user.id,key=JSON.stringify([user?.id,query,revision])
  useEffect(()=>{accountRef.current=user?.id},[user?.id])
  useEffect(()=>{
    if(isLoading||!user)return
    const controller=new AbortController()
    void studentRequest<{userId:string;role:string}>('/api/account',undefined,(path,init)=>authFetch(path,{...init,signal:controller.signal})).then(r=>{if(!controller.signal.aborted)setAccess(r.userId===user.id&&['owner','admin'].includes(r.role)?user.id:null)}).catch(()=>{})
    return()=>controller.abort()
  },[authFetch,isLoading,user])
  useEffect(()=>{
    const node=dialog.current
    if(!open||!allowed||!node)return
    node.showModal();search.current?.focus()
    return()=>node.close()
  },[open,allowed])
  useEffect(()=>{
    if(!open||!allowed)return
    const controller=new AbortController(),timer=setTimeout(()=>{
      void studentRequest<{students:StudentProfile[]}>(`/api/student-profile?view=mergeCandidates&q=${encodeURIComponent(query)}`,undefined,(path,init)=>authFetch(path,{...init,signal:controller.signal})).then(r=>{if(!controller.signal.aborted)setResult({key,students:r.students})}).catch(e=>{if(!controller.signal.aborted)setResult({key,students:[],error:e instanceof Error?e.message:'Не удалось загрузить профили.'})})
    },query?300:0)
    return()=>{clearTimeout(timer);controller.abort()}
  },[authFetch,allowed,open,query,key])
  const resetPlan=()=>{setPlan(null);setConfirmation('');setSameStudent(false);setError('')}
  const submit=async(apply:boolean)=>{
    if(pending.current)return
    pending.current=true;setBusy(true);setError('')
    const account=user?.id
    try{
      if(apply&&plan){
        const r=await studentRequest<{variantNumber:number}>('/api/student-profile',{action:'mergeStudentProfiles',ids:plan.ids,primaryId:plan.primaryId,version:plan.version,confirmation,sameStudent},authFetch)
        if(accountRef.current===account){setOpen(false);setNotice(`Профили объединены · №${r.variantNumber}`);setRevision(n=>n+1);onMerged()}
      }else{
        const r=await studentRequest<{plan:Plan}>('/api/student-profile',{action:'previewStudentMerge',ids,primaryId},authFetch)
        if(accountRef.current===account)setPlan(r.plan)
      }
    }catch(e){if(accountRef.current===account)setError(e instanceof Error?e.message:'Не удалось объединить профили.')}
    finally{pending.current=false;setBusy(false)}
  }
  if(!allowed)return null
  const current=result?.key===key?result:null
  return <><button type="button" className="monitor-export" onClick={()=>{setIds([]);setPrimaryId('');resetPlan();setOpen(true)}}>Объединить профили</button>{notice&&<span role="status" className="student-merge-notice">{notice}</span>}
    {open&&<dialog ref={dialog} className="student-merge-dialog" aria-labelledby="student-merge-title" onCancel={e=>{if(pending.current)e.preventDefault();else setOpen(false)}}><header><h2 id="student-merge-title">Объединение профилей</h2><button type="button" className="monitor-export" disabled={busy} onClick={()=>setOpen(false)}>Закрыть</button></header>
      <p>Выберите записи одного студента и основной вариант. Аккаунты, коды и прежние работы сохранятся.</p>
      {!plan?<><label>Поиск<div className="lab-monitor-search-field"><input ref={search} type="search" value={query} placeholder="Фамилия, группа или вариант" disabled={busy} onChange={e=>{setQuery(e.target.value);setIds([]);setPrimaryId('');resetPlan()}}/>{query&&<button type="button" aria-label="Очистить поиск профилей" onClick={()=>{setQuery('');setIds([]);setPrimaryId('');resetPlan();search.current?.focus()}}>×</button>}</div></label>
        <p className="student-merge-hint">Без запроса показаны точные повторы. Ищите по фамилии, чтобы найти опечатки вроде «Жаханнн».</p>
        {!current?<p role="status">Загружаем…</p>:current.error?<p role="alert">{current.error}</p>:<div className="monitor-table-scroll"><table className="monitor-table"><thead><tr><th>Выбрать</th><th>Студент</th><th>Группа</th><th>Вариант</th><th>Основной</th></tr></thead><tbody>{current.students.map(s=><tr key={s.id}><td><input type="checkbox" aria-label={`Выбрать ${s.lastName} ${s.firstName}, вариант ${s.variantNumber}`} checked={ids.includes(s.id)} disabled={busy} onChange={e=>{const next=e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id);setIds(next);if(!next.includes(primaryId))setPrimaryId(next[0]??'');resetPlan()}}/></td><td>{s.lastName} {s.firstName}{s.accountLinked&&<small>Google / аккаунт</small>}</td><td>{s.group}</td><td>{s.variantNumber}</td><td><input type="radio" name="primary-profile" aria-label={`Основной вариант ${s.variantNumber}`} disabled={!ids.includes(s.id)||busy} checked={primaryId===s.id} onChange={()=>{setPrimaryId(s.id);resetPlan()}}/></td></tr>)}{!current.students.length&&<tr><td colSpan={5}>Совпадений нет. Попробуйте часть фамилии.</td></tr>}</tbody></table></div>}
        <button type="button" className="monitor-export" disabled={busy||ids.length<2||!primaryId} onClick={()=>void submit(false)}>{busy?'Проверяем…':'Проверить объединение'}</button>
      </>:<><ul>{plan.profiles.map(s=><li key={s.id}>{s.lastName} {s.firstName} · {s.group} · №{s.variantNumber}{s.id===plan.primaryId?' — основной':''}</li>)}</ul><p>Входов через аккаунт: {plan.accounts}. Основной вариант: №{plan.primaryNumber}. Новые работы будут использовать его.</p><label className="student-merge-check"><input type="checkbox" checked={sameStudent} disabled={busy} onChange={e=>setSameStudent(e.target.checked)}/>Подтверждаю: это один студент</label><label>Введите ОБЪЕДИНИТЬ {plan.primaryNumber}<input autoComplete="off" value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label><div className="monitor-header-actions"><button type="button" className="monitor-export" disabled={busy} onClick={resetPlan}>Назад</button><button type="button" className="monitor-export" disabled={busy||!sameStudent||confirmation!==`ОБЪЕДИНИТЬ ${plan.primaryNumber}`} onClick={()=>void submit(true)}>{busy?'Объединяем…':'Объединить'}</button></div></>}
      {error&&<p className="monitor-error" role="alert">{error}</p>}
    </dialog>}
  </>
}
