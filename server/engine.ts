import type {
  AcademicRecord,
  Achievement,
  AssessmentResponse,
  DatabaseSchema,
  DetectedMisconceptionSummary,
  DifficultyLevel,
  GamificationSummary,
  MasteryStatus,
  NextQuestionSelection,
  Question,
  RevisionItem,
  Student,
  StudyPlanItem,
  Topic,
  TopicMastery,
} from '../src/types/escore.ts';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 2-Parameter Logistic IRT model inspired by Diagnostic Questions (NeurIPS 2020):
 * Predicts probability a student with latent ability theta answers an item correctly.
 */
export function predictResponseProbability(
  theta: number,
  difficultyB: number,
  discriminationA: number,
): number {
  const z = clamp(discriminationA * (theta - difficultyB), -8, 8);
  return 1 / (1 + Math.exp(-z));
}

/**
 * Binary Shannon entropy H(p) in bits (0 to 1).
 * Peaks at p = 0.5, measuring maximum diagnostic uncertainty.
 */
export function binaryEntropyBits(p: number): number {
  const safeP = clamp(p, 1e-6, 1 - 1e-6);
  return -(safeP * Math.log2(safeP) + (1 - safeP) * Math.log2(1 - safeP));
}

/**
 * Fisher Information I(theta) = a^2 * p * (1 - p)
 * Used to select the next question that provides the most information about student knowledge.
 */
export function computeFisherInformation(
  theta: number,
  difficultyB: number,
  discriminationA: number,
): number {
  const p = predictResponseProbability(theta, difficultyB, discriminationA);
  return discriminationA * discriminationA * p * (1 - p);
}

/**
 * Online IRT/Elo hybrid ability update after observing a binary response.
 */
export function updateStudentAbility(
  theta: number,
  difficultyB: number,
  discriminationA: number,
  isCorrect: boolean,
  hintUsed: boolean,
): number {
  const predicted = predictResponseProbability(theta, difficultyB, discriminationA);
  const actual = isCorrect ? (hintUsed ? 0.72 : 1.0) : 0.0;
  const learningRate = 0.42 * clamp(discriminationA / 1.3, 0.75, 1.35);
  const delta = learningRate * (actual - predicted);
  return clamp(Number((theta + delta).toFixed(3)), -3.0, 3.0);
}

export function masteryStatusFromScore(score: number | null, attempts: number): MasteryStatus {
  if (score === null || attempts < 2) {
    return 'More assessment needed';
  }
  if (score >= 85) return 'Strong';
  if (score >= 70) return 'Proficient';
  if (score >= 50) return 'Needs practice';
  return 'Weak';
}

export function difficultyFromTheta(theta: number): DifficultyLevel {
  if (theta < -0.45) return 'foundation';
  if (theta > 0.65) return 'stretch';
  return 'core';
}

export function stepDifficulty(
  current: DifficultyLevel,
  consecutiveCorrect: number,
  consecutiveWrong: number,
): DifficultyLevel {
  if (consecutiveCorrect >= 2) {
    if (current === 'foundation') return 'core';
    if (current === 'core') return 'stretch';
  }
  if (consecutiveWrong >= 2) {
    if (current === 'stretch') return 'core';
    if (current === 'core') return 'foundation';
  }
  return current;
}

/**
 * Computes recency-weighted mastery for every relevant topic belonging to a student.
 * Gives newer assessment results greater weight (exponential factor 1.35x per step).
 */
