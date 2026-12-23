import type {
  ConfirmedSyllabusMap,
  DatabaseSchema,
  LessonContent,
  Question,
  SyllabusTopicNode,
} from '../src/types/escore.ts';

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function isGenericPlaceholderQuestion(q: Question): boolean {
  const prompt = normalize(q.prompt || '');
  if (!prompt || prompt.length < 12) return true;

  const placeholderPromptPatterns = [
    /^which of the following best describes the core principle of\b/i,
    /^which statement best summarizes the topic\b/i,
    /^what is the main purpose of studying\b/i,
    /\bplaceholder question\b/i,
  ];
  if (placeholderPromptPatterns.some((rx) => rx.test(prompt))) return true;

  if (q.type === 'mcq') {
    const minOpts = q.source === 'gemini' ? 4 : 3;
    if (!Array.isArray(q.options) || q.options.length < minOpts) return true;
    const labels = q.options.map((o) => normalize(o.label));
    if (labels.some((l) => !l)) return true;
    if (new Set(labels).size < labels.length) return true;
    if (
      labels.some((l) =>
        /applies exclusively to static boundary conditions without feedback|eliminates all operational variables from the system model|calculates random empirical approximations/i.test(
          l,
        ),
      )
    ) {
      return true;
    }
    if (!q.options.some((o) => o.id.toLowerCase() === (q.correctAnswer || '').toLowerCase())) {
      return true;
    }
  }

  return false;
}

export function isGenericPlaceholderLesson(lesson: LessonContent | null | undefined): boolean {
  if (!lesson) return true;
  const sum = normalize(lesson.summary || '');
  if (!sum || sum.length < 25) return true;
  if (/^comprehensive learning module for .+ designed for academic mastery/i.test(sum)) return true;
  if (/^targeted review module for the selected academic topic/i.test(sum)) return true;
  if (/^placeholder lesson\b/i.test(sum)) return true;
  if (lesson.workedExample?.prompt && /^example problem: apply the core principles of .+ to determine the unknown parameters/i.test(lesson.workedExample.prompt)) {
    return true;
  }
  return false;
}

export function findSyllabusNodeByAnyId(
  db: DatabaseSchema,
  topicId: string,
  studentId?: string | null,
): { map: ConfirmedSyllabusMap; node: SyllabusTopicNode } | null {
  const cleanId = topicId.trim();
  const syllabuses = (db.confirmedSyllabuses ?? []).filter((m) => !studentId || m.studentId === studentId);
  for (const map of syllabuses) {
    for (const node of map.topics) {
      if (
        node.id === cleanId ||
        node.mappedTopicId === cleanId ||
        `syllabus:${map.id}:${node.id}` === cleanId
      ) {
        return { map, node };
      }
    }
  }
  return null;
}

function scoreTopicMatch(qText: string, topicTitle: string, subtopics: string[] = []): number {
  const text = normalize(qText);
  const title = normalize(topicTitle);
  if (!title) return 0;
  if (text.includes(title)) return 10;

  const words = Array.from(
    new Set(
      `${title} ${subtopics.join(' ')}`
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !['with', 'from', 'using', 'based', 'principles', 'theory', 'basics'].includes(w)),
    ),
  );
  if (words.length === 0) return 0;
  let hits = 0;
  for (const w of words) {
    if (text.includes(w)) hits += 1;
  }
  if (words.length === 1) return hits >= 1 ? 3 : 0;
  return hits >= 2 ? hits + 1 : 0;
}

/**
 * Validates and repairs question-to-topic relationships across the database without deleting student history.
 * - Removes generic placeholder questions from usable pools
 * - Repairs cross-subject mappedTopicId bleed on confirmed syllabuses
 * - Normalizes legacy `syllabus:<mapId>:<nodeId>` topic IDs to canonical node IDs
 * - Recovers missing/orphaned topic IDs only when a reliable same-subject topic match exists
 */
