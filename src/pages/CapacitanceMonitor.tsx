import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useApiClient } from '../lib/apiClient'
import { studentRequest, type StudentProfile } from '../lib/studentProfile'
import { useLabMonitorFilters } from '../lib/useLabMonitorFilters'
import { filterLabStudents, labMonitorGroups } from '../lib/labMonitor'
import { LabMonitorHeader, LabMonitorToolbar } from '../components/LabMonitorLayout'
import MonitorActionIcon from '../components/MonitorActionIcon'
import DeleteStudentButton from '../components/DeleteStudentButton'
import CapacitanceReport, { capFormat, type CapSubmission } from '../components/CapacitanceReport'
import { CAP_LABELS, CAP_MODES, capValue, type CapVariant } from '../lib/capacitance'
import '../styles/atwood.css'
import '../styles/assessment-monitor.css'
import '../styles/clement-desormes.css'
import '../styles/capacitance.css'
type Student = StudentProfile & { status?: string }
type Detail = { student: StudentProfile; variant: CapVariant; history: CapSubmission[] }
const endpoint='/api/student-profile?lab=capacitance'
function Review({ submission:s, onReview }: { submission:CapSubmission; onReview:(status:string,comment:string)=>Promise<void> }) {
  const [comment,setComment]=useState(s.comment),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const review=async(status:string)=>{setBusy(true);setError('');try{await onReview(status,comment)}catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить проверку.')}finally{setBusy(false)}}
  return <section className="cd-panel"><h2>Решение преподавателя</h2><label>Комментарий<textarea value={comment} maxLength={5000} onChange={e=>setComment(e.target.value)}/></label><div className="cd-actions"><button className="cd-primary" disabled={busy} onClick={()=>void review('accepted')}>Принять</button><button disabled={busy||comment.trim().length<3} onClick={()=>void review('revision')}>На доработку</button></div>{error&&<p role="alert">{error}</p>}</section>
}
export default function CapacitanceMonitor() {
  const {user,isLoading}=useAuth(),{authFetch}=useApiClient(),{filters,setFilters}=useLabMonitorFilters()
  const [result,setResult]=useState<{account:string;students:Student[];canManage:boolean}|null>(null)
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0)
  const [detail,setDetail]=useState<{account:string;value:Detail}|null>(null),[opening,setOpening]=useState(false)
  const [recovery,setRecovery]=useState<{account:string;url:string;name:string}|null>(null),[issuing,setIssuing]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null),currentAccount=useRef(user?.id),request=useRef<AbortController|null>(null)
  currentAccount.current=user?.id
  const current=result?.account===user?.id?result:null,students=current?.students||[]
  const selected=detail && detail.account===user?.id?detail.value:null
  useEffect(()=>{if(isLoading||!user)return;const controller=new AbortController();const id=user.id
    void(async()=>{try{const all:Student[]=[];let page=0,more=true,canManage=false;while(more){const r=await studentRequest<{students:Student[];hasMore:boolean;canManage:boolean}>(`${endpoint}&view=list&page=${page++}`,undefined,(p,i)=>authFetch(p,{...i,signal:controller.signal}));all.push(...r.students);more=r.hasMore;canManage=r.canManage;if(controller.signal.aborted)return}setResult({account:id,students:all,canManage});setError('')}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Не удалось загрузить студентов.')}finally{if(!controller.signal.aborted)setLoading(false)}})()
    return()=>{controller.abort();request.current?.abort()}
  },[authFetch,isLoading,user,retry])
  useEffect(()=>{const node=dialog.current;if(!selected||!node)return;node.showModal();return()=>node.close()},[selected])
  const open=async(id:string)=>{request.current?.abort();const controller=new AbortController();request.current=controller;const account=user?.id;setOpening(true);setError('');setDetail(null);try{const value=await studentRequest<Detail>(`${endpoint}&view=detail&id=${id}`,undefined,(p,i)=>authFetch(p,{...i,signal:controller.signal}));if(!controller.signal.aborted&&account)setDetail({account,value})}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Не удалось открыть работу.')}finally{if(!controller.signal.aborted)setOpening(false)}}
  const recover=async(s:StudentProfile)=>{const account=user?.id;setIssuing(true);setRecovery(null);try{const r=await studentRequest<{path:string}>('/api/student-profile',{action:'issueRecovery',studentId:s.id},authFetch);if(account&&currentAccount.current===account){const url=new URL(r.path,location.origin);url.searchParams.set('from','capacitance');setRecovery({account,url:url.href,name:`${s.lastName} ${s.firstName}`})}}catch(e){if(currentAccount.current===account)setError(e instanceof Error?e.message:'Не удалось восстановить доступ.')}finally{setIssuing(false)}}
  const visible=filterLabStudents(students,filters)
  return <main className="monitor-page monitor-page--narrow monitor-page--variants"><div className="monitor-container"><LabMonitorHeader number={7} title="Определение ёмкости конденсатора" description="Индивидуальные установки, отчёты и проверка расчётов." loading={loading} onRefresh={()=>{setLoading(true);setError('');setDetail(null);setRecovery(null);setRetry(n=>n+1)}}/>
    {!isLoading&&!user&&<p>Войдите в аккаунт преподавателя.</p>}{error&&<p className="monitor-error" role="alert">{error}</p>}
    {recovery?.account===user?.id&&recovery&&<section className="monitor-panel"><h2>Восстановление: {recovery.name}</h2><p>Передайте ссылку только этому студенту. Она действует 24 часа и используется один раз.</p><input aria-label="Личная ссылка восстановления" readOnly value={recovery.url} onFocus={e=>e.target.select()}/><button className="monitor-export" onClick={()=>setRecovery(null)}>Закрыть</button></section>}
    <section className="monitor-panel"><LabMonitorToolbar filters={filters} onChange={setFilters} groups={labMonitorGroups(students)} visible={visible.length} total={students.length} loading={loading}/><div className="monitor-table-scroll"><table className="monitor-table"><thead><tr><th>Студент</th><th>Группа</th><th>Вариант</th><th>Действия</th></tr></thead><tbody>{visible.map(s=><tr key={s.id}><td>{s.lastName} {s.firstName}{s.status&&<small className="cap-monitor-status">{s.status==='accepted'?'Принято':s.status==='revision'?'На доработку':'Отчёт отправлен'}</small>}</td><td>{s.group}</td><td>{s.variantNumber}</td><td><div className="ob-variant-actions monitor-icon-actions"><button className="monitor-row-open monitor-icon-action" aria-label={`Открыть вариант и отчёты: ${s.lastName} ${s.firstName}`} title="Вариант и отчёты" onClick={()=>void open(s.id)}><MonitorActionIcon action="preview"/></button>{current?.canManage&&<><button className="monitor-row-open monitor-icon-action" disabled={issuing} aria-label="Восстановить доступ" title="Восстановить доступ" onClick={()=>void recover(s)}><MonitorActionIcon action="recovery"/></button><DeleteStudentButton iconOnly student={s} onDeleted={id=>{setDetail(null);setRecovery(null);setResult(r=>r?{...r,students:r.students.filter(s=>s.id!==id)}:r)}}/></>}</div></td></tr>)}{!visible.length&&<tr><td colSpan={4}>{loading?'Загружаем…':'Студенты не найдены.'}</td></tr>}</tbody></table></div></section>
    {opening&&<p role="status">Открываем отчёты…</p>}
    {selected&&<dialog ref={dialog} className="cd-expected-dialog cap-monitor-dialog" aria-label="Вариант и отчёты студента" onCancel={()=>setDetail(null)}><header><h2>{selected.student.lastName} {selected.student.firstName} · №{selected.student.variantNumber}</h2><button className="monitor-export" onClick={()=>setDetail(null)}>Закрыть</button></header><div className="cd-page cap-page cap-monitor-report"><section className="cd-panel"><h2>Параметры установки</h2><p>k = {capFormat(selected.variant.k)} мкФ</p><div className="cd-table-scroll"><table className="cd-table cap-table"><thead><tr><th>Подключение</th><th>C, мкФ</th><th>Uинт при 1 В</th></tr></thead><tbody>{CAP_MODES.map(m=><tr key={m}><th>{CAP_LABELS[m]}</th><td>{capFormat(capValue(selected.variant,m))}</td><td>{capFormat(capValue(selected.variant,m)/selected.variant.k)}</td></tr>)}</tbody></table></div><p className="cd-muted">Эталон без приборного разброса. В измерениях V₂ учитываются ±0,002 В и округление до 0,001 В. Исторические отчёты сохраняют исходные параметры своего варианта.</p></section>
      {!selected.history.length&&<p>Студент ещё не отправил отчёт.</p>}{selected.history.map((s,i)=><details key={s.id} open={i===0}><summary>{new Date(s.createdAt).toLocaleString('ru-RU')} · {s.grade.correct}/{s.grade.total} · {s.status==='accepted'?'Принято':s.status==='revision'?'На доработку':'Отправлено'}</summary>{s.comment&&<p>{s.comment}</p>}<CapacitanceReport book={s.notebook} reference={s.variant.reference} analysis grade={s.grade}/><Review key={`${s.id}:${s.reviewVersion}`} submission={s} onReview={async(status,comment)=>{await studentRequest(endpoint,{action:'review',id:s.id,reviewVersion:s.reviewVersion,status,comment},authFetch);await open(selected.student.id);setRetry(n=>n+1)}}/></details>)}</div></dialog>}
  </div></main>
}
