import type {
  AcademicLevelGroup,
  AdaptiveDifficultyLevel,
  ConfirmedSyllabusMap,
  CustomSyllabusSubjectView,
  CustomSyllabusTopicView,
  CustomSyllabusUnitDraft,
  CustomSyllabusUnitView,
  DatabaseSchema,
  DifficultyLevel,
  EducationLevel,
  MultiSubjectSyllabusDraft,
  Question,
  QuestionGenerationJob,
  Student,
  SyllabusTopicNode,
  TopicGenerationStatus,
} from '../src/types/escore.ts';
import { makeId } from './db.ts';
import { isGenericPlaceholderQuestion } from './questionRepair.ts';
import { subjectsMatch } from './smartTestOptions.ts';

export function makeSlugId(prefix: string, label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${prefix}-${slug || 'item'}`;
}

export function formatUnitLabel(unitNumber: string, unitTitle?: string): string {
  const num = unitNumber.trim();
  const title = (unitTitle || '').trim();
  if (!title) return num || 'Unit 1';
  if (!num) return title;
  if (title.toLowerCase() === num.toLowerCase()) return num;
  if (title.toLowerCase().startsWith(num.toLowerCase())) return title;
  return `${num}: ${title}`;
}

export function mapLevelGroupFromText(raw: string): AcademicLevelGroup | null {
  const lower = raw.toLowerCase();
  if (/preschool|kindergarten|kg|nursery|lkg|ukg/.test(lower)) return 'preschool';
  if (/primary|classes?\s*1\s*[-–to]+\s*5|grade\s*[1-5]\b|class\s*[1-5]\b/.test(lower)) return 'classes_1_5';
  if (/secondary|high school|classes?\s*6\s*[-–to]+\s*10|grade\s*(?:6|7|8|9|10)\b|class\s*(?:6|7|8|9|10)\b/.test(lower))
    return 'classes_6_10';
  if (/intermediate|higher secondary|11\s*[-–to]+\s*12|class\s*1[12]\b|junior college|\bplus\s*two\b|\binter\b/.test(lower))
    return 'intermediate';
  if (/b\.?\s*tech|b\.?\s*e\b|engineering|undergrad|semester/.test(lower)) return 'btech';
  return null;
}

export function defaultEducationLevelForGroup(group: AcademicLevelGroup, classOrYear = ''): EducationLevel {
  const lower = classOrYear.toLowerCase();
  if (group === 'preschool') {
    return /kinder|ukg|lkg/.test(lower) ? 'Kindergarten' : 'Preschool';
  }
  if (group === 'classes_1_5') return 'Classes 1–5';
  if (group === 'classes_6_10') {
    return /\b[678]\b/.test(lower) ? 'Classes 6–8' : 'Classes 9–10';
  }
  if (group === 'intermediate') {
    return /2|second|12/.test(lower) ? 'Intermediate 2nd Year' : 'Intermediate 1st Year';
  }
  if (/4|fourth|final/.test(lower)) return 'B.Tech 4th Year';
  if (/3|third/.test(lower)) return 'B.Tech 3rd Year';
  if (/2|second/.test(lower)) return 'B.Tech 2nd Year';
  return 'B.Tech 1st Year';
}

export function formatAcademicLevelLabel(
  levelGroup: AcademicLevelGroup,
  classOrYear = '',
  semester = '',
): string {
  const groupName =
    levelGroup === 'preschool'
      ? 'Preschool'
      : levelGroup === 'classes_1_5'
      ? 'Primary (Classes 1–5)'
      : levelGroup === 'classes_6_10'
      ? 'Secondary (Classes 6–10)'
      : levelGroup === 'intermediate'
      ? 'Intermediate (Classes 11–12)'
      : 'B.Tech';
  const parts = [groupName];
  if (classOrYear.trim()) parts.push(classOrYear.trim());
  if (semester.trim()) {
    const semText = /sem/i.test(semester) ? semester.trim() : `Semester ${semester.trim()}`;
    parts.push(semText);
  }
  return parts.join(' · ');
}

function cleanLine(raw: string): string {
  return raw
    .replace(/\uFFFD+/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\ufb01/g, 'fi')
    .replace(/\ufb02/g, 'fl')
    .replace(/\[\[PAGE\s+\d+\]\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const MEANINGLESS_EXACT_WORDS = new Set([
  'x', 'y', 'z', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
  'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'dx', 'dy', 'dz', 'dt',
  'value', 'values', 'variable', 'variables', 'function', 'functions', 'equation',
  'equations', 'example', 'examples', 'note', 'notes', 'etc', 'and', 'or', 'the',
  'of', 'in', 'to', 'for', 'with', 'from', 'by', 'on', 'at', 'as', 'is', 'are',
  'unit', 'units', 'chapter', 'module', 'section', 'page', 'pages', 'total',
  'marks', 'hours', 'credits', 'period', 'periods', 'lecture', 'lectures',
  'tutorial', 'tutorials', 'practical', 'practicals', 'syllabus', 'course',
  'subject', 'semester', 'year', 'class', 'introduction', 'overview', 'summary',
  'conclusion', 'contents', 'index', 'table', 'figure', 'diagram', 'formula',
  'formulas', 'problem', 'problems', 'exercise', 'exercises', 'solution',
  'solutions', 'definition', 'definitions', 'property', 'properties', 'type',
  'types', 'method', 'methods', 'theorem', 'theorems', 'proof', 'proofs',
  'application', 'applications', 'basic', 'basics', 'general', 'misc',
]);

/**
 * Strongly rejects meaningless topic fragments such as isolated mathematical variables
 * ("x", "y", "x y"), bare symbols/operators, page numbers, headers, or lone generic words,
 * while preserving meaningful academic topics that contain math expressions
 * (e.g., "Partial Differentiation of f(x, y)", "Rolle's Theorem").
 */
export function isMeaninglessTopicTitle(raw: string): boolean {
  const title = raw
    .replace(/^(?:[-*•·]+|\d+[.)]\s*)/, '')
    .replace(/[.,;:!?]+$/, '')
    .trim();
  if (title.length < 3) return true;
  if (/^\d+(?:\s*[-–—./]\s*\d+)*$/.test(title)) return true;
  if (/^(?:page\s*\d+|p\.?\s*\d+|unit\s*\d+|module\s*\d+|chapter\s*\d+|co\s*\d+|po\s*\d+|lo\s*\d+)$/i.test(title)) {
    return true;
  }

  // Pure variable sequences like "x y", "x, y", "a b c", "x + y", "f(x)", "dx/dy"
  const tokens = title.split(/[\s,+/×÷=<>≤≥()[\]{}^_~|]+/).filter(Boolean);
  if (tokens.length === 0) return true;
  if (tokens.every((tok) => tok.length <= 2 && /^[a-z0-9']+$/i.test(tok))) {
    // Allow genuine short CS/engineering acronyms like "OS", "AI", "ML", "3D" only if ALL CAPS & known
    const allowedAcronyms = new Set(['AI', 'ML', 'OS', 'IP', 'IO', 'AC', 'DC', 'ER', 'SQL', 'CPU', 'RAM', 'ROM', 'API', 'OOP', 'BST', 'AVL', 'BFS', 'DFS', 'DFT', 'FFT', 'TCP', 'UDP', 'DNS', 'OSI', 'KCL', 'KVL', 'BJT', 'FET', 'LED', 'PCR', 'DNA', 'RNA']);
    if (!tokens.every((t) => allowedAcronyms.has(t))) {
      return true;
    }
  }

  // Bare math symbol / operator strings with no substantive academic word (3+ letters)
  const words = title.match(/[A-Za-z\u0900-\u097F\u0C00-\u0C7F]{3,}/g) ?? [];
  if (words.length === 0) return true;

  // Reject single generic words like "values", "notes", "introduction"
  if (words.length === 1 && tokens.length === 1 && MEANINGLESS_EXACT_WORDS.has(words[0].toLowerCase())) {
    return true;
  }

  // Reject excessive OCR symbol noise
  const weirdSymbols = (title.match(/[~`^|\\{}<>@#]/g) ?? []).length;
  if (weirdSymbols >= 3 && weirdSymbols / title.length > 0.2) return true;

  // Reject mostly digits (>60%)
  const digitCount = (title.match(/\d/g) ?? []).length;
  if (digitCount / Math.max(1, title.length) > 0.6) return true;

  return false;
}

