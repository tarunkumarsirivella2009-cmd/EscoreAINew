import type {
  DatabaseSchema,
  DifficultyLevel,
  Question,
  SmartTestDifficultyFilter,
  SmartTestOptionsPayload,
  SmartTestSubjectOption,
  SmartTestTopicOption,
  Student,
  Topic,
} from '../src/types/escore.ts';
import { findSyllabusNodeByAnyId, isGenericPlaceholderQuestion } from './questionRepair.ts';

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

export function subjectsMatch(a: string, b: string): boolean {
  const ka = normalizeKey(a);
  const kb = normalizeKey(b);
  if (ka === kb) return true;
  if ((ka === 'maths' || ka === 'mathematics') && (kb === 'maths' || kb === 'mathematics')) {
    return true;
  }
  return false;
}

function emptyDifficultyCounts(): Record<SmartTestDifficultyFilter, number> {
  return { mixed: 0, foundation: 0, core: 0, stretch: 0 };
}

function tallyByDifficulty(questions: Question[]): Record<SmartTestDifficultyFilter, number> {
  const counts = emptyDifficultyCounts();
  counts.mixed = questions.length;
  for (const q of questions) {
    if (q.difficulty === 'foundation') counts.foundation += 1;
    else if (q.difficulty === 'core') counts.core += 1;
    else if (q.difficulty === 'stretch') counts.stretch += 1;
  }
  return counts;
}

/**
 * Returns the deduplicated list of subjects scoped strictly to the active student profile
 * (their enrolled subjects plus any confirmed syllabus subject they uploaded).
 */
export function getStudentScopedSubjects(db: DatabaseSchema, student: Student): string[] {
  const seen = new Set<string>();
  const subjects: string[] = [];
  const add = (raw: string | undefined | null) => {
    const clean = (raw ?? '').trim();
    if (!clean) return;
    const key = normalizeKey(clean);
    if (seen.has(key)) return;
    seen.add(key);
    subjects.push(clean);
  };

  for (const s of student.subjects) add(s);
  for (const cs of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    add(cs.subject);
  }
  return subjects;
}

/**
 * Builds the set of canonical topic IDs linked to this student via confirmed or legacy syllabuses.
 */
function getStudentSyllabusTopicIds(db: DatabaseSchema, student: Student): Set<string> {
  const ids = new Set<string>();
  for (const syl of (db.syllabuses ?? []).filter((s) => s.studentId === student.id)) {
    for (const ch of syl.chapters) {
      if (ch.mappedTopicId) ids.add(ch.mappedTopicId);
    }
  }
  for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    for (const node of cmap.topics) {
      const canonicalId = node.mappedTopicId || node.id;
      ids.add(canonicalId);
      ids.add(node.id);
      ids.add(`syllabus:${cmap.id}:${node.id}`);
    }
  }
  return ids;
}

function isQuestionEligibleBase(
  q: Question,
  student: Student,
  syllabusTopicIds: Set<string>,
): boolean {
  if (q.invalidReason) return false;
  if (isGenericPlaceholderQuestion(q)) return false;
  // Isolate student-specific generated questions so one student's syllabus questions never leak to another
  if (q.studentId && q.studentId !== student.id) return false;
  const inSyllabus = syllabusTopicIds.has(q.topicId);
  return q.educationLevels.includes(student.educationLevel) || inSyllabus;
}

/**
 * Returns questions strictly eligible for a given student + subject (+ optional topicId).
 * Used identically by both the Smart Test Centre dropdown counts and the quiz/test selector.
 * Never falls back to unrelated subjects or unrelated topics.
 */
