import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Beaker,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Dna,
  FileUp,
  GitBranch,
  GraduationCap,
  LineChart,
  Menu,
  MessageSquare,
  RotateCcw,
  School,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Student } from '../types/escore.ts';
import { LANDING_DESK_IMAGE, LANDING_HERO_IMAGE, LANDING_STAGES_IMAGE } from '../lib/constants.ts';
import { EscoreLogo } from './EscoreLogo.tsx';

export type LandingFeatureNavId =
  | 'smart-tests'
  | 'gaps'
  | 'readiness'
  | 'assessments'
  | 'labs'
  | 'mistakes'
  | 'learn-ahead'
  | 'academic-dna'
  | 'mentor';

interface LandingPageViewProps {
  demoStudents: Student[];
  hasActiveStudent: boolean;
  onStartOnboarding: () => void;
  onOpenFeature: (navId: LandingFeatureNavId) => void;
  onSelectDemoStudent: (studentId: string) => void;
  onReturnToDashboard?: () => void;
}

const FOUR_STEPS = [
  {
    index: '01',
    title: 'Add Your Syllabus',
    description: 'Upload a PDF, Word document, image or enter topics manually.',
    icon: FileUp,
  },
  {
    index: '02',
    title: 'Tell Us Your Goals',
    description: 'Explain what you find difficult or what you want to learn.',
    icon: Compass,
  },
  {
    index: '03',
    title: 'Discover Your Learning Needs',
    description: 'Take assessments and understand your actual strengths and weaknesses.',
    icon: Target,
  },
  {
    index: '04',
    title: 'Improve and Master',
    description: 'Receive relevant lessons, practice questions and progress tracking.',
    icon: TrendingUp,
  },
];

const FEATURE_CARDS: Array<{
  id: LandingFeatureNavId;
  title: string;
  description: string;
  icon: typeof ClipboardCheck;
  span?: 'wide' | 'standard';
  note?: string;
}> = [
  {
    id: 'smart-tests',
    title: 'Smart Test Centre',
    description: 'Run topic checks, diagnostic tests, prerequisite checks and mastery retests.',
    icon: ClipboardCheck,
    span: 'wide',
  },
  {
    id: 'gaps',
    title: 'Learning Gaps',
    description: 'See suspected misconceptions separated honestly from confirmed assessment evidence.',
    icon: Target,
    span: 'wide',
  },
  {
    id: 'readiness',
    title: 'My Syllabus & Map',
    description: 'Turn your confirmed syllabus into a living map of what is mastered or next.',
    icon: GitBranch,
  },
  {
    id: 'assessments',
    title: 'Adaptive Quiz',
    description: 'Answer questions chosen dynamically to clarify what you know and where you slip.',
    icon: BookOpen,
  },
  {
    id: 'labs',
    title: 'Practical Lab',
    description: 'Predict, test and compare results inside interactive math, physics and code labs.',
    icon: Beaker,
    note: 'STEM modules',
  },
  {
    id: 'mistakes',
    title: 'Mistake Replay',
    description: 'Revisit missed questions, inspect why each distractor tricked you and re-try.',
    icon: RotateCcw,
  },
  {
    id: 'learn-ahead',
    title: 'Learn Ahead',
    description: 'Preview upcoming chapters from your syllabus before they are taught in class.',
    icon: BookMarked,
  },
  {
    id: 'academic-dna',
    title: 'Academic DNA',
    description: 'Follow recency-weighted mastery, concept patterns and subject progress over time.',
    icon: Dna,
  },
  {
    id: 'mentor',
    title: 'AI Mentor',
    description: 'Switch between teacher, parent and friend explanation styles grounded in your topic.',
    icon: MessageSquare,
  },
];

const JOURNEY_STAGES = [
  {
    label: 'Your Syllabus',
    detail: 'Start from your actual course, board or university chapters — never an assumed template.',
    icon: FileUp,
  },
  {
    label: 'Your Learning Goal',
    detail: 'Choose what you want to fix, prepare ahead for or verify before an exam.',
    icon: Compass,
  },
  {
    label: 'Personalized Assessment',
    detail: 'Answer targeted diagnostic questions selected for maximum insight into your understanding.',
    icon: ClipboardCheck,
  },
  {
    label: 'Learning Gap Analysis',
    detail: 'Distinguish self-reported difficulty from evidence-confirmed gaps and prerequisite checks.',
    icon: Target,
  },
  {
    label: 'Personalized Training',
    detail: 'Work through focused explanations, mistake reviews and relevant interactive practice.',
    icon: BookOpen,
  },
  {
    label: 'Mastery Check',
    detail: 'Retest with fresh questions to verify that misconceptions are actually resolved.',
    icon: CheckCircle2,
  },
  {
    label: 'Measured Improvement',
    detail: 'Track verified progress across your syllabus, exams and daily study rhythm.',
    icon: LineChart,
  },
];

