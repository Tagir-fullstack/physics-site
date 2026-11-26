import AssessmentPenaltyRules from '../components/AssessmentPenaltyRules';
import AssessmentPreparation from '../components/AssessmentPreparation';
import AssessmentCalculator from '../components/AssessmentCalculator';
import { EVENT_LABELS, assessmentEventCategory } from '../lib/assessmentPolicy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useQuizMode } from '../context/QuizModeContext';
import { useApiClient } from '../lib/apiClient';
import '../styles/mechanics-assessment.css';
import AssessmentSessionGate, { type SessionRunnerProps } from '../components/AssessmentSessionGate';
import MoleculeDiagram from '../components/MoleculeDiagram';

type Field = { id: string; label: string; unit: string; step: string };
type Task = {
  id: string;
  order: number;
  title: string;
  text: string;
  fields: Field[];
  kind?: 'numeric' | 'multiple'; points?: number; diagram?: 'molecule';
  options?: Array<{ id: string; text: string }>;
};
type Answers = Record<string, Record<string, string>>;
type StudentIdentity = { lastName: string; firstName: string; group: string; variantNumber?: number };
type PenaltyInfo = { manualPenaltyCount?: number; policyVersion?: number | null; penaltyPoints?: number; finalPercent?: number | null; waiverReason?: string | null };
type AssessmentLanguage = 'ru' | 'kk';
type ReadyResponse = { status: 'ready' };
type ActiveResponse = PenaltyInfo & {
  status: 'active';
  attemptId: string;
  variantCode: string;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  tasks: Task[];
  answers?: Answers;
  violationsCount: number;
  student?: StudentIdentity;
};
type SubmittedResponse = PenaltyInfo & {
  status: 'submitted';
  attemptId: string;
  variantCode: string;
  score: number;
  maxScore: number;
  correctness: boolean[];
  taskScores?: number[];
  taskMaxScores?: number[];
  taskLabels?: string[];
  review?: Array<{
    id: string; title: string; text: string; solution?: string;
    fields: Array<{ id: string; label: string; unit: string; submitted: string | number | null; expected: string | number; correct: boolean }>;
  }>;
  submittedAt: string;
  violationsCount: number;
  sources: string[];
  late?: boolean;
  canRestart: boolean;
  student?: StudentIdentity;
};
type SealedResponse = PenaltyInfo & { status: 'sealed'; answersAccess?: 'pro' | null; attemptId: string; student?: StudentIdentity; score: number; maxScore: number; late?: boolean; submittedAt: string; revealAt: string | null };
type AssessmentResponse = ReadyResponse | ActiveResponse | SubmittedResponse | SealedResponse | { status: 'locked' };

const STUDENT_STORAGE_KEY = 'mechanics-assessment-student';
const LANGUAGE_STORAGE_KEY = 'mechanics-assessment-language';
const emptyStudent: StudentIdentity = { lastName: '', firstName: '', group: '' };

