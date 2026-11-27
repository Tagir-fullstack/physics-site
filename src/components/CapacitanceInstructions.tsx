import { capFormat } from './CapacitanceReport'

export default function CapacitanceInstructions({ voltages }: { voltages: readonly number[] }) {
  return <section className="cd-panel cd-theory cap-instructions"><details>
    <summary>Методика и формулы</summary>
    <div className="cap-guide-body">
      <h3>Порядок работы</h3>
      <ol className="cap-guide-steps">
        <li><b>Откалибруйте интегратор.</b> При выключенной сети вставьте Cэ в гнездо и соедините с A и B. Проведите пять опытов при напряжениях:
          <div className="cap-guide-voltages" aria-label="Напряжения опытов">{voltages.map((u,i)=><span key={i}>{capFormat(u,2)} В</span>)}</div>
        </li>
        <li><b>Измерьте неизвестные ёмкости.</b> Выключите сеть, замените Cэ на Cₓ₁. Повторите пять опытов, затем сделайте то же с Cₓ₂.</li>
        <li><b>Проверьте соединения.</b> Установите оба неизвестных модуля. Соберите параллельное, затем последовательное соединение и проведите измерения для каждого.</li>
      </ol>
      <div className="cap-guide-cycle"><h3>Перед каждым разрядом</h3><p>Сброс · 0 → ключ A → задайте напряжение → дождитесь зарядки → Измерение → ключ B.</p><p>Считайте максимум V₂ и соответствующее напряжение V₁. Перед следующим опытом снова включите сброс.</p></div>
      <details className="cap-guide-section"><summary>Формулы и обработка</summary>
        <div className="cap-guide-formulas">
          <section><h3>Калибровка</h3><p className="cap-guide-equation">q = CU = kU<sub>инт</sub></p><p className="cap-guide-equation">kᵢ = CэU / U<sub>инт</sub></p><p>Единица k: мкФ = мкКл/В.</p></section>
          <section><h3>Неизвестная ёмкость</h3><p className="cap-guide-equation">Cₓ = ⟨k⟩U<sub>инт</sub> / U</p><p>Используйте среднюю постоянную интегратора по пяти опытам калибровки.</p></section>
          <section><h3>Среднее и погрешность</h3><p className="cap-guide-equation">⟨C⟩ = ΣCᵢ / 5</p><p className="cap-guide-equation">|ΔCᵢ| = |Cᵢ − ⟨C⟩|</p><p className="cap-guide-equation">⟨|ΔC|⟩ = Σ|ΔCᵢ| / 5</p></section>
          <section><h3>Соединения</h3><p className="cap-guide-equation">C<sub>пар</sub> = Cₓ₁ + Cₓ₂</p><p className="cap-guide-equation">C<sub>пос</sub> = Cₓ₁Cₓ₂ / (Cₓ₁ + Cₓ₂)</p></section>
        </div>
        <div className="cap-guide-comparison"><h3>Сравнение с теорией</h3><p className="cap-guide-equation">δ = (C<sub>эксп</sub> − C<sub>теор</sub>) / C<sub>теор</sub> · 100%</p><p>Сравните |δ| с относительной погрешностью измерений.</p></div>
      </details>
      <details className="cap-guide-section"><summary>Теория и единицы</summary><div className="cap-guide-notes">
        <p>Плоский конденсатор: <span className="cap-guide-equation">C = εε₀S / d</span>.</p>
        <p>Уединённый шар: <span className="cap-guide-equation">C = 4πεε₀R</span>.</p>
        <p>Ёмкость измеряется в фарадах: <span className="cap-guide-equation">1 мкФ = 10⁻⁶ Ф</span>.</p>
      </div></details>
      <details className="cap-guide-section"><summary>Особенности учебной модели</summary><ul className="cap-guide-notes">
        <li>Постоянная времени зарядки — 0,22 с. Показание V₂ плавно нарастает, затем возвращается к нулю. Максимум нужно успеть считать.</li>
        <li>В Lite максимум записывают вручную. PRO сохраняет точный пик.</li>
        <li>Разброс V₂ — до ±0,002 В, округление — до 0,001 В. Перегрузка — свыше 10 В.</li>
        <li>Неизвестные ёмкости и k постоянны для вашего варианта. Тип соединения определяется модулями и проводами между контактами.</li>
      </ul></details>
    </div>
  </details></section>
}
