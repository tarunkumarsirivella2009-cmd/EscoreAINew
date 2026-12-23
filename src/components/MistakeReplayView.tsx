import { useState } from 'react';
import { Beaker, BookOpen, CheckCircle2, Play, RotateCcw } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { t, translateTopicName, type AppLanguage } from '../lib/i18n.ts';
import { formatShortDate } from '../lib/constants.ts';

interface MistakeReplayViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onOpenLab: (labId: string) => void;
  onStartRetest: () => void;
}

const TOPIC_LAB_MAP: Record<string, string> = {
  'btech-integration': 'math-area-curve',
  'int-diff': 'math-slope-diff',
  'c10-quadratics': 'math-functions',
  'c10-electricity': 'physics-ohms-law',
  'c10-stats': 'math-probability',
  'btech-dsa': 'prog-loop-array',
};

export function MistakeReplayView({
  data,
  lang,
  bilingual,
  onDataChanged,
  onOpenLesson,
  onOpenLab,
  onStartRetest,
}: MistakeReplayViewProps) {
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [activeReplayId, setActiveReplayId] = useState<string | null>(null);
  const [replayAnswer, setReplayAnswer] = useState('');
  const [replayFeedback, setReplayFeedback] = useState<Record<string, { isCorrect: boolean; explanation: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const openCount = data.mistakes.filter((m) => !m.resolved).length;
  const filtered = data.mistakes
    .filter((m) => (filter === 'open' ? !m.resolved : filter === 'resolved' ? m.resolved : true))
    .sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.attemptsSinceWrong - a.attemptsSinceWrong);

  const handleReplaySubmit = async (mistakeId: string, questionId: string) => {
    if (!replayAnswer.trim()) return;
    setBusyId(mistakeId);
    try {
      const res = await api.replayMistake(mistakeId, {
        studentId: data.student.id,
        questionId,
        selectedAnswer: replayAnswer.trim(),
      });
      setReplayFeedback((prev) => ({ ...prev, [mistakeId]: { isCorrect: res.isCorrect, explanation: res.explanation } }));
      if (res.isCorrect) {
        setReplayAnswer('');
        setActiveReplayId(null);
      }
      await onDataChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t('replay.title', lang, bilingual)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t('replay.subtitle', lang, bilingual)}
          </p>
        </div>
        {openCount > 0 && (
          <button
            onClick={onStartRetest}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Retest All Open ({openCount})
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
        {(
          [
            { id: 'open', label: `Needs Review (${openCount})` },
            { id: 'resolved', label: `Resolved (${data.mistakes.length - openCount})` },
            { id: 'all', label: `Full History (${data.mistakes.length})` },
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
          {filtered.map((mk) => {
            const topicLabel = translateTopicName(mk.topicId, mk.topicName, lang, bilingual);
            const node = data.readinessMap.nodes.find((n) => n.topicId === mk.topicId);
            const prereqName = node?.prerequisites[0]
              ? data.readinessMap.nodes.find((n) => n.topicId === node.prerequisites[0])?.topicName
              : null;
            const labId = TOPIC_LAB_MAP[mk.topicId];
            const fb = replayFeedback[mk.id];

            return (
              <article
                key={mk.id}
                className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {mk.subject} · {topicLabel} · {formatShortDate(mk.createdAt)} · Replays: {mk.attemptsSinceWrong}
                  </span>
                  <span className={`font-semibold ${mk.resolved ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                    {mk.resolved ? 'Resolved' : 'High-priority review'}
                  </span>
                </div>

                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">{mk.prompt}</h2>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                    <span className="text-rose-700 dark:text-rose-300 font-medium block">Your previous answer</span>
                    <span className="text-slate-900 dark:text-white font-semibold mt-0.5 block">{mk.selectedAnswerLabel}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900">
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium block">Correct answer</span>
                    <span className="text-slate-900 dark:text-white font-semibold mt-0.5 block">{mk.correctAnswerLabel}</span>
                  </div>
                </div>

                {mk.misconceptionName && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                    <strong>Possible misconception:</strong> {mk.misconceptionName} — {mk.misconceptionExplanation}
                  </p>
                )}

                <p className="text-sm text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">Explanation:</strong> {mk.explanation}
                </p>

                {prereqName && (
                  <p className="text-xs text-violet-700 dark:text-violet-300">
                    Related prerequisite: <strong>{prereqName}</strong>
                  </p>
                )}

                {/* Inline Replay Input */}
                {activeReplayId === mk.id && (
                  <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
                    <p className="text-xs font-semibold text-blue-900 dark:text-cyan-200">
                      Re-attempt this concept (type the option letter or numerical answer):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={replayAnswer}
                        onChange={(e) => setReplayAnswer(e.target.value)}
                        placeholder="e.g. a, b, or 8"
                        className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        disabled={busyId === mk.id}
                        onClick={() => handleReplaySubmit(mk.id, mk.questionId)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                      >
                        Verify Answer
                      </button>
                    </div>
                  </div>
                )}

                {fb && (
                  <div className={`p-3 rounded-lg text-xs border ${
                    fb.isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                  }`}>
                    <strong>{fb.isCorrect ? 'Resolved! Great fix.' : 'Not quite yet:'}</strong> {fb.explanation}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {!mk.resolved && (
                    <button
                      onClick={() => { setActiveReplayId(activeReplayId === mk.id ? null : mk.id); setReplayAnswer(''); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Replay Question
                    </button>
                  )}
                  <button
                    onClick={() => onOpenLesson(mk.topicId)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {t('action.openLesson', lang)}
                  </button>
                  {labId && (
                    <button
                      onClick={() => onOpenLab(labId)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                    >
                      <Beaker className="w-3.5 h-3.5" />
                      {t('action.openLab', lang)}
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await api.toggleMistake(mk.id, !mk.resolved);
                      await onDataChanged();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {mk.resolved ? 'Reopen' : 'Mark resolved'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No mistakes in this view</p>
          <p className="text-xs text-slate-500 mt-1">Mistakes from diagnostic and Smart Test Centre sessions are archived here automatically.</p>
        </div>
      )}
    </div>
  );
}
