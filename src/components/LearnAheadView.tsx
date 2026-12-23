import { useState } from 'react';
import { createWorker } from 'tesseract.js';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  FileText,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DashboardPayload, SyllabusChapter } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { SAMPLE_SYLLABUS_IMAGE } from '../lib/constants.ts';

interface LearnAheadViewProps {
  data: DashboardPayload;
  mode: 'learn-ahead' | 'upload';
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onStartPractice: (subject: string, topicId: string) => void;
}

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function LearnAheadView({
  data,
  mode,
  onDataChanged,
  onOpenLesson,
  onStartPractice,
}: LearnAheadViewProps) {
  const [subject, setSubject] = useState(data.student.subjects[0] ?? 'Mathematics');
  const [title, setTitle] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [saveImageRef, setSaveImageRef] = useState(false);

  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [extractedText, setExtractedText] = useState('');
  const [draftChapters, setDraftChapters] = useState<SyllabusChapter[]>([]);
  const [manualLine, setManualLine] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Also allow saving report-card marks extracted from Upload Documents view
  const [docMarksName, setDocMarksName] = useState('');
  const [docMarksGot, setDocMarksGot] = useState('');
  const [docMarksMax, setDocMarksMax] = useState('100');

  const runOcr = async (imageSource: string, sourceName: string) => {
    setError(null);
    setSavedMessage(null);
    setOcrProgress(5);
    setOcrStatus('Initializing Tesseract OCR engine…');
    try {
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setOcrProgress(Math.max(10, Math.round(m.progress * 100)));
            setOcrStatus(`Extracting text from ${sourceName}… ${Math.round(m.progress * 100)}%`);
          }
        },
      });
      const result = await worker.recognize(imageSource);
      await worker.terminate();
      const text = result.data.text.trim();
      setExtractedText(text);
      setOcrProgress(null);
      setOcrStatus(text ? 'Extraction complete — review and edit below before saving.' : 'No clear text detected. You can type chapters manually.');
      if (!title.trim()) {
        setTitle(`${subject} Upcoming Syllabus`);
      }
      if (text) {
        const parsed = await api.parseSyllabus(text, subject);
        setDraftChapters(parsed.chapters);
      }
    } catch {
      setOcrProgress(null);
      setOcrStatus('');
      setError('OCR engine could not run in this browser context. You can paste or edit the syllabus text manually below.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Please upload a PNG, JPG, or WEBP image file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Image size must be 5 MB or smaller.');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setFileName(file.name);
    await runOcr(url, file.name);
  };

  const handleLoadSample = async () => {
    setPreviewUrl(SAMPLE_SYLLABUS_IMAGE);
    setFileName('sample_syllabus_math.jpg');
    setTitle('Class 10 Mathematics Syllabus (OCR)');
    setSubject('Mathematics');
    await runOcr(SAMPLE_SYLLABUS_IMAGE, 'sample_syllabus_math.jpg');
  };

  const handleParseDraft = async () => {
    if (!extractedText.trim()) {
      setError('Paste or extract syllabus text first.');
      return;
    }
    setError(null);
    const parsed = await api.parseSyllabus(extractedText, subject);
    setDraftChapters(parsed.chapters);
  };

  const handleAddManualChapter = () => {
    const clean = manualLine.trim();
    if (!clean) return;
    setDraftChapters((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}`,
        unit: `Unit ${prev.length + 1}`,
        title: clean,
        completed: false,
        mappedTopicId: null,
        hasContent: false,
      },
    ]);
    setManualLine('');
  };

  const handleSaveSyllabus = async () => {
    if (!title.trim() || (!extractedText.trim() && draftChapters.length === 0)) {
      setError('Provide a syllabus title and at least one chapter.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const textToSave =
        extractedText.trim() ||
        draftChapters.map((c) => `${c.unit}: ${c.title}`).join('\n');
      await api.saveSyllabus({
        studentId: data.student.id,
        subject,
        title: title.trim(),
        rawText: textToSave,
        saveImageReference: saveImageRef,
        savedImageName: saveImageRef ? fileName : null,
        chapters: draftChapters.map((c) => ({
          id: c.id,
          unit: c.unit,
          title: c.title,
          completed: c.completed,
        })),
      });
      setSavedMessage('Syllabus saved and mapped to available Escore lessons.');
      setDraftChapters([]);
      setExtractedText('');
      setTitle('');
      setPreviewUrl(null);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save syllabus.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMarksFromDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const got = Number(docMarksGot);
    const max = Number(docMarksMax);
    if (!docMarksName.trim() || Number.isNaN(got) || Number.isNaN(max) || max <= 0 || got > max) {
      setError('Enter valid exam name, marks obtained, and maximum marks.');
      return;
    }
    setError(null);
    await api.addAcademicRecord({
      studentId: data.student.id,
      subject,
      examName: docMarksName.trim(),
      marksObtained: got,
      maxMarks: max,
      examDate: new Date().toISOString().slice(0, 10),
      source: 'ocr_entry',
      notes: extractedText ? `Verified from uploaded document (${fileName || 'image'}).` : '',
    });
    setDocMarksName('');
    setDocMarksGot('');
    setSavedMessage('Marks saved to My Academics.');
    await onDataChanged();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {mode === 'upload' ? 'Upload Documents & OCR' : 'Learn Ahead'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {mode === 'upload'
              ? 'Upload report cards or syllabus photographs, review extracted text, and save only what you verify.'
              : 'Prepare upcoming chapters before class. Extract text from syllabus photos or enter chapters manually.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLoadSample}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImageIcon className="w-4 h-4" />
          Try Sample Syllabus Image (OCR)
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {savedMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200">
          {savedMessage}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Upload & Preview */}
        <section className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Upload className="w-4 h-4 text-blue-600" />
            1. Upload Image
          </div>

          <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center hover:border-blue-500 transition-colors cursor-pointer bg-slate-50/70 dark:bg-slate-950/50">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <ImageIcon className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Click to select syllabus or report card image
            </p>
            <p className="text-xs text-slate-500 mt-1">PNG, JPG, or WEBP · Max 5 MB</p>
          </label>

          {previewUrl && (
            <div className="space-y-2">
              <img
                src={previewUrl}
                alt="Uploaded document preview"
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
              />
              <p className="text-xs text-slate-500">{fileName}</p>
            </div>
          )}

          {ocrProgress !== null && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{ocrStatus}</span>
                <span className="font-mono tabular-nums">{ocrProgress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          )}
          {ocrProgress === null && ocrStatus && (
            <p className="text-xs text-teal-700 dark:text-teal-400">{ocrStatus}</p>
          )}

          <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={saveImageRef}
              onChange={(e) => setSaveImageRef(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              Save image filename reference with my syllabus. By default, Escore stores only extracted text and structured academic data.
            </span>
          </label>
        </section>

        {/* Editable OCR Text & Chapter Organizer */}
        <section className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <FileText className="w-4 h-4 text-teal-600" />
            2. Review & Edit Extracted Text
          </div>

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
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Syllabus title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Term 2 Mathematics Syllabus"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Editable text (fix any OCR typos before organizing)
            </label>
            <textarea
              rows={5}
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              placeholder={'Unit 1 Chapter Title\nUnit 2 Chapter Title\nUnit 3 Chapter Title'}
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleParseDraft}
              className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              Organize into Chapters
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSyllabus}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Syllabus Plan'}
            </button>
          </div>

          {/* Draft chapters preview */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={manualLine}
                onChange={(e) => setManualLine(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddManualChapter();
                  }
                }}
                placeholder="Or add a chapter manually..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={handleAddManualChapter}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {draftChapters.length > 0 && (
              <div className="space-y-1.5 pt-2">
                {draftChapters.map((ch, idx) => (
                  <div
                    key={ch.id || idx}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200">
                      <span className="font-mono text-slate-500 mr-2">{ch.unit}</span>
                      {ch.title}
                    </span>
                    <span className={ch.hasContent ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                      {ch.hasContent ? 'Lesson ready' : 'Not yet available'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {mode === 'upload' && (
            <form
              onSubmit={handleQuickMarksFromDoc}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Verified Report Card Marks Entry
              </p>
              <div className="grid sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={docMarksName}
                  onChange={(e) => setDocMarksName(e.target.value)}
                  placeholder="Exam name"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  value={docMarksGot}
                  onChange={(e) => setDocMarksGot(e.target.value)}
                  placeholder="Marks obtained"
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  value={docMarksMax}
                  onChange={(e) => setDocMarksMax(e.target.value)}
                  placeholder="Max marks"
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
              >
                Save Verified Marks
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Saved Syllabuses List */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Your Saved Syllabuses ({data.syllabuses.length})
        </h2>

        {data.syllabuses.length > 0 ? (
          <div className="space-y-5">
            {data.syllabuses.map((syl) => {
              const done = syl.chapters.filter((c) => c.completed).length;
              const pct = syl.chapters.length > 0 ? Math.round((done / syl.chapters.length) * 100) : 0;
              return (
                <div
                  key={syl.id}
                  className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {syl.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {syl.subject} · {done}/{syl.chapters.length} chapters completed ({pct}%)
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await api.deleteSyllabus(syl.id);
                        await onDataChanged();
                      }}
                      aria-label={`Delete ${syl.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {syl.chapters.map((ch) => (
                      <div key={ch.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            onClick={async () => {
                              await api.toggleChapter(syl.id, ch.id, { completed: !ch.completed });
                              await onDataChanged();
                            }}
                            aria-label={ch.completed ? 'Mark chapter incomplete' : 'Mark chapter complete'}
                            className={`shrink-0 cursor-pointer ${
                              ch.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600 hover:text-blue-600'
                            }`}
                          >
                            {ch.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                          </button>
                          <div className="min-w-0">
                            <span className="font-mono text-xs text-slate-500 mr-2">{ch.unit}</span>
                            <span
                              className={`text-sm font-medium ${
                                ch.completed
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {ch.title}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs shrink-0">
                          {ch.mappedTopicId && ch.hasContent ? (
                            <>
                              <button
                                onClick={() => onOpenLesson(ch.mappedTopicId!)}
                                className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                Learn
                              </button>
                              <button
                                onClick={() => onStartPractice(syl.subject, ch.mappedTopicId!)}
                                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                              >
                                Practice
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400 italic">
                              Learning material not yet available
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
            No syllabuses saved yet. Upload a photo or try the sample Class 10 Mathematics syllabus above.
          </div>
        )}
      </section>
    </div>
  );
}
