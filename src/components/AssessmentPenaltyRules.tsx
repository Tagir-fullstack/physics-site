import { STRICT_PENALTIES } from '../lib/assessmentPolicy'
import '../styles/assessment-penalty-rules.css'

export default function AssessmentPenaltyRules({ language, className = '' }: { language: 'ru' | 'kk'; className?: string }) {
  const kk = language === 'kk'
  const penaltyRows = kk ? [['exit', 'Сайттан / толық экраннан шығу'], ['selection', 'Шартты белгілеу'], ['context-menu', 'Контекстік мәзір'], ['copy', 'Көшіру'], ['cut', 'Қиып алу'], ['paste', 'Қою'], ['print-shortcut', 'Басып шығару']] : [['exit', 'Выход с сайта / из полного экрана'], ['selection', 'Выделение условия'], ['context-menu', 'Контекстное меню'], ['copy', 'Копирование'], ['cut', 'Вырезание'], ['paste', 'Вставка'], ['print-shortcut', 'Печать']]
  return <section className={`exam-penalty-rules ${className}`} aria-label={kk ? 'Айып ережелері' : 'Правила штрафов'}>
      <strong className="exam-penalty-rules-title">{kk ? 'Бірінші оқиғадан бастап айып' : 'Штрафы с первого события'}</strong>
      <dl>{penaltyRows.map(([event, label]) => <div key={event}><dt>{label}</dt><dd>−{STRICT_PENALTIES[event]} {kk ? 'п. т.' : 'п. п.'}</dd></div>)}</dl>
      <ul><li>{kk ? 'Айыптар 100 п. т. дейін қосылады. Қорытынды — кемінде 0%.' : 'Штрафы суммируются до 100 п. п. Итог — не ниже 0%.'}</li><li>{kk ? 'Оқытушы себебін көрсетіп айып қоса алады.' : 'Преподаватель может добавить штраф с причиной.'}</li></ul>
    </section>
}