const SUPPORTED_STAGES = [
  {
    title: 'Preschool and primary education',
    detail: 'Foundational concepts with calm, age-appropriate guidance.',
    icon: School,
  },
  {
    title: 'Classes 6–10',
    detail: 'Structured chapter tracking, misconception checks and exam readiness.',
    icon: BookOpen,
  },
  {
    title: 'Intermediate / Classes 11–12',
    detail: 'Deep diagnostic practice across streams, boards and upcoming finals.',
    icon: Target,
  },
  {
    title: 'Undergraduate education',
    detail: 'Custom semester syllabi tailored to any degree program or subject mix.',
    icon: GraduationCap,
  },
  {
    title: 'B.Tech and other higher education',
    detail: 'Technical subjects, prerequisite mapping, coding labs and continuous revision.',
    icon: Dna,
  },
];

const DIFFERENTIATORS = [
  {
    title: 'Built on your own syllabus',
    detail: 'Your uploaded PDF, document, image or manual outline is the single source of truth.',
  },
  {
    title: 'Listens to your real difficulties',
    detail: 'Tell ESCORE where you feel stuck or what you want to learn ahead of class.',
  },
  {
    title: 'Evaluates through assessments',
    detail: 'Mastery states move only when graded answers provide real supporting evidence.',
  },
  {
    title: 'Identifies specific misconceptions',
    detail: 'Diagnoses recurring error patterns instead of handing out a single raw mark.',
  },
  {
    title: 'Creates relevant improvement steps',
    detail: 'Generates focused study activities tied directly to your active syllabus and goals.',
  },
  {
    title: 'Tracks progress continuously',
    detail: 'Re-evaluates understanding after every lesson, mistake replay and mastery check.',
  },
];

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Who It Supports', href: '#who-it-supports' },
];