const COPY = {
  ru: {
    loading: 'Подготавливаем контрольный срез…', completed: 'Работа завершена', scoreJoin: 'из',
    late: 'Время истекло до отправки: результат не засчитан.', saved: 'Ответы проверены и результат сохранён.',
    group: 'группа', task: 'Задача', correct: 'Верно', incorrect: 'Неверно', variant: 'Вариант',
    eventsRecorded: 'Зафиксировано событий', sources: 'Источники заданий после сдачи',
    kicker: 'Контрольный срез', introTitle: 'Механика', introMeta: '3 задачи · 50 минут', formTitle: 'Данные участника',
    introLead: 'У каждого участника — свой вариант. Укажите имя, фамилию и группу, чтобы начать. Регистрация не требуется.',
    lastName: 'Фамилия', firstName: 'Имя', groupLabel: 'Группа', lastNamePlaceholder: 'Иванов', firstNamePlaceholder: 'Иван', groupPlaceholder: 'В062',
    rules: ['Подготовьте бумагу и ручку. Калькулятор встроен в работу.', 'Не покидайте вкладку и полноэкранный режим.', 'Копирование, вставка и печать блокируются и фиксируются.', 'Введите только числа, единицы уже указаны рядом.', 'Отключите автоблокировку и переход экрана в сон на время работы. Таймер продолжает идти, даже если экран заблокирован.'],
    start: 'Начать срез', consent: 'Нажимая кнопку, вы подтверждаете самостоятельное выполнение.',
    penaltyRules: 'Штрафы: первый эпизод в каждой категории — предупреждение. Повторное скрытие страницы или выход из полного экрана: −1 п. п.; копирование, вырезание, вставка или печать: −2 п. п.',
    legacyRules: 'Эта попытка начата до введения штрафов. События фиксируются, но оценка не снижается.',
    eventWarning: 'Событие зафиксировано. Соблюдайте правила работы; повторные эпизоды могут снизить оценку.',
    deduction: 'Снижение', finalGrade: 'Итоговая оценка', penaltyWaived: 'Штрафы отменены преподавателем',
    remaining: 'Осталось', filled: 'Заполнено', events: 'События', fullscreen: 'На весь экран',
    heading: 'Решите задачи и запишите числовые ответы', headingLead: 'Промежуточные вычисления выполняйте на бумаге. Десятичную дробь можно вводить через точку или запятую.',
    check: 'Проверьте ответы', cannotChange: 'После отправки изменить их нельзя.', finish: 'Завершить работу',
    confirmation: 'Подтверждение', sendQuestion: 'Отправить ответы?', allFilled: 'Все поля заполнены.',
    filledFields: (count: number, total: number) => `Заполнено ${count} из ${total} полей.`,
    cannotReturn: 'После отправки вернуться к работе нельзя.', continue: 'Продолжить решение', sending: 'Отправляем…', send: 'Отправить',
    calculator: 'Калькулятор', close: 'Закрыть', trigNote: 'sin и cos — в градусах',
    retry: 'Пройти ещё раз', retrying: 'Создаём новый вариант…', retryError: 'Не удалось открыть новую попытку.',
    startError: 'Не удалось начать срез.', submitError: 'Не удалось отправить ответы.', fullscreenError: 'Полноэкранный режим не поддерживается этим браузером.',
    invalidResponse: (status: number) => `Сервер вернул некорректный ответ (HTTP ${status}). Обновите страницу.`,
    unavailable: (status: number) => `Сервис контрольного среза временно недоступен (HTTP ${status}).`,
    emptyResponse: (status: number) => `Сервер не вернул данные (HTTP ${status}). Обновите страницу.`,
  },
  kk: {
    loading: 'Бақылау жұмысы дайындалуда…', completed: 'Жұмыс аяқталды', scoreJoin: '/',
    late: 'Жіберу уақыты өтіп кетті: нәтиже есептелмеді.', saved: 'Жауаптар тексеріліп, нәтиже сақталды.',
    group: 'тобы', task: 'Есеп', correct: 'Дұрыс', incorrect: 'Қате', variant: 'Нұсқа',
    eventsRecorded: 'Тіркелген оқиғалар', sources: 'Тапсырғаннан кейінгі есептердің дереккөздері',
    kicker: 'Бақылау жұмысы', introTitle: 'Механика', introMeta: '3 есеп · 50 минут', formTitle: 'Қатысушы деректері',
    introLead: 'Әр қатысушыға жеке нұсқа беріледі. Бастау үшін атыңызды, тегіңізді және тобыңызды енгізіңіз. Тіркелу қажет емес.',
    lastName: 'Тегі', firstName: 'Аты', groupLabel: 'Тобы', lastNamePlaceholder: 'Иванов', firstNamePlaceholder: 'Иван', groupPlaceholder: 'В062',
    rules: ['Қағаз бен қалам дайындаңыз. Калькулятор жұмысқа кіріктірілген.', 'Қойындыдан және толық экран режимінен шықпаңыз.', 'Көшіру, қою және басып шығару бұғатталып, тіркеледі.', 'Тек сандарды енгізіңіз, өлшем бірліктері жанында көрсетілген.', 'Жұмыс кезінде экранның автоматты құлыпталуын және ұйқы режимін өшіріңіз. Экран құлыпталса да, уақыт санағы жалғасады.'],
    start: 'Бақылауды бастау', consent: 'Түймені басу арқылы жұмысты өз бетіңізше орындайтыныңызды растайсыз.',
    penaltyRules: 'Айыптар: әр санаттағы бірінші эпизод — ескерту. Бетті қайта жасыру немесе толық экраннан шығу: −1 пайыздық тармақ; көшіру, қиып алу, қою немесе басып шығару: −2 пайыздық тармақ.',
    legacyRules: 'Бұл әрекет айыптар енгізілгенге дейін басталған. Оқиғалар тіркеледі, бірақ баға төмендемейді.',
    eventWarning: 'Оқиға тіркелді. Жұмыс ережелерін сақтаңыз; қайталанған эпизодтар бағаны төмендетуі мүмкін.',
    deduction: 'Төмендеу', finalGrade: 'Қорытынды баға', penaltyWaived: 'Айыптарды оқытушы алып тастады',
    remaining: 'Қалды', filled: 'Толтырылды', events: 'Оқиғалар', fullscreen: 'Толық экран',
    heading: 'Есептерді шығарып, сандық жауаптарды жазыңыз', headingLead: 'Аралық есептеулерді қағазда орындаңыз. Ондық бөлшекті нүкте немесе үтір арқылы енгізуге болады.',
    check: 'Жауаптарды тексеріңіз', cannotChange: 'Жібергеннен кейін оларды өзгертуге болмайды.', finish: 'Жұмысты аяқтау',
    confirmation: 'Растау', sendQuestion: 'Жауаптарды жіберу керек пе?', allFilled: 'Барлық өріс толтырылды.',
    filledFields: (count: number, total: number) => `${total} өрістің ${count} толтырылды.`,
    cannotReturn: 'Жібергеннен кейін жұмысқа қайта оралу мүмкін емес.', continue: 'Шешуді жалғастыру', sending: 'Жіберілуде…', send: 'Жіберу',
    calculator: 'Калькулятор', close: 'Жабу', trigNote: 'sin және cos — градуспен',
    retry: 'Қайта өту', retrying: 'Жаңа нұсқа жасалуда…', retryError: 'Жаңа әрекетті ашу мүмкін болмады.',
    startError: 'Бақылау жұмысын бастау мүмкін болмады.', submitError: 'Жауаптарды жіберу мүмкін болмады.', fullscreenError: 'Бұл браузер толық экран режимін қолдамайды.',
    invalidResponse: (status: number) => `Сервер қате жауап қайтарды (HTTP ${status}). Бетті жаңартыңыз.`,
    unavailable: (status: number) => `Бақылау жұмысының қызметі уақытша қолжетімсіз (HTTP ${status}).`,
    emptyResponse: (status: number) => `Сервер дерек қайтармады (HTTP ${status}). Бетті жаңартыңыз.`,
  },
} as const;

function savedLanguage(): AssessmentLanguage {
  return localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'kk' ? 'kk' : 'ru';
}

function savedStudent(): StudentIdentity {
  try {
    const value = JSON.parse(localStorage.getItem(STUDENT_STORAGE_KEY) || 'null') as Partial<StudentIdentity> | null;
    return value && typeof value.lastName === 'string' && typeof value.firstName === 'string' && typeof value.group === 'string'
      ? { lastName: value.lastName, firstName: value.firstName, group: value.group }
      : emptyStudent;
  } catch {
    return emptyStudent;
  }
}

