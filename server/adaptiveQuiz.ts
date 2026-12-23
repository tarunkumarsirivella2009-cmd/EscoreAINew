import type {
  AcademicLevelGroup,
  AdaptiveAcademicLevelOption,
  AdaptiveDifficultyLevel,
  AdaptiveDisplayDifficulty,
  AdaptiveQuizCatalogPayload,
  AdaptiveQuizConceptSummary,
  AdaptiveQuizDifficultyStep,
  AdaptiveQuizPublicQuestion,
  AdaptiveQuizResults,
  AdaptiveQuizResultsSummary,
  AdaptiveQuizSession,
  AdaptiveQuizSessionItem,
  AdaptiveQuizSessionSummary,
  AdaptiveQuizSubjectCard,
  AdaptiveQuizTopicCard,
  DatabaseSchema,
  EducationLevel,
  Question,
  QuizType,
  Student,
  Topic,
  WeakTopicPracticeItem,
} from '../src/types/escore.ts';
import { makeId } from './db.ts';
import { scheduleRevisionForTopic } from './engine.ts';
import { recordStreakActivity } from './intelligence.ts';
import { isGenericPlaceholderQuestion } from './questionRepair.ts';
import { subjectsMatch } from './smartTestOptions.ts';
import { isGeminiConfigured } from './mentor.ts';
import {
  buildCustomSyllabusSubjectViews,
  formatUnitLabel,
  makeSlugId,
} from './customSyllabus.ts';

export const ACADEMIC_LEVEL_GROUPS: AdaptiveAcademicLevelOption[] = [
  {
    id: 'preschool',
    label: 'Preschool',
    shortLabel: 'Preschool',
    description: 'Numbers, shapes, and playful early thinking.',
    educationLevels: ['Preschool', 'Kindergarten'],
  },
  {
    id: 'classes_1_5',
    label: 'Classes 1–5',
    shortLabel: '1–5',
    description: 'Core arithmetic, fractions, and everyday word problems.',
    educationLevels: ['Classes 1–5'],
  },
  {
    id: 'classes_6_10',
    label: 'Classes 6–10',
    shortLabel: '6–10',
    description: 'Algebra, geometry, trigonometry, and core science.',
    educationLevels: ['Classes 6–8', 'Classes 9–10'],
  },
  {
    id: 'intermediate',
    label: 'Intermediate / Classes 11–12',
    shortLabel: '11–12',
    description: 'Pre-calculus, calculus, and mechanics foundations.',
    educationLevels: ['Intermediate 1st Year', 'Intermediate 2nd Year'],
  },
  {
    id: 'btech',
    label: 'B.Tech',
    shortLabel: 'B.Tech',
    description: 'Engineering math, data structures, OS, and DBMS.',
    educationLevels: ['B.Tech 1st Year', 'B.Tech 2nd Year', 'B.Tech 3rd Year', 'B.Tech 4th Year'],
  },
];

export function mapEducationLevelToGroup(level: EducationLevel): AcademicLevelGroup {
  if (level === 'Preschool' || level === 'Kindergarten') return 'preschool';
  if (level === 'Classes 1–5') return 'classes_1_5';
  if (level === 'Classes 6–8' || level === 'Classes 9–10') return 'classes_6_10';
  if (level === 'Intermediate 1st Year' || level === 'Intermediate 2nd Year') return 'intermediate';
  return 'btech';
}

export function getLevelGroupConfig(group: AcademicLevelGroup): AdaptiveAcademicLevelOption {
  return ACADEMIC_LEVEL_GROUPS.find((g) => g.id === group) ?? ACADEMIC_LEVEL_GROUPS[2];
}

export function internalDifficultyName(
  level: AdaptiveDifficultyLevel,
): 'Foundation' | 'Easy' | 'Intermediate' | 'Advanced' | 'Challenge' {
  switch (level) {
    case 1:
      return 'Foundation';
    case 2:
      return 'Easy';
    case 3:
      return 'Intermediate';
    case 4:
      return 'Advanced';
    case 5:
      return 'Challenge';
  }
}

export function displayDifficultyLabel(level: AdaptiveDifficultyLevel): AdaptiveDisplayDifficulty {
  if (level <= 2) return 'Easy';
  if (level === 3) return 'Medium';
  return 'Challenging';
}

export function inferDifficultyLevel(q: Question): AdaptiveDifficultyLevel {
  if (q.difficultyLevel && q.difficultyLevel >= 1 && q.difficultyLevel <= 5) {
    return q.difficultyLevel;
  }
  if (q.difficultyB <= -1.0) return 1;
  if (q.difficultyB <= -0.35) return 2;
  if (q.difficultyB <= 0.35) return 3;
  if (q.difficultyB <= 0.9) return 4;
  return 5;
}

