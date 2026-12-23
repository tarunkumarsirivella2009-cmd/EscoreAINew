import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DashboardPayload, ProblemRequestType } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { extractSyllabusFromFile } from '../lib/documentExtractor.ts';
import { t, type AppLanguage } from '../lib/i18n.ts';

interface StudentProblemPanelProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  onDataChanged: () => Promise<void>;
  onStartTopicDiagnostic: (subject: string, topicId: string | null) => void;
  onOpenLesson: (topicId: string) => void;
  onNavigate: (tab: string) => void;
  compact?: boolean;
}

const REQUEST_TYPES: Array<{ id: ProblemRequestType; label: string }> = [
  { id: 'difficulty', label: 'Struggling with a topic' },
  { id: 'learn_ahead', label: 'Learn before teacher teaches it' },
  { id: 'exam_paper', label: 'Previous examination paper' },
  { id: 'report_card', label: 'Report card / marksheet' },
  { id: 'handwritten_question', label: 'Handwritten question' },
  { id: 'assignment', label: 'Assignment' },
];

export function StudentProblemPanel({
  data,
  lang,
  bilingual,
  onDataChanged,
  onStartTopicDiagnostic,
  onOpenLesson,
  onNavigate,
  compact = false,
}: StudentProblemPanelProps) {
  const confirmedTopics = useMemo(() => {
    const rows: Array<{
      mapId: string;
      nodeId: string;
      subject: string;
      topicTitle: string;
      mappedTopicId: string | null;
      unit: string;
    }> = [];
    for (const cmap of data.confirmedSyllabuses ?? []) {
      for (const node of cmap.topics) {
        rows.push({
          mapId: cmap.id,
          nodeId: node.id,
          subject: cmap.subject,
          topicTitle: node.topicTitle,
          mappedTopicId: node.mappedTopicId,
          unit: node.unit,
        });
      }
    }
    return rows;
  }, [data.confirmedSyllabuses]);

  const [selectedKey, setSelectedKey] = useState<string>(confirmedTopics[0] ? `${confirmedTopics[0].mapId}:${confirmedTopics[0].nodeId}` : '__custom__');
  const [customTopic, setCustomTopic] = useState('');
  const [customSubject, setCustomSubject] = useState(data.student.subjects[0] ?? '');
  const [requestType, setRequestType] = useState<ProblemRequestType>('difficulty');
  const [description, setDescription] = useState('');
  const [documentName, setDocumentName] = useState<string | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleAttach = async (file: File) => {
    setError(null);
    setExtractNote(null);
    setExtracting(true);
    const res = await extractSyllabusFromFile(file);
    setExtracting(false);
    setDocumentName(file.name);
    if (res.extractionStatus === 'failed_manual_fallback') {
      setExtractedText('');
      setExtractNote(res.errorMessage || 'Could not read text from this file. Describe the question or marks in the text box below.');
    } else {
      setExtractedText(res.rawText.slice(0, 12000));
      setExtractNote(res.extractionNotes);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const chosen = confirmedTopics.find((item) => `${item.mapId}:${item.nodeId}` === selectedKey) ?? null;
    const topicTitle = chosen ? chosen.topicTitle : customTopic.trim();
    const subject = chosen ? chosen.subject : customSubject.trim() || data.student.subjects[0] || 'General';

    if (!topicTitle) {
      setError('Select a topic from your confirmed syllabus or enter the topic name.');
      return;
    }
    if (!description.trim()) {
      setError('Please describe what you are finding difficult or what you want to learn.');
      return;
    }

    setSubmitting(true);
    try {
      await api.reportProblem({
        studentId: data.student.id,
        mapId: chosen?.mapId ?? null,
        nodeId: chosen?.nodeId ?? null,
        topicTitle,
        subject,
        mappedTopicId: chosen?.mappedTopicId ?? null,
        requestType,
        description: description.trim(),
        documentName,
        extractedText,
        createGoal: true,
      });
      setDescription('');
      setCustomTopic('');
      setDocumentName(null);
      setExtractedText('');
      setExtractNote(null);
      setSuccess(
        requestType === 'learn_ahead'
          ? `Saved "${topicTitle}" as a Learn Ahead goal. Your personalized plan now reflects it.`
          : `Saved "${topicTitle}" as a student-reported difficulty (not yet marked as an assessment-confirmed weakness).`,
      );
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your request.');
    } finally {
      setSubmitting(false);
    }
  };

  const problems = data.reportedProblems ?? [];

  return (
    <section
      id="what-struggling-with"
      className="escore-card p-6 rounded-2xl space-y-5"
    >
      <div className="space-y-1">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-blue-600 dark:text-cyan-400" />
          {t('problem.heading', lang, bilingual)}
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Tell ESCORE in your own words, pick a topic from your confirmed syllabus, or attach a question paper, report card, handwritten question, or assignment. Reporting a difficulty never marks it as an assessment-confirmed weakness.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Request type
            </label>
            <select
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as ProblemRequestType)}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-white focus:border-blue-500 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            >
              {REQUEST_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id} className="dark:bg-slate-900">
                  {rt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Topic from your confirmed syllabus
            </label>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-white focus:border-blue-500 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
            >
              {confirmedTopics.map((item) => (
                <option key={`${item.mapId}:${item.nodeId}`} value={`${item.mapId}:${item.nodeId}`} className="dark:bg-slate-900">
                  {item.subject} · {item.unit}: {item.topicTitle}
                </option>
              ))}
              <option value="__custom__" className="dark:bg-slate-900">+ Enter a different topic name</option>
            </select>
          </div>
        </div>

        {(selectedKey === '__custom__' || confirmedTopics.length === 0) && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="e.g., History, Biology, Mathematics"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-white focus:border-blue-500 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Chapter or topic name
              </label>
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="e.g., Causes of World War I"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-white focus:border-blue-500 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Describe your difficulty or goal in your own words
          </label>
          <textarea
            rows={compact ? 2 : 3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Write what you understand so far and where you get stuck, or ask to learn this chapter before class."
            className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] text-slate-900 dark:text-white leading-relaxed focus:border-blue-500 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-cyan-400/20 transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,.docx,.txt,.doc"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleAttach(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={extracting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#081020] rounded-xl hover:bg-white dark:hover:bg-[#121E36] hover:border-blue-500/50 dark:hover:border-cyan-400/50 transition-all cursor-pointer"
            >
              {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {documentName ? `Attached: ${documentName}` : 'Attach paper / marksheet / photo'}
            </button>
            {extractNote && <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate">{extractNote}</span>}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Save & Create Learning Focus
          </button>
        </div>
      </form>

      {problems.length > 0 && !compact && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Your Active Requests ({problems.length})
          </h3>
          {problems.map((prob) => (
            <div
              key={prob.id}
              className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#081020] border border-slate-200/80 dark:border-slate-800/90 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {prob.topicTitle}
                    <span className="ml-2 font-normal text-[11px] text-slate-500">
                      {prob.subject} · {prob.requestType.replace('_', ' ')}
                    </span>
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{prob.description}</p>
                  {prob.documentName && (
                    <p className="text-[11px] text-blue-700 dark:text-cyan-300 inline-flex items-center gap-1">
                      <FileText className="w-3 h-3" /> {prob.documentName}
                    </p>
                  )}
                </div>
                <button
                  onClick={async () => {
                    await api.deleteProblem(prob.id);
                    await onDataChanged();
                  }}
                  aria-label="Remove request"
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {prob.mappedTopicId ? (
                  <>
                    <button
                      onClick={() => onOpenLesson(prob.mappedTopicId!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-blue-700 text-white rounded-md cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      Study concept
                    </button>
                    <button
                      onClick={() => onStartTopicDiagnostic(prob.subject, prob.mappedTopicId)}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      Start short diagnostic
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => onNavigate('mentor')}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-blue-700 text-white rounded-md cursor-pointer"
                  >
                    Study with AI Mentor
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
