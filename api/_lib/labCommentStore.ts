import { createHash } from 'node:crypto'
import { databaseSql as sql } from './db.js'
export const labCommentStore={
 async list(userId:string,admin:boolean,before:string|null){
  const rows=await sql`select id,author_name as "authorName",content,created_at as "createdAt",case when ${admin} then user_id else null end as "authorId" from capacitance_comments where (${before}::timestamptz is null or created_at<${before}::timestamptz) order by created_at desc,id desc limit 51`
  const [state]=await sql`select warnings,blocked from capacitance_comment_moderation where user_id=${userId}`
  const moderation=admin?await sql`select user_id as "userId",author_name as "authorName",warnings,blocked from capacitance_comment_moderation where warnings>0 or blocked order by updated_at desc limit 100`:[]
  return {comments:rows.slice(0,50),hasMore:rows.length>50,state:state??{warnings:0,blocked:false},moderation}
 },
 async post(userId:string,name:string,id:string,content:string,rejected:boolean){
  const hash=createHash('sha256').update(content).digest('hex')
  // One lock per author serializes different submissions and network retries.
  const results=await sql.transaction([
   sql`insert into capacitance_comment_moderation(user_id,author_name) values(${userId},${name}) on conflict(user_id) do nothing`,
   sql`select user_id from capacitance_comment_moderation where user_id=${userId} for update`,
   sql`insert into capacitance_comment_attempts(user_id,request_id,content_hash,rejected) select ${userId},${id}::uuid,${hash},${rejected} from capacitance_comment_moderation s where s.user_id=${userId} and not s.blocked and (${rejected} or s.last_post_at is null or s.last_post_at<now()-interval '10 seconds') on conflict(user_id,request_id) do nothing`,
   sql`update capacitance_comment_moderation s set warnings=least(3,s.warnings+1),blocked=(s.warnings+1>=3),updated_at=now() from capacitance_comment_attempts a where a.user_id=s.user_id and a.user_id=${userId} and a.request_id=${id}::uuid and a.rejected and not a.processed and a.content_hash=${hash}`,
   sql`insert into capacitance_comments(id,user_id,author_name,content) select ${id}::uuid,${userId},${name},${content} from capacitance_comment_attempts a join capacitance_comment_moderation s on s.user_id=a.user_id where a.user_id=${userId} and a.request_id=${id}::uuid and not a.rejected and not a.processed and not s.blocked and a.content_hash=${hash} on conflict do nothing`,
   sql`update capacitance_comment_moderation s set last_post_at=now(),author_name=${name},updated_at=now() from capacitance_comment_attempts a where a.user_id=s.user_id and a.user_id=${userId} and a.request_id=${id}::uuid and not a.rejected and not a.processed and a.content_hash=${hash}`,
   sql`update capacitance_comment_attempts set processed=true where user_id=${userId} and request_id=${id}::uuid and content_hash=${hash}`,
   sql`select s.warnings,s.blocked,a.rejected,a.content_hash as hash from capacitance_comment_moderation s left join capacitance_comment_attempts a on a.user_id=s.user_id and a.request_id=${id}::uuid where s.user_id=${userId}`,
  ])
  const row=results[7][0]
  return {warnings:Number(row.warnings),blocked:Boolean(row.blocked),rejected:Boolean(row.rejected),conflict:!!row.hash&&row.hash!==hash,limited:!row.hash&&!row.blocked}
 },
 async remove(id:string){await sql`delete from capacitance_comments where id=${id}::uuid`},
 async block(userId:string,blocked:boolean){await sql`update capacitance_comment_moderation set blocked=${blocked},warnings=case when ${blocked} then warnings else 0 end,updated_at=now() where user_id=${userId}`},
}