function isNoiseLine(line: string): boolean {
  if (!line || line.length < 2) return true;
  if (/^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|-\s*\d+\s*-|\d+\s*\/\s*\d+)$/i.test(line)) return true;
  if (/\bISBN\b|\bMcGraw[-\s]?Hill\b|\bPearson\b|\bWiley\b|\bSpringer\b|\bOxford University Press\b|\bPrentice Hall\b|\bPHI Learning\b/i.test(line))
    return true;
  if (/^(?:text\s*books?|reference\s*books?|bibliography|suggested\s*readings?|recommended\s*books?)\s*[:–—-]?$/i.test(line))
    return true;
  if (/^(?:course\s*outcomes?|learning\s*outcomes?|program\s*outcomes?|course\s*objectives?|total\s*hours|lecture\s*hours|internal\s*marks|external\s*marks|prerequisites?|co-?requisites?|credits?)\s*[:–—-]?\s*$/i.test(line))
    return true;
  if (/^(?:institute of technology|college of engineering|autonomous institution|affiliated to|approved by aicte|naac\s+accredited|nba\s+accredited)\b/i.test(line))
    return true;
  if (/\bL\s*[-–—/\s]*T\s*[-–—/\s]*P\s*[-–—/\s]*C\b/i.test(line)) return true;
  return false;
}