const completeStudent = (student: StudentIdentity) =>
  student.lastName.trim().length >= 2 && student.firstName.trim().length >= 2 && student.group.trim().length >= 1;

const canUseFullscreen = () => Boolean(document.fullscreenEnabled) &&
  !window.matchMedia('(max-width: 720px), (hover: none) and (pointer: coarse)').matches;

async function readAssessmentResponse(response: Response, language: AssessmentLanguage): Promise<AssessmentResponse> {
  const copy = COPY[language];
  const text = await response.text();
  let payload: (AssessmentResponse & { error?: string }) | null = null;
  if (text.trim()) {
    try {
      payload = JSON.parse(text) as AssessmentResponse & { error?: string };
    } catch {
      throw new Error(copy.invalidResponse(response.status));
    }
  }
  if (!response.ok) {
    throw new Error(payload?.error || copy.unavailable(response.status));
  }
  if (!payload) {
    throw new Error(copy.emptyResponse(response.status));
  }
  return payload;
}

const formatTime = (seconds: number) => {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
};



function AssessmentLanguageSwitch({
  language,
  onChange,
}: {
  language: AssessmentLanguage;
  onChange: (language: AssessmentLanguage) => void;
}) {
  return (
    <div className="assessment-language" role="group" aria-label="Тіл / Язык">
      <button type="button" className={language === 'ru' ? 'active' : ''} onClick={() => onChange('ru')}>Русский</button>
      <button type="button" className={language === 'kk' ? 'active' : ''} onClick={() => onChange('kk')}>Қазақша</button>
    </div>
  );
}

