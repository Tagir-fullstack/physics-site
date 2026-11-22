import assert from 'node:assert/strict'
import type { VercelRequest,VercelResponse } from '@vercel/node'
import { createStudentMergeHandler,createStudentMergeStore,studentMergePlan,type MergeRow } from '../api/_lib/studentMerge'
import { handleSessionRequest,sessionIdentityHash } from '../api/_lib/assessmentSessions'
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',alias='00000000-0000-4000-8000-000000000003'
const row=(id:string,n:number,clerk:string|null):MergeRow=>({id,last_name:'Жахан',first_name:'Рамазан',student_group:'B062',variant_number:n,clerk_id:clerk,merged_into:null,updated_at:'2026-11-21 10:10:10.123456+00',protected:false})
let family=[row(a,1,'google-a'),{...row(b,2,'google-b'),last_name:'Жаханнн'},{...row(alias,3,null),merged_into:b}]
let applied=0,checked=0,blocked=false,reads=0
const handler=createStudentMergeHandler({store:{candidates:async()=>[],family:async()=>{reads++;return family},apply:async()=>{applied++}},checkAccount:async()=>{checked++;if(blocked)throw Error('PROTECTED')}})
const admin={userId:'admin-fixture',email:'',isPremium:true,accessRole:'admin' as const}
async function call(body:Record<string,unknown>,options:{admin?:boolean;origin?:string;method?:string;bearer?:boolean}={}){
 let status=200,payload:Record<string,unknown>={}
 const req={method:options.method??'POST',query:{},headers:{host:'localhost:5173',origin:options.origin??'http://localhost:5173',...(options.bearer===false?{}:{authorization:'Bearer fixture'})}} as unknown as VercelRequest
 const res={status(n:number){status=n;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
 await handler(req,res,options.admin===false?null:admin,body);return{status,payload}
}
const preview={action:'previewStudentMerge',ids:[a,b],primaryId:a}
assert.equal((await call(preview,{admin:false})).status,403)
assert.equal((await call(preview,{bearer:false})).status,403)
assert.equal((await call(preview,{origin:'https://foreign.test'})).status,403)
assert.equal(reads,0)
assert.equal((await call({...preview,primaryId:alias})).status,400)
const result=await call(preview)
assert.equal(result.status,200)
const plan=result.payload.plan as ReturnType<typeof studentMergePlan>
assert.equal(plan.accounts,2);assert.equal(plan.primaryNumber,1)
assert.equal('snapshot'in plan,false,'Internal snapshot and Google IDs are not returned')
assert.equal(JSON.stringify(plan).includes('google-a'),false)
const apply={...preview,action:'mergeStudentProfiles',version:plan.version,confirmation:'ОБЪЕДИНИТЬ 1',sameStudent:true}
assert.equal((await call({...apply,sameStudent:false})).status,400)
assert.equal((await call({...apply,confirmation:'ОБЪЕДИНИТЬ 2'})).status,400)
assert.equal((await call({...apply,version:'old'})).status,409)
assert.equal(applied,0)
assert.equal((await call(apply)).status,200);assert.equal(applied,1)
assert.ok(checked>=2)
blocked=true;assert.equal((await call(preview)).status,403);blocked=false
family=family.map(r=>r.id===b?{...r,student_group:'B064'}:r)
assert.equal((await call(preview)).status,400)
family=family.map(r=>({...r,student_group:'B062',protected:r.id===b}))
assert.equal((await call(preview)).status,403)
family=family.map(r=>({...r,protected:false,merged_into:r.id===b?a:r.merged_into}))
assert.equal((await call(preview)).status,409)
const original=[row(a,1,'google-a'),row(b,2,'google-b'),{...row(alias,3,null),merged_into:b}]
const internal=studentMergePlan(original,a,[a,b])
assert.equal(internal.snapshot[0].stamp,'2026-11-21 10:10:10.123456+00','Full timestamp precision survives stale-state guard')
assert.notEqual(studentMergePlan(original.map(r=>r.id===b?{...r,updated_at:'2026-11-21 10:10:10.123457+00'}:r),a,[a,b]).version,internal.version)
const queries:string[]=[]
const database=Object.assign((strings:TemplateStringsArray)=>{const query=strings.join('?');queries.push(query);return{query}}, {transaction:async()=>[]})
await createStudentMergeStore(database as unknown as Parameters<typeof createStudentMergeStore>[0]).apply(internal)
assert.ok(queries.some(q=>q.includes('for update')))
assert.ok(queries.some(q=>q.includes('merge_guard')))
assert.ok(queries.some(q=>q.includes('or merged_into')&&q.includes('update student_profiles')))
assert.ok(queries.some(q=>q.includes("identity_key='merged-'")),'Aliases release name keys without changing their private recovery hashes')
assert.ok(queries.every(q=>!/^\s*delete\b/i.test(q)&&!/^\s*update assessment_/i.test(q)),'Merge preserves all saved scores and answer snapshots')
// An invalid supplied Google token must refresh, rather than silently become a guest/name conflict.
const identity={lastName:'Жахан',firstName:'Рамазан',group:'B062',studentProfileId:a}
assert.equal(sessionIdentityHash(identity),sessionIdentityHash({...identity,lastName:'Жаханнн'}),'Name correction cannot create another participant for the same verified profile')
assert.notEqual(sessionIdentityHash(identity),sessionIdentityHash({...identity,studentProfileId:b}),'Different verified people with the same name do not block each other')
let status=200
const req={method:'POST',headers:{authorization:'Bearer expired'},query:{}} as unknown as VercelRequest
const res={status(n:number){status=n;return res},json(){return res}} as unknown as VercelResponse
assert.equal(await handleSessionRequest(req,res,{action:'joinSession'},'mechanics',null,{} as Parameters<typeof handleSessionRequest>[5]),true)
assert.equal(status,401)
console.log('PASS: admin/Bearer/CSRF guards, explicit confirmation, exact preview version, namesake and typo selection, group/privileged-account restrictions, preserved accounts/snapshots, alias flattening plan, full timestamp precision, atomic SQL guards and stale Google-token refresh')