export interface ParsedCustomSyllabusResult {
  extracted: boolean;
  subject: string | null;
  academicLevelGroup: AcademicLevelGroup | null;
  classOrYear: string | null;
  semester: string | null;
  units: CustomSyllabusUnitDraft[];
  subjects?: MultiSubjectSyllabusDraft[];
  duplicateCount: number;
  filteredNoiseCount?: number;
  notes: string;
}

/**
 * Parses pasted or file-extracted syllabus text into structured metadata, units, and topics.
 * Specifically recognizes unit headers like "Unit 1: Differential Calculus" followed by
 * bulleted/numbered/plain topic lines so unit titles remain unit headers instead of becoming
 * bogus topics. Never fabricates topics when text is empty or unreadable.
 */
export function parseCustomSyllabusText(rawText: string): ParsedCustomSyllabusResult {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => {
      // Preserve [[PAGE N]] markers before stripping bracket/control characters
      const pm = l.trim().match(/^\[\[PAGE\s+(\d+)\]\]$/i);
      if (pm) return `[[PAGE ${pm[1]}]]`;
      return cleanLine(l);
    })
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      extracted: false,
      subject: null,
      academicLevelGroup: null,
      classOrYear: null,
      semester: null,
      units: [],
      subjects: [],
      duplicateCount: 0,
      filteredNoiseCount: 0,
      notes: 'No readable syllabus text was found. Enter your units and topics manually.',
    };
  }

  let subject: string | null = null;
  let academicLevelGroup: AcademicLevelGroup | null = null;
  let classOrYear: string | null = null;
  let semester: string | null = null;
  let duplicateCount = 0;
  let filteredNoiseCount = 0;
  let inTextbookSection = false;
  let currentPage: number | null = null;

  const units: CustomSyllabusUnitDraft[] = [];
  let currentUnit: CustomSyllabusUnitDraft | null = null;
  const seenTopicsInUnit = new Map<string, Set<string>>();

  const ensureCurrentUnit = (): CustomSyllabusUnitDraft => {
    if (!currentUnit) {
      currentUnit = {
        id: makeSlugId('unit', 'unit-1'),
        unitNumber: 'Unit 1',
        unitTitle: '',
        topics: [],
      };
      units.push(currentUnit);
    }
    return currentUnit;
  };

  const addTopicToUnit = (
    unit: CustomSyllabusUnitDraft,
    rawTitle: string,
    subtopics: string[] = [],
    pageRef: number | null = currentPage,
  ) => {
    const cleanTitle = rawTitle
      .replace(/^(?:[-*•·]+|\d+[.)]\s*)/, '')
      .replace(/\.$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (isMeaninglessTopicTitle(cleanTitle)) {
      filteredNoiseCount += 1;
      return;
    }

    const unitSet = seenTopicsInUnit.get(unit.id) ?? new Set<string>();
    const norm = cleanTitle.toLowerCase().replace(/\s+/g, ' ');
    if (unitSet.has(norm)) {
      duplicateCount += 1;
      return;
    }
    unitSet.add(norm);
    seenTopicsInUnit.set(unit.id, unitSet);

    unit.topics.push({
      id: makeId('ctopic'),
      title: cleanTitle,
      subtopics: subtopics
        .map((s) => s.trim())
        .filter((s) => !isMeaninglessTopicTitle(s)),
      pageRef,
    });
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];

    // Capture explicit page markers emitted by the PDF extractor
    const pageMarker = line.match(/^\[\[PAGE\s+(\d+)\]\]$/i);
    if (pageMarker) {
      currentPage = Number(pageMarker[1]);
      continue;
    }

    // Capture explicit textbook/reference section end
    if (/^(?:text\s*books?|reference\s*books?|suggested\s*readings?|recommended\s*books?|bibliography)\s*[:–—-]?$/i.test(line)) {
      inTextbookSection = true;
      continue;
    }

    // Metadata headers (Subject:, Academic level:, Class:, Year:, Semester:)
    const subjectMatch = line.match(/^(?:subject|course(?:\s*name|\s*title)?)\s*[:–—-]\s*(.+)$/i);
    if (subjectMatch && subjectMatch[1].trim().length >= 2) {
      subject = subjectMatch[1].trim();
      continue;
    }

    const levelMatch = line.match(/^(?:academic\s*level|education\s*level|level)\s*[:–—-]\s*(.+)$/i);
    if (levelMatch) {
      const mapped = mapLevelGroupFromText(levelMatch[1].trim());
      if (mapped) academicLevelGroup = mapped;
      continue;
    }

    const yearMatch = line.match(/^(?:class\s*(?:or|\/)\s*year|class|year|grade)\s*[:–—-]\s*(.+)$/i);
    if (yearMatch && yearMatch[1].trim().length >= 1) {
      classOrYear = yearMatch[1].trim();
      if (!academicLevelGroup) {
        const mapped = mapLevelGroupFromText(yearMatch[1].trim());
        if (mapped) academicLevelGroup = mapped;
      }
      continue;
    }

    const semMatch = line.match(/^(?:semester|sem)\s*[:–—-]\s*(.+)$/i);
    if (semMatch && semMatch[1].trim().length >= 1) {
      semester = semMatch[1].trim();
      continue;
    }

    // Unit / Module / Chapter headings
    const unitMatch = line.match(
      /^((?:unit|module|chapter|section|యూనిట్|అధ్యాయం|इकाई|अध्याय)\s*[\dIVXivx]+)\s*(?:[:–—.-]\s*(.*))?$/i,
    );
    if (unitMatch) {
      inTextbookSection = false;
      const unitNumber = unitMatch[1].replace(/\s+/g, ' ').trim();
      const tail = (unitMatch[2] || '').trim();

      // Detect inline format "Unit 1: Matrices: Rank, Eigenvalues"
      let unitTitle = tail;
      let inlineTopics: string[] = [];
      const secondColon = tail.indexOf(':');
      if (secondColon > 1 && tail.slice(secondColon + 1).trim().length >= 2) {
        unitTitle = tail.slice(0, secondColon).trim();
        inlineTopics = tail
          .slice(secondColon + 1)
          .split(/[,;|]/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2);
      } else if (tail.includes(',')) {
        // e.g., "Unit 1: Differentiation, Chain Rule, Rolle's Theorem"
        const parts = tail.split(',').map((p) => p.trim()).filter((p) => p.length >= 2);
        if (parts.length >= 2) {
          unitTitle = '';
          inlineTopics = parts;
        }
      }

      const unitIdBase = makeSlugId('unit', `${unitNumber} ${unitTitle}`.trim());
      let uniqueUnitId = unitIdBase;
      let suffix = 2;
      while (units.some((u) => u.id === uniqueUnitId)) {
        uniqueUnitId = `${unitIdBase}-${suffix++}`;
      }

      currentUnit = {
        id: uniqueUnitId,
        unitNumber,
        unitTitle,
        topics: [],
      };
      units.push(currentUnit);

      for (const tp of inlineTopics) {
        addTopicToUnit(currentUnit, tp);
      }
      continue;
    }

    if (inTextbookSection || isNoiseLine(line)) continue;

    // Ignore pure title lines ending with "syllabus"
    if (/^[\w\s\-&()]+syllabus$/i.test(line) && !subject) {
      subject = line.replace(/\s*syllabus$/i, '').trim() || subject;
      continue;
    }

    const stripped = line.replace(/^(?:[-*•·]+|\d+[.)]\s*)/, '').trim();
    if (stripped.length < 2) {
      if (stripped.length > 0) filteredNoiseCount += 1;
      continue;
    }

    const unit = ensureCurrentUnit();
    // Split inline "Topic: subtopic1, subtopic2"
    const colonIdx = stripped.indexOf(':');
    if (colonIdx > 2 && stripped.slice(colonIdx + 1).trim().length >= 2 && !/^http/i.test(stripped)) {
      const topicTitle = stripped.slice(0, colonIdx).trim();
      const tail = stripped.slice(colonIdx + 1).trim();
      const subs = tail
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      addTopicToUnit(unit, topicTitle, subs);
    } else {
      addTopicToUnit(unit, stripped);
    }
  }

  // Keep any non-empty units (if a unit header had no children, promote its meaningful title as a single topic)
  const cleanUnits: CustomSyllabusUnitDraft[] = [];
  for (const u of units) {
    if (u.topics.length > 0) {
      cleanUnits.push(u);
    } else if (!isMeaninglessTopicTitle(u.unitTitle.trim())) {
      cleanUnits.push({
        ...u,
        topics: [{ id: makeId('ctopic'), title: u.unitTitle.trim(), subtopics: [], pageRef: currentPage }],
      });
    }
  }

  const totalTopics = cleanUnits.reduce((sum, u) => sum + u.topics.length, 0);
  if (totalTopics === 0) {
    return {
      extracted: false,
      subject,
      academicLevelGroup,
      classOrYear,
      semester,
      units: [],
      subjects: [],
      duplicateCount,
      filteredNoiseCount,
      notes: 'Could not detect any meaningful academic units or topics from this text. Add your units and topics manually below.',
    };
  }

  const singleSubjectDraft: MultiSubjectSyllabusDraft = {
    id: makeSlugId('subj', subject || 'syllabus'),
    subject: subject || 'Uploaded Syllabus',
    academicLevelGroup,
    classOrYear,
    semester,
    units: cleanUnits,
  };

  return {
    extracted: true,
    subject,
    academicLevelGroup,
    classOrYear,
    semester,
    units: cleanUnits,
    subjects: [singleSubjectDraft],
    duplicateCount,
    filteredNoiseCount,
    notes: `Detected ${cleanUnits.length} ${cleanUnits.length === 1 ? 'unit' : 'units'} and ${totalTopics} ${
      totalTopics === 1 ? 'topic' : 'topics'
    }${duplicateCount > 0 ? ` (${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} removed)` : ''}${
      filteredNoiseCount > 0 ? ` (${filteredNoiseCount} non-topic fragment${filteredNoiseCount === 1 ? '' : 's'} skipped)` : ''
    }. Review and edit before saving.`,
  };
}

