import { useState } from 'react';
import { createWorker } from 'tesseract.js';
import { Check, FileText, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import type { DashboardPayload, DocumentCategory } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { formatShortDate, SAMPLE_SYLLABUS_IMAGE } from '../lib/constants.ts';

interface ExtractedMarkRow {
  id: string;
  subject: string;
  marksObtained: string;
  maxMarks: string;
}

function parseMarksFromText(raw: string, fallbackSubject: string): ExtractedMarkRow[] {
  const rows: ExtractedMarkRow[] = [];
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    // Matches "History: 42/100", "Physics 38 / 50", "English - 74 out of 100"
    const m = line.match(/^([A-Za-z][A-Za-z0-9 &/().-]{1,40}?)\s*[:\-–]?\s*(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+(?:\.\d+)?)/i);
    if (!m) continue;
    const sub = m[1].trim().replace(/[:\-–]+$/, '').trim() || fallbackSubject;
    const obtained = Number(m[2]);
    const max = Number(m[3]);
    if (Number.isFinite(obtained) && Number.isFinite(max) && max > 0 && obtained <= max) {
      rows.push({
        id: `row-${rows.length}-${Date.now()}`,
        subject: sub,
        marksObtained: String(obtained),
        maxMarks: String(max),
      });
    }
  }
  return rows;
}

interface DocumentsViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
}

const CATEGORIES: Array<{ id: DocumentCategory; label: string }> = [
  { id: 'report_card', label: 'Report Card' },
  { id: 'question_paper', label: 'Question Paper' },
  { id: 'syllabus', label: 'Syllabus' },
  { id: 'answer_sheet', label: 'Answer Sheet' },
  { id: 'notes', label: 'Study Notes' },
];

