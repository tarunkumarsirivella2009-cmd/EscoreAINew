import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Beaker,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Compass,
  FlaskConical,
  Globe,
  HelpCircle,
  Lightbulb,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Target,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ConfirmedSyllabusMap,
  DashboardPayload,
  ReadinessState,
  StudentReadinessTopicState,
  SyllabusTopicNode,
  TopicVisualContent,
} from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { LANGUAGE_META, t, type AppLanguage } from '../lib/i18n.ts';
import { CustomTopicSchematic, SimulationRenderer } from './simulations/SimulationRegistry.tsx';

interface VisualTopicExplorerViewProps {
  data: DashboardPayload;
  map: ConfirmedSyllabusMap;
  node: SyllabusTopicNode;
  topicState?: StudentReadinessTopicState;
  lang: AppLanguage;
  onBack: () => void;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onOpenLab: (labId: string) => void;
  onStartTopicTest: (subject: string, topicId: string) => void;
  onStartPractice: (subject: string, topicId: string) => void;
  onNavigate?: (tab: string) => void;
}

const STATE_BADGE: Record<ReadinessState, string> = {
  demonstrated_mastery: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  needs_practice: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800',
  student_reported_difficulty: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-800',
  currently_learning: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-800',
  insufficient_evidence: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  not_yet_assessed: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
  upcoming_topic: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300 border-violet-300 dark:border-violet-800',
};