/**
 * Splits a multi-subject syllabus PDF/text into separate Subject -> Unit -> Topic hierarchies
 * whenever multiple "Subject:" / "Course Title:" sections are detected.
 */
export function parseMultiSubjectSyllabusText(rawText: string): ParsedCustomSyllabusResult {
  const lines = rawText.split(/\r?\n/);
  const sections: string[][] = [];
  let current: string[] = [];
  let currentPageLine = '';
  let subjectHeadersSeen = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\[\[PAGE\s+\d+\]\]$/i.test(trimmed)) {
      currentPageLine = trimmed;
    }
    const isSubjectHeader = /^(?:subject|course(?:\s*name|\s*title)?)\s*[:–—-]\s*\S+/i.test(trimmed);
    if (isSubjectHeader) {
      if (subjectHeadersSeen >= 1 && current.length > 0) {
        sections.push(current);
        current = currentPageLine ? [currentPageLine] : [];
      }
      subjectHeadersSeen += 1;
    }
    current.push(line);
  }
  if (current.length > 0) sections.push(current);

  if (sections.length <= 1) {
    return parseCustomSyllabusText(rawText);
  }

  const parsedSubjects: MultiSubjectSyllabusDraft[] = [];
  let totalDupes = 0;
  let totalNoise = 0;
  let firstLevel: AcademicLevelGroup | null = null;
  let firstYear: string | null = null;
  let firstSem: string | null = null;

  for (const sec of sections) {
    const res = parseCustomSyllabusText(sec.join('\n'));
    totalDupes += res.duplicateCount;
    totalNoise += res.filteredNoiseCount ?? 0;
    if (!res.extracted || res.units.length === 0) continue;
    firstLevel = firstLevel ?? res.academicLevelGroup;
    firstYear = firstYear ?? res.classOrYear;
    firstSem = firstSem ?? res.semester;
    parsedSubjects.push({
      id: makeSlugId('subj', res.subject || `subject-${parsedSubjects.length + 1}`),
      subject: res.subject || `Subject ${parsedSubjects.length + 1}`,
      academicLevelGroup: res.academicLevelGroup ?? firstLevel,
      classOrYear: res.classOrYear ?? firstYear,
      semester: res.semester ?? firstSem,
      units: res.units,
    });
  }

  if (parsedSubjects.length === 0) {
    return parseCustomSyllabusText(rawText);
  }

  const totalUnits = parsedSubjects.reduce((s, x) => s + x.units.length, 0);
  const totalTopics = parsedSubjects.reduce(
    (s, x) => s + x.units.reduce((us, u) => us + u.topics.length, 0),
    0,
  );

  return {
    extracted: true,
    subject: parsedSubjects[0].subject,
    academicLevelGroup: firstLevel,
    classOrYear: firstYear,
    semester: firstSem,
    units: parsedSubjects[0].units,
    subjects: parsedSubjects,
    duplicateCount: totalDupes,
    filteredNoiseCount: totalNoise,
    notes: `Detected ${parsedSubjects.length} subjects, ${totalUnits} units, and ${totalTopics} topics. Review each subject before confirming.`,
  };
}

