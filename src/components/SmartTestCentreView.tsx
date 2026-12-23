import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import type {
  DashboardPayload,
  SmartTestDifficultyFilter,
  SmartTestOptionsPayload,
  SmartTestType,
} from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { getTranslatedQuestion, t, type AppLanguage } from '../lib/i18n.ts';
import { formatShortDate } from '../lib/constants.ts';

interface SmartTestCentreViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  presetConfig?: {
    testType: SmartTestType;
    subject: string;
    topicId: string | null;
  } | null;
  onClearPreset?: () => void;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string, questionId?: string | null) => void;
  onOpenLab: (labId: string) => void;
}

interface TestQuestion {
  id: string;
  subject: string;
  topicId: string;
  topicName: string;
  difficulty: 'foundation' | 'core' | 'stretch';
  type: 'mcq' | 'true_false' | 'short_answer';
  prompt: string;
  options: Array<{ id: string; label: string }>;
  hint: string;
  conceptTag: string;
  syllabusReference?: string | null;
  pageRef?: number | null;
}

const TEST_TYPES: Array<{ id: SmartTestType; label: string }> = [
  { id: 'diagnostic', label: 'Diagnostic Test' },
  { id: 'topic', label: 'Topic Test' },
  { id: 'chapter', label: 'Chapter Test' },
  { id: 'daily_challenge', label: 'Daily Challenge' },
  { id: 'weekly', label: 'Weekly Assessment' },
  { id: 'prerequisite', label: 'Prerequisite Test' },
  { id: 'mastery', label: 'Post-Learning Mastery' },
  { id: 'custom', label: 'Custom Practice' },
];

