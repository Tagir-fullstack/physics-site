import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { VercelRequest,VercelResponse } from '@vercel/node'
import { db,databaseSql as sql,schema } from '../api/_lib/db'
import { createCapacitanceHandler,capacitanceScope } from '../api/_lib/capacitanceLab'
import { capacitanceStore } from '../api/_lib/capacitanceStore'
import { electroStore } from '../api/_lib/electrostaticsStore'
import type { ClerkUser } from '../api/_lib/auth'
import { CAP_MODES,CAP_VOLTAGES,blankCapNotebook,capAnalysis,capValue,capVariant,capVoltages } from '../src/lib/capacitance'
const ids=[randomUUID(),randomUUID(),randomUUID()],teacher='cap_test_teacher_'+randomUUID(),users=ids.map(id=>'cap_test_'+id),submissionId=randomUUID()
let account:ClerkUser={userId:users[0],email:'',isPremium:false,liteUntil:new Date(Date.now()+86400000).toISOString(),accessRole:'user'}
try {
  for(let i=0;i<3;i++)await sql`insert into student_profiles(id,clerk_id,last_name,first_name,student_group,identity_key,recovery_hash) values(${ids[i]}::uuid,${users[i]},'Тест ёмкости','Изолированный','B062',${'cap-fixture-'+ids[i]},${'unused-'+ids[i]})`
  await sql`insert into education_profiles(user_id,role,university_id,institution,display_name,first_name,last_name,teacher_status) values(${teacher},'teacher','fixture','fixture','fixture','fixture','fixture','approved')`
  await sql`insert into education_profiles(user_id,role,university_id,institution,display_name,first_name,last_name,teacher_user_id) values(${users[0]},'student','fixture','fixture','fixture','fixture','fixture',${teacher})`
  const [student]=await db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.id,ids[0]))
  const v=capVariant(student.variantNumber),book=blankCapNotebook()
  for(const m of CAP_MODES)for(const [i,u] of CAP_VOLTAGES.entries())book.rows[m][i]={u:String(u),integral:String(capValue(v,m)*u/v.k),result:''}
  const analysis=capAnalysis(book,v.reference)
  for(const m of CAP_MODES)for(let i=0;i<5;i++)book.rows[m][i].result=analysis.series[m].values[i].toFixed(5)
  book.conclusion='Проверка изолированной работы: оба закона подтверждены.'
  const handler=createCapacitanceHandler({account:async()=>account,profile:async()=>student,scope:capacitanceScope,student:electroStore.expectedStudent,store:capacitanceStore})
  async function call(query:Record<string,string>={},body?:unknown) {
    let status=200,payload:Record<string,unknown>={}
    const req={method:body?'POST':'GET',query,body,headers:{host:'localhost:5174',origin:'http://localhost:5174',authorization:'Bearer isolated-fixture'}} as unknown as VercelRequest
    const res={setHeader(){},status(s:number){status=s;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
    await handler(req,res);return{status,payload}
  }
  const body={action:'submit',id:submissionId,studentId:ids[1],score:25,variantNumber:999999,notebook:book}
  assert.equal((await call({},body)).status,200)
  assert.equal((await call({},body)).status,200,'Retry is idempotent')
  const rows=await sql`select student_id,grade from capacitance_submissions where id=${submissionId}::uuid`
  assert.equal(rows.length,1);assert.equal(rows[0].student_id,student.id);assert.equal(rows[0].grade.correct,25)
  assert.equal((await capacitanceStore.mine(ids[1])).length,0)
  assert.equal((await call({view:'detail',id:student.id})).status,403)
  account={userId:teacher,email:'',isPremium:true,accessRole:'user'}
  assert.ok(await capacitanceScope(account))
  assert.equal((await call({view:'detail',id:ids[1]})).status,404,'Teacher cannot access another student')
  assert.equal((await call({view:'detail',id:student.id})).status,200)
  const scoped=await capacitanceStore.list((await capacitanceScope(account))!,0)
  assert.deepEqual(scoped.students.map(s=>s.id),[student.id])
  assert.equal((await call({},{action:'review',id:submissionId,reviewVersion:0,status:'accepted',comment:'Проверено'})).status,200)
  assert.equal((await call({},{action:'review',id:submissionId,reviewVersion:0,status:'revision',comment:'Устаревшая проверка'})).status,409)
  assert.equal((await capacitanceStore.mine(student.id))[0].status,'accepted')
  account={...account,isPremium:false};assert.equal(await capacitanceScope(account),null)
  account={...account,isPremium:true}
  await sql`update education_profiles set teacher_status='pending' where user_id=${teacher}`
  assert.equal(await capacitanceScope(account),null,'Pending teacher cannot monitor')
  await sql`update education_profiles set teacher_status='approved' where user_id=${teacher}`
  const individual=blankCapNotebook(v.number)
  for(const mode of CAP_MODES)for(const [i,u] of capVoltages(v.number).entries())individual.rows[mode][i]={u:String(u),integral:String(capValue(v,mode)*u/v.k),result:''}
  const calculated=capAnalysis(individual,v.reference)
  for(const mode of CAP_MODES)for(let i=0;i<5;i++)individual.rows[mode][i].result=String(calculated.series[mode].values[i])
  individual.conclusion=book.conclusion
  const individualId=randomUUID()
  account={userId:users[0],email:'',isPremium:false,liteUntil:new Date(Date.now()+86400000).toISOString(),accessRole:'user'}
  assert.equal((await call({},{...body,id:individualId,notebook:individual})).status,200)
  assert.equal((await call({},{...body,id:individualId,notebook:individual})).status,200)
  const saved=await capacitanceStore.mine(student.id)
  assert.equal(saved.find(r=>r.id===individualId)?.notebook.version,2)
  assert.deepEqual(saved.find(r=>r.id===individualId)?.notebook.rows.reference.map((r:{u:string})=>Number(r.u)),capVoltages(v.number))
  assert.equal(saved.find(r=>r.id===individualId)?.grade.correct,25)
  assert.equal(saved.find(r=>r.id===submissionId)?.notebook.version,1,'Legacy report is unchanged')
  account={userId:teacher,email:'',isPremium:true,accessRole:'user'}
  // Merging preserves original report and source parameters through an alias.
  await sql`update student_profiles set merged_into=${ids[2]}::uuid where id=${student.id}::uuid`
  assert.ok((await capacitanceStore.mine(ids[2])).some(r=>r.id===submissionId))
  assert.equal((await electroStore.expectedStudent((await capacitanceScope(account))!,student.id))?.id,ids[2])
  assert.equal((await capacitanceStore.list((await capacitanceScope(account))!,0)).students[0].id,ids[2])
  console.log('PASS: real database save/retry/read/review, server ownership, scoped teacher directory, cross-student denial, PRO/approval guards, CAS and merged-profile history.')
} finally {
  await sql`delete from education_profiles where user_id=any(${[teacher,...users]}::text[])`
  await sql`delete from student_profiles where id=any(${ids}::uuid[]) and identity_key like 'cap-fixture-%'`
  console.log('Removed only isolated capacitance fixtures (submissions cascade).')
}