export function getConceptId(q: Question): string {
  if (q.conceptId && q.conceptId.trim()) return q.conceptId.trim();
  return (q.conceptTag || q.topicName || q.topicId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Validates that a question record has every required field and a sound answer key.
 * Rejects corrupted or placeholder questions before they can reach a student.
 */
export function isValidQuizQuestion(q: Question, topicMap: Map<string, Topic>): boolean {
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
  const distinctLabels = new Set(q.options.map((o) => (o.label || '').trim().toLowerCase()));
  if (distinctLabels.size < 2) return false;
  const corrNorm = q.correctAnswer.trim().toLowerCase();
  return q.options.some((o) => o.id.trim().toLowerCase() === corrNorm);
}

export function toPublicQuestion(q: Question): AdaptiveQuizPublicQuestion {
  const dl = inferDifficultyLevel(q);
  return {
    id: q.id,
    subject: q.subject,
    topicId: q.topicId,
    topicName: q.topicName,
    conceptId: getConceptId(q),
    conceptTag: q.conceptTag || q.topicName,
    difficultyLevel: dl,
    difficultyLabel: displayDifficultyLabel(dl),
    internalDifficultyName: internalDifficultyName(dl),
    type: q.type,
    prompt: q.prompt,
    visualAsset: q.visualAsset,
    visualAlt: q.visualAlt,
    options: q.options.map((o) => ({ id: o.id, label: o.label })),
    hint: q.hint,
    sampleContent: Boolean(q.sampleContent),
  };
}

function getIconKeyForTopic(subject: string, name: string): string {
  const key = `${subject} ${name}`.toLowerCase();
  if (/count|number|arith/.test(key)) return 'hash';
  if (/shape|pattern|triangle|geometry|coord/.test(key)) return 'shapes';
  if (/fraction|decimal/.test(key)) return 'pie';
  if (/linear|quadratic|equation|algebra|ap|progression/.test(key)) return 'variable';
  if (/trig/.test(key)) return 'compass';
  if (/stat|prob/.test(key)) return 'chart';
  if (/electric|ohm|circuit/.test(key)) return 'zap';
  if (/motion|force|kinemat|physics/.test(key)) return 'gauge';
  if (/diff|integral|calculus|eigen|vector/.test(key)) return 'sigma';
  if (/data structure|tree|algorithm|complexity/.test(key)) return 'git';
  if (/operating|deadlock|schedul/.test(key)) return 'cpu';
  if (/dbms|database|normaliz|key/.test(key)) return 'database';
  return 'book';
}

function getSubjectDescription(subject: string, group: AcademicLevelGroup): string {
  const key = subject.toLowerCase();
  if (key.includes('math')) {
    if (group === 'preschool') return 'Playful counting, shapes, and simple patterns.';
    if (group === 'classes_1_5') return 'Fractions, decimals, multiplication, and everyday problems.';
    if (group === 'classes_6_10') return 'Algebra, trigonometry, geometry, and statistics.';
    return 'Calculus, algebra, and problem-solving practice.';
  }
  if (key.includes('science')) return 'Electricity, circuits, and everyday physics concepts.';
  if (key.includes('physics')) return 'Motion, forces, and step-by-step numericals.';
  if (key.includes('data structure')) return 'Complexity analysis, trees, and core traversals.';
  if (key.includes('operating')) return 'Scheduling, deadlocks, and process coordination.';
  if (key.includes('dbms')) return 'Keys, normalization, and relational design.';
  return `Guided adaptive practice for ${subject}.`;
}

function getTopicShortDescription(topic: Topic): string {
  if (topic.lesson?.summary) {
    const first = topic.lesson.summary.split('. ')[0];
    return first.endsWith('.') ? first : `${first}.`;
  }
  return `Step-by-step questions covering ${topic.name}.`;
}

function getEligibleQuestionsForScope(params: {
  db: DatabaseSchema;
  student: Student;
  levelGroup: AcademicLevelGroup;
  subject?: string | null;
  topicId?: string | null;
  sourceMode?: 'catalog' | 'custom_syllabus';
  syllabusId?: string | null;
  unitId?: string | null;
  topicIds?: string[] | null;
}): Question[] {
  const {
    db,
    student,
    levelGroup,
    subject = null,
    topicId = null,
    sourceMode = 'catalog',
    syllabusId = null,
    unitId = null,
    topicIds = null,
  } = params;
  const groupCfg = getLevelGroupConfig(levelGroup);
  const groupLevels = new Set<EducationLevel>(groupCfg.educationLevels);
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));

  const studentSyllabusAliases = new Map<string, Set<string>>();
  for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    for (const node of cmap.topics) {
      const canonicalId = node.mappedTopicId || node.id;
      const set = new Set([canonicalId, node.id, `syllabus:${cmap.id}:${node.id}`]);
      studentSyllabusAliases.set(canonicalId, set);
      studentSyllabusAliases.set(node.id, set);
    }
  }

  let requestedAliases: Set<string> | null = null;
  const targetMap = syllabusId
    ? (db.confirmedSyllabuses ?? []).find((m) => m.id === syllabusId && m.studentId === student.id) ?? null
    : null;

  if (sourceMode === 'custom_syllabus' || syllabusId) {
    requestedAliases = new Set<string>();
    const chosenIdSet = topicIds && topicIds.length > 0 ? new Set(topicIds) : topicId ? new Set([topicId]) : null;
    if (targetMap) {
      for (const node of targetMap.topics) {
        const nodeLabel = formatUnitLabel(node.unit || 'Unit 1', node.unitTitle);
        const nodeUnitId = node.unitId || makeSlugId('unit', nodeLabel);
        const canonicalId = node.mappedTopicId || node.id;
        if (unitId && nodeUnitId !== unitId) continue;
        if (
          chosenIdSet &&
          !chosenIdSet.has(node.id) &&
          !chosenIdSet.has(canonicalId) &&
          !chosenIdSet.has(`syllabus:${targetMap.id}:${node.id}`)
        ) {
          continue;
        }
        requestedAliases.add(node.id);
        requestedAliases.add(canonicalId);
        requestedAliases.add(`syllabus:${targetMap.id}:${node.id}`);
      }
    } else if (chosenIdSet) {
      for (const id of chosenIdSet) {
        const found = studentSyllabusAliases.get(id);
        if (found) {
          for (const a of found) requestedAliases.add(a);
        } else {
          requestedAliases.add(id);
        }
      }
    }
  } else if (topicIds && topicIds.length > 0) {
    requestedAliases = new Set<string>();
    for (const id of topicIds) {
      const found = studentSyllabusAliases.get(id);
      if (found) {
        for (const a of found) requestedAliases.add(a);
      } else {
        requestedAliases.add(id);
      }
    }
  } else if (topicId) {
    requestedAliases = studentSyllabusAliases.get(topicId) ?? new Set([topicId]);
  }

  const seenIds = new Set<string>();
  const matched: Question[] = [];

  for (const q of db.questions) {
    if (seenIds.has(q.id)) continue;
    if (!isValidQuizQuestion(q, topicMap)) continue;
    if (q.studentId && q.studentId !== student.id) continue;

    if (sourceMode === 'custom_syllabus' || syllabusId) {
      if (!targetMap) continue;
      if (!subjectsMatch(q.subject, targetMap.subject)) continue;
      if (!requestedAliases || requestedAliases.size === 0 || !requestedAliases.has(q.topicId)) continue;
    } else {
      const inStudentSyllabus = studentSyllabusAliases.has(q.topicId);
      const inLevelGroup =
        Array.isArray(q.educationLevels) && q.educationLevels.some((lvl) => groupLevels.has(lvl));
      if (!inLevelGroup && !inStudentSyllabus) continue;

      if (subject && subject.trim() && subject.trim().toLowerCase() !== 'all subjects') {
        if (!subjectsMatch(q.subject, subject)) continue;
      }

      if (requestedAliases && !requestedAliases.has(q.topicId)) continue;
    }

    seenIds.add(q.id);
    matched.push(q);
  }

  return matched;
}

