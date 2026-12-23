import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import type { SyllabusSourceType } from '../types/escore.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_SYLLABUS_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_SCANNED_PDF_OCR_PAGES = 4;

export interface ExtractionResult {
  sourceType: SyllabusSourceType;
  fileName: string;
  mimeType: string;
  rawText: string;
  extractionStatus: 'extracted' | 'partial_ocr' | 'failed_manual_fallback';
  extractionNotes: string;
  previewUrl: string | null;
  pageCount?: number;
  errorMessage?: string;
}

export function validateSyllabusFile(file: File): { valid: boolean; sourceType: SyllabusSourceType | null; error?: string } {
  const lowerName = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  if (file.size === 0) {
    return { valid: false, sourceType: null, error: 'The selected file is empty (0 bytes).' };
  }
  if (file.size > MAX_SYLLABUS_FILE_BYTES) {
    return { valid: false, sourceType: null, error: 'File exceeds the 15 MB limit. Please upload a smaller file or paste the text directly.' };
  }

  if (lowerName.endsWith('.doc') && !lowerName.endsWith('.docx')) {
    return {
      valid: false,
      sourceType: null,
      error: 'Legacy binary .doc files cannot be parsed reliably in the browser. Please save as .docx or PDF, or paste your syllabus text manually.',
    };
  }

  if (mime === 'image/jpeg' || mime === 'image/png' || /\.(jpe?g|png)$/.test(lowerName)) {
    return { valid: true, sourceType: 'image' };
  }
  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    return { valid: true, sourceType: 'pdf' };
  }
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx')
  ) {
    return { valid: true, sourceType: 'docx' };
  }
  if (mime === 'text/plain' || lowerName.endsWith('.txt')) {
    return { valid: true, sourceType: 'text' };
  }

  return {
    valid: false,
    sourceType: null,
    error: 'Unsupported file format. Please upload JPG, JPEG, PNG, PDF, DOCX, or TXT.',
  };
}

async function runOcrOnImageSource(
  source: File | HTMLCanvasElement | Blob,
  onProgress?: (percent: number, stage: string) => void,
  label = 'Running OCR',
): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(Math.round(m.progress * 100), `${label} (${Math.round(m.progress * 100)}%)`);
      } else if (m.status) {
        onProgress?.(10, `${label}…`);
      }
    },
  });
  try {
    const result = await worker.recognize(source);
    return (result.data?.text ?? '').trim();
  } finally {
    await worker.terminate();
  }
}