export function getStrictlyScopedQuestions(params: {
  db: DatabaseSchema;
  student: Student;
  subject: string;
  topicId?: string | null;
  difficulty?: SmartTestDifficultyFilter;
}): {
  questions: Question[];
  error: string | null;
} {
  const { db, student, subject, topicId = null, difficulty = 'mixed' } = params;
  const subjClean = subject.trim();
  const subjKey = normalizeKey(subjClean);
  const isAllSubjects = !subjClean || subjKey === 'all subjects';

  const studentSubjects = getStudentScopedSubjects(db, student);
  const syllabusTopicIds = getStudentSyllabusTopicIds(db, student);
  const topicMap = new Map<string, Topic>(db.topics.map((t) => [t.id, t]));

  // Validate specific subject belongs to student scope if provided
  if (!isAllSubjects && !studentSubjects.some((s) => subjectsMatch(s, subjClean))) {
    return {
      questions: [],
      error: `Subject "${subjClean}" does not belong to the active student profile.`,
    };
  }

  // Gather resolved topics for this student + subject to validate topicId strictly
  const validTopics = resolveTopicsForSubject(db, student, isAllSubjects ? 'All Subjects' : subjClean);
  const validTopicIds = new Set(validTopics.map((t) => t.id));

  let resolvedTopicAliases: Set<string> | null = null;
  const allowedSubjectsForAliases = new Set<string>();

  if (topicId) {
    const syllabusMatch = findSyllabusNodeByAnyId(db, topicId, student.id);
    const topicRecord = topicMap.get(topicId);

    if (syllabusMatch) {
      const canonicalId = syllabusMatch.node.mappedTopicId || syllabusMatch.node.id;
      const mappedCatalog = syllabusMatch.node.mappedTopicId
        ? topicMap.get(syllabusMatch.node.mappedTopicId)
        : null;
      const nodeSubject = mappedCatalog?.subject ?? syllabusMatch.map.subject;
      const matchesMapSubject = subjectsMatch(syllabusMatch.map.subject, subjClean);

      if (!isAllSubjects && !subjectsMatch(nodeSubject, subjClean) && !matchesMapSubject) {
        return {
          questions: [],
          error: `Topic "${syllabusMatch.node.topicTitle}" belongs to ${nodeSubject}, not ${subjClean}.`,
        };
      }
      if (!validTopicIds.has(canonicalId) && !validTopicIds.has(topicId)) {
        return {
          questions: [],
          error: `Topic "${syllabusMatch.node.topicTitle}" is not part of this student profile's ${subjClean} syllabus.`,
        };
      }
      resolvedTopicAliases = new Set([
        canonicalId,
        syllabusMatch.node.id,
        `syllabus:${syllabusMatch.map.id}:${syllabusMatch.node.id}`,
      ]);
      // Track mapped catalog subject so combined syllabus views (e.g. "Engineering Mathematics & Physics")
      // count the exact same questions as resolveTopicsForSubject.
      if (mappedCatalog && matchesMapSubject) {
        allowedSubjectsForAliases.add(mappedCatalog.subject);
      }
      if (matchesMapSubject) {
        allowedSubjectsForAliases.add(syllabusMatch.map.subject);
      }
    } else if (topicRecord) {
      if (!isAllSubjects && !subjectsMatch(topicRecord.subject, subjClean)) {
        return {
          questions: [],
          error: `Topic "${topicRecord.name}" belongs to ${topicRecord.subject}, not ${subjClean}.`,
        };
      }
      if (!validTopicIds.has(topicId)) {
        return {
          questions: [],
          error: `Topic "${topicRecord.name}" is not part of this student profile's ${subjClean} syllabus.`,
        };
      }
      resolvedTopicAliases = new Set([topicId]);
    } else {
      return {
        questions: [],
        error: 'The selected topic was not found in your active syllabus or subject catalog.',
      };
    }
  }

  // Filter questions strictly by scope using one unified rule
  const combinedMapAliases = new Set<string>();
  const combinedMapSubjects = new Set<string>();
  if (!isAllSubjects) {
    for (const cmap of (db.confirmedSyllabuses ?? []).filter(
      (m) => m.studentId === student.id && subjectsMatch(m.subject, subjClean),
    )) {
      for (const node of cmap.topics) {
        const canonicalId = node.mappedTopicId || node.id;
        combinedMapAliases.add(canonicalId);
        combinedMapAliases.add(node.id);
        combinedMapAliases.add(`syllabus:${cmap.id}:${node.id}`);
        if (node.mappedTopicId) {
          const mapped = topicMap.get(node.mappedTopicId);
          if (mapped) combinedMapSubjects.add(mapped.subject);
        }
      }
    }
  }

  const scoped = db.questions.filter((q) => {
    if (!isQuestionEligibleBase(q, student, syllabusTopicIds)) return false;

    if (resolvedTopicAliases) {
      if (!resolvedTopicAliases.has(q.topicId)) return false;
      if (isAllSubjects) return true;
      if (subjectsMatch(q.subject, subjClean)) return true;
      return Array.from(allowedSubjectsForAliases).some((s) => subjectsMatch(q.subject, s));
    }

    if (isAllSubjects) {
      return studentSubjects.some((s) => subjectsMatch(s, q.subject)) || syllabusTopicIds.has(q.topicId);
    }

    if (subjectsMatch(q.subject, subjClean)) return true;
    return (
      combinedMapAliases.has(q.topicId) &&
      Array.from(combinedMapSubjects).some((s) => subjectsMatch(q.subject, s))
    );
  });

  if (difficulty === 'mixed') {
    return { questions: scoped, error: null };
  }

  const byDiff = scoped.filter((q) => q.difficulty === (difficulty as DifficultyLevel));
  return { questions: byDiff, error: null };
}

