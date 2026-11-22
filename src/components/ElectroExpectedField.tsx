import type { ElectroDrawing } from '../lib/electrostaticsInstrument'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { electrodes, potentialLevels, type ElectroVariant } from '../lib/electrostatics'
import MonitorActionIcon from './MonitorActionIcon'
import Electrodes from './Electrodes'
import ElectroCoordinates from './ElectroCoordinates'
import '../styles/electrostatics.css'
const colours=['#2c78b5','#9a59ab','#2b9467','#c07827','#c64c56']
export default function ElectroExpectedField({variant,drawing,focus=false,sidebar}:{variant:ElectroVariant;drawing:ElectroDrawing;focus?:boolean;sidebar?:ReactNode}) {
  const [showField,setShowField]=useState(false),[expanded,setExpanded]=useState(false),[screenError,setScreenError]=useState('')
  const root=useRef<HTMLDivElement>(null)
  useEffect(()=>{const update=()=>setExpanded(document.fullscreenElement===root.current);document.addEventListener('fullscreenchange',update);return()=>document.removeEventListener('fullscreenchange',update)},[])
  const toggleScreen=async()=>{setScreenError('');try{if(document.fullscreenElement===root.current)await document.exitFullscreen();else await root.current?.requestFullscreen()}catch{setScreenError('Полный экран недоступен.')}}
  const levels=useMemo(()=>potentialLevels(variant),[variant])
  const contours=drawing.contours,lines=showField?drawing.lines:[]
  const map=<div className="es-preview-map"><svg className="es-sheet es-expected-diagram" viewBox="-12 -12 264 204" role="img" aria-label={`Эталонные эквипотенциальные линии варианта ${variant.number}`}>
      <defs><marker id="es-expected-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6" fill="var(--es-field-colour,#52765c)"/></marker></defs>
      <g transform="matrix(0 1 1 0 0 0)"><rect width="180" height="240" className="es-sheet-bg"/>{Array.from({length:37},(_,i)=><path key={'x'+i} className="es-grid" d={`M${i*5} 0V240`}/>)}{Array.from({length:49},(_,i)=><path key={'y'+i} className="es-grid" d={`M0 ${i*5}H180`}/>)}
        {contours.map((path,i)=><path key={i} d={path} fill="none" stroke={colours[i%colours.length]} strokeWidth=".8"/>)}
        {lines.map((path,i)=><path key={i} d={path} className="es-field-line" markerEnd="url(#es-expected-arrow)"/>)}</g><ElectroCoordinates/><g transform="matrix(0 1 1 0 0 0)"><Electrodes variant={variant}/>
      </g>
      {electrodes(variant).map((e,i)=><text className="es-expected-potential" key={i} x={e.y+6} y={e.x-5}>{e.potential?`+${variant.voltage}`:'0'} В</text>)}
    </svg></div>
  const legend=<div className="es-preview-legend">{levels.map((level,i)=><span key={level} style={{color:colours[i%colours.length],'--es-legend-color':colours[i%colours.length]} as CSSProperties}>{level} В</span>)}</div>
  const controls=<div className="es-reference-actions"><button type="button" className="es-reference-icon" aria-label="Силовые линии" title="Силовые линии" aria-pressed={showField} onClick={()=>setShowField(!showField)}><MonitorActionIcon action="field"/>{sidebar&&<span>Силовые линии</span>}</button><button type="button" className="es-reference-icon" aria-label={expanded?'Свернуть':'На весь экран'} title={expanded?'Свернуть · Esc':'На весь экран'} onClick={()=>void toggleScreen()}><MonitorActionIcon action={expanded?'collapse':'expand'}/>{sidebar&&<span>{expanded?'Свернуть':'На весь экран'}</span>}</button></div>
  return <div ref={root} className={`es-page es-monitor-preview${focus?' es-reference-focus':''}${sidebar?' es-reference-split':''}`}><section className="es-panel">
    {sidebar?<><div className="es-reference-stage">{map}{legend}</div><aside className="es-reference-sidebar" aria-label="Параметры варианта">{sidebar}{controls}{screenError&&<p role="status" className="es-hint">{screenError}</p>}</aside></>:<>
      <div className="es-panel-heading">{!focus&&<h2>Ожидаемая картина поля</h2>}{focus?controls:<label className="es-expected-toggle"><input type="checkbox" checked={showField} onChange={e=>setShowField(e.target.checked)}/> Силовые линии</label>}</div>
      {screenError&&<p role="status" className="es-hint">{screenError}</p>}{map}{legend}
      {!focus&&<p className="es-hint">Это эталон назначенного варианта, а не измерения студента. Число точек, их расположение и погрешность в работе студента могут отличаться.</p>}
    </>}
  </section></div>
}
