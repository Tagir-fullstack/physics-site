import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClerkClient } from '@clerk/backend'
import { metric } from '@vercel/functions'
import { getClerkUser, hasPremiumAccess } from './auth.js'
import { canTeach } from './education.js'
import { educationOwner } from './educationOwner.js'
import { databaseSql as sql } from './db.js'
import { activeLiteUntil, validLiteGrant } from '../../src/lib/lite.js'
import { readLimitedJson, RequestBodyError, sameRequestOrigin } from './requestSecurity.js'
import { updateLiteAccount } from './liteAdministration.js'
import type { TeacherStudent } from '../../src/lib/teacherStudents.js'

type Student = Omit<TeacherStudent, 'liteUntil' | 'accountAvailable'>
const defaults = {
  account: getClerkUser, owner: educationOwner, canTeach,
  async list(teacherId: string, q: string, group: string, page: number) {
    const [students, totals, groups] = await Promise.all([
      sql`select ep.user_id as "userId",ep.last_name as "lastName",ep.first_name as "firstName",coalesce(ep.group_name,'') as "group",canonical.variant_number as "variantNumber"
        from education_profiles ep
        left join student_profiles sp on sp.clerk_id=ep.user_id
        left join student_profiles canonical on canonical.id=coalesce(sp.merged_into,sp.id)
        where ep.teacher_user_id=${teacherId} and ep.role='student' and ep.merged_into_user_id is null
        and (${!q} or strpos(lower(ep.last_name||' '||ep.first_name||' '||coalesce(ep.group_name,'')),lower(${q}))>0)
        and (${!group} or ep.group_name=${group})
        order by lower(ep.last_name),lower(ep.first_name),ep.user_id limit 51 offset ${page*50}`,
      sql`select count(*) as total from education_profiles ep where ep.teacher_user_id=${teacherId} and ep.role='student' and ep.merged_into_user_id is null
        and (${!q} or strpos(lower(ep.last_name||' '||ep.first_name||' '||coalesce(ep.group_name,'')),lower(${q}))>0)
        and (${!group} or ep.group_name=${group})`,
      sql`select distinct group_name as "group" from education_profiles where teacher_user_id=${teacherId} and role='student' and merged_into_user_id is null and coalesce(group_name,'')<>'' order by group_name`,
    ])
    return { students: students.slice(0,50) as Student[], total: Number(totals[0]?.total ?? 0), groups: groups.map(r=>String(r.group)), hasMore: students.length>50 }
  },
  async owns(teacherId: string, userId: string) {
    const rows=await sql`select user_id from education_profiles where user_id=${userId} and teacher_user_id=${teacherId} and role='student' and merged_into_user_id is null`
    return rows.length===1
  },
  async access(ids: string[]) {
    if(!ids.length)return new Map<string,string|null>()
    const secret=process.env.CLERK_SECRET_KEY||''
    if(!secret || process.env.VERCEL_ENV==='production'&&!secret.startsWith('sk_live_'))throw Error('Clerk unavailable')
    const users=await createClerkClient({secretKey:secret}).users.getUserList({userId:ids,limit:50})
    return new Map(users.data.map(u=>[u.id,activeLiteUntil(u.privateMetadata.capacitanceLiteUntil)]))
  },
  update: updateLiteAccount,
}
export const teacherStudentsStore = { list: defaults.list, owns: defaults.owns }

export function createTeacherStudentsHandler(deps: typeof defaults = defaults) {
  return async(req: VercelRequest,res: VercelResponse)=>{
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Authorization, Cookie, X-Physez-Preview')
    const started=Date.now()
    try {
      if(req.method!=='GET'&&req.method!=='POST')return res.status(405).json({error:'Method not allowed'})
      const actor=await deps.account(req)
      if(!actor)return res.status(401).json({error:'Войдите в аккаунт преподавателя.'})
      if(!hasPremiumAccess(actor))return res.status(403).json({error:'Список студентов и назначение Lite доступны преподавателю с PRO.'})
      if(!await deps.canTeach(actor))return res.status(403).json({error:'Дождитесь подтверждения преподавателя.'})
      const owner=await deps.owner(actor)
      if(req.method==='GET'){
        const page=Number(req.query.page??0),q=typeof req.query.q==='string'?req.query.q.trim():'',group=typeof req.query.group==='string'?req.query.group:''
        if(!Number.isSafeInteger(page)||page<0||page>10000||q.length>120||group.length>60)return res.status(400).json({error:'Проверьте фильтры и номер страницы.'})
        const result=await deps.list(owner.userId,q,group,page)
        const access=await deps.access(result.students.map(s=>s.userId))
        metric('teacher_students.list',1)
        return res.status(200).json({...result,students:result.students.map(s=>({...s,liteUntil:access.get(s.userId)??null,accountAvailable:access.has(s.userId)}))})
      }
      if(!req.headers.authorization?.startsWith('Bearer ')||!sameRequestOrigin(req))return res.status(403).json({error:'Нужна подтверждённая сессия этого сайта.'})
      const body=await readLimitedJson(req,16384)
      if(!['grant','revoke'].includes(String(body.action))||!Array.isArray(body.userIds)||body.userIds.length<1||body.userIds.length>50||body.userIds.some(id=>typeof id!=='string'||!/^user_[A-Za-z0-9]+$/.test(id))||new Set(body.userIds).size!==body.userIds.length)return res.status(400).json({error:'Выберите от 1 до 50 студентов и действие.'})
      const until=body.action==='grant'?validLiteGrant(body.until):null
      if(body.action==='grant'&&!until)return res.status(400).json({error:'Укажите будущую дату окончания Lite.'})
      // Check the whole selection first, then recheck each binding immediately before writing.
      for(const id of body.userIds as string[])if(!await deps.owns(owner.userId,id))return res.status(403).json({error:'В списке есть студент, который не выбрал вас преподавателем. Обновите страницу.'})
      const results:Array<{userId:string;ok:boolean;liteUntil?:string|null;error?:string}>=[]
      for(const id of body.userIds as string[]){
        try{
          if(!await deps.owns(owner.userId,id)){results.push({userId:id,ok:false,error:'Студент сменил преподавателя. Обновите список.'});continue}
          const updated=await deps.update(id,until,false,actor.userId)
          results.push(updated?{userId:id,ok:true,liteUntil:updated.liteUntil}:{userId:id,ok:false,error:'Аккаунт недоступен.'})
        }catch{results.push({userId:id,ok:false,error:'Не удалось изменить доступ. Повторите позже.'})}
      }
      metric('teacher_students.lite',results.filter(r=>r.ok).length,{action:String(body.action)})
      return res.status(200).json({results})
    }catch(e){return res.status(e instanceof RequestBodyError?e.status:503).json({error:e instanceof RequestBodyError?'Неверный или слишком большой запрос.':'Не удалось загрузить студентов или обновить Lite. Повторите позже.'})}
    finally{metric('teacher_students.duration_ms',Date.now()-started)}
  }
}
export const handleTeacherStudents=createTeacherStudentsHandler()
