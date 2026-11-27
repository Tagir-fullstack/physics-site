import {useState} from 'react'
import {CAP_LABELS,CAP_MODES,blankCapNotebook,capNotebookVoltages,capValue,capAnalysis,capGrade,capNumber,type CapVariant,type CapNotebook,type CapMode} from '../lib/capacitance'
import {capFormat} from './CapacitanceReport'

export default function CapacitanceReference({variant:v,book}:{variant:CapVariant;book?:CapNotebook}) {
 const [mode,setMode]=useState<CapMode>('reference')
 const voltages=capNotebookVoltages(book??blankCapNotebook(v.number,v.voltages),v.number,v.voltages)
 const analysis=book?capAnalysis(book,v.reference):null
 const grade=book?capGrade(book,v):null
 return <section className="cd-panel cap-reference">
  <div className="cap-reference-heading"><h2>{book?'Сверка отправленного отчёта':'Текущий вариант · эталон'}</h2>{grade&&<span className="cap-reference-score">Верно {grade.correct} / {grade.total}</span>}</div>
  <div className="cap-reference-values"><span>k <b>{capFormat(v.k)} мкФ</b></span><span className="cap-reference-value--reference">Cэ <b>{capFormat(v.reference)} мкФ</b></span><span className="cap-reference-value--c1">Cₓ₁ <b>{capFormat(v.c1)} мкФ</b></span><span className="cap-reference-value--c2">Cₓ₂ <b>{capFormat(v.c2)} мкФ</b></span></div>
  {book?<>
   <div className="cap-reference-tabs" role="group" aria-label="Серия для сверки">{CAP_MODES.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{CAP_LABELS[m]}</button>)}</div>
   <div className="cap-reference-scroll" tabIndex={0} aria-label="Сравнение измерений и расчётов"><table className="cap-reference-table"><caption>{CAP_LABELS[mode]} · {mode==='reference'?'kᵢ = CэU / V₂':'Cᵢ = ⟨k⟩V₂ / U'}{mode!=='reference'&&<> · ⟨k⟩ по измерениям: {capFormat(analysis!.k)} мкФ</>}</caption><thead><tr><th scope="col">Опыт</th><th scope="col">U студента, В</th><th scope="col">V₂ эталон, В</th><th scope="col">V₂ студента, В</th><th scope="col">{mode==='reference'?'kᵢ':'Cᵢ'} расчёт, мкФ</th><th scope="col">Введено, мкФ</th><th scope="col">Проверка</th></tr></thead><tbody>{book.rows[mode].map((r,i)=>{
    const valid=grade!.checks.find(c=>c.mode===mode&&c.index===i)?.valid
    const enteredU=capNumber(r.u)
    return <tr key={i} className={valid?'is-correct':'needs-review'}><th scope="row">{i+1}</th><td title={r.u}>{capFormat(capNumber(r.u),3)}<small>задано {capFormat(voltages[i],2)}</small></td><td>{capFormat(capValue(v,mode)*enteredU/v.k,3)}</td><td title={r.integral}>{capFormat(capNumber(r.integral))}</td><td>{capFormat(analysis!.series[mode].values[i])}</td><td title={r.result}>{capFormat(capNumber(r.result))}</td><td><span className="cap-reference-check">{valid?'✓ Верно':'! Проверить'}</span></td></tr>
   })}</tbody></table></div>
   <p className="cd-muted cap-reference-note">Расчёт выполнен по отсчётам студента и параметрам на момент отправки. «Проверить» означает отклонение измерений или расчёта по правилам автопроверки.</p>
  </>:<>
   <div className="cap-reference-scroll" tabIndex={0} aria-label="Ожидаемые показания по всем опытам"><table className="cap-reference-table cap-reference-matrix"><caption>Ожидаемый максимум V₂, В</caption><thead><tr><th scope="col">Подключение</th><th scope="col">C, мкФ</th>{voltages.map((u,i)=><th key={i} scope="col">Опыт {i+1}<small>U = {capFormat(u,2)} В</small></th>)}</tr></thead><tbody>{CAP_MODES.map(m=><tr key={m} className={`cap-reference-row--${m}`}><th scope="row">{CAP_LABELS[m]}</th><td>{capFormat(capValue(v,m))}</td>{voltages.map((u,i)=><td key={i}>{capFormat(capValue(v,m)*u/v.k,3)}</td>)}</tr>)}</tbody></table></div>
   <p className="cd-muted cap-reference-note">V₂ = CU / k. Без приборного разброса: ±0,002 В, округление до 0,001 В. В калибровке результат kᵢ ≈ {capFormat(v.k)} мкФ; в остальных сериях — ёмкость из колонки C.</p>
  </>}
 </section>
}
