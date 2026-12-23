import { useState } from 'react';
import { Printer, TrendingDown, TrendingUp } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { formatShortDate } from '../lib/constants.ts';

interface ReportsViewProps {
  data: DashboardPayload;
}

export function ReportsView({ data }: ReportsViewProps) {
  const [audience, setAudience] = useState<'student' | 'parent'>('student');

  const strongest = [...data.subjectSummaries]
    .filter((s) => s.averagePercent !== null)
    .sort((a, b) => (b.averagePercent ?? 0) - (a.averagePercent ?? 0))[0];

  const topWeak = data.weakTopics[0];
  const generatedOn = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Progress Reports
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Printable and downloadable summary built strictly from verified stored assessments.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              onClick={() => setAudience('student')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                audience === 'student'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Full Academic
            </button>
            <button
              onClick={() => setAudience('parent')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                audience === 'parent'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Parent Summary
            </button>
          </div>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Report Surface */}
      <article className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-8 print:border-0 print:shadow-none print:p-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              ESCORE · Academic Progress Report
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {data.student.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {data.student.educationLevel}
              {data.student.streamOrBranch ? ` · ${data.student.streamOrBranch}` : ''}
              {data.student.boardOrUniversity ? ` · ${data.student.boardOrUniversity}` : ''}
              {` · Generated ${generatedOn}`}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Overall Average</p>
            <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {data.overallPerformance !== null ? `${data.overallPerformance}%` : '—'}
            </p>
            {data.overallDelta !== null && (
              <p
                className={`inline-flex items-center gap-1 text-xs font-medium mt-0.5 tabular-nums ${
                  data.overallDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {data.overallDelta >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {data.overallDelta >= 0 ? `+${data.overallDelta}%` : `${data.overallDelta}%`} between earliest &amp; latest recorded exams
              </p>
            )}
          </div>
        </div>

        {audience === 'parent' ? (
          <div className="space-y-6">
            <section className="space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Plain-Language Summary
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {data.student.name} has kept a{' '}
                <strong>{data.student.streakDays}-day study streak</strong> and completed{' '}
                <strong>{data.completedLessons.length} guided lesson(s)</strong> so far.{' '}
                {strongest
                  ? `Their strongest recorded subject right now is ${strongest.subject} (${strongest.averagePercent}% average). `
                  : ''}
                {topWeak
                  ? `The most helpful area to encourage calmly this week is ${topWeak.topicName}, where extra practice and revisiting its short worked example will build steady confidence.`
                  : 'Taking a short diagnostic quiz will help us highlight specific topics to focus on.'}
              </p>
            </section>

            <section className="grid sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Syllabus Completed</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.syllabusProgress.percent}%
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Topics Mastered / Strong</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.strongTopics.length}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Daily Goal</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.student.dailyStudyMinutes} min
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                How to Support This Week
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {data.studyPlan.slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <strong>{item.title}</strong> ({item.durationMinutes} min) — {item.reason}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Subject Performance Summary
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-2 pr-4 font-medium">Subject</th>
                      <th className="py-2 px-4 font-medium text-right">Records</th>
                      <th className="py-2 px-4 font-medium text-right">Marks</th>
                      <th className="py-2 px-4 font-medium text-right">Average</th>
                      <th className="py-2 pl-4 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.subjectSummaries.map((sub) => (
                      <tr key={sub.subject}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">
                          {sub.subject}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {sub.recordCount}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {sub.maxMarks > 0 ? `${sub.marksObtained}/${sub.maxMarks}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {sub.averagePercent !== null ? `${sub.averagePercent}%` : '—'}
                        </td>
                        <td className="py-2.5 pl-4 text-right text-xs text-slate-600 dark:text-slate-400">
                          {sub.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Topic-Level Mastery &amp; Evidence
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.topicMasteries.map((tm) => (
                  <div key={tm.topicId} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{tm.topicName}</span>
                      <span className="text-slate-500"> · {tm.evidence}</span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums shrink-0 text-slate-800 dark:text-slate-200">
                      {tm.weightedMastery !== null ? `${tm.weightedMastery}%` : '—'} ({tm.status})
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Assessment History
              </h3>
              {data.academicRecords.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="py-2 pr-4 font-medium">Exam</th>
                        <th className="py-2 px-4 font-medium">Subject</th>
                        <th className="py-2 px-4 font-medium text-right">Score</th>
                        <th className="py-2 pl-4 font-medium text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.academicRecords.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 pr-4 font-medium text-slate-900 dark:text-white">{r.examName}</td>
                          <td className="py-2 px-4 text-slate-600 dark:text-slate-400">{r.subject}</td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">
                            {r.marksObtained}/{r.maxMarks} ({r.maxMarks > 0 ? Math.round((r.marksObtained / r.maxMarks) * 100) : 0}%)
                          </td>
                          <td className="py-2 pl-4 text-right text-slate-500">{formatShortDate(r.examDate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No historical exam records logged yet.</p>
              )}
            </section>
          </div>
        )}

        <footer className="pt-5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
          <span>ESCORE — Understand Your Weakness. Master Your Future.</span>
          <span>Calculated from stored assessment records. Improvement noted only across comparable exams.</span>
        </footer>
      </article>
    </div>
  );
}
