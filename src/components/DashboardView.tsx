import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  Flame,
  MessageSquare,
  Play,
  SkipForward,
  Target,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardLifecycleState, DashboardPayload } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { formatShortDate, getMasteryStyle, isYoungLearner } from '../lib/constants.ts';
import { t, type AppLanguage } from '../lib/i18n.ts';
import { StudentProblemPanel } from './StudentProblemPanel.tsx';

interface DashboardViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  onNavigate: (tab: string) => void;
  onOpenSyllabusWizard: (mode: 'file' | 'manual') => void;
  onOpenLesson: (topicId: string) => void;
  onStartAdaptive: (subject: string, topicId: string | null, mode: 'adaptive' | 'diagnostic' | 'topic_practice') => void;
  onToggleStudyItem: (itemId: string) => void;
  onDataChanged: () => Promise<void>;
}

const LIFECYCLE_LABELS: Record<DashboardLifecycleState, string> = {
  NEW_STUDENT: 'New Student · Upload Syllabus',
  SYLLABUS_CONFIRMED: 'Syllabus Confirmed · Pick a Goal',
  GOAL_SELECTED: 'Goal Selected · Ready for Lesson or Diagnostic',
  ASSESSMENT_COMPLETED: 'Assessment Completed · Evidence Analyzed',
  LEARNING_IN_PROGRESS: 'Learning in Progress',
  TOPIC_MASTERED: 'Topic Mastered',
};

