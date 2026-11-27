import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApiClient } from '../lib/apiClient'
import { useAuth } from '../context/AuthContext'
import { LABS } from '../data/labs'
import '../styles/assessment-monitor.css'

export type MonitorPeriod = { key: string; testId: string; name: string; active: boolean; attemptsCount: number; archivedAt: string | null; maxPointsTenths?: number }
export type MonitorCatalog = { tests: Array<{ id: string; name: string; description: string }>; periods: MonitorPeriod[]; periodsAvailable: boolean; error?: string }
const monitors: Record<string,{to:string; description:string}> = {
  oberbeck: {to:'/admin/oberbeck-variants',description:'Индивидуальные варианты и ожидаемые таблицы.'},
  'clement-desormes': {to:'/admin/clement-variants',description:'Условия установки и показания манометра.'},
  electrostatics: {to:'/admin/electrostatics-monitor',description:'Персональные схемы и ожидаемые рисунки.'},
  capacitance: {to:'/admin/capacitance-monitor',description:'Индивидуальные ёмкости, отчёты и проверка расчётов.'},
}
const labs = LABS.filter(lab=>monitors[lab.id]).map(lab=>({...lab,...monitors[lab.id]}))
export default function AssessmentMonitorIndex() {
  const [params,setParams] = useSearchParams()
  const q = params.get('q') ?? '', query = q.trim().toLocaleLowerCase('ru')
  const search = useRef<HTMLInputElement>(null)
  const setQuery = (value:string) => setParams(value?{q:value}:{},{replace:true})
  const matches = (text:string) => text.toLocaleLowerCase('ru').includes(query)
  const {authFetch} = useApiClient(), {isLoading,user} = useAuth()
  const [retry,setRetry] = useState(0)
  const key = JSON.stringify([user?.id,retry])
  const [result,setResult] = useState<{key:string;catalog?:MonitorCatalog;error?:string}|null>(null)
  const current = result?.key===key?result:null, catalog=current?.catalog, error=current?.error
  useEffect(()=>{
    if(isLoading || !user) return
    const controller = new AbortController()
    void authFetch('/api/mechanics-assessment?view=catalog',{signal:controller.signal}).then(async r=>{
      const payload=await r.json() as MonitorCatalog
      if(!r.ok) throw Error(payload.error || 'Не удалось загрузить срезы.')
      if(!controller.signal.aborted) setResult({key,catalog:payload})
    }).catch(e=>{if(!controller.signal.aborted)setResult({key,error:e instanceof Error?e.message:'Не удалось загрузить срезы.'})})
    return ()=>controller.abort()
  },[authFetch,isLoading,user,key])
  const visibleLabs=labs.filter(lab=>matches(`${lab.number} ${lab.title} ${lab.description}`))
  const visibleTests=catalog?.tests.filter(test=>matches(`${test.name} ${test.description} ${catalog.periods.filter(p=>p.testId===test.id).map(p=>p.name).join(' ')}`)) ?? []
  return <main className="monitor-page monitor-page--narrow monitor-page--catalog monitor-directory"><div className="monitor-container">
    <header className="monitor-header"><div><span className="monitor-kicker">Мониторинг</span><h1>Лабораторные и срезы</h1></div><div className="monitor-actions">{catalog&&<Link className="monitor-export monitor-variant-edit" to="/admin/lab-variants">Изменить варианты</Link>}<Link className="monitor-export" to="/account">В кабинет</Link></div></header>
    <div className="monitor-toolbar"><label className="monitor-search">Найти работу<div className="lab-monitor-search-field"><input ref={search} type="search" value={q} onChange={e=>setQuery(e.target.value)} placeholder="Название, номер лабораторной или период"/>{q&&<button aria-label="Очистить поиск" onClick={()=>{setQuery('');search.current?.focus()}}>×</button>}</div></label><span role="status">Найдено: {visibleLabs.length+visibleTests.length} из {labs.length+(catalog?.tests.length??0)}{!catalog&&!error?' · загружаем срезы…':''}</span></div>
    <section className="monitor-directory-section" aria-labelledby="monitor-labs-title"><h2 id="monitor-labs-title">Лабораторные работы</h2><div className="monitor-directory-grid">{visibleLabs.map(lab=><section className="monitor-test-card" key={lab.id}><span className="monitor-kicker">Лабораторная №{lab.number}</span><h3>{lab.title}</h3><p>{lab.description}</p><Link className="monitor-export" to={lab.to}>Открыть варианты →</Link></section>)}</div>{!visibleLabs.length&&<p>Лабораторные по запросу не найдены.</p>}</section>
    <section className="monitor-directory-section monitor-directory-section--assessments" aria-labelledby="monitor-tests-title"><h2 id="monitor-tests-title">Контрольные срезы</h2>
      {error&&<div className="monitor-error" role="alert">{error} <button className="monitor-export" onClick={()=>setRetry(n=>n+1)}>Повторить</button></div>}
      {!isLoading&&!user?<p>Войдите в аккаунт для просмотра срезов.</p>:!catalog&&!error&&<p role="status">Загружаем срезы…</p>}
      <div className="monitor-directory-grid">{visibleTests.map(test=>{
        const periods=catalog!.periods.filter(p=>p.testId===test.id),active=periods.find(p=>p.active)
        return <section className="monitor-test-card monitor-test-card--assessment" key={test.id}><span className="monitor-kicker">Контрольный срез</span><h3>{test.name}</h3><p>{test.description}</p><Link className="monitor-export" to={`/admin/assessment-monitor/${test.id}${active?`?period=${encodeURIComponent(active.key)}`:''}`}>Открыть мониторинг →</Link><details className="monitor-directory-periods"><summary>Сохранённые периоды · {periods.length}</summary><div className="monitor-period-list">{periods.map(p=><Link key={p.key} to={`/admin/assessment-monitor/${test.id}?period=${encodeURIComponent(p.key)}`}><span>{p.name} <small>{p.active?'Текущий':'Архив'}</small></span><span>{p.attemptsCount} работ →</span></Link>)}</div></details></section>
      })}</div>{catalog&&!visibleTests.length&&<p>Срезы по запросу не найдены.</p>}
    </section>
    {q&&!visibleLabs.length&&catalog&&!visibleTests.length&&<button className="monitor-export" onClick={()=>{setQuery('');search.current?.focus()}}>Сбросить поиск</button>}
  </div></main>
}
