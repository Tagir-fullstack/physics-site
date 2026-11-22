import assert from 'node:assert/strict'
import { getTableName } from 'drizzle-orm'
import type { VercelRequest,VercelResponse } from '@vercel/node'
import { createDeleteStudentHandler } from '../api/_lib/deleteStudent'
const id='00000000-0000-4000-8000-000000000426',student={id,variantNumber:426,clerkId:'student-426',mergedInto:null}
const admin={userId:'operator',email:'',isPremium:true,accessRole:'admin' as const}
let aliases=false,role='student',failRoles=false,busy=false,deleted=0,revoked=0,transactions=0
const statements:Array<{text:string;values:unknown[]}>=[]
const db={select(selection?:Record<string,unknown>){let table:string;const chain={from(t:unknown){table=getTableName(t as Parameters<typeof getTableName>[0]);return chain},where(){return chain},limit(){return chain},then(resolve:(r:unknown)=>void,reject:(e:unknown)=>void){
 try{if(table==='student_profiles')return Promise.resolve(selection?(aliases?[{id:'alias'}]:[]):[student]).then(resolve,reject)
 if(table==='education_profiles'||table==='users'){
  if(failRoles)throw Object.assign(Error('database unavailable'),{code:'08006'})
  // A legacy schema may lack recently added optional fields. This fixture rejects
  // SELECT * but permits the role column that deletion actually needs.
  assert.deepEqual(Object.keys(selection??{}),['role'])
  return Promise.resolve([{role}]).then(resolve,reject)
 }
 throw Error('Unexpected table '+table)}catch(e){return Promise.reject(e).then(resolve,reject)}
 }};return chain}}
const sql=Object.assign((strings:TemplateStringsArray,...values:unknown[])=>{const text=strings.join('?');return{text,values,then(resolve:(r:unknown)=>void,reject:(e:unknown)=>void){statements.push({text,values});return Promise.resolve(text.includes('select exists')?[{busy}]:[]).then(resolve,reject)}}},{transaction:async(qs:Array<{text:string;values:unknown[]}>)=>{transactions++;statements.push(...qs);return[]}})
const handler=createDeleteStudentHandler({db,sql,deleteStudentLogin:async(_id:string,before:()=>unknown)=>{await before();deleted++},isAccountRevoked:async()=>false,revokeAccount:async()=>{revoked++}} as unknown as Parameters<typeof createDeleteStudentHandler>[0])
async function call(confirmation='УДАЛИТЬ 426',options:{admin?:boolean;origin?:string}={}){
 let status=200,payload:Record<string,unknown>={}
 const req={headers:{host:'localhost:5173',origin:options.origin??'http://localhost:5173',authorization:'Bearer verified'}} as unknown as VercelRequest
 const res={status(n:number){status=n;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
 await handler(req,res,options.admin===false?null:admin,{action:'deleteStudent',studentId:id,confirmation});return{status,payload}
}
assert.equal((await call(undefined,{admin:false})).status,403)
assert.equal((await call(undefined,{origin:'https://foreign.test'})).status,403)
assert.equal((await call('УДАЛИТЬ 427')).status,400)
aliases=true;assert.equal((await call()).status,409);aliases=false
role='teacher';assert.equal((await call()).status,403);role='student'
busy=true;assert.equal((await call()).status,409);busy=false
assert.equal(deleted,0)
const ok=await call();assert.equal(ok.status,200);assert.equal(ok.payload.deletedStudentId,id);assert.equal(deleted,1);assert.equal(revoked,1);assert.equal(transactions,1)
assert.ok(statements.filter(s=>s.text.trim().startsWith('delete')).every(s=>s.values.includes(id)||s.values.includes(student.clerkId)||s.values.includes('account|'+student.clerkId)),'Deletion is scoped to exact profile/account keys')
failRoles=true;const original=console.error;console.error=()=>{}
try{const failed=await call();assert.equal(failed.status,503);assert.equal(failed.payload.code,'STUDENT_DELETE_CHECK_FAILED');assert.ok(String(failed.payload.error).includes('права аккаунта'));assert.equal(deleted,1,'Failed preflight never removes a login')}finally{console.error=original}
console.log('PASS: role-only preflight works with legacy optional columns; admin/CSRF/typed-confirmation/teacher/alias/payment guards, exact deletion scope, revocation and dedicated failure messages')
