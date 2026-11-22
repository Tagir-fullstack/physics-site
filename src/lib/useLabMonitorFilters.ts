import { useSearchParams } from 'react-router-dom'
import type { LabMonitorFilters } from './labMonitor'

export function useLabMonitorFilters(chronological = false) {
  const [params,setParams] = useSearchParams()
  const order=params.get('sort') ?? 'name'
  const sort=(chronological?['name','number','group','newest','oldest']:['name','number','group']).includes(order)?order:'name'
  const filters: LabMonitorFilters = { q:params.get('q') ?? '',variant:params.get('variant') ?? '',group:params.get('group') ?? '',sort }
  const setFilters = (next: LabMonitorFilters) => {
    const value = new URLSearchParams(params)
    for (const [key,text] of Object.entries(next)) { if (text && !(key === 'sort' && text === 'name')) value.set(key,text); else value.delete(key) }
    setParams(value,{replace:true})
  }
  return { filters,setFilters }
}