export function DocumentsView({ data, onDataChanged }: DocumentsViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('report_card');
  const [subject, setSubject] = useState(data.student.subjects[0] ?? 'General');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [notes, setNotes] = useState('');
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [markRows, setMarkRows] = useState<ExtractedMarkRow[]>([]);
  const [confirmingMarks, setConfirmingMarks] = useState(false);

  const handleFile = async (file: File) => {
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError('File must be 5 MB or smaller.');
      return;
    }
    setFileName(file.name);
    setMimeType(file.type || 'application/octet-stream');
    if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));

    if (file.type === 'text/plain') {
      const txt = await file.text();
      const clipped = txt.slice(0, 10000);
      setExtractedText(clipped);
      if (category === 'report_card') {
        const parsed = parseMarksFromText(clipped, subject);
        if (parsed.length > 0) setMarkRows(parsed);
      }
      setStatus('Text file loaded — review and edit below before saving.');
      return;
    }

    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      setOcrProgress(8);
      setStatus('Running OCR text extraction…');
      try {
        const worker = await createWorker('eng', 1, {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              setOcrProgress(Math.max(10, Math.round(m.progress * 100)));
            }
          },
        });
        const result = await worker.recognize(url);
        await worker.terminate();
        const text = result.data.text.trim();
        setExtractedText(text);
        if (category === 'report_card') {
          const parsed = parseMarksFromText(text, subject);
          if (parsed.length > 0) setMarkRows(parsed);
        }
        setOcrProgress(null);
        setStatus('OCR complete — verify and correct any mistakes before saving or confirming marks.');
      } catch {
        setOcrProgress(null);
        setStatus('');
        setError('OCR unavailable in this browser context. Enter or paste text manually below.');
      }
      return;
    }

    setPreviewUrl(null);
    setStatus('PDF/Document attached by metadata. Paste relevant text below or enter marks manually to confirm.');
  };

  const handleConfirmMarks = async () => {
    const valid = markRows.filter((r) => {
      const obtained = Number(r.marksObtained);
      const max = Number(r.maxMarks);
      return r.subject.trim() && Number.isFinite(obtained) && Number.isFinite(max) && max > 0 && obtained >= 0 && obtained <= max;
    });
    if (valid.length === 0) {
      setError('Add at least one valid mark row (Subject, Marks Obtained ≤ Max Marks) before confirming.');
      return;
    }
    if (!examName.trim()) {
      setError('Enter an exam name before confirming marks.');
      return;
    }
    setConfirmingMarks(true);
    setError(null);
    try {
      for (const row of valid) {
        await api.addAcademicRecord({
          studentId: data.student.id,
          subject: row.subject.trim(),
          examName: examName.trim(),
          marksObtained: Number(row.marksObtained),
          maxMarks: Number(row.maxMarks),
          examDate: examDate || new Date().toISOString().slice(0, 10),
          source: 'ocr_entry',
          notes: fileName ? `Reviewed & confirmed from ${fileName}` : 'Reviewed & confirmed by student',
        });
      }
      setMarkRows([]);
      setExamName('');
      setStatus(`Confirmed and added ${valid.length} mark record${valid.length === 1 ? '' : 's'} to your academic history.`);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save confirmed marks.');
    } finally {
      setConfirmingMarks(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Enter a document title before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.addDocument({
        studentId: data.student.id,
        title: title.trim(),
        category,
        subject,
        fileName: fileName || `${title.trim().replace(/\s+/g, '_')}.txt`,
        mimeType: mimeType || 'text/plain',
        extractedText: extractedText.trim(),
        verified: true,
        notes: notes.trim(),
      });
      setTitle('');
      setFileName('');
      setExtractedText('');
      setNotes('');
      setPreviewUrl(null);
      setStatus('Document saved to your private vault.');
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save document.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Document Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Upload report cards, question papers, syllabuses, answer sheets, or notes. Delete any record anytime.
          </p>
        </div>
        {data.student.isDemo && (
          <button
            onClick={async () => {
              setCategory('syllabus');
              setSubject(data.student.subjects[0] ?? 'Mathematics');
              setTitle('Class 10 Math Syllabus Scan (Demo)');
              setFileName('sample_syllabus_math.jpg');
              setPreviewUrl(SAMPLE_SYLLABUS_IMAGE);
              setExtractedText(
                'Unit 1 Quadratic Equations\nUnit 2 Trigonometry Ratios\nUnit 3 Arithmetic Progressions\nUnit 4 Coordinate Geometry\nUnit 5 Triangles and Similarity\nUnit 6 Surface Areas and Volumes',
              );
              setStatus('Demo sample syllabus loaded — verify before saving.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <ImageIcon className="w-4 h-4" />
            Load Demo Sample
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center hover:border-blue-500 transition-colors bg-slate-50/70 dark:bg-slate-950/50"
          >
            <label className="cursor-pointer block">
              <input
                type="file"
                accept="image/*,.pdf,.txt"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
                className="hidden"
              />
              <Upload className="w-7 h-7 mx-auto text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Drop file here or click to browse
              </p>
              <p className="text-xs text-slate-500 mt-1">Images (OCR), TXT, or PDF · Max 5 MB</p>
            </label>
          </div>

          {previewUrl && (
            <img
              src={previewUrl}
              alt="Document preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-56 object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
            />
          )}

          {ocrProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                <span>Extracting text…</span>
                <span>{ocrProgress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full" style={{ width: `${ocrProgress}%` }} />
              </div>
            </div>
          )}

          {status && ocrProgress === null && (
            <p className="text-xs text-teal-700 dark:text-teal-400">{status}</p>
          )}

          <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
            Evidence note: A question paper alone cannot prove which questions were answered incorrectly. Report card marks are never added until you review and confirm them.
          </p>
        </section>

        <section className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Subject</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {(data.student.subjects.length > 0 ? data.student.subjects : ['General']).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Document title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Mid-Term Marksheet"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Extracted / Editable text
            </label>
            <textarea
              rows={5}
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              placeholder="Review OCR output or paste key content here (e.g., History: 42/100)..."
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {category === 'report_card' && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Review &amp; Confirm Report Card Marks
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Nothing is analyzed until you review these rows and click Confirm &amp; Add Marks.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseMarksFromText(extractedText, subject);
                      if (parsed.length === 0) {
                        setError('No "Subject: marks/max" lines detected in the text. Add rows manually below.');
                      } else {
                        setError(null);
                        setMarkRows(parsed);
                      }
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    Detect rows from text
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMarkRows((prev) => [
                        ...prev,
                        { id: `row-${Date.now()}`, subject: subject || '', marksObtained: '', maxMarks: '100' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add row
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder="Exam name (e.g., Unit Test 1)"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              {markRows.length > 0 && (
                <div className="space-y-2">
                  {markRows.map((row) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.subject}
                        onChange={(e) =>
                          setMarkRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, subject: e.target.value } : r)),
                          )
                        }
                        placeholder="Subject"
                        className="col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        value={row.marksObtained}
                        onChange={(e) =>
                          setMarkRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, marksObtained: e.target.value } : r)),
                          )
                        }
                        placeholder="Marks"
                        className="col-span-3 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        value={row.maxMarks}
                        onChange={(e) =>
                          setMarkRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, maxMarks: e.target.value } : r)),
                          )
                        }
                        placeholder="Max"
                        className="col-span-3 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setMarkRows((prev) => prev.filter((r) => r.id !== row.id))}
                        aria-label="Remove row"
                        className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={confirmingMarks}
                    onClick={handleConfirmMarks}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {confirmingMarks ? 'Confirming…' : `Confirm & Add ${markRows.length} Mark${markRows.length === 1 ? '' : 's'}`}
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional teacher or verification note"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <button
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save Verified Document'}
          </button>
        </section>
      </div>

      {/* Stored Vault List */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Saved Documents ({data.documents.length})
        </h2>
        {data.documents.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {data.documents.map((doc) => (
              <div key={doc.id} className="p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {doc.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 capitalize">
                      {doc.category.replace('_', ' ')} · {doc.subject} · {formatShortDate(doc.createdAt)}
                    </p>
                    {doc.extractedText && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 font-mono">
                        {doc.extractedText}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await api.deleteDocument(doc.id, data.student.id);
                    await onDataChanged();
                  }}
                  aria-label={`Delete ${doc.title}`}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
            No documents stored yet. Uploaded images are processed locally in your browser.
          </div>
        )}
      </section>
    </div>
  );
}
