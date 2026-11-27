import { useRef, type KeyboardEvent } from 'react'
import { capFormat } from './CapacitanceReport'

export default function CapacitanceVoltageKnob({ value, disabled, onChange }: { value: number; disabled: boolean; onChange: (value: number) => void }) {
  const drag = useRef<{ x: number; y: number; value: number; id: number; horizontal: boolean } | null>(null)
  const change = (next: number) => onChange(Math.max(0, Math.min(2, Math.round(next * 100) / 100)))
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : ['ArrowUp', 'ArrowRight'].includes(event.key) ? value + .01 : ['ArrowDown', 'ArrowLeft'].includes(event.key) ? value - .01 : event.key === 'PageUp' ? value + .1 : event.key === 'PageDown' ? value - .1 : null
    if (next !== null && !disabled) { event.preventDefault(); change(next) }
  }
  return <div className={`cap-voltage-control${disabled ? ' disabled' : ''}`}>

    <div className="cap-knob-scale">
      <svg className="cap-knob-markings" viewBox="0 0 110 110" aria-hidden="true">
        {[0,.5,1,1.5,2].map(n => { const angle=(-135+n/2*270)*Math.PI/180;return <text key={n} x={55+47*Math.sin(angle)} y={55-47*Math.cos(angle)} textAnchor="middle" dominantBaseline="central">{capFormat(n,1)}</text> })}
      </svg>
      <div className="cap-voltage-knob" role="slider" tabIndex={disabled ? -1 : 0} aria-label="Регулятор напряжения" aria-valuemin={0} aria-valuemax={2} aria-valuenow={value} aria-valuetext={`${capFormat(value,2)} В`} aria-disabled={disabled} onKeyDown={key}
        onPointerDown={event=>{ if (disabled || event.button!==0 || !event.isPrimary) return; event.currentTarget.focus({preventScroll:true}); event.currentTarget.setPointerCapture(event.pointerId); drag.current={x:event.clientX,y:event.clientY,value,id:event.pointerId,horizontal:false} }}
        onPointerMove={event=>{
          const start=drag.current
          if(disabled || !start || start.id!==event.pointerId)return
          const dx=event.clientX-start.x,dy=event.clientY-start.y
          if(event.pointerType==='touch'){
            if(!start.horizontal){if(Math.abs(dx)<8 || Math.abs(dx)<=Math.abs(dy))return;start.horizontal=true}
            change(start.value+dx*.005)
          }else change(start.value+(dx-dy)*.005)
        }}
        onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
        <div className="cap-knob-face" style={{transform:`rotate(${-135+value/2*270}deg)`}}><i/></div>
      </div>
    </div>
    <label className="cap-voltage-input"><input aria-label="Напряжение источника" type="number" inputMode="decimal" min="0" max="2" step="0.01" value={value} disabled={disabled} onChange={event=>{if(event.currentTarget.value!=='')change(Number(event.currentTarget.value))}}/><span aria-hidden="true">В</span></label>
    <div className="cap-knob-fine"><button type="button" disabled={disabled} onClick={()=>change(value-.01)} aria-label="Уменьшить напряжение на 0,01 В">−0,01</button><button type="button" disabled={disabled} onClick={()=>change(value+.01)} aria-label="Увеличить напряжение на 0,01 В">+0,01</button></div>

  </div>
}
