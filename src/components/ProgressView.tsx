import { Award, Flame, Target } from 'lucide-react';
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
import type { DashboardPayload } from '../types/escore.ts';

interface ProgressViewProps {
  data: DashboardPayload;
  onOpenLesson: (topicId: string) => void;
}

export function ProgressView({ data, onOpenLesson }: ProgressViewProps) {
  const miscChart = data.misconceptions.slice(0, 6).map((m) => ({
    name: m.misconceptionName.length > 22 ? `${m.misconceptionName.slice(0, 20)}…` : m.misconceptionName,
    count: m.count,
  }));

  const calibration = data.responseCalibration.filter((b) => b.count > 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Progress &amp; Diagnostic Insights
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Response prediction calibration, recurring misconception counts, and mastery milestones.
        </p>
      </div>

      {/* Encouraging Stats Band */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <Flame className="w-6 h-6 text-amber-500 shrink-0" />
          <div>
            <p className="text-xs text-slate-500">Current Study Streak</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {data.student.streakDays} days
            </p>
          </div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <Target className="w-6 h-6 text-teal-600 shrink-0" />
          <div>
            <p className="text-xs text-slate-500">Strong / Proficient Topics</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {data.strongTopics.length}
            </p>
          </div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <Award className="w-6 h-6 text-blue-600 shrink-0" />
          <div>
            <p className="text-xs text-slate-500">Unlocked Milestones</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {data.achievements.filter((a) => a.unlocked).length}/{data.achievements.length}
            </p>
          </div>
        </div>
      </div>

      {/* NeurIPS 2020 Calibration + Misconception Frequency */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Response Prediction Calibration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares predicted P(correct) buckets against actual observed accuracy.
            </p>
          </div>
          {calibration.length > 0 ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calibration} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val}%`, '']} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="predictedAvg" name="Predicted %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actualAvg" name="Actual %" fill="#0D9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-950/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              Complete a diagnostic assessment to inspect calibration.
            </div>
          )}
        </section>

        <section className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Misconception Frequency
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Recurring conceptual errors identified from distractor choices.
            </p>
          </div>
          {miscChart.length > 0 ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={miscChart} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis dataKey="name" type="category" width={145} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Occurrences" fill="#E11D48" radius={[0, 4, 4, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-950/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              No misconceptions detected yet.
            </div>
          )}
        </section>
      </div>

      {/* Evidence Ledger */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Explainable Mastery Evidence
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {data.topicMasteries.map((tm) => (
            <div key={tm.topicId} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="max-w-3xl">
                <button
                  onClick={() => onOpenLesson(tm.topicId)}
                  className="text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                >
                  {tm.topicName}
                </button>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{tm.evidence}</p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                {tm.weightedMastery !== null ? `${tm.weightedMastery}% · ${tm.status}` : 'More assessment needed'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Achievements */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Achievement Milestones
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-5 rounded-xl border space-y-2.5 ${
                ach.unlocked
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {ach.title}
                </span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    ach.unlocked ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {ach.unlocked ? 'Unlocked' : `${ach.progress}%`}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{ach.description}</p>
              <div className="w-full h-1.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${ach.unlocked ? 'bg-emerald-600' : 'bg-blue-600'}`}
                  style={{ width: `${ach.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
