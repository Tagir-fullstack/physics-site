import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createCapacitanceHandler } from '../api/_lib/capacitanceLab'
import type { ClerkUser } from '../api/_lib/auth'
import type { currentStudent } from '../api/_lib/studentProfile'
import { CAP_MODES, CAP_VOLTAGES, blankCapNotebook, capAnalysis, capGrade, capValue, capVariant, capVoltages } from '../src/lib/capacitance'
const studentId=randomUUID(),id=randomUUID(),v=capVariant(24),notebook=blankCapNotebook()
for(const m of CAP_MODES)for(const [i,u] of CAP_VOLTAGES.entries())notebook.rows[m][i]={u:String(u),integral:String(capValue(v,m)*u/v.k),result:''}
const analysis=capAnalysis(notebook,v.reference)
for(const m of CAP_MODES)for(let i=0;i<5;i++)notebook.rows[m][i].result=String(analysis.series[m].values[i])
notebook.conclusion='Законы соединения подтверждаются с учётом приборной погрешности.'
let account:ClerkUser|null={userId:'student',email:'',isPremium:false,accessRole:'user'}
const student={id:studentId,variantNumber:24,lastName:'Тестовый',firstName:'Студент',group:'B062'} as Awaited<ReturnType<typeof currentStudent>>
let savedStudent='',saves=0,reads=0,reviews=0
const work={id,variant:v,notebook,grade:capGrade(notebook,v),status:'submitted',comment:'',reviewVersion:0,createdAt:new Date().toISOString()}
const handler=createCapacitanceHandler({account:async()=>account,profile:async()=>student,
  scope:async a=>a.accessRole==='admin'?{teacherId:null,reviewerId:a.userId}:a.userId==='teacher'&&a.isPremium?{teacherId:'teacher',reviewerId:'teacher'}:null,
  student:async(_scope,id)=>id===studentId?{id:studentId,lastName:'Тестовый',firstName:'Студент',group:'B062',variantNumber:24}:null,
  store:{list:async()=>({students:[],hasMore:false}),mine:async(id)=>{reads++;assert.equal(id,studentId);return [work]},save:async(_id,owner,variant,book,grade)=>{saves++;savedStudent=owner;assert.deepEqual(variant,v);assert.equal(grade.correct,25);assert.ok(!('score' in book));return work},review:async()=>{reviews++;return null}},
})
async function call(method='GET',body:unknown=undefined,query:Record<string,string>={},headers:Record<string,string>={}) {
  let status=200,payload:Record<string,unknown>={}
  const req={method,body,query,headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer fixture',...headers}} as unknown as VercelRequest
  const res={setHeader(){},status(s:number){status=s;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
  await handler(req,res);return{status,payload}
}
const body={action:'submit',id,studentId:randomUUID(),variantNumber:9999,score:25,notebook}
account=null;assert.equal((await call()).status,401)
account={userId:'student',email:'',isPremium:false,accessRole:'user'}
assert.equal((await call('PUT')).status,405)
assert.equal((await call('GET',undefined,{view:'list'})).status,403)
assert.equal((await call('GET',undefined,{view:'detail',id:studentId})).status,403);assert.equal(reads,0)
const own=await call('GET',undefined,{number:'9999',id:randomUUID(),canUsePro:'true'})
assert.equal(own.payload.canUsePro,false);assert.equal((own.payload.variant as {number:number}).number,24)
assert.ok(!('k' in (own.payload.variant as object)))
assert.deepEqual((own.payload.variant as {voltages:number[]}).voltages,capVoltages(24))
assert.deepEqual(own.payload.history,[])
assert.equal(own.payload.canUseLite,false)
assert.equal((await call('POST',body)).status,403,'Basic cannot submit')
account={...account,liteUntil:new Date(Date.now()+86400000).toISOString()}
const lite=await call()
assert.equal(lite.payload.canUseLite,true);assert.equal(lite.payload.canUsePro,false)
assert.ok(!('k' in ((lite.payload.history as typeof work[])[0].variant)))
assert.equal((await call('POST',body,{}, {origin:'https://evil.test'})).status,403)
assert.equal((await call('POST',body,{}, {authorization:''})).status,403)
assert.equal(saves,0)
assert.equal((await call('POST',{...body,notebook:{...notebook,conclusion:'x'.repeat(65000)}})).status,400)
const bad=structuredClone(notebook);bad.rows.c1[0].integral='Infinity'
assert.equal((await call('POST',{...body,notebook:bad})).status,400)
assert.equal((await call('POST',body)).status,200);assert.equal(savedStudent,studentId,'Cannot submit as another student')
const individual=blankCapNotebook(24)
for(const mode of CAP_MODES)for(const [i,u] of capVoltages(24).entries())individual.rows[mode][i]={u:String(u),integral:String(capValue(v,mode)*u/v.k),result:''}
const individualAnalysis=capAnalysis(individual,v.reference)
for(const mode of CAP_MODES)for(let i=0;i<5;i++)individual.rows[mode][i].result=String(individualAnalysis.series[mode].values[i])
individual.conclusion=notebook.conclusion
assert.equal((await call('POST',{...body,notebook:{...individual,voltages:[15,15,15,15,15]},variantNumber:9999})).status,200,'Assigned profile determines individual voltage grading')
account={...account,liteUntil:new Date(Date.now()-1000).toISOString()}
assert.equal((await call('POST',body)).status,403,'Expired Lite cannot submit')
assert.equal((await call('GET',undefined,{view:'comments'})).status,403,'Expired Lite cannot read discussion')
assert.equal((await call('POST',{action:'review',id,reviewVersion:0,status:'accepted',comment:''})).status,403)
account={...account,isPremium:true};assert.equal((await call('GET',undefined,{view:'list'})).status,403,'PRO student is not a teacher')
account={...account,userId:'teacher'}
assert.equal((await call('GET',undefined,{view:'detail',id:randomUUID()})).status,404)
assert.equal((await call('GET',undefined,{view:'detail',id:studentId})).status,200)
assert.equal((await call('GET',undefined,{view:'list',page:'-1'})).status,400)
assert.equal((await call('POST',{action:'review',id,reviewVersion:-1,status:'accepted',comment:''})).status,400)
assert.equal((await call('POST',{action:'review',id,reviewVersion:0,status:'revision',comment:''})).status,400)
assert.equal(reviews,0)
assert.equal((await call('POST',{action:'review',id,reviewVersion:0,status:'accepted',comment:''})).status,409)
account={...account,isPremium:false};assert.equal((await call('GET',undefined,{view:'list'})).status,403)
account={...account,accessRole:'admin'};assert.equal((await call('GET',undefined,{view:'list'})).status,200)
console.log('PASS: authentication, ownership, no forged variants/scores/PRO, validation, CSRF, teacher guards and stale reviews.')