export function SmartTestCentreView({
  data,
  lang,
  bilingual,
  presetConfig,
  onClearPreset,
  onDataChanged,
  onOpenLesson,
  onOpenLab,
}: SmartTestCentreViewProps) {
  const [testType, setTestType] = useState<SmartTestType>('diagnostic');
  const [subject, setSubject] = useState<string>(data.student.subjects[0] ?? 'All Subjects');
  const [topicId, setTopicId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<SmartTestDifficultyFilter>('mixed');
  const [questionCount, setQuestionCount] = useState(4);
  const [timeLimitMin, setTimeLimitMin] = useState<number>(0); // 0 = untimed

  const [options, setOptions] = useState<SmartTestOptionsPayload | null>(null);
  const [optionsLoading, setOptionsLoading] = useState<boolean>(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<'setup' | 'active' | 'confirm' | 'review'>('setup');
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [busy, setBusy] = useState(false);
  const [launchingTest, setLaunchingTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [retryableError, setRetryableError] = useState(false);
  const [reviewData, setReviewData] = useState<{
    attempt: DashboardPayload['smartTestAttempts'][number];
    detailedReview: Array<{
      questionId: string;
      prompt: string;
      subject: string;
      topicId: string;
      topicName: string;
      selectedAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      isUnanswered: boolean;
      explanation: string;
      misconceptionName: string | null;
      whySelectedWrong?: string | null;
      conceptTag?: string;
      syllabusReference?: string | null;
    }>;
    unansweredCount: number;
    incorrectCount: number;
    strongTopics?: Array<{
      topicId: string;
      topicName: string;
      subject: string;
      correct: number;
      incorrect: number;
      total: number;
      percent: number;
    }>;
    weakTopics: Array<{
      topicId: string;
      topicName: string;
      subject: string;
      correct: number;
      incorrect: number;
      total: number;
      percent: number;
    }>;
    recommendedLessonTarget: {
      topicId: string;
      topicName: string;
      subject: string;
      questionId: string | null;
    } | null;
  } | null>(null);

  const optionsReqId = useRef(0);
  const activeStudentIdRef = useRef(data.student.id);
  const inFlightRef = useRef(false);

  const loadOptions = useCallback(async (studentId: string, requestedSubject: string) => {
    const reqId = ++optionsReqId.current;
    setOptionsLoading(true);
    setOptionsError(null);
    try {
      const res = await api.getSmartTestOptions(studentId, requestedSubject || undefined);
      if (reqId !== optionsReqId.current || activeStudentIdRef.current !== studentId) return;
      setOptions(res);
      if (res.selectedSubject && requestedSubject !== res.selectedSubject) {
        setSubject(res.selectedSubject);
      }
      // Ensure any previously chosen topicId actually exists in the resolved subject's topic list
      setTopicId((prev) => (prev && res.topics.some((tp) => tp.id === prev) ? prev : ''));
    } catch (err) {
      if (reqId !== optionsReqId.current || activeStudentIdRef.current !== studentId) return;
      setOptions(null);
      setOptionsError(err instanceof Error ? err.message : 'Unable to load syllabus topics for this subject.');
    } finally {
      if (reqId === optionsReqId.current) {
        setOptionsLoading(false);
      }
    }
  }, []);

  // Reset all incompatible state whenever the active student profile changes
  useEffect(() => {
    activeStudentIdRef.current = data.student.id;
    const defaultSubject = data.student.subjects[0] ?? 'All Subjects';
    setPhase('setup');
    setQuestions([]);
    setActiveIdx(0);
    setAnswers({});
    setMarked({});
    setSecondsLeft(null);
    setReviewData(null);
    setError(null);
    setWarning(null);
    setTopicId('');
    setSubject(defaultSubject);
    setOptions(null);
    void loadOptions(data.student.id, defaultSubject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.student.id]);

  // Refetch strictly scoped topics when the subject changes
  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    setTopicId('');
    setError(null);
    void loadOptions(data.student.id, nextSubject);
  };

  // Validate selected topic & difficulty counts from the live server-resolved options
  const selectedTopic = useMemo(
    () => (topicId && options ? options.topics.find((tp) => tp.id === topicId) ?? null : null),
    [topicId, options],
  );

  const activeDifficultyCounts = useMemo(() => {
    if (!options) return { mixed: 0, foundation: 0, core: 0, stretch: 0 };
    if (selectedTopic) return selectedTopic.difficultyCounts;
    if (subject === 'All Subjects') return options.allSubjectsDifficultyCounts;
    return options.selectedSubjectDifficultyCounts;
  }, [options, selectedTopic, subject]);

  const availableMatchingCount = activeDifficultyCounts[difficulty] ?? 0;

  const hasTopicsForSubject = Boolean(options && options.topics.length > 0);

  const canStartForSelection =
    subject === 'All Subjects'
      ? availableMatchingCount > 0 || hasTopicsForSubject
      : hasTopicsForSubject;

  const infoOrValidationMessage = useMemo((): { kind: 'error' | 'info'; text: string } | null => {
    if (optionsLoading) return null;
    if (optionsError) return { kind: 'error', text: optionsError };
    if (!options || !subject) return { kind: 'error', text: 'Select a subject belonging to your profile to begin.' };
    if (topicId && !selectedTopic) {
      return { kind: 'error', text: 'Selected topic does not belong to the chosen subject. Resetting selection.' };
    }
    if (!hasTopicsForSubject && subject !== 'All Subjects') {
      return {
        kind: 'error',
        text: `No topics available for ${subject}. Add a syllabus for this subject or select another subject.`,
      };
    }
    if (subject === 'All Subjects' && availableMatchingCount === 0 && !hasTopicsForSubject) {
      return { kind: 'error', text: 'No topics or questions are available for this student profile yet.' };
    }
    if (selectedTopic && availableMatchingCount === 0) {
      return {
        kind: 'info',
        text: `No ${difficulty === 'mixed' ? '' : `${difficulty} `}questions saved for "${selectedTopic.name}" yet — clicking Start will prepare curriculum-aligned questions automatically.`,
      };
    }
    if (availableMatchingCount === 0 && canStartForSelection) {
      return {
        kind: 'info',
        text: `Questions for ${subject} will be prepared automatically from your syllabus when you click Start.`,
      };
    }
    return null;
  }, [
    optionsLoading,
    optionsError,
    options,
    subject,
    topicId,
    selectedTopic,
    hasTopicsForSubject,
    availableMatchingCount,
    difficulty,
    canStartForSelection,
  ]);

  const canStartTest =
    !busy &&
    !optionsLoading &&
    !optionsError &&
    Boolean(subject) &&
    (!topicId || Boolean(selectedTopic)) &&
    canStartForSelection;

  const launchTest = useCallback(
    async (
      chosenType: SmartTestType,
      chosenSub: string,
      chosenTopicId: string | null,
      chosenDifficulty: SmartTestDifficultyFilter,
    ) => {
      if (inFlightRef.current) return;
      if (!chosenSub) {
        setError('Please select a valid subject before starting.');
        setRetryableError(false);
        return;
      }
      inFlightRef.current = true;
      setBusy(true);
      setLaunchingTest(true);
      setError(null);
      setWarning(null);
      setRetryableError(false);
      try {
        const res = await api.getSmartTestQuestions({
          studentId: data.student.id,
          testType: chosenType,
          subject: chosenSub,
          topicId: chosenTopicId || null,
          difficulty: chosenDifficulty,
          questionCount,
        });
        if (res.questions.length === 0) {
          setError(res.message || 'No questions available for this subject and topic yet.');
          setRetryableError(true);
          return;
        }
        setQuestions(res.questions);
        setActiveIdx(0);
        setAnswers({});
        setMarked({});
        setStartedAt(Date.now());
        setSecondsLeft(timeLimitMin > 0 ? timeLimitMin * 60 : null);
        setReviewData(null);
        setWarning(res.warning ?? null);
        setPhase('active');
        void loadOptions(data.student.id, chosenSub);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to start test.');
        setRetryableError(true);
      } finally {
        inFlightRef.current = false;
        setBusy(false);
        setLaunchingTest(false);
      }
    },
    [data.student.id, questionCount, timeLimitMin, loadOptions],
  );

  useEffect(() => {
    if (!presetConfig) return;
    const presetSubj = presetConfig.subject || data.student.subjects[0] || 'All Subjects';
    const presetTopic = presetConfig.topicId ?? '';
    setTestType(presetConfig.testType);
    setSubject(presetSubj);
    setTopicId(presetTopic);
    void loadOptions(data.student.id, presetSubj);
    void launchTest(presetConfig.testType, presetSubj, presetTopic || null, difficulty);
    onClearPreset?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetConfig]);

  const submitTest = async (autoSubmitted = false) => {
    setBusy(true);
    setError(null);
    try {
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const typeLabel = TEST_TYPES.find((tt) => tt.id === testType)?.label ?? 'Smart Test';
      const resolvedTopicName = selectedTopic?.name ?? questions[0]?.topicName ?? subject;
      const title = topicId
        ? `${resolvedTopicName} · ${typeLabel}`
        : `${subject} · ${typeLabel}`;

      const res = await api.submitSmartTest({
        studentId: data.student.id,
        title,
        testType,
        subject,
        topicId: topicId || null,
        difficulty,
        answers: questions.map((q) => ({ questionId: q.id, selectedAnswer: answers[q.id] ?? '' })),
        timeTakenSec: elapsed,
        timedLimitSec: timeLimitMin > 0 ? timeLimitMin * 60 : null,
        autoSubmitted,
      });
      setReviewData(res);
      setPhase('review');
      setSecondsLeft(null);
      await onDataChanged();
      void loadOptions(data.student.id, subject);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit test.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (phase !== 'active' || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      void submitTest(true);
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, secondsLeft]);

  const answeredCount = questions.filter((q) => (answers[q.id] ?? '').trim().length > 0).length;
  const markedCount = questions.filter((q) => marked[q.id]).length;
  const activeQ = questions[activeIdx];
  const localizedActive = activeQ
    ? getTranslatedQuestion(activeQ.id, activeQ.prompt, '', activeQ.hint, lang)
    : null;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const scopeParts = [
    data.student.educationLevel,
    data.student.streamOrBranch,
    data.student.semesterOrYear,
    data.student.boardOrUniversity,
  ].filter(Boolean);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t('test.title', lang, bilingual)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t('test.subtitle', lang, bilingual)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Active scope: <span className="font-medium text-slate-700 dark:text-slate-200">{scopeParts.join(' · ')}</span>
          </p>
        </div>
        {phase !== 'setup' && (
          <button
            onClick={() => {
              setPhase('setup');
              setSecondsLeft(null);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Test Setup
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {retryableError && phase === 'setup' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void launchTest(testType, subject, topicId || null, difficulty)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 hover:bg-rose-800 text-white cursor-pointer disabled:opacity-50"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {warning && phase === 'active' && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{warning}</span>
        </div>
      )}

      {phase === 'setup' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Configure Assessment
              </h2>
              {optionsLoading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading syllabus…
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Test Type</span>
                <select
                  value={testType}
                  onChange={(e) => setTestType(e.target.value as SmartTestType)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {TEST_TYPES.map((tt) => (
                    <option key={tt.id} value={tt.id}>
                      {tt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Subject</span>
                <select
                  aria-label="Subject"
                  value={subject}
                  disabled={optionsLoading && !options}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                >
                  {(options?.subjects ?? data.student.subjects.map((name) => ({ name, topicCount: 0, questionCount: 0 }))).map((sub) => (
                    <option key={sub.name} value={sub.name}>
                      {sub.name}
                    </option>
                  ))}
                  <option value="All Subjects">All Subjects</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Specific Topic (optional)</span>
                <select
                  aria-label="Specific Topic"
                  value={topicId}
                  disabled={optionsLoading || !hasTopicsForSubject}
                  onChange={(e) => {
                    setTopicId(e.target.value);
                    setError(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {optionsLoading ? (
                    <option value="">Loading topics…</option>
                  ) : !hasTopicsForSubject ? (
                    <option value="">No topics available for this subject.</option>
                  ) : (
                    <>
                      <option value="">Any topic in subject</option>
                      {(() => {
                        const byUnit = new Map<string, Array<NonNullable<typeof options>['topics'][number]>>();
                        for (const tp of options?.topics ?? []) {
                          const unitName = (tp as any).unit || 'Syllabus Topics';
                          const list = byUnit.get(unitName) ?? [];
                          list.push(tp);
                          byUnit.set(unitName, list);
                        }
                        return Array.from(byUnit.entries()).map(([unitName, unitTopics]) => (
                          <optgroup key={unitName} label={unitName}>
                            {unitTopics.map((tp) => (
                              <option key={tp.id} value={tp.id}>
                                {subject === 'All Subjects' ? `${tp.name} (${tp.subject})` : tp.name}
                                {tp.questionCount === 0
                                  ? ' — Questions will be generated automatically'
                                  : ` — ${tp.questionCount} Q`}
                              </option>
                            ))}
                          </optgroup>
                        ));
                      })()}
                    </>
                  )}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Difficulty</span>
                <select
                  aria-label="Difficulty"
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value as SmartTestDifficultyFilter);
                    setError(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="mixed">Mixed (Adaptive){options ? ` — ${activeDifficultyCounts.mixed} Q` : ''}</option>
                  <option value="foundation">Foundation{options ? ` — ${activeDifficultyCounts.foundation} Q` : ''}</option>
                  <option value="core">Core{options ? ` — ${activeDifficultyCounts.core} Q` : ''}</option>
                  <option value="stretch">Stretch{options ? ` — ${activeDifficultyCounts.stretch} Q` : ''}</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Questions</span>
                <select
                  aria-label="Questions"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value={2}>2 questions (Quick check)</option>
                  <option value={3}>3 questions</option>
                  <option value={4}>4 questions</option>
                  <option value={5}>5 questions</option>
                  <option value={6}>6 questions</option>
                  <option value={8}>8 questions</option>
                  <option value={10}>10 questions</option>
                  <option value={12}>12 questions</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-600 dark:text-slate-400">Optional Time Limit</span>
                <select
                  aria-label="Time Limit"
                  value={timeLimitMin}
                  onChange={(e) => setTimeLimitMin(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value={0}>Untimed (Recommended)</option>
                  <option value={3}>3 minutes</option>
                  <option value={5}>5 minutes</option>
                  <option value={10}>10 minutes</option>
                </select>
              </label>
            </div>

            {infoOrValidationMessage && (
              <div
                role="status"
                className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs ${
                  infoOrValidationMessage.kind === 'error'
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                    : 'bg-blue-50/80 dark:bg-blue-950/35 border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200'
                }`}
              >
                <AlertCircle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    infoOrValidationMessage.kind === 'error'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-blue-600 dark:text-cyan-400'
                  }`}
                />
                <span>{infoOrValidationMessage.text}</span>
              </div>
            )}

            {subject && subject !== 'All Subjects' && hasTopicsForSubject && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    setRetryableError(false);
                    try {
                      await api.generateQuestions({
                        studentId: data.student.id,
                        subject,
                        topicId: topicId || options?.topics[0]?.id || '',
                        difficulty,
                        count: 4,
                      });
                      await loadOptions(data.student.id, subject);
                      setError(null);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to generate questions.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-cyan-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Target className="w-3.5 h-3.5" />}
                  Generate 4 AI Questions for {selectedTopic ? selectedTopic.name : subject}
                </button>
              </div>
            )}

            {!optionsLoading && availableMatchingCount > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {Math.min(questionCount, availableMatchingCount)} of {availableMatchingCount} matching{' '}
                {availableMatchingCount === 1 ? 'question' : 'questions'} in{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {selectedTopic ? selectedTopic.name : subject}
                </span>
                {selectedTopic ? ` · ${selectedTopic.source === 'merged' ? 'Syllabus & catalog' : selectedTopic.source === 'syllabus' ? 'Confirmed syllabus' : 'Subject catalog'}` : ''}
                .
              </p>
            )}

            {!optionsLoading && canStartForSelection && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Subject</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate">{subject}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Topic</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate">
                    {selectedTopic ? selectedTopic.name : 'Any topic in subject'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Academic level</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right">{data.student.educationLevel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Questions</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right tabular-nums">
                    {questionCount} ({availableMatchingCount} ready)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Difficulty</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right capitalize">{difficulty}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Time limit</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                    {timeLimitMin > 0 ? `${timeLimitMin} minutes` : 'Untimed'}
                  </span>
                </div>
              </div>
            )}

            {launchingTest && (
              <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-cyan-300 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Preparing your personalized quiz from your syllabus...</span>
              </div>
            )}

            <button
              type="button"
              disabled={!canStartTest}
              onClick={() => void launchTest(testType, subject, topicId || null, difficulty)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {launchingTest ? 'Preparing quiz…' : busy ? 'Loading…' : t('action.start', lang)}
            </button>
          </section>

          {/* Attempt History */}
          <section className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white tabular-nums">
              Previous Attempts ({data.smartTestAttempts.length})
            </h2>
            {data.smartTestAttempts.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.smartTestAttempts.slice(0, 6).map((att) => (
                  <div key={att.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{att.title}</p>
                      <p className="text-slate-500 dark:text-slate-400 capitalize">
                        {att.testType.replace('_', ' ')} · {formatShortDate(att.completedAt)}
                        {att.autoSubmitted ? ' · Auto-submitted' : ''}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums text-blue-700 dark:text-cyan-300 shrink-0">
                      {att.scorePercent}%
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No Smart Test attempts recorded yet for {data.student.name}. Start one on the left to build comparison history.
              </p>
            )}
          </section>
        </div>
      )}

      {phase === 'active' && activeQ && (
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Question {activeIdx + 1} of {questions.length} · {activeQ.subject} · {activeQ.topicName} ·{' '}
                <span className="capitalize">{activeQ.difficulty}</span>
              </div>
              {secondsLeft !== null && (
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                    secondsLeft < 60 ? 'text-rose-600 dark:text-rose-400' : 'text-blue-700 dark:text-cyan-300'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  {formatTimer(secondsLeft)}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 dark:bg-cyan-400 transition-all duration-300"
                  style={{ width: `${Math.round(((activeIdx + 1) / Math.max(1, questions.length)) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Progress: {activeIdx + 1}/{questions.length}</span>
                <span>Answered: {answeredCount}/{questions.length}</span>
              </div>
            </div>

            {lang !== 'en' && localizedActive && !localizedActive.verifiedTranslation && (
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3 py-2 rounded-lg">
                {t('action.translationUnavailable', lang)}
              </p>
            )}

            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
              {localizedActive?.prompt ?? activeQ.prompt}
            </h2>

            {activeQ.type === 'short_answer' ? (
              <input
                type="text"
                value={answers[activeQ.id] ?? ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [activeQ.id]: e.target.value }))}
                placeholder="Enter numerical answer"
                className="w-full max-w-xs px-4 py-3 text-base font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            ) : (
              <div className="space-y-2.5">
                {activeQ.options.map((opt) => {
                  const chosen = answers[activeQ.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [activeQ.id]: opt.id }))}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                        chosen
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-cyan-100'
                          : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="font-mono text-xs mr-2 uppercase text-slate-400">{opt.id}.</span>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMarked((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }))}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  marked[activeQ.id]
                    ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {t('action.markReview', lang)}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={activeIdx === 0}
                  onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  {t('action.previous', lang)}
                </button>
                {activeIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    {t('action.next', lang)}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhase('confirm')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    {t('action.submit', lang)}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Navigation Palette */}
          <aside className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">Question Palette</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAns = (answers[q.id] ?? '').trim().length > 0;
                const isFlag = marked[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`h-10 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      idx === activeIdx ? 'ring-2 ring-blue-500 border-blue-600' : ''
                    } ${
                      isFlag
                        ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-900 dark:text-amber-200'
                        : isAns
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
              <p>{t('test.answered', lang)}: <strong className="font-mono tabular-nums">{answeredCount}</strong></p>
              <p>{t('test.unanswered', lang)}: <strong className="font-mono tabular-nums">{questions.length - answeredCount}</strong></p>
              <p>{t('test.marked', lang)}: <strong className="font-mono tabular-nums">{markedCount}</strong></p>
            </div>
            <button
              type="button"
              onClick={() => setPhase('confirm')}
              className="w-full py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              Finish &amp; Submit
            </button>
          </aside>
        </div>
      )}

      {phase === 'confirm' && (
        <div className="max-w-lg p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t('test.confirmSubmit', lang)}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            You answered <strong className="tabular-nums">{answeredCount}</strong> of{' '}
            <strong className="tabular-nums">{questions.length}</strong> questions (
            <span className="tabular-nums">{markedCount}</span> marked for review). Submitting will score your answers,
            update your Academic Readiness Map, and log any misconceptions under {data.student.name}.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitTest(false)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Grading…' : 'Confirm Submit'}
            </button>
            <button
              type="button"
              onClick={() => setPhase('active')}
              className="px-5 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
            >
              Return to Test
            </button>
          </div>
        </div>
      )}

      {phase === 'review' && reviewData && (() => {
        const recTarget = reviewData.recommendedLessonTarget ?? (reviewData.attempt.topicBreakdown[0]
          ? {
              topicId: reviewData.attempt.topicBreakdown[0].topicId,
              topicName: reviewData.attempt.topicBreakdown[0].topicName,
              subject: subject,
              questionId:
                reviewData.detailedReview.find(
                  (d) => !d.isCorrect && d.topicId === reviewData.attempt.topicBreakdown[0].topicId,
                )?.questionId ?? null,
            }
          : null);
        const wrongItems = reviewData.detailedReview.filter((d) => !d.isCorrect);
        const wrongByTopic = new Map<
          string,
          {
            topicId: string;
            topicName: string;
            subject: string;
            firstQuestionId: string;
            items: typeof wrongItems;
          }
        >();
        for (const item of wrongItems) {
          const entry = wrongByTopic.get(item.topicId) ?? {
            topicId: item.topicId,
            topicName: item.topicName,
            subject: item.subject || subject,
            firstQuestionId: item.questionId,
            items: [],
          };
          entry.items.push(item);
          wrongByTopic.set(item.topicId, entry);
        }
        const weakTopicsList =
          reviewData.weakTopics.length > 0
            ? reviewData.weakTopics
            : reviewData.attempt.topicBreakdown
                .filter((tb) => tb.percent < 100)
                .map((tb) => ({
                  ...tb,
                  subject: subject,
                  incorrect: tb.total - tb.correct,
                }));

        return (
          <div className="space-y-6">
            <section className="p-6 rounded-2xl bg-gradient-to-br from-[#0B1120] via-slate-900 to-violet-950 text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-cyan-300 font-medium">{reviewData.attempt.title}</p>
                <h2 className="font-display text-3xl font-bold mt-1 tabular-nums">
                  {reviewData.attempt.correctCount} / {reviewData.attempt.totalQuestions} ({reviewData.attempt.scorePercent}%)
                </h2>
                <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-slate-300 tabular-nums">
                  <span>
                    Correct: <strong className="text-emerald-300">{reviewData.attempt.correctCount}</strong>
                  </span>
                  <span>
                    Incorrect: <strong className="text-rose-300">{reviewData.incorrectCount}</strong>
                  </span>
                  <span>
                    Unanswered: <strong className="text-amber-300">{reviewData.unansweredCount}</strong>
                  </span>
                </div>
                {weakTopicsList.length > 0 && (
                  <p className="text-xs text-cyan-200 mt-2">
                    Weak topics identified:{' '}
                    <span className="font-semibold">
                      {weakTopicsList.map((wt) => `${wt.topicName} (${wt.percent}%)`).join(', ')}
                    </span>
                  </p>
                )}
                {(reviewData.strongTopics ?? []).length > 0 && (
                  <p className="text-xs text-emerald-300 mt-1">
                    Strong topics:{' '}
                    <span className="font-semibold">
                      {(reviewData.strongTopics ?? []).map((st) => `${st.topicName} (${st.percent}%)`).join(', ')}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {recTarget && (
                  <button
                    type="button"
                    onClick={() => onOpenLesson(recTarget.topicId, recTarget.questionId)}
                    className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-300 hover:bg-cyan-200 rounded-lg cursor-pointer"
                  >
                    Open Recommended Lesson
                  </button>
                )}
                {(() => {
                  const topicLabMap: Record<string, string> = {
                    'btech-integration': 'math-area-curve',
                    'int-diff': 'math-slope-diff',
                    'c10-quadratics': 'math-functions',
                    'c10-stats': 'math-probability',
                    'c10-electricity': 'physics-ohms-law',
                    'c10-trig': 'physics-projectile',
                    'btech-dsa': 'prog-loop-array',
                  };
                  const topTopicId = recTarget?.topicId ?? '';
                  const matchedLab = topicLabMap[topTopicId];
                  if (!matchedLab) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onOpenLab(matchedLab)}
                      className="px-4 py-2 text-xs font-semibold text-white border border-slate-600 hover:border-cyan-300 rounded-lg cursor-pointer"
                    >
                      Practice in Lab
                    </button>
                  );
                })()}
              </div>
            </section>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {reviewData.attempt.topicBreakdown.map((tb) => {
                const isWeak = tb.correct < tb.total;
                const matchedWrong = wrongByTopic.get(tb.topicId);
                return (
                  <div
                    key={tb.topicId}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{tb.topicName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {tb.correct}/{tb.total} correct
                        </p>
                      </div>
                      <span className="font-mono text-lg font-bold tabular-nums text-blue-700 dark:text-cyan-300">
                        {tb.percent}%
                      </span>
                    </div>
                    {isWeak && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(tb.topicId, matchedWrong?.firstQuestionId ?? null)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                        >
                          Open Lesson
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void launchTest('topic', matchedWrong?.subject || subject, tb.topicId, difficulty)
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          Practice This Topic
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {wrongByTopic.size > 0 && (
              <section className="p-5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Incorrect Answers Grouped by Topic ({wrongItems.length})
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Open the personalized lesson for any missed concept or launch a targeted topic practice quiz.
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {Array.from(wrongByTopic.values()).map((grp) => (
                    <div
                      key={grp.topicId}
                      className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{grp.topicName}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {grp.subject} · {grp.items.length} missed {grp.items.length === 1 ? 'question' : 'questions'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenLesson(grp.topicId, grp.firstQuestionId)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            Open Lesson
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void launchTest('topic', grp.subject, grp.topicId, difficulty)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            Practice This Topic
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="space-y-3">
              {reviewData.detailedReview.map((item) => {
                const loc = getTranslatedQuestion(item.questionId, item.prompt, item.explanation, '', lang);
                return (
                  <article
                    key={item.questionId}
                    className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-blue-700 dark:text-cyan-300">{item.topicName}</p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{loc.prompt}</p>
                      </div>
                      {item.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {item.isCorrect ? 'Correct' : item.isUnanswered ? 'Unanswered' : 'Incorrect'} · Your answer:{' '}
                      <strong>{item.selectedAnswer}</strong> · Correct: <strong>{item.correctAnswer}</strong>
                    </p>
                    {!item.isCorrect && item.conceptTag && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Concept tested: <strong className="text-slate-700 dark:text-slate-200">{item.conceptTag}</strong>
                      </p>
                    )}
                    {item.misconceptionName && (
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        <Target className="w-3.5 h-3.5 inline mr-1" />
                        Possible misconception: <strong>{item.misconceptionName}</strong>
                        {item.whySelectedWrong ? ` — ${item.whySelectedWrong}` : ''}
                      </p>
                    )}
                    {!item.isCorrect && !item.misconceptionName && item.whySelectedWrong && (
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Why the selected answer is wrong: {item.whySelectedWrong}
                      </p>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{loc.explanation}</p>
                    {item.syllabusReference && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Syllabus reference: <span className="italic">{item.syllabusReference}</span>
                      </p>
                    )}
                    {!item.isCorrect && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(item.topicId, item.questionId)}
                          className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
                        >
                          Open Recommended Lesson
                        </button>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void launchTest('topic', item.subject || subject, item.topicId, difficulty)}
                          className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Practice Again
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
