import assert from 'node:assert/strict'
import type { VercelRequest,VercelResponse } from '@vercel/node'
import { createTeacherStudentsHandler } from '../api/_lib/teacherStudents'
import type { TeacherStudent } from '../src/lib/teacherStudents'
import { restrictAccessForPreview,type ClerkUser } from '../api/_lib/auth'
let actor:ClerkUser|null={userId:'user_teacher',email:'',isPremium:true},approved=true,reads=0,bindingChecks=0,moveAfterCheck=false,failSecond=false
const updates:string[]=[]
type TestPayload={students:TeacherStudent[];results:Array<{ok:boolean;liteUntil:string|null}>}
const own=new Set(['user_one','user_two','user_nolab','user_deleted'])
const until=new Date(Date.now()+86400000).toISOString()
const handler=createTeacherStudentsHandler({
  account:async()=>actor,owner:async a=>({...a,userId:'user_canonicalTeacher'}),canTeach:async()=>approved,
  list:async(teacher,q,group,page)=>{reads++;assert.equal(teacher,'user_canonicalTeacher');assert.equal(q,'Тест');assert.equal(group,'B062');assert.equal(page,0);return {students:[{userId:'user_one',lastName:'Тест',firstName:'Один',group:'B062',variantNumber:24},{userId:'user_nolab',lastName:'Тест',firstName:'Без лабы',group:'B062',variantNumber:null},{userId:'user_deleted',lastName:'Тест',firstName:'Удалён',group:'B062',variantNumber:null}],total:3,groups:['B062'],hasMore:false}},
  owns:async(teacher,id)=>{assert.equal(teacher,'user_canonicalTeacher');bindingChecks++;return own.has(id)&&!(moveAfterCheck&&bindingChecks>1)},
  access:async ids=>{assert.deepEqual(ids,['user_one','user_nolab','user_deleted']);return new Map([['user_one',until],['user_nolab',null]])},
  update:async(id,expiry,inspect,by)=>{assert.equal(by,'user_teacher');assert.equal(inspect,false);if(failSecond&&id==='user_two')throw Error('fixture');updates.push(id);return {userId:id,name:id,liteUntil:expiry}},
})
async function call(method='GET',body:unknown=undefined,headers:Record<string,string>={},query:Record<string,string>={}){
 let status=200,payload={} as TestPayload
 const req={method,body,query:{q:'Тест',group:'B062',teacherId:'user_other',...query},headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer fixture',...headers}} as unknown as VercelRequest
 const res={setHeader(){},status(n:number){status=n;return res},json(p:unknown){payload=p as TestPayload;return res}} as unknown as VercelResponse
 await handler(req,res);return {status,payload}
}
actor=null;assert.equal((await call()).status,401)
actor={userId:'user_student',email:'',isPremium:false,liteUntil:until}
assert.equal((await call()).status,403)
actor={...actor,isPremium:true};approved=false
assert.equal((await call()).status,403)
actor={userId:'user_teacher',email:'',isPremium:true};approved=true
const preview=actor;actor=restrictAccessForPreview(actor,'lite');assert.equal((await call()).status,403);actor=preview
assert.equal(reads,0)
const page=await call();assert.equal(page.status,200);assert.equal(page.payload.students[0].liteUntil,until);assert.equal(page.payload.students[1].variantNumber,null);assert.equal(page.payload.students[1].accountAvailable,true);assert.equal(page.payload.students[2].accountAvailable,false)
assert.equal((await call('GET',undefined,{}, {page:'-1'})).status,400)
const body={action:'grant',userIds:['user_one'],until,teacherId:'user_other',isPremium:true,role:'admin',plan:'pro'}
assert.equal((await call('POST',body,{origin:'https://evil.test'})).status,403)
assert.equal((await call('POST',body,{authorization:''})).status,403)
assert.equal((await call('POST',{...body,until:'2000-01-01'})).status,400)
assert.equal((await call('POST',{...body,userIds:[]})).status,400)
assert.equal((await call('POST',{...body,userIds:['user_one','user_one']})).status,400)
assert.equal((await call('POST',{...body,userIds:['user_other']})).status,403)
assert.equal((await call('POST',{...body,userIds:['user_one','user_other']})).status,403)
assert.equal((await call('POST',{...body,action:'pro'})).status,400)
assert.deepEqual(updates,[])
bindingChecks=0;moveAfterCheck=true
const moved=await call('POST',body);assert.equal(moved.payload.results[0].ok,false);assert.deepEqual(updates,[])
moveAfterCheck=false;failSecond=true
const partial=await call('POST',{...body,userIds:['user_one','user_two']});assert.deepEqual(partial.payload.results.map(r=>r.ok),[true,false]);assert.deepEqual(updates,['user_one'])
failSecond=false
assert.equal((await call('POST',{action:'revoke',userIds:['user_two']})).payload.results[0].liteUntil,null)
assert.deepEqual(updates,['user_one','user_two'])
actor={...actor,isPremium:false};assert.equal((await call('POST',body)).status,403)
assert.equal((await call('DELETE')).status,405)
console.log('PASS: authenticated PRO/approved teacher only, own roster despite forged teacher ID, unstarted labs, unavailable accounts, Lite preview, CSRF, no PRO escalation, foreign batch rejected before writes, changed binding, partial failures and revocation.')
