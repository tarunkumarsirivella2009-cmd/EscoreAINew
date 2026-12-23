import { Calendar, CheckCircle2, Circle, Clock, Play } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { formatShortDate } from '../lib/constants.ts';

interface StudyPlanViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onStartPractice: (subject: string, topicId: string) => void;
  onToggleStudyItem: (itemId: string) => void;
}

export function StudyPlanView({
  data,
  onDataChanged,
  onOpenLesson,
  onStartPractice,
  onToggleStudyItem,
}: StudyPlanViewProps) {
  const totalMinutes = data.studyPlan.reduce((sum, item) => sum + item.durationMinutes, 0);
  const completedMinutes = data.studyPlan
    .filter((i) => i.completed)
    .reduce((sum, i) => sum + i.durationMinutes, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Personalized Study Plan
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Prerequisite-aware daily sessions prioritized by weak mastery, misconceptions, and upcoming exam date.
          </p>
        </div>

        {data.examCountdownDays !== null && data.examCountdownDays >= 0 && (
          <div className="px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
            <Calendar className="w-5 h-5 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">{data.student.upcomingExamName}</p>
              <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {data.examCountdownDays} day{data.examCountdownDays === 1 ? '' : 's'} remaining
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Daily Budget Progress */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <Clock className="w-4 h-4 text-teal-600" />
            Today’s session progress
          </span>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {completedMinutes} / {totalMinutes || data.student.dailyStudyMinutes} min completed
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-600 rounded-full transition-all"
            style={{
              width: `${totalMinutes > 0 ? Math.round((completedMinutes / totalMinutes) * 100) : 0}%`,
            }}
          />
        </div>
      </section>

      {/* Plan Steps */}
      <section className="space-y-3">
        {data.studyPlan.length > 0 ? (
          data.studyPlan.map((item) => (
            <div
              key={item.id}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <button
                  onClick={() => onToggleStudyItem(item.id)}
                  aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'}
                  className={`mt-0.5 shrink-0 cursor-pointer ${
                    item.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600 hover:text-blue-600'
                  }`}
                >
                  {item.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                </button>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                    {item.type.replace('_', ' ')} · {item.subject} · {item.durationMinutes} min · {item.priority} priority
                  </p>
                  <h2
                    className={`font-display text-base font-semibold mt-0.5 ${
                      item.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed max-w-2xl">
                    {item.reason}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                <button
                  onClick={() => onOpenLesson(item.topicId)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg hover:border-blue-500 cursor-pointer"
                >
                  Open Lesson
                </button>
                <button
                  onClick={() => onStartPractice(item.subject, item.topicId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Practice
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
            Take a quick diagnostic assessment so Escore can tailor today’s study plan with prerequisite evidence.
          </div>
        )}
      </section>

      {/* Spaced Repetition Schedule */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Smart Revision Schedule (1 · 3 · 7 · 14 Days)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Automatically scheduled intervals based on your latest topic accuracy.
          </p>
        </div>

        {data.revisions.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {data.revisions.map((rev) => (
              <div key={rev.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <button
                    onClick={async () => {
                      await api.toggleRevision(rev.id, !rev.completed);
                      await onDataChanged();
                    }}
                    className={`mt-0.5 cursor-pointer ${
                      rev.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600 hover:text-teal-600'
                    }`}
                  >
                    {rev.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                  </button>
                  <div>
                    <div className={`text-sm font-semibold ${rev.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {rev.topicName}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{rev.reason}</p>
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                  {rev.intervalDays}-day cycle · Due {formatShortDate(rev.dueDate)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No revisions scheduled yet.</p>
        )}
      </section>
    </div>
  );
}