/**
 * Safely identifies and archives meaningless legacy topics (such as "x", "y", "values")
 * without deleting student quiz history or assessment records.
 */
export function auditAndRepairLegacyTopics(
  db: DatabaseSchema,
  studentId?: string,
): { archivedCount: number; archivedNames: string[]; flaggedSyllabusNodes: number } {
  if (!db.archivedLegacyTopics) db.archivedLegacyTopics = [];
  const archivedIds = new Set(db.archivedLegacyTopics.map((t) => t.id));
  const keptTopics = [];
  const archivedNames: string[] = [];
  let flaggedSyllabusNodes = 0;

  for (const topic of db.topics) {
    // Never touch built-in catalog topics (studentId is null/undefined)
    if (!topic.studentId) {
      keptTopics.push(topic);
      continue;
    }
    if (studentId && topic.studentId !== studentId) {
      keptTopics.push(topic);
      continue;
    }
    const hasResponses = db.assessmentResponses.some((r) => r.topicId === topic.id);
    if (!hasResponses && isMeaninglessTopicTitle(topic.name)) {
      if (!archivedIds.has(topic.id)) {
        db.archivedLegacyTopics.push(topic);
        archivedIds.add(topic.id);
        archivedNames.push(topic.name);
      }
      continue;
    }
    keptTopics.push(topic);
  }
  db.topics = keptTopics;

  for (const map of db.confirmedSyllabuses ?? []) {
    if (studentId && map.studentId !== studentId) continue;
    for (const node of map.topics) {
      if (isMeaninglessTopicTitle(node.topicTitle) && !node.flaggedForReview) {
        node.flaggedForReview = true;
        node.reviewReason =
          'This looks like a variable, symbol, or incomplete text fragment rather than a full syllabus topic. Please rename or remove it.';
        flaggedSyllabusNodes += 1;
      }
    }
  }

  return {
    archivedCount: archivedNames.length,
    archivedNames,
    flaggedSyllabusNodes,
  };
}

