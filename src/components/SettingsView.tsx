import { useState } from 'react';
import { Moon, RotateCcw, Save, Sun, Trash2 } from 'lucide-react';
import type { Student } from '../types/escore.ts';
import { api } from '../lib/api.ts';

interface SettingsViewProps {
  student: Student;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdated: () => Promise<void>;
  onResetDemo: () => Promise<void>;
  onDeletedStudent: () => Promise<void>;
}

export function SettingsView({
  student,
  darkMode,
  onToggleDarkMode,
  onUpdated,
  onResetDemo,
  onDeletedStudent,
}: SettingsViewProps) {
  const [name, setName] = useState(student.name);
  const [board, setBoard] = useState(student.boardOrUniversity);
  const [dailyMinutes, setDailyMinutes] = useState(student.dailyStudyMinutes);
  const [examName, setExamName] = useState(student.upcomingExamName);
  const [examDate, setExamDate] = useState(student.upcomingExamDate ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await api.updateStudent(student.id, {
        name: name.trim() || student.name,
        boardOrUniversity: board.trim(),
        dailyStudyMinutes: dailyMinutes,
        upcomingExamName: examName.trim(),
        upcomingExamDate: examDate || null,
      });
      setMessage('Profile preferences saved.');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6 escore-fade-up">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your learning profile, exam countdown, appearance, and demo data.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/90 dark:border-emerald-800/70 text-sm text-emerald-800 dark:text-emerald-200 shadow-xs">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200/90 dark:border-rose-800/70 text-sm text-rose-800 dark:text-rose-200 shadow-xs">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="escore-card p-6 sm:p-7 rounded-2xl space-y-5"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Student Profile
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Display name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-slate-100 focus:border-blue-500 dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0A1326] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Board or university
            </label>
            <input
              type="text"
              value={board}
              onChange={(e) => setBoard(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-slate-100 focus:border-blue-500 dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0A1326] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Upcoming exam name
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-slate-100 focus:border-blue-500 dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0A1326] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Exam date
            </label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-slate-100 focus:border-blue-500 dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0A1326] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Daily study goal: <span className="font-mono tabular-nums text-slate-900 dark:text-cyan-300 font-semibold">{dailyMinutes} minutes</span>
          </label>
          <input
            type="range"
            min={15}
            max={180}
            step={15}
            value={dailyMinutes}
            onChange={(e) => setDailyMinutes(Number(e.target.value))}
            className="w-full accent-blue-600 dark:accent-cyan-400 cursor-pointer"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </form>

      {/* Appearance */}
      <section className="escore-card p-6 rounded-2xl flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Appearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between crisp light mode and comfortable dark slate mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#081020] hover:border-blue-500/70 dark:hover:border-cyan-400/70 hover:bg-white dark:hover:bg-[#121E36] text-slate-800 dark:text-slate-100 transition-all cursor-pointer whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-600" />}
          {darkMode ? 'Light mode' : 'Dark mode'}
        </button>
      </section>

      {/* Data Controls */}
      <section className="escore-card p-6 rounded-2xl space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Workspace Data
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              await onResetDemo();
              setMessage('Demo data restored to initial seeded state.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#081020] hover:border-blue-500/70 dark:hover:border-cyan-400/70 hover:bg-white dark:hover:bg-[#121E36] text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Demo Data
          </button>

          {!student.isDemo && (
            <button
              type="button"
              onClick={async () => {
                await api.deleteStudent(student.id);
                await onDeletedStudent();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/20 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete Profile
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
