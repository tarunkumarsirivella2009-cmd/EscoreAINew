import { useMemo, useState } from 'react';
import { Plus, Sliders, Trash2 } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { formatShortDate, getMasteryStyle } from '../lib/constants.ts';

interface AcademicsViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
  onStartDiagnostic: (subject: string) => void;
}

export function AcademicsView({
  data,
  onDataChanged,
  onStartDiagnostic,
}: AcademicsViewProps) {
  const [subject, setSubject] = useState(data.student.subjects[0] ?? 'Mathematics');
  const [customSubject, setCustomSubject] = useState('');
  const [examName, setExamName] = useState('');
  const [marksObtained, setMarksObtained] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Improvement Simulator state (hypothetical delta marks per subject)
  const [simTargets, setSimTargets] = useState<Record<string, number>>({});

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenSubject = subject === '__custom__' ? customSubject.trim() : subject;
    const obtained = Number(marksObtained);
    const max = Number(maxMarks);
    if (!chosenSubject || !examName.trim() || Number.isNaN(obtained) || Number.isNaN(max) || max <= 0) {
      setError('Please fill in subject, exam name, marks obtained, and maximum marks.');
      return;
    }
    if (obtained < 0 || obtained > max) {
      setError('Marks obtained must be between 0 and maximum marks.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.addAcademicRecord({
        studentId: data.student.id,
        subject: chosenSubject,
        examName: examName.trim(),
        marksObtained: obtained,
        maxMarks: max,
        examDate,
        source: 'manual',
        notes: notes.trim(),
      });
      setExamName('');
      setMarksObtained('');
      setNotes('');
      setCustomSubject('');
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteAcademicRecord(id, data.student.id);
    await onDataChanged();
  };

  // Accurate weighted hypothetical calculation
  const simulation = useMemo(() => {
    const activeSubjects = data.subjectSummaries.filter((s) => s.maxMarks > 0);
    if (activeSubjects.length === 0) return null;

    let currentObtained = 0;
    let totalMax = 0;
    let projectedObtained = 0;

    for (const s of activeSubjects) {
      currentObtained += s.marksObtained;
      totalMax += s.maxMarks;
      const targetPct = simTargets[s.subject] ?? s.averagePercent ?? 0;
      projectedObtained += (targetPct / 100) * s.maxMarks;
    }

    const currentPct = Math.round((currentObtained / totalMax) * 1000) / 10;
    const projectedPct = Math.round((projectedObtained / totalMax) * 1000) / 10;
    const diff = Math.round((projectedPct - currentPct) * 10) / 10;
    return { activeSubjects, currentPct, projectedPct, diff, totalMax };
  }, [data.subjectSummaries, simTargets]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          My Academics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Record real exam scores. Escore never assumes a chapter is weak from an overall subject score alone — run a diagnostic to pinpoint exact chapters.
        </p>
      </div>

      {/* Subject Performance Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.subjectSummaries.map((sub) => {
          const st = getMasteryStyle(sub.status);
          return (
            <div
              key={sub.subject}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {sub.subject}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {sub.recordCount} exam{sub.recordCount === 1 ? '' : 's'} · {sub.topicAssessedCount} topics assessed
                  </p>
                </div>
                <span className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {sub.averagePercent !== null ? `${sub.averagePercent}%` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className={`font-medium ${st.text}`}>{st.label}</span>
                <button
                  onClick={() => onStartDiagnostic(sub.subject)}
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Run diagnostic
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Entry Form + Improvement Simulator */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddRecord}
          className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Add Historical Exam Record
          </h2>
          {error && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg">
              {error}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Subject
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.student.subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
                <option value="__custom__">+ Custom subject</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Exam date
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {subject === '__custom__' && (
            <input
              type="text"
              value={customSubject}
              onChange={(e) => setCustomSubject(e.target.value)}
              placeholder="Enter subject name"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Exam name
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder="e.g., Unit Test 3, Mid-Term Exam"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Marks obtained
              </label>
              <input
                type="number"
                step="any"
                value={marksObtained}
                onChange={(e) => setMarksObtained(e.target.value)}
                placeholder="e.g., 38"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Maximum marks
              </label>
              <input
                type="number"
                step="any"
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                placeholder="e.g., 50"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional observation about the paper"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {busy ? 'Saving…' : 'Save Academic Record'}
          </button>
        </form>

        {/* Improvement Simulator */}
        <section className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-teal-600" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Improvement Simulator
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Hypothetical scenario only — not a guaranteed prediction. Weighted by recorded total marks.
            </p>
          </div>

          {simulation ? (
            <>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Current → Hypothetical Overall</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {simulation.currentPct}% →{' '}
                    <span className="text-teal-700 dark:text-teal-400">
                      {simulation.projectedPct}%
                    </span>
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    simulation.diff >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {simulation.diff >= 0 ? `+${simulation.diff}%` : `${simulation.diff}%`}
                </span>
              </div>

              <div className="space-y-4">
                {simulation.activeSubjects.map((sub) => {
                  const val = simTargets[sub.subject] ?? sub.averagePercent ?? 0;
                  return (
                    <div key={sub.subject}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {sub.subject} ({sub.maxMarks} marks weight)
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {val}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={val}
                        onChange={(e) =>
                          setSimTargets((prev) => ({
                            ...prev,
                            [sub.subject]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-teal-600"
                      />
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setSimTargets({})}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Reset sliders to current scores
              </button>
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Add at least one exam record to simulate how subject mark gains shift your overall percentage.
            </p>
          )}
        </section>
      </div>

      {/* Stored Records Table */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
          Recorded Academic History ({data.academicRecords.length})
        </h2>
        {data.academicRecords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Exam</th>
                  <th className="py-2.5 px-4 font-medium">Subject</th>
                  <th className="py-2.5 px-4 font-medium text-right">Marks</th>
                  <th className="py-2.5 px-4 font-medium text-right">Percent</th>
                  <th className="py-2.5 px-4 font-medium text-right">Date</th>
                  <th className="py-2.5 pl-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.academicRecords.map((rec) => {
                  const pct = rec.maxMarks > 0 ? Math.round((rec.marksObtained / rec.maxMarks) * 100) : 0;
                  return (
                    <tr key={rec.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-white">{rec.examName}</div>
                        {rec.notes && (
                          <div className="text-xs text-slate-500 truncate max-w-xs">{rec.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{rec.subject}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {rec.marksObtained}/{rec.maxMarks}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {pct}%
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 whitespace-nowrap">
                        {formatShortDate(rec.examDate)}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <button
                          onClick={() => handleDelete(rec.id)}
                          aria-label={`Delete ${rec.examName}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No academic history recorded yet. Use the form above to add your first exam result.
          </p>
        )}
      </section>
    </div>
  );
}
