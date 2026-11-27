import {useState} from 'react'
import {capNumber} from '../lib/capacitance'

export default function CapacitanceManualReading({disabled,maximum,voltage,onRecord}:{disabled:boolean;maximum:number;voltage:number;onRecord:(u:string,integral:string)=>void}){
 const u=String(voltage)
 const [integral,setIntegral]=useState(''),[error,setError]=useState('')
 return <form className="cap-manual-reading" aria-label="Ваши показания приборов" onSubmit={e=>{
  e.preventDefault()
  if(disabled)return
  const a=capNumber(u),b=capNumber(integral)
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<.1||a>2||b<=0||b>=10){setError('Введите V₁ от 0,1 до 2 В и V₂ больше 0 и меньше 10 В.');return}
  if(b>maximum+.025){setError('Отсчёт выше максимума этого опыта. Повторите измерение и следите за прибором.');return}
  setError('');onRecord(u.trim(),integral.trim())
 }}>
  <label>V₁, В<input inputMode="decimal" value={u} readOnly aria-label="V₁, В"/></label>
  <label>Максимум V₂, В<input inputMode="decimal" value={integral} onChange={e=>{setIntegral(e.target.value);setError('')}} maxLength={32} required/></label>
  {error&&<p role="alert">{error}</p>}
  <button className="cd-primary" disabled={disabled}>Записать вручную · Lite</button>
 </form>
}
