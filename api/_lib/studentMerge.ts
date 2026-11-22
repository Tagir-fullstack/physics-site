import { createHash } from 'node:crypto'
import type { VercelRequest,VercelResponse } from '@vercel/node'
import { databaseSql as sql } from './db.js'
import { isAdmin, assertStudentMergeAccount, type ClerkUser } from './auth.js'
import { sameOrigin } from './studentProfile.js'

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export type MergeRow={id:string;last_name:string;first_name:string;student_group:string;variant_number:number;clerk_id:string|null;merged_into:string|null;updated_at:string|Date;protected:boolean}
const clean=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ru')
export function studentMergePlan(rows:MergeRow[],primaryId:string,ids:string[]){
  const selected=ids.map(id=>rows.find(r=>r.id===id))
  if(selected.some(r=>!r||r.merged_into))throw Error('STALE')
  const primary=selected.find(r=>r!.id===primaryId)!
  if(!primary)throw Error('STALE')
  if(new Set(selected.map(r=>clean(r!.student_group).replace(/^в(?=\d{3}$)/u,'b'))).size!==1)throw Error('GROUP')
  if(rows.some(r=>r.protected))throw Error('PROTECTED')
  const snapshot=rows.map(r=>({id:r.id,stamp:r.updated_at instanceof Date?r.updated_at.toISOString():r.updated_at,clerk_id:r.clerk_id,merged_into:r.merged_into})).sort((a,b)=>a.id.localeCompare(b.id))
  const version=createHash('sha256').update(JSON.stringify({primaryId,ids:[...ids].sort(),snapshot})).digest('hex')
  return{primaryId,ids,version,snapshot,profiles:selected.map(r=>({id:r!.id,lastName:r!.last_name,firstName:r!.first_name,group:r!.student_group,variantNumber:r!.variant_number,accountLinked:!!r!.clerk_id})),primaryNumber:primary.variant_number,accounts:new Set(rows.map(r=>r.clerk_id).filter(Boolean)).size}
}
export function createStudentMergeStore(database=sql){
  return{
    async candidates(query:string){
      const rows=await database`select s.id,s.last_name,s.first_name,s.student_group,s.variant_number,s.clerk_id is not null as account_linked from student_profiles s where s.merged_into is null
        and ((${!!query} and strpos(lower(s.last_name||' '||s.first_name||' '||s.student_group||' '||s.variant_number::text),lower(${query}))>0)
          or (${!query} and exists(select 1 from student_profiles d where d.id<>s.id and d.merged_into is null and lower(trim(d.last_name))=lower(trim(s.last_name)) and lower(trim(d.first_name))=lower(trim(s.first_name)) and d.student_group=s.student_group)))
        order by lower(s.last_name),lower(s.first_name),s.variant_number limit 100`
      return rows.map(r=>({id:r.id,lastName:r.last_name,firstName:r.first_name,group:r.student_group,variantNumber:r.variant_number,accountLinked:r.account_linked}))
    },
    async family(ids:string[]){
      const values=JSON.stringify(ids)
      return await database`select s.id,s.last_name,s.first_name,s.student_group,s.variant_number,s.clerk_id,s.merged_into,s.updated_at::text as updated_at,
        (exists(select 1 from education_profiles e where e.user_id=s.clerk_id and e.role='teacher') or exists(select 1 from users u where u.clerk_id=s.clerk_id and u.role in ('teacher','admin'))) as protected
        from student_profiles s where s.id in(select value::uuid from jsonb_array_elements_text(${values}::jsonb)) or s.merged_into in(select value::uuid from jsonb_array_elements_text(${values}::jsonb)) order by s.id` as MergeRow[]
    },
    async apply(plan:ReturnType<typeof studentMergePlan>){
      const ids=JSON.stringify(plan.ids),secondary=JSON.stringify(plan.ids.filter(id=>id!==plan.primaryId)),snapshot=JSON.stringify(plan.snapshot)
      await database.transaction([
        database`select pg_advisory_xact_lock(hashtextextended('physez-student-merge',0))`,
        database`select id from student_profiles where id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) or merged_into in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) order by id for update`,
        database`select 1/(case when
          (select count(*) from student_profiles where id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) and merged_into is null)=${plan.ids.length}
          and (select count(*) from student_profiles where id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) or merged_into in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)))=${plan.snapshot.length}
          and not exists(select 1 from jsonb_to_recordset(${snapshot}::jsonb) as e(id uuid,stamp text,clerk_id text,merged_into uuid) left join student_profiles s on s.id=e.id where s.id is null or s.updated_at<>e.stamp::timestamptz or s.clerk_id is distinct from e.clerk_id or s.merged_into is distinct from e.merged_into)
          and not exists(select 1 from student_profiles s left join education_profiles e on e.user_id=s.clerk_id left join users u on u.clerk_id=s.clerk_id where (s.id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) or s.merged_into in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb))) and (e.role='teacher' or u.role in ('teacher','admin')))
          then 1 else 0 end) as merge_guard`,
        // Preserve all source records, Google IDs, private codes, work snapshots and scores.
        database`update student_profiles set merged_into=${plan.primaryId}::uuid,identity_key='merged-'||replace(id::text,'-',''),updated_at=now() where id in(select value::uuid from jsonb_array_elements_text(${secondary}::jsonb)) or merged_into in(select value::uuid from jsonb_array_elements_text(${secondary}::jsonb))`,
        database`update student_profiles set updated_at=now() where id=${plan.primaryId}::uuid`,
      ])
    },
  }
}
const defaults={store:createStudentMergeStore(),checkAccount:assertStudentMergeAccount}
export function createStudentMergeHandler(deps=defaults){
  return async(req:VercelRequest,res:VercelResponse,account:ClerkUser|null,body:Record<string,unknown>={})=>{
    if(!isAdmin(account)||!req.headers.authorization?.startsWith('Bearer '))return res.status(403).json({error:'Объединять профили может только администратор.'})
    if(req.method!=='GET'&&!sameOrigin(req))return res.status(403).json({error:'Запрос с другого сайта запрещён.'})
    try{
      if(req.method==='GET'){
        const query=typeof req.query.q==='string'?req.query.q.normalize('NFKC').trim().slice(0,120):''
        return res.status(200).json({students:await deps.store.candidates(query)})
      }
      if(req.method!=='POST'||!['previewStudentMerge','mergeStudentProfiles'].includes(String(body.action)))return res.status(400).json({error:'Неизвестное действие.'})
      const ids=Array.isArray(body.ids)?[...new Set(body.ids)]:[]
      if(ids.length<2||ids.length>20||ids.some(id=>typeof id!=='string'||!uuid.test(id))||typeof body.primaryId!=='string'||!ids.includes(body.primaryId))return res.status(400).json({error:'Выберите от 2 до 20 профилей и основной вариант.'})
      const rows=await deps.store.family(ids as string[])
      for(const id of new Set(rows.map(r=>r.clerk_id).filter((id):id is string=>!!id))){if(id===account!.userId||isAdmin({userId:id,email:'',isPremium:false}))throw Error('PROTECTED');await deps.checkAccount(id)}
      const plan=studentMergePlan(rows,body.primaryId,ids as string[])
      const {snapshot,...preview}=plan
      void snapshot
      if(body.action==='previewStudentMerge')return res.status(200).json({plan:preview})
      if(body.sameStudent!==true||body.confirmation!==`ОБЪЕДИНИТЬ ${plan.primaryNumber}`)return res.status(400).json({error:'Подтвердите, что это один студент, и введите номер основного варианта.'})
      if(body.version!==plan.version)throw Error('STALE')
      await deps.store.apply(plan)
      return res.status(200).json({primaryId:plan.primaryId,variantNumber:plan.primaryNumber,mergedIds:plan.ids.filter(id=>id!==plan.primaryId)})
    }catch(error){
      const code=(error as {code?:string}).code,message=(error as Error).message
      if(message==='GROUP')return res.status(400).json({error:'Выберите профили одной группы.'})
      if(message==='PROTECTED')return res.status(403).json({error:'Профили преподавателей, администраторов и свой аккаунт объединять здесь нельзя.'})
      if(message==='STALE'||code==='22012'||code==='23505')return res.status(409).json({error:'Данные изменились. Обновите список и заново проверьте объединение.'})
      return res.status(503).json({error:'Не удалось объединить профили. Данные сохранены; повторите позже.'})
    }
  }
}
export const studentMerge=createStudentMergeHandler()
