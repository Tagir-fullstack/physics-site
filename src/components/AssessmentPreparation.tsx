import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import '../styles/assessment-preparation.css'

type Language = 'ru' | 'kk'
export default function AssessmentPreparation({ language, onConfirm }: { language: Language; onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [checked, setChecked] = useState(false)
  const kk = language === 'kk'
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    heading.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { node?.close(); document.body.style.overflow = previousOverflow }
  }, [])
  return createPortal(<dialog ref={dialog} className="assessment-preparation" aria-labelledby="assessment-preparation-title" aria-describedby="assessment-preparation-rule" lang={language} onCancel={event => event.preventDefault()}>
    <div className="assessment-preparation-content">
      <svg className="assessment-preparation-icon" width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M10.3 3.7 2.5 17.2A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.8L13.7 3.7a2 2 0 0 0-3.4 0Z"/><path d="M12 8v5m0 3v.5"/></svg>
      <span className="assessment-preparation-kicker">{kk ? 'СЫНАҚ АЛДЫНДА МІНДЕТТІ' : 'ОБЯЗАТЕЛЬНО ПЕРЕД СРЕЗОМ'}</span>
      <h1 id="assessment-preparation-title" ref={heading} tabIndex={-1}>{kk ? 'Экранның автоматты құлыпталуын өшіріңіз' : 'Отключите автоблокировку экрана'}</h1>
      <p>{kk ? 'Телефон баптауларын қазір ашып, экранның автоматты сөнуін өшіріңіз немесе ең ұзақ уақытты таңдаңыз. Содан кейін осы бетке оралыңыз.' : 'Сейчас откройте настройки телефона и отключите автоматическое выключение экрана или выберите максимальное время. Затем вернитесь на эту страницу.'}</p>
      <div id="assessment-preparation-rule" className="assessment-preparation-rule">
        <strong>{kk ? 'Сынақ кезінде сайттан кез келген шығу көшіру болып есептеледі.' : 'Во время среза любой выход с сайта считается списыванием.'}</strong>
        <p>{kk ? 'Басқа қолданбаға не қойындыға ауысу, браузерді жию және экранды құлыптау, соның ішінде автоматты құлыпталу — ереже бұзу. Оқиғалар тіркеліп, сынақ ережелеріне сәйкес айып қолданылады.' : 'Переключение приложения или вкладки, сворачивание браузера и блокировка экрана, в том числе автоматическая, — нарушение. События фиксируются, штраф начисляется по правилам среза.'}</p>
      </div>
      <p className="assessment-preparation-swipe">{kk ? 'Калькуляторды тек «Жабу» батырмасымен жабыңыз. Свайп сайттан шығарып, айыпқа әкелуі мүмкін.' : 'Калькулятор закрывайте кнопкой «Закрыть». Свайп может вывести с сайта и привести к штрафу.'}</p>
      <label className="assessment-preparation-check"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)}/><span>{kk ? 'Автоматты құлыпталуды өшірдім немесе ең ұзақ уақытты қойдым. Ережелерді түсіндім.' : 'Автоблокировка отключена или выставлено максимальное время. Правила понятны.'}</span></label>
      <button type="button" className="assessment-preparation-confirm" disabled={!checked} onClick={onConfirm}>{kk ? 'Ережелерді қабылдаймын, жалғастыру' : 'Принимаю правила, продолжить'}</button>
    </div>
  </dialog>, document.body)
}

// Remember only this participant's preparation in this browser tab. A new
// session/participant must confirm again; resuming does not interrupt the exam.
export function AssessmentPreparationGate({ storageKey, language, children }: { storageKey: string; language: Language; children: ReactNode }) {
  const [confirmed, setConfirmed] = useState(() => {
    try { return sessionStorage.getItem(storageKey) === 'confirmed' } catch { return false }
  })
  if (confirmed) return children
  return <AssessmentPreparation language={language} onConfirm={() => {
    try { sessionStorage.setItem(storageKey, 'confirmed') } catch { /* In-memory confirmation still works. */ }
    setConfirmed(true)
  }}/>
}
