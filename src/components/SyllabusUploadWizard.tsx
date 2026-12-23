import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  PrerequisiteLink,
  Student,
  SyllabusSourceType,
  SyllabusTopicNode,
} from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { extractSyllabusFromFile } from '../lib/documentExtractor.ts';
import { t, type AppLanguage } from '../lib/i18n.ts';

interface SyllabusUploadWizardProps {
  student: Student;
  lang: AppLanguage;
  bilingual: boolean;
  initialInputTab?: 'file' | 'paste' | 'manual';
  onCancel: () => void;
  onConfirmed: (mapId: string) => Promise<void>;
}

type WizardStep = 'input' | 'review' | 'confirm';
type InputTab = 'file' | 'paste' | 'manual';

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function SyllabusUploadWizard({
  student,
  lang,
  bilingual,
  initialInputTab = 'file',
  onCancel,
  onConfirmed,
}: SyllabusUploadWizardProps) {
  const [step, setStep] = useState<WizardStep>('input');
  const [inputTab, setInputTab] = useState<InputTab>(initialInputTab);

  const [subject, setSubject] = useState(student.subjects[0] ?? 'Mathematics');
  const [customSubject, setCustomSubject] = useState('');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(student.upcomingExamDate ?? '');

  // Source metadata
  const [sourceType, setSourceType] = useState<SyllabusSourceType>('text');
  const [originalFileName, setOriginalFileName] = useState<string | null>(null);
  const [originalMimeType, setOriginalMimeType] = useState<string | null>(null);
  const [originalRawText, setOriginalRawText] = useState('');
  const [extractionStatus, setExtractionStatus] = useState<'extracted' | 'partial_ocr' | 'failed_manual_fallback'>('extracted');
  const [extractionNotes, setExtractionNotes] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Progress / Errors
  const [dragActive, setDragActive] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Review state
  const [topics, setTopics] = useState<SyllabusTopicNode[]>([]);
  const [links, setLinks] = useState<PrerequisiteLink[]>([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [showOriginalText, setShowOriginalText] = useState(false);

  // Add manual prerequisite form inside review
  const [newLinkFrom, setNewLinkFrom] = useState('');
  const [newLinkExternal, setNewLinkExternal] = useState(false);
  const [newLinkTo, setNewLinkTo] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const effectiveSubject = (subject === '__custom__' ? customSubject.trim() : subject) || 'General Studies';

  const handleFileSelected = async (file: File) => {
    setInputError(null);
    setExtracting(true);
    setProgressPct(5);
    setProgressStage('Validating file…');

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    const res = await extractSyllabusFromFile(file, (pct, stage) => {
      setProgressPct(pct);
      setProgressStage(stage);
    });

    setExtracting(false);
    setSourceType(res.sourceType);
    setOriginalFileName(res.fileName);
    setOriginalMimeType(res.mimeType);
    setExtractionStatus(res.extractionStatus);
    setExtractionNotes(res.extractionNotes);
    if (res.previewUrl) setPreviewUrl(res.previewUrl);

    if (!title.trim()) {
      const cleanedName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanedName) setTitle(cleanedName);
    }

    if (res.extractionStatus === 'failed_manual_fallback') {
      setOriginalRawText('');
      setInputError(
        res.errorMessage ||
          'We could not read text from this file. You can paste the syllabus text or enter chapters manually.',
      );
      return;
    }

    setOriginalRawText(res.rawText);
    await runParseAndAdvance(res.rawText, res.extractionStatus, res.extractionNotes);
  };

  const runParseAndAdvance = async (
    raw: string,
    status: 'extracted' | 'partial_ocr' | 'failed_manual_fallback' = 'extracted',
    notes = '',
  ) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setInputError('Please paste or type at least one unit, chapter, or topic before continuing.');
      return;
    }
    setInputError(null);
    setParsing(true);
    try {
      const parsed = await api.parseSyllabusMap({
        rawText: trimmed,
        subject: effectiveSubject,
        examDate: examDate || null,
      });
      setOriginalRawText(raw);
      setExtractionStatus(status);
      setExtractionNotes(notes || `Parsed ${parsed.topics.length} topic(s) from your text.`);
      setTopics(parsed.topics);
      setLinks(parsed.suggestedLinks);
      setDuplicateCount(parsed.duplicateCount);
      if (!title.trim()) {
        setTitle(`${effectiveSubject} Syllabus`);
      }
      if (parsed.topics[0]) {
        setNewLinkTo(parsed.topics[0].id);
      }
      setStep('review');
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Unable to parse syllabus text.');
    } finally {
      setParsing(false);
    }
  };

  const startManualReview = () => {
    setInputError(null);
    setSourceType('manual');
    setOriginalFileName(null);
    setOriginalMimeType(null);
    setExtractionStatus('extracted');
    setExtractionNotes('Manually entered by student.');
    setDuplicateCount(0);
    if (!title.trim()) {
      setTitle(`${effectiveSubject} Syllabus`);
    }
    const starter: SyllabusTopicNode[] = [
      {
        id: makeClientId('sn'),
        unit: 'Unit 1',
        chapterTitle: '',
        topicTitle: '',
        subtopics: [],
        order: 1,
        examDate: examDate || null,
        flaggedForReview: false,
        reviewReason: null,
        mappedTopicId: null,
        hasContent: false,
      },
    ];
    setTopics(starter);
    setLinks([]);
    setNewLinkTo(starter[0].id);
    setStep('review');
  };

  const updateTopic = (id: string, patch: Partial<SyllabusTopicNode>) => {
    setTopics((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...patch };
        if (patch.topicTitle !== undefined && patch.topicTitle.trim().length >= 4 && item.flaggedForReview) {
          updated.flaggedForReview = false;
          updated.reviewReason = null;
        }
        return updated;
      }),
    );
  };

  const moveTopic = (index: number, direction: -1 | 1) => {
    setTopics((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((node, idx) => ({ ...node, order: idx + 1 }));
    });
  };

  const removeTopic = (id: string) => {
    setTopics((prev) => prev.filter((item) => item.id !== id).map((item, idx) => ({ ...item, order: idx + 1 })));
    setLinks((prev) => prev.filter((l) => l.fromId !== id && l.toId !== id));
  };

  const addTopic = () => {
    const lastUnit = topics[topics.length - 1]?.unit ?? 'Unit 1';
    const next: SyllabusTopicNode = {
      id: makeClientId('sn'),
      unit: lastUnit,
      chapterTitle: '',
      topicTitle: '',
      subtopics: [],
      order: topics.length + 1,
      examDate: examDate || null,
      flaggedForReview: false,
      reviewReason: null,
      mappedTopicId: null,
      hasContent: false,
    };
    setTopics((prev) => [...prev, next]);
  };

  const removeDuplicatesNow = () => {
    const seen = new Set<string>();
    let removed = 0;
    const deduped: SyllabusTopicNode[] = [];
    for (const node of topics) {
      const key = node.topicTitle.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!key || seen.has(key)) {
        if (key) removed += 1;
        continue;
      }
      seen.add(key);
      deduped.push({ ...node, order: deduped.length + 1 });
    }
    setTopics(deduped);
    setDuplicateCount((prev) => prev + removed);
  };

  const updateLinkStatus = (linkId: string, status: PrerequisiteLink['status']) => {
    setLinks((prev) => prev.map((l) => (l.id === linkId ? { ...l, status } : l)));
  };

  const removeLink = (linkId: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== linkId));
  };

  const addCustomLink = () => {
    const toNode = topics.find((tNode) => tNode.id === newLinkTo);
    if (!toNode || !newLinkFrom.trim()) return;
    if (newLinkExternal) {
      setLinks((prev) => [
        ...prev,
        {
          id: makeClientId('plink'),
          fromId: `ext:${newLinkFrom.trim().toLowerCase().replace(/\W+/g, '-')}`,
          toId: toNode.id,
          fromLabel: newLinkFrom.trim(),
          toLabel: toNode.topicTitle || 'Selected topic',
          isExternalSupporting: true,
          status: 'confirmed',
          reason: 'Added by student as an optional supporting prerequisite outside the uploaded syllabus.',
        },
      ]);
      setNewLinkFrom('');
      return;
    }
    const fromNode = topics.find((tNode) => tNode.id === newLinkFrom);
    if (!fromNode || fromNode.id === toNode.id) return;
    setLinks((prev) => [
      ...prev,
      {
        id: makeClientId('plink'),
        fromId: fromNode.id,
        toId: toNode.id,
        fromLabel: fromNode.topicTitle || 'Topic',
        toLabel: toNode.topicTitle || 'Topic',
        isExternalSupporting: false,
        status: 'confirmed',
        reason: 'Confirmed by student.',
      },
    ]);
    setNewLinkFrom('');
  };

  const validTopics = topics
    .filter((node) => node.topicTitle.trim().length > 0)
    .map((node, idx) => ({
      ...node,
      topicTitle: node.topicTitle.trim(),
      chapterTitle: (node.chapterTitle || node.topicTitle).trim(),
      unit: node.unit.trim() || 'Unit 1',
      order: idx + 1,
    }));

  const flaggedCount = validTopics.filter((n) => n.flaggedForReview).length;
  const confirmedLinks = links.filter((l) => l.status === 'confirmed');
  const suggestedLinks = links.filter((l) => l.status === 'suggested');

  const handleConfirmSave = async () => {
    if (validTopics.length === 0) {
      setInputError('Add at least one topic before confirming your syllabus.');
      setStep('review');
      return;
    }
    setSaving(true);
    setInputError(null);
    try {
      const payloadRawText =
        originalRawText.trim() ||
        validTopics.map((n) => `${n.unit}: ${n.topicTitle}${n.subtopics.length ? ` (${n.subtopics.join(', ')})` : ''}`).join('\n');

      const result = await api.confirmSyllabusMap({
        studentId: student.id,
        subject: effectiveSubject,
        title: title.trim() || `${effectiveSubject} Syllabus`,
        sourceType,
        originalFileName,
        originalMimeType,
        originalRawText: payloadRawText,
        extractionStatus,
        extractionNotes,
        examDate: examDate || null,
        topics: validTopics,
        prerequisiteLinks: links.filter((l) => l.status !== 'rejected'),
      });
      await onConfirmed(result.confirmedMap.id);
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Could not save confirmed syllabus.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-5 sm:p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header + Steps */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {t('map.uploadBtn', lang, bilingual)}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Nothing is published until you review and select <strong>{t('map.confirmSyllabus', lang)}</strong>.
          </p>
        </div>
        <button
          onClick={onCancel}
          aria-label="Close upload wizard"
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
        {(
          [
            { id: 'input', label: t('map.stepInput', lang) },
            { id: 'review', label: t('map.stepReview', lang) },
            { id: 'confirm', label: t('map.stepConfirm', lang) },
          ] as Array<{ id: WizardStep; label: string }>
        ).map((s) => {
          const active = step === s.id;
          const completed =
            (step === 'review' && s.id === 'input') ||
            (step === 'confirm' && (s.id === 'input' || s.id === 'review'));
          return (
            <div
              key={s.id}
              className={`px-3 py-2 rounded-lg border text-center transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                  : completed
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              {s.label}
            </div>
          );
        })}
      </div>

      {inputError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1.5">
            <p className="font-medium">{inputError}</p>
            {step === 'input' && (
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => {
                    setInputTab('paste');
                    setInputError(null);
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  Paste syllabus text
                </button>
                <button onClick={startManualReview} className="underline font-semibold cursor-pointer">
                  Enter topics manually
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 1: INPUT */}
      {step === 'input' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {student.subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
                <option value="__custom__">+ Other / Custom subject</option>
              </select>
              {subject === '__custom__' && (
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Enter subject name"
                  className="mt-2 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Syllabus title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`e.g., ${effectiveSubject} Semester 2`}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Exam date (optional)
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Input Method Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            {(
              [
                { id: 'file', label: 'Upload file (PDF, Image, DOCX)', icon: Upload },
                { id: 'paste', label: 'Paste or type text', icon: FileText },
                { id: 'manual', label: 'Enter manually', icon: Plus },
              ] as Array<{ id: InputTab; label: string; icon: typeof Upload }>
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setInputTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    inputTab === tab.id
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {inputTab === 'file' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleFileSelected(dropped);
                }}
                onClick={() => !extracting && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors cursor-pointer ${
                  dragActive
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50 hover:border-blue-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,.docx,.txt,.doc"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void handleFileSelected(selected);
                    e.target.value = '';
                  }}
                />
                {extracting ? (
                  <div className="space-y-3 max-w-md mx-auto">
                    <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{progressStage}</p>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">{progressPct}%</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-8 h-8 text-blue-600 dark:text-cyan-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Drag & drop your syllabus file here, or click to browse
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Supports <strong>PDF</strong> (digital & scanned OCR up to 4 pages), <strong>JPG / PNG</strong> (OCR), <strong>DOCX</strong>, and <strong>TXT</strong> · Max 15 MB.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Older binary <code>.doc</code> files are not reliably readable in the browser — save as <code>.docx</code>/PDF or paste text instead.
                    </p>
                  </div>
                )}
              </div>

              {previewUrl && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-3">
                  <ImageIcon className="w-4 h-4 text-slate-500 shrink-0" />
                  <img src={previewUrl} alt="Uploaded syllabus preview" className="h-16 w-auto rounded border border-slate-200 dark:border-slate-700 object-cover" />
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{originalFileName}</p>
                    <p>{extractionNotes}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {inputTab === 'paste' && (
            <div className="space-y-3">
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                Paste English, Telugu (తెలుగు), or Hindi (हिन्दी) text exactly as written in your syllabus. Headings like <code>Unit 1:</code>, <code>యూనిట్ 1:</code>, or <code>इकाई 1:</code> are grouped automatically.
              </label>
              <textarea
                rows={8}
                value={originalRawText}
                onChange={(e) => setOriginalRawText(e.target.value)}
                placeholder={`Example:\nUnit 1: Chapter Title: subtopic A, subtopic B\nUnit 2: Next Chapter Title`}
                className="w-full p-3.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  disabled={parsing}
                  onClick={() => {
                    setSourceType('text');
                    setOriginalFileName(null);
                    setOriginalMimeType(null);
                    void runParseAndAdvance(originalRawText, 'extracted', 'Pasted directly by student.');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  Extract & Review Preview
                </button>
              </div>
            </div>
          )}

          {inputTab === 'manual' && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Build your syllabus topic by topic — ideal for custom courses, lab manuals, or exam handouts.
              </p>
              <button
                onClick={startManualReview}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Start Manual Entry
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: REVIEW & EDIT */}
      {step === 'review' && (
        <div className="space-y-6">
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 space-y-1">
            <p className="font-semibold">
              {extractionNotes || 'Review every extracted topic before confirming.'}
            </p>
            <p className="text-blue-800/80 dark:text-blue-300/80">
              {duplicateCount > 0 && `Automatically skipped ${duplicateCount} duplicate line(s). `}
              {flaggedCount > 0
                ? `${flaggedCount} topic(s) are flagged below for unclear text — please verify spelling.`
                : 'Edit text, reorder chapters, add missing topics, or remove lines anytime.'}
            </p>
          </div>

          {originalRawText && (
            <div>
              <button
                onClick={() => setShowOriginalText((prev) => !prev)}
                className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                {showOriginalText ? 'Hide original extracted text' : 'View original extracted text'}
              </button>
              {showOriginalText && (
                <pre className="mt-2 p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {originalRawText}
                </pre>
              )}
            </div>
          )}

          {/* Topic Editor List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Topics ({validTopics.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={removeDuplicatesNow}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Remove duplicates
                </button>
                <button
                  onClick={addTopic}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 border border-blue-300 dark:border-blue-700 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add topic
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {topics.map((node, index) => (
                <div
                  key={node.id}
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    node.flaggedForReview
                      ? 'border-amber-400 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                  }`}
                >
                  {node.flaggedForReview && (
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Needs review: {node.reviewReason ?? 'Verify spelling or merge with another row.'}
                    </div>
                  )}
                  <div className="grid sm:grid-cols-12 gap-2.5 items-start">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                        Unit / Chapter
                      </label>
                      <input
                        type="text"
                        value={node.unit}
                        onChange={(e) => updateTopic(node.id, { unit: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                        Topic title
                      </label>
                      <input
                        type="text"
                        value={node.topicTitle}
                        onChange={(e) => updateTopic(node.id, { topicTitle: e.target.value, chapterTitle: e.target.value })}
                        placeholder="e.g., Laplace Transforms"
                        className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                        Subtopics (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={node.subtopics.join(', ')}
                        onChange={(e) =>
                          updateTopic(node.id, {
                            subtopics: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="Optional"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                        Exam date
                      </label>
                      <input
                        type="date"
                        value={node.examDate ?? ''}
                        onChange={(e) => updateTopic(node.id, { examDate: e.target.value || null })}
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-1 flex sm:flex-col items-center justify-end gap-1 pt-3 sm:pt-4">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveTopic(index, -1)}
                          aria-label="Move topic up"
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === topics.length - 1}
                          onClick={() => moveTopic(index, 1)}
                          aria-label="Move topic down"
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTopic(node.id)}
                          aria-label="Remove topic"
                          className="p-1 rounded text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Conservative Suggested Prerequisites */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-blue-600" />
                  Prerequisite Links ({links.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Earlier chapters are never assumed to be prerequisites. Suggested links remain unconfirmed until you accept them.
                </p>
              </div>
            </div>

            {links.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                No automatic prerequisite links suggested — your syllabus structure stands on its own. You can add any link below or later on the map.
              </p>
            ) : (
              <div className="space-y-2">
                {links.map((link) => (
                  <div
                    key={link.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {link.fromLabel} → {link.toLabel}
                        {link.isExternalSupporting && (
                          <span className="ml-2 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                            ({t('map.externalTag', lang)})
                          </span>
                        )}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{link.reason}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          updateLinkStatus(link.id, link.status === 'confirmed' ? 'suggested' : 'confirmed')
                        }
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          link.status === 'confirmed'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                        }`}
                      >
                        {link.status === 'confirmed' ? 'Confirmed' : 'Accept'}
                      </button>
                      <button
                        onClick={() => removeLink(link.id)}
                        className="px-2.5 py-1 rounded-md text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add custom link */}
            {topics.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-4">
                  <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Prerequisite topic
                    <label className="inline-flex items-center gap-1 cursor-pointer text-violet-700 dark:text-violet-300">
                      <input
                        type="checkbox"
                        checked={newLinkExternal}
                        onChange={(e) => {
                          setNewLinkExternal(e.target.checked);
                          setNewLinkFrom('');
                        }}
                      />
                      Outside syllabus
                    </label>
                  </label>
                  {newLinkExternal ? (
                    <input
                      type="text"
                      value={newLinkFrom}
                      onChange={(e) => setNewLinkFrom(e.target.value)}
                      placeholder="e.g., Basic Trigonometry"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  ) : (
                    <select
                      value={newLinkFrom}
                      onChange={(e) => setNewLinkFrom(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Choose topic…</option>
                      {topics.map((tNode) => (
                        <option key={tNode.id} value={tNode.id}>
                          {tNode.topicTitle || '(Untitled)'}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Helps prepare for
                  </label>
                  <select
                    value={newLinkTo}
                    onChange={(e) => setNewLinkTo(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {topics.map((tNode) => (
                      <option key={tNode.id} value={tNode.id}>
                        {tNode.topicTitle || '(Untitled)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={addCustomLink}
                    className="w-full px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg hover:border-blue-500 cursor-pointer"
                  >
                    + Add link
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setStep('input')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
            <button
              disabled={validTopics.length === 0}
              onClick={() => setStep('confirm')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              Continue to Confirm
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: EXPLICIT CONFIRMATION */}
      {step === 'confirm' && (
        <div className="space-y-5">
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {title.trim() || `${effectiveSubject} Syllabus`}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {effectiveSubject} · {validTopics.length} topic(s) · {confirmedLinks.length} confirmed prerequisite link(s) · {suggestedLinks.length} unconfirmed suggestion(s)
                  {examDate ? ` · Target exam: ${examDate}` : ''}
                </p>
              </div>
            </div>

            {flaggedCount > 0 && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {flaggedCount} topic(s) still flagged for review — you can edit them anytime after confirming.
              </p>
            )}

            <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 list-disc pl-5">
              <li>
                Your <strong>original upload</strong> and this <strong>confirmed syllabus</strong> will be stored separately, and you can delete either one anytime.
              </li>
              <li>
                All newly added topics start as <strong>{t('map.state.not_yet_assessed', lang)}</strong>. ESCORE never marks topics weak or mastered until you take a check.
              </li>
              <li>
                {t('map.notBlocked', lang)}
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => setStep('review')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Review
            </button>
            <button
              disabled={saving}
              onClick={() => void handleConfirmSave()}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {t('map.confirmSyllabus', lang, bilingual)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