export default function MechanicsAssessment({ assessment = 'mechanics' }: { assessment?: 'mechanics' | 'midterm' | 'molecular' }) {
  return <AssessmentSessionGate title={assessment === 'molecular' ? { ru: 'Молекулярная физика', kk: 'Молекулалық физика' } : undefined} endpoint={assessment === 'molecular' ? '/api/molecular-assessment' : assessment === 'midterm' ? '/api/midterm-assessment' : '/api/mechanics-assessment'}>{props => <AssessmentRunner key={assessment} assessment={assessment} {...props} />}</AssessmentSessionGate>;
}
function AssessmentRunner({ assessment = 'mechanics', practice = false, participantStudent, sessionDeadline }: { assessment?: 'mechanics' | 'midterm' | 'molecular' } & SessionRunnerProps) {
  const midterm = assessment === 'midterm';
  const molecular = assessment === 'molecular';
  const endpoint = molecular ? '/api/molecular-assessment' : midterm ? '/api/midterm-assessment' : '/api/mechanics-assessment';
  const { user, isLoading: authLoading } = useAuth();
  const { authFetch: baseFetch } = useApiClient();
  const authFetch = useCallback((input: string, init: RequestInit = {}) => {
    if (!practice) return baseFetch(input, init);
    if (typeof init.body === 'string') return baseFetch(input, { ...init, body: JSON.stringify({ ...JSON.parse(init.body), practice: true }) });
    return baseFetch(`${input}${input.includes('?') ? '&' : '?'}practice=1`, init);
  }, [baseFetch, practice]);
  const { setQuizActive } = useQuizMode();
  const [language, setLanguage] = useState<AssessmentLanguage>(savedLanguage);
  const copy = midterm ? { ...COPY[language],
    introTitle: language === 'kk' ? 'Аралық бақылау' : 'Рубежный срез',
    introMeta: language === 'kk' ? '3 теория + 4 есеп · 50 минут · 8 балл' : '3 теории + 4 задачи · 50 минут · 8 баллов',
    heading: language === 'kk' ? '3 теориялық сұрақ және 4 есеп' : '3 вопроса теории и 4 задачи',
    headingLead: language === 'kk' ? 'Есептерге сандық жауап жазыңыз. Теорияда барлық дұрыс жауаптарды белгілеңіз. Есептің әр дұрыс өрісіне ішінара балл беріледі; теорияда тек толық дұрыс жиын есептеледі. Барлығы — 8 балл. Сандарды жүздікке дейін дөңгелектеңіз.' : 'В задачах введите числа, в теории отметьте все верные ответы. За верные поля задач начисляются частичные баллы; в теории засчитывается только точный набор. Всего — 8 баллов. Числа округляйте до сотых.',
  } : molecular ? { ...COPY[language],
    introTitle: language === 'kk' ? 'Молекулалық физика' : 'Молекулярная физика',
    introMeta: language === 'kk' ? '8 есеп · 50 минут · 4 балл' : '8 задач · 50 минут · 4 балла',
    heading: language === 'kk' ? 'Молекулалық физика' : 'Молекулярная физика',
    headingLead: language === 'kk' ? '8 есеп: қарапайымнан күрделіге дейін. Тек сан енгізіңіз; өлшем бірлігі өрісте көрсетілген. Дәлдік: кемінде 3 мәнді цифр, тексеру рұқсаты — 1% немесе 0,005. Барлығы — 4 балл.' : '8 задач от простых к сложным. Вводите только число в указанной единице, не менее 3 значащих цифр. Допуск проверки — 1% или 0,005. Всего — 4 балла.',
  } : COPY[language];
  const [data, setData] = useState<AssessmentResponse | null>(null);
  const [student, setStudent] = useState<StudentIdentity>(() => participantStudent ?? savedStudent());
  const studentRef = useRef<StudentIdentity>(student);
  const [answers, setAnswers] = useState<Answers>({});
  const answersRef = useRef<Answers>({});
  const [remaining, setRemaining] = useState(50 * 60);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const [violations, setViolations] = useState(0);
  const [penaltyPoints, setPenaltyPoints] = useState(0);
  const [eventWarning, setEventWarning] = useState<{ type: string; at: number } | null>(null);
  const [eventDelivery, setEventDelivery] = useState<'sending' | 'saved' | 'failed'>('sending');
  const autoSubmitted = useRef(false);
  const fullscreenWasUsed = useRef(false);
  const manualCount = useRef<number | null>(null);
  const visibilityEpisode = useRef<string | null>(null);
  const visibilityReturn = useRef<string | null>(null);
  const visibilityQueue = useRef<Promise<unknown>>(Promise.resolve());
  const lastEvent = useRef<Record<string, number>>({});
  const deadline = useRef(0);

  const active = data?.status === 'active' ? data : null;
  const submitted = data?.status === 'submitted' ? data : null;
  const rules = data && 'policyVersion' in data && data.policyVersion === 1 ? <p>{copy.penaltyRules}</p> : <AssessmentPenaltyRules language={language} />;
  const canRestart = Boolean(submitted?.canRestart);

  useEffect(() => {
    if (data?.status !== 'submitted' && data?.status !== 'sealed') return;
    // Wait for the result layout and quiz scroll lock to update.
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
    return () => window.cancelAnimationFrame(frame);
  }, [data?.status]);

  const changeLanguage = async (nextLanguage: AssessmentLanguage) => {
    if (nextLanguage === language) return;
    if (active) {
      try {
        const response = await authFetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'progress', answers, student: studentRef.current, language }),
        });
        if (!response.ok) throw new Error();
      } catch {
        setError(language === 'kk' ? 'Жауаптарды сақтау мүмкін болмады. Тілді ауыстырмас бұрын байланысты тексеріңіз.' : 'Не удалось сохранить ответы. Проверьте связь перед сменой языка.');
        return;
      }
    }
    localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    setLanguage(nextLanguage);
    setError('');
  };

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    if (sessionDeadline) deadline.current = Date.now() + Date.parse(sessionDeadline.expiresAt) - Date.parse(sessionDeadline.serverNow);
  }, [sessionDeadline]);

  useEffect(() => {
    if (!active || loading || submitting) return;
    const timer = window.setTimeout(() => {
      void authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'progress', answers, student: studentRef.current, language }),
      }).catch(() => setError(language === 'kk' ? 'Жауаптарды сақтау мүмкін болмады. Байланысты тексеріңіз.' : 'Не удалось сохранить ответы. Проверьте соединение.'));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [active, answers, authFetch, endpoint, language, loading, submitting]);

  useEffect(() => {
    studentRef.current = student;
  }, [student]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoading(true);
    const stored = participantStudent ?? savedStudent();
    const request = completeStudent(stored)
      ? authFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'resume', student: stored, language }),
        })
      : authFetch(`${endpoint}?lang=${language}`);
    request
      .then(async (response) => {
        const json = await readAssessmentResponse(response, language);
        if (!cancelled) {
          setData(json);
          if ('student' in json && json.student) {
            setStudent(json.student);
            studentRef.current = json.student;
            localStorage.setItem(STUDENT_STORAGE_KEY, JSON.stringify(json.student));
          }
          if (json.status === 'active') {
            setViolations(json.violationsCount || 0);
            setPenaltyPoints(json.penaltyPoints ?? 0);
            setAnswers(json.answers ?? {});
            answersRef.current = json.answers ?? {};
            deadline.current = Date.now() + new Date(json.expiresAt).getTime() - new Date(json.serverNow).getTime();
          }
        }
      })
      .catch((reason: Error) => !cancelled && setError(reason.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // Access checks refresh the auth user object on focus and every minute.
    // Resume only when the account itself changes, preserving unsaved input.
  }, [authFetch, authLoading, endpoint, user?.id, language, participantStudent]);

  useEffect(() => {
    setQuizActive(Boolean(active));
    return () => setQuizActive(false);
  }, [active, setQuizActive]);

  const start = async () => {
    setError('');
    setLoading(true);
    try {
      if (canUseFullscreen() && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        fullscreenWasUsed.current = true;
      }
    } catch {
      // Some mobile browsers do not expose fullscreen; the attempt can still start.
    }
    try {
      const response = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', student, language }),
      });
      const json = await readAssessmentResponse(response, language);
      setData(json);
      if (json.status === 'active') {
        setAnswers(json.answers ?? {});
        answersRef.current = json.answers ?? {};
        deadline.current = Date.now() + new Date(json.expiresAt).getTime() - new Date(json.serverNow).getTime();
      }
      localStorage.setItem(STUDENT_STORAGE_KEY, JSON.stringify(student));
      setViolations('violationsCount' in json ? json.violationsCount : 0);
      setPenaltyPoints('penaltyPoints' in json ? json.penaltyPoints ?? 0 : 0);
      setEventWarning(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.startError);
      if (document.fullscreenElement) void document.exitFullscreen();
    } finally {
      setLoading(false);
    }
  };

  const sendEvent = useCallback(
    (eventType: string, visibilityId?: string) => {
      if (!active) return;
      const now = Date.now();
      const category = assessmentEventCategory(eventType);
      if (!visibilityId && now - (lastEvent.current[category] || 0) < 1200) return;
      lastEvent.current[category] = now;
      const returning = eventType === 'tab-visible';
      if (!returning) { setViolations(count => count + 1); setEventWarning({ type: eventType, at: now }); setEventDelivery('sending'); }
      const request = () => authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'event', eventType, visibilityId, student: studentRef.current, language }),
        keepalive: true,
      }).then(async response => {
        if (!response.ok) throw new Error();
        const payload = await response.json() as PenaltyInfo & { violationsCount?: number };
        if (typeof payload.penaltyPoints === 'number') setPenaltyPoints(payload.penaltyPoints);
        if (!returning) setEventDelivery('saved');
        if (returning) { try { const key = `assessment-hidden:${active.attemptId}`; if (sessionStorage.getItem(key) === visibilityId) sessionStorage.removeItem(key); } catch { /* Storage unavailable. */ } }
      }).catch(() => { if (!returning) setEventDelivery('failed'); visibilityReturn.current = null; });
      if (visibilityId) visibilityQueue.current = visibilityQueue.current.then(request, request); else void request();
    },
    [active, authFetch, endpoint, language]
  );

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const response = await authFetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resume', student: studentRef.current, language }) });
        if (!response.ok) return;
        const payload = await response.json();
        if (cancelled) return;
        if (typeof payload.penaltyPoints === 'number') setPenaltyPoints(payload.penaltyPoints);
        if (typeof payload.manualPenaltyCount === 'number') {
          if (payload.manualPenaltyCount > (manualCount.current ?? active.manualPenaltyCount ?? 0)) { setEventWarning({ type: 'manual-penalty', at: Date.now() }); setEventDelivery('saved'); }
          manualCount.current = payload.manualPenaltyCount;
        }
        if (typeof payload.violationsCount === 'number') setViolations(payload.violationsCount);
      } catch { /* The visible save/event status handles connection failures. */ }
      finally { busy = false; }
    }, 3000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [active, authFetch, endpoint, language]);

  const submit = useCallback(
    async (automatic = false) => {
      if (!active || submitting || autoSubmitted.current) return;
      if (automatic) autoSubmitted.current = true;
      setSubmitting(true);
      setError('');
      try {
        const response = await authFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'submit', answers: answersRef.current, student: studentRef.current, language }),
        });
        const json = await readAssessmentResponse(response, language);
        setData(json);
        setConfirmSubmit(false);
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      } catch (reason) {
        autoSubmitted.current = false;
        setError(reason instanceof Error ? reason.message : copy.submitError);
      } finally {
        setSubmitting(false);
      }
    },
    [active, authFetch, endpoint, submitting, language, copy.submitError]
  );

  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) void submit(true);
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [active, submit]);

  useEffect(() => {
    if (!active) return;
    const key = `assessment-hidden:${active.attemptId}`;
    if (!visibilityEpisode.current && !visibilityReturn.current) { try { visibilityEpisode.current = sessionStorage.getItem(key); } catch { /* Storage unavailable. */ } }
    const onVisibility = () => {
      if (document.hidden) {
        if (!visibilityEpisode.current) {
          const id = crypto.randomUUID(); visibilityEpisode.current = id;
          try { sessionStorage.setItem(key, id); } catch { /* Storage unavailable. */ }
          sendEvent('tab-hidden', id);
        }
      } else if (visibilityEpisode.current && visibilityReturn.current !== visibilityEpisode.current) {
        const id = visibilityEpisode.current; visibilityReturn.current = id;
        visibilityEpisode.current = null;
        sendEvent('tab-visible', id);
      }
    };
    onVisibility();
    const onFullscreen = () => {
      const isFullscreen = Boolean(document.fullscreenElement);
      setFullscreen(isFullscreen);
      if (!isFullscreen && fullscreenWasUsed.current) sendEvent('fullscreen-exit');
      if (isFullscreen) fullscreenWasUsed.current = true;
    };
    const block = (event: Event, type: string) => {
      event.preventDefault();
      sendEvent(type);
    };
    const onSelection = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.toString().trim()) return;
      const node = selection.anchorNode;
      const element = node instanceof Element ? node : node?.parentElement;
      if (element?.closest('.assessment-task') && !element.closest('input, textarea, button')) { sendEvent('selection'); selection.removeAllRanges(); }
    };
    const onCopy = (event: ClipboardEvent) => block(event, 'copy');
    const onCut = (event: ClipboardEvent) => block(event, 'cut');
    const onPaste = (event: ClipboardEvent) => block(event, 'paste');
    const onContext = (event: MouseEvent) => block(event, 'context-menu');
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') block(event, 'print-shortcut');
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const onPopState = () => {
      sendEvent('navigation-attempt');
      window.history.pushState({ mechanicsAssessmentActive: true }, '');
    };
    window.history.pushState({ mechanicsAssessmentActive: true }, '');
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('pointerup', onSelection);
    document.addEventListener('keyup', onSelection);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onContext);
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('pointerup', onSelection);
      document.removeEventListener('keyup', onSelection);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
    };
  }, [active, sendEvent]);

  const answeredFields = useMemo(() => {
    if (!active) return 0;
    return active.tasks.reduce(
      (sum, task) => sum + task.fields.filter((field) => answers[task.id]?.[field.id]?.trim()).length,
      0
    );
  }, [active, answers]);
  const totalFields = active?.tasks.reduce((sum, task) => sum + task.fields.length, 0) ?? 0;

  const enterFullscreen = async () => {
    if (!canUseFullscreen()) return;
    try {
      await document.documentElement.requestFullscreen();
      fullscreenWasUsed.current = true;
    } catch {
      setError(copy.fullscreenError);
    }
  };

  const restart = async () => {
    if (!submitted?.student || restarting) return;
    setRestarting(true);
    setError('');
    try {
      const response = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restart', student: submitted.student, language }),
      });
      const json = await readAssessmentResponse(response, language);
      setAnswers({});
      answersRef.current = {};
      autoSubmitted.current = false;
      setViolations(0);
      setData(json);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.retryError);
    } finally {
      setRestarting(false);
    }
  };

  if (loading || authLoading) {
    return <main className="assessment-shell"><div className="assessment-loading">{copy.loading}</div></main>;
  }

  if (data?.status === 'sealed' || data?.status === 'locked') {
    return <main className="assessment-shell"><section className="assessment-result">
      <AssessmentLanguageSwitch language={language} onChange={changeLanguage} />
      {data.status === 'sealed' && <>
        <span className="assessment-kicker">{copy.finalGrade}</span>
        <h1>{data.policyVersion ? `${data.finalPercent ?? 0}%` : `${data.score} ${copy.scoreJoin} ${data.maxScore}`}</h1>
        {midterm && <p>{copy.finalGrade}: <strong>{Math.round((data.finalPercent ?? data.score / data.maxScore * 100) * .8) / 10} / 8</strong></p>}
        {molecular && <p>{copy.finalGrade}: <strong>{Math.round((data.finalPercent ?? data.score / data.maxScore * 100) * data.maxScore) / 100} / {data.maxScore}</strong></p>}
        {Boolean(data.policyVersion) && <p>{data.score} {copy.scoreJoin} {data.maxScore} · {language === 'kk' ? 'балл' : 'баллов'}</p>}
        <p>{data.late ? copy.late : copy.saved}</p>
        {Boolean(data.policyVersion) && <div className="assessment-policy-note"><p>{copy.deduction}: {data.penaltyPoints ?? 0} п. п.</p>{data.waiverReason && <p>{copy.penaltyWaived}: {data.waiverReason}</p>}</div>}
      </>}
      {data.status === 'locked' && <h1>{language === 'kk' ? 'Кіру жабық' : 'Доступ закрыт'}</h1>}
      <p>{data.status==='sealed'&&data.answersAccess==='pro'?(language==='kk'?'Basic және Lite тарифтерінде тек қорытынды баға қолжетімді.':'В Basic и Lite доступна только итоговая оценка.'):(language === 'kk' ? 'Тапсырмалар, дұрыс жауаптар және талдау оқытушы белгілеген уақытқа дейін жабық.' : 'Задания, правильные ответы и разбор закрыты до срока, указанного преподавателем.')}</p>
      {data.status === 'sealed' && data.student && <p>{data.student.lastName} {data.student.firstName} · {data.student.group}</p>}
      {data.status === 'sealed' && data.answersAccess!=='pro' && data.revealAt && <div className="assessment-release-date">
        <span>{language === 'kk' ? 'Дұрыс жауаптар және талдау ашылады' : 'Правильные ответы и разбор откроются'}</span>
        <time dateTime={data.revealAt}>{new Date(data.revealAt).toLocaleDateString(language === 'kk' ? 'kk-KZ' : 'ru-RU')} · {new Date(data.revealAt).toLocaleTimeString(language === 'kk' ? 'kk-KZ' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })}</time>
      </div>}
      {data.status === 'sealed' && data.answersAccess!=='pro' && !data.revealAt && <p>{language === 'kk' ? 'Оқытушы ашылатын күнді кейінірек белгілейді.' : 'Преподаватель назначит дату открытия позже.'}</p>}
    </section></main>;
  }

  if (submitted) {
    return (
      <main className="assessment-shell">
        <section className="assessment-result">
          <AssessmentLanguageSwitch language={language} onChange={changeLanguage} />
          <span className="assessment-kicker">{copy.completed}</span>
          <h1>{submitted.policyVersion ? `${submitted.finalPercent ?? 0}%` : `${submitted.score} ${copy.scoreJoin} ${submitted.maxScore}`}</h1>
          {midterm && <p>{copy.finalGrade}: <strong>{Math.round((submitted.finalPercent ?? submitted.score / 8 * 100) * .8) / 10} / 8</strong></p>}
          {molecular && <p>{copy.finalGrade}: <strong>{Math.round((submitted.finalPercent ?? submitted.score / submitted.maxScore * 100) * submitted.maxScore) / 100} / {submitted.maxScore}</strong></p>}
          {Boolean(submitted.policyVersion) && <p>{submitted.score} {copy.scoreJoin} {submitted.maxScore} · {midterm || molecular ? (language === 'kk' ? 'балл' : 'баллов') : copy.task.toLocaleLowerCase()}</p>}
          <p className="assessment-result-lead">
            {submitted.late ? copy.late : copy.saved}
          </p>
          <div className="assessment-policy-note">
            {submitted.policyVersion ? <><p>{copy.finalGrade}: <b>{submitted.finalPercent ?? 0}%</b> · {copy.deduction}: {submitted.penaltyPoints ?? 0} п. п.</p>{submitted.waiverReason && <p>{copy.penaltyWaived}: {submitted.waiverReason}</p>}{rules}</> : <p>{copy.legacyRules}</p>}
          </div>
          {submitted.student && (
            <p className="assessment-student-summary">
              {submitted.student.lastName} {submitted.student.firstName} · {copy.group} {submitted.student.group}
            </p>
          )}
          <div className="assessment-result-grid">
            {submitted.correctness.map((correct, index) => (
              <div className={correct ? 'result-task correct' : 'result-task incorrect'} key={index}>
                <span className="assessment-result-number" aria-hidden="true">{index + 1}</span><strong className="assessment-result-status">{submitted.taskLabels?.[index] ?? `${copy.task} ${index + 1}`}: {correct ? copy.correct : (submitted.taskScores?.[index] ?? 0) > 0 ? (language === 'kk' ? 'Ішінара' : 'Частично') : copy.incorrect}</strong>
                <span className="assessment-result-caption" aria-hidden="true">{correct ? copy.correct : (submitted.taskScores?.[index] ?? 0) > 0 ? (language === 'kk' ? 'Ішінара' : 'Частично') : copy.incorrect}</span>
                {submitted.taskScores && <small>{submitted.taskScores[index]} / {submitted.taskMaxScores?.[index]}</small>}
              </div>
            ))}
          </div>
          {submitted.review && <section className="assessment-answer-review" aria-labelledby="answer-review-title">
            <h2 id="answer-review-title">{language === 'kk' ? 'Дұрыс жауаптар' : 'Правильные ответы'}</h2>
            {submitted.review.map(task => <article key={task.id}>
              <h3>{task.title}</h3>
              <p>{task.text}</p>
              <dl>{task.fields.map(field => <div key={field.id} className={field.correct ? 'answer-correct' : 'answer-incorrect'}>
                <dt>{field.label}</dt>
                <dd><span>{language === 'kk' ? 'Сіздің жауабыңыз' : 'Ваш ответ'}: </span>{field.submitted === null || String(field.submitted).trim() === '' ? (language === 'kk' ? 'Жауап жоқ' : 'Нет ответа') : `${field.submitted}${field.unit ? ` ${field.unit}` : ''}`}</dd>
                <dd className="assessment-answer-expected">{field.id === 'selection' && field.correct
                  ? (language === 'kk' ? 'Сіздің жауабыңыз дұрыс' : 'Ваш ответ правильный')
                  : <><span>{language === 'kk' ? 'Дұрыс жауап' : 'Правильный ответ'}: </span>{typeof field.expected === 'number' ? field.expected.toLocaleString(language === 'kk' ? 'kk-KZ' : 'ru-RU', { maximumFractionDigits: 6 }) : field.expected}{field.unit && ` ${field.unit}`}</>}</dd>
              </div>)}</dl>
              {task.solution && <p className="assessment-worked-solution"><strong>{language === 'kk' ? 'Шешуі: ' : 'Решение: '}</strong>{task.solution}</p>}
            </article>)}
          </section>}
          <div className="assessment-result-meta">
            <span>{copy.variant}: <strong>{submitted.student?.variantNumber ?? submitted.variantCode}</strong></span>
            <span>{copy.eventsRecorded}: <strong>{submitted.violationsCount}</strong></span>
          </div>
          <p className="assessment-source">{copy.sources}: Чертов А. Г., Воробьёв А. А. — {submitted.sources.join(', ')}.{midterm && (language === 'kk' ? ' Теориялық сұрақтар берілген RU/ҚАЗ дәрістері негізінде құрастырылған.' : ' Теоретические вопросы составлены по предоставленным лекциям RU/ҚАЗ.')}</p>
          {error && <p className="assessment-error">{error}</p>}
          {canRestart && submitted.student && (
            <button className="assessment-primary assessment-restart" type="button" onClick={restart} disabled={restarting}>
              {restarting ? copy.retrying : copy.retry}
            </button>
          )}
        </section>
      </main>
    );
  }

  if (!active) {
    return (
      <main className="assessment-shell">
        <section className="assessment-intro assessment-entry">
          <AssessmentLanguageSwitch language={language} onChange={changeLanguage} />
          <div className="assessment-entry-grid">
          <div className="assessment-entry-description">
          <span className="assessment-kicker">{copy.kicker}</span>
          <h1>{copy.introTitle}</h1>
          <p className="assessment-entry-meta">{copy.introMeta}</p>
          <p className="assessment-intro-lead">{copy.introLead}</p>
          <div className="assessment-rules">
            {copy.rules.map((rule, index) => <div key={rule}><strong>{String(index + 1).padStart(2, '0')}</strong><span>{index === 2 ? <b>{rule}</b> : rule}</span></div>)}
          </div>
          <div className="assessment-policy-note">{rules}</div>
          </div>
          <div className="assessment-entry-form">
          <h2>{copy.formTitle}</h2>
          <div className="assessment-student-form">
            <label>
              <span>{copy.lastName}</span>
              <input
                autoComplete="family-name"
                maxLength={60}
                value={student.lastName}
                onChange={(event) => setStudent((current) => ({ ...current, lastName: event.target.value }))}
                placeholder={copy.lastNamePlaceholder}
              />
            </label>
            <label>
              <span>{copy.firstName}</span>
              <input
                autoComplete="given-name"
                maxLength={60}
                value={student.firstName}
                onChange={(event) => setStudent((current) => ({ ...current, firstName: event.target.value }))}
                placeholder={copy.firstNamePlaceholder}
              />
            </label>
            <label>
              <span>{copy.groupLabel}</span>
              <input
                autoComplete="organization-title"
                maxLength={32}
                value={student.group}
                onChange={(event) => setStudent((current) => ({ ...current, group: event.target.value }))}
                placeholder={copy.groupPlaceholder}
              />
            </label>
          </div>
          {error && <p className="assessment-error">{error}</p>}
          <button className="assessment-primary" onClick={() => setPreparing(true)} disabled={loading || !completeStudent(student)}>{copy.start}</button>
          <small>{copy.consent}</small>
          {preparing && <AssessmentPreparation language={language} onConfirm={() => { setPreparing(false); void start(); }} />}
          </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="assessment-shell assessment-shell--active">
      <div className="assessment-watermark" aria-hidden="true">
        {Array.from({ length: 18 }, (_, index) => (
          <span key={index}>
            {active.student?.variantNumber ?? active.variantCode} · {active.student ? `${active.student.lastName} ${active.student.firstName} · ${active.student.group}` : user?.email}
          </span>
        ))}
      </div>
      <section className="assessment-topbar">
        <div><span>{copy.variant}</span><strong>{active.student?.variantNumber ?? active.variantCode}</strong></div>
        <div className={remaining < 300 ? 'assessment-timer urgent' : 'assessment-timer'}><span>{copy.remaining}</span><strong>{formatTime(remaining)}</strong></div>
        <div><span>{copy.filled}</span><strong>{answeredFields}/{totalFields}</strong></div>
        <div><span>{copy.events}</span><strong>{violations}</strong></div>
        <AssessmentLanguageSwitch language={language} onChange={changeLanguage} />
        {!fullscreen && document.fullscreenEnabled && <button className="assessment-fullscreen-button" onClick={enterFullscreen}>{copy.fullscreen}</button>}
      </section>

      <header className="assessment-heading">
        <span className="assessment-kicker">{copy.kicker}</span>
        <h1>{copy.heading}</h1>
        <p>{copy.headingLead}</p>
      </header>

      <section className="assessment-tasks">
        <div className="assessment-policy-note" role={eventWarning ? 'status' : undefined}>
          {active.policyVersion ? rules : <p>{copy.legacyRules}</p>}
          {Boolean(active.policyVersion) && <p>{copy.deduction}: <b>{penaltyPoints} п. п.</b></p>}
        </div>
        {active.tasks.map((task) => (
          <article className="assessment-task" key={task.id}>
            <div className="assessment-task-number">{String(task.kind === 'multiple' ? task.order - 5 : task.order).padStart(2, '0')}</div>
            <div className="assessment-task-content">
              <span className="assessment-task-level">{task.kind === 'multiple' ? (language === 'kk' ? 'Теория' : 'Теория') : copy.task} {task.kind === 'multiple' ? task.order - 5 : task.order}{task.points !== undefined && ` · ${task.points} ${language === 'kk' || task.points === 1 ? 'балл' : 'балла'}`}</span>
              <h2>{task.title}</h2>
              <p>{task.text}</p>
              {task.diagram === 'molecule' && <MoleculeDiagram />}
              {task.kind === 'multiple' ? <fieldset className="assessment-options">
                <legend>{language === 'kk' ? 'Барлық дұрыс жауаптарды таңдаңыз' : 'Выберите все верные ответы'}</legend>
                {task.options?.map(option => <label key={option.id}>
                  <input type="checkbox" checked={(answers[task.id]?.selection ?? '').split(',').includes(option.id)}
                    onChange={e => setAnswers(current => {
                      const selected = new Set((current[task.id]?.selection ?? '').split(',').filter(Boolean));
                      if (e.target.checked) selected.add(option.id); else selected.delete(option.id);
                      return { ...current, [task.id]: { selection: [...selected].sort().join(',') } };
                    })} />
                  <span>{option.text}</span>
                </label>)}
              </fieldset> : <div className="assessment-fields">
                {task.fields.map((field) => (
                  <label key={field.id}>
                    <span>{field.label}</span>
                    <div className="assessment-input-wrap">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={answers[task.id]?.[field.id] ?? ''}
                        onChange={(event) => setAnswers((current) => ({
                          ...current,
                          [task.id]: { ...current[task.id], [field.id]: event.target.value.replace(/[^0-9.,+-]/g, '') },
                        }))}
                        aria-label={`${field.label}, ${field.unit}`}
                      />
                      {field.unit && <span>{field.unit}</span>}
                    </div>
                  </label>
                ))}
              </div>}
            </div>
          </article>
        ))}
      </section>

      {error && <p className="assessment-error">{error}</p>}
      <div className="assessment-submit-row">
        <div><span>{copy.check}</span><small>{copy.cannotChange}</small></div>
        <button className="assessment-primary" onClick={() => setConfirmSubmit(true)} disabled={submitting}>{copy.finish}</button>
      </div>

      {eventWarning && <aside className="assessment-event-alert" role="alert" key={eventWarning.at}>
        <strong>{language === 'kk' ? 'НАЗАР АУДАРЫҢЫЗ: ЕРЕЖЕ БҰЗУ ОҚИҒАСЫ' : 'ВНИМАНИЕ: СОБЫТИЕ НАРУШЕНИЯ'}</strong>
        <p>{EVENT_LABELS[language][eventWarning.type as keyof typeof EVENT_LABELS.ru] ?? eventWarning.type}</p>
        <p>{eventDelivery === 'failed' ? (language === 'kk' ? 'Сервермен байланыс жоқ. Оқытушыға хабарласыңыз.' : 'Нет подтверждения сервера. Сообщите преподавателю о сбое связи.') : eventDelivery === 'sending' ? (language === 'kk' ? 'Серверге жіберілуде…' : 'Отправляем событие преподавателю…') : (language === 'kk' ? 'Оқиға журналда сақталды.' : 'Событие сохранено в журнале преподавателя.')}</p>
        <b>{copy.deduction}: −{penaltyPoints} {language === 'kk' ? 'п. т.' : 'п. п.'}</b>
        <button type="button" onClick={() => setEventWarning(null)}>{language === 'kk' ? 'Түсіндім, жалғастыру' : 'Понятно, продолжить работу'}</button>
      </aside>}
      <AssessmentCalculator language={language} />

      {confirmSubmit && (
        <div className="assessment-modal" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div>
            <span className="assessment-kicker">{copy.confirmation}</span>
            <h2 id="submit-title">{copy.sendQuestion}</h2>
            <p>{answeredFields < totalFields ? copy.filledFields(answeredFields, totalFields) : copy.allFilled} {copy.cannotReturn}</p>
            <p>{active.policyVersion ? `${copy.deduction}: ${penaltyPoints} п. п. (макс. 100).` : copy.legacyRules}</p>
            <div className="assessment-modal-actions">
              <button onClick={() => setConfirmSubmit(false)} disabled={submitting}>{copy.continue}</button>
              <button className="assessment-primary" onClick={() => void submit(false)} disabled={submitting}>{submitting ? copy.sending : copy.send}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
