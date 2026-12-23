import { useEffect, useState } from 'react';
import { Award, Beaker, CheckCircle2, Flame, Save, Target, Trophy } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { LANGUAGE_META, normalizeLanguage, t, type AppLanguage } from '../lib/i18n.ts';
import { formatShortDate } from '../lib/constants.ts';

interface AcademicProfileViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  initialEditMode?: boolean;
  onClearEditMode?: () => void;
  onChangeLanguage: (lang: AppLanguage, bilingual: boolean) => Promise<void>;
  onUpdated: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

const AVATAR_COLORS: Record<string, string> = {
  blue: 'bg-blue-700 text-white',
  violet: 'bg-violet-700 text-white',
  cyan: 'bg-cyan-600 text-white',
  emerald: 'bg-emerald-700 text-white',
};

export function AcademicProfileView({
  data,
  lang,
  bilingual,
  initialEditMode = false,
  onClearEditMode,
  onChangeLanguage,
  onUpdated,
  onNavigate,
}: AcademicProfileViewProps) {
  const { student, gamification, streakSummary } = data;
  const [editing, setEditing] = useState(initialEditMode);
  const [name, setName] = useState(student.name);
  const [board, setBoard] = useState(student.boardOrUniversity);
  const [goals, setGoals] = useState(student.academicGoals ?? '');
  const [dailyMinutes, setDailyMinutes] = useState(student.dailyStudyMinutes);
  const [avatarColor, setAvatarColor] = useState(student.avatarColor ?? 'blue');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setName(student.name);
    setBoard(student.boardOrUniversity);
    setGoals(student.academicGoals ?? '');
    setDailyMinutes(student.dailyStudyMinutes);
    setAvatarColor(student.avatarColor ?? 'blue');
    setSavedMsg(null);
    setEditing(initialEditMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);

  useEffect(() => {
    if (initialEditMode) {
      setEditing(true);
      onClearEditMode?.();
    }
  }, [initialEditMode, onClearEditMode]);

  const initials = student.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await api.updateStudent(student.id, {
        name: name.trim() || student.name,
        boardOrUniversity: board.trim(),
        academicGoals: goals.trim(),
        dailyStudyMinutes: dailyMinutes,
        avatarColor,
      });
      await onUpdated();
      setEditing(false);
      setSavedMsg('Profile updated.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Card */}
      <section className="p-6 rounded-2xl bg-gradient-to-br from-[#0B1120] via-slate-900 to-violet-950 text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center font-display text-xl font-bold shrink-0 ${AVATAR_COLORS[student.avatarColor ?? 'blue'] ?? AVATAR_COLORS.blue}`}>
            {initials}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300">
              <span>{student.educationLevel}</span>
              {student.streamOrBranch && <span>· {student.streamOrBranch}</span>}
              {student.semesterOrYear && <span>· {student.semesterOrYear}</span>}
              {student.isDemo && <span>· {t('profile.demoNotice', lang)}</span>}
            </div>
            <h1 className="font-display text-2xl font-bold">{student.name}</h1>
            <p className="text-xs text-slate-300">
              {student.boardOrUniversity} · {student.subjects.join(', ')}
            </p>
          </div>
        </div>
        <button
          onClick={() => setEditing((v) => !v)}
          className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-300 hover:bg-cyan-200 rounded-lg cursor-pointer self-start sm:self-center whitespace-nowrap"
        >
          {editing ? 'Close Editor' : 'Edit Profile'}
        </button>
      </section>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {savedMsg}
        </div>
      )}

      {editing && (
        <form onSubmit={saveProfile} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Edit Preferences</h2>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Display Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Board or University</span>
              <input value={board} onChange={(e) => setBoard(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Daily Study Minutes</span>
              <input type="number" min={10} max={240} value={dailyMinutes} onChange={(e) => setDailyMinutes(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Avatar Accent</span>
              <div className="flex gap-2 pt-1">
                {Object.keys(AVATAR_COLORS).map((c) => (
                  <button type="button" key={c} onClick={() => setAvatarColor(c)} className={`w-8 h-8 rounded-full ${AVATAR_COLORS[c]} cursor-pointer ${avatarColor === c ? 'ring-2 ring-offset-2 ring-slate-500' : ''}`} />
                ))}
              </div>
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-slate-600 dark:text-slate-400">Academic Goal</span>
              <input value={goals} onChange={(e) => setGoals(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            </label>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-2">
              <span className="text-slate-600 dark:text-slate-400">Learning Language:</span>
              {(['en', 'te', 'hi'] as AppLanguage[]).map((code) => (
                <button
                  type="button"
                  key={code}
                  onClick={() => onChangeLanguage(code, bilingual)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    normalizeLanguage(student.preferredLanguage) === code || lang === code
                      ? 'bg-blue-700 text-white border-transparent'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {LANGUAGE_META[code].nativeLabel}
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 text-xs ml-2 cursor-pointer">
                <input type="checkbox" checked={bilingual} onChange={(e) => onChangeLanguage(lang, e.target.checked)} />
                {t('action.bilingual', lang)}
              </label>
            </div>
          </div>
          <button disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer">
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : t('action.save', lang)}
          </button>
        </form>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<Flame className="w-4 h-4 text-amber-500" />} label="Current Streak" value={`${streakSummary.currentStreak} days`} sub={`Longest: ${streakSummary.longestStreak} days`} />
        <StatCard icon={<Trophy className="w-4 h-4 text-cyan-600" />} label="Level & XP" value={`Lv ${gamification.level}`} sub={`${gamification.xp} XP · ${gamification.levelTitle}`} />
        <StatCard icon={<Target className="w-4 h-4 text-blue-600" />} label="Tests Completed" value={`${data.smartTestAttempts.length + data.recentAssessments.length}`} sub="Smart & adaptive checks" />
        <StatCard icon={<Beaker className="w-4 h-4 text-violet-600" />} label="Lab Experiments" value={`${data.labAttempts.length}`} sub="Prediction challenges saved" />
      </div>

      {/* Strongest vs Practice Topics */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Strongest Topics</h2>
          {data.strongTopics.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {data.strongTopics.slice(0, 4).map((tm) => (
                <li key={tm.topicId} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {tm.topicName}
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {tm.weightedMastery}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">Complete a diagnostic to verify your strongest topics.</p>
          )}
        </section>

        <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Topics Needing Practice</h2>
            <button onClick={() => onNavigate('readiness')} className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer">
              Open Readiness Map
            </button>
          </div>
          {data.weakTopics.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {data.weakTopics.slice(0, 4).map((tm) => (
                <li key={tm.topicId} className="flex items-center justify-between">
                  <span className="text-slate-800 dark:text-slate-200">{tm.topicName}</span>
                  <span className="font-mono text-xs font-bold tabular-nums text-rose-700 dark:text-rose-400">
                    {tm.weightedMastery}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No weak topics currently flagged.</p>
          )}
        </section>
      </div>

      {/* Recent Progress Timeline */}
      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Learning Progress Timeline</h2>
          <Award className="w-4 h-4 text-violet-600" />
        </div>
        {data.streakEvents.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.streakEvents.slice(0, 8).map((ev) => (
              <div key={ev.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{ev.label}</p>
                  <p className="text-slate-500 capitalize">{ev.activityType.replace('_', ' ')} · {formatShortDate(ev.createdAt)}</p>
                </div>
                <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  +{ev.xpAwarded} XP
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Completed lessons, tests, labs, and mistake replays will appear here.</p>
        )}
      </section>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        {icon}
        {label}
      </div>
      <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
      <p className="text-xs text-slate-500">{sub}</p>
    </div>
  );
}
