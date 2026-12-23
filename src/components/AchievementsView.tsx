import { Award, CheckCircle2, Flame, Target, Trophy } from 'lucide-react';
import type { DashboardPayload } from '../types/escore.ts';

interface AchievementsViewProps {
  data: DashboardPayload;
  onNavigate: (tab: string) => void;
}

export function AchievementsView({ data, onNavigate }: AchievementsViewProps) {
  const { gamification, streakSummary } = data;
  const levelPct = Math.round((gamification.xpIntoLevel / gamification.nextLevelXp) * 100);
  const dailyXpPct = Math.min(100, Math.round((streakSummary.todayXp / streakSummary.dailyGoalXp) * 100));
  const unlockedCount = data.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          ESCORE Streak System &amp; Badges
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          A streak increases only after a meaningful learning activity (assessment, lesson check, lab experiment, mistake replay, or mission). Max 1 streak day per local date.
        </p>
      </div>

      {/* Level & XP Hero Band */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-[#0F172A] via-slate-900 to-violet-950 text-white border border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600/25 border border-blue-400/30 flex items-center justify-center">
              <Trophy className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <p className="text-xs text-cyan-300 font-medium">Level {gamification.level}</p>
              <h2 className="font-display text-2xl font-bold">{gamification.levelTitle}</h2>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-300">Total Experience</p>
            <p className="font-mono text-3xl font-bold tabular-nums text-white">
              {gamification.xp} <span className="text-sm font-normal text-slate-300">XP</span>
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-slate-300 tabular-nums">
            <span>Progress to Level {gamification.level + 1}</span>
            <span className="font-mono">
              {gamification.xpIntoLevel} / {gamification.nextLevelXp} XP
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full transition-all"
              style={{ width: `${levelPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Streak Stats + Daily Goal */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <Flame className="w-4 h-4 text-amber-500" />
            Current Streak
          </div>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {streakSummary.currentStreak} days
          </p>
          <p className="text-xs text-slate-500">
            {streakSummary.activeToday ? "Today's activity is recorded." : 'One meaningful step locks in today.'}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <Trophy className="w-4 h-4 text-violet-600" />
            Longest Streak
          </div>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {streakSummary.longestStreak} days
          </p>
          <p className="text-xs text-slate-500">Your personal record stays preserved forever.</p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <Target className="w-4 h-4 text-cyan-600" />
              Daily XP Goal
            </span>
            <span className="font-mono tabular-nums">{streakSummary.todayXp}/{streakSummary.dailyGoalXp} XP</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-cyan-500 rounded-full transition-all" style={{ width: `${dailyXpPct}%` }} />
          </div>
          <button
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
          >
            Continue Today’s Mission
          </button>
        </div>
      </div>

      {/* Encouraging Note */}
      <div className="p-4 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-900 text-sm text-slate-700 dark:text-slate-200">
        {streakSummary.encouragement}
      </div>

      {/* Weekly Calendar & 28-Day Heatmap */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Weekly Activity Calendar</h2>
          <div className="grid grid-cols-7 gap-2">
            {streakSummary.weeklyCalendar.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.activities} activities`}
                className={`p-2 rounded-xl border text-center space-y-1 ${
                  day.active
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                    : day.isToday
                    ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-400'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-[11px] font-medium text-slate-500">{day.dayLabel}</p>
                <div className="flex justify-center">
                  {day.active ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 inline-block" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">28-Day Activity Heatmap</h2>
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
            {streakSummary.monthlyHeatmap.map((cell) => {
              const bg =
                cell.level === 0
                  ? 'bg-slate-100 dark:bg-slate-800'
                  : cell.level === 1
                  ? 'bg-cyan-200 dark:bg-cyan-900'
                  : cell.level === 2
                  ? 'bg-blue-500'
                  : 'bg-violet-600';
              return (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.activities} activities (+${cell.xp} XP)`}
                  className={`h-6 rounded-md ${bg}`}
                />
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span>Less</span>
            <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800 inline-block" />
            <span className="w-3 h-3 rounded bg-cyan-200 dark:bg-cyan-900 inline-block" />
            <span className="w-3 h-3 rounded bg-blue-500 inline-block" />
            <span className="w-3 h-3 rounded bg-violet-600 inline-block" />
            <span>More</span>
          </div>
        </section>
      </div>

      {/* Streak Milestones */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Streak Milestones</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {streakSummary.milestones.map((m) => (
            <div
              key={m.days}
              className={`p-4 rounded-xl border text-center space-y-1 ${
                m.achieved
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-75'
              }`}
            >
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">{m.days}d</p>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{m.title}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Achievement Badges Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Achievement Badges ({unlockedCount}/{data.achievements.length})
        </h2>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-5 rounded-xl border space-y-3 ${
                ach.unlocked
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Award className={`w-4 h-4 ${ach.unlocked ? 'text-emerald-600' : 'text-slate-400'}`} />
                  {ach.title}
                </span>
                <span className={`font-mono text-xs tabular-nums ${ach.unlocked ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                  {ach.unlocked ? 'Unlocked' : `${ach.progress}%`}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{ach.description}</p>
              <div className="w-full h-1.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${ach.unlocked ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{ width: `${ach.progress}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