export function computeStudentTopicMasteries(
  db: DatabaseSchema,
  student: Student,
): TopicMastery[] {
  const responses = db.assessmentResponses
    .filter((r) => r.studentId === student.id)
    .sort((a, b) => new Date(a.answeredAt).getTime() - new Date(b.answeredAt).getTime());

  const responsesByTopic = new Map<string, AssessmentResponse[]>();
  for (const r of responses) {
    const list = responsesByTopic.get(r.topicId) ?? [];
    list.push(r);
    responsesByTopic.set(r.topicId, list);
  }

  // Gather topics belonging to this student:
  // - Real students: ONLY topics from their confirmed syllabus, legacy syllabuses, or topics they actually answered.
  // - Demo profiles: also include matching education-level catalog topics for instant preview.
  const studentTopicIds = new Set<string>();
  const syllabusTopicIds = new Set<string>();
  const syllabusNodeMeta = new Map<string, { subject: string; name: string }>();
  for (const syl of db.syllabuses.filter((s) => s.studentId === student.id)) {
    for (const ch of syl.chapters) {
      if (ch.mappedTopicId) syllabusTopicIds.add(ch.mappedTopicId);
    }
  }
  for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    for (const node of cmap.topics) {
      const canonicalId = node.mappedTopicId || node.id;
      syllabusTopicIds.add(canonicalId);
      syllabusNodeMeta.set(canonicalId, { subject: cmap.subject, name: node.topicTitle });
      if (responsesByTopic.has(canonicalId)) {
        studentTopicIds.add(canonicalId);
      }
    }
  }

  const subjectSet = new Set(student.subjects.map((s) => s.toLowerCase()));
  for (const t of db.topics) {
    if (t.studentId && t.studentId !== student.id) continue;
    const matchesLevel = t.educationLevels.includes(student.educationLevel);
    const matchesSubject = subjectSet.has(t.subject.toLowerCase());
    if (responsesByTopic.has(t.id) || syllabusTopicIds.has(t.id) || (student.isDemo && matchesLevel && matchesSubject)) {
      studentTopicIds.add(t.id);
    }
  }
  for (const rTopicId of responsesByTopic.keys()) {
    studentTopicIds.add(rTopicId);
  }

  const results: TopicMastery[] = [];
  for (const topicId of studentTopicIds) {
    const topic = db.topics.find((t) => t.id === topicId);
    const nodeMeta = syllabusNodeMeta.get(topicId);
    const respSample = responsesByTopic.get(topicId)?.[0];
    const resolvedSubject = topic?.subject ?? nodeMeta?.subject ?? respSample?.subject ?? '';
    const resolvedName = topic?.name ?? nodeMeta?.name ?? respSample?.topicName ?? '';
    if (!resolvedSubject || !resolvedName) continue;

    const topicResponses = responsesByTopic.get(topicId) ?? [];
    const attempts = topicResponses.length;
    const correct = topicResponses.filter((r) => r.isCorrect).length;

    if (attempts === 0) {
      results.push({
        id: `tm-${student.id}-${topicId}`,
        studentId: student.id,
        subject: resolvedSubject,
        topicId,
        topicName: resolvedName,
        accuracyPercent: null,
        weightedMastery: null,
        attempts: 0,
        correct: 0,
        latestCorrect: 0,
        latestAttempts: 0,
        theta: student.theta,
        status: 'More assessment needed',
        evidence: 'No topic-level questions recorded yet. Run a short diagnostic to measure mastery.',
        lastAssessedAt: null,
        topMisconception: null,
      });
      continue;
    }

    // Exponential recency weights (newer attempts weighted 1.35x stronger)
    let weightedSum = 0;
    let weightTotal = 0;
    let localTheta = 0;
    for (let i = 0; i < topicResponses.length; i++) {
      const r = topicResponses[i];
      const weight = Math.pow(1.35, i);
      const q = db.questions.find((item) => item.id === r.questionId);
      const diffBonus = q?.difficulty === 'stretch' ? 1.08 : q?.difficulty === 'foundation' ? 0.92 : 1.0;
      const credit = r.isCorrect ? (r.hintUsed ? 0.72 : 1.0) * diffBonus : 0;
      weightedSum += Math.min(1, credit) * weight;
      weightTotal += weight;
      localTheta = r.thetaAfter;
    }

    const accuracyPercent = Math.round((correct / attempts) * 100);
    const weightedMastery = Math.round(clamp((weightedSum / weightTotal) * 100, 0, 100));

    // Latest window (up to last 5 questions)
    const latestWindow = topicResponses.slice(-5);
    const latestCorrect = latestWindow.filter((r) => r.isCorrect).length;
    const latestAttempts = latestWindow.length;

    // Top misconception in this topic
    const miscCounts = new Map<string, number>();
    for (const r of topicResponses) {
      if (!r.isCorrect && r.detectedMisconceptionName) {
        miscCounts.set(r.detectedMisconceptionName, (miscCounts.get(r.detectedMisconceptionName) ?? 0) + 1);
      }
    }
    let topMisconception: string | null = null;
    let topCount = 0;
    for (const [name, c] of miscCounts.entries()) {
      if (c > topCount) {
        topMisconception = name;
        topCount = c;
      }
    }

    const status = masteryStatusFromScore(weightedMastery, attempts);
    let evidence = '';
    if (attempts < 2) {
      evidence = `More assessment needed: only ${attempts} question recorded (${correct}/${attempts} correct).`;
    } else if (status === 'Weak' || status === 'Needs practice') {
      evidence = `${resolvedName} needs attention because you answered ${latestCorrect} out of ${latestAttempts} recent questions correctly (${accuracyPercent}% overall accuracy).${
        topMisconception ? ` Recurring pattern: ${topMisconception}.` : ''
      }`;
    } else {
      evidence = `Strong recent consistency: ${latestCorrect} out of ${latestAttempts} recent questions correct (${weightedMastery}% recency-weighted mastery).`;
    }

    results.push({
      id: `tm-${student.id}-${topicId}`,
      studentId: student.id,
      subject: resolvedSubject,
      topicId,
      topicName: resolvedName,
      accuracyPercent,
      weightedMastery,
      attempts,
      correct,
      latestCorrect,
      latestAttempts,
      theta: localTheta,
      status,
      evidence,
      lastAssessedAt: topicResponses[topicResponses.length - 1].answeredAt,
      topMisconception,
    });
  }

  return results.sort((a, b) => {
    const aScore = a.weightedMastery ?? 999;
    const bScore = b.weightedMastery ?? 999;
    return aScore - bScore;
  });
}

