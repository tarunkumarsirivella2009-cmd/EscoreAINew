import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AcademicLevelGroup,
  CustomSyllabusSubjectView,
  CustomSyllabusUnitDraft,
  MultiSubjectSyllabusDraft,
  QuestionGenerationJob,
  SyllabusSourceType,
  TopicGenerationStatus,
} from '../types/escore.ts';
import { ApiError, api } from '../lib/api.ts';
import { extractSyllabusFromFile } from '../lib/documentExtractor.ts';

interface PdfSyllabusWizardModalProps {
  open: boolean;
  studentId: string;
  defaultLevelGroup: AcademicLevelGroup;
  defaultClassOrYear?: string;
  onClose: () => void;
  onCompleted: (syllabuses: CustomSyllabusSubjectView[], aiConfigured: boolean) => Promise<void>;
  onSwitchToManual: () => void;
}

type WizardStep = 'upload' | 'processing' | 'review' | 'preparing';
type PipelineStage =
  | 'uploading'
  | 'reading'
  | 'identifying'
  | 'extracting'
  | 'review'
  | 'preparing'
  | 'ready';

const LEVEL_OPTIONS: Array<{ id: AcademicLevelGroup; label: string }> = [
  { id: 'preschool', label: 'Preschool / Kindergarten' },
  { id: 'classes_1_5', label: 'Primary (Classes 1–5)' },
  { id: 'classes_6_10', label: 'Secondary (Classes 6–10)' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'btech', label: 'B.Tech' },
];

const PIPELINE_STAGES: Array<{ id: PipelineStage; label: string }> = [
  { id: 'uploading', label: 'Uploading PDF' },
  { id: 'reading', label: 'Reading syllabus' },
  { id: 'identifying', label: 'Identifying subjects and units' },
  { id: 'extracting', label: 'Extracting topics' },
  { id: 'preparing', label: 'Preparing questions' },
  { id: 'ready', label: 'Ready to practice' },
];

function statusLabel(status: TopicGenerationStatus): string {
  switch (status) {
    case 'ready':
      return 'Ready';
    case 'partially_ready':
      return 'Partially ready';
    case 'preparing':
      return 'Preparing questions';
    case 'failed':
      return 'Generation failed';
    default:
      return 'Not generated';
  }
}

