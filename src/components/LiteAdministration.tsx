import {useState,type FormEvent} from 'react'
import {useApiClient} from '../lib/apiClient'
export default function LiteAdministration(){
 const {authFetch}=useApiClient()
 const [target,setTarget]=useState(''),[until,setUntil]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const run=async(action:'inspect'|'grant'|'revoke')=>{
  if(busy)return
  if(action==='revoke'&&!window.confirm('Отозвать Lite у указанного аккаунта? PRO останется без изменений.'))return
  setBusy(true);setMessage('')
  try{
   const r=await authFetch('/api/account?lite=access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,target:target.trim(),until:until?new Date(until).toISOString():null})})
   const d=await r.json();if(!r.ok)throw Error(d.error||'Не удалось изменить доступ.')
   if(action!=='inspect')window.dispatchEvent(new Event('billing-access-changed'))
   setMessage(`${d.name} · ${d.liteUntil?`Lite до ${new Date(d.liteUntil).toLocaleString('ru-RU')}`:'Lite не назначен'}`)
  }catch(e){setMessage(e instanceof Error?e.message:'Не удалось изменить доступ.')}finally{setBusy(false)}
 }
 return <details className="account-admin-panel"><summary><span><b>Студенческий Lite · лабораторная №7</b><small>Выдать доступ на срок или отозвать</small></span><i>+</i></summary><form className="account-admin-form" onSubmit={(e:FormEvent)=>{e.preventDefault();void run('grant')}}><div className="account-admin-fields"><label><span>Email или Clerk User ID</span><input required value={target} maxLength={254} onChange={e=>setTarget(e.target.value)} autoComplete="off" disabled={busy}/></label><label><span>Доступ до</span><input type="datetime-local" required value={until} onChange={e=>setUntil(e.target.value)} disabled={busy}/></label></div><div className="cd-actions"><button type="submit" className="account-btn account-btn-primary" disabled={busy}>Выдать Lite</button><button type="button" className="account-btn account-btn-secondary" disabled={busy||!target.trim()} onClick={()=>void run('inspect')}>Проверить</button><button type="button" className="account-btn account-btn-secondary" disabled={busy||!target.trim()} onClick={()=>void run('revoke')}>Отозвать Lite</button></div>{message&&<p role="status" className="account-access-message">{message}</p>}</form></details>
}
