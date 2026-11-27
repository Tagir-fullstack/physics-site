import { useRef, useState, type PointerEvent } from 'react'
import { capCircuit, type CapAction, type CapPart, type CapState, type CapTerminal, type CapVariant } from '../lib/capacitance'
import { capFormat } from './CapacitanceReport'

const parts: CapPart[] = ['reference', 'c1', 'c2']
const names: Record<CapPart,string> = { reference: 'Cэ', c1: 'Cₓ₁', c2: 'Cₓ₂' }
function Module({ part, reference }: { part: CapPart; reference: number }) {
  return <span className={`cap-module cap-module--${part}`}><svg className="cap-module-symbol" viewBox="0 0 64 28" aria-hidden="true"><path d="M5 14h20m0-10v20m14-20v20m0-10h20" fill="none" stroke="currentColor" strokeWidth="2"/></svg><strong>{names[part]}</strong><small>{part === 'reference' ? `${capFormat(reference)} мкФ` : 'C = ?'}</small><span className="cap-module-pins" aria-hidden="true"><i/><i/></span></span>
}
export default function CapacitanceSockets({ state:s, variant:v, onAction }: { state: CapState; variant: CapVariant; onAction: (a: CapAction) => void }) {
  const [selected,setSelected] = useState<CapPart|null>(null)
  const [message,setMessage] = useState('')
  const [ghost,setGhost] = useState<{part:CapPart;x:number;y:number}|null>(null)
  const [over,setOver] = useState<string|null>(null)
  const drag = useRef<{part:CapPart;slot:0|1|null;x:number;y:number;moved:boolean;id:number}|null>(null)
  const suppressClick = useRef(false)
  const connection = capCircuit(s.sockets,s.leads)
  const [terminal,setTerminal] = useState<CapTerminal|null>(null)
  const terminals: Record<CapTerminal,[number,number]> = { a:[30,115],b:[570,115],'0a':[150,115],'0b':[250,115],'1a':[350,115],'1b':[450,115] }
  const terminalNames:Record<CapTerminal,string>={a:'Вход A',b:'Вход B','0a':'Гнездо 1, левый контакт','0b':'Гнездо 1, правый контакт','1a':'Гнездо 2, левый контакт','1b':'Гнездо 2, правый контакт'}
  const mount = (part:CapPart,slot:0|1) => {
    if(s.power)return
    const other = s.sockets[slot===0?1:0]
    if(other && other!==part && (part==='reference'||other==='reference')) {setMessage('Эталон Cэ измеряется отдельно. Сначала верните установленный модуль на полку.');return}
    onAction({type:'mount',slot,part});setSelected(null);setMessage('Соедините конденсатор с A и B: нажмите два контакта.');setTerminal(null)
  }
  const remove = (slot:0|1) => {if(s.power)return;onAction({type:'mount',slot,part:null});setSelected(null);setMessage('');setTerminal(null)}
  const start = (e:PointerEvent<HTMLButtonElement>,part:CapPart,slot:0|1|null) => {
    if(s.power || e.button!==0 || !e.isPrimary)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={part,slot,x:e.clientX,y:e.clientY,moved:false,id:e.pointerId}
  }
  const move = (e:PointerEvent<HTMLButtonElement>) => {
    const d=drag.current;if(!d||d.id!==e.pointerId)return
    if(e.pointerType==='touch'&&!d.moved&&Math.abs(e.clientY-d.y)>=Math.abs(e.clientX-d.x))return
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>7)d.moved=true
    if(!d.moved)return
    setGhost({part:d.part,x:e.clientX,y:e.clientY})
    setOver(document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-cap-drop]')?.dataset.capDrop??null)
  }
  const clear = () => {drag.current=null;setGhost(null);setOver(null)}
  const finish = (e:PointerEvent<HTMLButtonElement>) => {
    const d=drag.current;if(!d||d.id!==e.pointerId)return
    if(d.moved){
      suppressClick.current=true
      window.setTimeout(()=>{suppressClick.current=false},0)
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-cap-drop]')?.dataset.capDrop
      if(target==='0'||target==='1')mount(d.part,Number(target) as 0|1)
      else if(target==='shelf'&&d.slot!==null)remove(d.slot)
      else setMessage('Перенесите модуль на одно из гнёзд или выберите его касанием.')
    }
    clear()
  }
  const choose = (part:CapPart) => {if(suppressClick.current||s.power)return;setSelected(current=>current===part?null:part);setMessage(`Выбран ${names[part]}. Нажмите на гнездо для установки.`)}
  const pointer = { onPointerMove:move, onPointerUp:finish, onPointerCancel:clear, onLostPointerCapture:clear }
  return <section className="cap-mounting" aria-label="Установка конденсаторов">
    <div className="cap-mounting-title"><b>Монтажная панель</b><button type="button" disabled={s.power||!s.leads.length} title="Убрать все провода" onClick={()=>{onAction({type:'clearLeads'});setTerminal(null);setMessage('')}}>Убрать провода</button></div>
    <div className={`cap-parts-shelf${over==='shelf'?' drop-active':''}`} data-cap-drop="shelf" aria-label="Полка конденсаторов">
      {parts.map(part=><button type="button" key={part} className={`cap-part-pick${selected===part?' selected':''}`} disabled={s.power||s.sockets.includes(part)} aria-label={`Взять ${names[part]}`} aria-pressed={selected===part} onClick={()=>choose(part)} onPointerDown={e=>start(e,part,null)} {...pointer}>{s.sockets.includes(part)?<span className="cap-shelf-vacancy"><strong>{names[part]}</strong></span>:<Module part={part} reference={v.reference}/>}<span className="cap-part-location">{s.sockets.includes(part)?'На стенде':selected===part?'Выбран':'Взять'}</span></button>)}
    </div>
    <div className="cap-patch-board">
      <svg className="cap-patch-wires" viewBox="0 0 600 170" preserveAspectRatio="none" aria-hidden="true"><g stroke="var(--cd-muted)" fill="none" strokeWidth="1.5">{s.sockets.map((part,i)=>part&&<path key={i} vectorEffect="non-scaling-stroke" d={`M${i?350:150} 80V115M${i?450:250} 80V115`}/>)}</g>{s.leads.map(([a,b],i)=>{const left=Math.min(terminals[a][0],terminals[b][0]),right=Math.max(terminals[a][0],terminals[b][0]);const lane=145+Math.min(2,s.leads.slice(0,i).filter(([c,d])=>Math.max(Math.min(terminals[c][0],terminals[d][0]),left)<Math.min(Math.max(terminals[c][0],terminals[d][0]),right)).length)*8;return <path key={`${a}-${b}`} vectorEffect="non-scaling-stroke" d={`M${left} 115V${lane-8}Q${left} ${lane} ${left+8} ${lane}H${right-8}Q${right} ${lane} ${right} ${lane-8}V115`} fill="none" stroke={i%2?'var(--cd-blue)':'var(--cd-wire-secondary,var(--cd-text))'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>})}</svg>
    <div className="cap-sockets-row">
      {s.sockets.map((part,i)=>{const slot=i as 0|1;return <div key={slot} className={`cap-socket${over===String(slot)?' drop-active':''}${part?' occupied':''}`} data-cap-drop={slot}>
        <span className="cap-socket-label">Гнездо {slot+1}</span>
        <button type="button" className="cap-socket-target" disabled={s.power} aria-label={part?`Гнездо ${slot+1}: ${names[part]}. ${selected?'Установить выбранный конденсатор':'Выбрать для переноса'}`:`Установить в гнездо ${slot+1}`} aria-pressed={!!part&&selected===part} onClick={()=>{if(suppressClick.current)return;if(selected)mount(selected,slot);else if(part)choose(part);else setMessage('Сначала возьмите конденсатор с полки.')}} onPointerDown={e=>{if(part)start(e,part,slot)}} {...pointer}>
          {part?<Module part={part} reference={v.reference}/>:<span className="cap-empty-socket"><svg viewBox="0 0 64 28" aria-hidden="true"><path d="M5 14h20m0-10v20m14-20v20m0-10h20" stroke="currentColor" strokeWidth="1.5" fill="none"/></svg><span>{selected?`Вставить ${names[selected]}`:'Пусто'}</span></span>}
        </button>
        {part&&<button type="button" className="cap-part-remove" disabled={s.power} aria-label={`Вынуть ${names[part]} из гнезда ${slot+1}`} title={`Вынуть ${names[part]}`} onClick={()=>remove(slot)}><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5"/></svg></button>}
      </div>})}
    </div>
    {(Object.entries(terminals) as [CapTerminal,[number,number]][]).map(([pin,[x,y]])=><button type="button" key={pin} className={`cap-terminal${terminal===pin?' selected':''}`} style={{left:`${x/6}%`,top:`${y/1.7}%`}} disabled={s.power||(pin.length===2&&!s.sockets[Number(pin[0])])} aria-label={terminalNames[pin]} aria-pressed={terminal===pin} title={terminalNames[pin]} onClick={()=>{if(terminal&&terminal!==pin){onAction({type:'lead',from:terminal,to:pin});setTerminal(null);setMessage('')}else{setTerminal(terminal===pin?null:pin);setMessage('Нажмите на второй контакт.')}}}><i/>{pin==='a'||pin==='b'?<span>{pin.toUpperCase()}</span>:null}</button>)}
    </div>
    <p className="cap-mount-status" role="status">{s.power?'Замена при выключенной сети':terminal?'Выберите второй контакт':connection?(connection==='parallel'?'Параллельное соединение':connection==='series'?'Последовательное соединение':'Цепь собрана'):message}</p>
    {ghost&&<div className="cap-drag-ghost" style={{left:ghost.x,top:ghost.y}} aria-hidden="true"><Module part={ghost.part} reference={v.reference}/></div>}
  </section>
}
