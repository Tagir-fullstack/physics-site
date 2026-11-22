import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,rm} from 'node:fs/promises'
import {build} from 'esbuild'
import {getTableName} from 'drizzle-orm'
const root=process.cwd(),profile='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',sessionId='00000000-0000-4000-8000-000000000003',memberId='00000000-0000-4000-8000-000000000004'
const student={lastName:'Жахан',firstName:'Рамазан',group:'B062',studentProfileId:profile,variantNumber:17}
const session={id:sessionId,code:'123456',periodKey:'fixture',testId:'mechanics',name:'Fixture',opensAt:new Date(Date.now()-60000),startsAt:new Date(Date.now()+60000),endsAt:new Date(Date.now()+3600000),endedAt:null}
let member,restores=0,inserts=0,queries=[]
const db={select(){let table;const chain={from(t){table=t;return chain},innerJoin(){return chain},leftJoin(){return chain},where(){return chain},limit(){return chain},orderBy(){return chain},then(resolve,reject){try{const name=getTableName(table);const rows=name==='assessment_access_settings'?[{sessionsRequired:true,revealAt:null}]:name==='assessment_sessions'?[session]:name==='assessment_participants'?[{member,session}]:name==='assessment_attempts'?[]:null;if(!rows)throw Error('Unexpected read '+name);return Promise.resolve(rows).then(resolve,reject)}catch(e){return Promise.reject(e).then(resolve,reject)}}};return chain}}
const sql=(strings,...values)=>{
 const text=strings.join('?');queries.push(text)
 if(!text.includes('with candidate'))throw Error('Unexpected SQL '+text)
 assert.ok(text.includes('coalesce(source.merged_into,source.id)'))
 assert.ok(text.includes('p.clerk_user_id is null'))
 const owned=member.student.studentProfileId===profile&&(member.clerkUserId===null||member.clerkUserId==='google-owner')
 if(!owned)return Promise.resolve([])
 member={...member,tokenHash:values.find(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)),clerkUserId:'google-owner'};restores++;return Promise.resolve([{id:member.id}])
}
sql.transaction=async requests=>{assert.equal(requests.length,2);inserts++;const v=requests[1].values;member={id:v[0],sessionId,student:JSON.parse(v[1]),clerkUserId:v[3],tokenHash:v[4],status:'admitted',extraSeconds:0};return[[],[{id:member.id}]]}
// SQL statements inside a transaction are lazy in Neon; emulate only this insertion path.
const sqlProxy=(strings,...values)=>strings.join('?').includes('with candidate')?sql(strings,...values):({strings,values})
sqlProxy.transaction=sql.transaction
globalThis.__entryFixture={db,sql:sqlProxy,student}
await mkdir('node_modules/.cache',{recursive:true})
const output='node_modules/.cache/student-session-entry.cjs'
await build({stdin:{contents:"export {handleSessionRequest} from './api/_lib/assessmentSessions.ts'",resolveDir:root},bundle:true,platform:'node',format:'cjs',outfile:output,plugins:[{name:'entry-fixtures',setup(b){
 b.onResolve({filter:/(db|auth|studentProfile|studentWorkIdentity|assessmentPeriods)\.js$/},a=>a.importer.includes('/api/')?{path:a.path.split('/').at(-1),namespace:'entry-fixture'}:undefined)
 b.onLoad({filter:/.*/,namespace:'entry-fixture'},a=>({resolveDir:root,contents:a.path==='db.js'?`export const {db,sql:databaseSql}=globalThis.__entryFixture;export * as schema from '${root}/api/_lib/schema.ts'`:a.path==='auth.js'?`export const isAdmin=()=>false`:a.path==='studentProfile.js'?`export const sameOrigin=req=>req.headers.origin==='http://localhost:5173'`:a.path==='studentWorkIdentity.js'?`export const studentForWork=async()=>globalThis.__entryFixture.student;export const STUDENT_RECOVERY_REQUIRED='recovery required'`:`export const currentPeriod=async()=>({key:'fixture',active:true});export const selectedPeriod=currentPeriod`}))
}}]})
try{
 const {handleSessionRequest}=createRequire(import.meta.url)('../'+output)
 const engine={student:v=>v,scale:100,create(){throw Error('No questions before start')},grade(){throw Error('No grading')},respond(){throw Error('No answers before start')}}
 async function call(){let status=200,payload;const headers={};const req={method:'POST',headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer valid'},query:{},cookies:{}};const res={setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},status(n){status=n;return res},json(p){payload=p;return res}};await handleSessionRequest(req,res,{action:'joinSession',code:'123456',student},'mechanics',{userId:'google-owner',email:'',isPremium:false},engine);return{status,payload,headers}}
 member={id:memberId,sessionId,student:{...student,lastName:'Жаханнн'},clerkUserId:'google-owner',status:'admitted',tokenHash:'0'.repeat(64),extraSeconds:0}
 let result=await call();assert.equal(result.status,200);assert.equal(result.payload.participantId,memberId);assert.equal(result.payload.phase,'waiting');assert.equal(restores,1);assert.equal(inserts,0);assert.equal(member.student.lastName,'Жаханнн','Historical participant snapshot is preserved')
 member={...member,clerkUserId:null};result=await call();assert.equal(result.status,200);assert.equal(member.clerkUserId,'google-owner','A verified owner resumes the matching old guest participant')
 assert.equal(inserts,0);assert.equal(restores,2);
 member={...member,id:memberId,clerkUserId:'another-google',student:{...student,studentProfileId:other}};result=await call();assert.equal(result.status,200);assert.equal(result.payload.phase,'waiting');assert.notEqual(result.payload.participantId,memberId,'A namesake does not receive the other person’s participation');assert.equal(inserts,1);assert.equal(member.student.studentProfileId,profile);
 assert.ok(queries.every(q=>!q.includes('update assessment_attempts')))
 console.log('PASS: real session join resumes Google and owned guest participants before insertion; original identity snapshot/status/deadline preserved; no questions, answers or duplicate attempt created')
}finally{await rm(output,{force:true});delete globalThis.__entryFixture}
