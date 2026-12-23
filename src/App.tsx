import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Beaker,
  BookMarked,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Dna,
  FileBarChart,
  GitBranch,
  Globe,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Network,
  RotateCcw,
  Settings,
  Sun,
  Target,
  UserCircle,
  X,
} from 'lucide-react';
import type { DashboardPayload, SmartTestType, Student } from './types/escore.ts';
import { LANGUAGE_META, normalizeLanguage, t, type AppLanguage } from './lib/i18n.ts';
import { api } from './lib/api.ts';
import { EscoreLogo } from './components/EscoreLogo.tsx';
import { LandingPageView, type LandingFeatureNavId } from './components/LandingPageView.tsx';
import { OnboardingView } from './components/OnboardingView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AcademicDNAView } from './components/AcademicDNAView.tsx';
import { AssessmentsView } from './components/AssessmentsView.tsx';
import { LearnAheadView } from './components/LearnAheadView.tsx';
import { SyllabusExplorerView } from './components/SyllabusExplorerView.tsx';
import { AiMentorView } from './components/AiMentorView.tsx';
import { StudyPlanView } from './components/StudyPlanView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AchievementsView } from './components/AchievementsView.tsx';
import { AcademicsView } from './components/AcademicsView.tsx';
import { ProgressView } from './components/ProgressView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { LessonModal } from './components/LessonModal.tsx';
import { LearningGapDetectorView } from './components/LearningGapDetectorView.tsx';
import { PracticalLabView } from './components/PracticalLabView.tsx';
import { SmartTestCentreView } from './components/SmartTestCentreView.tsx';
import { MistakeReplayView } from './components/MistakeReplayView.tsx';
import { ReadinessMapView } from './components/ReadinessMapView.tsx';
import { AcademicProfileView } from './components/AcademicProfileView.tsx';
import { HeaderProfileMenu } from './components/HeaderProfileMenu.tsx';

type NavId =
  | 'dashboard'
  | 'gaps'
  | 'smart-tests'
  | 'labs'
  | 'mistakes'
  | 'readiness'
  | 'academic-dna'
  | 'assessments'
  | 'learn-ahead'
  | 'syllabus'
  | 'mentor'
  | 'study-plan'
  | 'reports'
  | 'achievements'
  | 'profile'
  | 'settings'
  | 'academics'
  | 'progress';

const NAV_ITEMS: Array<{ id: NavId; labelKey: string; fallback: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', labelKey: 'nav.dashboard', fallback: 'Dashboard', icon: LayoutDashboard },
  { id: 'gaps', labelKey: 'nav.gaps', fallback: 'Learning Gaps', icon: Target },
  { id: 'smart-tests', labelKey: 'nav.smartTests', fallback: 'Smart Test Centre', icon: ClipboardCheck },
  { id: 'labs', labelKey: 'nav.labs', fallback: 'Practical Lab', icon: Beaker },
  { id: 'mistakes', labelKey: 'nav.mistakes', fallback: 'Mistake Replay', icon: RotateCcw },
  { id: 'readiness', labelKey: 'nav.readiness', fallback: 'My Syllabus & Map', icon: GitBranch },
  { id: 'academic-dna', labelKey: 'nav.dna', fallback: 'Academic DNA', icon: Dna },
  { id: 'assessments', labelKey: 'nav.smartTests', fallback: 'Adaptive Quiz', icon: BookOpen },
  { id: 'learn-ahead', labelKey: 'nav.learnAhead', fallback: 'Learn Ahead', icon: BookMarked },
  { id: 'syllabus', labelKey: 'nav.syllabus', fallback: 'Syllabus Explorer', icon: Network },
  { id: 'mentor', labelKey: 'nav.mentor', fallback: 'AI Mentor', icon: MessageSquare },
  { id: 'study-plan', labelKey: 'nav.studyPlan', fallback: 'Study Planner', icon: CalendarCheck },
  { id: 'reports', labelKey: 'nav.reports', fallback: 'Progress Reports', icon: FileBarChart },
  { id: 'achievements', labelKey: 'nav.achievements', fallback: 'Streaks & Badges', icon: Award },
  { id: 'profile', labelKey: 'nav.profile', fallback: 'My Profile', icon: UserCircle },
  { id: 'settings', labelKey: 'nav.settings', fallback: 'Settings', icon: Settings },
];