export async function extractSyllabusFromFile(
  file: File,
  onProgress?: (percent: number, stage: string) => void,
): Promise<ExtractionResult> {
  const validation = validateSyllabusFile(file);
  if (!validation.valid || !validation.sourceType) {
    return {
      sourceType: 'manual',
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      rawText: '',
      extractionStatus: 'failed_manual_fallback',
      extractionNotes: validation.error ?? 'Unsupported file format.',
      previewUrl: null,
      errorMessage: validation.error ?? 'Unsupported file format.',
    };
  }

  const sourceType = validation.sourceType;
  const previewUrl = sourceType === 'image' ? URL.createObjectURL(file) : null;

  try {
    if (sourceType === 'text') {
      onProgress?.(50, 'Reading text file…');
      const text = (await file.text()).trim();
      onProgress?.(100, 'Complete');
      if (!text) {
        return {
          sourceType,
          fileName: file.name,
          mimeType: file.type || 'text/plain',
          rawText: '',
          extractionStatus: 'failed_manual_fallback',
          extractionNotes: 'No readable text found in file. Enter or paste your syllabus manually.',
          previewUrl: null,
          errorMessage: 'The text file did not contain any readable lines.',
        };
      }
      return {
        sourceType,
        fileName: file.name,
        mimeType: file.type || 'text/plain',
        rawText: text,
        extractionStatus: 'extracted',
        extractionNotes: `Read ${text.split(/\r?\n/).filter((l) => l.trim()).length} lines from plain text file.`,
        previewUrl: null,
      };
    }

    if (sourceType === 'docx') {
      onProgress?.(25, 'Extracting DOCX text…');
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      const text = (result.value ?? '').trim();
      onProgress?.(100, 'Complete');
      if (!text) {
        return {
          sourceType,
          fileName: file.name,
          mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          rawText: '',
          extractionStatus: 'failed_manual_fallback',
          extractionNotes: 'No readable text was found inside this DOCX (it may contain only scanned images). Please upload images or enter topics manually.',
          previewUrl: null,
          errorMessage: 'This DOCX appears to contain no extractable text.',
        };
      }
      const warnNote =
        result.messages && result.messages.length > 0
          ? ` (${result.messages.length} formatting notice${result.messages.length === 1 ? '' : 's'} — please review.)`
          : '';
      return {
        sourceType,
        fileName: file.name,
        mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        rawText: text,
        extractionStatus: 'extracted',
        extractionNotes: `Extracted text directly from DOCX${warnNote}`,
        previewUrl: null,
      };
    }

    if (sourceType === 'image') {
      onProgress?.(5, 'Preparing image for OCR…');
      const text = await runOcrOnImageSource(file, onProgress, 'Reading image text');
      onProgress?.(100, 'Complete');
      if (!text || text.length < 4) {
        return {
          sourceType,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          rawText: '',
          extractionStatus: 'failed_manual_fallback',
          extractionNotes: 'OCR could not read clear text from this image. Try a sharper photo or enter your syllabus manually.',
          previewUrl,
          errorMessage: 'Could not extract readable text from this image.',
        };
      }
      return {
        sourceType,
        fileName: file.name,
        mimeType: file.type || 'image/png',
        rawText: text,
        extractionStatus: 'partial_ocr',
        extractionNotes: 'Extracted via browser OCR (English model). Please review carefully — especially Telugu, Hindi, or handwritten lines.',
        previewUrl,
      };
    }

    // PDF: extract digital text first; fall back to canvas OCR for scanned pages
    onProgress?.(10, 'Opening PDF document…');
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;

    const digitalChunks: string[] = [];
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      onProgress?.(
        Math.min(50, Math.round((pageNum / Math.max(1, totalPages)) * 45) + 10),
        `Checking PDF page ${pageNum} of ${totalPages}…`,
      );
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      // Preserve line breaks using vertical transform deltas and preserve spacing for math notation
      let lastY: number | null = null;
      let lastXEnd: number | null = null;
      const lines: string[] = [];
      let currentLine = '';
      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        const x = Array.isArray(item.transform) ? item.transform[4] : null;
        const width = 'width' in item && typeof item.width === 'number' ? item.width : 0;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
          lastXEnd = x !== null ? x + width : null;
        } else {
          const needsSpace =
            Boolean(currentLine && item.str) &&
            !currentLine.endsWith(' ') &&
            !item.str.startsWith(' ') &&
            (lastXEnd === null || x === null || x - lastXEnd > 1.5);
          currentLine += (needsSpace ? ' ' : '') + item.str;
          lastXEnd = x !== null ? x + width : lastXEnd;
        }
        lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      if (lines.length > 0) digitalChunks.push(`[[PAGE ${pageNum}]]\n${lines.join('\n')}`);
    }

    const digitalText = digitalChunks.join('\n').trim();
    const readableChars = digitalText
      .replace(/\[\[PAGE \d+\]\]/g, '')
      .replace(/[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .trim();
    const replacementCount = (digitalText.match(/\uFFFD/g) ?? []).length;
    const isGarbledDigital =
      readableChars.length > 0 && replacementCount / Math.max(1, readableChars.length) > 0.15;

    if (readableChars.length >= 25 && !isGarbledDigital) {
      onProgress?.(100, `Read ${totalPages} page${totalPages === 1 ? '' : 's'} successfully`);
      return {
        sourceType: 'pdf',
        fileName: file.name,
        mimeType: 'application/pdf',
        rawText: digitalText,
        extractionStatus: 'extracted',
        extractionNotes: `Extracted digital text directly from ${totalPages} PDF page${totalPages === 1 ? '' : 's'}.`,
        previewUrl: null,
        pageCount: totalPages,
      };
    }

    // Scanned PDF OCR fallback (capped at MAX_SCANNED_PDF_OCR_PAGES pages for browser responsiveness)
    const pagesToOcr = Math.min(totalPages, MAX_SCANNED_PDF_OCR_PAGES);
    const ocrChunks: string[] = [];
    for (let pageNum = 1; pageNum <= pagesToOcr; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const pageText = await runOcrOnImageSource(
        canvas,
        (pct, stage) => {
          const overall = 50 + Math.round(((pageNum - 1 + pct / 100) / pagesToOcr) * 48);
          onProgress?.(Math.min(98, overall), `Running OCR on scanned page ${pageNum} of ${pagesToOcr}: ${stage}`);
        },
        'OCR page',
      );
      if (pageText) ocrChunks.push(`[[PAGE ${pageNum}]]\n${pageText}`);
    }

    const ocrText = ocrChunks.join('\n').trim();
    onProgress?.(100, 'Complete');

    if (!ocrText || ocrText.length < 4) {
      return {
        sourceType: 'pdf',
        fileName: file.name,
        mimeType: 'application/pdf',
        rawText: '',
        extractionStatus: 'failed_manual_fallback',
        extractionNotes:
          'No readable digital or scanned text was detected in this PDF. It may be blank or low-contrast — please try a clearer scan or enter your syllabus manually.',
        previewUrl: null,
        pageCount: totalPages,
        errorMessage: 'No readable text was detected in this PDF.',
      };
    }

    const capNote =
      totalPages > MAX_SCANNED_PDF_OCR_PAGES
        ? ` Only the first ${MAX_SCANNED_PDF_OCR_PAGES} of ${totalPages} scanned pages were OCR-processed — add remaining topics manually if needed.`
        : '';

    return {
      sourceType: 'pdf',
      fileName: file.name,
      mimeType: 'application/pdf',
      rawText: ocrText,
      extractionStatus: 'partial_ocr',
      extractionNotes: `Detected a scanned PDF; ran browser OCR on ${pagesToOcr} page${pagesToOcr === 1 ? '' : 's'}.${capNote} Please review extracted topics carefully.`,
      previewUrl: null,
      pageCount: totalPages,
    };
  } catch (err) {
    const rawName = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
    const message = err instanceof Error ? err.message : 'Unexpected extraction error.';
    let friendly = `Could not read file (${message}). Please try another file or enter your syllabus manually.`;
    if (/password/i.test(rawName) || /password|encrypted/i.test(message)) {
      friendly =
        'This PDF is password-protected. Please unlock/remove the password first, or copy and paste your syllabus text manually.';
    } else if (/InvalidPDF/i.test(rawName) || /invalid pdf|corrupt|malformed|unexpected end/i.test(message)) {
      friendly =
        'This PDF appears to be corrupted or invalid. Please download a fresh copy, save it as a new PDF, or enter your syllabus manually.';
    } else if (/missing pdf|no pages/i.test(message)) {
      friendly = 'This PDF does not contain any readable pages. Please upload a valid syllabus PDF or enter topics manually.';
    }
    return {
      sourceType,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      rawText: '',
      extractionStatus: 'failed_manual_fallback',
      extractionNotes: friendly,
      previewUrl,
      errorMessage: friendly,
    };
  }
}
