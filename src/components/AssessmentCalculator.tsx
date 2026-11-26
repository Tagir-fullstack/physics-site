import { useId, useRef, useState } from 'react';
type AssessmentLanguage = 'ru' | 'kk';
type CalculatorOperation = '+' | '−' | '×' | '÷' | null;

export default function AssessmentCalculator({ language }: { language: AssessmentLanguage }) {
  const copy = language === 'kk' ? { close: 'Жабу', calculator: 'Калькулятор', trigNote: 'sin және cos — градуспен' } : { close: 'Закрыть', calculator: 'Калькулятор', trigNote: 'sin и cos — в градусах' };
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = () => { setOpen(false); toggle.current?.focus({ preventScroll: true }); };
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState<number | null>(null);
  const [operation, setOperation] = useState<CalculatorOperation>(null);
  const [replaceDisplay, setReplaceDisplay] = useState(false);
  const [operandEntered, setOperandEntered] = useState(false);

  const [history, setHistory] = useState<string[]>([]);
  const [calculationError, setCalculationError] = useState(false);
  const record = (expression: string, result: number) => setHistory(items => [`${expression} = ${Number.isFinite(result) ? String(Number(result.toPrecision(12))).replace('.', ',') : (language === 'kk' ? 'Қате' : 'Ошибка')}`, ...items].slice(0, 20));
  const value = () => Number(display.replace(',', '.')) || 0;
  const show = (next: number) => {
    if (!Number.isFinite(next)) { setCalculationError(true); setStored(null); setOperation(null); setReplaceDisplay(true); return false; }
    setCalculationError(false);
    const safe = Number(next.toPrecision(12));
    setDisplay(String(safe).replace('.', ','));
    return true;
  };
  const apply = (left: number, right: number, op: CalculatorOperation) => {
    if (op === '+') return left + right;
    if (op === '−') return left - right;
    if (op === '×') return left * right;
    if (op === '÷') return left / right;
    return right;
  };
  const digit = (symbol: string) => {
    setOperandEntered(true);
    setCalculationError(false);
    if (replaceDisplay || calculationError || display === '0') {
      setDisplay(symbol);
      setReplaceDisplay(false);
    } else if (display.length < 16) {
      setDisplay(display + symbol);
    }
  };
  const decimal = () => {
    setOperandEntered(true);
    setCalculationError(false);
    if (replaceDisplay || calculationError) {
      setDisplay('0,');
      setReplaceDisplay(false);
    } else if (!display.includes(',')) {
      setDisplay(`${display},`);
    }
  };
  const chooseOperation = (nextOperation: Exclude<CalculatorOperation, null>) => {
    if (calculationError) return;
    if (stored !== null && operation && !operandEntered) { setOperation(nextOperation); return; }
    const current = value();
    if (stored !== null && operation && operandEntered) {
      const result = apply(stored, current, operation);
      record(`${stored} ${operation} ${display}`, result);
      if (!show(result)) return;
      setStored(result);
    } else {
      setStored(current);
    }
    setOperation(nextOperation);
    setOperandEntered(false);
    setReplaceDisplay(true);
  };
  const equals = () => {
    if (calculationError || stored === null || !operation || !operandEntered) return;
    const result = apply(stored, value(), operation);
    record(`${stored} ${operation} ${display}`, result);
    show(result);
    setStored(null);
    setOperation(null);
    setReplaceDisplay(true);
  };
  const unary = (kind: 'sqrt' | 'square' | 'sin' | 'cos') => {
    if (calculationError) return;
    const current = value();
    const result = kind === 'sqrt' ? Math.sqrt(current) : kind === 'square' ? current ** 2 : kind === 'sin' ? Math.sin(current * Math.PI / 180) : Math.cos(current * Math.PI / 180);
    record(`${kind === 'sqrt' ? '√' : kind === 'square' ? 'x²' : kind}(${display})`, result);
    if (show(result)) { setReplaceDisplay(true); setOperandEntered(true); }

  };
  const clear = () => {
    setCalculationError(false);
    setOperandEntered(false);
    setDisplay('0');
    setStored(null);
    setOperation(null);
    setReplaceDisplay(false);
  };

  return (
    <div className={`assessment-calculator${open ? ' open' : ''}`} onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }}>
      <button
        ref={toggle}
        className="assessment-calculator-toggle"
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        {open ? (language === 'kk' ? '× Калькуляторды жабу' : '× Закрыть калькулятор') : copy.calculator}
      </button>
      {open && (
        <div className="assessment-calculator-panel" id={panelId} role="region" aria-label={copy.calculator}>
          <div className="assessment-calculator-title">
            <div><span>{copy.calculator}</span><small>{copy.trigNote}</small></div>
            <button className="assessment-calculator-close" type="button" onClick={close} aria-label={language === 'kk' ? 'Калькуляторды жабу' : 'Закрыть калькулятор'}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14" fill="none" stroke="currentColor" strokeWidth="2"/></svg>{copy.close}</button>
          </div>
          <p className="assessment-calculator-warning"><strong>{language === 'kk' ? 'Свайппен жаппаңыз!' : 'Не закрывайте свайпом!'}</strong> {language === 'kk' ? '«Жабу» батырмасын басыңыз.' : 'Нажмите кнопку «Закрыть».'}</p>
          <div className="assessment-calculator-expression" aria-live="polite">{stored !== null && operation ? `${String(stored).replace('.', ',')} ${operation} ${!operandEntered ? '…' : display}` : '\u00a0'}</div>
          <output aria-live="polite" data-error={calculationError || undefined}>{calculationError ? (language === 'kk' ? 'Қате: C басыңыз' : 'Ошибка: нажмите C') : display}</output>
          <div className="assessment-calculator-keys">
            <div className="assessment-calculator-scientific">
              <button type="button" onClick={clear}>C</button>
              <button type="button" aria-label={language === 'kk' ? 'Соңғы цифрды өшіру' : 'Удалить последнюю цифру'} onClick={() => { if (calculationError) { clear(); return; } if (replaceDisplay) return; setDisplay(current => current.length > 1 && !(current.length === 2 && current.startsWith('-')) ? current.slice(0, -1) : '0'); }}>⌫</button>
              <button type="button" onClick={() => unary('sqrt')}>√</button>
              <button type="button" onClick={() => unary('square')}>x²</button>
              <button type="button" onClick={() => unary('sin')}>sin</button>
              <button type="button" onClick={() => unary('cos')}>cos</button>
            </div>
            <div className="assessment-calculator-numeric">
              {[7, 8, 9].map(number => <button type="button" key={number} onClick={() => digit(String(number))}>{number}</button>)}
              <button type="button" className="operator" aria-pressed={operation === '÷'} onClick={() => chooseOperation('÷')}>÷</button>
              {[4, 5, 6].map(number => <button type="button" key={number} onClick={() => digit(String(number))}>{number}</button>)}
              <button type="button" className="operator" aria-pressed={operation === '×'} onClick={() => chooseOperation('×')}>×</button>
              {[1, 2, 3].map(number => <button type="button" key={number} onClick={() => digit(String(number))}>{number}</button>)}
              <button type="button" className="operator" aria-pressed={operation === '−'} onClick={() => chooseOperation('−')}>−</button>
              <button type="button" onClick={() => digit('0')}>0</button>
              <button type="button" onClick={decimal}>,</button>
              <button type="button" className="equals" onClick={equals}>=</button>
              <button type="button" className="operator" aria-pressed={operation === '+'} onClick={() => chooseOperation('+')}>+</button>
            </div>
          </div>
          <details className="assessment-calculator-history"><summary>{language === 'kk' ? 'Есептеу тарихы' : 'История расчётов'} ({history.length})</summary><ol>{history.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ol></details>
        </div>
      )}
    </div>
  );
}