const EXTRA_TITLES: Record<NavId, string> = {
  dashboard: 'Dashboard',
  gaps: 'Learning Gap Detector',
  'smart-tests': 'Smart Test Centre',
  labs: 'Interactive Practical Lab',
  mistakes: 'Mistake Replay Centre',
  readiness: 'My Syllabus & Readiness Map',
  'academic-dna': 'Academic DNA',
  assessments: 'Adaptive Quiz',
  'learn-ahead': 'Learn Ahead',
  syllabus: 'Syllabus Explorer',
  mentor: 'AI Mentor',
  'study-plan': 'Study Planner',
  reports: 'Progress Reports',
  achievements: 'Streaks & Badges',
  profile: 'My Academic Profile',
  settings: 'Settings',
  academics: 'My Academics',
  progress: 'Diagnostic Insights',
};

export default function App() {
  const [students, setStudents] = useState<Student[]>([]);
  const [activeStudentId, setActiveStudentId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('escore_active_student_id');
    } catch {
      return null;
    }
  });
  const [showLanding, setShowLanding] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [pendingNav, setPendingNav] = useState<NavId | null>(null);
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lessonContext, setLessonContext] = useState<{ topicId: string; questionId?: string | null } | null>(null);
  const openLesson = useCallback((topicId: string, questionId?: string | null) => {
    setLessonContext({ topicId, questionId: questionId ?? null });
  }, []);
  const [autoLaunchAssessment, setAutoLaunchAssessment] = useState<{
    subject: string;
    topicId: string | null;
    mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice';
  } | null>(null);
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [readinessWizardMode, setReadinessWizardMode] = useState<'file' | 'paste' | 'manual' | null>(null);
  const [smartTestPreset, setSmartTestPreset] = useState<{
    testType: SmartTestType;
    subject: string;
    topicId: string | null;
  } | null>(null);
  const [profileEditOnOpen, setProfileEditOnOpen] = useState(false);
  const [appLang, setAppLang] = useState<AppLanguage>(() => {
    try {
      return normalizeLanguage(localStorage.getItem('escore_lang'));
    } catch {
      return 'en';
    }
  });
  const [bilingual, setBilingual] = useState<boolean>(() => {
    try {
      return localStorage.getItem('escore_bilingual') === 'true';
    } catch {
      return false;
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('escore_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('escore_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const loadStudents = useCallback(async (): Promise<Student[]> => {
    const { students: list } = await api.getStudents();
    setStudents(list);
    return list;
  }, []);

  const refreshDashboard = useCallback(async (studentId: string) => {
    setError(null);
    try {
      const payload = await api.getDashboard(studentId);
      setDashboard(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const list = await loadStudents();
        if (!mounted) return;
        const savedId =
          activeStudentId && list.some((s) => s.id === activeStudentId) ? activeStudentId : null;
        if (savedId) {
          setActiveStudentId(savedId);
          await refreshDashboard(savedId);
        } else {
          setShowLanding(true);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to reach ESCORE server.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectStudent = async (
    studentId: string,
    options?: { nav?: NavId; wizardMode?: 'file' | 'paste' | 'manual' | null; preserveNav?: boolean },
  ) => {
    setActiveStudentId(studentId);
    setShowLanding(false);
    setShowOnboarding(false);
    setLessonContext(null);
    setAutoLaunchAssessment(null);
    setSmartTestPreset(null);
    setSelectedLabId(null);
    setProfileEditOnOpen(false);
    setReadinessWizardMode(options?.wizardMode ?? null);
    if (options?.nav) {
      setActiveNav(options.nav);
    } else if (!options?.preserveNav) {
      setActiveNav('dashboard');
    }
    setPendingNav(null);
    setMobileMenuOpen(false);
    try {
      localStorage.setItem('escore_active_student_id', studentId);
    } catch {
      // ignore
    }
    setLoading(true);
    try {
      const payload = await api.getDashboard(studentId);
      setDashboard(payload);
      setError(null);
      const nextLang = normalizeLanguage(payload.student.preferredLanguage);
      const nextBilingual = Boolean(payload.student.bilingualMode);
      setAppLang(nextLang);
      setBilingual(nextBilingual);
      try {
        localStorage.setItem('escore_lang', nextLang);
        localStorage.setItem('escore_bilingual', String(nextBilingual));
      } catch {
        // ignore
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogOut = () => {
    setMobileMenuOpen(false);
    setLessonContext(null);
    setAutoLaunchAssessment(null);
    setSmartTestPreset(null);
    setProfileEditOnOpen(false);
    setShowLanding(true);
  };

  const handleCreatedStudent = async (student: Student, options?: { openSyllabusUpload?: boolean }) => {
    const nextLang = normalizeLanguage(student.preferredLanguage);
    setAppLang(nextLang);
    try {
      localStorage.setItem('escore_lang', nextLang);
    } catch {
      // ignore
    }
    await loadStudents();
    if (pendingNav) {
      await selectStudent(student.id, { nav: pendingNav, wizardMode: null });
    } else if (options?.openSyllabusUpload) {
      await selectStudent(student.id, { nav: 'readiness', wizardMode: 'file' });
    } else {
      await selectStudent(student.id, { nav: 'dashboard', wizardMode: null });
    }
  };

  const handleOpenLandingFeature = (navId: LandingFeatureNavId) => {
    if (dashboard && activeStudentId) {
      setShowLanding(false);
      setShowOnboarding(false);
      setActiveNav(navId);
      setMobileMenuOpen(false);
    } else {
      setPendingNav(navId);
      setShowLanding(false);
      setShowOnboarding(true);
    }
  };

  const handleDataChanged = useCallback(async () => {
    if (activeStudentId) {
      await refreshDashboard(activeStudentId);
      await loadStudents();
    }
  }, [activeStudentId, refreshDashboard, loadStudents]);

  const handleStartAssessment = (
    subject: string,
    topicId: string | null,
    mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice',
  ) => {
    setAutoLaunchAssessment({ subject, topicId, mode });
    setActiveNav('assessments');
    setMobileMenuOpen(false);
  };

  const handleResetDemo = async () => {
    const res = await api.resetDemo();
    setStudents(res.students);
    const fallback = res.students[0]?.id;
    if (fallback) {
      await selectStudent(fallback);
    }
  };

  const handleNavigate = (tab: string) => {
    if (tab === 'upload') {
      setActiveNav('readiness');
      return;
    }
    setActiveNav(tab as NavId);
  };

  const handleOpenLab = (labId: string) => {
    setSelectedLabId(labId);
    setActiveNav('labs');
    setMobileMenuOpen(false);
  };

  const handleLaunchSmartTest = (testType: SmartTestType, subject: string, topicId: string | null) => {
    setSmartTestPreset({ testType, subject, topicId });
    setActiveNav('smart-tests');
    setMobileMenuOpen(false);
  };

  const handleChangeLanguage = async (nextLang: AppLanguage, nextBilingual: boolean) => {
    setAppLang(nextLang);
    setBilingual(nextBilingual);
    try {
      localStorage.setItem('escore_lang', nextLang);
      localStorage.setItem('escore_bilingual', String(nextBilingual));
    } catch {
      // ignore storage errors
    }
    if (dashboard) {
      await api.updateStudent(dashboard.student.id, {
        preferredLanguage: LANGUAGE_META[nextLang].label,
        bilingualMode: nextBilingual,
      });
      await handleDataChanged();
    }
  };

  if (showOnboarding) {
    return (
      <OnboardingView
        demoStudents={students.filter((s) => s.isDemo)}
        startAtForm
        onSelectStudent={selectStudent}
        onCreatedStudent={handleCreatedStudent}
        onCancel={() => {
          setShowOnboarding(false);
          setPendingNav(null);
          if (!dashboard) {
            setShowLanding(true);
          }
        }}
      />
    );
  }

  if (showLanding || (!activeStudentId && !loading)) {
    return (
      <LandingPageView
        demoStudents={students.filter((s) => s.isDemo)}
        hasActiveStudent={Boolean(dashboard && activeStudentId)}
        onStartOnboarding={() => {
          setPendingNav(null);
          setShowLanding(false);
          setShowOnboarding(true);
        }}
        onOpenFeature={handleOpenLandingFeature}
        onSelectDemoStudent={(studentId) => {
          if (pendingNav) {
            selectStudent(studentId, { nav: pendingNav });
          } else {
            selectStudent(studentId);
          }
        }}
        onReturnToDashboard={dashboard ? () => setShowLanding(false) : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#070D19] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white dark:bg-[#0B1222] border-r border-slate-200/80 dark:border-slate-800/80 sticky top-0 h-screen print:hidden">
        <div className="h-16 px-5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center">
          <button
            type="button"
            onClick={() => setShowLanding(true)}
            title="View ESCORE overview"
            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 rounded-xl transition-opacity hover:opacity-90"
          >
            <EscoreLogo />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              activeNav === item.id ||
              (item.id === 'academic-dna' && (activeNav === 'progress' || activeNav === 'mistakes' || activeNav === 'academics'));
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`group relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50/90 dark:bg-blue-500/12 text-blue-700 dark:text-cyan-300 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)] dark:shadow-[inset_0_0_0_1px_rgba(56,189,248,0.18)]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-blue-600 dark:bg-cyan-400"
                  />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
                    active
                      ? 'text-blue-600 dark:text-cyan-300'
                      : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                  }`}
                />
                <span className="truncate">{item.id === 'assessments' ? 'Adaptive Quiz' : t(item.labelKey, appLang)}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="escore-backdrop-enter fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="escore-drawer-enter relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#0B1222] h-full flex flex-col border-r border-slate-200/80 dark:border-slate-800/80 shadow-2xl shadow-slate-950/40">
            <div className="h-16 px-5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowLanding(true);
                }}
                title="View ESCORE overview"
                className="cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
              >
                <EscoreLogo />
              </button>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 -mr-1 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50/90 dark:bg-blue-500/12 text-blue-700 dark:text-cyan-300 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)] dark:shadow-[inset_0_0_0_1px_rgba(56,189,248,0.18)]'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-blue-600 dark:bg-cyan-400"
                      />
                    )}
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.id === 'assessments' ? 'Adaptive Quiz' : t(item.labelKey, appLang)}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 bg-white/85 dark:bg-[#070D19]/80 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowLanding(true)}
              title="View ESCORE overview"
              className="lg:hidden shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 rounded-xl"
            >
              <EscoreLogo compact />
            </button>
            <div className="hidden sm:block font-display text-[15px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-100 truncate">
              {EXTRA_TITLES[activeNav]}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-[#0F192E] text-xs shadow-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <select
                aria-label="Select language"
                value={appLang}
                onChange={(e) => handleChangeLanguage(e.target.value as AppLanguage, bilingual)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              >
                <option value="en" className="dark:bg-slate-900">EN</option>
                <option value="te" className="dark:bg-slate-900">తెలుగు</option>
                <option value="hi" className="dark:bg-slate-900">हिन्दी</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => handleChangeLanguage(appLang, !bilingual)}
              title="Toggle bilingual English technical terms"
              className={`hidden md:inline-flex px-2.5 py-1.5 text-[11px] font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                bilingual
                  ? 'border-violet-500/70 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 shadow-xs'
                  : 'border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-[#0F192E] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              EN+
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle color theme"
              className="p-2 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0F192E] transition-all shrink-0 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {dashboard && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveNav('smart-tests')}
                  className="hidden sm:inline-flex px-4 py-2 text-xs font-semibold text-white bg-[#0B1222] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start Test
                </button>
                <HeaderProfileMenu
                  activeStudent={dashboard.student}
                  students={students}
                  onMyProfile={() => {
                    setProfileEditOnOpen(false);
                    setActiveNav('profile');
                  }}
                  onEditProfile={() => {
                    setProfileEditOnOpen(true);
                    setActiveNav('profile');
                  }}
                  onSwitchStudent={(id) => {
                    void selectStudent(id, { preserveNav: true });
                  }}
                  onAddStudent={() => setShowOnboarding(true)}
                  onLogOut={handleLogOut}
                />
              </>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 print:max-w-none print:p-0">
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200/90 dark:border-rose-800/70 text-sm text-rose-800 dark:text-rose-200 shadow-xs print:hidden">
              {error}
            </div>
          )}

          {loading || !dashboard ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-blue-600 dark:border-t-cyan-400 animate-spin" aria-hidden="true" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Loading your personalized workspace…
              </p>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  onNavigate={handleNavigate}
                  onOpenSyllabusWizard={(mode) => {
                    setReadinessWizardMode(mode);
                    setActiveNav('readiness');
                  }}
                  onOpenLesson={openLesson}
                  onStartAdaptive={handleStartAssessment}
                  onToggleStudyItem={async (itemId) => {
                    await api.toggleStudyItem(dashboard.student.id, itemId);
                    await handleDataChanged();
                  }}
                  onDataChanged={handleDataChanged}
                />
              )}

              {activeNav === 'academic-dna' && (
                <AcademicDNAView
                  key={dashboard.student.id}
                  data={dashboard}
                  onOpenLesson={openLesson}
                  onStartAssessment={handleStartAssessment}
                  onNavigate={handleNavigate}
                />
              )}

              {activeNav === 'academics' && (
                <AcademicsView
                  key={dashboard.student.id}
                  data={dashboard}
                  onDataChanged={handleDataChanged}
                  onStartDiagnostic={(sub) => handleStartAssessment(sub, null, 'diagnostic')}
                />
              )}

              {activeNav === 'learn-ahead' && (
                <LearnAheadView
                  key={dashboard.student.id}
                  data={dashboard}
                  mode="learn-ahead"
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onStartPractice={(sub, tid) => handleStartAssessment(sub, tid, 'topic_practice')}
                />
              )}

              {activeNav === 'syllabus' && (
                <SyllabusExplorerView
                  key={dashboard.student.id}
                  data={dashboard}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onStartPractice={(sub, tid) => handleStartAssessment(sub, tid, 'topic_practice')}
                  onNavigate={handleNavigate}
                />
              )}

              {activeNav === 'mentor' && (
                <AiMentorView key={dashboard.student.id} data={dashboard} onDataChanged={handleDataChanged} />
              )}

              {activeNav === 'reports' && <ReportsView key={dashboard.student.id} data={dashboard} />}

              {activeNav === 'achievements' && (
                <AchievementsView key={dashboard.student.id} data={dashboard} onNavigate={handleNavigate} />
              )}

              {activeNav === 'assessments' && (
                <AssessmentsView
                  key={dashboard.student.id}
                  data={dashboard}
                  autoLaunchConfig={autoLaunchAssessment}
                  onClearAutoLaunch={() => setAutoLaunchAssessment(null)}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onReturnToDashboard={() => handleNavigate('dashboard')}
                />
              )}

              {activeNav === 'study-plan' && (
                <StudyPlanView
                  key={dashboard.student.id}
                  data={dashboard}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onStartPractice={(sub, tid) => handleStartAssessment(sub, tid, 'topic_practice')}
                  onToggleStudyItem={async (itemId) => {
                    await api.toggleStudyItem(dashboard.student.id, itemId);
                    await handleDataChanged();
                  }}
                />
              )}

              {activeNav === 'gaps' && (
                <LearningGapDetectorView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  onOpenLesson={openLesson}
                  onOpenLab={handleOpenLab}
                  onStartPrereqTest={(sub, tid) => handleLaunchSmartTest('prerequisite', sub, tid)}
                  onStartRetest={(sub, tid) => handleLaunchSmartTest('mastery', sub, tid || null)}
                />
              )}

              {activeNav === 'smart-tests' && (
                <SmartTestCentreView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  presetConfig={smartTestPreset}
                  onClearPreset={() => setSmartTestPreset(null)}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onOpenLab={handleOpenLab}
                />
              )}

              {activeNav === 'labs' && (
                <PracticalLabView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  initialLabId={selectedLabId}
                  onDataChanged={handleDataChanged}
                  onStartMasteryTest={(sub, tid) => handleLaunchSmartTest('mastery', sub, tid)}
                />
              )}

              {activeNav === 'readiness' && (
                <ReadinessMapView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  initialWizardMode={readinessWizardMode}
                  onClearWizardMode={() => setReadinessWizardMode(null)}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onOpenLab={handleOpenLab}
                  onStartTopicTest={(sub, tid) => handleLaunchSmartTest('topic', sub, tid)}
                  onStartPractice={(sub, tid) => handleStartAssessment(sub, tid, 'topic_practice')}
                  onNavigate={handleNavigate}
                />
              )}

              {activeNav === 'profile' && (
                <AcademicProfileView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  initialEditMode={profileEditOnOpen}
                  onClearEditMode={() => setProfileEditOnOpen(false)}
                  onChangeLanguage={handleChangeLanguage}
                  onUpdated={handleDataChanged}
                  onNavigate={handleNavigate}
                />
              )}

              {activeNav === 'mistakes' && (
                <MistakeReplayView
                  key={dashboard.student.id}
                  data={dashboard}
                  lang={appLang}
                  bilingual={bilingual}
                  onDataChanged={handleDataChanged}
                  onOpenLesson={openLesson}
                  onOpenLab={handleOpenLab}
                  onStartRetest={() => handleStartAssessment('All Subjects', null, 'retest')}
                />
              )}

              {activeNav === 'progress' && (
                <ProgressView key={dashboard.student.id} data={dashboard} onOpenLesson={openLesson} />
              )}

              {activeNav === 'settings' && (
                <SettingsView
                  key={dashboard.student.id}
                  student={dashboard.student}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                  onUpdated={handleDataChanged}
                  onResetDemo={handleResetDemo}
                  onDeletedStudent={async () => {
                    const list = await loadStudents();
                    if (list[0]) {
                      await selectStudent(list[0].id);
                    } else {
                      setShowOnboarding(true);
                    }
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Slide-over Lesson Modal */}
      {dashboard && (
        <LessonModal
          topicId={lessonContext?.topicId ?? null}
          missedQuestionId={lessonContext?.questionId ?? null}
          studentId={dashboard.student.id}
          completedLessons={dashboard.completedLessons}
          onClose={() => setLessonContext(null)}
          onLessonCompleted={handleDataChanged}
          onStartPractice={(sub, tid) => handleLaunchSmartTest('topic', sub, tid)}
          onSelectTopic={(id) => openLesson(id)}
          onNavigateToSyllabus={() => setActiveNav('readiness')}
        />
      )}
    </div>
  );
}
