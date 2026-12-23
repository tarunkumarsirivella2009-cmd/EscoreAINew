import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type { CustomSyllabusSubjectView, DifficultyLevel } from '../types/escore.ts';
import { api } from '../lib/api.ts';

interface ManualQuestionModalProps {
  open: boolean;
  studentId: string;
  syllabus: CustomSyllabusSubjectView;
  defaultTopicId?: string | null;
  onClose: () => void;
  onAdded: (syllabus: CustomSyllabusSubjectView) => void;
}

export function ManualQuestionModal({
  open,
  studentId,
  syllabus,
  defaultTopicId = null,
  onClose,
  onAdded,
}: ManualQuestionModalProps) {
  const allTopics = useMemo(
    () =>
      syllabus.units.flatMap((u) =>
        u.topics.map((t) => ({
          id: t.id,
          title: t.title,
          unitLabel: u.unitLabel,
        })),
      ),
    [syllabus.units],
  );

  const [topicId, setTopicId] = useState(defaultTopicId || allTopics[0]?.id || '');
  const [questionKind, setQuestionKind] = useState<'conceptual' | 'numerical'>('conceptual');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('foundation');
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [explanation, setExplanation] = useState('');
  const [hint, setHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTopicId(
      defaultTopicId && allTopics.some((t) => t.id === defaultTopicId)
        ? defaultTopicId
        : allTopics[0]?.id || '',
    );
    setQuestionKind('conceptual');
    setDifficulty('foundation');
    setPrompt('');
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setExplanation('');
    setHint('');
    setError(null);
    setSuccessMsg(null);
  }, [open, defaultTopicId, allTopics]);

  if (!open) return null;

  const updateOption = (index: number, value: string) => {
    setOptions((prev) => {
      const next: [string, string, string, string] = [...prev] as [string, string, string, string];
      next[index] = value;
      return next;
    });
  };

  const handleSave = async (keepOpen: boolean) => {
    setError(null);
    setSuccessMsg(null);

    if (!topicId) {
      setError('Please select a topic for this question.');
      return;
    }
    if (prompt.trim().length < 8) {
      setError('Please enter a clear question prompt (at least 8 characters).');
      return;
    }
    const trimmedOptions = options.map((o) => o.trim()) as [string, string, string, string];
    if (trimmedOptions.some((o) => o.length === 0)) {
      setError('Please fill in all four answer options.');
      return;
    }
    const uniqueOpts = new Set(trimmedOptions.map((o) => o.toLowerCase()));
    if (uniqueOpts.size < 4) {
      setError('All four answer options must be different.');
      return;
    }
    if (explanation.trim().length < 10) {
      setError('Please add a simple explanation (at least 10 characters).');
      return;
    }
    if (hint.trim().length < 4) {
      setError('Please add a helpful hint (at least 4 characters).');
      return;
    }

    setSaving(true);
    try {
      const res = await api.addManualCustomQuestion(syllabus.syllabusId, {
        studentId,
        topicId,
        prompt: prompt.trim(),
        options: trimmedOptions,
        correctIndex,
        explanation: explanation.trim(),
        hint: hint.trim(),
        difficulty,
        questionKind,
      });

      if (res.syllabus) {
        onAdded(res.syllabus);
      }

      if (keepOpen) {
        setPrompt('');
        setOptions(['', '', '', '']);
        setCorrectIndex(0);
        setExplanation('');
        setHint('');
        setSuccessMsg('Question saved! You can add another question below.');
      } else {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save this question. Please check the fields and try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-question-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2
              id="manual-question-title"
              className="text-lg font-bold text-slate-900 dark:text-white font-[var(--font-display)]"
            >
              Add Practice Question Manually
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {syllabus.subject} · Saved for reuse in your adaptive quizzes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manual question form"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label htmlFor="mq-topic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Topic *
              </label>
              <select
                id="mq-topic"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {allTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.unitLabel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mq-kind" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Type
              </label>
              <select
                id="mq-kind"
                value={questionKind}
                onChange={(e) => setQuestionKind(e.target.value as 'conceptual' | 'numerical')}
                className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="conceptual">Conceptual</option>
                <option value="numerical">Numerical</option>
              </select>
            </div>
            <div>
              <label htmlFor="mq-diff" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                id="mq-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="foundation">Easy</option>
                <option value="core">Medium</option>
                <option value="stretch">Challenging</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mq-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question *
            </label>
            <textarea
              id="mq-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Write a clear question based strictly on the selected topic..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Four answer options (select the single correct answer) *
            </p>
            {options.map((opt, idx) => {
              const letter = String.fromCharCode(65 + idx);
              const isCorrect = correctIndex === idx;
              return (
                <div key={letter} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCorrectIndex(idx)}
                    aria-pressed={isCorrect}
                    aria-label={`Mark option ${letter} as correct`}
                    className={`shrink-0 w-9 h-9 rounded-lg border text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                      isCorrect
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-emerald-400'
                    }`}
                  >
                    {letter}
                  </button>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => updateOption(idx, e.target.value)}
                    placeholder={`Option ${letter}${isCorrect ? ' (Correct answer)' : ''}`}
                    className={`flex-1 px-3 py-2 min-h-[42px] rounded-xl border text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      isCorrect
                        ? 'border-emerald-500 dark:border-emerald-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          <div>
            <label htmlFor="mq-explanation" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Simple explanation *
            </label>
            <textarea
              id="mq-explanation"
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Explain why the correct answer is right in plain language..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="mq-hint" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Hint *
            </label>
            <input
              id="mq-hint"
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="A gentle clue without giving away the answer..."
              className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3 flex items-center gap-2 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 flex items-start gap-2 text-xs sm:text-sm text-rose-900 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="px-4 py-2 min-h-[42px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
            >
              Save &amp; Add Another
            </button>
            <button
              type="button"
              onClick={() => void handleSave(false)}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              Save Question
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