function statusBadgeTone(status: TopicGenerationStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'partially_ready':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800';
    case 'preparing':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'failed':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function PdfSyllabusWizardModal({
  open,
  studentId,
  defaultLevelGroup,
  defaultClassOrYear = '',
  onClose,
  onCompleted,
  onSwitchToManual,
}: PdfSyllabusWizardModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<WizardStep>('upload');
  const [stage, setStage] = useState<PipelineStage>('uploading');
  const [stageDetail, setStageDetail] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Source file metadata
  const [sourceType, setSourceType] = useState<SyllabusSourceType>('pdf');
  const [fileName, setFileName] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [extractionStatus, setExtractionStatus] = useState<'extracted' | 'partial_ocr' | 'failed_manual_fallback'>('extracted');
  const [extractionNotes, setExtractionNotes] = useState('');
  const [extractionMethod, setExtractionMethod] = useState<'ai' | 'rules' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review step state
  const [subjects, setSubjects] = useState<MultiSubjectSyllabusDraft[]>([]);
  const [activeSubjectIdx, setActiveSubjectIdx] = useState(0);
  const [levelGroup, setLevelGroup] = useState<AcademicLevelGroup>(defaultLevelGroup);
  const [classOrYear, setClassOrYear] = useState(defaultClassOrYear);
  const [semester, setSemester] = useState('');
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const [selectedTopicKeys, setSelectedTopicKeys] = useState<Record<string, boolean>>({});
  const [editMode, setEditMode] = useState(false);
  const [newTopicTextByUnit, setNewTopicTextByUnit] = useState<Record<string, string>>({});

  // Preparing step state
  const [confirming, setConfirming] = useState(false);
  const [savedSyllabuses, setSavedSyllabuses] = useState<CustomSyllabusSubjectView[]>([]);
  const [jobsByTopic, setJobsByTopic] = useState<Record<string, QuestionGenerationJob>>({});
  const [aiConfigured, setAiConfigured] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [prepBanner, setPrepBanner] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  const resetAll = () => {
    setStep('upload');
    setStage('uploading');
    setStageDetail('');
    setDragActive(false);
    setFileName(null);
    setMimeType(null);
    setRawText('');
    setExtractionNotes('');
    setExtractionMethod(null);
    setErrorMsg(null);
    setSubjects([]);
    setActiveSubjectIdx(0);
    setExpandedUnits({});
    setSelectedTopicKeys({});
    setEditMode(false);
    setNewTopicTextByUnit({});
    setSavedSyllabuses([]);
    setJobsByTopic({});
    setPrepBanner(null);
    setGenerating(false);
    setConfirming(false);
  };

  const handleClose = () => {
    if (generating) {
      // Allow closing cleanly — server already saved completed batches
    }
    resetAll();
    onClose();
  };

  const hydrateDrafts = (
    draftList: MultiSubjectSyllabusDraft[],
    fallbackLevel: AcademicLevelGroup | null,
    fallbackYear: string | null,
    fallbackSemester: string | null,
  ) => {
    setSubjects(draftList);
    setActiveSubjectIdx(0);
    if (fallbackLevel) setLevelGroup(fallbackLevel);
    if (fallbackYear) setClassOrYear(fallbackYear);
    if (fallbackSemester) setSemester(fallbackSemester);

    const exp: Record<string, boolean> = {};
    const sel: Record<string, boolean> = {};
    for (const s of draftList) {
      for (const u of s.units) {
        exp[u.id] = true;
        for (const t of u.topics) {
          sel[`${s.id}::${t.id}`] = true;
        }
      }
    }
    setExpandedUnits(exp);
    setSelectedTopicKeys(sel);
  };

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setStep('processing');
    setStage('uploading');
    setStageDetail(`Selected ${file.name}`);

    try {
      setStage('reading');
      const result = await extractSyllabusFromFile(file, (_pct, statusText) => {
        setStageDetail(statusText);
      });

      setSourceType(result.sourceType);
      setFileName(result.fileName);
      setMimeType(result.mimeType);
      setExtractionStatus(result.extractionStatus);
      setExtractionNotes(result.extractionNotes);

      if (result.extractionStatus === 'failed_manual_fallback' || !result.rawText.trim()) {
        setErrorMsg(
          result.errorMessage ||
            result.extractionNotes ||
            'Could not read text from this file. You can try another file or enter your syllabus manually.',
        );
        setStep('upload');
        return;
      }

      setRawText(result.rawText);
      setStage('identifying');
      setStageDetail('Analyzing headings, subjects, units, and topics...');

      const parsed = await api.parseCustomSyllabus(result.rawText, {
        useAI: true,
        fileName: result.fileName,
      });

      setStage('extracting');
      setExtractionMethod(parsed.method ?? 'rules');

      const draftList: MultiSubjectSyllabusDraft[] =
        parsed.subjects && parsed.subjects.length > 0
          ? parsed.subjects
          : parsed.units.length > 0
          ? [
              {
                id: uid('subj'),
                subject: parsed.subject || file.name.replace(/\.[^.]+$/, ''),
                academicLevelGroup: parsed.academicLevelGroup,
                classOrYear: parsed.classOrYear,
                semester: parsed.semester,
                units: parsed.units,
              },
            ]
          : [];

      if (draftList.length === 0) {
        setErrorMsg(
          parsed.notes ||
            'We read the file, but could not identify clear academic units or topics. You can enter them manually.',
        );
        setStep('upload');
        return;
      }

      setExtractionNotes(
        parsed.notes || result.extractionNotes,
      );
      hydrateDrafts(draftList, parsed.academicLevelGroup, parsed.classOrYear, parsed.semester);
      setStage('review');
      setStep('review');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not process this file. Please try another file or enter your syllabus manually.',
      );
      setStep('upload');
    }
  };

  const activeSubject = subjects[activeSubjectIdx] ?? null;

  const totalCounts = useMemo(() => {
    let unitCount = 0;
    let topicCount = 0;
    let selectedCount = 0;
    for (const s of subjects) {
      unitCount += s.units.length;
      for (const u of s.units) {
        topicCount += u.topics.length;
        for (const t of u.topics) {
          if (selectedTopicKeys[`${s.id}::${t.id}`]) selectedCount += 1;
        }
      }
    }
    return { unitCount, topicCount, selectedCount };
  }, [selectedTopicKeys, subjects]);

  const updateActiveSubject = (updater: (subj: MultiSubjectSyllabusDraft) => MultiSubjectSyllabusDraft) => {
    setSubjects((prev) => prev.map((s, idx) => (idx === activeSubjectIdx ? updater(s) : s)));
  };

  const handleRenameSubject = (value: string) => {
    updateActiveSubject((s) => ({ ...s, subject: value }));
  };

  const handleRenameUnit = (unitId: string, unitTitle: string) => {
    updateActiveSubject((s) => ({
      ...s,
      units: s.units.map((u) => (u.id === unitId ? { ...u, unitTitle } : u)),
    }));
  };

  const handleAddUnit = () => {
    if (!activeSubject) return;
    const nextNum = `Unit ${activeSubject.units.length + 1}`;
    const newId = uid('unit');
    updateActiveSubject((s) => ({
      ...s,
      units: [...s.units, { id: newId, unitNumber: nextNum, unitTitle: 'New Unit', topics: [] }],
    }));
    setExpandedUnits((prev) => ({ ...prev, [newId]: true }));
  };

  const handleRemoveUnit = (unitId: string) => {
    updateActiveSubject((s) => ({
      ...s,
      units: s.units.filter((u) => u.id !== unitId),
    }));
  };

  const handleAddTopic = (unitId: string) => {
    if (!activeSubject) return;
    const title = (newTopicTextByUnit[unitId] || '').trim();
    if (!title) return;
    const newTopicId = uid('ctopic');
    updateActiveSubject((s) => ({
      ...s,
      units: s.units.map((u) =>
        u.id === unitId
          ? { ...u, topics: [...u.topics, { id: newTopicId, title, subtopics: [], pageRef: null }] }
          : u,
      ),
    }));
    setSelectedTopicKeys((prev) => ({ ...prev, [`${activeSubject.id}::${newTopicId}`]: true }));
    setNewTopicTextByUnit((prev) => ({ ...prev, [unitId]: '' }));
  };

  const handleRenameTopic = (unitId: string, topicId: string, title: string) => {
    updateActiveSubject((s) => ({
      ...s,
      units: s.units.map((u) =>
        u.id === unitId
          ? { ...u, topics: u.topics.map((t) => (t.id === topicId ? { ...t, title } : t)) }
          : u,
      ),
    }));
  };

  const handleRemoveTopic = (unitId: string, topicId: string) => {
    updateActiveSubject((s) => ({
      ...s,
      units: s.units.map((u) =>
        u.id === unitId ? { ...u, topics: u.topics.filter((t) => t.id !== topicId) } : u,
      ),
    }));
  };

  const handleMoveTopic = (fromUnitId: string, topicId: string, toUnitId: string) => {
    if (fromUnitId === toUnitId) return;
    updateActiveSubject((s) => {
      const fromUnit = s.units.find((u) => u.id === fromUnitId);
      const topic = fromUnit?.topics.find((t) => t.id === topicId);
      if (!topic) return s;
      return {
        ...s,
        units: s.units.map((u) => {
          if (u.id === fromUnitId) {
            return { ...u, topics: u.topics.filter((t) => t.id !== topicId) };
          }
          if (u.id === toUnitId) {
            return { ...u, topics: [...u.topics, topic] };
          }
          return u;
        }),
      };
    });
  };

  const handleToggleTopic = (subjectId: string, topicId: string) => {
    const key = `${subjectId}::${topicId}`;
    setSelectedTopicKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const runBatchGenerationForSyllabuses = async (
    sylls: CustomSyllabusSubjectView[],
    questionsPerTopic = 5,
  ) => {
    setGenerating(true);
    setPrepBanner(null);
    let totalAdded = 0;
    let firstError: string | null = null;
    let aiMissing = false;

    for (const s of sylls) {
      const allTopics = s.units.flatMap((u) => u.topics);
      // Generate in small sequential batches of 2 topics so status updates feel immediate and partial progress is saved
      const topicsNeedingMore = allTopics.filter((t) => t.availableCount < (t.generationTarget || 20));
      for (let i = 0; i < topicsNeedingMore.length; i += 2) {
        const batch = topicsNeedingMore.slice(i, i + 2);
        setJobsByTopic((prev) => {
          const next = { ...prev };
          for (const t of batch) {
            next[t.id] = {
              id: next[t.id]?.id ?? `local-${t.id}`,
              studentId,
              syllabusId: s.syllabusId,
              topicId: t.id,
              topicNodeId: t.nodeId,
              topicTitle: t.title,
              status: 'preparing',
              targetCount: t.generationTarget || 20,
              generatedCount: next[t.id]?.generatedCount ?? t.availableCount,
              validCount: t.availableCount,
              attempts: (next[t.id]?.attempts ?? 0) + 1,
              lastError: null,
              updatedAt: new Date().toISOString(),
            };
          }
          return next;
        });

        try {
          const res = await api.generateCustomSyllabusQuestions(s.syllabusId, {
            studentId,
            topicIds: batch.map((t) => t.id),
            questionsPerTopic,
            targetPerTopic: 20,
          });
          totalAdded += res.addedCount;
          if (res.jobs) {
            setJobsByTopic((prev) => {
              const next = { ...prev };
              for (const j of res.jobs!) {
                next[j.topicId] = j;
                if (j.topicNodeId) next[j.topicNodeId] = j;
              }
              return next;
            });
          }
          if (res.syllabus) {
            setSavedSyllabuses((prev) =>
              prev.map((item) => (item.syllabusId === res.syllabus!.syllabusId ? res.syllabus! : item)),
            );
          }
          if (res.errors.length > 0 && !firstError) {
            firstError = res.errors[0].error;
          }
        } catch (err) {
          if (err instanceof ApiError && err.aiUnavailable) {
            aiMissing = true;
            firstError =
              'AI question generation is unavailable because no AI service key is configured. You can add practice questions manually for any topic.';
            break;
          }
          const msg = err instanceof Error ? err.message : 'Unable to generate questions for this batch.';
          if (!firstError) firstError = msg;
          setJobsByTopic((prev) => {
            const next = { ...prev };
            for (const t of batch) {
              const existingCount = t.availableCount;
              next[t.id] = {
                id: next[t.id]?.id ?? `local-${t.id}`,
                studentId,
                syllabusId: s.syllabusId,
                topicId: t.id,
                topicNodeId: t.nodeId,
                topicTitle: t.title,
                status: existingCount > 0 ? 'partially_ready' : 'failed',
                targetCount: t.generationTarget || 20,
                generatedCount: existingCount,
                validCount: existingCount,
                attempts: (next[t.id]?.attempts ?? 0) + 1,
                lastError: msg,
                updatedAt: new Date().toISOString(),
              };
            }
            return next;
          });
        }
      }
      if (aiMissing) break;
    }

    setGenerating(false);
    if (aiMissing) {
      setPrepBanner({ tone: 'warn', text: firstError! });
    } else if (totalAdded > 0 && !firstError) {
      setStage('ready');
      setPrepBanner({
        tone: 'ok',
        text: `Prepared ${totalAdded} validated practice ${totalAdded === 1 ? 'question' : 'questions'}. You can start practicing now or generate more up to 20 per topic.`,
      });
    } else if (totalAdded > 0 && firstError) {
      setStage('ready');
      setPrepBanner({
        tone: 'warn',
        text: `Saved ${totalAdded} validated questions. Some topics need another try: ${firstError}`,
      });
    } else if (firstError) {
      setPrepBanner({ tone: 'error', text: firstError });
    } else {
      setStage('ready');
      setPrepBanner({ tone: 'ok', text: 'All selected topics already have practice questions ready.' });
    }
  };

  const handleConfirmAndPrepare = async () => {
    setErrorMsg(null);
    const cleanedSubjects = subjects
      .map((s) => ({
        subject: s.subject.trim(),
        units: s.units
          .map((u): CustomSyllabusUnitDraft => ({
            ...u,
            unitNumber: u.unitNumber.trim() || 'Unit 1',
            unitTitle: u.unitTitle.trim(),
            topics: u.topics.filter(
              (t) => selectedTopicKeys[`${s.id}::${t.id}`] && t.title.trim().length >= 2,
            ),
          }))
          .filter((u) => u.topics.length > 0),
      }))
      .filter((s) => s.subject.length > 0 && s.units.length > 0);

    if (cleanedSubjects.length === 0) {
      setErrorMsg('Select at least one subject, unit, and topic before confirming.');
      return;
    }

    setConfirming(true);
    try {
      const res = await api.confirmMultiSubjectSyllabus({
        studentId,
        academicLevelGroup: levelGroup,
        classOrYear: classOrYear.trim(),
        semester: semester.trim(),
        syllabusContent: rawText,
        sourceType,
        originalFileName: fileName,
        originalMimeType: mimeType,
        extractionStatus,
        extractionNotes,
        subjects: cleanedSubjects,
      });

      setSavedSyllabuses(res.syllabuses);
      setAiConfigured(res.aiConfigured);
      setStage('preparing');
      setStep('preparing');

      if (!res.aiConfigured) {
        setPrepBanner({
          tone: 'warn',
          text: 'Your syllabus is saved! AI question generation is currently unavailable on the server, so please add practice questions manually for your topics.',
        });
        return;
      }

      // Start preparing first batch of 5 validated questions per selected topic immediately
      await runBatchGenerationForSyllabuses(res.syllabuses, 5);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save your confirmed syllabus. Please try again.',
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleGenerateMore = async (syllabusId: string, topicId?: string) => {
    const target = savedSyllabuses.find((s) => s.syllabusId === syllabusId);
    if (!target) return;
    setGenerating(true);
    setPrepBanner(null);
    const topicIds = topicId ? [topicId] : target.units.flatMap((u) => u.topics.map((t) => t.id));
    try {
      const res = await api.generateCustomSyllabusQuestions(syllabusId, {
        studentId,
        topicIds,
        questionsPerTopic: 5,
        targetPerTopic: 20,
      });
      if (res.jobs) {
        setJobsByTopic((prev) => {
          const next = { ...prev };
          for (const j of res.jobs!) {
            next[j.topicId] = j;
            if (j.topicNodeId) next[j.topicNodeId] = j;
          }
          return next;
        });
      }
      if (res.syllabus) {
        setSavedSyllabuses((prev) =>
          prev.map((item) => (item.syllabusId === res.syllabus!.syllabusId ? res.syllabus! : item)),
        );
      }
      if (res.addedCount > 0) {
        setStage('ready');
        setPrepBanner({
          tone: res.errors.length > 0 ? 'warn' : 'ok',
          text: `Added ${res.addedCount} more validated practice ${res.addedCount === 1 ? 'question' : 'questions'}.`,
        });
      } else if (res.errors.length > 0) {
        setPrepBanner({ tone: 'error', text: res.errors[0].error });
      }
    } catch (err) {
      setPrepBanner({
        tone: err instanceof ApiError && err.aiUnavailable ? 'warn' : 'error',
        text: err instanceof Error ? err.message : 'Could not generate more questions.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const totalSavedQuestions = useMemo(
    () => savedSyllabuses.reduce((sum, s) => sum + s.availableCount, 0),
    [savedSyllabuses],
  );

  const handleFinish = async () => {
    await onCompleted(savedSyllabuses, aiConfigured);
    resetAll();
    onClose();
  };

  if (!open) return null;

  const activeStageIndex = PIPELINE_STAGES.findIndex((p) => p.id === stage);

  return (
    <div
      className="escore-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-wizard-title"
    >
      <div className="escore-modal-enter relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#0D1628] shadow-2xl shadow-slate-950/50 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#081020]/70">
          <div className="min-w-0">
            <h2
              id="pdf-wizard-title"
              className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white font-[var(--font-display)]"
            >
              {step === 'review'
                ? 'Review Your Syllabus'
                : step === 'preparing'
                ? 'Preparing Practice Questions'
                : 'Upload Syllabus PDF'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {step === 'review'
                ? 'Check the detected subjects, units, and topics before preparing your questions.'
                : step === 'preparing'
                ? 'ESCORE validates every question and saves each completed batch immediately.'
                : 'Upload your school or college syllabus PDF. ESCORE will identify your topics and prepare personalized practice questions.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close syllabus wizard"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {step === 'upload' && (
                  <button
                    type="button"
                    onClick={() => {
                      resetAll();
                      onClose();
                      onSwitchToManual();
                    }}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    Enter syllabus manually instead
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 1: UPLOAD */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void processFile(file);
                }}
                className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all ${
                  dragActive
                    ? 'border-blue-500 dark:border-cyan-400 bg-blue-50/70 dark:bg-cyan-500/10'
                    : 'border-slate-300 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#081020]/60 hover:border-blue-400/70 dark:hover:border-slate-600'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-500/15 border border-indigo-200/60 dark:border-indigo-400/20 text-indigo-700 dark:text-cyan-300 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  Drop your syllabus PDF here
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Supports text-based PDFs, scanned PDFs (via OCR), multi-page and multi-subject files, DOCX, JPG, PNG, and TXT up to 15 MB.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processFile(file);
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    Choose Syllabus File
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetAll();
                      onClose();
                      onSwitchToManual();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    Type or Paste Syllabus
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#081020]/70">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">1. Structured extraction</p>
                  Detects subjects, units, topics, and subtopics while skipping headers, page numbers, and stray symbols.
                </div>
                <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#081020]/70">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">2. Review before saving</p>
                  Edit names, move topics across units, and choose exactly which topics to practice.
                </div>
                <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#081020]/70">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">3. Validated question bank</p>
                  Builds up to 20 reusable questions per topic with explanations, hints, and worked solutions.
                </div>
              </div>
            </div>
          )}

          {/* PROCESSING STAGES (no fake percentages) */}
          {step === 'processing' && (
            <div className="max-w-lg mx-auto py-6 space-y-5">
              <div className="text-center space-y-1">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400 mx-auto" aria-hidden="true" />
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  Processing your syllabus…
                </p>
                {stageDetail && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">{stageDetail}</p>
                )}
              </div>

              <ul className="space-y-2.5 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/70 dark:bg-slate-950/40">
                {PIPELINE_STAGES.slice(0, 4).map((item, idx) => {
                  const isDone = activeStageIndex > idx;
                  const isCurrent = activeStageIndex === idx;
                  return (
                    <li key={item.id} className="flex items-center gap-3 text-sm">
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : isCurrent ? (
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                      )}
                      <span
                        className={
                          isDone
                            ? 'text-slate-700 dark:text-slate-300'
                            : isCurrent
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        {item.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* STEP 2: REVIEW YOUR SYLLABUS */}
          {step === 'review' && activeSubject && (
            <div className="space-y-5">
              {/* Summary Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/60 dark:bg-indigo-950/30">
                <div className="flex items-start gap-2.5 text-sm text-indigo-950 dark:text-indigo-100">
                  <FileText className="w-4 h-4 mt-0.5 shrink-0 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
                  <div>
                    <p className="font-medium">
                      {fileName || 'Uploaded syllabus'}{' '}
                      <span className="text-xs font-normal text-indigo-700 dark:text-indigo-300">
                        · {extractionMethod === 'ai' ? 'AI structured extraction' : 'Structured text extraction'}
                      </span>
                    </p>
                    <p className="text-xs text-indigo-800/80 dark:text-indigo-200/80 mt-0.5">
                      {extractionNotes}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-medium text-indigo-900 dark:text-indigo-200 tabular-nums">
                  <span>{subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}</span>
                  <span>{totalCounts.unitCount} {totalCounts.unitCount === 1 ? 'unit' : 'units'}</span>
                  <span>{totalCounts.selectedCount}/{totalCounts.topicCount} topics selected</span>
                </div>
              </div>

              {/* Multi-subject tabs */}
              {subjects.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {subjects.map((subj, idx) => (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => setActiveSubjectIdx(idx)}
                      className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                        idx === activeSubjectIdx
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {subj.subject || `Subject ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}

              {/* Metadata Controls */}
              <div className="grid sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    value={activeSubject.subject}
                    onChange={(e) => handleRenameSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Academic Level
                  </label>
                  <select
                    value={levelGroup}
                    onChange={(e) => setLevelGroup(e.target.value as AcademicLevelGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Semester / Term
                  </label>
                  <input
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="e.g., Sem 1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Units & Topics */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Units &amp; Topics
                  </h3>
                  <button
                    type="button"
                    onClick={handleAddUnit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add Unit
                  </button>
                </div>

                {activeSubject.units.map((unit) => {
                  const isOpen = expandedUnits[unit.id] ?? true;
                  return (
                    <div
                      key={unit.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedUnits((prev) => ({ ...prev, [unit.id]: !isOpen }))
                            }
                            aria-label={isOpen ? 'Collapse unit' : 'Expand unit'}
                            className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                            )}
                          </button>
                          <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                            {unit.unitNumber}:
                          </span>
                          {editMode ? (
                            <input
                              type="text"
                              value={unit.unitTitle}
                              onChange={(e) => handleRenameUnit(unit.id, e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white"
                            />
                          ) : (
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {unit.unitTitle || 'General Topics'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {unit.topics.length} {unit.topics.length === 1 ? 'topic' : 'topics'}
                          </span>
                          {editMode && activeSubject.units.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveUnit(unit.id)}
                              aria-label="Remove unit"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="p-3 space-y-2">
                          {unit.topics.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 px-2 py-1">
                              No topics in this unit yet. Add one below.
                            </p>
                          ) : (
                            unit.topics.map((topic) => {
                              const key = `${activeSubject.id}::${topic.id}`;
                              const checked = Boolean(selectedTopicKeys[key]);
                              return (
                                <div
                                  key={topic.id}
                                  className="flex flex-wrap items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTopic(activeSubject.id, topic.id)}
                                    aria-pressed={checked}
                                    aria-label={`Include ${topic.title}`}
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                                      checked
                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                                  </button>

                                  <div className="flex-1 min-w-[160px]">
                                    {editMode ? (
                                      <input
                                        type="text"
                                        value={topic.title}
                                        onChange={(e) =>
                                          handleRenameTopic(unit.id, topic.id, e.target.value)
                                        }
                                        className="w-full px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                                      />
                                    ) : (
                                      <p className="text-sm text-slate-800 dark:text-slate-100">
                                        {topic.title}
                                      </p>
                                    )}
                                    {topic.subtopics && topic.subtopics.length > 0 && !editMode && (
                                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        Subtopics: {topic.subtopics.join(', ')}
                                      </p>
                                    )}
                                  </div>

                                  {topic.pageRef && (
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                      p. {topic.pageRef}
                                    </span>
                                  )}

                                  {editMode && activeSubject.units.length > 1 && (
                                    <select
                                      value={unit.id}
                                      aria-label="Move topic to another unit"
                                      onChange={(e) =>
                                        handleMoveTopic(unit.id, topic.id, e.target.value)
                                      }
                                      className="text-xs px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                                    >
                                      {activeSubject.units.map((uOption) => (
                                        <option key={uOption.id} value={uOption.id}>
                                          Move to {uOption.unitNumber}
                                        </option>
                                      ))}
                                    </select>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTopic(unit.id, topic.id)}
                                    aria-label={`Remove ${topic.title}`}
                                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              );
                            })
                          )}

                          {/* Add missing topic */}
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={newTopicTextByUnit[unit.id] ?? ''}
                              onChange={(e) =>
                                setNewTopicTextByUnit((prev) => ({
                                  ...prev,
                                  [unit.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddTopic(unit.id);
                                }
                              }}
                              placeholder="Add a missing topic…"
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddTopic(unit.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              Add
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: PREPARE QUESTIONS */}
          {step === 'preparing' && (
            <div className="space-y-4">
              {prepBanner && (
                <div
                  className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-sm ${
                    prepBanner.tone === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : prepBanner.tone === 'warn'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200'
                  }`}
                >
                  {prepBanner.tone === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{prepBanner.text}</span>
                </div>
              )}

              {savedSyllabuses.map((s) => (
                <div
                  key={s.syllabusId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {s.subject}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {s.availableCount} questions saved
                      </span>
                    </div>
                    {aiConfigured && (
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => void handleGenerateMore(s.syllabusId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} aria-hidden="true" />
                        Generate More Questions
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {s.units.flatMap((u) =>
                      u.topics.map((t) => {
                        const job = jobsByTopic[t.id] ?? jobsByTopic[t.nodeId];
                        const status: TopicGenerationStatus =
                          job?.status ??
                          t.generationStatus ??
                          (t.availableCount >= 20
                            ? 'ready'
                            : t.availableCount > 0
                            ? 'partially_ready'
                            : 'not_generated');
                        const count = Math.max(t.availableCount, job?.validCount ?? 0);
                        const target = job?.targetCount ?? t.generationTarget ?? 20;
                        return (
                          <div
                            key={t.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                                {t.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {u.unitLabel}
                                {job?.lastError && status === 'failed' ? ` · ${job.lastError}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                                {count} / {target}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${statusBadgeTone(
                                  status,
                                )}`}
                              >
                                {status === 'preparing' && (
                                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                )}
                                {statusLabel(status)}
                              </span>
                              {aiConfigured && count < target && status !== 'preparing' && (
                                <button
                                  type="button"
                                  disabled={generating}
                                  onClick={() => void handleGenerateMore(s.syllabusId, t.id)}
                                  className="text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline disabled:opacity-50 cursor-pointer"
                                >
                                  {status === 'failed' ? 'Retry' : '+ More'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }),
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#081020]/70">
          {step === 'upload' && (
            <div className="flex items-center justify-end w-full">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {step === 'processing' && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Please wait while ESCORE reads your syllabus structure.
            </p>
          )}

          {step === 'review' && (
            <>
              <button
                type="button"
                onClick={() => setEditMode((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" aria-hidden="true" />
                {editMode ? 'Done Editing' : 'Edit Syllabus'}
              </button>
              <button
                type="button"
                disabled={confirming || totalCounts.selectedCount === 0}
                onClick={() => void handleConfirmAndPrepare()}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {confirming ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                Confirm &amp; Prepare Questions
              </button>
            </>
          )}

          {step === 'preparing' && (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {generating
                  ? 'Saving each verified batch automatically…'
                  : `${totalSavedQuestions} valid ${totalSavedQuestions === 1 ? 'question' : 'questions'} ready to practice.`}
              </p>
              <button
                type="button"
                onClick={() => void handleFinish()}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                {totalSavedQuestions > 0 ? 'Start Practicing' : 'View My Syllabuses'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
