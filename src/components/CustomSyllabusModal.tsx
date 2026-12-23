import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AcademicLevelGroup,
  CustomSyllabusSubjectView,
  SyllabusSourceType,
} from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { extractSyllabusFromFile } from '../lib/documentExtractor.ts';

interface TopicDraftItem {
  id: string;
  title: string;
  subtopics: string[];
}

interface UnitDraftItem {
  id: string;
  unitNumber: string;
  unitTitle: string;
  topics: TopicDraftItem[];
}

interface CustomSyllabusModalProps {
  open: boolean;
  studentId: string;
  defaultLevelGroup: AcademicLevelGroup;
  defaultClassOrYear?: string;
  initialSyllabus?: CustomSyllabusSubjectView | null;
  onClose: () => void;
  onSaved: (syllabus: CustomSyllabusSubjectView, aiConfigured: boolean) => void;
}

type SetupTab = 'upload' | 'paste' | 'manual';

const LEVEL_OPTIONS: Array<{ id: AcademicLevelGroup; label: string; hint: string }> = [
  { id: 'preschool', label: 'Preschool', hint: 'Early learners & foundations' },
  { id: 'classes_1_5', label: 'Primary (Classes 1–5)', hint: 'Elementary school' },
  { id: 'classes_6_10', label: 'Secondary (Classes 6–10)', hint: 'Middle & high school' },
  { id: 'intermediate', label: 'Intermediate (11–12)', hint: 'Higher secondary' },
  { id: 'btech', label: 'B.Tech', hint: 'Undergraduate engineering' },
];

const EXAMPLE_SYLLABUS = `Subject: Engineering Mathematics
Academic level: B.Tech
Year: 1st Year
Semester: 1

Unit 1: Differential Calculus
- Differentiation
- Chain Rule
- Rolle's Theorem
- Lagrange Mean Value Theorem
- Cauchy Mean Value Theorem

Unit 2: Integral Calculus
- Integration by Substitution
- Integration by Parts
- Definite Integrals`;

function makeTempId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyUnit(index = 1): UnitDraftItem {
  return {
    id: makeTempId('unit'),
    unitNumber: String(index),
    unitTitle: '',
    topics: [],
  };
}

function syllabusToDraftUnits(s: CustomSyllabusSubjectView): UnitDraftItem[] {
  return s.units.map((u) => ({
    id: u.id,
    unitNumber: u.unitNumber || '1',
    unitTitle: u.unitTitle || '',
    topics: u.topics.map((t) => ({
      id: t.id,
      title: t.title,
      subtopics: t.subtopics ?? [],
    })),
  }));
}

