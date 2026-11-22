import assert from 'node:assert/strict'
import type { VercelRequest } from '@vercel/node'
import { createStudentRegistration } from '../api/_lib/studentRegistration'
import { identityFrom } from '../api/_lib/studentProfile'
const req={headers:{host:'localhost:5173',origin:'http://localhost:5173'}} as VercelRequest
const identity={lastName:'Жахан',firstName:'Рамазан',group:'B062'}
const account={userId:'google-ramazan',email:'',isPremium:false}
const row={id:'00000000-0000-4000-8000-000000000001',...identity,variantNumber:17,clerkId:account.userId,identityKey:identityFrom(identity)!.identityKey,recoveryHash:'a'.repeat(64),createdAt:new Date(),updatedAt:new Date(),mergedInto:null}
let reads=0,inserts=0,links=0
let register=createStudentRegistration({current:async()=>row,link:async()=>{links++;return row},insert:async()=>{inserts++;return null}})
assert.equal((await register(req,account,identity))?.profile.id,row.id)
assert.equal(inserts,0,'Google-linked existing profile is reused')
register=createStudentRegistration({current:async()=>({...row,clerkId:null}),link:async(id,userId)=>{assert.equal(id,row.id);assert.equal(userId,account.userId);links++;return row},insert:async()=>{throw Error('must not insert')}})
assert.equal((await register(req,account,identity))?.profile.clerkId,account.userId,'Private-cookie profile is attached to the verified Google account')
assert.equal(links,1)
register=createStudentRegistration({current:async()=>++reads===1?null:row,link:async()=>null,insert:async()=>{inserts++;return null}})
assert.equal((await register(req,account,identity))?.profile.id,row.id,'Concurrent registration re-reads the account after uniqueness conflict')
let captured=''
register=createStudentRegistration({current:async()=>null,link:async()=>null,insert:async values=>{if(values.identityKey===row.identityKey)return null;captured=values.identityKey;return{...row,id:'new-owned-profile',identityKey:values.identityKey,variantNumber:18}}})
const own=await register(req,account,identity)
assert.equal(own?.profile.lastName,'Жахан','Real name requires no added letters')
assert.equal(own?.profile.id,'new-owned-profile','Matching names do not grant access to a legacy profile')
assert.notEqual(captured,row.identityKey)
assert.ok(own?.code)
assert.equal((await register(req,account,identity))?.profile.identityKey,captured,'Account-scoped identity is deterministic')
register=createStudentRegistration({current:async()=>null,link:async()=>null,insert:async()=>null})
assert.equal(await register(req,null,identity),null,'Anonymous name collision still requires recovery')
assert.equal(await register({...req,headers:{...req.headers,origin:'https://foreign.test'}} as VercelRequest,account,identity),null,'No cross-origin registration')
console.log('PASS: Google-linked reuse, private-cookie binding, concurrent registration, real-name collisions without takeover, deterministic account identity, anonymous recovery and CSRF')