export function LandingPageView({
  demoStudents,
  hasActiveStudent,
  onStartOnboarding,
  onOpenFeature,
  onSelectDemoStudent,
  onReturnToDashboard,
}: LandingPageViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeJourneyIdx, setActiveJourneyIdx] = useState(0);
  const [journeyPaused, setJourneyPaused] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [deskImgError, setDeskImgError] = useState(false);
  const [stagesImgError, setStagesImgError] = useState(false);

  useEffect(() => {
    if (journeyPaused) return;
    const timer = window.setInterval(() => {
      setActiveJourneyIdx((prev) => (prev + 1) % JOURNEY_STAGES.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [journeyPaused]);

  const scrollToSection = (href: string) => {
    setMobileMenuOpen(false);
    const id = href.replace(/^#/, '');
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#060D1F] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 h-16 bg-[#060D1F]/92 backdrop-blur-md border-b border-white/10">
        <div className="w-full max-w-6xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#home');
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
          >
            <EscoreLogo tone="light" />
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 relative py-1 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1.5px] after:w-0 after:bg-cyan-400 hover:after:w-full after:transition-all after:duration-200"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartOnboarding}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#060D1F] bg-cyan-400 hover:bg-cyan-300 transition-colors rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#060D1F] border-b border-white/10 px-5 py-4 space-y-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="block py-2.5 text-sm font-medium text-slate-200 hover:text-cyan-300 border-b border-white/5 last:border-0"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onStartOnboarding();
              }}
              className="mt-2 w-full py-2.5 text-sm font-semibold text-[#060D1F] bg-cyan-400 hover:bg-cyan-300 rounded-lg cursor-pointer"
            >
              Get Started
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 1. Hero Section — Ultra-Luxury Midnight Navy Architectural Backdrop */}
        <section
          id="home"
          className="relative overflow-hidden bg-[#060D1F] text-white min-h-[calc(100vh-4rem)] max-h-[880px] flex items-center"
        >
          {!heroImgError ? (
            <img
              src={LANDING_HERO_IMAGE}
              alt="Architectural twilight study hall with open hardcover book and cyan light path"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#060D1F] via-[#0B1D3A] to-[#082438]"
            />
          )}
          {/* Measured scrim ensuring high WCAG contrast across every luminance point */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#060D1F]/95 via-[#060D1F]/80 to-[#060D1F]/35"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#060D1F] via-transparent to-[#060D1F]/30"
          />

          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 lg:py-24">
            <div className="max-w-2xl space-y-7">
              <p className="text-xs sm:text-sm font-medium tracking-wide text-cyan-300 escore-fade-up">
                Personalized academic assessment &amp; adaptive learning
              </p>

              <h1 className="font-display text-[clamp(2.35rem,5vw,4.1rem)] font-bold tracking-[-0.025em] leading-[1.08] text-white text-balance escore-fade-up">
                Understand Better. Learn Smarter. Achieve More.
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-slate-300 max-w-xl escore-fade-up-delay-1">
                Your syllabus. Your challenges. Your learning journey. ESCORE understands your
                academic needs, identifies areas for improvement and guides you towards mastery.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2 escore-fade-up-delay-2">
                <button
                  type="button"
                  onClick={onStartOnboarding}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#060D1F] bg-cyan-400 hover:bg-cyan-300 transition-all duration-200 hover:-translate-y-0.5 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Create My Learning Profile
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#how-it-works')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-white/8 hover:bg-white/15 border border-white/25 transition-all duration-200 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Explore How ESCORE Works
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>

              {hasActiveStudent && onReturnToDashboard && (
                <div className="pt-1 escore-fade-up-delay-2">
                  <button
                    type="button"
                    onClick={onReturnToDashboard}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                  >
                    Return to my active workspace
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="pt-8 mt-6 border-t border-white/12 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-300 escore-fade-up-delay-2">
                <span>Student-led syllabus</span>
                <span aria-hidden="true" className="text-cyan-400/70">·</span>
                <span>Evidence-based gap detection</span>
                <span aria-hidden="true" className="text-cyan-400/70">·</span>
                <span>Preschool to B.Tech</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. How It Works — 4 Visual Progression Steps */}
        <section id="how-it-works" className="bg-white dark:bg-[#0B1120] py-20 lg:py-28">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8">
            <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:text-cyan-400">
                    How ESCORE works
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0A162E] dark:text-white leading-[1.15]">
                    Your personal academic growth partner.
                  </h2>
                  <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    Every learning plan starts with what you actually study and where you want to
                    improve—in four calm, clear steps.
                  </p>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
                  {!deskImgError ? (
                    <img
                      src={LANDING_DESK_IMAGE}
                      alt="Minimalist study desk with cloth notebook and navy tablet"
                      referrerPolicy="no-referrer"
                      onError={() => setDeskImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-100 to-cyan-50 dark:from-slate-900 dark:to-slate-800 flex flex-col items-center justify-center p-8 text-center">
                      <FileUp className="w-8 h-8 text-cyan-700 dark:text-cyan-400 mb-3" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        Your syllabus shapes the entire learning map
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col justify-center">
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                  {FOUR_STEPS.map((step) => {
                    const Icon = step.icon;
                    return (
                      <div
                        key={step.index}
                        className="group py-6 sm:py-7 flex items-start gap-5 sm:gap-6 transition-colors"
                      >
                        <div className="w-11 h-11 rounded-xl bg-[#0A162E] dark:bg-slate-800 text-cyan-300 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-cyan-400 tabular-nums">
                            Step {step.index}
                          </p>
                          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0A162E] dark:text-white">
                            {step.title}
                          </h3>
                          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                            {step.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Feature Showcase — All 9 Real Functional Modules */}
        <section
          id="features"
          className="bg-[#F4F7FB] dark:bg-[#081022] border-y border-slate-200/80 dark:border-slate-800/80 py-20 lg:py-28"
        >
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:text-cyan-400">
                  Complete learning workspace
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0A162E] dark:text-white">
                  Every tool designed around real understanding.
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs leading-relaxed">
                Select any module below to explore it inside your learning workspace.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
              {FEATURE_CARDS.map((card, idx) => {
                const Icon = card.icon;
                const wide = card.span === 'wide';
                const num = String(idx + 1).padStart(2, '0');
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onOpenFeature(card.id)}
                    className={`group relative text-left p-px rounded-[17px] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer ${
                      wide ? 'sm:col-span-2 lg:col-span-2' : ''
                    }`}
                  >
                    {/* Resting hairline border */}
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[17px] bg-gradient-to-br from-slate-200 via-slate-200/80 to-slate-300/70 dark:from-slate-700/80 dark:via-slate-800/80 dark:to-slate-900"
                    />
                    {/* Hover gradient border glow */}
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[17px] bg-gradient-to-br from-cyan-400/80 via-sky-500/45 to-[#0A162E]/50 dark:from-cyan-300/85 dark:via-cyan-500/45 dark:to-blue-500/35 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300"
                    />
                    {/* Soft ambient outer halo */}
                    <span
                      aria-hidden="true"
                      className="absolute -inset-px rounded-[18px] bg-gradient-to-br from-cyan-400/20 via-sky-400/10 to-transparent blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                    />

                    {/* Inner card surface */}
                    <div className="relative h-full p-6 sm:p-7 rounded-[16px] bg-white dark:bg-[#0D172B] overflow-hidden flex flex-col justify-between gap-7">
                      {/* Whisper-subtle top gradient sheen on hover */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-cyan-500/[0.06] dark:from-cyan-400/[0.08] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                      />

                      <div className="relative space-y-5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-[#0A162E] dark:text-cyan-300 group-hover:bg-[#0A162E] group-hover:text-cyan-300 dark:group-hover:bg-cyan-400 dark:group-hover:text-[#060D1F] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center justify-center">
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="font-mono text-[11px] font-medium tracking-wider text-slate-400 dark:text-slate-500 group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-colors tabular-nums">
                            {num}
                          </span>
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <h3
                              className={`font-display font-semibold tracking-[-0.015em] leading-snug text-[#0A162E] dark:text-white ${
                                wide ? 'text-xl' : 'text-[17px]'
                              }`}
                            >
                              {card.title}
                            </h3>
                            {card.note && (
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                · {card.note}
                              </span>
                            )}
                          </div>
                          <p className="text-[14.5px] text-slate-600 dark:text-slate-300/90 leading-[1.6] max-w-[44ch]">
                            {card.description}
                          </p>
                        </div>
                      </div>

                      <div className="relative pt-4 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tracking-[0.01em] text-cyan-700 dark:text-cyan-400 group-hover:text-cyan-800 dark:group-hover:text-cyan-300 transition-colors">
                          Open module
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Visual Learning Journey — Dramatic Midnight Navy Animated Timeline */}
        <section className="bg-[#060D1F] text-white py-20 lg:py-28">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold tracking-wide text-cyan-300">
                Continuous improvement cycle
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                From your syllabus to measured improvement.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Select any stage in the journey to see how ESCORE connects each step without
                guesswork.
              </p>
            </div>

            <div
              onMouseEnter={() => setJourneyPaused(true)}
              onMouseLeave={() => setJourneyPaused(false)}
              className="space-y-8"
            >
              {/* Horizontal progression on desktop, vertical stack on mobile */}
              <ol className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {JOURNEY_STAGES.map((stage, idx) => {
                  const Icon = stage.icon;
                  const active = idx === activeJourneyIdx;
                  const reached = idx <= activeJourneyIdx;
                  return (
                    <li key={stage.label} className="relative">
                      <button
                        type="button"
                        onClick={() => setActiveJourneyIdx(idx)}
                        className={`w-full h-full text-left p-4 rounded-xl border transition-all duration-200 flex md:flex-col items-center md:items-start gap-3.5 md:gap-4 cursor-pointer ${
                          active
                            ? 'bg-[#0F1F3D] border-cyan-400 text-white -translate-y-0.5'
                            : reached
                            ? 'bg-[#0A152C] border-cyan-400/35 text-slate-100 hover:border-cyan-400/60'
                            : 'bg-[#091224] border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between w-auto md:w-full gap-2 shrink-0">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                              active
                                ? 'bg-cyan-400 text-[#060D1F]'
                                : 'bg-white/8 text-cyan-300'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="hidden md:inline font-mono text-[11px] tabular-nums opacity-70">
                            0{idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="md:hidden font-mono text-[11px] text-cyan-300/80 block tabular-nums">
                            0{idx + 1}
                          </span>
                          <span className="text-xs font-semibold leading-snug block">
                            {stage.label}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>

              {/* Active stage detail panel */}
              <div className="p-6 sm:p-8 rounded-2xl bg-[#0B1730] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <p className="font-mono text-xs text-cyan-300 tabular-nums">
                    Stage 0{activeJourneyIdx + 1} of 0{JOURNEY_STAGES.length}
                  </p>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold text-white">
                    {JOURNEY_STAGES[activeJourneyIdx].label}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    {JOURNEY_STAGES[activeJourneyIdx].detail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveJourneyIdx((prev) => (prev + 1) % JOURNEY_STAGES.length)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-cyan-300 hover:text-[#060D1F] border border-cyan-400/50 hover:bg-cyan-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next stage
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Who ESCORE Supports */}
        <section id="who-it-supports" className="bg-white dark:bg-[#0B1120] py-20 lg:py-28">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
            <div className="grid lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:text-cyan-400">
                  Built for every learner
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0A162E] dark:text-white">
                  One platform. Every stage of learning.
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Students provide their own syllabus and learning goals. ESCORE adapts to each
                institution, board and university rather than assuming every learner follows the
                same curriculum.
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[21/9]">
              {!stagesImgError ? (
                <img
                  src={LANDING_STAGES_IMAGE}
                  alt="Sculptural progression of geometric learning forms from simple stone to compass and glass prism"
                  referrerPolicy="no-referrer"
                  onError={() => setStagesImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-slate-100 via-cyan-50 to-slate-200 dark:from-slate-900 dark:via-[#0F1F3D] dark:to-slate-900 flex items-center justify-center p-8 text-center">
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    Preschool to B.Tech — guided by each learner&apos;s own curriculum
                  </p>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-6 pt-2">
              {SUPPORTED_STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                return (
                  <div
                    key={stage.title}
                    className="space-y-3 pt-5 border-t border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between text-cyan-700 dark:text-cyan-400">
                      <Icon className="w-5 h-5" />
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0A162E] dark:text-white leading-snug">
                      {stage.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {stage.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Unique ESCORE Differentiator */}
        <section className="bg-[#F4F7FB] dark:bg-[#081022] border-y border-slate-200/80 dark:border-slate-800/80 py-20 lg:py-28">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8">
            <div className="grid lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:text-cyan-400">
                  Why ESCORE stands apart
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0A162E] dark:text-white leading-[1.14]">
                  Not just another study platform.
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  ESCORE is not a generic chatbot or random question generator. It runs a
                  continuous, evidence-based academic improvement cycle anchored strictly in your
                  real syllabus and answers.
                </p>
              </div>

              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-x-8 gap-y-6">
                {DIFFERENTIATORS.map((item) => (
                  <div
                    key={item.title}
                    className="pb-6 border-b border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-cyan-700 dark:text-cyan-400 shrink-0 mt-1" />
                      <h3 className="font-display text-base font-semibold text-[#0A162E] dark:text-white">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 7. Clearly Separated Optional Demo Mode */}
        {demoStudents.length > 0 && (
          <section className="bg-white dark:bg-[#0B1120] py-16 border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="w-full max-w-6xl mx-auto px-5 sm:px-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="max-w-lg space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                    Optional sandbox preview
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0A162E] dark:text-white">
                    Explore fictional demo profiles separately
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Demo profiles contain sample data strictly for previewing workflows. They are
                    never mixed with real student accounts.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  {demoStudents.map((stu) => (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => onSelectDemoStudent(stu.id)}
                      className="text-left px-5 py-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500 dark:hover:border-cyan-400 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#0A162E] dark:text-white block">
                        {stu.name}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                        Demo · {stu.educationLevel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 8. Final Quiet Call to Action */}
        <section className="bg-[#0A162E] text-white py-20 lg:py-24">
          <div className="w-full max-w-4xl mx-auto px-5 sm:px-8 text-center space-y-6">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Begin with your own syllabus today.
            </h2>
            <p className="text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
              Create your private learning profile in under two minutes and let your academic plan
              grow directly from real evidence.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onStartOnboarding}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#060D1F] bg-cyan-400 hover:bg-cyan-300 transition-colors rounded-lg whitespace-nowrap cursor-pointer"
              >
                Create My Learning Profile
                <ArrowRight className="w-4 h-4" />
              </button>
              {hasActiveStudent && onReturnToDashboard && (
                <button
                  type="button"
                  onClick={onReturnToDashboard}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white border border-white/25 hover:bg-white/10 transition-colors rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Open My Workspace
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 9. Premium Honest Footer */}
      <footer className="bg-[#040914] text-slate-400 border-t border-white/10">
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-14 grid sm:grid-cols-2 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-4">
            <EscoreLogo tone="light" />
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              An AI-powered personalized academic assessment and adaptive learning platform built
              around every student&apos;s own syllabus.
            </p>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-white">Navigation</h3>
            <ul className="space-y-2 text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(link.href);
                    }}
                    className="hover:text-cyan-300 transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={onStartOnboarding}
                  className="hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  Get Started
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-white">Modules</h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {FEATURE_CARDS.map((card) => (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => onOpenFeature(card.id)}
                    className="text-left hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    {card.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/8">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} ESCORE. All learning records belong to each student profile.</p>
            <p>Understand Better. Learn Smarter. Achieve More.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
