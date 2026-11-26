import {capCircuit,type CapAction,type CapState} from '../lib/capacitance'
import CapacitanceVoltageKnob from './CapacitanceVoltageKnob'
function Switch({label,options,selected,disabled,onChange}:{label:string;options:[string,string];selected:0|1;disabled:boolean;onChange:()=>void}){
 return <div className="cap-control-switch"><span className="cap-hardware-label">{label}</span><div className="cap-switch" role="group" aria-label={label}>{options.map((option,i)=><button type="button" key={option} disabled={disabled} aria-pressed={selected===i} onClick={()=>{if(selected!==i)onChange()}}>{option}</button>)}</div></div>
}
export default function CapacitanceControls({state:s,onAction}:{state:CapState;onAction:(a:CapAction)=>void}){
 const connected=capCircuit(s.sockets,s.leads)!==null
 return <div className="cap-bench-controls">
  <div className="cap-source-panel"><div className="cap-control-heading"><span className="cap-hardware-label">Источник · 0–15 В</span><button type="button" className={`cap-power${s.power?' on':''}`} aria-pressed={s.power} disabled={!s.power&&!connected} onClick={()=>onAction({type:'power'})}><i/>{s.power?'Выключить':'Включить'}</button></div><CapacitanceVoltageKnob value={s.voltage} disabled={!s.power||s.position!=='A'} onChange={voltage=>onAction({type:'voltage',voltage})}/></div>
  <div className="cap-control-switches"><Switch label="Ключ A/B" options={['A · Заряд','B · Разряд']} selected={s.position==='A'?0:1} disabled={!s.power} onChange={()=>onAction({type:s.position==='A'?'discharge':'charge'})}/><Switch label="Интегратор" options={['Измерение','Сброс · 0']} selected={s.reset?1:0} disabled={!s.power} onChange={()=>onAction({type:s.reset?'release':'reset'})}/></div>
 </div>
}
