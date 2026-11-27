import { type CapAction, type CapState, type CapVariant } from '../lib/capacitance'
import CapacitanceSockets from './CapacitanceSockets'
import { capFormat } from './CapacitanceReport'

function Meter({ label, description, value, max, digital, overload, busy }: { label: string; description: string; value: number; max: number; digital: boolean; overload?: boolean; busy?: boolean }) {
  const digits = label === 'V₁' ? 2 : 3
  const angle = (-160 + Math.min(1,Math.max(0,value/max))*140)*Math.PI/180
  return <section className="cap-meter" aria-label={`${label}: ${description}`}>
    <header><strong>{label}</strong><span>{description}</span></header>
    <svg viewBox="0 30 245 125" role="img" aria-label={`Аналоговая шкала ${label}, от 0 до ${max} В${overload?', перегрузка':''}`}>
      <g fill="currentColor" fontFamily="Radiant, Arial, sans-serif" fontSize="12">
        {Array.from({length:21},(_,i)=>{const a=(-160+i*7)*Math.PI/180;return <g key={i}><path d={`M${122+88*Math.cos(a)} ${145+88*Math.sin(a)}L${122+98*Math.cos(a)} ${145+98*Math.sin(a)}`} stroke="currentColor"/>{i%5===0&&<text x={122+72*Math.cos(a)} y={149+72*Math.sin(a)} textAnchor="middle">{capFormat(i/20*max,2)}</text>}</g>})}
        <path className="cap-meter-needle" d={`M122 145L${122+90*Math.cos(angle)} ${145+90*Math.sin(angle)}`} stroke="var(--cd-blue)" strokeWidth="3"/>
        <circle cx="122" cy="145" r="4" fill="currentColor"/>
      </g>
    </svg>
    <div className="cap-meter-status">{digital && <output className="cap-meter-digital" aria-label={`Цифровое показание ${label}`}>{overload?'OL':value.toLocaleString('ru-RU',{minimumFractionDigits:digits,maximumFractionDigits:digits})}<small> В</small></output>}
    <span>{overload?'Перегрузка':busy?'Измерение…':'0–'+max+' В'}</span></div>
  </section>
}
export default function CapacitanceApparatus({ state:s, variant:v, digital, focus = 'circuit', onAction }: { state: CapState; variant: CapVariant; digital: boolean; focus?: 'circuit'|'v1'|'v2'; onAction: (action: CapAction) => void }) {
  return <div className={`cap-apparatus cap-bench cap-bench--${focus}`}>
    <CapacitanceMeters state={s} digital={digital}/>
    <CapacitanceSockets state={s} variant={v} onAction={onAction}/>
  </div>
}

export function CapacitanceMeters({state:s,digital}:{state:CapState;digital:boolean}) {
 const input=s.power?s.voltage:0
 return (<div className="cap-instrument-row">
      <div className="cap-instrument-v1"><Meter label="V₁" description="Заряд" value={input} max={input>2?15:2} digital={digital}/></div>
      <div className="cap-instrument-v2"><Meter label="V₂" description="Интегратор" value={s.power?s.reading:0} max={s.output>1?10:1} digital={digital} overload={s.overload} busy={s.targetOutput!==null}/></div>
    </div>)
}
