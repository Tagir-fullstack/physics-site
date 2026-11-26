import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import '../styles/assessment-projector.css'

export type ProjectorAttempt = {
  id: string; student: { lastName: string; firstName: string; group: string; variantNumber?: number } | null;
  variantCode: string; status: string; archived: boolean; expiresAt: string; violationsCount: number;
  projectorActive?: boolean; eventsKnown?: boolean;
  lastViolationAt?: string | null; answeredFields: number; totalFields: number;
  absence?: { totalMs: number; ongoing: boolean; unknownCount: number };
}
export default function AssessmentProjector({ attempts, title, error, lastUpdated, refreshing, onClose, onRefresh }: {
  attempts: ProjectorAttempt[]; title: string; error: string; lastUpdated: Date | null; refreshing: boolean; onClose: () => void; onRefresh: () => void;
}) {
  const root = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), close = useRef<HTMLButtonElement>(null)
  const [now, setNow] = useState(() => Date.now()), [columns, setColumns] = useState(0), [size, setSize] = useState({ width: 1200, height: 650 })
  const [group, setGroup] = useState(''), [view, setView] = useState('all');
  const [openedAt] = useState(() => Date.now())
  const active = attempts.filter(a => a.status === 'active' && (a.projectorActive ?? !a.archived) && Date.parse(a.expiresAt) > now)
  const eligible = view === 'all' ? attempts : view === 'submitted' ? attempts.filter(a => a.status === 'submitted') : active
  const groups = [...new Set(eligible.map(a => a.student?.group).filter((g): g is string => !!g))].sort()
  const shown = eligible.filter(a => !group || a.student?.group === group).sort((a,b) => `${a.student?.lastName ?? ''} ${a.student?.firstName ?? ''}`.localeCompare(`${b.student?.lastName ?? ''} ${b.student?.firstName ?? ''}`, 'ru') || a.id.localeCompare(b.id))
  const startup = now - openedAt < 12000
  const stale = !!error || (!startup && (!lastUpdated || now - lastUpdated.getTime() > 12000))
  const waiting = !error && (!lastUpdated || (startup && now - lastUpdated.getTime() > 12000))
  const feedText = error ? `Не удалось обновить: ${error}. Повторяем каждые 3 с.` : stale ? `Нет свежих данных более 12 с${lastUpdated ? `. Последнее обновление: ${lastUpdated.toLocaleTimeString('ru-RU')}` : ''}.` : waiting ? 'Обновляем список студентов…' : `Обновлено ${lastUpdated?.toLocaleTimeString('ru-RU')} · каждые 3 с`
  let autoColumns = 1, best = 0
  for (let n = 1; n <= Math.max(1, shown.length); n++) {
    const fit = Math.min((size.width / n - 8) / 145, (size.height / Math.ceil(Math.max(1, shown.length) / n) - 8) / 82)
    if (fit > best) { best = fit; autoColumns = n }
  }
  const cols = columns || autoColumns, rows = Math.ceil(Math.max(1, shown.length) / cols)
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; close.current?.focus()
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    const node = grid.current
    const observer = new ResizeObserver(entries => { const rect = entries[0]?.contentRect; if (rect) setSize({ width: rect.width, height: rect.height }) })
    if (node) observer.observe(node)
    return () => { window.clearInterval(timer); observer.disconnect(); document.body.style.overflow = overflow; previousFocus?.focus() }
  }, [])
  const exit = onClose
  return createPortal(<div ref={root} className="assessment-projector" role="dialog" aria-modal="true" aria-label="Текущий срез" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); exit() }
    if (event.key === 'Tab') { const buttons = Array.from(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)') ?? []); const first = buttons[0], last = buttons[buttons.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() } }
  }}>
    <header className="assessment-projector-header"><div><h1>{title}</h1><p>{view === 'all' ? 'Подключились' : view === 'active' ? 'Выполняют' : 'Завершили'}: <b>{shown.length}</b> · С событиями: <b>{shown.filter(a=>a.violationsCount > 0).length}</b> · Страница скрыта: <b>{shown.filter(a=>a.status === 'active' && a.absence?.ongoing).length}</b></p></div>
      <div className="assessment-projector-controls">
        <label>Показать<select aria-label="Показать студентов" value={view} onChange={e=>{setView(e.target.value);setGroup('')}}><option value="all">Участники сеанса</option><option value="active">Выполняют сейчас</option><option value="submitted">Завершили · просмотр</option></select></label>
        <label>Группа<select aria-label="Группа проектора" value={group} onChange={e=>setGroup(e.target.value)}><option value="">Все группы</option>{[...new Set([...groups, ...(group ? [group] : [])])].map(g=><option key={g}>{g}</option>)}</select></label>
        <label>Колонки<select aria-label="Колонки проектора" value={columns} onChange={e=>setColumns(Number(e.target.value))}><option value={0}>Вместить всех</option>{[4,6,8,10,12,16].map(n=><option value={n} key={n}>{n}</option>)}</select></label>
        <button type="button" className="assessment-projector-close" ref={close} onClick={exit}>Закрыть</button>
      </div>
    </header>
    <div className={`assessment-projector-feed${stale ? ' stale' : ''}`} role="status"><span>{feedText}</span><button type="button" disabled={refreshing} onClick={onRefresh}>{refreshing ? 'Обновляем…' : 'Обновить'}</button><span>{'Участники выбранного сеанса · Фамилии А–Я'}</span></div>
    <div ref={grid} className="assessment-projector-grid" style={{ '--projector-columns': cols, '--projector-rows': rows, '--projector-scale': Math.max(.85, Math.min(1.5, (size.height / rows - 12) / 78, (size.width / cols - 20) / 150)) } as CSSProperties}>
      {!shown.length && <p className="assessment-projector-empty">{waiting || stale ? 'Ожидаем актуальный список студентов.' : `${view === 'all' ? 'В этом сеансе пока нет участников' : view === 'submitted' ? 'Завершённых работ пока нет' : 'Сейчас никто не выполняет срез'}${group ? ` в группе ${group}` : ''}.`}</p>}
      {shown.map(a => {
        const hidden = a.status === 'active' && a.absence?.ongoing, recent = a.status === 'active' && a.lastViolationAt && now - Date.parse(a.lastViolationAt) < 15000 && now >= Date.parse(a.lastViolationAt)
        return <article key={a.id} title={`Вариант ${a.student?.variantNumber ?? a.variantCode}; ${view === 'submitted' ? 'работа завершена' : hidden ? 'страница скрыта' : 'уход не зафиксирован'}; событий: ${a.eventsKnown === false ? 'данные ещё загружаются' : a.violationsCount}${recent ? '; новое событие' : ''}`} className={`assessment-projector-student${a.violationsCount || hidden ? ' warning' : ''}${hidden ? ' hidden-page' : ''}`}>
          <strong className="assessment-projector-lastname">{a.student?.lastName ?? 'Без имени'}</strong><span className="assessment-projector-firstname">{a.student?.firstName ?? ''}</span>
          <div className="assessment-projector-student-status">События: {a.eventsKnown === false ? '—' : a.violationsCount}</div>
        </article>
      })}
    </div>
  </div>, document.body)
}
