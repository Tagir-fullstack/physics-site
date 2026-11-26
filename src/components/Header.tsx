import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { sections } from '../data/topics';
import { ASSESSMENT_CATALOG } from '../lib/assessmentCatalog';
import { useAccessibility } from '../context/AccessibilityContext';
import { useQuizMode } from '../context/QuizModeContext';
import AccessibilityPanel from './AccessibilityPanel';
import AuthButton from './auth/AuthButton';
import '../styles/header.css';
import '../styles/accessibility.css';

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeMenuPanel, setActiveMenuPanel] = useState<'nuclear' | 'labs' | 'assessments' | null>(null);
  const [isA11yOpen, setIsA11yOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const menuTimeoutRef = useRef<number | null>(null);
  const a11yTimeoutRef = useRef<number | null>(null);
  const authTimeoutRef = useRef<number | null>(null);

  const { enabled, setEnabled } = useAccessibility();
  const { isQuizActive } = useQuizMode();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const visibleSections = sections.filter(section => section.title === "Физика Атомного ядра");
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setIsMenuOpen(false); setActiveMenuPanel(null); }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (['/thesis', '/premium', '/konkurs'].includes(location.pathname.replace(/\/$/, ''))) return null;

  // Burger menu handlers
  const openMenu = () => {
    if (menuTimeoutRef.current) {
      clearTimeout(menuTimeoutRef.current);
      menuTimeoutRef.current = null;
    }
    if (authTimeoutRef.current) {
      clearTimeout(authTimeoutRef.current);
      authTimeoutRef.current = null;
    }
    if (a11yTimeoutRef.current) {
      clearTimeout(a11yTimeoutRef.current);
      a11yTimeoutRef.current = null;
    }
    setIsA11yOpen(false);
    setIsAuthOpen(false);
    setIsMenuOpen(true);
  };

  const closeMenuWithDelay = () => {
    menuTimeoutRef.current = window.setTimeout(() => {
      setIsMenuOpen(false);
      setActiveMenuPanel(null);
    }, 200);
  };

  // Accessibility panel handlers
  const openA11y = () => {
    if (a11yTimeoutRef.current) {
      clearTimeout(a11yTimeoutRef.current);
      a11yTimeoutRef.current = null;
    }
    if (menuTimeoutRef.current) {
      clearTimeout(menuTimeoutRef.current);
      menuTimeoutRef.current = null;
    }
    if (authTimeoutRef.current) {
      clearTimeout(authTimeoutRef.current);
      authTimeoutRef.current = null;
    }
    if (!enabled) setEnabled(true);
    setIsMenuOpen(false);
    setActiveMenuPanel(null);
    setIsAuthOpen(false);
    setIsA11yOpen(true);
  };

  const closeA11yWithDelay = () => {
    a11yTimeoutRef.current = window.setTimeout(() => {
      setIsA11yOpen(false);
    }, 200);
  };

  const keepA11yOpen = () => {
    if (a11yTimeoutRef.current) {
      clearTimeout(a11yTimeoutRef.current);
      a11yTimeoutRef.current = null;
    }
  };

  // Auth menu handlers
  const openAuth = () => {
    if (authTimeoutRef.current) {
      clearTimeout(authTimeoutRef.current);
      authTimeoutRef.current = null;
    }
    if (menuTimeoutRef.current) {
      clearTimeout(menuTimeoutRef.current);
      menuTimeoutRef.current = null;
    }
    if (a11yTimeoutRef.current) {
      clearTimeout(a11yTimeoutRef.current);
      a11yTimeoutRef.current = null;
    }
    setIsMenuOpen(false);
    setActiveMenuPanel(null);
    setIsA11yOpen(false);
    setIsAuthOpen(true);
  };

  const closeAuthWithDelay = () => {
    authTimeoutRef.current = window.setTimeout(() => {
      setIsAuthOpen(false);
    }, 200);
  };

  const keepAuthOpen = () => {
    if (authTimeoutRef.current) {
      clearTimeout(authTimeoutRef.current);
      authTimeoutRef.current = null;
    }
  };

  const handleLinkClick = (path: string) => {
    if (isQuizActive) return; // Блокируем навигацию во время теста
    setIsMenuOpen(false);
    setActiveMenuPanel(null);
    navigate(path);
  };

  return (
    <>
      {/* Overlay for closing menu - outside header */}
      {isMenuOpen && (
        <div
          className="menu-overlay"
          onClick={() => {
            setIsMenuOpen(false);
            setActiveMenuPanel(null);
          }}
        />
      )}

      <header className={`header header--frameless${scrolled ? ' header--scrolled' : ''}`} onClick={(e) => {
          if (e.target === e.currentTarget) {
            setIsMenuOpen(false);
            setActiveMenuPanel(null);
            setIsA11yOpen(false);
            setIsAuthOpen(false);
          }
        }}>
        <nav className="nav-container" onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMenuOpen(false);
              setActiveMenuPanel(null);
              setIsA11yOpen(false);
              setIsAuthOpen(false);
            }
          }}>
          <Link to="/" className="logo"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              if (isQuizActive) {
                e.preventDefault();
                return;
              }
              setIsMenuOpen(false);
              setActiveMenuPanel(null);
            }} style={isQuizActive ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}>
            <img src="/favicon1.png" alt="" className="logo-icon" />
            <span className="logo-phys">Phys</span>
            <span className="logo-ez">ez</span>
          </Link>

          <div className="nav-right">
            <div
              className={`nav-menu ${isMenuOpen && !isQuizActive ? 'open' : ''}`}
              onMouseEnter={openMenu}
              onMouseLeave={closeMenuWithDelay}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsMenuOpen(false);
                }
              }}
            >
              <div className="nav-section">
                <button
                  className={`nav-section-trigger${activeMenuPanel === 'nuclear' ? ' active' : ''}`}
                  type="button"
                  aria-expanded={activeMenuPanel === 'nuclear'}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) setActiveMenuPanel('nuclear'); }}
                  onClick={() => setActiveMenuPanel(current => current === 'nuclear' ? null : 'nuclear')}
                >
                  <span>Физика атомного ядра</span><span aria-hidden="true">‹</span>
                </button>
                <div className={`nav-flyout${activeMenuPanel === 'nuclear' ? ' open' : ''}`}>
                  {visibleSections.map((section) => (
                    <div key={section.title} className="nav-item">
                      <button type="button" className="nav-title nav-title-link" onClick={() => handleLinkClick('/animations')}><span>{section.title}</span></button>
                      <div className="dropdown">
                        {section.topics.map((topic) => (
                          <button
                            key={topic.path}
                            className="dropdown-item"
                            onClick={() => handleLinkClick(topic.path)}
                          >
                            {topic.title}
                          </button>
                        ))}
                      </div>
                      <button className="nav-final-test" onClick={() => handleLinkClick('/nuclear/quiz')}>
                        {t('header.finalTest')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="nav-section">
                <button
                  className={`nav-section-trigger nav-section-trigger--labs${activeMenuPanel === 'labs' ? ' active' : ''}`}
                  type="button"
                  aria-expanded={activeMenuPanel === 'labs'}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) setActiveMenuPanel('labs'); }}
                  onClick={() => setActiveMenuPanel(current => current === 'labs' ? null : 'labs')}
                >
                  <span>Лаборатории</span><span aria-hidden="true">‹</span>
                </button>
                <div className={`nav-flyout nav-flyout--labs${activeMenuPanel === 'labs' ? ' open' : ''}`}>
                  <div className="nav-item">
                    <button type="button" className="nav-title nav-title-link" onClick={() => handleLinkClick('/labs')}><span>Лабораторные работы</span></button>
                    <div className="dropdown">
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/atwood')}><span>Машина Атвуда</span></button>
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/ball-collision')}><span>Столкновение шаров</span></button>
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/oberbeck')}><span>Маятник Обербека</span></button>
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/clement-desormes')}><span>Метод Клемана—Дезорма</span></button>
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/electrostatics')}><span>Электростатические поля</span></button>
                      <button className="dropdown-item nav-lab-item" onClick={() => handleLinkClick('/labs/capacitance')}><span>Ёмкость конденсатора</span></button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="nav-section">
                <button
                  className={`nav-section-trigger nav-section-trigger--assessments${activeMenuPanel === 'assessments' ? ' active' : ''}`}
                  type="button"
                  aria-expanded={activeMenuPanel === 'assessments'}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) setActiveMenuPanel('assessments'); }}
                  onClick={() => setActiveMenuPanel(current => current === 'assessments' ? null : 'assessments')}
                >
                  <span>Контрольные срезы</span><span aria-hidden="true">‹</span>
                </button>
                <div className={`nav-flyout nav-flyout--assessments${activeMenuPanel === 'assessments' ? ' open' : ''}`}>
                  <div className="nav-item">
                    <button type="button" className="nav-title nav-title-link" onClick={() => handleLinkClick('/assessment')}><span>Контрольные работы</span></button>
                    <div className="dropdown">
                      {ASSESSMENT_CATALOG.map((assessment, index) => <button key={assessment.id} type="button" className="dropdown-item nav-lab-item" onClick={() => handleLinkClick(assessment.route)}><span className="nav-lab-number">{String(index + 1).padStart(2, '0')}</span><span>{assessment.name}</span></button>)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Порядок: Доступность -> Бургер -> Аккаунт */}
            <button
              className="a11y-header-btn"
              onClick={() => {
                if (!enabled) setEnabled(true);
                setIsMenuOpen(false);
                setActiveMenuPanel(null);
                setIsAuthOpen(false);
                setIsA11yOpen(!isA11yOpen);
              }}
              onMouseEnter={openA11y}
              onMouseLeave={closeA11yWithDelay}
              aria-label="Режим доступности"
              title="Доступность"
            >
              <svg className="a11y-icon" viewBox="0 0 40 40" fill="currentColor">
                <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="20" cy="10" r="2.8" />
                <path d="M20 13.5l-7 2c-0.6 0.2-0.9 0.7-0.8 1.3 0.2 0.6 0.7 0.9 1.3 0.8L18 16v5l-3.5 6c-0.3 0.5-0.1 1.2 0.4 1.5 0.5 0.3 1.2 0.1 1.5-0.4L20 22l3.6 6.1c0.3 0.5 1 0.7 1.5 0.4 0.5-0.3 0.7-1 0.4-1.5L22 21v-5l4.5 1.6c0.6 0.2 1.1-0.2 1.3-0.8 0.2-0.6-0.2-1.1-0.8-1.3l-7-2z" />
              </svg>
            </button>

            <button
              className={`burger ${isMenuOpen ? 'active' : ''}`}
              onClick={() => {
                if (!isQuizActive) {
                  setIsA11yOpen(false);
                  setIsAuthOpen(false);
                  setActiveMenuPanel(null);
                  setIsMenuOpen(!isMenuOpen);
                }
              }}
              onPointerEnter={(event) => {
                if (!isQuizActive && event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) {
                  openMenu();
                }
              }}
              onMouseLeave={closeMenuWithDelay}
              aria-label="Меню"
              style={isQuizActive ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
            >
              <span></span>
              <span></span>
              <span></span>
            </button>

            <AuthButton
              isOpen={isAuthOpen}
              onOpen={openAuth}
              onClose={() => setIsAuthOpen(false)}
              onCloseWithDelay={closeAuthWithDelay}
              onKeepOpen={keepAuthOpen}
            />
          </div>
        </nav>
      </header>
      <AccessibilityPanel
        isOpen={isA11yOpen}
        onClose={() => setIsA11yOpen(false)}
        onMouseEnter={keepA11yOpen}
        onMouseLeave={closeA11yWithDelay}
      />
    </>
  );
}