export function VisualTopicExplorerView({
  data,
  map,
  node,
  topicState,
  lang,
  onBack,
  onDataChanged,
  onOpenLesson,
  onOpenLab,
  onStartTopicTest,
  onStartPractice,
  onNavigate,
}: VisualTopicExplorerViewProps) {
  const [localLang, setLocalLang] = useState<AppLanguage>(lang);
  const [visual, setVisual] = useState<TopicVisualContent | null>(null);
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [visualZoom, setVisualZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [selfAnswers, setSelfAnswers] = useState<Record<string, number>>({});
  const [bookmarked, setBookmarked] = useState<boolean>(
    (data.bookmarkedTopicNodeIds ?? []).includes(node.id),
  );
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  const loadVisual = useCallback(
    async (targetLang: AppLanguage, forceRefresh = false) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.getTopicVisual({
          studentId: data.student.id,
          mapId: map.id,
          nodeId: node.id,
          topicTitle: node.topicTitle,
          subject: map.subject,
          unit: node.unit,
          subtopics: node.subtopics,
          language: targetLang,
          forceRefresh,
        });
        setVisual(res.visual);
        setCached(res.cached);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to prepare visual explanation.');
      } finally {
        setLoading(false);
      }
    },
    [data.student.id, map.id, map.subject, node.id, node.subtopics, node.topicTitle, node.unit],
  );

  useEffect(() => {
    setBookmarked((data.bookmarkedTopicNodeIds ?? []).includes(node.id));
  }, [data.bookmarkedTopicNodeIds, node.id]);

  useEffect(() => {
    setLocalLang(lang);
  }, [lang]);

  useEffect(() => {
    setSelfAnswers({});
    setVisualZoom(1);
    void loadVisual(localLang, false);
  }, [localLang, loadVisual]);

  const handleToggleBookmark = async () => {
    setBookmarkBusy(true);
    try {
      const res = await api.toggleTopicBookmark({ studentId: data.student.id, nodeId: node.id });
      setBookmarked(res.bookmarked);
      await onDataChanged();
    } catch {
      // ignore silently
    } finally {
      setBookmarkBusy(false);
    }
  };

  const stateKey: ReadinessState = topicState?.state ?? 'not_yet_assessed';
  const relatedMistakes = data.mistakes.filter(
    (m) =>
      !m.resolved &&
      ((node.mappedTopicId && m.topicId === node.mappedTopicId) ||
        m.topicName.toLowerCase() === node.topicTitle.toLowerCase()),
  );

  const renderVisualBody = () => {
    if (loading) {
      return (
        <div className="py-20 text-center space-y-3 text-slate-500 dark:text-slate-400">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto text-cyan-600 dark:text-cyan-400" />
          <p className="text-sm font-medium">{t('explorer.loading', localLang)}</p>
        </div>
      );
    }
    if (errorMsg || !visual) {
      return (
        <div className="p-8 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="text-sm font-medium text-rose-900 dark:text-rose-200">
            {errorMsg || 'Visual content is temporarily unavailable.'}
          </p>
          <button
            type="button"
            onClick={() => void loadVisual(localLang, true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      );
    }

    return (
      <div className="overflow-auto">
        <div
          style={{
            width: `${Math.round(visualZoom * 100)}%`,
            marginInline: 'auto',
            transition: 'width 180ms ease',
          }}
        >
          {visual.simulationId ? (
            <SimulationRenderer simulationId={visual.simulationId} />
          ) : (
            <CustomTopicSchematic
              topicTitle={node.topicTitle}
              subject={map.subject}
              nodes={
                visual.schematicNodes && visual.schematicNodes.length > 0
                  ? visual.schematicNodes
                  : [{ title: node.topicTitle, detail: `Unit: ${node.unit || map.subject}` }]
              }
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Back + Language + Bookmark */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:border-cyan-500 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('explorer.back', localLang)}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <Globe className="w-3.5 h-3.5 text-slate-500 ml-2 mr-0.5" />
            {(['en', 'te', 'hi'] as AppLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLocalLang(code)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                  localLang === code
                    ? 'bg-slate-900 dark:bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {LANGUAGE_META[code].nativeLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={bookmarkBusy}
            onClick={() => void handleToggleBookmark()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              bookmarked
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
            }`}
          >
            {bookmarked ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {bookmarked ? t('explorer.bookmarked', localLang) : t('explorer.bookmark', localLang)}
          </button>
        </div>
      </div>

      {/* A. TOPIC HEADER */}
      <header className="p-6 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white border border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold tracking-wider uppercase text-cyan-300">
              {map.subject} · {node.unit || 'Syllabus'} · Topic #{node.order}
              {node.examDate ? ` · Exam ${node.examDate}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              {node.topicTitle}
            </h1>
            {node.subtopics.length > 0 && (
              <p className="text-xs text-slate-300">
                Subtopics: {node.subtopics.join(' · ')}
              </p>
            )}
          </div>
          <div className="flex flex-col items-start sm:items-end gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border ${STATE_BADGE[stateKey]}`}>
              {t(`map.state.${stateKey}`, localLang)}
              {topicState?.masteryPercent !== null && topicState?.masteryPercent !== undefined
                ? ` · ${topicState.masteryPercent}%`
                : ''}
            </span>
            <p className="text-[11px] font-mono text-slate-300">
              {topicState ? `${topicState.correct}/${topicState.attempts} graded answers` : '0/0 graded answers'}
            </p>
          </div>
        </div>
      </header>

      {/* Honest fallback / clarification notices */}
      {visual?.needsClarification && visual.clarificationPrompt && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{visual.clarificationPrompt}</p>
        </div>
      )}
      {localLang !== 'en' && visual?.translationStatus === 'english_fallback' && (
        <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200">
          {t('action.translationUnavailable', localLang)}
        </div>
      )}

      {/* B. MAIN VISUAL STAGE */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              {t('explorer.visualSection', localLang)}
            </h2>
            {visual && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {visual.source === 'interactive_curated'
                  ? 'Live interactive SVG simulation'
                  : visual.source === 'gemini_cached'
                  ? `AI-generated concept breakdown${cached ? ' (cached)' : ''}`
                  : 'Structured syllabus outline (no unrelated diagram substituted)'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setVisualZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out diagram"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisualZoom(1)}
              aria-label="Reset diagram zoom"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisualZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in diagram"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              {t('explorer.fullscreen', localLang)}
            </button>
            <button
              type="button"
              onClick={() => void loadVisual(localLang, true)}
              title="Refresh visual explanation"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {renderVisualBody()}

        {visual?.visualCaption && (
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800">
            {visual.visualCaption}
          </p>
        )}
      </section>

      {/* Main Content Grid + Evidence Sidebar */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* C. UNDERSTAND THE CONCEPT */}
          {visual && (
            <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                {t('explorer.understand', localLang)}
              </h2>
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-sm text-blue-950 dark:text-blue-100 leading-relaxed font-medium">
                {visual.simpleDefinition}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {visual.beginnerExplanation}
              </p>

              {visual.stepByStepWorking.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Step-by-step working
                  </h3>
                  <ol className="space-y-2">
                    {visual.stepByStepWorking.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                        <span className="w-5 h-5 rounded-full bg-cyan-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {visual.formulas.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3 pt-2">
                  {visual.formulas.map((f, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] font-semibold text-slate-500">{f.label}</p>
                      <p className="font-mono text-sm font-semibold text-cyan-700 dark:text-cyan-300 mt-1 break-words">
                        {f.expression}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {visual.keyTerms.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Important terminology
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {visual.keyTerms.map((term, idx) => (
                      <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                        <p className="font-bold text-slate-900 dark:text-white">{term.term}</p>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">{term.meaning}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* D. VISUAL EXPLANATION */}
          {visual && visual.diagramComponents.length > 0 && (
            <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('explorer.visualExplain', localLang)}
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {visual.diagramComponents.map((comp, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <p className="font-bold text-cyan-700 dark:text-cyan-300">{comp.label}</p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{comp.role}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* E. REAL-WORLD APPLICATIONS */}
          {visual && visual.realWorldApplications.length > 0 && (
            <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('explorer.applications', localLang)}
              </h2>
              <ul className="space-y-2">
                {visual.realWorldApplications.map((app, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{app}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* F. WORKED EXAMPLES */}
          {visual && visual.workedExamples.length > 0 && (
            <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  {t('explorer.workedExamples', localLang)}
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  Adapted for {data.student.educationLevel}
                </span>
              </div>
              {visual.workedExamples.map((ex, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-sm">
                  <p className="font-bold text-slate-900 dark:text-white">{ex.title}</p>
                  <p className="text-slate-700 dark:text-slate-300">{ex.problem}</p>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600 dark:text-slate-400 pt-1">
                    {ex.steps.map((s, si) => (
                      <li key={si}>{s}</li>
                    ))}
                  </ol>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 pt-1">
                    Answer: {ex.answer}
                  </p>
                </div>
              ))}
            </section>
          )}

          {/* G. CHECK YOUR UNDERSTANDING (Informal) */}
          {visual && visual.selfCheckQuestions.length > 0 && (
            <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  {t('explorer.selfCheck', localLang)}
                </h2>
                <p className="text-xs text-slate-500 mt-1">{t('explorer.selfCheckNote', localLang)}</p>
              </div>
              <div className="space-y-4">
                {visual.selfCheckQuestions.map((q, qi) => {
                  const picked = selfAnswers[q.id];
                  const answered = picked !== undefined;
                  const isCorrect = picked === q.correctIndex;
                  return (
                    <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {qi + 1}. {q.prompt}
                      </p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oi) => {
                          const active = picked === oi;
                          const right = oi === q.correctIndex;
                          let cls = 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-500';
                          if (answered && right) {
                            cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          } else if (active && !right) {
                            cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                          }
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() => setSelfAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                              className={`text-left px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <div className={`flex items-start gap-2 text-xs p-2.5 rounded-lg ${isCorrect ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'}`}>
                          {isCorrect ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                          <span>{q.explanation}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Sidebar: H. Learning Actions + Real Evidence + Previous Mistakes */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 sticky top-20">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Learning Actions
            </h3>
            {node.mappedTopicId ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLesson(node.mappedTopicId!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  Start Learning (Full Lesson)
                </button>
                <button
                  type="button"
                  onClick={() => onStartPractice(map.subject, node.mappedTopicId!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-lg cursor-pointer"
                >
                  Practice Questions
                </button>
                <button
                  type="button"
                  onClick={() => onStartTopicTest(map.subject, node.mappedTopicId!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-cyan-500 rounded-lg cursor-pointer"
                >
                  <Target className="w-4 h-4" />
                  Take Assessment
                </button>
                {topicState?.recommendedLabId && (
                  <button
                    type="button"
                    onClick={() => onOpenLab(topicState.recommendedLabId!)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg cursor-pointer"
                  >
                    <Beaker className="w-4 h-4" />
                    {t('map.action.lab', localLang)}
                  </button>
                )}
              </>
            ) : (
              onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('mentor')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  Ask AI Mentor about this topic
                </button>
              )
            )}

            {/* Real Readiness Evidence */}
            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <p className="font-semibold text-slate-800 dark:text-slate-100">Readiness Evidence</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {topicState?.evidenceNote ?? 'No graded assessment responses recorded for this topic yet.'}
              </p>
              {topicState?.recommendation && (
                <p className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200 leading-relaxed">
                  {topicState.recommendation}
                </p>
              )}
            </div>

            {/* Previous Mistakes */}
            {relatedMistakes.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <p className="font-semibold text-rose-700 dark:text-rose-300">
                  Open Mistakes ({relatedMistakes.length})
                </p>
                {relatedMistakes.slice(0, 2).map((mk) => (
                  <div key={mk.id} className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-1">
                    <p className="text-slate-800 dark:text-slate-200 line-clamp-2">{mk.prompt}</p>
                    {mk.misconceptionName && (
                      <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                        Pattern: {mk.misconceptionName}
                      </p>
                    )}
                  </div>
                ))}
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('mistakes')}
                    className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                  >
                    Open Mistake Replay →
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Fullscreen Visual Modal */}
      {fullscreen && visual && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm p-4 sm:p-8 flex items-center justify-center">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4">
            <div className="flex items-center justify-between text-white">
              <div>
                <h2 className="font-display text-lg font-bold">{node.topicTitle}</h2>
                <p className="text-xs text-slate-400">{map.subject} · {node.unit}</p>
              </div>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Close fullscreen"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {visual.simulationId ? (
              <SimulationRenderer simulationId={visual.simulationId} />
            ) : (
              <CustomTopicSchematic
                topicTitle={node.topicTitle}
                subject={map.subject}
                nodes={visual.schematicNodes ?? [{ title: node.topicTitle, detail: node.unit || map.subject }]}
              />
            )}
            <p className="text-xs text-slate-300">{visual.visualCaption}</p>
          </div>
        </div>
      )}
    </div>
  );
}
