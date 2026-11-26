import { useRef, type KeyboardEvent } from 'react'
import { capFormat } from './CapacitanceReport'

export default function CapacitanceVoltageKnob({ value, disabled, onChange }: { value: number; disabled: boolean; onChange: (value: number) => void }) {
  const drag = useRef<{ x: number; y: number; value: number; id: number } | null>(null)
  const change = (next: number) => onChange(Math.max(0, Math.min(15, Math.round(next * 100) / 100)))
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 15 : ['ArrowUp', 'ArrowRight'].includes(event.key) ? value + .01 : ['ArrowDown', 'ArrowLeft'].includes(event.key) ? value - .01 : event.key === 'PageUp' ? value + .1 : event.key === 'PageDown' ? value - .1 : null
    if (next !== null && !disabled) { event.preventDefault(); change(next) }
  }
  return <div className={`cap-voltage-control${disabled ? ' disabled' : ''}`}>

    <div className="cap-knob-scale">
      {[0,5,10,15].map(n => { const angle = -135 + n / 15 * 270; return <span key={n} style={{ transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-43px) rotate(${-angle}deg)` }}>{n}</span> })}
      <div className="cap-voltage-knob" role="slider" tabIndex={disabled ? -1 : 0} aria-label="Регулятор напряжения" aria-valuemin={0} aria-valuemax={15} aria-valuenow={value} aria-valuetext={`${capFormat(value,2)} В`} aria-disabled={disabled} onKeyDown={key}
        onPointerDown={event=>{ if (disabled) return; event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); drag.current={x:event.clientX,y:event.clientY,value,id:event.pointerId} }}
        onPointerMove={event=>{const start=drag.current; if (!disabled && start && start.id===event.pointerId) change(start.value + (start.y-event.clientY+event.clientX-start.x)*.02)}}
        onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
        <div className="cap-knob-face" style={{transform:`rotate(${-135+value/15*270}deg)`}}><i/></div>
      </div>
    </div>
    <label className="cap-voltage-input">В<input aria-label="Напряжение источника" type="number" inputMode="decimal" min="0" max="15" step="0.01" value={value} disabled={disabled} onChange={event=>{if(event.currentTarget.value!=='')change(Number(event.currentTarget.value))}}/></label>
    <div className="cap-knob-fine"><button type="button" disabled={disabled} onClick={()=>change(value-.01)} aria-label="Уменьшить напряжение на 0,01 В">−0,01</button><button type="button" disabled={disabled} onClick={()=>change(value+.01)} aria-label="Увеличить напряжение на 0,01 В">+0,01</button></div>

  </div>
}