export function DashboardView({
  data,
  lang,
  bilingual,
  onNavigate,
  onOpenSyllabusWizard,
  onOpenLesson,
  onStartAdaptive,
  onToggleStudyItem,
  onDataChanged,
}: DashboardViewProps) {
  const [showProblemOnEmpty, setShowProblemOnEmpty] = useState(false);
  const [editingMission, setEditingMission] = useState(false);
  const [missionDraftTitle, setMissionDraftTitle] = useState('');
  const [missionDraftNote, setMissionDraftNote] = useState('');
  const [missionBusy, setMissionBusy] = useState(false);

  const young = isYoungLearner(data.student.educationLevel);
  const unresolvedMistakes = data.mistakes.filter((m) => !m.resolved);
  const topPriority = data.weakTopics[0] ?? null;
  const mission = data.todaysMission;

  const isEmptyNewStudent =
    !data.student.isDemo &&
    data.dashboardState === 'NEW_STUDENT' &&
    data.confirmedSyllabuses.length === 0;

  const handleMissionAction = async (
    status: 'active' | 'accepted' | 'postponed' | 'skipped',
    customTitle?: string | null,
    customNote?: string | null,
  ) => {
    setMissionBusy(true);
    try {
      await api.updateMissionOverride({
        studentId: data.student.id,
        status,
        customTitle: customTitle !== undefined ? customTitle : mission?.customTitle ?? null,
        customNote: customNote !== undefined ? customNote : mission?.customNote ?? null,
        postponedUntil: status === 'postponed' ? new Date(Date.now() + 86400000).toISOString().slice(0, 10) : null,
      });
      setEditingMission(false);
      await onDataChanged();
    } finally {
      setMissionBusy(false);
    }
  };

  // Strict empty dashboard state for new real students with no confirmed syllabus
  if (isEmptyNewStudent) {
    return (
      <div className="space-y-8 escore-fade-up">
        <div className="escore-card p-8 sm:p-12 rounded-2xl space-y-6 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/12 border border-blue-200/70 dark:border-cyan-400/20 text-xs font-semibold text-blue-700 dark:text-cyan-300">
            Hi {data.student.name} · {data.student.educationLevel}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-[-0.03em]">
            {t('empty.title', lang, bilingual)}
          </h1>
          <p className="text-lg font-medium text-slate-800 dark:text-slate-200">
            {t('empty.subtitle', lang)}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            {t('empty.body', lang)}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={() => onOpenSyllabusWizard('file')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {t('empty.uploadBtn', lang)}
            </button>
            <button
              onClick={() => onOpenSyllabusWizard('manual')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-[#081020] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500/70 dark:hover:border-cyan-400/60 rounded-xl transition-all cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              {t('empty.manualBtn', lang)}
            </button>
            <button
              onClick={() => setShowProblemOnEmpty((prev) => !prev)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-500/12 border border-violet-200/80 dark:border-violet-500/30 hover:border-violet-400 rounded-xl transition-all cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              {t('empty.problemBtn', lang)}
            </button>
          </div>
          <p className="text-xs text-slate-500 pt-2">
            No topics, learning gaps, scores, XP, streaks, or missions are created until you confirm your syllabus and share what you want to work on.
          </p>
        </div>

        {showProblemOnEmpty && (
          <div className="max-w-3xl mx-auto">
            <StudentProblemPanel
              data={data}
              lang={lang}
              bilingual={bilingual}
              onDataChanged={onDataChanged}
              onStartTopicDiagnostic={(sub, tid) => onStartAdaptive(sub, tid, 'diagnostic')}
              onOpenLesson={onOpenLesson}
              onNavigate={onNavigate}
            />
          </div>
        )}
      </div>
    );
  }

  const subjectChartData = data.subjectSummaries
    .filter((s) => s.averagePercent !== null)
    .map((s) => ({
      name: s.subject.length > 14 ? `${s.subject.slice(0, 12)}…` : s.subject,
      fullName: s.subject,
      score: s.averagePercent ?? 0,
    }));

  const topicChartData = data.topicMasteries
    .filter((tm) => tm.weightedMastery !== null)
    .slice(0, 7)
    .map((tm) => ({
      name: tm.topicName.length > 15 ? `${tm.topicName.slice(0, 13)}…` : tm.topicName,
      fullName: tm.topicName,
      mastery: tm.weightedMastery ?? 0,
    }));

  return (
    <div className="space-y-6 sm:space-y-7 escore-fade-up">
      {/* Header Welcome Band */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {data.student.isDemo ? 'Demo Profile · ' : ''}
            {data.student.educationLevel}
            {data.student.streamOrBranch ? ` · ${data.student.streamOrBranch}` : ''}
            {data.student.boardOrUniversity ? ` · ${data.student.boardOrUniversity}` : ''}
            {' · '}
            <span className="text-blue-700 dark:text-cyan-300 font-semibold">
              {LIFECYCLE_LABELS[data.dashboardState]}
            </span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white mt-1.5">
            {young ? `Hi ${data.student.name}, ready to learn?` : `Welcome back, ${data.student.name}`}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {topPriority
              ? `${topPriority.topicName} needs attention (${topPriority.latestCorrect}/${topPriority.latestAttempts} recent correct).`
              : data.dashboardState === 'SYLLABUS_CONFIRMED'
              ? 'Your syllabus is confirmed. Choose a topic or tell us what you are struggling with below.'
              : data.academicRecords.length === 0
              ? 'Select a topic from your confirmed syllabus to begin a lesson or short diagnostic.'
              : 'Every topic you have assessed is progressing steadily.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onOpenSyllabusWizard('file')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {t('map.uploadBtn', lang)}
          </button>
          <button
            onClick={() => onNavigate('readiness')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0D1628] border border-slate-200/90 dark:border-slate-700/80 hover:border-blue-500/70 dark:hover:border-cyan-400/60 hover:bg-slate-50 dark:hover:bg-[#121E36] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            My Syllabus & Map
          </button>
          <button
            onClick={() => onNavigate('mentor')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-violet-800 dark:text-violet-200 bg-violet-50/90 dark:bg-violet-500/12 border border-violet-200/80 dark:border-violet-500/30 hover:border-violet-400 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ask AI Mentor
          </button>
        </div>
      </div>

      {/* Prominent "What are you struggling with?" panel */}
      <StudentProblemPanel
        data={data}
        lang={lang}
        bilingual={bilingual}
        onDataChanged={onDataChanged}
        onStartTopicDiagnostic={(sub, tid) => onStartAdaptive(sub, tid, 'diagnostic')}
        onOpenLesson={onOpenLesson}
        onNavigate={onNavigate}
        compact={Boolean(mission)}
      />

      {/* Personalized Today's Mission — ONLY shown when generated from real syllabus/goal/assessment */}
      {mission ? (
        <section className="p-6 rounded-2xl bg-gradient-to-br from-[#0B1325] via-[#0F1B33] to-[#17163A] text-white border border-slate-700/70 shadow-lg shadow-slate-950/25 space-y-5">
          {mission.status === 'skipped' || mission.status === 'postponed' ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-cyan-300">
                  Today’s Mission ({mission.status === 'skipped' ? 'Skipped' : `Postponed${mission.postponedUntil ? ` until ${mission.postponedUntil}` : ''}`})
                </p>
                <p className="text-sm text-slate-300">{mission.focusTopicName} · {mission.reason}</p>
              </div>
              <button
                disabled={missionBusy}
                onClick={() => void handleMissionAction('active')}
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-300 hover:bg-cyan-200 rounded-lg cursor-pointer"
              >
                Restore Mission
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                  <div className="relative w-20 h-20 shrink-0">
                    <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                      <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
                      <circle
                        cx="40"
                        cy="40"
                        r="34"
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 34}
                        strokeDashoffset={2 * Math.PI * 34 * (1 - mission.progressPercent / 100)}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-base font-bold tabular-nums text-white">
                        {mission.progressPercent}%
                      </span>
                      <span className="text-[10px] text-cyan-300">
                        {mission.completedCount}/{mission.steps.length}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 max-w-2xl">
                    <p className="text-xs font-medium text-cyan-300">
                      Today’s Mission · {mission.focusSubject} · {mission.totalMinutes} min · {mission.status === 'accepted' ? 'Accepted' : 'Suggested'}
                    </p>
                    <h2 className="font-display text-xl font-bold leading-snug">
                      {mission.focusTopicName}
                    </h2>
                    <p className="text-xs text-cyan-100/90 leading-relaxed">
                      Why this mission: {mission.reason}
                    </p>
                    {mission.customNote && (
                      <p className="text-xs text-slate-300 italic">{mission.customNote}</p>
                    )}
                  </div>
                </div>

                {/* Student controls: Accept / Edit / Postpone / Skip */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {mission.status !== 'accepted' && (
                    <button
                      disabled={missionBusy}
                      onClick={() => void handleMissionAction('accepted')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-300 hover:bg-cyan-200 rounded-xl transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                  )}
                  <button
                    disabled={missionBusy}
                    onClick={() => {
                      setMissionDraftTitle(mission.focusTopicName);
                      setMissionDraftNote(mission.customNote ?? '');
                      setEditingMission((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-100 bg-white/5 border border-slate-600/80 hover:border-cyan-300/70 hover:bg-white/10 rounded-xl transition-all cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    disabled={missionBusy}
                    onClick={() => void handleMissionAction('postponed')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-100 bg-white/5 border border-slate-600/80 hover:border-amber-300/70 hover:bg-white/10 rounded-xl transition-all cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    Postpone
                  </button>
                  <button
                    disabled={missionBusy}
                    onClick={() => void handleMissionAction('skipped')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-white/5 border border-slate-700/80 hover:border-rose-400/70 hover:text-rose-200 rounded-xl transition-all cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Skip
                  </button>
                </div>
              </div>

              {editingMission && (
                <div className="p-4 rounded-xl bg-white/10 border border-white/20 grid sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-cyan-200 mb-1">Mission title</label>
                    <input
                      type="text"
                      value={missionDraftTitle}
                      onChange={(e) => setMissionDraftTitle(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-900 text-white border border-slate-600"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-cyan-200 mb-1">Personal note</label>
                    <input
                      type="text"
                      value={missionDraftNote}
                      onChange={(e) => setMissionDraftNote(e.target.value)}
                      placeholder="e.g., Focus on worked examples first"
                      className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-900 text-white border border-slate-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      disabled={missionBusy}
                      onClick={() => void handleMissionAction('accepted', missionDraftTitle.trim() || null, missionDraftNote.trim() || null)}
                      className="w-full px-3 py-1.5 text-xs font-semibold text-slate-950 bg-cyan-300 rounded-lg cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              {/* Mission Steps (only shows relevant labs when supported) */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {mission.steps.map((step) => (
                  <button
                    key={step.id}
                    onClick={() => {
                      if (step.kind === 'lesson' && step.targetTopicId) {
                        onOpenLesson(step.targetTopicId);
                      } else if (step.kind === 'lesson') {
                        onNavigate('mentor');
                      } else if (step.kind === 'lab') {
                        onNavigate('labs');
                      } else if (step.targetTopicId) {
                        onStartAdaptive(step.targetSubject, step.targetTopicId, 'diagnostic');
                      } else {
                        onNavigate('mentor');
                      }
                    }}
                    className={`escore-card-hover text-left p-3.5 rounded-xl border cursor-pointer space-y-1.5 ${
                      step.completed
                        ? 'bg-emerald-500/12 border-emerald-400/35 hover:border-emerald-300/60'
                        : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08] hover:border-cyan-300/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-cyan-300">{step.minutes} min</span>
                      {step.completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
                    </div>
                    <p className="text-xs font-semibold text-white leading-snug">{step.title}</p>
                    <p className="text-[11px] text-slate-300/90 line-clamp-2">{step.description}</p>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="escore-card p-6 rounded-2xl border-dashed border-slate-300 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">No active mission yet</p>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Your syllabus is saved. Select a topic in “What are you struggling with?” above or complete a short diagnostic to generate a personalized mission.
            </p>
            {data.archivedMissionsCount > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {data.archivedMissionsCount} previous mission(s) archived because your syllabus changed.
              </p>
            )}
          </div>
          <button
            onClick={() => onNavigate('readiness')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Choose Topic on My Map
          </button>
        </section>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('academics')}
          className="escore-card escore-card-hover text-left p-5 rounded-2xl hover:border-blue-400/70 dark:hover:border-cyan-400/45 cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall Performance</p>
          <div className="flex items-baseline gap-2 mt-2.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums tracking-tight">
              {data.overallPerformance !== null ? `${data.overallPerformance}%` : '—'}
            </span>
            {data.overallDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${
                  data.overallDelta >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {data.overallDelta >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {data.overallDelta >= 0 ? `+${data.overallDelta}%` : `${data.overallDelta}%`}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {data.academicRecords.length > 0
              ? `Across ${data.academicRecords.length} recorded assessments`
              : 'Not assessed yet'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('progress')}
          className="escore-card escore-card-hover text-left p-5 rounded-2xl hover:border-blue-400/70 dark:hover:border-cyan-400/45 cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Diagnostic Accuracy</p>
          <div className="flex items-baseline gap-2 mt-2.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums tracking-tight">
              {data.recentAccuracy !== null ? `${data.recentAccuracy}%` : '—'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {data.recentAccuracy !== null ? `Ability estimate θ = ${data.student.theta.toFixed(2)}` : 'No graded answers yet'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('gaps')}
          className="escore-card escore-card-hover text-left p-5 rounded-2xl hover:border-blue-400/70 dark:hover:border-cyan-400/45 cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Learning Gaps</p>
          <div className="flex items-baseline gap-2 mt-2.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums tracking-tight">
              {data.learningGaps.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {unresolvedMistakes.length} open mistakes
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {data.learningGaps.length > 0 ? 'Includes reported & confirmed items' : 'No gaps recorded yet'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('achievements')}
          className="escore-card escore-card-hover text-left p-5 rounded-2xl hover:border-blue-400/70 dark:hover:border-cyan-400/45 cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Confirmed Syllabuses</p>
          <div className="flex items-baseline gap-2 mt-2.5">
            <span className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums tracking-tight">
              {data.confirmedSyllabuses.length}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-cyan-300 tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              {data.streakSummary.currentStreak}d streak
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {data.gamification.xp} XP · Level {data.gamification.level}
          </p>
        </button>
      </div>

      {/* Main Analytics Split */}
      {(data.performanceTrend.length > 0 || topicChartData.length > 0 || subjectChartData.length > 0) && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="escore-card lg:col-span-6 p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Improvement Over Time
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Recorded exam and assessment percentages
                </p>
              </div>
              <button
                onClick={() => onNavigate('academics')}
                className="text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline whitespace-nowrap cursor-pointer"
              >
                Add marks
              </button>
            </div>
            {data.performanceTrend.length > 0 ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.performanceTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={{ stroke: 'rgba(148,163,184,0.18)' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} unit="%" axisLine={false} tickLine={false} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Score']} />
                    <Line type="monotone" dataKey="percent" stroke="#38BDF8" strokeWidth={2.5} dot={{ r: 4, fill: '#38BDF8', strokeWidth: 0 }} activeDot={{ r: 6, fill: '#2563EB', stroke: '#E0F2FE', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[220px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#081020] rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                No exam records yet.
              </div>
            )}
          </div>

          <div className="escore-card lg:col-span-6 p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {topicChartData.length > 0 ? 'Topic Mastery Overview' : 'Subject Performance'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Scores from verified assessment responses
                </p>
              </div>
              <button
                onClick={() => onNavigate('progress')}
                className="text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline whitespace-nowrap cursor-pointer"
              >
                View analytics
              </button>
            </div>
            {topicChartData.length > 0 ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topicChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={{ stroke: 'rgba(148,163,184,0.18)' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} unit="%" axisLine={false} tickLine={false} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Mastery']} />
                    <Bar dataKey="mastery" fill="#14B8A6" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={{ stroke: 'rgba(148,163,184,0.18)' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} unit="%" axisLine={false} tickLine={false} />
                    <Tooltip formatter={(val) => [`${val}%`, 'Average']} />
                    <Bar dataKey="score" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Topic Mastery Heatmap (only from student's own confirmed syllabus / real attempts) */}
      {data.topicMasteries.length > 0 && (
        <section className="escore-card p-6 rounded-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Topic Mastery Heatmap
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Based solely on your confirmed syllabus and actual graded responses.
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {data.topicMasteries.map((tm) => {
              const st = getMasteryStyle(tm.status);
              return (
                <button
                  key={tm.topicId}
                  onClick={() => onOpenLesson(tm.topicId)}
                  className={`text-left p-4 rounded-xl border transition-transform hover:-translate-y-0.5 cursor-pointer ${st.bg} ${st.border}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                      {tm.subject}
                    </span>
                    <span className={`font-mono text-xs font-semibold tabular-nums ${st.text}`}>
                      {tm.weightedMastery !== null ? `${tm.weightedMastery}%` : '—'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5 leading-snug">
                    {tm.topicName}
                  </div>
                  <div className={`text-xs font-medium mt-2 ${st.text}`}>
                    {st.label}
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      {' '}· {tm.correct}/{tm.attempts} correct
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Study Plan & Revisions (when student has items) */}
      {(data.studyPlan.length > 0 || data.misconceptions.length > 0 || data.revisions.length > 0) && (
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="escore-card lg:col-span-7 p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Today’s Study Plan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  Tailored to your {data.student.dailyStudyMinutes} min daily goal
                </p>
              </div>
              <button
                onClick={() => onNavigate('study-plan')}
                className="text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                Full plan
              </button>
            </div>
            {data.studyPlan.length > 0 ? (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {data.studyPlan.slice(0, 4).map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <button
                      onClick={() => onToggleStudyItem(item.id)}
                      aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'}
                      className={`mt-0.5 shrink-0 cursor-pointer ${
                        item.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600 hover:text-blue-600'
                      }`}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => onOpenLesson(item.topicId)}
                          className={`text-sm font-semibold text-left hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer ${
                            item.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </button>
                        <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                          {item.durationMinutes} min
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Complete a diagnostic to generate study tasks.</p>
            )}
          </section>

          <section className="escore-card lg:col-span-5 p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Detected Misconceptions
              </h2>
              <button
                onClick={() => onNavigate('mistakes')}
                className="text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                Notebook
              </button>
            </div>
            {data.misconceptions.length > 0 ? (
              <div className="space-y-3">
                {data.misconceptions.slice(0, 3).map((misc) => (
                  <div key={misc.misconceptionId} className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#081020] border border-slate-200/80 dark:border-slate-800/90">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{misc.misconceptionName}</span>
                      <span className="font-mono text-xs text-rose-700 dark:text-rose-400 tabular-nums">{misc.count}×</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {misc.topicName} · {misc.explanation}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No misconceptions recorded yet.</p>
            )}
            {data.revisions.filter((r) => !r.completed).slice(0, 2).map((rev) => (
              <button
                key={rev.id}
                onClick={() => onOpenLesson(rev.topicId)}
                className="w-full text-left py-2 flex items-center justify-between gap-2 text-xs hover:text-blue-700 cursor-pointer border-t border-slate-200 dark:border-slate-800"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{rev.topicName}</span>
                <span className="font-mono text-slate-500 tabular-nums whitespace-nowrap">
                  {rev.intervalDays}d · {formatShortDate(rev.dueDate)}
                </span>
              </button>
            ))}
          </section>
        </div>
      )}

      {/* Bottom Summary Row */}
      <div className="grid md:grid-cols-3 gap-6">
        <div className="escore-card p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3">
            <Target className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            Mastered Topics
          </div>
          {data.strongTopics.length > 0 ? (
            <div className="space-y-2">
              {data.strongTopics.slice(0, 4).map((tm) => (
                <button
                  key={tm.topicId}
                  onClick={() => onOpenLesson(tm.topicId)}
                  className="w-full flex items-center justify-between text-sm hover:text-blue-600 dark:hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  <span className="text-slate-700 dark:text-slate-200 truncate">{tm.topicName}</span>
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {tm.weightedMastery}%
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">Complete assessments to confirm topic mastery.</p>
          )}
        </div>

        <div className="escore-card p-5 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <BookOpen className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
              My Syllabus
            </span>
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              {data.confirmedSyllabuses.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.confirmedSyllabuses.reduce((s, m) => s + m.topics.length, 0)} confirmed topic(s) across {data.confirmedSyllabuses.length} syllabus(es).
          </p>
          <button
            onClick={() => onNavigate('readiness')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-300 mt-3 hover:underline cursor-pointer"
          >
            Open My Syllabus & Map <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="escore-card p-5 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Award className="w-4 h-4 text-amber-500" />
              Milestones
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {data.achievements.filter((a) => a.unlocked).length}/{data.achievements.length}
            </span>
          </div>
          <div className="space-y-2">
            {data.achievements.slice(0, 3).map((ach) => (
              <div key={ach.id} className="flex items-center justify-between gap-2 text-xs">
                <span className={ach.unlocked ? 'font-medium text-slate-800 dark:text-slate-100' : 'text-slate-500'}>
                  {ach.title}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {ach.unlocked ? 'Unlocked' : `${ach.progress}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
