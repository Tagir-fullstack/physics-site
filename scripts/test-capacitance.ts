import assert from 'node:assert/strict'
import { CAP_MODES, CAP_VOLTAGES, blankCapNotebook, capAction, capAnalysis, capGrade, capValue, capVariant, freshCap, parseCapNotebook, stepCap } from '../src/lib/capacitance'
for (let n=1;n<=300;n++) {
  const v=capVariant(n),book=blankCapNotebook()
  assert.deepEqual(capVariant(n),v)
  assert.ok(capValue(v,'series')<Math.min(v.c1,v.c2))
  assert.equal(capValue(v,'parallel'),v.c1+v.c2)
  let s=freshCap()
  assert.deepEqual(capAction(v,s,{type:'discharge'}),s)
  for(const mode of CAP_MODES) {
    s=capAction(v,{...s,power:false},{type:'mode',mode})
    s=capAction(v,s,{type:'power'})
    assert.equal(capAction(v,s,{type:'mode',mode:'c2'}).mode,mode,'Live wiring is locked')
    for(const [i,u] of CAP_VOLTAGES.entries()) {
      s=capAction(v,s,{type:'reset'});s=capAction(v,s,{type:'charge'});s=capAction(v,s,{type:'voltage',voltage:u});s=stepCap(v,s,4)
      assert.ok(Math.abs(s.charge-capValue(v,mode)*u)<.00001)
      s=capAction(v,s,{type:'release'});s=capAction(v,s,{type:'discharge'})
      assert.ok(!s.overload&&s.discharged&&s.output>0)
      assert.ok(Math.abs(s.output-capValue(v,mode)*u/v.k)<=.00251)
      book.rows[mode][i]={u:String(u),integral:String(s.output),result:''}
      const old=s.output;s=capAction(v,s,{type:'discharge'});assert.equal(s.output,old,'Cannot integrate a second time without charging')
    }
  }
  const analysis=capAnalysis(book,v.reference)
  for(const mode of CAP_MODES)for(let i=0;i<5;i++)book.rows[mode][i].result=analysis.series[mode].values[i].toFixed(5)
  assert.equal(capGrade(book,v).correct,25)
  assert.ok(Math.abs(analysis.deltaParallel)<1.5)
  assert.ok(Math.abs(analysis.deltaSeries)<1.5)
  const noReset=capAction(v,stepCap(v,{...freshCap(),power:true},4),{type:'discharge'})
  assert.equal(noReset.output,0);assert.equal(noReset.discharged,false)
  let overload=capAction(v,{...freshCap(),mode:'parallel',power:true},{type:'voltage',voltage:15})
  overload=capAction(v,stepCap(v,overload,4),{type:'release'});overload=capAction(v,overload,{type:'discharge'})
  assert.equal(overload.overload,true)
  assert.equal(capAction(v,overload,{type:'reset'}).overload,false)
}
assert.throws(()=>capVariant(0));assert.throws(()=>capVariant(NaN))
assert.equal(parseCapNotebook({version:1,rows:{}}),null)
const book=blankCapNotebook();assert.deepEqual(parseCapNotebook({...book,score:25,studentId:'spoof'}),book)
book.rows.c1[0].result='Infinity';assert.equal(capGrade(book,capVariant(1)).checks.find(c=>c.mode==='c1'&&c.index===0)?.valid,false)
console.log('PASS: 300 variants, 7500 experiments, calibration, series/parallel laws, scatter, overload, reset, input validation, no live rewiring.')
