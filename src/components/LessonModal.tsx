import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import type { Topic } from '../types/escore.ts';
import { api, ApiError } from '../lib/api.ts';

interface LessonModalProps {
  topicId: string | null;
  missedQuestionId?: string | null;
  studentId: string;
  completedLessons: string[];
  onClose: () => void;
  onLessonCompleted: () => Promise<void>;
  onStartPractice: (subject: string, topicId: string) => void;
  onSelectTopic: (topicId: string) => void;
  onNavigateToSyllabus?: () => void;
}

export function LessonModal({
  topicId,
  missedQuestionId,
  studentId,
  completedLessons,
  onClose,
  onLessonCompleted,
  onStartPractice,
  onSelectTopic,
  onNavigateToSyllabus,
}: LessonModalProps) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [prerequisites, setPrerequisites] = useState<Topic[]>([]);
  const [practiceCount, setPracticeCount] = useState(0);
  const [recommendationContext, setRecommendationContext] = useState<{
    missedPrompt: string;
    selectedAnswerLabel: string | null;
    correctAnswerLabel: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOrphaned, setIsOrphaned] = useState(false);
  const [isRetryable, setIsRetryable] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchLesson = useCallback(() => {
    if (!topicId) return;
    setLoading(true);
    setError(null);
    setIsOrphaned(false);
    setIsRetryable(false);
    setTopic(null);
    api
      .getLesson(topicId, { studentId, questionId: missedQuestionId ?? undefined })
      .then((res) => {
        setTopic(res.topic);
        setPrerequisites(res.prerequisites);
        setPracticeCount(res.practiceCount);
        setRecommendationContext(res.recommendationContext ?? null);
      })
      .catch((err) => {
        if (err instanceof ApiError) {
          setError(err.message);
          setIsOrphaned(Boolean(err.orphanedTopic));
          setIsRetryable(Boolean(err.retryable) || !err.orphanedTopic);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load lesson.');
          setIsRetryable(true);
        }
      })
      .finally(() => setLoading(false));
  }, [topicId, studentId, missedQuestionId]);

  useEffect(() => {
    if (!topicId) return;
    fetchLesson();
  }, [topicId, fetchLesson]);

  if (!topicId) return null;

  const isCompleted = topic ? completedLessons.includes(topic.id) : false;

  const handleMarkDone = async () => {
    if (!topic) return;
    setSaving(true);
    try {
      await api.completeLesson(topic.id, studentId);
      await onLessonCompleted();
    } finally {
      setSaving(false);
    }
  };

  const lesson = topic?.lesson ?? null;
  const workedExamples =
    lesson?.workedExamples && lesson.workedExamples.length > 0
      ? lesson.workedExamples
      : lesson?.workedExample
      ? [lesson.workedExample]
      : [];

  return (
    <div
      className="escore-backdrop-enter fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Topic Lesson"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#0B1222] h-full overflow-y-auto border-l border-slate-200/80 dark:border-slate-800/90 shadow-2xl shadow-slate-950/50 flex flex-col">
        <div className="sticky top-0 z-10 bg-white/90 dark:bg-[#0B1222]/90 backdrop-blur-md px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/90 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <BookOpen className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
            <span>{topic ? `${topic.subject} · ${topic.unit}` : 'Personalized Lesson'}</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close lesson"
            className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-6 space-y-6">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Preparing your personalized lesson…
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Structuring concepts, formulas, worked examples, and targeted practice from your syllabus.
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="p-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-3">
              <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {isOrphaned && onNavigateToSyllabus && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToSyllabus();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Return to My Syllabus
                  </button>
                )}
                {isRetryable && !isOrphaned && (
                  <button
                    type="button"
                    onClick={fetchLesson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                )}
              </div>
            </div>
          )}

          {!loading && topic && (
            <>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {topic.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {lesson ? `Estimated ${lesson.estimatedMinutes} min` : 'Personalized syllabus lesson'}
                  {topic.sampleContent ? ' · Curated reference lesson' : ''}
                </p>
              </div>

              {recommendationContext && (
                <section className="p-4 rounded-xl bg-violet-50/80 dark:bg-violet-950/35 border border-violet-200 dark:border-violet-900/70 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-violet-900 dark:text-violet-300">
                    <Target className="w-4 h-4" />
                    <span>Why You Received This Recommendation</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    You missed a question on this topic: <strong>{recommendationContext.missedPrompt}</strong>
                  </p>
                  {(recommendationContext.selectedAnswerLabel || recommendationContext.correctAnswerLabel) && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {recommendationContext.selectedAnswerLabel && (
                        <>
                          Your answer: <strong>{recommendationContext.selectedAnswerLabel}</strong> ·{' '}
                        </>
                      )}
                      {recommendationContext.correctAnswerLabel && (
                        <>
                          Expected concept: <strong>{recommendationContext.correctAnswerLabel}</strong>
                        </>
                      )}
                    </p>
                  )}
                </section>
              )}

              {prerequisites.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Recommended prerequisites to check first
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {prerequisites.map((pre) => (
                      <button
                        key={pre.id}
                        onClick={() => onSelectTopic(pre.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
                      >
                        {pre.name}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {topic.hasLessonContent && lesson ? (
                <>
                  <section className="space-y-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      1. Simple Explanation
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {lesson.summary}
                    </p>
                    {lesson.keyPoints.length > 0 && (
                      <ul className="space-y-1.5 pt-2 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                        {lesson.keyPoints.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {lesson.importantConcepts && lesson.importantConcepts.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        2. Important Concepts
                      </h3>
                      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                        {lesson.importantConcepts.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {lesson.formulas && lesson.formulas.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        Key Formulas
                      </h3>
                      <div className="grid gap-2.5">
                        {lesson.formulas.map((f, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {f.symbol}
                              </span>
                              {f.units && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Units: {f.units}
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-sm font-semibold text-blue-800 dark:text-cyan-300">
                              {f.expression}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">{f.meaning}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {workedExamples.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        Worked {workedExamples.length > 1 ? 'Examples' : 'Example'}
                      </h3>
                      {workedExamples.map((ex, exIdx) => (
                        <div
                          key={exIdx}
                          className="p-5 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/70 space-y-3"
                        >
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {workedExamples.length > 1 ? `Example ${exIdx + 1}: ` : ''}
                            {ex.prompt}
                          </p>
                          <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                            {ex.steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                          <p className="text-sm font-semibold text-blue-800 dark:text-blue-300 pt-1">
                            Answer: <span className="font-mono">{ex.answer}</span>
                          </p>
                        </div>
                      ))}
                    </section>
                  )}

                  <section className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70">
                    <h3 className="text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1">
                      Common Mistakes to Avoid
                    </h3>
                    <p className="text-sm text-amber-950 dark:text-amber-100">{lesson.commonTrap}</p>
                  </section>

                  {lesson.quickRevision && lesson.quickRevision.length > 0 && (
                    <section className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/70 space-y-2">
                      <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                        Quick Revision Checklist
                      </h3>
                      <ul className="space-y-1 text-xs text-emerald-950 dark:text-emerald-100 list-disc pl-4">
                        {lesson.quickRevision.map((qr, idx) => (
                          <li key={idx}>{qr}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Learning material not yet generated
                  </p>
                  <button
                    type="button"
                    onClick={fetchLesson}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Generate Personalized Lesson
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {topic && !loading && (
          <div className="sticky bottom-0 bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-md px-6 py-4 border-t border-slate-200/80 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
            <button
              disabled={saving || isCompleted}
              onClick={handleMarkDone}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border transition-all cursor-pointer ${
                isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/80 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:border-emerald-500/70'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isCompleted ? 'Lesson Completed' : saving ? 'Saving…' : 'Mark Lesson Completed'}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartPractice(topic.subject, topic.id);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Practice This Topic{practiceCount > 0 ? ` (${practiceCount})` : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
