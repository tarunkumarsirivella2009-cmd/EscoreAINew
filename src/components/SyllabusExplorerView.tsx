import { useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Clock, Flag, Plus } from 'lucide-react';
import type { ChapterProgressStatus, DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';

interface SyllabusExplorerViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onStartPractice: (subject: string, topicId: string) => void;
  onNavigate: (tab: string) => void;
}

export function SyllabusExplorerView({
  data,
  onDataChanged,
  onOpenLesson,
  onStartPractice,
  onNavigate,
}: SyllabusExplorerViewProps) {
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [newChapterUnit, setNewChapterUnit] = useState<Record<string, string>>({});
  const [newChapterTitle, setNewChapterTitle] = useState<Record<string, string>>({});

  const visibleSyllabuses = data.syllabuses.filter(
    (s) => selectedSubject === 'All' || s.subject === selectedSubject,
  );

  const setChapterStatus = async (
    sylId: string,
    chId: string,
    status: ChapterProgressStatus,
  ) => {
    await api.toggleChapter(sylId, chId, { status });
    await onDataChanged();
  };

  const handleAddChapter = async (sylId: string) => {
    const title = (newChapterTitle[sylId] ?? '').trim();
    const unit = (newChapterUnit[sylId] ?? 'Unit').trim();
    if (!title) return;
    await api.addChapter(sylId, unit, title);
    setNewChapterTitle((prev) => ({ ...prev, [sylId]: '' }));
    setNewChapterUnit((prev) => ({ ...prev, [sylId]: '' }));
    await onDataChanged();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Syllabus Explorer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Structured Subject → Unit → Chapter map. Mark progress, flag chapters for revision, or jump straight into lessons.
          </p>
        </div>
        <button
          onClick={() => onNavigate('learn-ahead')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload or Add Syllabus
        </button>
      </div>

      {/* Subject filter */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
        {['All', ...Array.from(new Set(data.syllabuses.map((s) => s.subject)))].map((sub) => (
          <button
            key={sub}
            onClick={() => setSelectedSubject(sub)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              selectedSubject === sub
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {sub}
          </button>
        ))}
      </div>

      {/* Overall Syllabus Progress Bar */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex justify-between text-sm">
          <span className="font-semibold text-slate-900 dark:text-white">Overall Syllabus Completion</span>
          <span className="font-mono text-xs font-semibold tabular-nums text-cyan-700 dark:text-cyan-400">
            {data.syllabusProgress.completedChapters}/{data.syllabusProgress.totalChapters} chapters · {data.syllabusProgress.percent}%
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 rounded-full transition-all"
            style={{ width: `${data.syllabusProgress.percent}%` }}
          />
        </div>
      </div>

      {visibleSyllabuses.length > 0 ? (
        <div className="space-y-6">
          {visibleSyllabuses.map((syl) => (
            <section
              key={syl.id}
              className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{syl.subject}</p>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {syl.title}
                </h2>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {syl.chapters.map((ch) => {
                  const status: ChapterProgressStatus =
                    ch.status ?? (ch.completed ? 'completed' : 'upcoming');
                  return (
                    <div
                      key={ch.id}
                      className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 shrink-0">
                          {status === 'completed' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          ) : status === 'in_progress' ? (
                            <Clock className="w-5 h-5 text-amber-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                          )}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-xs text-slate-500 mr-2">{ch.unit}</span>
                            {ch.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {ch.hasContent ? 'Lesson & practice ready' : 'Learning material not yet available'}
                            {ch.needsRevision ? ' · Marked for revision' : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-8 md:pl-0 shrink-0">
                        <select
                          aria-label={`Status for ${ch.title}`}
                          value={status}
                          onChange={(e) =>
                            setChapterStatus(syl.id, ch.id, e.target.value as ChapterProgressStatus)
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="in_progress">In progress</option>
                          <option value="completed">Completed</option>
                        </select>

                        <button
                          onClick={async () => {
                            await api.toggleChapter(syl.id, ch.id, { needsRevision: !ch.needsRevision });
                            await onDataChanged();
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                            ch.needsRevision
                              ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-700'
                          }`}
                        >
                          <Flag className="w-3 h-3" />
                          {ch.needsRevision ? 'Revise' : 'Flag'}
                        </button>

                        {ch.mappedTopicId && ch.hasContent && (
                          <>
                            <button
                              onClick={() => onOpenLesson(ch.mappedTopicId!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Learn
                            </button>
                            <button
                              onClick={() => onStartPractice(syl.subject, ch.mappedTopicId!)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline cursor-pointer"
                            >
                              Quiz
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Chapter Inline */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newChapterUnit[syl.id] ?? ''}
                  onChange={(e) =>
                    setNewChapterUnit((prev) => ({ ...prev, [syl.id]: e.target.value }))
                  }
                  placeholder="Unit (e.g., Unit 7)"
                  className="sm:w-32 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={newChapterTitle[syl.id] ?? ''}
                  onChange={(e) =>
                    setNewChapterTitle((prev) => ({ ...prev, [syl.id]: e.target.value }))
                  }
                  placeholder="Add chapter title manually..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  onClick={() => handleAddChapter(syl.id)}
                  className="inline-flex items-center justify-center gap-1 px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-700 text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Chapter
                </button>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No syllabus uploaded yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Use Learn Ahead to extract chapters from a syllabus image or enter them manually.
          </p>
        </div>
      )}
    </div>
  );
}
