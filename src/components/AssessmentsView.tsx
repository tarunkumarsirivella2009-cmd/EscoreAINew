import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Cpu,
  Database,
  Edit3,
  FolderPlus,
  Gauge,
  GitBranch,
  Hash,
  HelpCircle,
  Home,
  Layers,
  Lightbulb,
  Loader2,
  PieChart,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shapes,
  Sigma,
  SkipForward,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Variable,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  AcademicLevelGroup,
  AdaptiveDisplayDifficulty,
  AdaptiveQuizCatalogPayload,
  AdaptiveQuizPublicQuestion,
  AdaptiveQuizResults,
  AdaptiveQuizSession,
  AdaptiveQuizSessionItem,
  AdaptiveQuizSubjectCard,
  AdaptiveQuizTopicCard,
  CustomSyllabusSubjectView,
  DashboardPayload,
  QuizType,
  TopicGenerationStatus,
} from '../types/escore.ts';
import { ApiError, api } from '../lib/api.ts';
import { formatShortDate } from '../lib/constants.ts';
import { CustomSyllabusModal } from './CustomSyllabusModal.tsx';
import { ManualQuestionModal } from './ManualQuestionModal.tsx';
import { PdfSyllabusWizardModal } from './PdfSyllabusWizardModal.tsx';

interface AssessmentsViewProps {
  data: DashboardPayload;
  autoLaunchConfig: {
    subject: string;
    topicId: string | null;
    mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice';
  } | null;
  onClearAutoLaunch: () => void;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string, questionId?: string | null) => void;
  onReturnToDashboard?: () => void;
}

type ViewMode = 'setup' | 'active' | 'results';

interface FeedbackState {
  item: AdaptiveQuizSessionItem;
  finished: boolean;
  nextQuestion: AdaptiveQuizPublicQuestion | null;
  nextDifficultyLabel: AdaptiveDisplayDifficulty;
  easierFollowUpQueued: boolean;
  results: AdaptiveQuizResults | null;
}

const LENGTH_OPTIONS = [
  { count: 5, label: 'Quick Practice', description: '5 questions', estMinutes: 4 },
  { count: 10, label: 'Standard Practice', description: '10 questions', estMinutes: 8 },
  { count: 15, label: 'Deep Practice', description: '15 questions', estMinutes: 12 },
] as const;

const QUIZ_TYPE_OPTIONS: Array<{ id: QuizType; label: string; description: string }> = [
  { id: 'adaptive', label: 'Adaptive Practice', description: 'Adjusts difficulty automatically as you answer.' },
  { id: 'topic', label: 'Topic Practice', description: 'Focus tightly on a single syllabus topic.' },
  { id: 'unit', label: 'Unit Practice', description: 'Mix questions across your selected unit.' },
  { id: 'full_syllabus', label: 'Full Syllabus Practice', description: 'Test across your entire syllabus subject.' },
  { id: 'weak_topics', label: 'Weak Topic Practice', description: 'Review concepts you struggled with previously.' },
];

const GUIDED_STEPS = [
  { step: 1, label: 'Syllabus' },
  { step: 2, label: 'Subject' },
  { step: 3, label: 'Unit & Topic' },
  { step: 4, label: 'Quiz Type' },
  { step: 5, label: 'Length' },
  { step: 6, label: 'Start' },
] as const;

function generationStatusLabel(status?: TopicGenerationStatus, count = 0): string {
  if (status === 'ready' || count >= 20) return 'Ready';
  if (status === 'preparing') return 'Preparing questions';
  if (status === 'failed') return 'Generation failed';
  if (status === 'partially_ready' || count > 0) return 'Partially ready';
  return 'Not generated';
}

