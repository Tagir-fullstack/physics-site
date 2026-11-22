import assert from 'node:assert/strict'
import { filterLabStudents, labMonitorGroups, matchesMonitorVariant, type LabMonitorFilters } from '../src/lib/labMonitor'
import { findElectroStudentsByNumber } from '../src/lib/electrostaticsStudentLookup'
import { filterOberbeckVariants } from '../src/lib/oberbeckVariantList'
import { LABS } from '../src/data/labs'
import type { StudentProfile } from '../src/lib/studentProfile'
const students:StudentProfile[]=[
  {id:'a',lastName:'Газизов',firstName:'Диас',group:'B064',variantNumber:1},
  {id:'b',lastName:'Абылгазы',firstName:'Елдос',group:'В062',variantNumber:11},
  {id:'c',lastName:'Амангельдиева',firstName:'Ясмин',group:'B064',variantNumber:101},
  {id:'d',lastName:'Абсаматова',firstName:'Даяна',group:'B062',variantNumber:1},
]
const base:LabMonitorFilters={q:'',variant:'',group:'',sort:'name'}
assert.deepEqual(filterLabStudents(students,base).map(s=>s.id),['d','b','c','a'])
assert.deepEqual(filterLabStudents(students,{...base,variant:'1'}).map(s=>s.id),['d','a'])
assert.deepEqual(filterLabStudents(students,{...base,variant:'001',group:'B064'}).map(s=>s.id),['a'])
assert.deepEqual(filterLabStudents(students,{...base,variant:'1',q:'даяна',group:'В062'}).map(s=>s.id),['d'])
assert.deepEqual(labMonitorGroups(students),['B062','B064'])
assert.deepEqual(filterLabStudents(students,{...base,sort:'number'}).map(s=>s.variantNumber),[1,1,11,101])
for(const invalid of ['1e0','1.0','-1','номер 1'])assert.equal(matchesMonitorVariant(1,invalid),false)
const rows=students.map((student,i)=>({id:student.id,code:`legacy-${i}`,student,createdAt:new Date(2026,0,i+1).toISOString()}))
assert.deepEqual(filterOberbeckVariants(rows,'','','number').map(s=>s.student.variantNumber),[1,1,11,101])
assert.deepEqual(LABS.map(lab=>lab.number),[2,3,4,5,6,7])
let calls=0
const controller=new AbortController()
const matches=await findElectroStudentsByNumber(1,async(path,init)=>{
  assert.equal(init.signal,controller.signal);assert.ok(path.includes('q=1&'))
  const page=Number(new URL(path,'https://fixture.test').searchParams.get('page'));calls++
  return Response.json(page===0?{students:students.slice(0,3),hasMore:true}:{students:[students[0],students[3]],hasMore:false})
},controller.signal)
assert.equal(calls,2)
assert.deepEqual(matches.map(s=>s.id),['d','a'],'Exact number, all pages, duplicate profile IDs removed; multiple students remain selectable')
assert.deepEqual(await findElectroStudentsByNumber(2,async()=>Response.json({students,hasMore:false}),new AbortController().signal),[])
await assert.rejects(findElectroStudentsByNumber(1,async()=>Response.json({error:'Нет доступа.'},{status:403}),new AbortController().signal),/Нет доступа/)
await assert.rejects(findElectroStudentsByNumber(0,async()=>{throw Error('must not request')},new AbortController().signal),/Введите целый/)
controller.abort()
await assert.rejects(findElectroStudentsByNumber(1,async()=>{throw Error('must not request')},controller.signal),{name:'AbortError'})
const late=new AbortController()
await assert.rejects(findElectroStudentsByNumber(1,async()=>{late.abort();return Response.json({students,hasMore:false})},late.signal),{name:'AbortError'})
console.log('PASS: common monitor filters, exact variant, combined filters, normalized groups, alphabetical/default and numeric order, course numbering, authorized student lookup, repeated numbers, paging/deduplication, denied access and stale-request cancellation')
