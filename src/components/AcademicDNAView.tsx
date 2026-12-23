import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Compass,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardPayload, TopicMastery } from '../types/escore.ts';

interface AcademicDNAViewProps {
  data: DashboardPayload;
  onOpenLesson: (topicId: string) => void;
  onStartAssessment: (
    subject: string,
    topicId: string | null,
    mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice',
  ) => void;
  onNavigate: (tab: string) => void;
}

function dnaLabel(m: TopicMastery): {
  label: string;
  color: string;
  bg: string;
} {
  if (m.attempts < 2 || m.weightedMastery === null) {
    return {
      label: 'Insufficient evidence',
      color: 'text-slate-600 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700',
    };
  }
  if (m.weightedMastery >= 85) {
    return {
      label: 'Mastered',
      color: 'text-emerald-800 dark:text-emerald-300',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
    };
  }
  if (m.weightedMastery >= 70) {
    return {
      label: 'Improving',
      color: 'text-cyan-800 dark:text-cyan-300',
      bg: 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800',
    };
  }
  if (m.weightedMastery >= 50) {
    return {
      label: 'Needs practice',
      color: 'text-amber-800 dark:text-amber-300',
      bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
    };
  }
  return {
    label: 'Priority weakness',
    color: 'text-rose-800 dark:text-rose-300',
    bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
  };
}

export function AcademicDNAView({
  data,
  onOpenLesson,
  onStartAssessment,
  onNavigate,
}: AcademicDNAViewProps) {
  const strongestSubject = [...data.subjectSummaries]
    .filter((s) => s.averagePercent !== null)
    .sort((a, b) => (b.averagePercent ?? 0) - (a.averagePercent ?? 0))[0];

  const weakestSubject = [...data.subjectSummaries]
    .filter((s) => s.averagePercent !== null)
    .sort((a, b) => (a.averagePercent ?? 0) - (b.averagePercent ?? 0))[0];

  const calibration = data.responseCalibration.filter((b) => b.count > 0);
  const measuredVsEstimated = data.topicMasteries
    .filter((t) => t.attempts >= 1)
    .slice(0, 8)
    .map((t) => ({
      name: t.topicName.length > 14 ? `${t.topicName.slice(0, 12)}…` : t.topicName,
      measured: t.accuracyPercent ?? 0,
      estimated: t.weightedMastery ?? 0,
    }));

  const topWeak = data.weakTopics[0];
  const openMistakes = data.mistakes.filter((m) => !m.resolved);

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Academic Intelligence Profile
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            Academic DNA — {data.student.name}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Continuously updated from stored exams, adaptive assessments, response times, and
            mistake patterns. Measured accuracy and recency-weighted mastery estimates are shown
            separately.
          </p>
        </div>
        <button
          onClick={() =>
            onStartAssessment(
              topWeak?.subject || data.student.subjects[0] || 'All Subjects',
              topWeak?.topicId || null,
              'diagnostic',
            )
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-violet-700 hover:from-blue-800 hover:to-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          Calibrate DNA with Diagnostic
        </button>
      </div>

      {/* DNA Summary Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Overall Measured Score</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1.5">
            {data.overallPerformance !== null ? `${data.overallPerformance}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            From {data.academicRecords.length} stored exam record{data.academicRecords.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Estimated Ability (θ)</p>
          <p className="font-mono text-3xl font-semibold text-violet-700 dark:text-violet-400 tabular-nums mt-1.5">
            {data.student.theta.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            2PL IRT scale (-3.0 to +3.0)
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Strongest Subject</p>
          <p className="font-display text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 truncate">
            {strongestSubject ? strongestSubject.subject : 'Not measured'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {strongestSubject ? `${strongestSubject.averagePercent}% average` : 'Add exam scores'}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Priority Subject</p>
          <p className="font-display text-lg font-bold text-rose-700 dark:text-rose-400 mt-1.5 truncate">
            {weakestSubject ? weakestSubject.subject : 'Not measured'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {weakestSubject ? `${weakestSubject.averagePercent}% average` : 'Add exam scores'}
          </p>
        </div>
      </div>

      {/* Measured vs Estimated Mastery + Prediction Calibration */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-blue-600" />
              Measured Accuracy vs. Estimated Mastery
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Estimated mastery applies exponential recency weighting to newer attempts.
            </p>
          </div>
          {measuredVsEstimated.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={measuredVsEstimated} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val}%`, '']} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="measured" name="Measured Accuracy %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="estimated" name="Estimated Mastery %" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-950/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              Complete a topic assessment to compare measured vs. estimated mastery.
            </div>
          )}
        </section>

        <section className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-600" />
              Response Prediction Calibration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares predicted probability of answering correctly against actual outcomes.
            </p>
          </div>
          {calibration.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calibration} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val}%`, '']} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="predictedAvg" name="Predicted %" fill="#0891B2" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actualAvg" name="Actual %" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] flex items-center justify-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-950/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              No diagnostic calibration buckets recorded yet.
            </div>
          )}
        </section>
      </div>

      {/* Weakness Detection Engine Evidence Table */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-rose-600" />
              Weakness Detection Engine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Topics require at least 2 recorded questions before being classified — single missed items never label a student weak.
            </p>
          </div>
          <button
            onClick={() => onNavigate('mentor')}
            className="text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Ask AI Mentor about these gaps <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {data.topicMasteries.map((tm) => {
            const cls = dnaLabel(tm);
            return (
              <div
                key={tm.topicId}
                className={`p-4 rounded-xl border space-y-2 ${cls.bg}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tm.subject}</p>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {tm.topicName}
                    </h3>
                  </div>
                  <span className={`text-xs font-semibold shrink-0 ${cls.color}`}>
                    {cls.label}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {tm.evidence}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                  <span className="font-mono text-slate-500 tabular-nums">
                    Measured: {tm.accuracyPercent !== null ? `${tm.accuracyPercent}%` : '—'} · Est:{' '}
                    {tm.weightedMastery !== null ? `${tm.weightedMastery}%` : '—'}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => onOpenLesson(tm.topicId)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Learn
                    </button>
                    <button
                      onClick={() => onStartAssessment(tm.subject, tm.topicId, 'topic_practice')}
                      className="font-semibold text-violet-700 dark:text-violet-400 hover:underline cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Repeated Mistakes Link */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Frequently Repeated Mistakes ({openMistakes.length} open)
            </h2>
          </div>
          {openMistakes.length > 0 && (
            <button
              onClick={() => onStartAssessment('All Subjects', null, 'retest')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              Retest Open Mistakes
            </button>
          )}
        </div>

        {data.misconceptions.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.misconceptions.map((m) => (
              <div key={m.misconceptionId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {m.misconceptionName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {m.topicName} · {m.explanation}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums shrink-0">
                  {m.count}× detected
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            No repeated misconception patterns detected yet.
          </p>
        )}
      </section>
    </div>
  );
}