function generationStatusTone(status?: TopicGenerationStatus, count = 0): string {
  if (status === 'ready' || count >= 20) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (status === 'preparing') {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  }
  if (status === 'failed') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
  }
  if (status === 'partially_ready' || count > 0) {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

const SESSION_STORAGE_PREFIX = 'escore_aq_session_';
const ZERO_QUESTIONS_MSG =
  'Questions are not ready for this topic yet. Please choose another topic or generate practice questions first.';

function getSessionStorageKey(studentId: string): string {
  return `${SESSION_STORAGE_PREFIX}${studentId}`;
}

function saveSessionPointer(studentId: string, sessionId: string | null): void {
  try {
    if (sessionId) {
      window.localStorage.setItem(getSessionStorageKey(studentId), sessionId);
    } else {
      window.localStorage.removeItem(getSessionStorageKey(studentId));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function readSessionPointer(studentId: string): string | null {
  try {
    return window.localStorage.getItem(getSessionStorageKey(studentId));
  } catch {
    return null;
  }
}

function renderTopicIcon(iconKey: string, className = 'w-5 h-5') {
  switch (iconKey) {
    case 'hash':
      return <Hash className={className} aria-hidden="true" />;
    case 'shapes':
      return <Shapes className={className} aria-hidden="true" />;
    case 'pie':
      return <PieChart className={className} aria-hidden="true" />;
    case 'variable':
      return <Variable className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'chart':
      return <BarChart3 className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'gauge':
      return <Gauge className={className} aria-hidden="true" />;
    case 'sigma':
      return <Sigma className={className} aria-hidden="true" />;
    case 'git':
      return <GitBranch className={className} aria-hidden="true" />;
    case 'cpu':
      return <Cpu className={className} aria-hidden="true" />;
    case 'database':
      return <Database className={className} aria-hidden="true" />;
    default:
      return <BookOpen className={className} aria-hidden="true" />;
  }
}

function difficultyTextTone(label: AdaptiveDisplayDifficulty): string {
  if (label === 'Easy') {
    return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70';
  }
  if (label === 'Medium') {
    return 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70';
  }
  return 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800/70';
}

function masteryTone(label: AdaptiveQuizTopicCard['masteryLabel']): string {
  if (label === 'Strong') return 'text-emerald-700 dark:text-emerald-300';
  if (label === 'Making progress') return 'text-indigo-700 dark:text-indigo-300';
  if (label === 'Needs practice') return 'text-amber-700 dark:text-amber-300';
  return 'text-slate-500 dark:text-slate-400';
}

function formatDuration(sec: number): string {
  if (!sec || sec < 60) return `${Math.max(1, Math.round(sec))}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function isVisualQuestionSafe(q: AdaptiveQuizPublicQuestion): boolean {
  return Boolean(
    q.id &&
      q.prompt &&
      q.prompt.trim().length > 0 &&
      (q.type === 'short_answer' || (Array.isArray(q.options) && q.options.length >= 2)),
  );
}

export function AssessmentsView({
  data,
  autoLaunchConfig,
  onClearAutoLaunch,
  onDataChanged,
  onOpenLesson,
  onReturnToDashboard,
}: AssessmentsViewProps) {
  const studentId = data.student.id;
  const firstName = useMemo(() => {
    const raw = (data.student.name || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'Student';
  }, [data.student.name]);

  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [catalog, setCatalog] = useState<AdaptiveQuizCatalogPayload | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Setup mode tabs: Explore Existing Subjects vs My Syllabuses vs Practice Weak Topics
  const [setupMode, setSetupMode] = useState<'catalog' | 'custom' | 'weak'>('catalog');
  const [pdfWizardOpen, setPdfWizardOpen] = useState(false);
  const [quizType, setQuizType] = useState<QuizType>('adaptive');
  const [customLengthMode, setCustomLengthMode] = useState(false);

  // Setup selections (Explore Existing Subjects)
  const [selectedLevel, setSelectedLevel] = useState<AcademicLevelGroup | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null); // null = not picked yet OR '__ALL__' for subject mix
  const [selectedLength, setSelectedLength] = useState<number>(5);
  const [setupNotice, setSetupNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // My Subjects & Syllabus state
  const [selectedCustomSyllabusId, setSelectedCustomSyllabusId] = useState<string | null>(null);
  const [selectedCustomUnitId, setSelectedCustomUnitId] = useState<string>('__ALL__');
  const [selectedCustomTopicIds, setSelectedCustomTopicIds] = useState<string[]>([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingSyllabus, setEditingSyllabus] = useState<CustomSyllabusSubjectView | null>(null);
  const [manualQuestionModalOpen, setManualQuestionModalOpen] = useState(false);
  const [manualQuestionTopicId, setManualQuestionTopicId] = useState<string | null>(null);
  const [deleteConfirmSyllabus, setDeleteConfirmSyllabus] = useState<CustomSyllabusSubjectView | null>(null);
  const [deletingSyllabus, setDeletingSyllabus] = useState(false);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);
  const [customActionBanner, setCustomActionBanner] = useState<{
    tone: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  // Active quiz state
  const [session, setSession] = useState<AdaptiveQuizSession | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<AdaptiveQuizPublicQuestion | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [hintOpen, setHintOpen] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingExit, setSavingExit] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [showExitModal, setShowExitModal] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const questionStartRef = useRef<number>(Date.now());
  const submittedQuestionIdRef = useRef<string | null>(null);

  // Stored session resume hint when backend + localStorage match
  const [localSessionId, setLocalSessionId] = useState<string | null>(() => readSessionPointer(studentId));
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  // Results state
  const [results, setResults] = useState<AdaptiveQuizResults | null>(null);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const reviewSectionRef = useRef<HTMLDivElement | null>(null);
  const autoLaunchedRef = useRef(false);

  const loadCatalog = useCallback(
    async (levelOverride?: AcademicLevelGroup) => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const payload = await api.getAdaptiveQuizCatalog(studentId, levelOverride);
        setCatalog(payload);
        setSelectedLevel(payload.selectedLevelGroup);
        setLocalSessionId(payload.activeSession?.id ?? readSessionPointer(studentId));

        // Ensure current subject selection stays valid for this academic level
        setSelectedSubject((prev) => {
          if (prev && payload.subjects.some((s) => s.name === prev)) return prev;
          const firstWithQs = payload.subjects.find((s) => s.availableCount > 0);
          return firstWithQs?.name ?? payload.subjects[0]?.name ?? null;
        });

        // Ensure custom syllabus selection stays valid
        setSelectedCustomSyllabusId((prev) => {
          const list = payload.customSyllabuses ?? [];
          if (prev && list.some((c) => c.syllabusId === prev)) return prev;
          return list[0]?.syllabusId ?? null;
        });
      } catch (err) {
        setCatalogError(
          err instanceof Error
            ? err.message
            : 'We could not load your practice topics right now. Please try again.',
        );
      } finally {
        setCatalogLoading(false);
      }
    },
    [studentId],
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const customSyllabuses = useMemo(
    () => catalog?.customSyllabuses ?? [],
    [catalog?.customSyllabuses],
  );

  const activeCustomSyllabus: CustomSyllabusSubjectView | null = useMemo(() => {
    if (!selectedCustomSyllabusId) return null;
    return customSyllabuses.find((c) => c.syllabusId === selectedCustomSyllabusId) ?? null;
  }, [customSyllabuses, selectedCustomSyllabusId]);

  const activeCustomUnit = useMemo(() => {
    if (!activeCustomSyllabus || selectedCustomUnitId === '__ALL__') return null;
    return activeCustomSyllabus.units.find((u) => u.id === selectedCustomUnitId) ?? null;
  }, [activeCustomSyllabus, selectedCustomUnitId]);

  const visibleCustomTopics = useMemo(() => {
    if (!activeCustomSyllabus) return [];
    if (activeCustomUnit) return activeCustomUnit.topics;
    return activeCustomSyllabus.units.flatMap((u) => u.topics);
  }, [activeCustomSyllabus, activeCustomUnit]);

  // Keep selected custom unit and topics valid whenever syllabus changes
  useEffect(() => {
    if (!activeCustomSyllabus) {
      setSelectedCustomUnitId('__ALL__');
      setSelectedCustomTopicIds([]);
      return;
    }
    setSelectedCustomUnitId((prev) => {
      if (prev === '__ALL__') return prev;
      return activeCustomSyllabus.units.some((u) => u.id === prev) ? prev : '__ALL__';
    });
  }, [activeCustomSyllabus]);

  useEffect(() => {
    if (!activeCustomSyllabus) return;
    const validIds = new Set(visibleCustomTopics.map((t) => t.id));
    setSelectedCustomTopicIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length > 0) return kept;
      return visibleCustomTopics.map((t) => t.id);
    });
  }, [activeCustomSyllabus, visibleCustomTopics]);

  const activeSubjectCard: AdaptiveQuizSubjectCard | null = useMemo(() => {
    if (!catalog || !selectedSubject) return null;
    return catalog.subjects.find((s) => s.name === selectedSubject) ?? null;
  }, [catalog, selectedSubject]);

  const activeTopicCard: AdaptiveQuizTopicCard | null = useMemo(() => {
    if (!activeSubjectCard || !selectedTopicId || selectedTopicId === '__ALL__') return null;
    return activeSubjectCard.topics.find((t) => t.id === selectedTopicId) ?? null;
  }, [activeSubjectCard, selectedTopicId]);

  // When subject changes, auto-select the best topic with questions (or clear if none)
  useEffect(() => {
    if (!activeSubjectCard) {
      setSelectedTopicId(null);
      return;
    }
    if (selectedTopicId === '__ALL__' && activeSubjectCard.availableCount > 0) return;
    if (selectedTopicId && activeSubjectCard.topics.some((t) => t.id === selectedTopicId)) return;
    const firstValid = activeSubjectCard.topics.find((t) => t.hasQuestions);
    setSelectedTopicId(firstValid?.id ?? activeSubjectCard.topics[0]?.id ?? null);
  }, [activeSubjectCard, selectedTopicId]);

  // Available valid question count for current selection (catalog vs custom syllabus)
  const customAvailableCount = useMemo(() => {
    if (!activeCustomSyllabus || selectedCustomTopicIds.length === 0) return 0;
    const idSet = new Set(selectedCustomTopicIds);
    return visibleCustomTopics
      .filter((t) => idSet.has(t.id))
      .reduce((sum, t) => sum + t.availableCount, 0);
  }, [activeCustomSyllabus, selectedCustomTopicIds, visibleCustomTopics]);

  const availableCount = useMemo(() => {
    if (setupMode === 'custom') return customAvailableCount;
    if (!activeSubjectCard) return 0;
    if (selectedTopicId === '__ALL__') return activeSubjectCard.availableCount;
    if (activeTopicCard) return activeTopicCard.availableCount;
    return 0;
  }, [activeSubjectCard, activeTopicCard, customAvailableCount, selectedTopicId, setupMode]);

  // Automatically clamp selected quiz length down to the largest supported preset
  useEffect(() => {
    if (availableCount === 0) return;
    if (selectedLength > availableCount) {
      const supported = [...LENGTH_OPTIONS].reverse().find((opt) => opt.count <= availableCount);
      setSelectedLength(supported ? supported.count : Math.min(5, availableCount));
    }
  }, [availableCount, selectedLength]);

  const selectedLevelInfo = useMemo(() => {
    if (!catalog || !selectedLevel) return null;
    return catalog.levelGroups.find((g) => g.id === selectedLevel) ?? null;
  }, [catalog, selectedLevel]);

  const isYoung =
    setupMode === 'custom'
      ? activeCustomSyllabus?.academicLevelGroup === 'preschool' ||
        activeCustomSyllabus?.academicLevelGroup === 'classes_1_5'
      : selectedLevel === 'preschool' || selectedLevel === 'classes_1_5';

  const effectiveLength = useMemo(() => {
    if (availableCount <= 0) return 0;
    if (availableCount < 5) return availableCount;
    return Math.min(selectedLength, availableCount);
  }, [availableCount, selectedLength]);

  const estimatedMinutes = useMemo(() => {
    if (effectiveLength <= 0) return 0;
    const match = LENGTH_OPTIONS.find((o) => o.count === effectiveLength);
    if (match) return match.estMinutes;
    return Math.max(1, Math.round(effectiveLength * 0.8));
  }, [effectiveLength]);

  const handleSelectLevel = async (group: AcademicLevelGroup) => {
    if (group === selectedLevel) return;
    setSetupNotice(null);
    setSelectedSubject(null);
    setSelectedTopicId(null);
    await loadCatalog(group);
  };

  const handleSelectSubject = (subj: AdaptiveQuizSubjectCard) => {
    setSetupNotice(null);
    setSelectedSubject(subj.name);
    const firstValid = subj.topics.find((t) => t.hasQuestions);
    setSelectedTopicId(firstValid?.id ?? subj.topics[0]?.id ?? null);
  };

  const handleChooseAnotherTopic = () => {
    if (!activeSubjectCard) return;
    const alt = activeSubjectCard.topics.find((t) => t.hasQuestions && t.id !== selectedTopicId);
    if (alt) {
      setSelectedTopicId(alt.id);
      setSetupNotice(null);
    } else {
      setSelectedTopicId(null);
    }
  };

  const resetQuestionControls = useCallback((nextQ: AdaptiveQuizPublicQuestion | null) => {
    setSelectedAnswer('');
    setHintOpen(false);
    setHintUsed(false);
    setActiveError(null);
    setImageBroken(false);
    submittedQuestionIdRef.current = null;
    questionStartRef.current = Date.now();
    if (nextQ) {
      setCurrentQuestion(nextQ);
    }
  }, []);

  const handleStartQuiz = useCallback(
    async (overrides?: {
      levelGroup?: AcademicLevelGroup;
      subject?: string;
      topicId?: string | null;
      totalQuestions?: number;
      sourceMode?: 'catalog' | 'custom_syllabus';
      syllabusId?: string | null;
      subjectId?: string | null;
      unitId?: string | null;
      unitLabel?: string | null;
      topicIds?: string[] | null;
      quizType?: QuizType;
    }) => {
      const isCustom =
        overrides?.sourceMode === 'custom_syllabus' ||
        (!overrides && setupMode === 'custom');

      if (isCustom && !overrides) {
        if (!activeCustomSyllabus) {
          setSetupNotice('Please select or add a subject first.');
          return;
        }
        if (selectedCustomTopicIds.length === 0) {
          setSetupNotice('Please select at least one topic to practice.');
          return;
        }
        if (customAvailableCount <= 0) {
          setSetupNotice(
            'No valid practice questions exist for this selection yet. Generate questions with AI or add questions manually first.',
          );
          return;
        }
      }

      const targetLevel =
        overrides?.levelGroup ??
        (isCustom && activeCustomSyllabus
          ? activeCustomSyllabus.academicLevelGroup
          : selectedLevel ?? catalog?.defaultLevelGroup);
      const targetSubject =
        overrides?.subject ??
        (isCustom && activeCustomSyllabus ? activeCustomSyllabus.subject : selectedSubject);
      const targetTopicId =
        overrides !== undefined && 'topicId' in overrides
          ? overrides.topicId ?? null
          : isCustom
          ? selectedCustomTopicIds.length === 1
            ? selectedCustomTopicIds[0]
            : null
          : selectedTopicId === '__ALL__'
          ? null
          : selectedTopicId;
      const targetCount = overrides?.totalQuestions ?? effectiveLength;

      if (!targetLevel || !targetSubject) {
        setSetupNotice('Please choose a subject and topic first.');
        return;
      }
      if (!overrides && availableCount <= 0) {
        setSetupNotice(ZERO_QUESTIONS_MSG);
        return;
      }

      setStarting(true);
      setSetupNotice(null);
      setResumeError(null);
      try {
        const res = await api.startAdaptiveQuiz({
          studentId,
          levelGroup: targetLevel,
          subject: targetSubject,
          topicId: targetTopicId,
          totalQuestions: Math.max(1, Math.min(30, targetCount || 5)),
          quizType: overrides?.quizType ?? quizType,
          ...(isCustom
            ? {
                sourceMode: 'custom_syllabus' as const,
                syllabusId: overrides?.syllabusId ?? activeCustomSyllabus?.syllabusId ?? null,
                subjectId: overrides?.subjectId ?? activeCustomSyllabus?.subjectId ?? null,
                unitId:
                  overrides && 'unitId' in overrides
                    ? overrides.unitId ?? null
                    : selectedCustomUnitId === '__ALL__'
                    ? null
                    : selectedCustomUnitId,
                unitLabel:
                  overrides && 'unitLabel' in overrides
                    ? overrides.unitLabel ?? null
                    : activeCustomUnit?.unitLabel ?? null,
                topicIds: overrides?.topicIds ?? selectedCustomTopicIds,
              }
            : {}),
        });
        setSession(res.session);
        setFeedback(null);
        setResults(null);
        setReviewExpanded(false);
        resetQuestionControls(res.currentQuestion);
        setHintUsed(Boolean(res.session.currentHintUsed));
        saveSessionPointer(studentId, res.session.id);
        setLocalSessionId(res.session.id);
        setViewMode('active');
      } catch (err) {
        if (err instanceof ApiError && err.status === 400) {
          setSetupNotice(err.message || ZERO_QUESTIONS_MSG);
        } else {
          setSetupNotice(
            err instanceof Error
              ? err.message
              : 'Could not start the quiz right now. Please try again.',
          );
        }
      } finally {
        setStarting(false);
      }
    },
    [
      activeCustomSyllabus,
      activeCustomUnit?.unitLabel,
      availableCount,
      catalog?.defaultLevelGroup,
      customAvailableCount,
      effectiveLength,
      quizType,
      resetQuestionControls,
      selectedCustomTopicIds,
      selectedCustomUnitId,
      selectedLevel,
      selectedSubject,
      selectedTopicId,
      setupMode,
      studentId,
    ],
  );

  const handleOpenAddCustomSyllabus = () => {
    setEditingSyllabus(null);
    setCustomModalOpen(true);
    setCustomActionBanner(null);
    setSetupNotice(null);
  };

  const handleCustomSyllabusSaved = async (saved: CustomSyllabusSubjectView, aiConfigured: boolean) => {
    setSetupMode('custom');
    setSelectedCustomSyllabusId(saved.syllabusId);
    setSelectedCustomUnitId('__ALL__');
    setSelectedCustomTopicIds(saved.units.flatMap((u) => u.topics.map((t) => t.id)));
    setCustomActionBanner({
      tone: saved.availableCount > 0 ? 'ok' : 'warn',
      text:
        saved.availableCount > 0
          ? `Saved "${saved.subject}" with ${saved.availableCount} valid practice questions ready.`
          : aiConfigured
          ? `Saved "${saved.subject}". No matching questions exist yet — click "Generate Questions with AI" or add questions manually to begin.`
          : `Saved "${saved.subject}". AI question generation is not configured yet — add questions manually to begin practicing.`,
    });
    await loadCatalog(selectedLevel ?? undefined);
  };

  const handleDeleteCustomSyllabus = async () => {
    if (!deleteConfirmSyllabus) return;
    setDeletingSyllabus(true);
    try {
      await api.deleteCustomSyllabus(deleteConfirmSyllabus.syllabusId, studentId);
      const removedName = deleteConfirmSyllabus.subject;
      setDeleteConfirmSyllabus(null);
      if (selectedCustomSyllabusId === deleteConfirmSyllabus.syllabusId) {
        setSelectedCustomSyllabusId(null);
      }
      setCustomActionBanner({ tone: 'ok', text: `Removed "${removedName}" from My Subjects.` });
      await loadCatalog(selectedLevel ?? undefined);
    } catch (err) {
      setCustomActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not delete this syllabus. Please try again.',
      });
    } finally {
      setDeletingSyllabus(false);
    }
  };

  const handleGenerateCustomQuestions = async (targetTopicIds?: string[]) => {
    if (!activeCustomSyllabus) return;
    const topicsToFill = targetTopicIds ?? selectedCustomTopicIds;
    if (topicsToFill.length === 0) {
      setCustomActionBanner({ tone: 'warn', text: 'Select at least one topic before generating questions.' });
      return;
    }
    setGeneratingQuestions(true);
    setCustomActionBanner(null);
    setSetupNotice(null);
    try {
      const res = await api.generateCustomSyllabusQuestions(activeCustomSyllabus.syllabusId, {
        studentId,
        topicIds: topicsToFill,
        unitId: selectedCustomUnitId === '__ALL__' ? null : selectedCustomUnitId,
        questionsPerTopic: 5,
      });

      if (res.syllabus) {
        setCatalog((prev) =>
          prev
            ? {
                ...prev,
                customSyllabuses: prev.customSyllabuses.map((s) =>
                  s.syllabusId === res.syllabus!.syllabusId ? res.syllabus! : s,
                ),
              }
            : prev,
        );
      } else {
        await loadCatalog(selectedLevel ?? undefined);
      }

      if (res.addedCount > 0) {
        const extraNote =
          res.skippedBatchCount && res.skippedBatchCount > 0
            ? ` (${res.skippedBatchCount} more ${res.skippedBatchCount === 1 ? 'topic' : 'topics'} can be generated next.)`
            : '';
        const errNote =
          res.errors.length > 0
            ? ` ${res.errors.length} ${res.errors.length === 1 ? 'topic' : 'topics'} could not be generated: ${res.errors[0].error}`
            : '';
        setCustomActionBanner({
          tone: res.errors.length > 0 ? 'warn' : 'ok',
          text: `Added ${res.addedCount} validated practice ${res.addedCount === 1 ? 'question' : 'questions'} to "${activeCustomSyllabus.subject}".${extraNote}${errNote}`,
        });
      } else {
        setCustomActionBanner({
          tone: 'error',
          text:
            res.errors[0]?.error ||
            'No new valid questions were added. Try again or add questions manually.',
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.aiUnavailable) {
        setCustomActionBanner({
          tone: 'warn',
          text: 'AI question generation is currently unavailable because GEMINI_API_KEY is not configured on the server. You can still add practice questions manually below.',
        });
      } else {
        setCustomActionBanner({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Could not generate questions right now. You can add questions manually instead.',
        });
      }
    } finally {
      setGeneratingQuestions(false);
    }
  };

  const handlePracticeEntireSyllabus = (subj: CustomSyllabusSubjectView) => {
    if (subj.availableCount <= 0) {
      setSelectedCustomSyllabusId(subj.syllabusId);
      setSelectedCustomUnitId('__ALL__');
      setSelectedCustomTopicIds(subj.units.flatMap((u) => u.topics.map((t) => t.id)));
      setCustomActionBanner({
        tone: 'warn',
        text: `"${subj.subject}" has 0 valid practice questions right now. Generate questions with AI or add questions manually first.`,
      });
      return;
    }
    const allTopicIds = subj.units.flatMap((u) => u.topics.map((t) => t.id));
    void handleStartQuiz({
      sourceMode: 'custom_syllabus',
      syllabusId: subj.syllabusId,
      subjectId: subj.subjectId,
      levelGroup: subj.academicLevelGroup,
      subject: subj.subject,
      unitId: null,
      unitLabel: 'Entire Syllabus',
      topicIds: allTopicIds,
      topicId: null,
      totalQuestions: Math.min(10, subj.availableCount),
    });
  };

  // Support external navigation launches (e.g., from Dashboard / Study Plan / Mistake Replay)
  useEffect(() => {
    if (!autoLaunchConfig || !catalog || autoLaunchedRef.current) return;
    autoLaunchedRef.current = true;
    const { subject, topicId } = autoLaunchConfig;
    onClearAutoLaunch();

    const matchedSubject = catalog.subjects.find(
      (s) => s.name.toLowerCase() === subject.toLowerCase(),
    );
    if (matchedSubject) {
      setSelectedSubject(matchedSubject.name);
      if (topicId) {
        setSelectedTopicId(topicId);
        const topicMatch = matchedSubject.topics.find((t) => t.id === topicId);
        if (topicMatch && topicMatch.hasQuestions) {
          void handleStartQuiz({
            levelGroup: catalog.selectedLevelGroup,
            subject: matchedSubject.name,
            topicId: topicMatch.id,
            totalQuestions: Math.min(5, topicMatch.availableCount),
          });
          return;
        }
        setSetupNotice(ZERO_QUESTIONS_MSG);
        return;
      }
      if (matchedSubject.availableCount > 0) {
        setSelectedTopicId('__ALL__');
        void handleStartQuiz({
          levelGroup: catalog.selectedLevelGroup,
          subject: matchedSubject.name,
          topicId: null,
          totalQuestions: Math.min(5, matchedSubject.availableCount),
        });
      }
    }
  }, [autoLaunchConfig, catalog, handleStartQuiz, onClearAutoLaunch]);

  const handleResumeSession = async (sessionIdToResume: string, openAsReview = false) => {
    setResuming(true);
    setResumeError(null);
    setSetupNotice(null);
    try {
      const res = await api.resumeAdaptiveQuiz(sessionIdToResume, studentId);
      setSession(res.session);
      if (res.results || openAsReview) {
        setResults(res.results);
        setReviewExpanded(openAsReview);
        setFeedback(null);
        setCurrentQuestion(null);
        if (res.session.status === 'completed') {
          saveSessionPointer(studentId, null);
        }
        setViewMode('results');
      } else if (res.currentQuestion) {
        setFeedback(null);
        setResults(null);
        resetQuestionControls(res.currentQuestion);
        setHintUsed(Boolean(res.session.currentHintUsed));
        setHintOpen(Boolean(res.session.currentHintUsed));
        saveSessionPointer(studentId, res.session.id);
        setLocalSessionId(res.session.id);
        setViewMode('active');
      } else {
        saveSessionPointer(studentId, null);
        setLocalSessionId(null);
        setResumeError('This saved quiz is no longer available. You can start a fresh quiz below.');
      }
    } catch (err) {
      saveSessionPointer(studentId, null);
      setLocalSessionId(null);
      setResumeError(
        err instanceof Error
          ? err.message
          : 'This saved quiz session has expired. Please start a new quiz.',
      );
      void loadCatalog(selectedLevel ?? undefined);
    } finally {
      setResuming(false);
    }
  };

  const handleRevealHint = async () => {
    if (!session || !currentQuestion) return;
    setHintOpen(true);
    if (hintUsed) return;
    setHintLoading(true);
    try {
      await api.recordAdaptiveQuizHint(session.id, {
        studentId,
        questionId: currentQuestion.id,
      });
      setHintUsed(true);
    } catch {
      // Keep hint visible locally even if network hiccups; submit also sends hintUsed=true
      setHintUsed(true);
    } finally {
      setHintLoading(false);
    }
  };

  const handleSubmitOrSkip = async (skipped: boolean) => {
    if (!session || !currentQuestion || submitting || feedback) return;
    if (!skipped && !selectedAnswer.trim()) return;
    if (submittedQuestionIdRef.current === currentQuestion.id) return;

    submittedQuestionIdRef.current = currentQuestion.id;
    setSubmitting(true);
    setActiveError(null);
    const elapsedSec = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));

    try {
      const outcome = await api.submitAdaptiveQuizAnswer(session.id, {
        studentId,
        questionId: currentQuestion.id,
        selectedAnswer: skipped ? '' : selectedAnswer.trim(),
        skipped,
        hintUsed,
        responseTimeSec: elapsedSec,
      });
      setSession(outcome.session);
      setFeedback({
        item: outcome.item,
        finished: outcome.finished,
        nextQuestion: outcome.nextQuestion,
        nextDifficultyLabel: outcome.nextDifficultyLabel,
        easierFollowUpQueued: outcome.easierFollowUpQueued,
        results: outcome.results,
      });
      if (outcome.finished) {
        saveSessionPointer(studentId, null);
        setLocalSessionId(null);
        await onDataChanged();
      }
    } catch (err) {
      submittedQuestionIdRef.current = null;
      setActiveError(
        err instanceof Error
          ? err.message
          : 'We could not save your answer. Please check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextAfterFeedback = () => {
    if (!feedback) return;
    if (feedback.finished && feedback.results) {
      setResults(feedback.results);
      setFeedback(null);
      setCurrentQuestion(null);
      setReviewExpanded(false);
      setViewMode('results');
      void loadCatalog(selectedLevel ?? undefined);
      return;
    }
    if (feedback.nextQuestion) {
      const nextQ = feedback.nextQuestion;
      setFeedback(null);
      resetQuestionControls(nextQ);
    }
  };

  const handleExitSession = async (action: 'save' | 'abandon') => {
    if (!session) {
      setShowExitModal(false);
      setViewMode('setup');
      return;
    }
    setSavingExit(true);
    try {
      await api.exitAdaptiveQuiz(session.id, { studentId, action });
      if (action === 'save') {
        saveSessionPointer(studentId, session.id);
        setLocalSessionId(session.id);
      } else {
        saveSessionPointer(studentId, null);
        setLocalSessionId(null);
      }
      setShowExitModal(false);
      setFeedback(null);
      setCurrentQuestion(null);
      setSession(null);
      setViewMode('setup');
      await loadCatalog(selectedLevel ?? undefined);
    } catch (err) {
      setActiveError(
        err instanceof Error ? err.message : 'Could not update quiz session. Please try again.',
      );
    } finally {
      setSavingExit(false);
    }
  };

  const handleStartAnotherQuiz = async () => {
    setResults(null);
    setFeedback(null);
    setSession(null);
    setCurrentQuestion(null);
    setViewMode('setup');
    await loadCatalog(selectedLevel ?? undefined);
  };

  const handlePracticeWeakTopic = () => {
    if (!results) return;
    const weakList =
      results.weakConcepts.length > 0 ? results.weakConcepts : results.developingConcepts;
    const weak = weakList[0];
    if (!weak) return;
    if (results.sourceMode === 'custom_syllabus' && results.syllabusId) {
      const uniqueTopicIds = Array.from(new Set(weakList.map((w) => w.topicId).filter(Boolean)));
      void handleStartQuiz({
        sourceMode: 'custom_syllabus',
        syllabusId: results.syllabusId,
        levelGroup: results.levelGroup,
        subject: results.subject,
        unitId: null,
        unitLabel: 'Weak Topics Practice',
        topicIds: uniqueTopicIds.length > 0 ? uniqueTopicIds : [weak.topicId],
        topicId: uniqueTopicIds.length === 1 ? uniqueTopicIds[0] : null,
        totalQuestions: 5,
      });
      return;
    }
    void handleStartQuiz({
      levelGroup: results.levelGroup ?? selectedLevel ?? catalog?.defaultLevelGroup,
      subject: weak.subject,
      topicId: weak.topicId,
      totalQuestions: 5,
    });
  };

  const handleLearnRecommended = () => {
    const rec = results?.recommendations[0];
    if (rec?.topicId) {
      onOpenLesson(rec.topicId);
    } else if (results?.topicId) {
      onOpenLesson(results.topicId);
    }
  };

  const handleOpenReview = () => {
    setReviewExpanded(true);
    requestAnimationFrame(() => {
      reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const resumableSummary = useMemo(() => {
    if (catalog?.activeSession) return catalog.activeSession;
    return null;
  }, [catalog?.activeSession]);

  // If localStorage has a session id that differs from catalog, keep resume honest
  const showResumeBanner = Boolean(resumableSummary && resumableSummary.status !== 'completed');

  // ---- ACTIVE QUIZ SCREEN (Distraction-Free) ----
  if (viewMode === 'active' && session && currentQuestion) {
    const validQuestion = isVisualQuestionSafe(currentQuestion);
    const totalQ = Math.max(session.totalQuestions, session.items.length + (feedback ? 0 : 1));
    const displayNumber = feedback ? feedback.item.questionNumber : Math.min(totalQ, session.items.length + 1);
    const progressPercent = Math.round(((feedback ? session.items.length : session.items.length) / Math.max(1, totalQ)) * 100);
    const canSubmit = !submitting && !feedback && selectedAnswer.trim().length > 0;
    const isCorrectFeedback = feedback?.item.status === 'correct';
    const isIncorrectFeedback = feedback?.item.status === 'incorrect';
    const isSkippedFeedback = feedback?.item.status === 'skipped';

    return (
      <div className="max-w-3xl mx-auto px-1 sm:px-0 py-2 space-y-5">
        {/* Top Session Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {currentQuestion.subject}
              {session.unitLabel ? ` · ${session.unitLabel}` : ''}
            </p>
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white truncate font-[var(--font-display)]">
              {session.topicName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowExitModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            Save &amp; Exit
          </button>
        </div>

        {/* Progress Bar + Question Meta */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
              Question {displayNumber} of {totalQ}
            </span>
            <div className="flex items-center gap-3">
              {submitting && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Saving progress...
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap ${difficultyTextTone(
                  currentQuestion.difficultyLabel,
                )}`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                {currentQuestion.difficultyLabel}
              </span>
            </div>
          </div>
          <div
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Quiz progress: ${displayNumber} of ${totalQ}`}
          >
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
              style={{ width: `${Math.max(feedback ? progressPercent : (displayNumber / Math.max(1, totalQ)) * 100 - 10, 6)}%` }}
            />
          </div>
        </div>

        {/* Main Question Card */}
        {!validQuestion ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                This question could not be loaded cleanly
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You can skip it safely without affecting your progress, or save and exit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSubmitOrSkip(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
              Skip Question
            </button>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-6">
            {/* Prompt */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {currentQuestion.conceptTag}
              </p>
              <h2
                className={`${
                  isYoung ? 'text-xl sm:text-2xl leading-snug' : 'text-lg sm:text-xl leading-relaxed'
                } font-semibold text-slate-900 dark:text-white`}
              >
                {currentQuestion.prompt}
              </h2>
            </div>

            {/* Optional Illustration */}
            {currentQuestion.visualAsset && !imageBroken && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 max-w-md mx-auto">
                <img
                  src={currentQuestion.visualAsset}
                  alt={currentQuestion.visualAlt || 'Visual illustration for this question'}
                  referrerPolicy="no-referrer"
                  onError={() => setImageBroken(true)}
                  className="w-full max-h-60 object-contain"
                />
              </div>
            )}

            {/* Answer Controls */}
            {currentQuestion.type === 'short_answer' ? (
              <div className="space-y-2">
                <label
                  htmlFor="aq-short-answer"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Your answer
                </label>
                <input
                  id="aq-short-answer"
                  type="text"
                  inputMode="decimal"
                  disabled={Boolean(feedback) || submitting}
                  value={selectedAnswer}
                  onChange={(e) => setSelectedAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canSubmit) {
                      e.preventDefault();
                      void handleSubmitOrSkip(false);
                    }
                  }}
                  placeholder="Type your answer here..."
                  className={`w-full px-4 py-3.5 min-h-[52px] rounded-xl border bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white ${
                    isYoung ? 'text-lg' : 'text-base'
                  } border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-70`}
                />
              </div>
            ) : (
              <fieldset
                className="space-y-3"
                disabled={Boolean(feedback) || submitting}
                aria-label="Answer choices"
              >
                <legend className="sr-only">Choose one answer</legend>
                {currentQuestion.options.map((opt, idx) => {
                  const isChosen = selectedAnswer === opt.id;
                  const letter = String.fromCharCode(65 + idx);
                  const isCorrectKey =
                    Boolean(feedback) &&
                    !isSkippedFeedback &&
                    feedback?.item.correctAnswer.toLowerCase() === opt.id.toLowerCase();
                  const isWrongChosen =
                    Boolean(feedback) &&
                    isIncorrectFeedback &&
                    feedback?.item.selectedAnswer.toLowerCase() === opt.id.toLowerCase();

                  let optionClasses =
                    'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30';

                  if (feedback) {
                    if (isCorrectKey) {
                      optionClasses =
                        'border-emerald-500 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                    } else if (isWrongChosen) {
                      optionClasses =
                        'border-amber-500 dark:border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100';
                    } else {
                      optionClasses =
                        'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400';
                    }
                  } else if (isChosen) {
                    optionClasses =
                      'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-950 dark:text-white ring-1 ring-indigo-600 dark:ring-indigo-400';
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedAnswer(opt.id)}
                      aria-pressed={isChosen}
                      className={`w-full flex items-center gap-3.5 text-left px-4 py-3.5 min-h-[54px] rounded-xl border transition-colors cursor-pointer disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${optionClasses}`}
                    >
                      <span
                        className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold border ${
                          isCorrectKey
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : isWrongChosen
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : isChosen && !feedback
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isCorrectKey ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : isWrongChosen ? (
                          <X className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          letter
                        )}
                      </span>
                      <span className={`${isYoung ? 'text-lg' : 'text-base'} font-medium flex-1`}>
                        {opt.label}
                      </span>
                      {isCorrectKey && (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                          Correct
                        </span>
                      )}
                      {isWrongChosen && (
                        <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                          Your pick
                        </span>
                      )}
                    </button>
                  );
                })}
              </fieldset>
            )}

            {/* Hint Box */}
            {hintOpen && !feedback && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    Hint {hintLoading ? '(saving...)' : ''}
                  </p>
                  <p className="text-amber-900/90 dark:text-amber-100/90">{currentQuestion.hint}</p>
                  <p className="text-xs text-amber-800/80 dark:text-amber-200/75">
                    Used hints are noted separately so we know what you can solve on your own.
                  </p>
                </div>
              </div>
            )}

            {/* Active Network Error */}
            {activeError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{activeError}</span>
              </div>
            )}

            {/* Action Buttons (before feedback) */}
            {!feedback ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRevealHint()}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    {hintOpen ? 'Hint shown' : 'Hint'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLesson(currentQuestion.topicId)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    Learn this concept
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmitOrSkip(true)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <SkipForward className="w-4 h-4" aria-hidden="true" />
                    Skip Question
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSubmitOrSkip(false)}
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Checking...
                    </>
                  ) : (
                    <>
                      Submit Answer
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              /* Friendly Answer Feedback Panel — Manual advance only */
              <div
                className={`rounded-xl border p-5 space-y-4 ${
                  isCorrectFeedback
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : isIncorrectFeedback
                    ? 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                <div className="flex items-start gap-3">
                  {isCorrectFeedback ? (
                    <CheckCircle2
                      className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : isIncorrectFeedback ? (
                    <Compass
                      className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <SkipForward
                      className="w-6 h-6 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1.5 flex-1">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {isCorrectFeedback
                        ? 'Great job!'
                        : isIncorrectFeedback
                        ? "Good attempt! Let's understand this."
                        : 'Skipped for now'}
                    </h3>
                    {isIncorrectFeedback && (
                      <p className="text-sm text-slate-800 dark:text-slate-200">
                        <span className="font-semibold">Correct answer:</span>{' '}
                        {feedback.item.correctAnswerLabel}
                      </p>
                    )}
                    {isSkippedFeedback ? (
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        This question is saved as skipped, separate from your correct and incorrect answers.
                      </p>
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {feedback.item.explanation}
                      </p>
                    )}
                    {isIncorrectFeedback && feedback.item.misconceptionNote && (
                      <p className="text-sm text-amber-900 dark:text-amber-200 pt-1">
                        <span className="font-semibold">Why that option trips students up:</span>{' '}
                        {feedback.item.misconceptionNote}
                      </p>
                    )}
                    {isIncorrectFeedback && feedback.item.workedExample && (
                      <p className="text-sm text-slate-700 dark:text-slate-300 bg-white/70 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-800/60 rounded-lg px-3 py-2 mt-2 leading-relaxed">
                        <span className="font-semibold">Worked solution:</span>{' '}
                        {feedback.item.workedExample}
                      </p>
                    )}
                    {isCorrectFeedback && feedback.item.hintUsed && (
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 pt-1">
                        You solved this with a hint, so we will keep the difficulty steady to build independent confidence.
                      </p>
                    )}
                    {!feedback.finished && feedback.easierFollowUpQueued && (
                      <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 pt-1">
                        Next up: a gentler follow-up question on this concept to help it click.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => onOpenLesson(currentQuestion.topicId)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer min-h-[44px]"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    Learn this concept
                  </button>
                  <button
                    type="button"
                    onClick={handleNextAfterFeedback}
                    className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    {feedback.finished ? 'View Results' : 'Next Question'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Save & Exit Confirmation Dialog */}
        {showExitModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="aq-exit-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="space-y-1.5">
                <h2 id="aq-exit-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                  Save your quiz progress?
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  You have answered {session.items.length} of {totalQ} questions. Save now and resume right where you left off anytime.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleExitSession('save')}
                  disabled={savingExit}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingExit ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
                  Save and Exit
                </button>
                <button
                  type="button"
                  onClick={() => setShowExitModal(false)}
                  disabled={savingExit}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Continue Quiz
                </button>
                <button
                  type="button"
                  onClick={() => void handleExitSession('abandon')}
                  disabled={savingExit}
                  className="w-full text-center py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  Close without saving
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- PERSONALIZED RESULTS SCREEN ----
  if (viewMode === 'results' && results) {
    const encouragement =
      results.scorePercent >= 80
        ? 'Strong session! You handled these questions confidently.'
        : results.scorePercent >= 50
        ? 'Steady progress! A quick review of a few concepts will make you even stronger.'
        : 'Every practice round helps you learn. Review the explanations below at your own pace.';

    return (
      <div className="max-w-4xl mx-auto py-2 space-y-6">
        {/* Hero Score Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
              {results.subject} · {results.topicName}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-[var(--font-display)]">
              Quiz Complete
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {encouragement}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Time: {formatDuration(results.timeTakenSec)}
              </span>
              {results.hintUsedCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Hints used: {results.hintUsedCount}
                </span>
              )}
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-4">
            <div className="text-center">
              <p className="text-3xl sm:text-4xl font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                {results.scorePercent}%
              </p>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {results.correctCount} of {results.totalQuestions}
              </p>
            </div>
          </div>
        </div>

        {/* 4 Breakdown Tiles */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Correct</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              {results.correctCount}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Incorrect</p>
            <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300 tabular-nums flex items-center gap-2">
              <XCircle className="w-5 h-5" aria-hidden="true" />
              {results.incorrectCount}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Skipped</p>
            <p className="mt-1 text-2xl font-bold text-slate-700 dark:text-slate-300 tabular-nums flex items-center gap-2">
              <SkipForward className="w-5 h-5" aria-hidden="true" />
              {results.skippedCount}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Attempted</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums flex items-center gap-2">
              <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {results.attemptedCount}
            </p>
          </div>
        </div>

        {/* Difficulty Progression Visual */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              How your difficulty adjusted
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Easy · Medium · Challenging
            </p>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {results.difficultyProgression.map((step) => {
              const barHeight =
                step.difficultyLevel <= 2 ? 'h-6' : step.difficultyLevel === 3 ? 'h-10' : 'h-14';
              const tone =
                step.status === 'correct'
                  ? 'bg-emerald-500 dark:bg-emerald-500'
                  : step.status === 'incorrect'
                  ? 'bg-amber-500 dark:bg-amber-500'
                  : 'bg-slate-300 dark:bg-slate-700';
              return (
                <div
                  key={step.questionNumber}
                  className="flex flex-col items-center gap-1.5"
                  title={`Q${step.questionNumber}: ${step.difficultyLabel} (${step.status})`}
                >
                  <div className="h-14 w-full flex items-end justify-center bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-100 dark:border-slate-800 p-1">
                    <div className={`w-full rounded-md ${barHeight} ${tone} transition-all`} />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                    Q{step.questionNumber}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Concept Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Strong concepts
            </h2>
            {results.strongConcepts.length > 0 ? (
              <ul className="space-y-2.5">
                {results.strongConcepts.map((c) => (
                  <li
                    key={c.conceptId}
                    className="flex items-center justify-between gap-2 text-sm border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{c.conceptName}</span>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                      {c.correct}/{c.attempted} correct
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Not enough data yet — answer at least 2 independent questions per concept to confirm mastery.
              </p>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Concepts to improve
            </h2>
            {results.weakConcepts.length > 0 ? (
              <ul className="space-y-2.5">
                {results.weakConcepts.map((c) => (
                  <li
                    key={c.conceptId}
                    className="flex items-center justify-between gap-2 text-sm border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{c.conceptName}</span>
                    <button
                      type="button"
                      onClick={() => onOpenLesson(c.topicId)}
                      className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Review lesson
                    </button>
                  </li>
                ))}
              </ul>
            ) : results.developingConcepts.length > 0 ? (
              <ul className="space-y-2.5">
                {results.developingConcepts.map((c) => (
                  <li
                    key={c.conceptId}
                    className="flex items-center justify-between gap-2 text-sm border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{c.conceptName}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {c.statusLabel}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No weak concepts spotted in this session.
              </p>
            )}
          </div>
        </div>

        {/* Recommended Next Learning Steps */}
        {results.recommendations.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Recommended next steps
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {results.recommendations.map((rec, idx) => (
                <button
                  key={`${rec.topicId}-${idx}`}
                  type="button"
                  onClick={() =>
                    rec.type === 'learn'
                      ? onOpenLesson(rec.topicId)
                      : void handleStartQuiz(
                          results.sourceMode === 'custom_syllabus' && results.syllabusId
                            ? {
                                sourceMode: 'custom_syllabus',
                                syllabusId: results.syllabusId,
                                levelGroup: results.levelGroup,
                                subject: rec.subject,
                                topicIds: [rec.topicId],
                                topicId: rec.topicId,
                                totalQuestions: 5,
                              }
                            : {
                                levelGroup: results.levelGroup,
                                subject: rec.subject,
                                topicId: rec.topicId,
                                totalQuestions: 5,
                              },
                        )
                  }
                  className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-950/60 transition-colors cursor-pointer space-y-1"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{rec.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {rec.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleOpenReview}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {reviewExpanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
            Review Answers
          </button>
          {results.weakConcepts.length > 0 && (
            <button
              type="button"
              onClick={handlePracticeWeakTopic}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Practice Weak Topics
            </button>
          )}
          <button
            type="button"
            onClick={handleLearnRecommended}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-sm font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            Learn Recommended Topics
          </button>
          <button
            type="button"
            onClick={() => void handleStartAnotherQuiz()}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            Start Another Quiz
          </button>
          {onReturnToDashboard && (
            <button
              type="button"
              onClick={onReturnToDashboard}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              Return to Dashboard
            </button>
          )}
        </div>

        {/* Expandable Answer Review */}
        {reviewExpanded && (
          <div
            ref={reviewSectionRef}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Answer Review ({results.reviewItems.length})
              </h2>
              <button
                type="button"
                onClick={() => setReviewExpanded(false)}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Collapse
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {results.reviewItems.map((item) => (
                <div key={item.questionId} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      Q{item.questionNumber} · {item.conceptTag}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{item.difficultyLabel}</span>
                      {item.hintUsed && (
                        <span className="text-amber-700 dark:text-amber-300">Hint used</span>
                      )}
                      <span
                        className={`font-semibold ${
                          item.status === 'correct'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : item.status === 'incorrect'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.status === 'correct'
                          ? 'Correct'
                          : item.status === 'incorrect'
                          ? 'Incorrect'
                          : 'Skipped'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    Your answer: <span className="font-medium">{item.selectedAnswerLabel}</span>
                    {item.status !== 'correct' && (
                      <>
                        {' '}
                        · Correct answer:{' '}
                        <span className="font-medium text-emerald-700 dark:text-emerald-300">
                          {item.correctAnswerLabel}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- ADAPTIVE QUIZ HOME & GUIDED SETUP ----
  const selectedTopicIsEmpty =
    setupMode === 'catalog' && Boolean(activeTopicCard) && !activeTopicCard?.hasQuestions;
  const canLaunchQuiz =
    setupMode === 'custom'
      ? Boolean(
          activeCustomSyllabus &&
            selectedCustomTopicIds.length > 0 &&
            customAvailableCount > 0 &&
            effectiveLength > 0 &&
            !starting,
        )
      : Boolean(selectedLevel && selectedSubject && availableCount > 0 && effectiveLength > 0 && !starting);

  return (
    <div className="max-w-5xl mx-auto py-1 space-y-6 escore-fade-up">
      {/* Welcome Header */}
      <div className="escore-card rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-[-0.025em] font-[var(--font-display)]">
            Adaptive Quiz
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Practice your syllabus with questions that adjust to your learning level.
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Welcome back, {firstName}. Upload a syllabus PDF or pick a saved subject — we start comfortably, give hints when needed, and step up as your confidence grows.
          </p>
        </div>
        <div className="shrink-0 flex flex-col sm:flex-row flex-wrap gap-2.5">
          {showResumeBanner && resumableSummary && (
            <button
              type="button"
              onClick={() => void handleResumeSession(resumableSummary.id)}
              disabled={resuming}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap"
            >
              {resuming ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="w-4 h-4" aria-hidden="true" />}
              Resume Quiz
            </button>
          )}
          <button
            type="button"
            onClick={() => setPdfWizardOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Upload Syllabus PDF
          </button>
          <button
            type="button"
            onClick={handleOpenAddCustomSyllabus}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl border border-indigo-200 dark:border-slate-700/80 bg-indigo-50/80 dark:bg-[#081020] hover:bg-indigo-100 dark:hover:bg-[#121E36] text-indigo-800 dark:text-cyan-300 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Manually
          </button>
        </div>
      </div>

      {/* Unfinished Session Resume Card */}
      {showResumeBanner && resumableSummary && (
        <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
              Unfinished quiz saved: {resumableSummary.topicName}
            </p>
            <p className="text-xs sm:text-sm text-amber-900/80 dark:text-amber-200/80 tabular-nums">
              {resumableSummary.subject} · Question {resumableSummary.currentQuestionNumber} of{' '}
              {resumableSummary.totalQuestions} · Saved {formatShortDate(resumableSummary.updatedAt)}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleResumeSession(resumableSummary.id)}
              disabled={resuming}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Resume Quiz
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Stale Resume Error Notice */}
      {resumeError && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{resumeError}</span>
        </div>
      )}

      {/* Loading / Error states for catalog */}
      {catalogLoading && !catalog ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400 mx-auto" aria-hidden="true" />
          <p className="text-sm text-slate-600 dark:text-slate-400">Loading your subjects and topics...</p>
        </div>
      ) : catalogError ? (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Could not load Adaptive Quiz
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{catalogError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog(selectedLevel ?? undefined)}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : catalog ? (
        <>
          {/* Top 3 Clear Options: Upload Syllabus / My Syllabuses / Practice Weak Topics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => setPdfWizardOpen(true)}
              className="escore-card-hover text-left p-4 sm:p-5 rounded-2xl border border-indigo-200/90 dark:border-blue-500/35 bg-indigo-50/70 dark:bg-blue-500/10 hover:border-indigo-400 dark:hover:border-cyan-400/60 cursor-pointer flex items-start gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <div className="shrink-0 w-11 h-11 rounded-xl bg-indigo-600 dark:bg-blue-600 text-white flex items-center justify-center shadow-xs">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  Upload Syllabus
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Upload a PDF and let ESCORE prepare questions from your syllabus.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSetupMode('custom');
                setSetupNotice(null);
              }}
              aria-pressed={setupMode === 'custom'}
              className={`escore-card-hover text-left p-4 sm:p-5 rounded-2xl border cursor-pointer flex items-start gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                setupMode === 'custom'
                  ? 'border-indigo-500 dark:border-cyan-400/60 bg-indigo-50/70 dark:bg-blue-500/10 ring-1 ring-indigo-500/20 dark:ring-cyan-400/20'
                  : 'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1628] hover:border-indigo-300 dark:hover:border-slate-600'
              }`}
            >
              <div
                className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center shadow-xs ${
                  setupMode === 'custom'
                    ? 'bg-indigo-600 dark:bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-[#121E36] text-slate-700 dark:text-slate-200'
                }`}
              >
                <FolderPlus className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-semibold text-slate-900 dark:text-white">
                    My Syllabuses
                  </p>
                  <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300">
                    {customSyllabuses.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Choose a syllabus you have already uploaded.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSetupMode('weak');
                setQuizType('weak_topics');
                setSetupNotice(null);
              }}
              aria-pressed={setupMode === 'weak'}
              className={`escore-card-hover text-left p-4 sm:p-5 rounded-2xl border cursor-pointer flex items-start gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                setupMode === 'weak'
                  ? 'border-amber-500 dark:border-amber-400/70 bg-amber-50/70 dark:bg-amber-500/10 ring-1 ring-amber-500/20'
                  : 'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1628] hover:border-amber-300 dark:hover:border-amber-500/50'
              }`}
            >
              <div
                className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center shadow-xs ${
                  setupMode === 'weak'
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-100 dark:bg-[#121E36] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Target className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-semibold text-slate-900 dark:text-white">
                    Practice Weak Topics
                  </p>
                  <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300">
                    {catalog.weakTopics?.length ?? 0}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Improve the topics you struggled with in previous quizzes.
                </p>
              </div>
            </button>
          </div>

          {/* Secondary Quick Switch to Built-in ESCORE Subjects + Guided 6-Step Progress Bar */}
          <div className="escore-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium">
              {GUIDED_STEPS.map((gs) => {
                const isActive =
                  (gs.step === 1 && setupMode !== 'weak') ||
                  (gs.step === 2 && Boolean(selectedSubject || activeCustomSyllabus)) ||
                  (gs.step === 3 &&
                    Boolean(
                      (setupMode === 'catalog' && selectedTopicId) ||
                        (setupMode === 'custom' && selectedCustomTopicIds.length > 0),
                    )) ||
                  (gs.step === 4 && Boolean(quizType)) ||
                  (gs.step === 5 && effectiveLength > 0) ||
                  (gs.step === 6 && canLaunchQuiz);
                return (
                  <li key={gs.step} className="flex items-center gap-1.5">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {gs.step}
                    </span>
                    <span
                      className={
                        isActive
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {gs.label}
                    </span>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              onClick={() => {
                setSetupMode('catalog');
                setQuizType('adaptive');
                setSetupNotice(null);
              }}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                setupMode === 'catalog'
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              Browse ESCORE Subjects
            </button>
          </div>

          {setupMode === 'weak' ? (
            <section className="escore-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Weak Topics Review
                </p>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Topics needing extra practice
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Only topics where you missed multiple questions or have unresolved mistakes appear here.
                </p>
              </div>
              {!catalog.weakTopics || catalog.weakTopics.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    No weak topics flagged yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Take an adaptive quiz from your syllabus or ESCORE subjects first — we will track real weak concepts automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSetupMode('catalog')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Start Practicing
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {catalog.weakTopics.map((wt) => (
                    <div
                      key={wt.topicId}
                      className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {wt.topicName}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {wt.subject} · {wt.unitLabel}
                        </p>
                        <p className="text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                          {wt.accuracyPercent !== null ? `${wt.accuracyPercent}% accuracy` : 'Unresolved mistakes'} ·{' '}
                          {wt.attempts} attempts · {wt.availableCount} questions ready
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={wt.availableCount === 0 || starting}
                          onClick={() =>
                            void handleStartQuiz({
                              sourceMode: wt.sourceMode,
                              syllabusId: wt.syllabusId ?? null,
                              subject: wt.subject,
                              topicId: wt.topicId,
                              topicIds: [wt.topicId],
                              quizType: 'weak_topics',
                              totalQuestions: Math.min(5, Math.max(1, wt.availableCount)),
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Practice Weak Topic
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLesson(wt.topicId)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Review Lesson
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : setupMode === 'custom' ? (
            <>
              {/* Custom Action Feedback Banner */}
              {customActionBanner && (
                <div
                  className={`rounded-xl border p-4 flex items-start justify-between gap-3 text-sm ${
                    customActionBanner.tone === 'ok'
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                      : customActionBanner.tone === 'warn'
                      ? 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
                      : 'border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 text-rose-950 dark:text-rose-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {customActionBanner.tone === 'ok' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>{customActionBanner.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCustomActionBanner(null)}
                    aria-label="Dismiss notice"
                    className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* My Subjects List */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      My Subjects
                    </p>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      Your saved syllabuses
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAddCustomSyllabus}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Add My Subject &amp; Syllabus
                  </button>
                </div>

                {customSyllabuses.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-8 text-center space-y-3">
                    <FolderPlus className="w-9 h-9 text-indigo-600 dark:text-indigo-400 mx-auto" aria-hidden="true" />
                    <div className="space-y-1 max-w-md mx-auto">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        No custom subjects added yet
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Paste, upload (PDF, Image, TXT, DOCX), or type your syllabus to build a personalized adaptive quiz for any subject.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenAddCustomSyllabus}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Add My Subject &amp; Syllabus
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {customSyllabuses.map((subj) => {
                      const isSelected = activeCustomSyllabus?.syllabusId === subj.syllabusId;
                      const levelLabel =
                        catalog.levelGroups.find((g) => g.id === subj.academicLevelGroup)?.label ??
                        subj.academicLevelGroup;
                      return (
                        <div
                          key={subj.syllabusId}
                          className={`rounded-2xl border p-4 transition-colors space-y-3 ${
                            isSelected
                              ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/35 ring-1 ring-indigo-600/20'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-600'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomSyllabusId(subj.syllabusId);
                              setSelectedCustomUnitId('__ALL__');
                              setSelectedCustomTopicIds(
                                subj.units.flatMap((u) => u.topics.map((t) => t.id)),
                              );
                              setSetupNotice(null);
                              setCustomActionBanner(null);
                            }}
                            className="w-full text-left space-y-1.5 cursor-pointer focus:outline-none"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                                {subj.subject}
                              </h3>
                              {isSelected && (
                                <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-1" aria-hidden="true" />
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {levelLabel}
                              {subj.classOrYear ? ` · ${subj.classOrYear}` : ''}
                              {subj.semester ? ` · Sem ${subj.semester}` : ''}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums pt-0.5">
                              <span className="text-slate-600 dark:text-slate-300">
                                {subj.units.length} {subj.units.length === 1 ? 'unit' : 'units'} · {subj.totalTopics}{' '}
                                {subj.totalTopics === 1 ? 'topic' : 'topics'}
                              </span>
                              <span
                                className={
                                  subj.availableCount > 0
                                    ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                                    : 'font-semibold text-amber-700 dark:text-amber-300'
                                }
                              >
                                {subj.availableCount} valid{' '}
                                {subj.availableCount === 1 ? 'question' : 'questions'}
                              </span>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSyllabus(subj);
                                  setCustomModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmSyllabus(subj)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-slate-900 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePracticeEntireSyllabus(subj)}
                              disabled={subj.availableCount === 0 || starting}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                              Practice Entire Syllabus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Selected Custom Subject: Units, Topics, Question Bank Availability */}
              {activeCustomSyllabus && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Step 1 · Select Unit &amp; Topics
                    </p>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {activeCustomSyllabus.subject}
                    </h2>
                  </div>

                  {/* Unit Filter Cards */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Filter by unit
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomUnitId('__ALL__');
                          setSelectedCustomTopicIds(
                            activeCustomSyllabus.units.flatMap((u) => u.topics.map((t) => t.id)),
                          );
                        }}
                        aria-pressed={selectedCustomUnitId === '__ALL__'}
                        className={`px-3.5 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          selectedCustomUnitId === '__ALL__'
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                        }`}
                      >
                        All Units ({activeCustomSyllabus.availableCount} Q)
                      </button>
                      {activeCustomSyllabus.units.map((u) => {
                        const active = selectedCustomUnitId === u.id;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomUnitId(u.id);
                              setSelectedCustomTopicIds(u.topics.map((t) => t.id));
                            }}
                            aria-pressed={active}
                            className={`px-3.5 py-2 min-h-[40px] rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                            }`}
                          >
                            {u.unitLabel} ({u.availableCount} Q)
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Topic Multi-Select Checkboxes */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Choose one or more topics ({selectedCustomTopicIds.length} of{' '}
                        {visibleCustomTopics.length} selected)
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomTopicIds(visibleCustomTopics.map((t) => t.id))}
                          className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCustomTopicIds([])}
                          className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {visibleCustomTopics.map((topic) => {
                        const checked = selectedCustomTopicIds.includes(topic.id);
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() =>
                              setSelectedCustomTopicIds((prev) =>
                                prev.includes(topic.id)
                                  ? prev.filter((id) => id !== topic.id)
                                  : [...prev, topic.id],
                              )
                            }
                            aria-pressed={checked}
                            className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                              checked
                                ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300'
                            }`}
                          >
                            <span
                              className={`shrink-0 mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center ${
                                checked
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {topic.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
                                <span className="text-slate-500 dark:text-slate-400">
                                  {topic.unitLabel}
                                </span>
                                {topic.pageRef && (
                                  <span className="text-slate-400 dark:text-slate-500">
                                    p. {topic.pageRef}
                                  </span>
                                )}
                                <span
                                  className={
                                    topic.availableCount > 0
                                      ? 'font-medium text-emerald-700 dark:text-emerald-300'
                                      : 'font-medium text-amber-700 dark:text-amber-300'
                                  }
                                >
                                  {topic.availableCount} / {topic.generationTarget ?? 20} Q
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${generationStatusTone(
                                    topic.generationStatus,
                                    topic.availableCount,
                                  )}`}
                                >
                                  {generationStatusLabel(topic.generationStatus, topic.availableCount)}
                                </span>
                                {topic.attempts > 0 && (
                                  <span className={masteryTone(topic.masteryLabel)}>
                                    {topic.masteryPercent !== null
                                      ? `${topic.masteryLabel} (${topic.masteryPercent}%)`
                                      : topic.masteryLabel}
                                  </span>
                                )}
                              </div>
                              {topic.availableCount === 0 && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-0.5">
                                  Questions are not ready for this topic yet.
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Honest Question Bank Availability Banner */}
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                      customAvailableCount === 0
                        ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30'
                        : customAvailableCount < 5
                        ? 'border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/60 dark:bg-indigo-950/30'
                        : 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/25'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                          {customAvailableCount === 0
                            ? '0 valid practice questions available for this selection'
                            : `${customAvailableCount} valid practice ${customAvailableCount === 1 ? 'question' : 'questions'} ready for this selection`}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                          {customAvailableCount === 0
                            ? catalog.aiConfigured
                              ? 'This quiz cannot start with zero questions. Generate syllabus-matched practice questions with AI, or add questions manually.'
                              : 'AI question generation is not configured on this server (GEMINI_API_KEY missing). Add practice questions manually to unlock this quiz.'
                            : 'Only verified questions linked strictly to your selected subject, unit, and topics are used.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleGenerateCustomQuestions()}
                          disabled={generatingQuestions || !catalog.aiConfigured || selectedCustomTopicIds.length === 0}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                        >
                          {generatingQuestions ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                          )}
                          {generatingQuestions
                            ? 'Preparing questions...'
                            : customAvailableCount > 0
                            ? 'Generate More Questions'
                            : 'Generate Questions'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setManualQuestionTopicId(
                              selectedCustomTopicIds[0] ?? visibleCustomTopics[0]?.id ?? null,
                            );
                            setManualQuestionModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          Add Question Manually
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </>
          ) : (
            <>
              {/* Step 1: Academic Level */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Step 1
                </p>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Choose academic level
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Defaults to your profile ({data.student.educationLevel})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {catalog.levelGroups.map((grp) => {
                const active = selectedLevel === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => void handleSelectLevel(grp.id)}
                    aria-pressed={active}
                    className={`text-left p-3.5 min-h-[76px] rounded-xl border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      active
                        ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-950 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600'
                    }`}
                  >
                    <p className="text-sm font-semibold">{grp.label}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {grp.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Subject & Topic Cards */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Step 2
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Choose subject and topic
              </h2>
            </div>

            {catalog.subjects.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {ZERO_QUESTIONS_MSG}
                </p>
              </div>
            ) : (
              <>
                {/* Subject Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {catalog.subjects.map((subj) => {
                    const isActive = selectedSubject === subj.name;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => handleSelectSubject(subj)}
                        aria-pressed={isActive}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isActive
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-600'
                        }`}
                      >
                        <div
                          className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
                            isActive
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {renderTopicIcon(subj.iconKey, 'w-5 h-5')}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {subj.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {subj.description}
                          </p>
                          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 tabular-nums pt-0.5">
                            {subj.availableCount} questions · {subj.topicCount}{' '}
                            {subj.topicCount === 1 ? 'topic' : 'topics'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Topic Cards for Selected Subject ONLY */}
                {activeSubjectCard && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Topics in {activeSubjectCard.name}
                      </h3>
                      {activeSubjectCard.availableCount > 0 && activeSubjectCard.topics.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTopicId('__ALL__');
                            setSetupNotice(null);
                          }}
                          aria-pressed={selectedTopicId === '__ALL__'}
                          className={`text-xs font-medium px-3 py-1.5 min-h-[36px] rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            selectedTopicId === '__ALL__'
                              ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          Practice mixed {activeSubjectCard.name} ({activeSubjectCard.availableCount})
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeSubjectCard.topics.map((topic) => {
                        const isSelected = selectedTopicId === topic.id;
                        const disabledTopic = !topic.hasQuestions;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => {
                              setSelectedTopicId(topic.id);
                              setSetupNotice(disabledTopic ? ZERO_QUESTIONS_MSG : null);
                            }}
                            aria-pressed={isSelected}
                            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              isSelected
                                ? disabledTopic
                                  ? 'border-amber-400 dark:border-amber-600 bg-amber-50/60 dark:bg-amber-950/30'
                                  : 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-600/20'
                                : disabledTopic
                                ? 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 opacity-80'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-600'
                            }`}
                          >
                            <div
                              className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${
                                isSelected && !disabledTopic
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {renderTopicIcon(topic.iconKey, 'w-4 h-4')}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {topic.name}
                                </p>
                                {isSelected && !disabledTopic && (
                                  <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
                                )}
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                                {topic.description}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs tabular-nums">
                                <span
                                  className={
                                    disabledTopic
                                      ? 'font-medium text-amber-700 dark:text-amber-300'
                                      : 'font-medium text-slate-700 dark:text-slate-200'
                                  }
                                >
                                  {topic.availableCount}{' '}
                                  {topic.availableCount === 1 ? 'question' : 'questions'}
                                </span>
                                <span className={masteryTone(topic.masteryLabel)}>
                                  {topic.masteryPercent !== null
                                    ? `${topic.masteryLabel} (${topic.masteryPercent}%)`
                                    : topic.masteryLabel}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Zero-question honest empty state */}
                    {selectedTopicIsEmpty && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle
                            className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <p className="text-sm text-amber-950 dark:text-amber-100">
                            {ZERO_QUESTIONS_MSG}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleChooseAnotherTopic}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950 cursor-pointer whitespace-nowrap"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          Choose Another Topic
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
            </>
          )}

          {/* Quiz Type, Quiz Length & Start Summary (hidden on Weak Topics empty view or until custom subject selected) */}
          {setupMode !== 'weak' && (setupMode === 'catalog' || Boolean(activeCustomSyllabus)) && (
            <>
              {/* Step 4: Quiz Type */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Step 4 · Quiz Type
                  </p>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Choose how you want to practice
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {QUIZ_TYPE_OPTIONS.map((opt) => {
                    const disabled =
                      (opt.id === 'weak_topics' && (catalog.weakTopics?.length ?? 0) === 0) ||
                      (opt.id === 'unit' && setupMode === 'custom' && selectedCustomUnitId === '__ALL__') ||
                      (opt.id === 'topic' &&
                        ((setupMode === 'custom' && selectedCustomTopicIds.length !== 1) ||
                          (setupMode === 'catalog' && (!selectedTopicId || selectedTopicId === '__ALL__'))));
                    const active = quizType === opt.id && !disabled;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setQuizType(opt.id)}
                        aria-pressed={active}
                        className={`text-left p-3.5 rounded-xl border transition-colors ${
                          disabled
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                            : active
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-950 dark:text-white cursor-pointer'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-indigo-300 cursor-pointer'
                        }`}
                      >
                        <p className="text-sm font-semibold">{opt.label}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 5: Quiz Length */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Step 5 · Quiz Length
                  </p>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Choose quiz length
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  {LENGTH_OPTIONS.map((opt) => {
                    const supported = availableCount >= opt.count;
                    const active = !customLengthMode && supported && selectedLength === opt.count;
                    return (
                      <button
                        key={opt.count}
                        type="button"
                        disabled={!supported}
                        onClick={() => {
                          setCustomLengthMode(false);
                          setSelectedLength(opt.count);
                        }}
                        aria-pressed={active}
                        className={`text-left p-4 rounded-xl border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          !supported
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                            : active
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-950 dark:text-white cursor-pointer'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold">{opt.label}</p>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            ~{opt.estMinutes} min
                          </span>
                        </div>
                        <p className="mt-1 text-xs tabular-nums">
                          {supported
                            ? opt.description
                            : availableCount > 0
                            ? `Needs ${opt.count} (${availableCount} ready)`
                            : 'No questions yet'}
                        </p>
                      </button>
                    );
                  })}

                  <div
                    className={`p-4 rounded-xl border transition-colors ${
                      customLengthMode
                        ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <label
                      htmlFor="aq-custom-length"
                      className="block text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      Custom Length
                    </label>
                    <div className="flex items-center gap-2 mt-1.5">
                      <input
                        id="aq-custom-length"
                        type="number"
                        min={1}
                        max={Math.max(1, Math.min(30, availableCount))}
                        disabled={availableCount === 0}
                        value={selectedLength}
                        onChange={(e) => {
                          setCustomLengthMode(true);
                          const val = Math.max(
                            1,
                            Math.min(Math.max(1, Math.min(30, availableCount)), Number(e.target.value) || 1),
                          );
                          setSelectedLength(val);
                        }}
                        className="w-20 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white tabular-nums"
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        max {Math.min(30, availableCount)}
                      </span>
                    </div>
                  </div>
                </div>

                {availableCount > 0 && availableCount < 5 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    This selection currently has {availableCount}{' '}
                    {availableCount === 1 ? 'question' : 'questions'}. You can start a shorter {availableCount}-question practice round now.
                  </p>
                )}
                {availableCount >= 5 && availableCount < 15 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Only lengths supported by the {availableCount} valid questions in this selection are enabled.
                  </p>
                )}
              </section>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Step 6 · Ready to begin
                    </p>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {setupMode === 'custom'
                        ? activeCustomSyllabus
                          ? activeCustomUnit
                            ? `${activeCustomUnit.unitLabel} (${selectedCustomTopicIds.length} ${selectedCustomTopicIds.length === 1 ? 'topic' : 'topics'})`
                            : `${activeCustomSyllabus.subject} (${selectedCustomTopicIds.length} ${selectedCustomTopicIds.length === 1 ? 'topic' : 'topics'})`
                          : 'Add or select a subject'
                        : activeTopicCard
                        ? activeTopicCard.name
                        : selectedTopicId === '__ALL__' && activeSubjectCard
                        ? `Mixed ${activeSubjectCard.name}`
                        : activeSubjectCard?.name ?? 'Choose a topic'}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                      {setupMode === 'custom'
                        ? `${activeCustomSyllabus?.subject ?? 'No subject selected'} · ${
                            effectiveLength > 0
                              ? `${effectiveLength} ${effectiveLength === 1 ? 'question' : 'questions'} (~${estimatedMinutes} min)`
                              : '0 valid questions available'
                          }`
                        : `${selectedLevelInfo?.label ?? data.student.educationLevel} · ${
                            activeSubjectCard?.name ?? 'No subject selected'
                          } · ${
                            effectiveLength > 0
                              ? `${effectiveLength} ${effectiveLength === 1 ? 'question' : 'questions'} (~${estimatedMinutes} min)`
                              : '0 questions available'
                          }`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleStartQuiz()}
                    disabled={!canLaunchQuiz}
                    className="inline-flex items-center justify-center gap-2 px-7 py-3 min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    {starting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Preparing Quiz...
                      </>
                    ) : (
                      <>
                        Start Quiz
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {setupNotice && !selectedTopicIsEmpty && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{setupNotice}</span>
                  </div>
                )}

                {setupMode === 'catalog' && catalog.hasSampleNotice && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sample practice content is included for quick learning and may not represent a complete board syllabus.
                  </p>
                )}
              </section>
            </>
          )}

          {/* Recent Results & How It Works */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Recent Quiz Results */}
            <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Recent quiz results
              </h2>
              {catalog.recentResults.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                  Your finished Adaptive Quizzes will appear here with your score and progress.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {catalog.recentResults.map((item) => (
                    <div
                      key={item.sessionId}
                      className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.topicName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.subject} · {formatShortDate(item.completedAt)} · {item.correctCount} right,{' '}
                          {item.incorrectCount} missed
                          {item.skippedCount > 0 ? `, ${item.skippedCount} skipped` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                          {item.scorePercent}%
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleResumeSession(item.sessionId, true)}
                          className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* How It Works */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                How it works
              </h2>
              <ol className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center tabular-nums">
                    1
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white">Start comfortably:</strong> We begin with a friendly question matched to what you already know.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center tabular-nums">
                    2
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white">Learn as you go:</strong> Wrong answers show clear explanations and bring an easier follow-up question.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center tabular-nums">
                    3
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white">Step up when ready:</strong> Two right answers in a row without hints move you up a level.
                  </span>
                </li>
              </ol>
            </section>
          </div>
        </>
      ) : null}

      {/* Custom Syllabus Create / Edit Modal */}
      <CustomSyllabusModal
        open={customModalOpen}
        studentId={studentId}
        defaultLevelGroup={selectedLevel ?? catalog?.defaultLevelGroup ?? 'classes_6_10'}
        defaultClassOrYear={data.student.educationLevel}
        initialSyllabus={editingSyllabus}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingSyllabus(null);
        }}
        onSaved={(saved, aiConfigured) => {
          void handleCustomSyllabusSaved(saved, aiConfigured);
        }}
      />

      {/* Manual Question Entry Modal */}
      {activeCustomSyllabus && (
        <ManualQuestionModal
          open={manualQuestionModalOpen}
          studentId={studentId}
          syllabus={activeCustomSyllabus}
          defaultTopicId={manualQuestionTopicId}
          onClose={() => setManualQuestionModalOpen(false)}
          onAdded={(updatedSyllabus) => {
            setCatalog((prev) =>
              prev
                ? {
                    ...prev,
                    customSyllabuses: prev.customSyllabuses.map((s) =>
                      s.syllabusId === updatedSyllabus.syllabusId ? updatedSyllabus : s,
                    ),
                  }
                : prev,
            );
            setCustomActionBanner({
              tone: 'ok',
              text: `Saved your manual practice question in "${updatedSyllabus.subject}". (${updatedSyllabus.availableCount} total valid questions ready.)`,
            });
          }}
        />
      )}

      {/* Delete Custom Syllabus Confirmation Dialog */}
      {deleteConfirmSyllabus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-syllabus-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="space-y-1.5">
              <h2
                id="delete-syllabus-title"
                className="text-lg font-semibold text-slate-900 dark:text-white"
              >
                Delete "{deleteConfirmSyllabus.subject}"?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This will remove the saved syllabus from My Subjects. Completed quiz results stay in your history.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmSyllabus(null)}
                disabled={deletingSyllabus}
                className="px-4 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteCustomSyllabus()}
                disabled={deletingSyllabus}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deletingSyllabus && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Delete Subject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guided PDF-to-Adaptive-Quiz Wizard */}
      <PdfSyllabusWizardModal
        open={pdfWizardOpen}
        studentId={studentId}
        defaultLevelGroup={selectedLevel ?? catalog?.defaultLevelGroup ?? 'classes_6_10'}
        defaultClassOrYear={data.student.educationLevel}
        onClose={() => setPdfWizardOpen(false)}
        onCompleted={async (savedList, aiReady) => {
          setSetupMode('custom');
          if (savedList.length > 0) {
            const first = savedList[0];
            setSelectedCustomSyllabusId(first.syllabusId);
            setSelectedCustomUnitId('__ALL__');
            setSelectedCustomTopicIds(first.units.flatMap((u) => u.topics.map((t) => t.id)));
            setCustomActionBanner({
              tone: first.availableCount > 0 ? 'ok' : 'warn',
              text:
                first.availableCount > 0
                  ? `Saved ${savedList.length} ${savedList.length === 1 ? 'subject' : 'subjects'} from your syllabus with ${savedList.reduce((sum, s) => sum + s.availableCount, 0)} valid questions ready to practice.`
                  : aiReady
                  ? `Saved "${first.subject}". Use "Generate Questions with AI" below to prepare practice questions.`
                  : `Saved "${first.subject}". AI generation is unavailable right now — add questions manually to begin.`,
            });
          }
          await loadCatalog(selectedLevel ?? undefined);
        }}
        onSwitchToManual={handleOpenAddCustomSyllabus}
      />

      {/* Hidden localSessionId reference prevents unused lint warning if user clears local cache */}
      {localSessionId && !showResumeBanner && null}
    </div>
  );
}