/**
 * Checks if a question strictly satisfies all quality criteria and has valid options/key.
 */
export function isQuestionStrictlyValid(q: Question, topicMap: Map<string, { id: string }>): boolean {
  if (!q || !q.id || !q.prompt || !q.prompt.trim()) return false;
  if (!q.topicId || !q.subject) return false;
  if (q.invalidReason) return false;
  if (isGenericPlaceholderQuestion(q)) return false;
  if (!q.hint || !q.hint.trim()) return false;
  if (!q.explanation || !q.explanation.trim()) return false;
  if (!q.correctAnswer || !q.correctAnswer.trim()) return false;
  if (!topicMap.has(q.topicId) && !q.syllabusId) return false;

  if (q.type === 'short_answer') {
    return q.correctAnswer.trim().length > 0;
  }
  if (!Array.isArray(q.options) || q.options.length < 2) return false;
  const labels = q.options.map((o) => (o.label || '').trim().toLowerCase());
  if (labels.some((l) => !l)) return false;
  if (new Set(labels).size < 2) return false;
  const corrNorm = q.correctAnswer.trim().toLowerCase();
  return q.options.some((o) => o.id.trim().toLowerCase() === corrNorm);
}

function getTopicAliasesForNode(map: ConfirmedSyllabusMap, node: SyllabusTopicNode): Set<string> {
  const aliases = new Set<string>([node.id, `syllabus:${map.id}:${node.id}`]);
  if (node.mappedTopicId) aliases.add(node.mappedTopicId);
  return aliases;
}

