import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import type {VercelRequest,VercelResponse} from '@vercel/node'
import {createCapacitanceHandler} from '../api/_lib/capacitanceLab'
import type {ClerkUser} from '../api/_lib/auth'
import type {currentStudent} from '../api/_lib/studentProfile'
let user:ClerkUser|null={userId:'user_student',email:'',isPremium:false}
let warnings=0,blocked=false,posts=0,deleted=0,moderated=0
const handler=createCapacitanceHandler({
 account:async()=>user,profile:async()=>({id:randomUUID(),lastName:'Серверное',firstName:'Имя',variantNumber:24,group:'B062'} as Awaited<ReturnType<typeof currentStudent>>),scope:async()=>null,student:async()=>null,
 store:{list:async()=>({students:[],hasMore:false}),mine:async()=>[],save:async()=>null,review:async()=>null},
 comments:{list:async(_id,admin)=>({comments:[{id:randomUUID(),authorName:'Студент',content:'Вопрос по установке',createdAt:new Date().toISOString(),authorId:admin?'user_other':null}],hasMore:false,state:{warnings,blocked},moderation:[]}),post:async(_user,name,_id,content,rejected)=>{posts++;assert.equal(name,'Серверное Имя');if(rejected)warnings++;blocked=warnings>=3;assert.ok(content.length>1);return {warnings,blocked,rejected,limited:false,conflict:false}},remove:async()=>{deleted++},block:async()=>{moderated++}},
})
async function call(body?:unknown,query:Record<string,string>={},headers:Record<string,string>={}){
 let status=200,payload:Record<string,unknown>={};const req={method:body?'POST':'GET',body,query,headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer fixture',...headers}} as VercelRequest
 const res={setHeader(){},status(n:number){status=n;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
 await handler(req,res);return {status,payload}
}
const comment=(content:string)=>({action:'comment',id:randomUUID(),content,isAdmin:true,authorName:'Подмена'})
assert.equal((await call(undefined,{view:'comments'})).status,403)
assert.equal((await call(comment('Привет'))).status,403);assert.equal(posts,0)
user={...user!,liteUntil:new Date(Date.now()+86400000).toISOString()}
assert.equal((await call(comment('Привет'),{},{origin:'https://evil.test'})).status,403)
assert.equal((await call(comment('Привет'),{},{authorization:''})).status,403)
assert.equal((await call(undefined,{view:'detail',id:randomUUID()})).status,403)
assert.equal((await call(undefined,{view:'list'})).status,403)
const read=await call(undefined,{view:'comments'});assert.equal(read.status,200);assert.equal((read.payload.comments as {authorId:null}[])[0].authorId,null)
assert.equal((await call(comment('Нормальный вопрос'))).status,200)
for(const invalid of ['Опыт 123','Спасибо спасибо','Hello','Жақсы 😀']){
 const before=posts;assert.equal((await call(comment(invalid))).status,400);assert.equal(posts,before,'Invalid format never reaches warning storage');assert.equal(warnings,0)
}
assert.equal((await call(comment('Әдемі тәжірибе, рақмет!'))).status,200)
for(let i=1;i<=3;i++){
 const r=await call(comment('сука'))
 assert.equal(r.status,i===3?403:422);assert.equal(r.payload.warnings,i);assert.equal(r.payload.blocked,i===3)
 if(i===1)assert.ok(String(r.payload.error).includes('2 предупреждения'))
 if(i===2)assert.ok(String(r.payload.error).includes('1 предупреждение'))
}
assert.equal((await call({action:'deleteComment',id:randomUUID()})).status,403);assert.equal(deleted,0)
assert.equal((await call({action:'blockComments',userId:'user_other',blocked:false})).status,403);assert.equal(moderated,0)
user={...user!,liteUntil:'2000-01-01'};assert.equal((await call(undefined,{view:'comments'})).status,403)
user={...user,isPremium:true};assert.equal((await call(undefined,{view:'comments'})).status,200)
user={...user,accessRole:'admin'};assert.equal((await call({action:'deleteComment',id:randomUUID()})).status,200);assert.equal(deleted,1)
assert.equal((await call({action:'blockComments',userId:'user_other',blocked:false})).status,200);assert.equal(moderated,1)
console.log('PASS: comment read/write tier guards, expiry, CSRF, server author identity, full rejection/3 strikes, admin moderation and no monitoring for Lite')
