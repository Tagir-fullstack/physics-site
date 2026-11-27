import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import type {VercelRequest,VercelResponse} from '@vercel/node'
import {databaseSql as sql} from '../api/_lib/db'
import {labVariantAdministration} from '../api/_lib/labVariantAdministration'
import {labOverride,replaceLabVariant,assignedLabVariant} from '../api/_lib/labVariantOverrides'
import {defaultLabParameters,validateLabParameters} from '../src/lib/labVariantEditing'
import {LABS} from '../src/data/labs'
import type {ClerkUser} from '../api/_lib/auth'
const id=randomUUID(),other=randomUUID(),actor=`variant-fixture-${id}`,name=`Редактор ${id}`
const admin:ClerkUser={userId:actor,email:'',accessRole:'admin',isPremium:false}
async function call(account:ClerkUser|null,query:Record<string,string>,body?:Record<string,unknown>,headers:Record<string,string>={}){
  let status=200,payload:Record<string,unknown>={}
  const req={method:body?'POST':'GET',query:{lab:'variant-administration',kind:'electrostatics',...query},body,cookies:{},headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer fixture',...headers}} as unknown as VercelRequest
  const res={setHeader(){},status(n:number){status=n;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
  await labVariantAdministration(req,res,account);return {status,payload}
}
try{
  await sql`insert into student_profiles(id,last_name,first_name,student_group,identity_key,recovery_hash,clerk_id) values(${id}::uuid,${name},'Тест','B062',${id},${'a'.repeat(64)},${actor}),(${other}::uuid,${name},'Другой','B063',${other},${'b'.repeat(64)},${actor+'-other'})`
  const [profile]=await sql`select variant_number from student_profiles where id=${id}::uuid`,number=Number(profile.variant_number)
  const names=await call(admin,{view:'students',q:name,sort:'name'})
  assert.equal(names.status,200);assert.equal(names.payload.total,2);assert.equal(names.payload.hasMore,false)
  assert.deepEqual((names.payload.students as Array<{id:string}>).map(s=>s.id),[other,id])
  const numbers=await call(admin,{view:'students',q:name,sort:'number'})
  assert.deepEqual((numbers.payload.students as Array<{id:string}>).map(s=>s.id),[id,other])
  const grouped=await call(admin,{view:'students',q:name,group:'В063',sort:'group'})
  assert.deepEqual((grouped.payload.students as Array<{id:string}>).map(s=>s.id),[other])
  const exact=await call(admin,{view:'students',variant:String(number)})
  assert.equal(exact.payload.total,1);assert.equal((exact.payload.students as Array<{id:string}>)[0].id,id)
  assert.equal((await call(admin,{view:'students',sort:'score'})).status,400)
  assert.equal((await call(admin,{view:'students',variant:'9007199254740991'})).status,400)
  assert.equal((await call(admin,{view:'students',page:'-1'})).status,400)
  const student:ClerkUser={...admin,accessRole:'user',isPremium:true}
  assert.equal((await call(null,{id})).status,403)
  assert.equal((await call(student,{id})).status,403,'PRO does not grant editing')
  assert.equal((await call({...student,isPremium:false},{id})).status,403)
  const own=await call(student,{view:'own',id:other})
  assert.equal(own.payload.studentId,id,'Own assignment ignores a supplied foreign profile ID')
  const draft=defaultLabParameters('electrostatics',number,id)
  const body={action:'replace',studentId:id,parameters:draft,revision:0,reason:'Проверка',confirmName:`${name} Тест`}
  assert.equal((await call(admin,{},body,{origin:'https://foreign.example'})).status,403)
  assert.equal((await call(admin,{},body,{authorization:''})).status,403)
  assert.equal((await call(admin,{}, {...body,confirmName:'Другой'})).status,409)
  assert.equal(await labOverride('electrostatics',id),null)
  assert.equal((await call(admin,{}, {...body,action:'preview'})).status,200)
  assert.equal(await labOverride('electrostatics',id),null,'Preview does not save')
  for(const lab of LABS){
    const before=defaultLabParameters(lab.id,number,id),after=validateLabParameters(lab.id,before,number)
    const outcomes=await Promise.all([replaceLabVariant(lab.id,id,number,0,before,after,'Первое назначение',actor),replaceLabVariant(lab.id,id,number,0,before,after,'Конкурирующая правка',actor)])
    assert.equal(outcomes.filter(Boolean).length,1,'Only one concurrent editor wins')
    assert.equal((await labOverride(lab.id,id))?.revision,1)
    assert.deepEqual(await assignedLabVariant(lab.id,id,{}),after)
    assert.equal(await replaceLabVariant(lab.id,id,number,0,before,after,'Устаревший запрос',actor),null)
    assert.equal(await labOverride(lab.id,other),null)
  }
  const [audit]=await sql`select count(*)::int as count from lab_variant_changes where student_id=${id}::uuid`
  assert.equal(Number(audit.count),6)
  const revised=await call(admin,{id})
  assert.equal(revised.payload.revision,1)
  console.log('PASS: admin-only, Basic/PRO denied, own-profile isolation, CSRF, confirmation, read-only preview, all six assignments, atomic concurrent writes, stale rejection, audit history.')
}finally{await sql`delete from student_profiles where id in (${id}::uuid,${other}::uuid)`;console.log('Removed only isolated variant-editing fixtures.')}