export function getValidQuestionsForSyllabusNode(
  db: DatabaseSchema,
  student: Student,
  map: ConfirmedSyllabusMap,
  node: SyllabusTopicNode,
): Question[] {
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));
  const aliases = getTopicAliasesForNode(map, node);
  const seen = new Set<string>();
  const matched: Question[] = [];

  for (const q of db.questions) {
    if (seen.has(q.id)) continue;
    if (!isQuestionStrictlyValid(q, topicMap)) continue;
    if (q.studentId && q.studentId !== student.id) continue;
    if (!subjectsMatch(q.subject, map.subject)) continue;
    if (!aliases.has(q.topicId)) continue;
    seen.add(q.id);
    matched.push(q);
  }
  return matched;
}

function computeNodeMastery(
  db: DatabaseSchema,
  studentId: string,
  aliases: Set<string>,
): {
  attempts: number;
  masteryPercent: number | null;
  masteryLabel: CustomSyllabusTopicView['masteryLabel'];
} {
  const resps = db.assessmentResponses.filter(
    (r) => r.studentId === studentId && aliases.has(r.topicId),
  );
  const independent = resps.filter((r) => !r.hintUsed);
  if (independent.length < 2) {
    return {
      attempts: resps.length,
      masteryPercent: null,
      masteryLabel: 'Not enough data',
    };
  }
  const correct = independent.filter((r) => r.isCorrect).length;
  const pct = Math.round((correct / independent.length) * 100);
  if (pct >= 80) return { attempts: resps.length, masteryPercent: pct, masteryLabel: 'Strong' };
  if (pct >= 60) return { attempts: resps.length, masteryPercent: pct, masteryLabel: 'Making progress' };
  return { attempts: resps.length, masteryPercent: pct, masteryLabel: 'Needs practice' };
}

export function buildCustomSyllabusSubjectViews(
  db: DatabaseSchema,
  student: Student,
  defaultLevelGroup: AcademicLevelGroup,
): CustomSyllabusSubjectView[] {
  const maps = (db.confirmedSyllabuses ?? [])
    .filter((m) => m.studentId === student.id)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  return maps.map((map) => {
    const subjectId = map.subjectId || makeSlugId('subj', map.subject);
    const unitsMap = new Map<string, CustomSyllabusUnitView>();

    for (const node of map.topics) {
      const unitNumber = (node.unit || 'Unit 1').trim();
      const unitTitle = (node.unitTitle || '').trim();
      const unitLabel = formatUnitLabel(unitNumber, unitTitle);
      const unitId = node.unitId || makeSlugId('unit', unitLabel);

      let unitView = unitsMap.get(unitId);
      if (!unitView) {
        unitView = {
          id: unitId,
          unitNumber,
          unitTitle,
          unitLabel,
          availableCount: 0,
          topics: [],
        };
        unitsMap.set(unitId, unitView);
      }

      const validQs = getValidQuestionsForSyllabusNode(db, student, map, node);
      const aliases = getTopicAliasesForNode(map, node);
      const mastery = computeNodeMastery(db, student.id, aliases);
      const canonicalId = node.mappedTopicId || node.id;

      // Resolve real question-generation status from stored generation jobs + actual valid count
      const job: QuestionGenerationJob | undefined = (db.questionGenerationJobs ?? []).find(
        (j) =>
          j.studentId === student.id &&
          j.syllabusId === map.id &&
          (j.topicId === canonicalId || j.topicId === node.id),
      );
      const generationTarget = job?.targetCount ?? 20;
      let generationStatus: TopicGenerationStatus = 'not_generated';
      if (job?.status === 'preparing') {
        generationStatus = 'preparing';
      } else if (validQs.length >= generationTarget) {
        generationStatus = 'ready';
      } else if (validQs.length > 0 && job?.status === 'failed') {
        generationStatus = 'partially_ready';
      } else if (validQs.length > 0) {
        generationStatus = job?.status === 'ready' ? 'ready' : validQs.length >= 5 ? 'ready' : 'partially_ready';
      } else if (job?.status === 'failed') {
        generationStatus = 'failed';
      }

      const topicView: CustomSyllabusTopicView = {
        id: canonicalId,
        nodeId: node.id,
        title: node.topicTitle,
        subtopics: node.subtopics ?? [],
        unitId,
        unitLabel,
        pageRef: node.pageRef ?? null,
        availableCount: validQs.length,
        hasQuestions: validQs.length > 0,
        generationStatus,
        generationTarget,
        generationError: job?.lastError ?? null,
        masteryPercent: mastery.masteryPercent,
        masteryLabel: mastery.masteryLabel,
        attempts: mastery.attempts,
        hasLessonContent: Boolean(node.hasContent || db.topics.find((t) => t.id === canonicalId)?.hasLessonContent),
      };

      unitView.topics.push(topicView);
      unitView.availableCount += validQs.length;
    }

    const units = Array.from(unitsMap.values());
    const availableCount = units.reduce((sum, u) => sum + u.availableCount, 0);
    const totalTopics = units.reduce((sum, u) => sum + u.topics.length, 0);

    return {
      id: map.id,
      syllabusId: map.id,
      groupId: map.groupId ?? null,
      subjectId,
      subject: map.subject,
      title: map.title || map.subject,
      academicLevelGroup: map.academicLevelGroup || defaultLevelGroup,
      classOrYear: map.classOrYear || student.semesterOrYear || '',
      semester: map.semester || '',
      sourceType: map.sourceType || 'manual',
      originalFileName: map.originalFileName ?? null,
      syllabusContent: map.originalLanguageText || '',
      units,
      totalTopics,
      availableCount,
      updatedAt: map.updatedAt,
    };
  });
}

