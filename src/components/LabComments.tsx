import {labCommentInputError} from '../lib/labCommentInput'
import {useCallback,useEffect,useRef,useState} from 'react'
const endpoint='/api/student-profile?lab=capacitance'
type Comment={id:string;authorName:string;content:string;createdAt:string;authorId?:string|null}
type Discussion={comments:Comment[];hasMore:boolean;state:{warnings:number;blocked:boolean};moderation:Array<{userId:string;authorName:string;warnings:number;blocked:boolean}>}
export default function LabComments({authFetch,admin}:{authFetch:(input:string,init:RequestInit)=>Promise<Response>;admin:boolean}){
 const [data,setData]=useState<Discussion|null>(null),[content,setContent]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const warned=useRef(false)
 const pending=useRef<{content:string;id:string}|null>(null)
 const load=useCallback(async()=>{
  const r=await authFetch(endpoint+'&view=comments',{method:'GET'});const d=await r.json();if(!r.ok)throw Error(d.error||'Не удалось загрузить комментарии.');return d as Discussion
 },[authFetch])
 useEffect(()=>{let live=true;void load().then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[load])
 const post=async()=>{
  if(busy||data?.state.blocked||!content.trim())return
  const text=content.trim()
  const formatError=labCommentInputError(text)
  if(formatError){setError(formatError);return}
  if(pending.current?.content!==text)pending.current={content:text,id:crypto.randomUUID()}
  setBusy(true);setError('')
  try{
   const r=await authFetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'comment',id:pending.current.id,content:text})});const d=await r.json()
   if(!r.ok){if(typeof d.warnings==='number')setData(old=>old?{...old,state:{warnings:d.warnings,blocked:d.blocked===true}}:old);pending.current=null;throw Error(d.error||'Не удалось отправить комментарий.')}
   pending.current=null;setContent('');setData(await load())
  }catch(e){setError(e instanceof Error?e.message:'Не удалось отправить комментарий.')}finally{setBusy(false)}
 }
 const moderate=async(body:Record<string,unknown>)=>{
  if(busy)return
  if(!window.confirm(body.action==='deleteComment'?'Удалить комментарий?':body.blocked?'Заблокировать комментирование?':'Снять блокировку и сбросить предупреждения?'))return
  setBusy(true);setError('')
  try{const r=await authFetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'Не удалось выполнить действие.');setData(await load())}catch(e){setError(e instanceof Error?e.message:'Ошибка модерации.')}finally{setBusy(false)}
 }
 const more=async()=>{if(!data?.comments.length||busy)return;setBusy(true);try{const r=await authFetch(endpoint+'&view=comments&before='+encodeURIComponent(data.comments[data.comments.length-1].createdAt),{method:'GET'});const d=await r.json();if(!r.ok)throw Error(d.error);setData(old=>old?{...d,comments:[...old.comments,...d.comments.filter((c:Comment)=>!old.comments.some(x=>x.id===c.id))]}:d)}catch(e){setError(e instanceof Error?e.message:'Ошибка загрузки.')}finally{setBusy(false)}}
 return <section className="cd-panel cap-comments" aria-label="Обсуждение лабораторной"><div className="cap-comments-heading"><h2>Комментарии{data?` · ${data.comments.length}${data.hasMore?'+':''}`:''}</h2><button disabled={busy} onClick={()=>{setError('');void load().then(setData).catch(e=>setError(e.message))}}>Обновить</button></div>{error&&<p className="cap-comment-error" role="alert">{error}</p>}{data?.state.blocked?<p role="status">Комментирование заблокировано. Обратитесь к администратору.</p>:data&&<form onSubmit={e=>{e.preventDefault();void post()}}><label className="cap-compose-label" htmlFor="cap-comment-text">Оставьте комментарий</label><textarea id="cap-comment-text" value={content} maxLength={1500} minLength={2} required disabled={busy} onChange={e=>{setContent(e.target.value);setError('')}} onFocus={()=>{if(warned.current)return;warned.current=true;window.alert('За нецензурные слова сайт выдаёт предупреждение. После третьего предупреждения комментирование будет заблокировано. Ошибки формата не считаются предупреждениями.')}} placeholder="Напишите комментарий…" rows={1}/><div className="cap-comments-heading"><small className="cd-muted">{content.length}/1500{data.state.warnings>0?` · Предупреждений: ${data.state.warnings}/3`:''}</small><button className="cd-primary" disabled={busy||content.trim().length<2}>Отправить</button></div></form>}{!data&&!error&&<p role="status">Загружаем комментарии…</p>}{data?.comments.map(c=><article key={c.id} className="cap-comment"><div className="cap-comments-heading"><span className="cap-comment-author"><span className="cap-comment-avatar" aria-hidden="true">{c.authorName.slice(0,1)}</span><b>{c.authorName}</b></span><time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})}</time></div><p>{c.content}</p>{admin&&<div className="cd-actions"><button disabled={busy} onClick={()=>void moderate({action:'deleteComment',id:c.id})}>Удалить</button>{c.authorId&&<button disabled={busy} onClick={()=>void moderate({action:'blockComments',userId:c.authorId,blocked:true})}>Запретить комментарии</button>}</div>}</article>)}{data&&!data.comments.length&&<p className="cd-muted">Пока нет комментариев.</p>}{data?.hasMore&&<button disabled={busy} onClick={()=>void more()}>Показать ещё</button>}{admin&&!!data?.moderation.length&&<details><summary>Предупреждения и блокировки · {data.moderation.length}</summary>{data.moderation.map(m=><div className="cap-comments-heading cap-comment" key={m.userId}><span>{m.authorName} · {m.warnings}/3{m.blocked?' · заблокирован':''}</span><button disabled={busy} onClick={()=>void moderate({action:'blockComments',userId:m.userId,blocked:!m.blocked})}>{m.blocked?'Разблокировать':'Заблокировать'}</button></div>)}</details>}</section>
}