export function CustomSyllabusModal({
  open,
  studentId,
  defaultLevelGroup,
  defaultClassOrYear = '',
  initialSyllabus = null,
  onClose,
  onSaved,
}: CustomSyllabusModalProps) {
  const isEditing = Boolean(initialSyllabus);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<SetupTab>('paste');
  const [academicLevelGroup, setAcademicLevelGroup] = useState<AcademicLevelGroup>(defaultLevelGroup);
  const [classOrYear, setClassOrYear] = useState(defaultClassOrYear);
  const [semester, setSemester] = useState('');
  const [subject, setSubject] = useState('');
  const [syllabusContent, setSyllabusContent] = useState('');
  const [units, setUnits] = useState<UnitDraftItem[]>([createEmptyUnit(1)]);
  const [newTopicInputs, setNewTopicInputs] = useState<Record<string, string>>({});
  const [batchAddUnitId, setBatchAddUnitId] = useState<string | null>(null);
  const [batchAddText, setBatchAddText] = useState('');

  // Upload & extraction state
  const [sourceType, setSourceType] = useState<SyllabusSourceType>('manual');
  const [originalFileName, setOriginalFileName] = useState<string | null>(null);
  const [originalMimeType, setOriginalMimeType] = useState<string | null>(null);
  const [extractionStatus, setExtractionStatus] = useState<'extracted' | 'partial_ocr' | 'failed_manual_fallback'>('extracted');
  const [extractionNotes, setExtractionNotes] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [extractStage, setExtractStage] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Parse & save state
  const [parsing, setParsing] = useState(false);
  const [parseMessage, setParseMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setUploadError(null);
    setParseMessage(null);
    setBatchAddUnitId(null);
    setBatchAddText('');
    setNewTopicInputs({});

    if (initialSyllabus) {
      setTab('manual');
      setAcademicLevelGroup(initialSyllabus.academicLevelGroup);
      setClassOrYear(initialSyllabus.classOrYear || '');
      setSemester(initialSyllabus.semester || '');
      setSubject(initialSyllabus.subject);
      setSyllabusContent(initialSyllabus.syllabusContent || '');
      setUnits(
        initialSyllabus.units.length > 0
          ? syllabusToDraftUnits(initialSyllabus)
          : [createEmptyUnit(1)],
      );
      setSourceType(initialSyllabus.sourceType || 'manual');
      setOriginalFileName(initialSyllabus.originalFileName ?? null);
      setOriginalMimeType(null);
      setExtractionStatus('extracted');
      setExtractionNotes('');
      setPreviewUrl(null);
    } else {
      setTab('paste');
      setAcademicLevelGroup(defaultLevelGroup);
      setClassOrYear(defaultClassOrYear);
      setSemester('');
      setSubject('');
      setSyllabusContent('');
      setUnits([createEmptyUnit(1)]);
      setSourceType('text');
      setOriginalFileName(null);
      setOriginalMimeType(null);
      setExtractionStatus('extracted');
      setExtractionNotes('');
      setPreviewUrl(null);
    }
  }, [open, initialSyllabus, defaultLevelGroup, defaultClassOrYear]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const totalTopicCount = useMemo(
    () => units.reduce((sum, u) => sum + u.topics.filter((t) => t.title.trim()).length, 0),
    [units],
  );

  const showSemesterField = academicLevelGroup === 'btech' || academicLevelGroup === 'intermediate' || semester.trim().length > 0;

  if (!open) return null;

  const handleOrganizeText = async (textToParse: string, fromUpload = false) => {
    const trimmed = textToParse.trim();
    if (!trimmed) {
      setParseMessage({
        tone: 'warn',
        text: 'Paste or upload your syllabus text first, or add units and topics manually below.',
      });
      return;
    }
    setParsing(true);
    setParseMessage(null);
    setFormError(null);
    try {
      const result = await api.parseCustomSyllabus(trimmed);
      if (!result.extracted || result.units.length === 0) {
        setParseMessage({
          tone: 'warn',
          text:
            result.notes ||
            'We could not identify clear units and topics from this text. Please review the text or add them manually below.',
        });
        return;
      }

      if (result.subject && (!subject.trim() || fromUpload)) {
        setSubject(result.subject);
      }
      if (result.academicLevelGroup) {
        setAcademicLevelGroup(result.academicLevelGroup);
      }
      if (result.classOrYear && (!classOrYear.trim() || fromUpload)) {
        setClassOrYear(result.classOrYear);
      }
      if (result.semester && (!semester.trim() || fromUpload)) {
        setSemester(result.semester);
      }

      setUnits(
        result.units.map((u, idx) => ({
          id: u.id || makeTempId(`unit-${idx + 1}`),
          unitNumber: u.unitNumber || String(idx + 1),
          unitTitle: u.unitTitle || '',
          topics: u.topics.map((t) => ({
            id: t.id || makeTempId('topic'),
            title: t.title,
            subtopics: t.subtopics ?? [],
          })),
        })),
      );

      const extractedTopicTotal = result.units.reduce((acc, u) => acc + u.topics.length, 0);
      setParseMessage({
        tone: 'ok',
        text: `Preview ready: ${result.units.length} ${result.units.length === 1 ? 'unit' : 'units'} and ${extractedTopicTotal} ${extractedTopicTotal === 1 ? 'topic' : 'topics'}. Please review and fix anything before saving.${result.duplicateCount > 0 ? ` (${result.duplicateCount} duplicate removed)` : ''}`,
      });
    } catch (err) {
      setParseMessage({
        tone: 'warn',
        text:
          err instanceof Error
            ? err.message
            : 'Could not organize the syllabus text automatically. Please add units and topics manually below.',
      });
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    setParseMessage(null);
    setFormError(null);
    setExtracting(true);
    setExtractProgress(5);
    setExtractStage('Checking file...');

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    try {
      const result = await extractSyllabusFromFile(file, (percent, stage) => {
        setExtractProgress(percent);
        setExtractStage(stage);
      });

      setSourceType(result.sourceType);
      setOriginalFileName(result.fileName);
      setOriginalMimeType(result.mimeType);
      setExtractionStatus(result.extractionStatus);
      setExtractionNotes(result.extractionNotes || '');
      if (result.previewUrl) {
        setPreviewUrl(result.previewUrl);
      }

      if (result.extractionStatus === 'failed_manual_fallback' || !result.rawText.trim()) {
        setUploadError(
          result.errorMessage ||
            result.extractionNotes ||
            'Could not read text from this file. Please try another file or enter your syllabus manually.',
        );
        return;
      }

      setSyllabusContent(result.rawText);
      await handleOrganizeText(result.rawText, true);
    } catch (err) {
      setExtractionStatus('failed_manual_fallback');
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not extract text from this file. Please paste or type your syllabus manually.',
      );
    } finally {
      setExtracting(false);
      setExtractProgress(0);
      setExtractStage('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddUnit = () => {
    setUnits((prev) => [...prev, createEmptyUnit(prev.length + 1)]);
  };

  const handleUpdateUnit = (unitId: string, patch: Partial<Pick<UnitDraftItem, 'unitNumber' | 'unitTitle'>>) => {
    setUnits((prev) => prev.map((u) => (u.id === unitId ? { ...u, ...patch } : u)));
  };

  const handleMoveUnit = (index: number, direction: -1 | 1) => {
    setUnits((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const handleDeleteUnit = (unitId: string) => {
    setUnits((prev) => (prev.length <= 1 ? [createEmptyUnit(1)] : prev.filter((u) => u.id !== unitId)));
  };

  const handleAddTopic = (unitId: string) => {
    const raw = (newTopicInputs[unitId] || '').trim();
    if (!raw) return;
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              topics: [...u.topics, { id: makeTempId('topic'), title: raw, subtopics: [] }],
            }
          : u,
      ),
    );
    setNewTopicInputs((prev) => ({ ...prev, [unitId]: '' }));
  };

  const handleBatchAddTopics = (unitId: string) => {
    const lines = batchAddText
      .split(/[\n,;]+/)
      .map((l) => l.replace(/^[-*•\u2022]\s*/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setBatchAddUnitId(null);
      return;
    }
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              topics: [
                ...u.topics,
                ...lines.map((title) => ({ id: makeTempId('topic'), title, subtopics: [] })),
              ],
            }
          : u,
      ),
    );
    setBatchAddText('');
    setBatchAddUnitId(null);
  };

  const handleUpdateTopic = (unitId: string, topicId: string, title: string) => {
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? { ...u, topics: u.topics.map((t) => (t.id === topicId ? { ...t, title } : t)) }
          : u,
      ),
    );
  };

  const handleMoveTopic = (unitId: string, topicIndex: number, direction: -1 | 1) => {
    setUnits((prev) =>
      prev.map((u) => {
        if (u.id !== unitId) return u;
        const nextIndex = topicIndex + direction;
        if (nextIndex < 0 || nextIndex >= u.topics.length) return u;
        const copy = [...u.topics];
        const [moved] = copy.splice(topicIndex, 1);
        copy.splice(nextIndex, 0, moved);
        return { ...u, topics: copy };
      }),
    );
  };

  const handleDeleteTopic = (unitId: string, topicId: string) => {
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, topics: u.topics.filter((t) => t.id !== topicId) } : u,
      ),
    );
  };

  const handleSubmit = async () => {
    setFormError(null);
    const trimmedSubject = subject.trim();
    if (!trimmedSubject) {
      setFormError('Please enter your subject name.');
      return;
    }

    const cleanedUnits = units
      .map((u, idx) => ({
        id: isEditing || u.id.startsWith('unit-') ? u.id : undefined,
        unitNumber: u.unitNumber.trim() || String(idx + 1),
        unitTitle: u.unitTitle.trim(),
        topics: u.topics
          .map((t) => ({
            id: isEditing ? t.id : undefined,
            title: t.title.trim(),
            subtopics: t.subtopics ?? [],
          }))
          .filter((t) => t.title.length > 0),
      }))
      .filter((u) => u.topics.length > 0);

    if (cleanedUnits.length === 0) {
      setFormError('Please add at least one unit with at least one topic.');
      return;
    }

    setSaving(true);
    try {
      const payload = isEditing && initialSyllabus
        ? await api.updateCustomSyllabus(initialSyllabus.syllabusId, {
            studentId,
            subject: trimmedSubject,
            academicLevelGroup,
            classOrYear: classOrYear.trim(),
            semester: semester.trim(),
            syllabusContent: syllabusContent.trim(),
            units: cleanedUnits,
          })
        : await api.saveCustomSyllabus({
            studentId,
            subject: trimmedSubject,
            academicLevelGroup,
            classOrYear: classOrYear.trim(),
            semester: semester.trim(),
            syllabusContent: syllabusContent.trim(),
            sourceType: tab === 'upload' ? sourceType : tab === 'paste' ? 'text' : 'manual',
            originalFileName,
            originalMimeType,
            extractionStatus,
            extractionNotes,
            units: cleanedUnits,
          });
      onSaved(payload.syllabus, payload.aiConfigured);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save your syllabus. Please try again.',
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
      aria-labelledby="custom-syllabus-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="space-y-0.5">
            <h2
              id="custom-syllabus-modal-title"
              className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white font-[var(--font-display)]"
            >
              {isEditing ? `Edit ${initialSyllabus?.subject}` : 'Add My Subject & Syllabus'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Update your units, topics, or syllabus details. Your existing questions stay linked.'
                : 'Upload, paste, or type your syllabus to practice exactly what you are studying.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close syllabus setup"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* Source Switcher (create mode only) */}
          {!isEditing && (
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
              {(
                [
                  { id: 'paste', label: 'Paste Syllabus', icon: ClipboardPaste },
                  { id: 'upload', label: 'Upload File', icon: FileUp },
                  { id: 'manual', label: 'Enter Manually', icon: Edit3 },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTab(id);
                      setUploadError(null);
                      if (id === 'manual') setSourceType('manual');
                      if (id === 'paste') setSourceType('text');
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Upload Tab Content */}
          {!isEditing && tab === 'upload' && (
            <div className="space-y-4">
              <div
                onClick={() => !extracting && fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!extracting) void handleFileChange(e.dataTransfer.files?.[0] ?? null);
                }}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-2xl p-6 text-center bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer transition-colors space-y-2.5"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.docx"
                  onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                {extracting ? (
                  <div className="space-y-2 py-2">
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400 mx-auto" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {extractStage || 'Reading your syllabus file...'}
                    </p>
                    <div className="max-w-xs mx-auto h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${Math.max(8, extractProgress)}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                      <Upload className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Click to upload or drag and drop your syllabus
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Supports PDF, Image (JPG, PNG), TXT, and DOCX (up to 15 MB)
                    </p>
                  </>
                )}
              </div>

              {uploadError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm text-rose-900 dark:text-rose-200">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">File could not be processed cleanly</p>
                      <p className="text-xs sm:text-sm mt-0.5">{uploadError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('manual');
                      setSourceType('manual');
                    }}
                    className="shrink-0 px-3.5 py-2 min-h-[38px] rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-xs font-semibold text-rose-900 dark:text-rose-200 hover:bg-rose-50 cursor-pointer whitespace-nowrap"
                  >
                    Enter Manually
                  </button>
                </div>
              )}

              {originalFileName && !uploadError && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-start gap-3">
                  <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-xs sm:text-sm">
                    <p className="font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                      {originalFileName}
                    </p>
                    <p className="text-emerald-900/80 dark:text-emerald-200/80">
                      {extractionNotes || 'Text extracted. Review the preview and units below before saving.'}
                    </p>
                  </div>
                </div>
              )}

              {previewUrl && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 max-w-sm">
                  <img
                    src={previewUrl}
                    alt="Uploaded syllabus preview"
                    className="w-full max-h-48 object-contain rounded-lg"
                  />
                </div>
              )}
            </div>
          )}

          {/* Guided Details Grid */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. Subject &amp; Academic Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label
                  htmlFor="cs-subject"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Subject name *
                </label>
                <input
                  id="cs-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Engineering Mathematics"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label
                  htmlFor="cs-level"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Academic level *
                </label>
                <select
                  id="cs-level"
                  value={academicLevelGroup}
                  onChange={(e) => setAcademicLevelGroup(e.target.value as AcademicLevelGroup)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cs-class-year"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Class or year
                </label>
                <input
                  id="cs-class-year"
                  type="text"
                  value={classOrYear}
                  onChange={(e) => setClassOrYear(e.target.value)}
                  placeholder={academicLevelGroup === 'btech' ? 'e.g., 1st Year' : 'e.g., Class 10'}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {showSemesterField && (
                <div>
                  <label
                    htmlFor="cs-semester"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Semester (optional)
                  </label>
                  <input
                    id="cs-semester"
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="e.g., 1"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Syllabus Text / Preview Area */}
          {(tab === 'paste' || (tab === 'upload' && syllabusContent.trim().length > 0) || isEditing) && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="cs-content"
                  className="text-sm font-semibold text-slate-900 dark:text-white"
                >
                  {tab === 'upload' ? 'Extracted Syllabus Preview' : 'Syllabus Content'}
                </label>
                <div className="flex items-center gap-2">
                  {!isEditing && tab === 'paste' && !syllabusContent.trim() && (
                    <button
                      type="button"
                      onClick={() => setSyllabusContent(EXAMPLE_SYLLABUS)}
                      className="text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      Insert format example
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleOrganizeText(syllabusContent, false)}
                    disabled={parsing || !syllabusContent.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {parsing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    Organize into Units &amp; Topics
                  </button>
                </div>
              </div>
              <textarea
                id="cs-content"
                rows={6}
                value={syllabusContent}
                onChange={(e) => setSyllabusContent(e.target.value)}
                placeholder={
                  'Paste your syllabus here, for example:\n\nUnit 1: Differential Calculus\n- Differentiation\n- Chain Rule\n- Rolle\'s Theorem'
                }
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          {parseMessage && (
            <div
              className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm ${
                parseMessage.tone === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              {parseMessage.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              )}
              <span>{parseMessage.text}</span>
            </div>
          )}

          {/* Unit & Topic Structured Editor */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  2. Units &amp; Topics ({units.length} {units.length === 1 ? 'unit' : 'units'}, {totalTopicCount}{' '}
                  {totalTopicCount === 1 ? 'topic' : 'topics'})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add, edit, reorder, or remove units and topics before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddUnit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Unit
              </button>
            </div>

            <div className="space-y-4">
              {units.map((unit, uIdx) => (
                <div
                  key={unit.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  {/* Unit header row */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="sr-only" htmlFor={`unit-num-${unit.id}`}>
                        Unit number
                      </label>
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Unit</span>
                      <input
                        id={`unit-num-${unit.id}`}
                        type="text"
                        value={unit.unitNumber}
                        onChange={(e) => handleUpdateUnit(unit.id, { unitNumber: e.target.value })}
                        className="w-16 px-2.5 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <input
                      type="text"
                      value={unit.unitTitle}
                      onChange={(e) => handleUpdateUnit(unit.id, { unitTitle: e.target.value })}
                      placeholder="Unit name (e.g., Differential Calculus)"
                      aria-label={`Unit ${unit.unitNumber} title`}
                      className="flex-1 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveUnit(uIdx, -1)}
                        disabled={uIdx === 0}
                        aria-label="Move unit up"
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveUnit(uIdx, 1)}
                        disabled={uIdx === units.length - 1}
                        aria-label="Move unit down"
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUnit(unit.id)}
                        aria-label="Delete unit"
                        className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Topic list */}
                  <div className="space-y-2 pl-0 sm:pl-2">
                    {unit.topics.length === 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic py-1">
                        No topics in this unit yet. Add one below.
                      </p>
                    )}
                    {unit.topics.map((topic, tIdx) => (
                      <div key={topic.id} className="flex items-center gap-2">
                        <span className="text-xs text-slate-400 dark:text-slate-500 w-5 text-right tabular-nums shrink-0">
                          {tIdx + 1}.
                        </span>
                        <input
                          type="text"
                          value={topic.title}
                          onChange={(e) => handleUpdateTopic(unit.id, topic.id, e.target.value)}
                          placeholder="Topic name"
                          aria-label={`Topic ${tIdx + 1}`}
                          className="flex-1 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleMoveTopic(unit.id, tIdx, -1)}
                          disabled={tIdx === 0}
                          aria-label="Move topic up"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveTopic(unit.id, tIdx, 1)}
                          disabled={tIdx === unit.topics.length - 1}
                          aria-label="Move topic down"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(unit.id, topic.id)}
                          aria-label="Delete topic"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Topic controls */}
                  <div className="pt-1 pl-0 sm:pl-7 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newTopicInputs[unit.id] || ''}
                        onChange={(e) =>
                          setNewTopicInputs((prev) => ({ ...prev, [unit.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTopic(unit.id);
                          }
                        }}
                        placeholder="Add topic (press Enter)..."
                        className="flex-1 min-w-[180px] px-3 py-2 min-h-[38px] rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddTopic(unit.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add Topic
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBatchAddUnitId((prev) => (prev === unit.id ? null : unit.id));
                          setBatchAddText('');
                        }}
                        className="text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline px-1 cursor-pointer whitespace-nowrap"
                      >
                        Add multiple
                      </button>
                    </div>

                    {batchAddUnitId === unit.id && (
                      <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                        <textarea
                          rows={3}
                          value={batchAddText}
                          onChange={(e) => setBatchAddText(e.target.value)}
                          placeholder="Paste one topic per line or separated by commas..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setBatchAddUnitId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBatchAddTopics(unit.id)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                          >
                            Add Topics
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-sm text-rose-900 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {isEditing ? 'Save Changes' : 'Save Subject & Syllabus'}
          </button>
        </div>
      </div>
    </div>
  );
}
