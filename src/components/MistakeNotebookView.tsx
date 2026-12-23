import { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { formatShortDate } from '../lib/constants.ts';

interface MistakeNotebookViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
  onStartRetest: () => void;
  onOpenLesson: (topicId: string) => void;
}

export function MistakeNotebookView({
  data,
  onDataChanged,
  onStartRetest,
  onOpenLesson,
}: MistakeNotebookViewProps) {
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');

  const filtered = data.mistakes.filter((m) => {
    if (filter === 'open') return !m.resolved;
    if (filter === 'resolved') return m.resolved;
    return true;
  });

  const openCount = data.mistakes.filter((m) => !m.resolved).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Mistake Notebook
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Incorrect answers are captured automatically alongside the diagnosed misconception and worked fix.
          </p>
        </div>

        {openCount > 0 && (
          <button
            onClick={onStartRetest}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Retest Open Mistakes ({openCount})
          </button>
        )}
      </div>

      {/* Interactive Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
        {(
          [
            { id: 'open', label: `Open (${openCount})` },
            { id: 'resolved', label: `Resolved (${data.mistakes.length - openCount})` },
            { id: 'all', label: `All (${data.mistakes.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length > 0 ? (
        <div className="space-y-4">
          {filtered.map((mk) => (
            <article
              key={mk.id}
              className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {mk.subject} · {mk.topicName} · {formatShortDate(mk.createdAt)}
                </div>
                <span
                  className={`text-xs font-semibold ${
                    mk.resolved ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {mk.resolved ? 'Resolved' : 'Needs review'}
                </span>
              </div>

              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {mk.prompt}
              </h2>

              <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
                <div className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60">
                  <span className="text-rose-700 dark:text-rose-300 font-medium block">Your answer</span>
                  <span className="text-slate-900 dark:text-white font-semibold mt-0.5 block">
                    {mk.selectedAnswerLabel}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium block">Correct answer</span>
                  <span className="text-slate-900 dark:text-white font-semibold mt-0.5 block">
                    {mk.correctAnswerLabel}
                  </span>
                </div>
              </div>

              {mk.misconceptionName && (
                <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <strong className="text-slate-900 dark:text-white">Misconception pattern:</strong>{' '}
                  {mk.misconceptionName} — {mk.misconceptionExplanation}
                </div>
              )}

              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-200">Explanation:</strong> {mk.explanation}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => onOpenLesson(mk.topicId)}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Open topic lesson
                </button>
                <button
                  onClick={async () => {
                    await api.toggleMistake(mk.id, !mk.resolved);
                    await onDataChanged();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {mk.resolved ? 'Reopen entry' : 'Mark as resolved'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No {filter === 'all' ? '' : filter} mistakes here.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Any question missed during an adaptive assessment will appear here automatically.
          </p>
        </div>
      )}
    </div>
  );
}
