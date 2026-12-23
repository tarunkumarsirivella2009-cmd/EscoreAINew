import { ArrowRight, Beaker, BookOpen, CheckCircle2, ClipboardCheck, ShieldAlert, Target } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { t, translateTopicName, type AppLanguage } from '../lib/i18n.ts';

interface LearningGapDetectorViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  onOpenLesson: (topicId: string) => void;
  onOpenLab: (labId: string) => void;
  onStartPrereqTest: (subject: string, topicId: string) => void;
  onStartRetest: (subject: string, topicId: string) => void;
}

const CYCLE_STEPS = [
  { key: 'diagnose', label: 'Assess' },
  { key: 'prereq_check', label: 'Diagnose' },
  { key: 'teach', label: 'Teach' },
  { key: 'experiment', label: 'Experiment' },
  { key: 'retest', label: 'Retest' },
  { key: 'updated', label: 'Update' },
] as const;

export function LearningGapDetectorView({
  data,
  lang,
  bilingual,
  onOpenLesson,
  onOpenLab,
  onStartPrereqTest,
  onStartRetest,
}: LearningGapDetectorViewProps) {
  const gaps = data.learningGaps;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            {t('cycle.title', lang, bilingual)}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            {t('gaps.title', lang, bilingual)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {t('gaps.subtitle', lang, bilingual)}
          </p>
        </div>
        <button
          onClick={() => onStartRetest(data.student.subjects[0] ?? 'All Subjects', gaps[0]?.topicId ?? '')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Target className="w-4 h-4" />
          Run Diagnostic Check
        </button>
      </div>

      {/* Learning Cycle Banner */}
      <section className="p-5 rounded-2xl bg-gradient-to-br from-[#0B1120] via-slate-900 to-violet-950 text-white border border-slate-800">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {CYCLE_STEPS.map((step, idx) => (
            <div
              key={step.key}
              className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-col gap-1"
            >
              <span className="font-mono text-[11px] text-cyan-300 tabular-nums">0{idx + 1}</span>
              <span className="text-sm font-semibold">{step.label}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-300 mt-4 leading-relaxed">
          Evidence guarantee: ESCORE never marks a prerequisite concept weak without at least 2 graded assessment responses. When evidence is insufficient, it recommends a short prerequisite check first.
        </p>
      </section>

      {/* Gap Cards */}
      {gaps.length > 0 ? (
        <div className="space-y-5">
          {gaps.map((gap) => {
            const stageIdx = CYCLE_STEPS.findIndex((s) => s.key === gap.cycleStage);
            const topicLabel = translateTopicName(gap.topicId, gap.topicName, lang, bilingual);
            const prereqLabel = gap.prerequisite
              ? translateTopicName(gap.prerequisite.topicId, gap.prerequisite.topicName, lang, bilingual)
              : null;

            return (
              <article
                key={gap.id}
                className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{gap.subject}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          gap.classification === 'assessment_confirmed_difficulty'
                            ? 'text-rose-700 dark:text-rose-300'
                            : gap.classification === 'possible_prerequisite_gap'
                            ? 'text-amber-700 dark:text-amber-300'
                            : gap.classification === 'student_reported_difficulty'
                            ? 'text-blue-700 dark:text-cyan-300'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t(`gap.${gap.classification}`, lang)}
                      </span>
                      <span>·</span>
                      <span>
                        {t('gaps.confidence', lang)}: <strong className="text-slate-800 dark:text-slate-200">{gap.confidence}</strong> ({gap.attempts} answers)
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {gap.misconceptionName ? `${topicLabel}: ${gap.misconceptionName}` : gap.suspectedGap || topicLabel}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {gap.evidenceSummary}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {gap.masteryPercent !== null ? `${gap.masteryPercent}%` : '—'}
                    </p>
                    <p className="text-xs text-slate-500">Weighted mastery</p>
                  </div>
                </div>

                {/* Cycle Progress Strip */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {CYCLE_STEPS.map((st, idx) => (
                    <span
                      key={st.key}
                      className={`inline-flex items-center gap-1 ${
                        idx < stageIdx
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : idx === stageIdx
                          ? 'text-blue-700 dark:text-cyan-300 font-bold underline underline-offset-4'
                          : 'text-slate-400'
                      }`}
                    >
                      {st.label}
                      {idx < CYCLE_STEPS.length - 1 && <ArrowRight className="w-3 h-3 text-slate-300 dark:text-slate-700" />}
                    </span>
                  ))}
                </div>

                {/* Prerequisite Evidence Box */}
                {gap.prerequisite && (
                  <div
                    className={`p-4 rounded-xl border text-sm space-y-2 ${
                      gap.prerequisite.status === 'verified_weak'
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900'
                        : gap.prerequisite.status === 'verified_strong'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900'
                        : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                        {gap.prerequisite.status === 'verified_strong' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-amber-600" />
                        )}
                        {t('gaps.prereqStatus', lang)}: {prereqLabel}
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {gap.prerequisite.status === 'insufficient_evidence'
                          ? 'Insufficient evidence'
                          : `${gap.prerequisite.masteryPercent ?? 0}% (${gap.prerequisite.attempts} answers)`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {gap.prerequisite.note}
                    </p>
                  </div>
                )}

                {/* Recommended Next Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {gap.prerequisite && gap.prerequisite.status !== 'verified_strong' && (
                    <button
                      onClick={() => onStartPrereqTest(gap.subject, gap.prerequisite!.topicId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-lg hover:bg-amber-200 transition-colors cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      {t('action.checkPrereq', lang)}
                    </button>
                  )}
                  <button
                    onClick={() => onOpenLesson(gap.topicId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {t('action.openLesson', lang)}
                  </button>
                  {gap.recommendedLabId && (
                    <button
                      onClick={() => onOpenLab(gap.recommendedLabId!)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 hover:border-violet-500 rounded-lg transition-colors cursor-pointer"
                    >
                      <Beaker className="w-3.5 h-3.5" />
                      {gap.recommendedLabTitle ?? t('action.openLab', lang)}
                    </button>
                  )}
                  <button
                    onClick={() => onStartRetest(gap.subject, gap.topicId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-cyan-500 rounded-lg transition-colors cursor-pointer"
                  >
                    <Target className="w-3.5 h-3.5" />
                    {gap.classification === 'student_reported_difficulty' || gap.classification === 'insufficient_evidence'
                      ? 'Start short diagnostic'
                      : t('action.retest', lang)}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No active learning gaps detected right now
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Run a Smart Diagnostic Test to check unassessed chapters and verify prerequisite readiness.
          </p>
        </div>
      )}
    </div>
  );
}