export function difficultyToAdaptiveLevel(diff: DifficultyLevel): AdaptiveDifficultyLevel {
  if (diff === 'foundation') return 1;
  if (diff === 'core') return 3;
  return 4;
}

export function validateAndBuildManualQuestion(params: {
  student: Student;
  map: ConfirmedSyllabusMap;
  node: SyllabusTopicNode;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
  difficulty: DifficultyLevel;
  questionKind: 'conceptual' | 'numerical';
}): { question: Question } | { error: string } {
  const { student, map, node, prompt, options, correctIndex, explanation, hint, difficulty, questionKind } = params;

  const cleanPrompt = prompt.trim();
  if (cleanPrompt.length < 8) {
    return { error: 'Please write a clear question (at least 8 characters).' };
  }
  const cleanOpts = options.map((o) => o.trim());
  if (cleanOpts.length !== 4 || cleanOpts.some((o) => o.length === 0)) {
    return { error: 'Please fill in all 4 answer options.' };
  }
  if (new Set(cleanOpts.map((o) => o.toLowerCase())).size < 4) {
    return { error: 'All 4 answer options must be distinct.' };
  }
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    return { error: 'Select one valid correct answer option.' };
  }
  const cleanExp = explanation.trim();
  if (cleanExp.length < 10) {
    return { error: 'Please provide a simple explanation (at least 10 characters).' };
  }
  const cleanHint = hint.trim();
  if (cleanHint.length < 4) {
    return { error: 'Please add a short helpful hint.' };
  }

  const optionIds = ['a', 'b', 'c', 'd'];
  const canonicalTopicId = node.mappedTopicId || node.id;
  const unitLabel = formatUnitLabel(node.unit || 'Unit 1', node.unitTitle);
  const unitId = node.unitId || makeSlugId('unit', unitLabel);
  const subjectId = map.subjectId || makeSlugId('subj', map.subject);
  const diffLevel = difficultyToAdaptiveLevel(difficulty);
  const diffB = difficulty === 'foundation' ? -0.6 : difficulty === 'stretch' ? 0.75 : 0.05;

  const educationLevel = defaultEducationLevelForGroup(
    map.academicLevelGroup || 'btech',
    map.classOrYear || student.semesterOrYear || '',
  );

  const question: Question = {
    id: makeId('q-man'),
    educationLevels: Array.from(new Set<EducationLevel>([student.educationLevel, educationLevel])),
    subject: map.subject,
    subjectId,
    topicId: canonicalTopicId,
    topicName: node.topicTitle,
    unit: unitLabel,
    unitId,
    studentId: student.id,
    syllabusId: map.id,
    difficulty,
    difficultyLevel: diffLevel,
    difficultyB: diffB,
    discriminationA: 1.25,
    type: 'mcq',
    prompt: cleanPrompt,
    options: cleanOpts.map((label, idx) => ({ id: optionIds[idx], label })),
    correctAnswer: optionIds[correctIndex],
    hint: cleanHint,
    explanation: cleanExp,
    conceptTag: node.topicTitle,
    conceptId: makeSlugId('concept', node.topicTitle),
    sampleContent: false,
    source: 'manual',
    questionKind,
    syllabusReference: `${map.subject} · ${unitLabel}`,
    pageRef: node.pageRef ?? null,
    invalidReason: null,
  };

  if (isGenericPlaceholderQuestion(question)) {
    return { error: 'Question did not pass validation. Check that prompt and options are clear and distinct.' };
  }

  return { question };
}