/**
 * Merges confirmed syllabus topics with matching built-in catalog topics for a student & subject.
 * Strictly forbids cross-subject mixing and uses canonical IDs (`mappedTopicId || node.id`).
 */
export function resolveTopicsForSubject(
  db: DatabaseSchema,
  student: Student,
  subject: string,
): SmartTestTopicOption[] {
  const subjClean = subject.trim();
  const subjKey = normalizeKey(subjClean);
  const isAllSubjects = !subjClean || subjKey === 'all subjects';

  const studentSubjects = getStudentScopedSubjects(db, student);
  const topicMap = new Map<string, Topic>(db.topics.map((t) => [t.id, t]));
  const syllabusTopicIds = getStudentSyllabusTopicIds(db, student);

  const byId = new Map<string, SmartTestTopicOption>();

  const questionPoolForAliases = (aliases: Set<string>, topicSubject: string): Question[] => {
    return db.questions.filter((q) => {
      if (!aliases.has(q.topicId)) return false;
      if (!subjectsMatch(q.subject, topicSubject)) return false;
      return isQuestionEligibleBase(q, student, syllabusTopicIds);
    });
  };

  // 1. Built-in catalog topics matching subject & student education level (or linked via eligible shared question)
  const eligibleQuestionTopicIds = new Set<string>();
  for (const q of db.questions) {
    if (!isQuestionEligibleBase(q, student, syllabusTopicIds)) continue;
    const sm = isAllSubjects
      ? studentSubjects.some((s) => subjectsMatch(s, q.subject))
      : subjectsMatch(q.subject, subjClean);
    if (sm) eligibleQuestionTopicIds.add(q.topicId);
  }

  for (const t of db.topics) {
    // Skip per-student generated topics belonging to a different student
    if (t.studentId && t.studentId !== student.id) continue;
    const subjectMatches = isAllSubjects
      ? studentSubjects.some((s) => subjectsMatch(s, t.subject))
      : subjectsMatch(t.subject, subjClean);
    if (!subjectMatches) continue;
    if (
      !t.educationLevels.includes(student.educationLevel) &&
      !syllabusTopicIds.has(t.id) &&
      !eligibleQuestionTopicIds.has(t.id)
    ) {
      continue;
    }

    const qPool = questionPoolForAliases(new Set([t.id]), t.subject);
    byId.set(t.id, {
      id: t.id,
      name: t.name,
      subject: t.subject,
      unit: t.unit,
      source: t.syllabusId ? 'syllabus' : 'catalog',
      questionCount: qPool.length,
      difficultyCounts: tallyByDifficulty(qPool),
      hasQuestions: qPool.length > 0,
    });
  }

  // 2. Confirmed syllabus topics for this student (merged with catalog when mappedTopicId exists)
  for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    for (const node of cmap.topics) {
      if (node.mappedTopicId) {
        const mapped = topicMap.get(node.mappedTopicId);
        if (!mapped) continue;
        const subjectMatches = isAllSubjects
          ? true
          : subjectsMatch(mapped.subject, subjClean) || subjectsMatch(cmap.subject, subjClean);
        if (!subjectMatches) continue;

        const aliases = new Set([mapped.id, node.id, `syllabus:${cmap.id}:${node.id}`]);
        const qPool = db.questions.filter((q) => {
          if (!aliases.has(q.topicId)) return false;
          if (!subjectsMatch(q.subject, mapped.subject) && !subjectsMatch(q.subject, cmap.subject)) {
            return false;
          }
          return isQuestionEligibleBase(q, student, syllabusTopicIds);
        });
        const existing = byId.get(mapped.id);
        if (existing) {
          existing.source = 'merged';
          existing.unit = node.unit || existing.unit;
          existing.questionCount = qPool.length;
          existing.difficultyCounts = tallyByDifficulty(qPool);
          existing.hasQuestions = qPool.length > 0;
        } else {
          byId.set(mapped.id, {
            id: mapped.id,
            name: mapped.name,
            subject: mapped.subject,
            unit: node.unit,
            source: 'syllabus',
            questionCount: qPool.length,
            difficultyCounts: tallyByDifficulty(qPool),
            hasQuestions: qPool.length > 0,
          });
        }
      } else {
        // Custom syllabus topic strictly belongs to its parent syllabus subject using canonical node.id
        const subjectMatches = isAllSubjects ? true : subjectsMatch(cmap.subject, subjClean);
        if (!subjectMatches) continue;
        const canonicalId = node.id;
        const aliases = new Set([node.id, `syllabus:${cmap.id}:${node.id}`]);
        const qPool = questionPoolForAliases(aliases, cmap.subject);
        byId.set(canonicalId, {
          id: canonicalId,
          name: node.topicTitle,
          subject: cmap.subject,
          unit: node.unit,
          source: 'syllabus',
          questionCount: qPool.length,
          difficultyCounts: tallyByDifficulty(qPool),
          hasQuestions: qPool.length > 0,
        });
      }
    }
  }

  // 3. Legacy syllabus mapped topics belonging strictly to this student + subject
  for (const syl of (db.syllabuses ?? []).filter((s) => s.studentId === student.id)) {
    for (const ch of syl.chapters) {
      if (!ch.mappedTopicId) continue;
      const mapped = topicMap.get(ch.mappedTopicId);
      if (!mapped) continue;
      const subjectMatches = isAllSubjects ? true : subjectsMatch(mapped.subject, subjClean);
      if (!subjectMatches) continue;

      const existing = byId.get(mapped.id);
      if (existing) {
        if (existing.source === 'catalog') existing.source = 'merged';
      } else {
        const qPool = questionPoolForAliases(new Set([mapped.id]), mapped.subject);
        byId.set(mapped.id, {
          id: mapped.id,
          name: mapped.name,
          subject: mapped.subject,
          unit: mapped.unit,
          source: 'syllabus',
          questionCount: qPool.length,
          difficultyCounts: tallyByDifficulty(qPool),
          hasQuestions: qPool.length > 0,
        });
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const unitCmp = (a.unit || '').localeCompare(b.unit || '', undefined, { numeric: true });
    if (unitCmp !== 0) return unitCmp;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Resolves the complete cascading Smart Test Centre options for a student and selected subject.
 */
export function buildSmartTestOptions(
  db: DatabaseSchema,
  student: Student,
  requestedSubject?: string | null,
): SmartTestOptionsPayload {
  const subjectNames = getStudentScopedSubjects(db, student);
  const subjects: SmartTestSubjectOption[] = subjectNames.map((name) => {
    const subTopics = resolveTopicsForSubject(db, student, name);
    const { questions } = getStrictlyScopedQuestions({ db, student, subject: name, topicId: null, difficulty: 'mixed' });
    return {
      name,
      topicCount: subTopics.length,
      questionCount: questions.length,
      difficultyCounts: tallyByDifficulty(questions),
    };
  });

  const cleanRequested = (requestedSubject ?? '').trim();
  const isAll = normalizeKey(cleanRequested) === 'all subjects';
  const resolvedSubject = isAll
    ? 'All Subjects'
    : subjectNames.find((s) => subjectsMatch(s, cleanRequested)) ?? subjectNames[0] ?? '';

  const topics = resolvedSubject ? resolveTopicsForSubject(db, student, resolvedSubject) : [];
  const allQuestionsRes = resolvedSubject
    ? getStrictlyScopedQuestions({ db, student, subject: resolvedSubject, topicId: null, difficulty: 'mixed' })
    : { questions: [] as Question[], error: null };

  const allSubjectsQuestions = getStrictlyScopedQuestions({
    db,
    student,
    subject: 'All Subjects',
    topicId: null,
    difficulty: 'mixed',
  });

  return {
    studentScope: {
      studentId: student.id,
      name: student.name,
      educationLevel: student.educationLevel,
      streamOrBranch: student.streamOrBranch,
      semesterOrYear: student.semesterOrYear,
      boardOrUniversity: student.boardOrUniversity,
    },
    subjects,
    allSubjectsQuestionCount: allSubjectsQuestions.questions.length,
    allSubjectsDifficultyCounts: tallyByDifficulty(allSubjectsQuestions.questions),
    selectedSubject: resolvedSubject,
    topics,
    selectedSubjectDifficultyCounts: tallyByDifficulty(allQuestionsRes.questions),
  };
}
