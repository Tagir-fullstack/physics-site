import assert from 'node:assert/strict'
import {LABS} from '../src/data/labs'
import {defaultLabParameters,generateLabParameters,validateLabParameters} from '../src/lib/labVariantEditing'
import {electroVariant} from '../src/lib/electrostatics'
import {blankCapNotebook,capGrade} from '../src/lib/capacitance'
for(const lab of LABS){
  const baseline=defaultLabParameters(lab.id,56,'fixture')
  const valid=validateLabParameters(lab.id,{...baseline,number:999,score:25,owner:'forged'},56)
  assert.ok(!('score'in valid)&&!('owner'in valid))
  if('number'in valid)assert.equal(valid.number,56)
  for(const bad of [null,[],true])assert.throws(()=>validateLabParameters(lab.id,bad,56))
  const samples=Array.from({length:100},()=>generateLabParameters(lab.id,56))
  for(const sample of samples)validateLabParameters(lab.id,sample,56)
  assert.ok(new Set(samples.map(sample=>JSON.stringify(sample))).size>90,`${lab.id}: random assignments must vary`)
}
const e=electroVariant(56,'fixture'),conductors=e.conductors!
assert.throws(()=>validateLabParameters('electrostatics',{...e,conductors:[conductors[0],conductors[0]]},56))
assert.throws(()=>validateLabParameters('electrostatics',{...e,conductors:conductors.map(c=>({...c,potential:1}))},56))
assert.throws(()=>validateLabParameters('electrostatics',{...e,conductors:[{...conductors[0],x:-30},conductors[1]]},56))
assert.throws(()=>validateLabParameters('electrostatics',{...e,conductors:[{...conductors[0],x:NaN},conductors[1]]},56))
assert.throws(()=>validateLabParameters('oberbeck',{...defaultLabParameters('oberbeck',56,''),radii:[.02,.01]},56))
assert.throws(()=>validateLabParameters('ball-collision',{...defaultLabParameters('ball-collision',56,''),mass1:Infinity},56))
const cap=validateLabParameters('capacitance',{...defaultLabParameters('capacitance',56,''),voltages:[.3,.6,1,1.4,1.9]},56)
const book=blankCapNotebook(56,cap.voltages as number[])
assert.equal(book.rows.reference[0].u,'0.3')
assert.equal(capGrade(book,cap as never).total,25)
console.log('PASS: all six lab schemas, forced profile number, no forged metadata, bounds, electrode clearance and poles, custom voltage series.')
