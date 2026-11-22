import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LabMonitorFilters } from '../lib/labMonitor'

/** Canonical header and filters for laboratory monitoring. Keep future monitors on these owners. */
export function LabMonitorHeader({ number, title, description, loading, onRefresh, back = '/admin/lab-monitor', actions }: { number: number; title: string; description: string; loading: boolean; onRefresh: () => void; back?: string; actions?: ReactNode }) {
  return <header className="monitor-header"><div><span className="monitor-kicker">Лабораторная №{number}</span><h1>{title}</h1><p>{description}</p></div><div className="monitor-header-actions">{actions}<button type="button" disabled={loading} onClick={onRefresh}>{loading ? 'Обновляем…' : 'Обновить'}</button><Link to={back}>Выбрать работу</Link></div></header>
}
export function LabMonitorToolbar({ filters,onChange,groups,visible,total,loading = false,chronological = false }: { filters:LabMonitorFilters; onChange:(next:LabMonitorFilters)=>void; groups:string[]; visible:number; total:number; loading?:boolean; chronological?:boolean }) {
  const search = useRef<HTMLInputElement>(null), variant = useRef<HTMLInputElement>(null)
  return <div className="monitor-toolbar lab-monitor-toolbar">
    <label className="monitor-search">Поиск<div className="lab-monitor-search-field"><input ref={search} type="search" value={filters.q} onChange={e=>onChange({...filters,q:e.target.value})} placeholder="ФИО или группа"/>{filters.q && <button type="button" aria-label="Очистить поиск" onClick={()=>{onChange({...filters,q:''});search.current?.focus()}}>×</button>}</div></label>
    <div className="monitor-table-tools"><label className="lab-monitor-variant-filter">Вариант<div className="lab-monitor-search-field"><input ref={variant} type="search" inputMode="numeric" value={filters.variant} onChange={e=>onChange({...filters,variant:e.target.value})} placeholder="Точный номер"/>{filters.variant && <button type="button" aria-label="Очистить номер варианта" onClick={()=>{onChange({...filters,variant:''});variant.current?.focus()}}>×</button>}</div></label>
      <label>Группа<select value={filters.group} onChange={e=>onChange({...filters,group:e.target.value})}><option value="">Все группы</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>
      <label>Порядок<select value={filters.sort} onChange={e=>onChange({...filters,sort:e.target.value})}><option value="name">По фамилии</option><option value="number">По варианту</option><option value="group">По группе</option>{chronological && <><option value="newest">Новые сверху</option><option value="oldest">Старые сверху</option></>}</select></label>
      <span role="status">Найдено: {loading?'…':visible} из {loading?'…':total}</span>
    </div>
  </div>
}