export function repairQuestionBank(db: DatabaseSchema): {
  removedPlaceholders: number;
  repairedLinks: number;
  flaggedInvalid: number;
} {
  let removedPlaceholders = 0;
  let repairedLinks = 0;
  let flaggedInvalid = 0;

  const studentIds = new Set(db.students.map((s) => s.id));
  db.topics = db.topics.filter((t) => !t.studentId || studentIds.has(t.studentId));
  db.questions = db.questions.filter((q) => !q.studentId || studentIds.has(q.studentId));

  const topicById = new Map(db.topics.map((t) => [t.id, t]));

  // 1. Clean any cross-subject or cross-student bleed in confirmedSyllabuses.mappedTopicId
  for (const cmap of db.confirmedSyllabuses ?? []) {
    const cmapSubj = normalize(cmap.subject);
    for (const node of cmap.topics) {
      if (node.mappedTopicId) {
        const mapped = topicById.get(node.mappedTopicId);
        const mappedSubj = mapped ? normalize(mapped.subject) : '';
        const wrongStudent = Boolean(mapped?.studentId && mapped.studentId !== cmap.studentId);
        const isMathMatch =
          (cmapSubj === 'maths' || cmapSubj === 'mathematics') &&
          (mappedSubj === 'maths' || mappedSubj === 'mathematics');
        const isCompositeMatch = Boolean(mappedSubj && cmapSubj.includes(mappedSubj));
        if (!mapped || wrongStudent || (mappedSubj !== cmapSubj && !isMathMatch && !isCompositeMatch)) {
          node.mappedTopicId = null;
          node.hasContent = false;
          repairedLinks += 1;
        }
      }
    }
  }

  // 2. Clean generic placeholder lessons in db.topics created by fallback stubs
  for (const topic of db.topics) {
    if (topic.hasLessonContent && isGenericPlaceholderLesson(topic.lesson)) {
      topic.lesson = null;
      topic.hasLessonContent = false;
    }
  }

  // 3. Filter out generic placeholder questions and repair valid ones
  const validQuestions: Question[] = [];
  for (const q of db.questions) {
    if (isGenericPlaceholderQuestion(q)) {
      removedPlaceholders += 1;
      continue;
    }

    // Ensure shared catalog questions (sampleContent === true) are never accidentally locked to one student
    if (q.sampleContent && q.studentId) {
      q.studentId = null;
      q.syllabusId = null;
      repairedLinks += 1;
    }

    const qSubj = normalize(q.subject);
    const syllabusMatch = q.topicId ? findSyllabusNodeByAnyId(db, q.topicId, q.studentId) : null;
    const catalogTopic = q.topicId ? topicById.get(q.topicId) : null;

    if (syllabusMatch) {
      const canonicalId = syllabusMatch.node.mappedTopicId || syllabusMatch.node.id;
      if (q.topicId !== canonicalId) {
        q.topicId = canonicalId;
        repairedLinks += 1;
      }
      if (!q.sampleContent) {
        if (!q.syllabusId) q.syllabusId = syllabusMatch.map.id;
        if (!q.studentId) q.studentId = syllabusMatch.map.studentId;
      }
      if (!q.unit) q.unit = syllabusMatch.node.unit;
      if (!q.topicName || q.topicName === 'Syllabus Topic') q.topicName = syllabusMatch.node.topicTitle;
      q.invalidReason = null;
      validQuestions.push(q);
      continue;
    }

    if (catalogTopic && normalize(catalogTopic.subject) === qSubj) {
      q.invalidReason = null;
      validQuestions.push(q);
      continue;
    }

    // Attempt reliable recovery if topicId is missing or mismatched
    const combinedText = `${q.topicName || ''} ${q.prompt} ${q.explanation || ''} ${q.conceptTag || ''}`;
    let bestScore = 0;
    let bestTopicId: string | null = null;
    let bestTopicName = q.topicName;
    let bestUnit = q.unit ?? null;
    let bestSyllabusId = q.syllabusId ?? null;
    let bestStudentId = q.studentId ?? null;

    for (const cmap of db.confirmedSyllabuses ?? []) {
      if (q.studentId && cmap.studentId !== q.studentId) continue;
      if (normalize(cmap.subject) !== qSubj) continue;
      for (const node of cmap.topics) {
        const s = scoreTopicMatch(combinedText, node.topicTitle, node.subtopics);
        if (s > bestScore) {
          bestScore = s;
          bestTopicId = node.mappedTopicId || node.id;
          bestTopicName = node.topicTitle;
          bestUnit = node.unit;
          bestSyllabusId = cmap.id;
          bestStudentId = cmap.studentId;
        }
      }
    }

    for (const t of db.topics) {
      if (normalize(t.subject) !== qSubj) continue;
      const s = scoreTopicMatch(combinedText, t.name);
      if (s > bestScore) {
        bestScore = s;
        bestTopicId = t.id;
        bestTopicName = t.name;
        bestUnit = t.unit;
      }
    }

    if (bestScore >= 3 && bestTopicId) {
      q.topicId = bestTopicId;
      q.topicName = bestTopicName;
      q.unit = bestUnit;
      if (bestSyllabusId) q.syllabusId = bestSyllabusId;
      if (bestStudentId) q.studentId = bestStudentId;
      q.invalidReason = null;
      repairedLinks += 1;
    } else {
      q.invalidReason = 'Unresolved or orphaned topic relationship';
      flaggedInvalid += 1;
    }
    validQuestions.push(q);
  }

  db.questions = validQuestions;
  return { removedPlaceholders, repairedLinks, flaggedInvalid };
}