function computeTopicCardMastery(
  db: DatabaseSchema,
  studentId: string,
  topicId: string,
): {
  attempts: number;
  masteryPercent: number | null;
  masteryLabel: AdaptiveQuizTopicCard['masteryLabel'];
} {
  const resps = db.assessmentResponses.filter(
    (r) => r.studentId === studentId && r.topicId === topicId,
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

export function buildSessionSummary(session: AdaptiveQuizSession): AdaptiveQuizSessionSummary {
  return {
    id: session.id,
    studentId: session.studentId,
    sourceMode: session.sourceMode ?? 'catalog',
    syllabusId: session.syllabusId ?? null,
    unitId: session.unitId ?? null,
    unitLabel: session.unitLabel ?? null,
    topicIds: session.topicIds ?? null,
    levelGroup: session.levelGroup,
    subject: session.subject,
    topicId: session.topicId,
    topicName: session.topicName,
    totalQuestions: session.totalQuestions,
    answeredCount: session.items.length,
    currentQuestionNumber: Math.min(session.totalQuestions, session.items.length + 1),
    status: session.status,
    updatedAt: session.updatedAt,
  };
}

export function getActiveSessionsForStudent(
  db: DatabaseSchema,
  studentId: string,
): AdaptiveQuizSession[] {
  return (db.adaptiveQuizSessions ?? [])
    .filter(
      (s) =>
        s.studentId === studentId &&
        (s.status === 'active' || s.status === 'saved') &&
        Boolean(s.currentQuestionId),
    )
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function getRecentCompletedSessions(
  db: DatabaseSchema,
  studentId: string,
): AdaptiveQuizResultsSummary[] {
  return (db.adaptiveQuizSessions ?? [])
    .filter((s) => s.studentId === studentId && s.status === 'completed')
    .sort((a, b) => new Date(b.completedAt || b.updatedAt).getTime() - new Date(a.completedAt || a.updatedAt).getTime())
    .slice(0, 6)
    .map((s) => {
      const correct = s.items.filter((i) => i.status === 'correct').length;
      const incorrect = s.items.filter((i) => i.status === 'incorrect').length;
      const skipped = s.items.filter((i) => i.status === 'skipped').length;
      const total = Math.max(1, s.items.length);
      return {
        sessionId: s.id,
        subject: s.subject,
        topicId: s.topicId,
        topicName: s.topicName,
        totalQuestions: s.items.length,
        correctCount: correct,
        incorrectCount: incorrect,
        skippedCount: skipped,
        scorePercent: Math.round((correct / total) * 100),
        completedAt: s.completedAt || s.updatedAt,
      };
    });
}

export function buildAdaptiveQuizCatalog(
  db: DatabaseSchema,
  student: Student,
  requestedGroup?: AcademicLevelGroup | null,
): AdaptiveQuizCatalogPayload {
  const defaultLevelGroup = mapEducationLevelToGroup(student.educationLevel);
  const selectedLevelGroup =
    requestedGroup && ACADEMIC_LEVEL_GROUPS.some((g) => g.id === requestedGroup)
      ? requestedGroup
      : defaultLevelGroup;
  const groupCfg = getLevelGroupConfig(selectedLevelGroup);
  const groupLevels = new Set<EducationLevel>(groupCfg.educationLevels);

  // Collect topics belonging to this academic level group (plus student's own confirmed syllabus topics if viewing their default group)
  const topicCardMap = new Map<string, AdaptiveQuizTopicCard>();
  const validLevelQuestions = getEligibleQuestionsForScope({
    db,
    student,
    levelGroup: selectedLevelGroup,
  });

  const questionsByTopic = new Map<string, Question[]>();
  for (const q of validLevelQuestions) {
    const list = questionsByTopic.get(q.topicId) ?? [];
    list.push(q);
    questionsByTopic.set(q.topicId, list);
  }

  for (const t of db.topics) {
    if (t.studentId && t.studentId !== student.id) continue;
    const levelMatch = t.educationLevels.some((lvl) => groupLevels.has(lvl));
    if (!levelMatch) continue;
    const qs = questionsByTopic.get(t.id) ?? [];
    const mastery = computeTopicCardMastery(db, student.id, t.id);
    topicCardMap.set(t.id, {
      id: t.id,
      name: t.name,
      subject: t.subject,
      unit: t.unit,
      description: getTopicShortDescription(t),
      iconKey: getIconKeyForTopic(t.subject, t.name),
      availableCount: qs.length,
      hasQuestions: qs.length > 0,
      masteryPercent: mastery.masteryPercent,
      masteryLabel: mastery.masteryLabel,
      attempts: mastery.attempts,
      sampleContent: t.sampleContent,
      hasLessonContent: t.hasLessonContent,
      source: t.syllabusId ? 'syllabus' : 'catalog',
    });
  }

  // Include confirmed syllabus topics for the student's own level group
  if (selectedLevelGroup === defaultLevelGroup) {
    for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
      for (const node of cmap.topics) {
        const canonicalId = node.mappedTopicId || node.id;
        if (topicCardMap.has(canonicalId)) continue;
        const qs = questionsByTopic.get(canonicalId) ?? questionsByTopic.get(node.id) ?? [];
        const mastery = computeTopicCardMastery(db, student.id, canonicalId);
        topicCardMap.set(canonicalId, {
          id: canonicalId,
          name: node.topicTitle,
          subject: cmap.subject,
          unit: node.unit,
          description:
            node.subtopics.length > 0
              ? `Covers ${node.subtopics.slice(0, 3).join(', ')}.`
              : `From your confirmed ${cmap.subject} syllabus.`,
          iconKey: getIconKeyForTopic(cmap.subject, node.topicTitle),
          availableCount: qs.length,
          hasQuestions: qs.length > 0,
          masteryPercent: mastery.masteryPercent,
          masteryLabel: mastery.masteryLabel,
          attempts: mastery.attempts,
          sampleContent: false,
          hasLessonContent: Boolean(node.hasContent),
          source: 'syllabus',
        });
      }
    }
  }

  const subjectsMap = new Map<string, AdaptiveQuizSubjectCard>();
  for (const card of topicCardMap.values()) {
    const key = card.subject.toLowerCase();
    const existing = subjectsMap.get(key) ?? {
      id: key.replace(/[^a-z0-9]+/g, '-'),
      name: card.subject,
      description: getSubjectDescription(card.subject, selectedLevelGroup),
      iconKey: getIconKeyForTopic(card.subject, card.subject),
      availableCount: 0,
      topicCount: 0,
      topics: [],
    };
    existing.topics.push(card);
    existing.topicCount += 1;
    existing.availableCount += card.availableCount;
    subjectsMap.set(key, existing);
  }

  const subjects = Array.from(subjectsMap.values())
    .map((s) => ({
      ...s,
      topics: s.topics.sort((a, b) => Number(b.hasQuestions) - Number(a.hasQuestions) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.availableCount - a.availableCount || a.name.localeCompare(b.name));

  const customSyllabuses = buildCustomSyllabusSubjectViews(db, student, defaultLevelGroup);
  const weakTopics = computeWeakTopicsForStudent(db, student, selectedLevelGroup, customSyllabuses);
  const active = getActiveSessionsForStudent(db, student.id)[0] ?? null;

  return {
    studentId: student.id,
    defaultLevelGroup,
    selectedLevelGroup,
    levelGroups: ACADEMIC_LEVEL_GROUPS,
    subjects,
    customSyllabuses,
    weakTopics,
    aiConfigured: isGeminiConfigured(),
    activeSession: active ? buildSessionSummary(active) : null,
    recentResults: getRecentCompletedSessions(db, student.id),
    hasSampleNotice: validLevelQuestions.some((q) => q.sampleContent),
  };
}

/**
 * Surfaces real weak topics strictly grounded in the student's actual past responses
 * (>= 2 independent attempts with accuracy < 65%, OR unresolved mistakes in mistakeNotebook).
 * Never fabricates weak topics when no history exists.
 */
export function computeWeakTopicsForStudent(
  db: DatabaseSchema,
  student: Student,
  levelGroup: AcademicLevelGroup,
  customSyllabuses: ReturnType<typeof buildCustomSyllabusSubjectViews>,
): WeakTopicPracticeItem[] {
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));
  const stats = new Map<
    string,
    { topicId: string; topicName: string; subject: string; attempts: number; correct: number; mistakes: number }
  >();

  for (const r of db.assessmentResponses) {
    if (r.studentId !== student.id || r.hintUsed) continue;
    const entry = stats.get(r.topicId) ?? {
      topicId: r.topicId,
      topicName: r.topicName,
      subject: r.subject,
      attempts: 0,
      correct: 0,
      mistakes: 0,
    };
    entry.attempts += 1;
    if (r.isCorrect) entry.correct += 1;
    stats.set(r.topicId, entry);
  }

  for (const m of db.mistakeNotebook) {
    if (m.studentId !== student.id || m.resolved) continue;
    const entry = stats.get(m.topicId) ?? {
      topicId: m.topicId,
      topicName: m.topicName,
      subject: m.subject,
      attempts: 0,
      correct: 0,
      mistakes: 0,
    };
    entry.mistakes += 1;
    stats.set(m.topicId, entry);
  }

  const weakItems: WeakTopicPracticeItem[] = [];
  for (const entry of stats.values()) {
    const acc = entry.attempts >= 2 ? Math.round((entry.correct / entry.attempts) * 100) : null;
    const isWeak = (acc !== null && acc < 65) || entry.mistakes > 0;
    if (!isWeak) continue;

    // Resolve whether this belongs to a custom syllabus or the catalog
    let matchedSyllabusId: string | null = null;
    let sourceMode: 'catalog' | 'custom_syllabus' = 'catalog';
    let availableCount = 0;

    for (const cs of customSyllabuses) {
      const foundTopic = cs.units
        .flatMap((u) => u.topics)
        .find((t) => t.id === entry.topicId || t.nodeId === entry.topicId);
      if (foundTopic) {
        matchedSyllabusId = cs.syllabusId;
        sourceMode = 'custom_syllabus';
        availableCount = foundTopic.availableCount;
        break;
      }
    }

    if (!matchedSyllabusId) {
      availableCount = db.questions.filter(
        (q) =>
          q.topicId === entry.topicId &&
          isValidQuizQuestion(q, topicMap) &&
          (!q.studentId || q.studentId === student.id),
      ).length;
    }

    // Ignore archived/empty topics only if there's no way to practice them, OR keep with 0 count honestly
    if (availableCount === 0 && entry.attempts === 0) continue;

    weakItems.push({
      topicId: entry.topicId,
      topicName: entry.topicName,
      subject: entry.subject,
      sourceMode,
      syllabusId: matchedSyllabusId,
      accuracyPercent: acc,
      attempts: entry.attempts,
      unresolvedMistakes: entry.mistakes,
      availableCount,
    });
  }

  void levelGroup;
  return weakItems.sort(
    (a, b) =>
      b.unresolvedMistakes - a.unresolvedMistakes ||
      (a.accuracyPercent ?? 100) - (b.accuracyPercent ?? 100) ||
      b.availableCount - a.availableCount,
  );
}

/**
 * Determines a gentle starting difficulty level (1-3) from reliable prior independent history.
 * Never starts a student at Advanced (4) or Challenge (5).
 */
export function computeStartingDifficultyLevel(
  db: DatabaseSchema,
  studentId: string,
  subject: string,
  topicId: string | null,
  topicIds?: string[] | null,
): AdaptiveDifficultyLevel {
  const idSet = topicIds && topicIds.length > 0 ? new Set(topicIds) : null;
  const relevant = db.assessmentResponses.filter((r) => {
    if (r.studentId !== studentId) return false;
    if (r.hintUsed) return false;
    if (idSet) return idSet.has(r.topicId);
    if (topicId) return r.topicId === topicId;
    return subjectsMatch(r.subject, subject);
  });

  if (relevant.length < 2) return 1; // Beginner-friendly Foundation when no reliable history exists
  const recent = relevant.slice(-6);
  const acc = recent.filter((r) => r.isCorrect).length / recent.length;
  if (acc >= 0.75) return 3; // Intermediate
  if (acc >= 0.45) return 2; // Easy
  return 1; // Foundation
}

/**
 * Rule-based adaptive next question selector:
 * 1. Never repeats a question already used in the session.
 * 2. Never substitutes a question from an unrelated subject or topic.
 * 3. After an incorrect answer, prioritizes a follow-up question from the struggling concept at equal/lower difficulty.
 * 4. Otherwise selects the question whose difficulty level (1..5) is closest to targetDifficulty.
 */
export function selectNextRuleBasedQuestion(params: {
  pool: Question[];
  usedQuestionIds: string[];
  targetDifficulty: AdaptiveDifficultyLevel;
  strugglingConceptIds: string[];
  preferEasierConceptFollowUp: boolean;
}): Question | null {
  const { pool, usedQuestionIds, targetDifficulty, strugglingConceptIds, preferEasierConceptFollowUp } = params;
  const used = new Set(usedQuestionIds);
  const remaining = pool.filter((q) => !used.has(q.id));
  if (remaining.length === 0) return null;

  const struggleSet = new Set(strugglingConceptIds);

  const scored = remaining.map((q) => {
    const qLevel = inferDifficultyLevel(q);
    const conceptId = getConceptId(q);
    const isStrugglingConcept = struggleSet.has(conceptId);
    const dist = Math.abs(qLevel - targetDifficulty);

    // Lower score = better match
    let penalty = dist * 10;

    // Slight preference to avoid jumping abruptly upward (> +1)
    if (qLevel - targetDifficulty >= 2) {
      penalty += 18;
    }

    // Prioritize follow-up questions on concepts the student just struggled with
    if (isStrugglingConcept) {
      if (preferEasierConceptFollowUp && qLevel <= targetDifficulty) {
        penalty -= 14;
      } else {
        penalty -= 6;
      }
    }

    return { q, qLevel, penalty };
  });

  scored.sort((a, b) => a.penalty - b.penalty || a.qLevel - b.qLevel || a.q.id.localeCompare(b.q.id));
  return scored[0]?.q ?? null;
}

export function createAdaptiveQuizSession(params: {
  db: DatabaseSchema;
  student: Student;
  levelGroup: AcademicLevelGroup;
  subject: string;
  topicId: string | null;
  totalQuestions: number;
  sourceMode?: 'catalog' | 'custom_syllabus';
  quizType?: QuizType;
  syllabusId?: string | null;
  subjectId?: string | null;
  unitId?: string | null;
  unitLabel?: string | null;
  topicIds?: string[] | null;
}): { session: AdaptiveQuizSession; currentQuestion: AdaptiveQuizPublicQuestion } | { error: string; availableCount: number } {
  const {
    db,
    student,
    levelGroup,
    subject,
    topicId,
    totalQuestions,
    sourceMode = 'catalog',
    quizType = 'adaptive',
    syllabusId = null,
    subjectId = null,
    unitId = null,
    unitLabel = null,
    topicIds = null,
  } = params;

  const normalizedTopicIds = topicIds && topicIds.length > 0 ? Array.from(new Set(topicIds)) : null;
  const effectiveTopicId = normalizedTopicIds && normalizedTopicIds.length === 1 ? normalizedTopicIds[0] : topicId;

  const pool = getEligibleQuestionsForScope({
    db,
    student,
    levelGroup,
    subject,
    topicId: effectiveTopicId,
    sourceMode,
    syllabusId,
    unitId,
    topicIds: normalizedTopicIds,
  });

  if (pool.length === 0) {
    return {
      error:
        sourceMode === 'custom_syllabus' || syllabusId
          ? 'No valid practice questions exist for this selection yet. Generate questions with AI or add questions manually before starting.'
          : 'No practice questions are available for this topic yet. Please select another topic.',
      availableCount: 0,
    };
  }

  const clampedTotal = Math.min(totalQuestions, pool.length);
  const startingLevel = computeStartingDifficultyLevel(db, student.id, subject, effectiveTopicId, normalizedTopicIds);

  const firstQuestion = selectNextRuleBasedQuestion({
    pool,
    usedQuestionIds: [],
    targetDifficulty: startingLevel,
    strugglingConceptIds: [],
    preferEasierConceptFollowUp: false,
  });

  if (!firstQuestion) {
    return {
      error: 'No practice questions are available for this topic yet. Please select another topic.',
      availableCount: 0,
    };
  }

  const topicObj = effectiveTopicId ? db.topics.find((t) => t.id === effectiveTopicId) : null;
  const sylNodeName = effectiveTopicId
    ? (db.confirmedSyllabuses ?? [])
        .filter((m) => m.studentId === student.id)
        .flatMap((m) => m.topics)
        .find((n) => n.id === effectiveTopicId || n.mappedTopicId === effectiveTopicId)?.topicTitle
    : null;

  let resolvedTopicName = topicObj?.name ?? sylNodeName ?? `All ${subject} Topics`;
  if (sourceMode === 'custom_syllabus' || syllabusId) {
    if (normalizedTopicIds && normalizedTopicIds.length === 1) {
      resolvedTopicName = sylNodeName ?? topicObj?.name ?? firstQuestion.topicName;
    } else if (normalizedTopicIds && normalizedTopicIds.length > 1) {
      resolvedTopicName = unitLabel
        ? `${unitLabel} (${normalizedTopicIds.length} topics)`
        : `${normalizedTopicIds.length} Selected Topics`;
    } else if (unitLabel) {
      resolvedTopicName = unitLabel;
    } else {
      resolvedTopicName = `Entire ${subject} Syllabus`;
    }
  }

  const now = new Date().toISOString();
  const firstLevel = inferDifficultyLevel(firstQuestion);

  db.adaptiveQuizSessions = db.adaptiveQuizSessions ?? [];

  // Mark any previously active/saved session for this student as saved so resume stays predictable
  for (const existing of db.adaptiveQuizSessions) {
    if (existing.studentId === student.id && existing.status === 'active') {
      existing.status = 'saved';
      existing.updatedAt = now;
    }
  }

  const session: AdaptiveQuizSession = {
    id: makeId('aq'),
    studentId: student.id,
    sourceMode,
    quizType,
    syllabusId,
    subjectId,
    unitId,
    unitLabel,
    topicIds: normalizedTopicIds,
    levelGroup,
    subject,
    topicId: effectiveTopicId,
    topicName: resolvedTopicName,
    totalQuestions: clampedTotal,
    status: 'active',
    currentDifficultyLevel: firstLevel,
    startingDifficultyLevel: startingLevel,
    consecutiveIndependentCorrect: 0,
    strugglingConceptIds: [],
    questionSequence: [firstQuestion.id],
    currentQuestionId: firstQuestion.id,
    currentHintUsed: false,
    items: [],
    difficultyProgression: [
      {
        questionNumber: 1,
        difficultyLevel: firstLevel,
        difficultyLabel: displayDifficultyLabel(firstLevel),
        status: 'current',
      },
    ],
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };

  db.adaptiveQuizSessions.unshift(session);

  return { session, currentQuestion: toPublicQuestion(firstQuestion) };
}

export function computeAdaptiveQuizResults(session: AdaptiveQuizSession): AdaptiveQuizResults {
  const correctCount = session.items.filter((i) => i.status === 'correct').length;
  const incorrectCount = session.items.filter((i) => i.status === 'incorrect').length;
  const skippedCount = session.items.filter((i) => i.status === 'skipped').length;
  const attemptedCount = correctCount + incorrectCount;
  const hintUsedCount = session.items.filter((i) => i.hintUsed).length;
  const totalQuestions = session.items.length;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const timeTakenSec = session.items.reduce((sum, i) => sum + (i.responseTimeSec || 0), 0);

  // Aggregate by conceptId honestly (never claim mastery from 1 correct answer)
  const conceptMap = new Map<string, AdaptiveQuizConceptSummary>();
  for (const item of session.items) {
    const existing = conceptMap.get(item.conceptId) ?? {
      conceptId: item.conceptId,
      conceptName: item.conceptTag,
      topicId: item.topicId,
      topicName: item.topicName,
      subject: item.subject,
      attempted: 0,
      correct: 0,
      independentAttempts: 0,
      independentCorrect: 0,
      hintUsedCount: 0,
      skippedCount: 0,
      accuracyPercent: null,
      status: 'not_enough_data' as const,
      statusLabel: 'Not enough data',
    };

    if (item.status === 'skipped') {
      existing.skippedCount += 1;
    } else {
      existing.attempted += 1;
      if (item.hintUsed) existing.hintUsedCount += 1;
      if (item.status === 'correct') existing.correct += 1;
      if (!item.hintUsed) {
        existing.independentAttempts += 1;
        if (item.status === 'correct') existing.independentCorrect += 1;
      }
    }
    conceptMap.set(item.conceptId, existing);
  }

  const strongConcepts: AdaptiveQuizConceptSummary[] = [];
  const weakConcepts: AdaptiveQuizConceptSummary[] = [];
  const developingConcepts: AdaptiveQuizConceptSummary[] = [];

  for (const c of conceptMap.values()) {
    if (c.attempted > 0) {
      c.accuracyPercent = Math.round((c.correct / c.attempted) * 100);
    }

    if (c.attempted > 0 && c.correct < c.attempted) {
      c.status = 'needs_improvement';
      c.statusLabel = 'Needs improvement';
      weakConcepts.push(c);
    } else if (c.independentAttempts >= 2 && c.independentCorrect / c.independentAttempts >= 0.75) {
      c.status = 'strong';
      c.statusLabel = 'Strong';
      strongConcepts.push(c);
    } else {
      c.status = 'not_enough_data';
      c.statusLabel = c.hintUsedCount > 0 ? 'Practiced with hints' : 'Not enough data';
      developingConcepts.push(c);
    }
  }

  const recommendations: AdaptiveQuizResults['recommendations'] = [];
  const seenRecTopics = new Set<string>();
  for (const wc of weakConcepts) {
    if (seenRecTopics.has(wc.topicId)) continue;
    seenRecTopics.add(wc.topicId);
    recommendations.push({
      type: 'learn',
      title: `Review ${wc.topicName}`,
      description: `Take a quick look at the explanation for ${wc.conceptName}, then try a shorter follow-up quiz.`,
      topicId: wc.topicId,
      subject: wc.subject,
    });
  }
  if (recommendations.length === 0 && session.topicId) {
    recommendations.push({
      type: 'practice',
      title: `Keep building confidence in ${session.topicName}`,
      description:
        strongConcepts.length > 0
          ? 'You did well here. Try another round with a slightly longer practice set when you are ready.'
          : 'Try a few more independent questions so we can confirm your understanding.',
      topicId: session.topicId,
      subject: session.subject,
    });
  }

  return {
    sessionId: session.id,
    sourceMode: session.sourceMode ?? 'catalog',
    quizType: session.quizType ?? 'adaptive',
    syllabusId: session.syllabusId ?? null,
    unitId: session.unitId ?? null,
    unitLabel: session.unitLabel ?? null,
    topicIds: session.topicIds ?? null,
    subject: session.subject,
    topicId: session.topicId,
    topicName: session.topicName,
    levelGroup: session.levelGroup,
    totalQuestions,
    attemptedCount,
    correctCount,
    incorrectCount,
    skippedCount,
    hintUsedCount,
    scorePercent,
    timeTakenSec,
    strongConcepts,
    weakConcepts,
    developingConcepts,
    difficultyProgression: session.difficultyProgression.filter((step) => step.status !== 'current'),
    recommendations,
    reviewItems: session.items,
    completedAt: session.completedAt || session.updatedAt,
  };
}

export function submitAdaptiveQuizAnswer(params: {
  db: DatabaseSchema;
  session: AdaptiveQuizSession;
  student: Student;
  questionId: string;
  selectedAnswer: string;
  skipped: boolean;
  hintUsed: boolean;
  responseTimeSec: number;
}): {
  item: AdaptiveQuizSessionItem;
  session: AdaptiveQuizSession;
  finished: boolean;
  nextQuestion: AdaptiveQuizPublicQuestion | null;
  nextDifficultyLabel: AdaptiveDisplayDifficulty;
  easierFollowUpQueued: boolean;
  results: AdaptiveQuizResults | null;
  duplicate?: boolean;
} {
  const { db, session, student, questionId, selectedAnswer, skipped, hintUsed, responseTimeSec } = params;

  // Duplicate submission guard — return the already-recorded item safely without double-counting
  const existingItem = session.items.find((i) => i.questionId === questionId);
  if (existingItem) {
    const nextQ = session.currentQuestionId
      ? db.questions.find((q) => q.id === session.currentQuestionId) ?? null
      : null;
    const finished = session.status === 'completed' || !nextQ;
    return {
      item: existingItem,
      session,
      finished,
      nextQuestion: finished ? null : toPublicQuestion(nextQ),
      nextDifficultyLabel: displayDifficultyLabel(session.currentDifficultyLevel),
      easierFollowUpQueued: false,
      results: finished ? computeAdaptiveQuizResults(session) : null,
      duplicate: true,
    };
  }

  const question = db.questions.find((q) => q.id === questionId);
  if (!question) {
    throw new Error('Question not found.');
  }

  const qLevel = inferDifficultyLevel(question);
  const conceptId = getConceptId(question);
  const effectiveHintUsed = Boolean(hintUsed || session.currentHintUsed);
  const cleanSel = selectedAnswer.trim();
  const cleanCorr = question.correctAnswer.trim();

  const isNumeric =
    question.type === 'short_answer' &&
    cleanSel !== '' &&
    !Number.isNaN(Number(cleanSel)) &&
    !Number.isNaN(Number(cleanCorr));
  const isCorrect =
    !skipped &&
    (isNumeric
      ? Math.abs(Number(cleanSel) - Number(cleanCorr)) <= 0.01
      : cleanSel.toLowerCase() === cleanCorr.toLowerCase());

  const status: AdaptiveQuizSessionItem['status'] = skipped
    ? 'skipped'
    : isCorrect
    ? 'correct'
    : 'incorrect';

  const chosenOpt = question.options.find((o) => o.id.toLowerCase() === cleanSel.toLowerCase());
  const correctOpt = question.options.find((o) => o.id.toLowerCase() === cleanCorr.toLowerCase());
  const topicRecord = db.topics.find((t) => t.id === question.topicId);
  const workedExampleText = topicRecord?.lesson?.workedExample
    ? `${topicRecord.lesson.workedExample.prompt} → ${topicRecord.lesson.workedExample.answer}`
    : question.questionKind === 'numerical' && question.explanation
    ? `Step-by-step solution: ${question.explanation}`
    : null;

  const now = new Date().toISOString();
  const questionNumber = session.items.length + 1;

  const item: AdaptiveQuizSessionItem = {
    questionNumber,
    questionId: question.id,
    topicId: question.topicId,
    topicName: question.topicName,
    subject: question.subject,
    conceptId,
    conceptTag: question.conceptTag || question.topicName,
    difficultyLevel: qLevel,
    difficultyLabel: displayDifficultyLabel(qLevel),
    status,
    selectedAnswer: skipped ? '' : cleanSel,
    selectedAnswerLabel: skipped ? 'Skipped' : chosenOpt?.label ?? cleanSel,
    correctAnswer: question.correctAnswer,
    correctAnswerLabel: correctOpt?.label ?? question.correctAnswer,
    hintUsed: effectiveHintUsed,
    explanation: question.explanation,
    workedExample: workedExampleText,
    misconceptionNote: !skipped && !isCorrect ? chosenOpt?.misconceptionExplanation ?? null : null,
    responseTimeSec: Math.max(1, Math.round(responseTimeSec)),
    answeredAt: now,
  };

  session.items.push(item);

  // Update the progression entry for this question number
  const progIdx = session.difficultyProgression.findIndex((p) => p.questionNumber === questionNumber);
  if (progIdx >= 0) {
    session.difficultyProgression[progIdx].status = status;
  } else {
    session.difficultyProgression.push({
      questionNumber,
      difficultyLevel: qLevel,
      difficultyLabel: displayDifficultyLabel(qLevel),
      status,
    });
  }

  // Persist non-skipped responses into ESCORE's shared progress records
  if (!skipped) {
    db.assessmentResponses.push({
      id: makeId('resp'),
      assessmentId: session.id,
      studentId: student.id,
      questionId: question.id,
      subject: question.subject,
      topicId: question.topicId,
      topicName: question.topicName,
      difficulty: question.difficulty,
      selectedAnswer: cleanSel,
      correctAnswer: question.correctAnswer,
      isCorrect,
      hintUsed: effectiveHintUsed,
      predictedProbCorrect: 0.5, // Legacy field retained for schema compatibility; hidden from student UI
      informationGainBits: 0,
      thetaBefore: student.theta,
      thetaAfter: student.theta,
      detectedMisconceptionId: !isCorrect && chosenOpt?.misconceptionId ? chosenOpt.misconceptionId : null,
      detectedMisconceptionName: !isCorrect && chosenOpt?.misconceptionName ? chosenOpt.misconceptionName : null,
      detectedMisconceptionExplanation: !isCorrect && chosenOpt?.misconceptionExplanation ? chosenOpt.misconceptionExplanation : null,
      responseTimeSec: item.responseTimeSec,
      answeredAt: now,
    });

    // Update Mistake Notebook automatically
    const existingMistake = db.mistakeNotebook.find(
      (m) => m.studentId === student.id && m.questionId === question.id && !m.resolved,
    );
    if (!isCorrect) {
      if (!existingMistake) {
        db.mistakeNotebook.push({
          id: makeId('mk'),
          studentId: student.id,
          questionId: question.id,
          subject: question.subject,
          topicId: question.topicId,
          topicName: question.topicName,
          prompt: question.prompt,
          selectedAnswerLabel: item.selectedAnswerLabel,
          correctAnswerLabel: item.correctAnswerLabel,
          explanation: question.explanation,
          misconceptionName: chosenOpt?.misconceptionName ?? null,
          misconceptionExplanation: chosenOpt?.misconceptionExplanation ?? null,
          resolved: false,
          attemptsSinceWrong: 0,
          createdAt: now,
          resolvedAt: null,
        });
      } else {
        existingMistake.attemptsSinceWrong += 1;
        existingMistake.selectedAnswerLabel = item.selectedAnswerLabel;
      }
    } else if (existingMistake && !effectiveHintUsed) {
      existingMistake.resolved = true;
      existingMistake.resolvedAt = now;
    }

    const topicResps = db.assessmentResponses.filter(
      (r) => r.studentId === student.id && r.topicId === question.topicId && !r.hintUsed,
    );
    if (topicResps.length >= 2) {
      const topicAcc = Math.round(
        (topicResps.filter((r) => r.isCorrect).length / topicResps.length) * 100,
      );
      scheduleRevisionForTopic(db, student.id, question.subject, question.topicId, question.topicName, topicAcc);
    }

    recordStreakActivity(db, student, {
      activityType: 'assessment',
      refId: `${session.id}-${question.id}`,
      label: `Adaptive Quiz: ${question.topicName}`,
      xpAwarded: isCorrect ? (effectiveHintUsed ? 12 : 20) : 8,
    });
  }

  // ---- Rule-based adaptive difficulty transition (1..5) ----
  let nextLevel: AdaptiveDifficultyLevel = session.currentDifficultyLevel;
  let preferEasierConceptFollowUp = false;

  if (status === 'correct') {
    if (!effectiveHintUsed) {
      session.consecutiveIndependentCorrect += 1;
      if (session.consecutiveIndependentCorrect >= 2) {
        nextLevel = Math.min(5, session.currentDifficultyLevel + 1) as AdaptiveDifficultyLevel;
        session.consecutiveIndependentCorrect = 0;
      }
      // Remove concept from struggling queue once answered independently & correctly
      session.strugglingConceptIds = session.strugglingConceptIds.filter((c) => c !== conceptId);
    } else {
      // Assisted correct answer does NOT falsely escalate difficulty
      session.consecutiveIndependentCorrect = 0;
    }
  } else if (status === 'incorrect') {
    session.consecutiveIndependentCorrect = 0;
    nextLevel = Math.max(1, session.currentDifficultyLevel - 1) as AdaptiveDifficultyLevel;
    if (!session.strugglingConceptIds.includes(conceptId)) {
      session.strugglingConceptIds.unshift(conceptId);
    }
    preferEasierConceptFollowUp = true;
  }
  // If skipped: maintain difficulty and consecutive streak unchanged.

  session.currentDifficultyLevel = nextLevel;
  session.currentHintUsed = false;
  session.updatedAt = now;

  // Select next valid question from the strict scope without repetition
  const reachedTarget = session.items.length >= session.totalQuestions;
  let nextQuestion: Question | null = null;
  if (!reachedTarget) {
    const pool = getEligibleQuestionsForScope({
      db,
      student,
      levelGroup: session.levelGroup,
      subject: session.subject,
      topicId: session.topicId,
      sourceMode: session.sourceMode ?? 'catalog',
      syllabusId: session.syllabusId ?? null,
      unitId: session.unitId ?? null,
      topicIds: session.topicIds ?? null,
    });
    nextQuestion = selectNextRuleBasedQuestion({
      pool,
      usedQuestionIds: session.questionSequence,
      targetDifficulty: nextLevel,
      strugglingConceptIds: session.strugglingConceptIds,
      preferEasierConceptFollowUp,
    });
  }

  const finished = reachedTarget || !nextQuestion;
  let easierFollowUpQueued = false;
  let results: AdaptiveQuizResults | null = null;

  if (finished) {
    session.status = 'completed';
    session.currentQuestionId = null;
    session.completedAt = now;
    session.totalQuestions = session.items.length;
    results = computeAdaptiveQuizResults(session);

    db.academicRecords.push({
      id: makeId('rec'),
      studentId: student.id,
      subject: session.subject,
      topicId: session.topicId,
      topicName: session.topicId ? session.topicName : null,
      examName: `${session.topicName} Adaptive Quiz`,
      marksObtained: results.correctCount,
      maxMarks: Math.max(1, results.totalQuestions),
      examDate: now.slice(0, 10),
      source: 'assessment',
      notes: `Adaptive Quiz: ${results.correctCount} correct, ${results.incorrectCount} incorrect, ${results.skippedCount} skipped.`,
      createdAt: now,
    });
  } else if (nextQuestion) {
    const nextQLevel = inferDifficultyLevel(nextQuestion);
    session.currentQuestionId = nextQuestion.id;
    session.questionSequence.push(nextQuestion.id);
    session.currentDifficultyLevel = nextQLevel;
    session.difficultyProgression.push({
      questionNumber: session.items.length + 1,
      difficultyLevel: nextQLevel,
      difficultyLabel: displayDifficultyLabel(nextQLevel),
      status: 'current',
    });
    easierFollowUpQueued =
      status === 'incorrect' &&
      (nextQLevel < qLevel || getConceptId(nextQuestion) === conceptId);
  }

  return {
    item,
    session,
    finished,
    nextQuestion: nextQuestion ? toPublicQuestion(nextQuestion) : null,
    nextDifficultyLabel: displayDifficultyLabel(nextLevel),
    easierFollowUpQueued,
    results,
  };
}