/**
 * Aggregates distractor-mapped misconceptions across incorrect answers.
 */
export function detectStudentMisconceptions(
  db: DatabaseSchema,
  studentId: string,
): DetectedMisconceptionSummary[] {
  const responses = db.assessmentResponses.filter(
    (r) => r.studentId === studentId && !r.isCorrect && r.detectedMisconceptionId,
  );

  const grouped = new Map<string, DetectedMisconceptionSummary>();
  for (const r of responses) {
    const id = r.detectedMisconceptionId!;
    const existing = grouped.get(id);
    if (existing) {
      existing.count += 1;
      if (new Date(r.answeredAt) > new Date(existing.lastSeenAt)) {
        existing.lastSeenAt = r.answeredAt;
      }
      if (!existing.affectedQuestionIds.includes(r.questionId)) {
        existing.affectedQuestionIds.push(r.questionId);
      }
    } else {
      grouped.set(id, {
        misconceptionId: id,
        misconceptionName: r.detectedMisconceptionName || 'Conceptual error',
        topicId: r.topicId,
        topicName: r.topicName,
        subject: r.subject,
        count: 1,
        explanation:
          r.detectedMisconceptionExplanation ||
          'Review the worked example carefully to separate this rule from related procedures.',
        lastSeenAt: r.answeredAt,
        affectedQuestionIds: [r.questionId],
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) => b.count - a.count);
}

/**
 * Selects the single highest-information-gain next question for an active assessment.
 * Inspired by the NeurIPS 2020 Educational Challenge goal: minimize questions needed to
 * accurately estimate mastery and expose specific misconceptions.
 */
export function selectNextAdaptiveQuestion(params: {
  db: DatabaseSchema;
  student: Student;
  subject: string;
  targetTopicId: string | null;
  mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice';
  answeredQuestionIds: string[];
  currentDifficulty: DifficultyLevel;
  questionIndex: number;
  totalTarget: number;
  currentTheta: number;
}): NextQuestionSelection | null {
  const {
    db,
    student,
    subject,
    targetTopicId,
    mode,
    answeredQuestionIds,
    currentDifficulty,
    questionIndex,
    totalTarget,
    currentTheta,
  } = params;

  const answeredSet = new Set(answeredQuestionIds);
  const masteries = computeStudentTopicMasteries(db, student);
  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));

  const syllabusTopicIds = new Set<string>();
  for (const syl of (db.syllabuses ?? []).filter((s) => s.studentId === student.id)) {
    for (const ch of syl.chapters) {
      if (ch.mappedTopicId) syllabusTopicIds.add(ch.mappedTopicId);
    }
  }
  for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
    for (const node of cmap.topics) {
      syllabusTopicIds.add(node.mappedTopicId || node.id);
    }
  }
  const studentSubjectKeys = new Set(student.subjects.map((s) => s.trim().toLowerCase()));
  const isAllSubjects = !subject || subject.trim().toLowerCase() === 'all subjects';

  const normSubj = (s: string) => s.trim().toLowerCase();
  const subjectsEqual = (a: string, b: string) => {
    const ka = normSubj(a);
    const kb = normSubj(b);
    if (ka === kb) return true;
    return (ka === 'maths' || ka === 'mathematics') && (kb === 'maths' || kb === 'mathematics');
  };

  // Candidate pool strictly scoped by subject, education level (or student syllabus), student isolation, and topicId
  let candidates = db.questions.filter((q) => {
    if (answeredSet.has(q.id)) return false;
    if (q.invalidReason) return false;
    if (q.studentId && q.studentId !== student.id) return false;
    const inSyllabus = syllabusTopicIds.has(q.topicId);
    const levelMatch = q.educationLevels.includes(student.educationLevel) || inSyllabus;
    if (!levelMatch) return false;
    if (isAllSubjects) {
      return studentSubjectKeys.has(normSubj(q.subject)) || inSyllabus;
    }
    return subjectsEqual(q.subject, subject);
  });

  if (targetTopicId) {
    // Expand canonical alias set when targetTopicId belongs to a confirmed syllabus node
    const aliases = new Set<string>([targetTopicId]);
    for (const cmap of (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id)) {
      for (const node of cmap.topics) {
        if (
          node.id === targetTopicId ||
          node.mappedTopicId === targetTopicId ||
          `syllabus:${cmap.id}:${node.id}` === targetTopicId
        ) {
          aliases.add(node.id);
          if (node.mappedTopicId) aliases.add(node.mappedTopicId);
          aliases.add(`syllabus:${cmap.id}:${node.id}`);
        }
      }
    }
    // Strictly keep only questions belonging to the requested topicId — never substitute another topic
    candidates = db.questions.filter((q) => {
      if (answeredSet.has(q.id)) return false;
      if (q.invalidReason) return false;
      if (q.studentId && q.studentId !== student.id) return false;
      if (!aliases.has(q.topicId)) return false;
      if (!isAllSubjects && !subjectsEqual(q.subject, subject)) return false;
      return q.educationLevels.includes(student.educationLevel) || syllabusTopicIds.has(q.topicId);
    });
  }

  // Retest mode pulls directly from unresolved mistake notebook questions belonging to this student
  if (mode === 'retest') {
    const unresolvedIds = new Set(
      db.mistakeNotebook
        .filter((m) => m.studentId === student.id && !m.resolved && !answeredSet.has(m.questionId))
        .map((m) => m.questionId),
    );
    const mistakePool = db.questions.filter((q) => unresolvedIds.has(q.id));
    if (mistakePool.length > 0) {
      candidates = mistakePool;
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  let bestQuestion: Question | null = null;
  let bestScore = -Infinity;
  let bestPred = 0.5;
  let bestInfoBits = 0;
  let bestFisher = 0;
  let bestTargetReason = '';

  for (const q of candidates) {
    const topicM = masteryMap.get(q.topicId);
    const effectiveTheta = topicM && topicM.attempts >= 1 ? (currentTheta * 0.45 + topicM.theta * 0.55) : currentTheta;
    const p = predictResponseProbability(effectiveTheta, q.difficultyB, q.discriminationA);
    const infoBits = binaryEntropyBits(p); // Max 1.0 bit when p = 0.5
    const fisher = computeFisherInformation(effectiveTheta, q.difficultyB, q.discriminationA);

    // Bonus for diagnostic value on uncertain or weak topics
    let priorityBonus = 0;
    let targetReason = '';
    if (mode === 'diagnostic' && (!topicM || topicM.attempts < 2)) {
      priorityBonus += 0.35;
      targetReason = `${q.topicName} has insufficient assessment data (${topicM?.attempts ?? 0} attempts).`;
    } else if (topicM && topicM.status === 'Weak') {
      priorityBonus += 0.25;
      targetReason = `${q.topicName} is flagged Weak (${topicM.weightedMastery ?? 0}% mastery)${
        topicM.topMisconception ? ` with recurring misconception "${topicM.topMisconception}"` : ''
      }.`;
    } else if (topicM && topicM.status === 'Needs practice') {
      priorityBonus += 0.14;
      targetReason = `${q.topicName} needs practice (${topicM.weightedMastery ?? 0}% mastery).`;
    } else {
      targetReason = `Testing ${q.topicName} (${q.difficulty} tier) to refine your overall ability estimate.`;
    }

    // Gentle match for stepped difficulty
    if (q.difficulty === currentDifficulty) {
      priorityBonus += 0.18;
    }

    // Reward distractor-mapped MCQ items in diagnostic/adaptive mode
    const hasMisconceptionMap = q.options.some((opt) => Boolean(opt.misconceptionId));
    if (hasMisconceptionMap) priorityBonus += 0.08;

    const totalUtility = fisher * 0.65 + infoBits * 0.45 + priorityBonus;
    if (totalUtility > bestScore) {
      bestScore = totalUtility;
      bestQuestion = q;
      bestPred = p;
      bestInfoBits = infoBits;
      bestFisher = fisher;
      bestTargetReason = targetReason;
    }
  }

  if (!bestQuestion) return null;

  const pct = Math.round(bestPred * 100);
  const infoText = bestInfoBits.toFixed(2);
  const selectionReason = `Predicted ${pct}% chance of a correct response — expected information gain is ${infoText} bits (Fisher I = ${bestFisher.toFixed(
    2,
  )}). Questions near 50% predicted accuracy reveal the most about your conceptual understanding.`;

  return {
    question: bestQuestion,
    predictedProbCorrect: Number(bestPred.toFixed(3)),
    informationGainBits: Number(bestInfoBits.toFixed(3)),
    fisherInfo: Number(bestFisher.toFixed(3)),
    selectionReason,
    targetTopicReason: bestTargetReason,
    currentDifficulty,
    questionIndex,
    totalTarget,
    studentTheta: Number(currentTheta.toFixed(2)),
  };
}

export function daysUntilDate(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return null;
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Generates an explainable, prerequisite-aware daily study plan within dailyStudyMinutes.
 */
export function buildStudyPlan(
  db: DatabaseSchema,
  student: Student,
  masteries: TopicMastery[],
  revisions: RevisionItem[],
): StudyPlanItem[] {
  const hasConfirmedSyllabus = (db.confirmedSyllabuses ?? []).some((m) => m.studentId === student.id);
  const hasGoalOrProblem =
    (db.studentGoals ?? []).some((g) => g.studentId === student.id && g.status === 'active') ||
    (db.reportedProblems ?? []).some((p) => p.studentId === student.id && p.status === 'open');
  const hasResponses = db.assessmentResponses.some((r) => r.studentId === student.id);
  if (!student.isDemo && !hasConfirmedSyllabus && !hasGoalOrProblem && !hasResponses) {
    return [];
  }

  const completedSet = new Set(db.completedStudyItems[student.id] ?? []);
  const items: StudyPlanItem[] = [];
  const topicMap = new Map<string, Topic>(db.topics.map((t) => [t.id, t]));
  const masteryMap = new Map<string, TopicMastery>(masteries.map((m) => [m.topicId, m]));
  const examDays = daysUntilDate(student.upcomingExamDate);
  const examTag = examDays !== null && examDays >= 0 ? ` and your exam is in ${examDays} days` : '';

  const addedTopics = new Set<string>();
  let usedMinutes = 0;
  const budget = Math.max(20, student.dailyStudyMinutes);
  const todayStr = new Date().toISOString().slice(0, 10);

  // 1. Check weak topics and insert prerequisite revisions FIRST
  const weakOrPractice = masteries
    .filter((m) => m.status === 'Weak' || m.status === 'Needs practice')
    .sort((a, b) => (a.weightedMastery ?? 0) - (b.weightedMastery ?? 0));

  for (const m of weakOrPractice) {
    const topic = topicMap.get(m.topicId);
    if (topic) {
      for (const prereqId of topic.prerequisites) {
        const prereq = topicMap.get(prereqId);
        const prereqM = masteryMap.get(prereqId);
        if (prereq && !addedTopics.has(prereq.id) && (!prereqM || (prereqM.weightedMastery ?? 0) < 75)) {
          const itemId = `sp-${student.id}-prereq-${prereq.id}`;
          const dur = prereq.lesson?.estimatedMinutes ?? 15;
          items.push({
            id: itemId,
            studentId: student.id,
            subject: prereq.subject,
            topicId: prereq.id,
            topicName: prereq.name,
            type: 'prerequisite',
            title: `Revise prerequisite: ${prereq.name}`,
            reason: `Recommended before ${m.topicName} (${m.weightedMastery ?? 0}% mastery) so foundational gaps do not slow you down${examTag}.`,
            durationMinutes: dur,
            priority: 'high',
            completed: completedSet.has(itemId),
            scheduledFor: todayStr,
            hasContent: prereq.hasLessonContent,
          });
          addedTopics.add(prereq.id);
          usedMinutes += dur;
        }
      }
    }

    if (!addedTopics.has(m.topicId) && usedMinutes < budget + 15) {
      const dur = topic?.lesson?.estimatedMinutes ?? 20;
      const itemId = `sp-${student.id}-weak-${m.topicId}`;
      items.push({
        id: itemId,
        studentId: student.id,
        subject: m.subject,
        topicId: m.topicId,
        topicName: m.topicName,
        type: 'weak_topic',
        title: `Focus session: ${m.topicName}`,
        reason: `Your latest accuracy was ${m.accuracyPercent ?? 0}% (${m.latestCorrect}/${m.latestAttempts} recent correct)${
          m.topMisconception ? `, with misconception "${m.topMisconception}"` : ''
        }${examTag}.`,
        durationMinutes: dur,
        priority: m.status === 'Weak' ? 'high' : 'medium',
        completed: completedSet.has(itemId),
        scheduledFor: todayStr,
        hasContent: Boolean(topic?.hasLessonContent),
      });
      addedTopics.add(m.topicId);
      usedMinutes += dur;
    }
  }

  // 2. Spaced-repetition due revisions
  const dueRevs = revisions.filter((r) => !r.completed && r.dueDate <= todayStr);
  for (const rev of dueRevs) {
    if (addedTopics.has(rev.topicId)) continue;
    const itemId = `sp-${student.id}-rev-${rev.id}`;
    items.push({
      id: itemId,
      studentId: student.id,
      subject: rev.subject,
      topicId: rev.topicId,
      topicName: rev.topicName,
      type: 'revision',
      title: `${rev.intervalDays}-day review: ${rev.topicName}`,
      reason: rev.reason,
      durationMinutes: 10,
      priority: 'medium',
      completed: completedSet.has(itemId),
      scheduledFor: todayStr,
      hasContent: Boolean(topicMap.get(rev.topicId)?.hasLessonContent),
    });
    addedTopics.add(rev.topicId);
    usedMinutes += 10;
  }

  // 3. Unassessed topics needing baseline diagnostic
  const unassessed = masteries.filter((m) => m.attempts === 0);
  if (unassessed.length > 0 && usedMinutes < budget) {
    const first = unassessed[0];
    const itemId = `sp-${student.id}-diag-${first.topicId}`;
    items.push({
      id: itemId,
      studentId: student.id,
      subject: first.subject,
      topicId: first.topicId,
      topicName: first.topicName,
      type: 'practice',
      title: `Diagnostic check: ${first.topicName}`,
      reason: `More assessment needed — 0 recorded questions in ${first.topicName}. A 4-question check will calibrate your mastery.`,
      durationMinutes: 10,
      priority: 'medium',
      completed: completedSet.has(itemId),
      scheduledFor: todayStr,
      hasContent: Boolean(topicMap.get(first.topicId)?.hasLessonContent),
    });
    addedTopics.add(first.topicId);
    usedMinutes += 10;
  }

  // 4. Learn Ahead syllabus chapter
  const studentSyllabuses = db.syllabuses.filter((s) => s.studentId === student.id);
  for (const syl of studentSyllabuses) {
    const nextChapter = syl.chapters.find((c) => !c.completed);
    if (nextChapter && nextChapter.mappedTopicId && !addedTopics.has(nextChapter.mappedTopicId)) {
      const itemId = `sp-${student.id}-ahead-${nextChapter.id}`;
      items.push({
        id: itemId,
        studentId: student.id,
        subject: syl.subject,
        topicId: nextChapter.mappedTopicId,
        topicName: nextChapter.title,
        type: 'learn_ahead',
        title: `Learn Ahead: ${nextChapter.title}`,
        reason: `Next uncompleted chapter from your "${syl.title}" syllabus (${nextChapter.unit}). Preparing early boosts retention.`,
        durationMinutes: 15,
        priority: 'low',
        completed: completedSet.has(itemId),
        scheduledFor: todayStr,
        hasContent: nextChapter.hasContent,
      });
      break;
    }
  }

  return items.slice(0, 6);
}

/**
 * Spaced-repetition schedule update using 1 / 3 / 7 / 14 day intervals based on accuracy.
 */
export function scheduleRevisionForTopic(
  db: DatabaseSchema,
  studentId: string,
  subject: string,
  topicId: string,
  topicName: string,
  accuracyPercent: number,
): void {
  const intervalDays: 1 | 3 | 7 | 14 =
    accuracyPercent < 50 ? 1 : accuracyPercent < 70 ? 3 : accuracyPercent < 85 ? 7 : 14;
  const due = new Date();
  due.setDate(due.getDate() + intervalDays);
  const dueDate = due.toISOString().slice(0, 10);

  const existing = db.revisionSchedules.find(
    (r) => r.studentId === studentId && r.topicId === topicId && !r.completed,
  );
  const reason = `Scheduled in ${intervalDays} day${intervalDays === 1 ? '' : 's'} because your latest accuracy in ${topicName} was ${accuracyPercent}%.`;

  if (existing) {
    existing.intervalDays = intervalDays;
    existing.dueDate = dueDate;
    existing.lastAccuracy = accuracyPercent;
    existing.reason = reason;
  } else {
    db.revisionSchedules.push({
      id: `rev-${studentId}-${topicId}-${Date.now().toString(36)}`,
      studentId,
      subject,
      topicId,
      topicName,
      intervalDays,
      dueDate,
      lastAccuracy: accuracyPercent,
      completed: false,
      reason,
    });
  }
}

export function computeAchievements(
  db: DatabaseSchema,
  student: Student,
  masteries: TopicMastery[],
): Achievement[] {
  const responsesCount = db.assessmentResponses.filter((r) => r.studentId === student.id).length;
  const strongCount = masteries.filter((m) => m.status === 'Strong').length;
  const resolvedMistakes = db.mistakeNotebook.filter((m) => m.studentId === student.id && m.resolved).length;
  const completedLessonsCount = (db.completedLessons[student.id] ?? []).length;
  const syllabusesCount = db.syllabuses.filter((s) => s.studentId === student.id).length;

  const list: Array<Omit<Achievement, 'id' | 'studentId'>> = [
    {
      code: 'first_diagnostic',
      title: 'Diagnostic Explorer',
      description: 'Answer 5 adaptive diagnostic questions',
      progress: Math.min(100, Math.round((responsesCount / 5) * 100)),
      unlocked: responsesCount >= 5,
      earnedAt: responsesCount >= 5 ? new Date().toISOString() : null,
    },
    {
      code: 'streak_5',
      title: 'Steady Rhythm',
      description: 'Maintain a 5-day study streak',
      progress: Math.min(100, Math.round((student.streakDays / 5) * 100)),
      unlocked: student.streakDays >= 5,
      earnedAt: student.streakDays >= 5 ? new Date().toISOString() : null,
    },
    {
      code: 'mistake_solver',
      title: 'Misconception Breaker',
      description: 'Resolve 2 entries in your Mistake Notebook',
      progress: Math.min(100, Math.round((resolvedMistakes / 2) * 100)),
      unlocked: resolvedMistakes >= 2,
      earnedAt: resolvedMistakes >= 2 ? new Date().toISOString() : null,
    },
    {
      code: 'strong_mastery',
      title: 'Concept Mastery',
      description: 'Reach Strong mastery (85%+) in 2 topics',
      progress: Math.min(100, Math.round((strongCount / 2) * 100)),
      unlocked: strongCount >= 2,
      earnedAt: strongCount >= 2 ? new Date().toISOString() : null,
    },
    {
      code: 'learn_ahead',
      title: 'Ahead of the Curve',
      description: 'Upload or save an upcoming syllabus plan',
      progress: syllabusesCount >= 1 ? 100 : 0,
      unlocked: syllabusesCount >= 1,
      earnedAt: syllabusesCount >= 1 ? new Date().toISOString() : null,
    },
    {
      code: 'lesson_finisher',
      title: 'Guided Learner',
      description: 'Complete 3 personalized topic lessons',
      progress: Math.min(100, Math.round((completedLessonsCount / 3) * 100)),
      unlocked: completedLessonsCount >= 3,
      earnedAt: completedLessonsCount >= 3 ? new Date().toISOString() : null,
    },
  ];

  return list.map((a) => ({
    ...a,
    id: `ach-${student.id}-${a.code}`,
    studentId: student.id,
  }));
}

export function computeCalibrationBuckets(responses: AssessmentResponse[]) {
  const buckets = [
    { label: '0–25%', min: 0, max: 0.25, predSum: 0, actualSum: 0, count: 0 },
    { label: '25–50%', min: 0.25, max: 0.5, predSum: 0, actualSum: 0, count: 0 },
    { label: '50–75%', min: 0.5, max: 0.75, predSum: 0, actualSum: 0, count: 0 },
    { label: '75–100%', min: 0.75, max: 1.01, predSum: 0, actualSum: 0, count: 0 },
  ];

  for (const r of responses) {
    const b = buckets.find((x) => r.predictedProbCorrect >= x.min && r.predictedProbCorrect < x.max);
    if (b) {
      b.predSum += r.predictedProbCorrect;
      b.actualSum += r.isCorrect ? 1 : 0;
      b.count += 1;
    }
  }

  return buckets.map((b) => ({
    bucket: b.label,
    predictedAvg: b.count > 0 ? Math.round((b.predSum / b.count) * 100) : 0,
    actualAvg: b.count > 0 ? Math.round((b.actualSum / b.count) * 100) : 0,
    count: b.count,
  }));
}

export function mapChapterTitleToTopic(
  title: string,
  subject: string,
  topics: Topic[],
): Topic | null {
  const normalized = title.toLowerCase().trim();
  const subjLower = subject.toLowerCase().trim();
  const isMathsAlias = (s: string) => s === 'maths' || s === 'mathematics';
  const sameSubject = topics.filter((t) => {
    if (t.studentId) return false;
    const tSubj = t.subject.toLowerCase().trim();
    if (tSubj === subjLower) return true;
    if (isMathsAlias(tSubj) && isMathsAlias(subjLower)) return true;
    return false;
  });
  // Strictly never fall back to unrelated subjects when the subject has no built-in catalog topics
  if (sameSubject.length === 0) return null;

  let best: Topic | null = null;
  let bestScore = 0;

  for (const topic of sameSubject) {
    const topicLower = topic.name.toLowerCase().trim();
    if (normalized === topicLower || normalized.includes(topicLower)) {
      return topic;
    }
    const words = topicLower
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !['with', 'from', 'basics', 'introduction', 'methods', 'system', 'systems'].includes(w));
    if (words.length === 0) continue;
    let score = 0;
    for (const w of words) {
      if (normalized.includes(w)) score += 1;
    }
    const requiredMatches = words.length === 1 ? 1 : 2;
    if (score >= requiredMatches && score > bestScore) {
      bestScore = score;
      best = topic;
    }
  }

  return bestScore > 0 ? best : null;
}

export function buildPerformanceTrend(records: AcademicRecord[]) {
  const sorted = [...records].sort(
    (a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime(),
  );
  return sorted.map((r) => ({
    label: r.examName.length > 18 ? `${r.examName.slice(0, 16)}…` : r.examName,
    date: r.examDate,
    percent: r.maxMarks > 0 ? Math.round((r.marksObtained / r.maxMarks) * 100) : 0,
    subject: r.subject,
    source: r.source,
  }));
}

export function computeGamification(
  db: DatabaseSchema,
  student: Student,
  masteries: TopicMastery[],
): GamificationSummary {
  const completedLessonsCount = (db.completedLessons[student.id] ?? []).length;
  const resolvedMistakes = db.mistakeNotebook.filter((m) => m.studentId === student.id && m.resolved).length;
  const strongTopics = masteries.filter((m) => m.status === 'Strong').length;
  const correctAnswers = db.assessmentResponses.filter((r) => r.studentId === student.id && r.isCorrect).length;
  const completedTasks = (db.completedStudyItems[student.id] ?? []).length;
  const uniqueLabs = new Set((db.labAttempts ?? []).filter((l) => l.studentId === student.id).map((l) => l.labId)).size;
  const labMasteryPassed = new Set(
    (db.labAttempts ?? []).filter((l) => l.studentId === student.id && l.masteryCheckPassed).map((l) => l.labId),
  ).size;

  // Award XP only for meaningful academic progress (no spam clicking)
  const xp =
    completedLessonsCount * 60 +
    resolvedMistakes * 50 +
    strongTopics * 100 +
    correctAnswers * 20 +
    completedTasks * 30 +
    uniqueLabs * 45 +
    labMasteryPassed * 30 +
    student.streakDays * 15;

  const levelSize = 250;
  const level = Math.max(1, Math.floor(xp / levelSize) + 1);
  const xpIntoLevel = xp % levelSize;
  const levelTitles = [
    'Explorer',
    'Focused Learner',
    'Concept Builder',
    'Rising Scholar',
    'Mastery Strategist',
    'Academic Leader',
  ];
  const levelTitle = levelTitles[Math.min(level - 1, levelTitles.length - 1)];

  return {
    xp,
    level,
    levelTitle,
    nextLevelXp: levelSize,
    xpIntoLevel,
    weeklyGoalTarget: 5,
    weeklyCompleted: Math.min(5, completedLessonsCount + completedTasks + uniqueLabs + Math.floor(correctAnswers / 3)),
  };
}

