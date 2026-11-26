import { AssessmentPreparationGate } from './AssessmentPreparation'
import AssessmentPenaltyRules from './AssessmentPenaltyRules'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import StaticDeBroglie from './StaticDeBroglie'
import { useAuth } from '../context/AuthContext'
import { useApiClient } from '../lib/apiClient'
import { ASSESSMENT_GROUPS } from '../lib/monitorGrading'
import { useStudentProfile } from '../lib/studentProfile'
import '../styles/assessment-sessions.css'

type Student = { lastName: string; firstName: string; group: string; variantNumber?: number }
type Entry = { mode: 'session' | 'legacy'; phase: 'code' | 'waiting' | 'pending' | 'rejected' | 'closed' | 'active'; canPractice: boolean; serverNow: string; revealAt: string | null; released: boolean; participantId?: string; student?: Student; session?: { id: string; name: string; startsAt: string; endsAt: string }; error?: string }
export type SessionRunnerProps = { practice?: boolean; participantStudent?: Student; sessionDeadline?: { expiresAt: string; serverNow: string } }
export default function AssessmentSessionGate({ endpoint, title, children }: { endpoint: string; title?: { ru: string; kk: string }; children: (props: SessionRunnerProps) => ReactNode }) {
  const { isLoading } = useAuth()
  const { profile } = useStudentProfile()
  const { authFetch } = useApiClient()
  const [entry, setEntry] = useState<Entry | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const [practice, setPractice] = useState(false)
  const [language, setLanguage] = useState<'ru' | 'kk'>(() => localStorage.getItem('mechanics-assessment-language') === 'kk' ? 'kk' : 'ru')
  const kk = language === 'kk'
  const load = useCallback(async () => {
    const response = await authFetch(`${endpoint}?view=entry`)
    const payload = await response.json() as Entry
    if (!response.ok) throw Error(payload.error || 'Не удалось проверить допуск.')
    return payload
  }, [authFetch, endpoint])
  useEffect(() => {
    if (isLoading || practice || busy) return
    let live = true
    const update = () => { void load().then(payload => { if (live) { setEntry(previous => ({ ...payload, student: previous?.participantId === payload.participantId ? previous?.student ?? payload.student : payload.student })); setError('') } }).catch(reason => { if (live) setError(reason instanceof Error ? reason.message : 'Нет связи.') }) }
    update(); const timer = window.setInterval(update, 3000)
    return () => { live = false; window.clearInterval(timer) }
  }, [load, isLoading, practice, busy])
  const switchLanguage = (next: 'ru' | 'kk') => { localStorage.setItem('mechanics-assessment-language', next); setLanguage(next) }
  if (practice) return children({ practice: true })
  // Legacy mechanics and fixture previews retain their existing entry form.
  if (entry && entry.mode !== 'session') return children({})
  const withPreparation = (content: ReactNode) => {
    if (!entry?.participantId || !['waiting', 'pending', 'active'].includes(entry.phase)) return content
    const storageKey = `assessment-preparation:${endpoint}:${entry.participantId}`
    return <AssessmentPreparationGate key={storageKey} storageKey={storageKey} language={language}>{content}</AssessmentPreparationGate>
  }
  if (entry?.phase === 'active') return withPreparation(<div key={`${entry.participantId}:${entry.released}`}>{children({ participantStudent: entry.student, sessionDeadline: entry.session ? { expiresAt: entry.session.endsAt, serverNow: entry.serverNow } : undefined })}</div>)
  const date = (value: string) => new Date(value).toLocaleString(kk ? 'kk-KZ' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const releaseInfo = <div className="exam-entry-release"><h2>{kk ? 'Дұрыс жауаптар және талдау' : 'Правильные ответы и разбор'}</h2><p>{kk ? 'Қорытынды балл жұмысты тапсырғаннан кейін бірден көрінеді. Жауаптар мен талдау оқытушы белгілеген уақытта ашылады.' : 'Итоговый балл виден сразу после сдачи. Ответы и разбор откроются в срок, указанный преподавателем.'}</p>{entry?.revealAt ? <time dateTime={entry.revealAt}>{date(entry.revealAt)}</time> : <p>{kk ? 'Оқытушы ашылатын күнді кейінірек белгілейді.' : 'Дату открытия назначит преподаватель.'}</p>}</div>
  const split = entry?.phase === 'code'

  const subject = title?.[language] ?? (endpoint.includes('midterm') ? (kk ? 'Аралық бақылау' : 'Рубежный срез') : (kk ? 'Механика' : 'Механика'))
  return withPreparation(<main className={split ? 'exam-entry-page exam-entry-page--initial' : 'exam-entry-page'}>{split && <div className="exam-entry-atom-backdrop" aria-hidden="true"><StaticDeBroglie /></div>}<div className={split ? 'exam-entry-layout exam-entry-layout--split' : 'exam-entry-layout'}>
    {split && <aside className="exam-entry-intro" lang={kk ? 'kk' : 'ru'}>
      <span className="assessment-kicker">{kk ? 'Бақылау жұмысы' : 'Контрольный срез'}</span>
      <h2>{subject}</h2>
      <p>{kk ? 'Оқытушы берген кодты енгізіңіз. Жеке тапсырмалар ортақ старт кезінде ашылады.' : 'Введите код от преподавателя. Индивидуальные задания откроются в момент общего старта.'}</p>
      {releaseInfo}
    </aside>}
    <section className="exam-entry-card" lang={kk ? 'kk' : 'ru'}>
    <div className="exam-entry-header">
      <span className="assessment-kicker">{split ? (kk ? 'Сеансқа кіру' : 'Вход по коду') : title ? title[language] : kk ? 'Аралық бақылау' : 'Контрольный срез'}</span>
      <div className="exam-entry-language" role="group" aria-label={kk ? 'Тілді таңдау' : 'Выбор языка'}><button type="button" aria-pressed={!kk} onClick={() => switchLanguage('ru')}>Русский</button><button type="button" aria-pressed={kk} onClick={() => switchLanguage('kk')}>Қазақша</button></div>
    </div>
    <h1>{entry?.phase === 'pending' ? (kk ? 'Рұқсат күтілуде' : 'Ожидание допуска') : entry?.phase === 'waiting' ? (kk ? 'Күту залы' : 'Зал ожидания') : entry?.phase === 'closed' ? (kk ? 'Сеанс аяқталды' : 'Сеанс завершён') : entry?.phase === 'rejected' ? (kk ? 'Рұқсат берілмеді' : 'Допуск отклонён') : (kk ? 'Сеансқа кіру' : 'Вход в сеанс')}</h1>
    {error && <p className="exam-entry-notice exam-entry-notice--warning" role="alert">{error}</p>}
    {!entry && !error && <p>{kk ? 'Кіру мүмкіндігі тексерілуде…' : 'Проверяем доступ…'}</p>}
    {entry?.student && <div className="exam-entry-student"><strong>{entry.student.lastName} {entry.student.firstName}</strong><span>{kk ? 'ОП / топ' : 'ОП / группа'}: {entry.student.group}</span></div>}
    {entry?.session && <section className="exam-entry-session" aria-label={kk ? 'Сеанс туралы' : 'О сеансе'}>
      <h2>{entry.session.name}</h2>
      <dl><div><dt>{kk ? 'Басталуы' : 'Начало'}</dt><dd><time dateTime={entry.session.startsAt}>{date(entry.session.startsAt)}</time></dd></div><div><dt>{kk ? 'Аяқталуы' : 'Окончание'}</dt><dd><time dateTime={entry.session.endsAt}>{date(entry.session.endsAt)}</time></dd></div></dl>
    </section>}
    {(entry?.phase === 'code' || entry?.phase === 'waiting' || entry?.phase === 'pending') && <AssessmentPenaltyRules language={language} className="exam-entry-notice exam-entry-notice--warning" />}
    {entry?.phase === 'waiting' && <p className="exam-entry-notice">{kk ? 'Сіз тіркелдіңіз. Тапсырмалар ортақ старт кезінде автоматты түрде ашылады. Бетті ашық ұстаңыз.' : 'Вы зарегистрированы. Задания откроются автоматически в момент общего старта. Оставьте страницу открытой.'}</p>}
    {entry?.phase === 'pending' && <p className="exam-entry-notice">{kk ? 'Сіз старттан кейін кірдіңіз. Өтінім оқытушыға жіберілді. Рұқсат берілсе, тек қалған уақыт беріледі.' : 'Вы вошли после старта. Заявка отправлена преподавателю. При допуске будет доступно только оставшееся время.'}</p>}
    {entry?.phase === 'closed' && <p className="exam-entry-notice">{kk ? 'Бұл сеансқа жаңа қатысушылар қабылданбайды. Оқытушыға хабарласыңыз.' : 'Приём новых участников завершён. Обратитесь к преподавателю.'}</p>}
    {entry?.phase === 'rejected' && <div className="exam-entry-notice exam-entry-notice--rejected"><h2>{kk ? 'Не істеу керек?' : 'Что делать дальше?'}</h2><p>{kk ? 'Оқытушы бұл сеансқа кіруге рұқсат бермеді. Тапсырмалар қолжетімсіз. Егер бұл қате болса, оқытушыға хабарласыңыз.' : 'Преподаватель отклонил или отозвал допуск к этому сеансу. Задания недоступны. Если это ошибка, обратитесь к преподавателю.'}</p></div>}
    {(entry?.phase === 'rejected' || entry?.phase === 'closed') && entry.student && <section className="exam-entry-switch">
      <h2>{kk ? 'Басқа сеансқа кіру' : 'Войти в другой сеанс'}</h2>
      <p>{kk ? 'Оқытушы берген жаңа кодты енгізіңіз. Аты-жөніңіз бен ОП сақталады; бұрынғы сеанстағы рұқсат өзгермейді.' : 'Введите новый код от преподавателя. ФИО и ОП сохранятся; допуск в прежнем сеансе не изменится.'}</p>
      {switchError && <p className="exam-entry-notice exam-entry-notice--warning" role="alert">{switchError}</p>}
      <form onSubmit={async event => {
        event.preventDefault(); if (busy) return
        const code = String(new FormData(event.currentTarget).get('code') ?? '')
        setBusy(true); setSwitchError('')
        try {
          const response = await authFetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'joinSession', code, student: entry.student, language }) })
          const payload = await response.json() as Entry
          if (!response.ok) throw Error(payload.error || (kk ? 'Кіру мүмкін болмады.' : 'Не удалось войти.'))
          if (payload.participantId === entry.participantId) {
            setSwitchError(kk ? 'Бұл — бұрынғы сеанс. Басқа сеанстың кодын енгізіңіз.' : 'Это прежний сеанс. Введите код другого сеанса.')
          }
          setEntry(payload); setError('')
        } catch (reason) { setSwitchError(reason instanceof Error ? reason.message : 'Не удалось войти.') }
        finally { setBusy(false) }
      }}><label>{kk ? 'Жаңа сеанс коды' : 'Код нового сеанса'}<input name="code" required minLength={6} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={kk ? 'Мысалы: 482915' : 'Например: 482915'} /></label><button disabled={busy}>{busy ? '…' : (kk ? 'Басқа сеансқа кіру' : 'Войти в другой сеанс')}</button></form>
    </section>}
    {entry?.phase === 'code' && <>
      <form onSubmit={async event => {
        event.preventDefault(); if (busy) return
        const fields = new FormData(event.currentTarget), student = { lastName: String(fields.get('lastName')), firstName: String(fields.get('firstName')), group: String(fields.get('group')) }
        setBusy(true); setError('')
        try {
          const response = await authFetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'joinSession', code: String(fields.get('code')), student, language }) })
          const payload = await response.json() as Entry
          if (!response.ok) throw Error(payload.error || 'Не удалось войти.')
          localStorage.setItem('mechanics-assessment-student', JSON.stringify(student)); setEntry(payload)
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось войти.') }
        finally { setBusy(false) }
      }}><label>{kk ? 'Сеанс коды' : 'Код сеанса'}<input name="code" required minLength={6} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={kk ? 'Мысалы: 482915' : 'Например: 482915'} /></label><label>{kk ? 'Тегі' : 'Фамилия'}<input name="lastName" defaultValue={profile?.lastName} readOnly={!!profile} required minLength={2} maxLength={60} autoComplete="family-name" /></label><label>{kk ? 'Аты' : 'Имя'}<input name="firstName" defaultValue={profile?.firstName} readOnly={!!profile} required minLength={2} maxLength={60} autoComplete="given-name" /></label><label>{kk ? 'ОП / топ' : 'ОП / группа'}<select key={profile?.group ?? 'empty'} name="group" disabled={!!profile} required defaultValue={profile?.group ?? ''}><option value="" disabled>{kk ? 'ОП таңдаңыз' : 'Выберите ОП'}</option>{ASSESSMENT_GROUPS.map(group => <option key={group} value={group}>{group}</option>)}</select>{profile && <input type="hidden" name="group" value={profile.group} />}</label><button disabled={busy}>{busy ? '…' : (kk ? 'Кіру / рұқсат сұрау' : 'Войти / запросить допуск')}</button></form></>}
    {entry?.phase !== 'code' && releaseInfo}
    {entry?.canPractice && <button type="button" className="exam-entry-practice" onClick={() => setPractice(true)}>{kk ? 'Әкімшінің тест режимі' : 'Тестовый запуск администратора'}</button>}
  </section></div></main>)
}
