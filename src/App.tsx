import ProRouteGate from './components/ProRouteGate'
import LabLoading from './components/LabLoading'
import LabVariantBoundary from './components/LabVariantBoundary'
import './styles/form-controls.css'
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { useEffect, lazy, Suspense, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import Header from './components/Header';
import LabAccessGate from './components/LabAccessGate';
import LoadingScreen from './components/LoadingScreen';
import CookieNotice from './components/CookieNotice';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Canonical() {
  const { pathname } = useLocation();
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = `https://physez.com${pathname}`;
  }, [pathname]);
  return null;
}

import Footer from './components/Footer';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { QuizModeProvider } from './context/QuizModeContext';
import { AuthProvider } from './context/AuthContext';
import './styles/global.css';
import './styles/auth.css';

// Lazy load pages
const Home = lazy(() => import('./pages/Home'));
const Register = lazy(() => import('./pages/Register'));
const EducationSetup = lazy(() => import('./pages/EducationSetup'));
const TeacherReviews = lazy(() => import('./pages/TeacherReviews'));
const Animations = lazy(() => import('./pages/Animations'));
const GoogleAuthCallback = lazy(() => import('./pages/GoogleAuth').then(m => ({ default: m.GoogleAuthCallback })));
const GoogleAuthRequirements = lazy(() => import('./pages/GoogleAuth').then(m => ({ default: m.GoogleAuthRequirements })));
const StudentProfile = lazy(() => import('./pages/StudentProfile'));
const StudentRecovery = lazy(() => import('./pages/StudentRecovery'));
const OberbeckEntry = lazy(() => import('./pages/labs/OberbeckEntry'));
const OberbeckVariants = lazy(() => import('./pages/OberbeckVariants'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Changelog = lazy(() => import('./pages/Changelog'));
const Competition = lazy(() => import('./pages/Competition'));
const Account = lazy(() => import('./pages/Account'));
const Premium = lazy(() => import('./pages/Premium'));
const Payments = lazy(() => import('./pages/Payments'));
const BillingLegal = lazy(() => import('./pages/BillingLegal'));
const Teacher = lazy(() => import('./pages/Teacher'));
const KtpList = lazy(() => import('./pages/teacher/KtpList'));
const KtpNew = lazy(() => import('./pages/teacher/KtpNew'));
const KtpView = lazy(() => import('./pages/teacher/KtpView'));
const TeacherStudents = lazy(() => import('./pages/teacher/TeacherStudents'));
const TeacherTests = lazy(() => import('./pages/teacher/TeacherTests'));
const TeacherTestView = lazy(() => import('./pages/teacher/TeacherTestView'));
const StudentTests = lazy(() => import('./pages/StudentTests'));
const StudentTestRunner = lazy(() => import('./pages/StudentTestRunner'));
const Thesis = lazy(() => import('./pages/Thesis'));
const AtwoodMachine = lazy(() => import('./pages/labs/AtwoodMachine'));
const Labs = lazy(() => import('./pages/Labs'));
const LabVariantEditor = lazy(() => import('./pages/LabVariantEditor'));
const ElectrostaticsExpected = lazy(() => import('./pages/ElectrostaticsExpected'));
const ElectrostaticsMonitor = lazy(() => import('./pages/ElectrostaticsMonitor'));
const Electrostatics = lazy(() => import('./pages/labs/Electrostatics'));
const ClementDesormes = lazy(() => import('./pages/labs/ClementDesormes'));
const ClementVariants = lazy(() => import('./pages/ClementVariants'));
const Capacitance = lazy(() => import('./pages/labs/Capacitance'));
const CapacitanceMonitor = lazy(() => import('./pages/CapacitanceMonitor'));
const BallCollision = lazy(() => import('./pages/labs/BallCollision'));
const MechanicsAssessment = lazy(() => import('./pages/MechanicsAssessment'));
const AssessmentIndex = lazy(() => import('./pages/AssessmentIndex'));
const AssessmentMonitor = lazy(() => import('./pages/AssessmentMonitor'));
const AssessmentMonitorIndex = lazy(() => import('./pages/AssessmentMonitorIndex'));

// Nuclear Physics pages - lazy loaded
const Rutherford = lazy(() => import('./pages/nuclear/Rutherford'));
const Droplet = lazy(() => import('./pages/nuclear/Droplet'));
const Alpha = lazy(() => import('./pages/nuclear/Alpha'));
const Beta = lazy(() => import('./pages/nuclear/Beta'));
const Gamma = lazy(() => import('./pages/nuclear/Gamma'));
const HalfLife = lazy(() => import('./pages/nuclear/HalfLife'));
const Interactions = lazy(() => import('./pages/nuclear/Interactions'));
const Decay = lazy(() => import('./pages/nuclear/Decay'));
const Chain = lazy(() => import('./pages/nuclear/Chain'));
const Quiz = lazy(() => import('./pages/nuclear/Quiz'));

// Quantum Physics pages - lazy loaded
const PlanckHypothesis = lazy(() => import('./pages/quantum/PlanckHypothesis'));
const PhotoelectricEffect = lazy(() => import('./pages/quantum/PhotoelectricEffect'));
const ComptonEffect = lazy(() => import('./pages/quantum/ComptonEffect'));
const WaveParticleDuality = lazy(() => import('./pages/quantum/WaveParticleDuality'));
const BohrModel = lazy(() => import('./pages/quantum/BohrModel'));
const UncertaintyPrinciple = lazy(() => import('./pages/quantum/UncertaintyPrinciple'));
const WaveFunction = lazy(() => import('./pages/quantum/WaveFunction'));
const SchrodingerEquation = lazy(() => import('./pages/quantum/SchrodingerEquation'));
const QuantumNumbers = lazy(() => import('./pages/quantum/QuantumNumbers'));
const ElectronSpin = lazy(() => import('./pages/quantum/ElectronSpin'));

// Невидимый fallback - LoadingScreen уже показывает процесс загрузки
function PageLoadingFallback() {
  const {pathname}=useLocation();
  return pathname.startsWith('/labs/') ? <LabLoading/> : <div style={{ minHeight: '50vh' }} />;
}

function App() {
  const [isInitialLoading, setIsInitialLoading] = useState(
    () => sessionStorage.getItem('hasVisitedThisSession') !== 'true'
  );

  useEffect(() => {
    if (isInitialLoading) sessionStorage.setItem('hasVisitedThisSession', 'true');
  }, [isInitialLoading]);

  return (
    <Router>
    <AuthProvider>
    <AccessibilityProvider>
      <QuizModeProvider>
      {isInitialLoading && <LoadingScreen onComplete={() => setIsInitialLoading(false)} />}
      <>
        <ScrollToTop />
        <Canonical />
        <div style={{
          display: isInitialLoading ? 'none' : 'flex',
          flexDirection: 'column',
          minHeight: '100vh'
        }}>
          <Header />
          <div className="site-page-content" style={{ flex: 1 }}>
            <Suspense fallback={<PageLoadingFallback />}>
              <AnimatePresence mode="wait">
                <ProRouteGate><Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/register/*" element={<Register />} />
                  <Route path="/education" element={<EducationSetup />} />
                  <Route path="/admin/teacher-reviews" element={<TeacherReviews />} />
                  <Route path="/sign-in/*" element={<Register />} />
                  <Route path="/student/tests" element={<StudentTests />} />
                  <Route path="/animations" element={<Animations />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="/changelog" element={<Changelog />} />
                  <Route path="/konkurs" element={<Competition />} />
                  <Route path="/account" element={<Account />} />
                  <Route path="/premium" element={<Premium />} />
                  <Route path="/payments" element={<Payments />} />
                  <Route path="/legal/:document" element={<BillingLegal />} />
                  <Route path="/student/profile" element={<StudentProfile />} />
                  <Route path="/student/recover" element={<StudentRecovery />} />
                  <Route path="/auth/sso-callback" element={<GoogleAuthCallback />} />
                  <Route path="/labs/oberbeck/sign-in/*" element={<GoogleAuthRequirements />} />
                  <Route path="/labs/oberbeck/sign-up/*" element={<GoogleAuthRequirements />} />
                  <Route path="/teacher" element={<Teacher />} />
                  <Route path="/teacher/ktp" element={<KtpList />} />
                  <Route path="/teacher/ktp/new" element={<KtpNew />} />
                  <Route path="/teacher/ktp/:id" element={<KtpView />} />
                  <Route path="/teacher/students" element={<TeacherStudents />} />
                  <Route path="/teacher/tests" element={<TeacherTests />} />
                  <Route path="/teacher/tests/:id" element={<TeacherTestView />} />
                  <Route path="/join/:code" element={<StudentTests />} />
                  <Route path="/student/test/:attemptId" element={<StudentTestRunner />} />
                  <Route path="/thesis" element={<Thesis />} />
                  <Route path="/labs/atwood" element={<LabVariantBoundary lab="atwood"><LabAccessGate><AtwoodMachine /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/labs" element={<Labs />} />
                  <Route path="/labs/oberbeck" element={<LabVariantBoundary lab="oberbeck"><LabAccessGate><OberbeckEntry /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/admin/electrostatics-monitor" element={<ElectrostaticsMonitor />} />
                  <Route path="/admin/electrostatics-monitor/expected/:studentId" element={<ElectrostaticsExpected />} />
                  <Route path="/admin/electrostatics-monitor/:id" element={<ElectrostaticsMonitor />} />
                  <Route path="/teacher/electrostatics-monitor" element={<ElectrostaticsMonitor />} />
                  <Route path="/teacher/electrostatics-monitor/expected/:studentId" element={<ElectrostaticsExpected />} />
                  <Route path="/teacher/electrostatics-monitor/:id" element={<ElectrostaticsMonitor />} />
                  <Route path="/labs/electrostatics" element={<LabVariantBoundary lab="electrostatics"><LabAccessGate><Electrostatics /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/labs/clement-desormes" element={<LabVariantBoundary lab="clement-desormes"><LabAccessGate><ClementDesormes /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/admin/clement-variants" element={<ClementVariants />} />
                  <Route path="/labs/capacitance" element={<LabVariantBoundary lab="capacitance"><LabAccessGate><Capacitance /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/admin/capacitance-monitor" element={<CapacitanceMonitor />} />
                  <Route path="/teacher/capacitance-monitor" element={<CapacitanceMonitor />} />
                  <Route path="/admin/oberbeck-variants" element={<OberbeckVariants />} />
                  <Route path="/labs/ball-collision" element={<LabVariantBoundary lab="ball-collision"><LabAccessGate><BallCollision /></LabAccessGate></LabVariantBoundary>} />
                  <Route path="/assessment/mechanics" element={<MechanicsAssessment />} />
                  <Route path="/assessment" element={<AssessmentIndex />} />
                  <Route path="/assessment/molecular" element={<MechanicsAssessment key="molecular" assessment="molecular" />} />
                  <Route path="/assessment/midterm" element={<MechanicsAssessment key="midterm" assessment="midterm" />} />
                  <Route path="/admin/lab-variants" element={<LabVariantEditor />} />
                  <Route path="/admin/lab-monitor" element={<AssessmentMonitorIndex />} />
                  <Route path="/admin/assessment-monitor" element={<AssessmentMonitorIndex />} />
                  <Route path="/admin/assessment-monitor/:testId" element={<AssessmentMonitor />} />

                  {/* Nuclear Physics Routes */}
                  <Route path="/nuclear/rutherford" element={<Rutherford />} />
                  <Route path="/nuclear/droplet" element={<Droplet />} />
                  <Route path="/nuclear/alpha" element={<Alpha />} />
                  <Route path="/nuclear/beta" element={<Beta />} />
                  <Route path="/nuclear/gamma" element={<Gamma />} />
                  <Route path="/nuclear/halflife" element={<HalfLife />} />
                  <Route path="/nuclear/interactions" element={<Interactions />} />
                  <Route path="/nuclear/decay" element={<Decay />} />
                  <Route path="/nuclear/chain" element={<Chain />} />
                  <Route path="/nuclear/quiz" element={<Quiz />} />

                  {/* Quantum Physics Routes */}
                  <Route path="/quantum/planck" element={<PlanckHypothesis />} />
                  <Route path="/quantum/photoelectric" element={<PhotoelectricEffect />} />
                  <Route path="/quantum/compton" element={<ComptonEffect />} />
                  <Route path="/quantum/wave-particle" element={<WaveParticleDuality />} />
                  <Route path="/quantum/bohr" element={<BohrModel />} />
                  <Route path="/quantum/uncertainty" element={<UncertaintyPrinciple />} />
                  <Route path="/quantum/wave-function" element={<WaveFunction />} />
                  <Route path="/quantum/schrodinger" element={<SchrodingerEquation />} />
                  <Route path="/quantum/quantum-numbers" element={<QuantumNumbers />} />
                  <Route path="/quantum/electron-spin" element={<ElectronSpin />} />
                </Routes></ProRouteGate>
              </AnimatePresence>
            </Suspense>
          </div>
          <Footer />
          <CookieNotice />
        </div>
      </>
      </QuizModeProvider>
    </AccessibilityProvider>
    </AuthProvider>
    </Router>
  );
}

export default App;
