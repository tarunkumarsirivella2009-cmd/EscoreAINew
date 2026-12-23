import type {
  ConfirmedSyllabusMap,
  DashboardLifecycleState,
  DatabaseSchema,
  GapClassification,
  LearningGapItem,
  MissionStep,
  ReadinessEdge,
  ReadinessMapData,
  ReadinessNode,
  ReadinessState,
  ReportedProblem,
  StreakActivityType,
  StreakEvent,
  StreakSummary,
  Student,
  StudentGoal,
  TodaysMission,
  TopicMastery,
} from '../src/types/escore.ts';

const TOPIC_TO_LAB: Record<string, { labId: string; labTitle: string }> = {
  'btech-integration': { labId: 'math-area-curve', labTitle: 'Area Under a Curve Lab' },
  'int-diff': { labId: 'math-slope-diff', labTitle: 'Slope & Differentiation Lab' },
  'c10-quadratics': { labId: 'math-functions', labTitle: 'Functions & Graphs Lab' },
  'c10-stats': { labId: 'math-probability', labTitle: 'Probability Experiment Lab' },
  'c10-electricity': { labId: 'physics-ohms-law', labTitle: "Ohm's Law Circuit Lab" },
  'c10-trig': { labId: 'physics-projectile', labTitle: 'Projectile Motion Lab' },
  'btech-dsa': { labId: 'prog-loop-array', labTitle: 'Loops & Arrays Step Lab' },
};

export function getRecommendedLabForTopic(topicId: string): { labId: string; labTitle: string } | null {
  return TOPIC_TO_LAB[topicId] ?? null;
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  return getLocalDateString(dt);
}

/**
 * Records a meaningful learning activity with:
 * - Idempotency: duplicate (studentId, activityType, refId) never grants duplicate XP or streak credit.
 * - Max 1 streak day per local calendar date.
 * - Longest streak tracking.
 */
export function recordStreakActivity(
  db: DatabaseSchema,
  student: Student,
  params: {
    activityType: StreakActivityType;
    refId: string;
    label: string;
    xpAwarded: number;
    localDate?: string;
  },
): { recorded: boolean; event: StreakEvent | null; streakUpdated: boolean } {
  db.streakEvents = db.streakEvents ?? [];
  const existing = db.streakEvents.find(
    (e) =>
      e.studentId === student.id &&
      e.activityType === params.activityType &&
      e.refId === params.refId,
  );
  if (existing) {
    return { recorded: false, event: existing, streakUpdated: false };
  }

  const localDate = params.localDate && /^\d{4}-\d{2}-\d{2}$/.test(params.localDate)
    ? params.localDate
    : getLocalDateString();

  const event: StreakEvent = {
    id: `se-${student.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    studentId: student.id,
    localDate,
    activityType: params.activityType,
    refId: params.refId,
    label: params.label,
    xpAwarded: Math.max(0, Math.round(params.xpAwarded)),
    createdAt: new Date().toISOString(),
  };
  db.streakEvents.push(event);

  // Recompute consecutive streak ending today or yesterday strictly from unique local dates
  const activeDates = new Set(
    db.streakEvents.filter((e) => e.studentId === student.id).map((e) => e.localDate),
  );
  const prevStreak = student.streakDays;
  const computed = computeConsecutiveStreak(activeDates, localDate);
  student.streakDays = computed.current;
  student.longestStreakDays = Math.max(student.longestStreakDays ?? 0, computed.longest, student.streakDays);
  student.lastStudyDate = localDate;

  return { recorded: true, event, streakUpdated: student.streakDays !== prevStreak };
}

export function computeConsecutiveStreak(
  activeDates: Set<string>,
  todayDate: string,
): { current: number; longest: number } {
  if (activeDates.size === 0) return { current: 0, longest: 0 };

  const sorted = Array.from(activeDates).sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addDays(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  let cursor = activeDates.has(todayDate)
    ? todayDate
    : activeDates.has(addDays(todayDate, -1))
    ? addDays(todayDate, -1)
    : null;

  let current = 0;
  while (cursor && activeDates.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, longest: Math.max(longest, current) };
}

export function computeStreakSummary(
  db: DatabaseSchema,
  student: Student,
  localToday: string = getLocalDateString(),
): StreakSummary {
  const events = (db.streakEvents ?? []).filter((e) => e.studentId === student.id);
  const countsByDate = new Map<string, { activities: number; xp: number }>();
  for (const e of events) {
    const prev = countsByDate.get(e.localDate) ?? { activities: 0, xp: 0 };
    countsByDate.set(e.localDate, {
      activities: prev.activities + 1,
      xp: prev.xp + e.xpAwarded,
    });
  }

  const activeDates = new Set(countsByDate.keys());
  const { current, longest } = computeConsecutiveStreak(activeDates, localToday);
  const effectiveCurrent = Math.max(current, 0);
  const effectiveLongest = Math.max(longest, student.longestStreakDays ?? 0, effectiveCurrent);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyCalendar = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dateStr = addDays(localToday, offset);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const stat = countsByDate.get(dateStr) ?? { activities: 0, xp: 0 };
    weeklyCalendar.push({
      date: dateStr,
      dayLabel: dayNames[dt.getDay()],
      active: stat.activities > 0,
      activities: stat.activities,
      isToday: offset === 0,
    });
  }

  const monthlyHeatmap = [];
  for (let offset = -27; offset <= 0; offset++) {
    const dateStr = addDays(localToday, offset);
    const stat = countsByDate.get(dateStr) ?? { activities: 0, xp: 0 };
    const level: 0 | 1 | 2 | 3 =
      stat.activities === 0 ? 0 : stat.activities === 1 ? 1 : stat.activities === 2 ? 2 : 3;
    monthlyHeatmap.push({
      date: dateStr,
      level,
      activities: stat.activities,
      xp: stat.xp,
    });
  }

  const todayStat = countsByDate.get(localToday) ?? { activities: 0, xp: 0 };
  const dailyGoalXp = 50;

  const milestones = [
    { days: 1, title: 'First Meaningful Step', achieved: effectiveLongest >= 1 },
    { days: 3, title: '3-Day Momentum', achieved: effectiveLongest >= 3 },
    { days: 7, title: 'Full Week Scholar', achieved: effectiveLongest >= 7 },
    { days: 14, title: 'Consistent Builder', achieved: effectiveLongest >= 14 },
    { days: 30, title: 'Mastery Habit', achieved: effectiveLongest >= 30 },
  ];

  let encouragement = 'Every small step builds lasting mastery. Complete one lesson, test, or lab today to add a day.';
  if (todayStat.activities > 0 && effectiveCurrent >= 7) {
    encouragement = `Wonderful rhythm — ${effectiveCurrent} active days! Steady practice beats last-minute cramming.`;
  } else if (todayStat.activities > 0) {
    encouragement = `Today's streak day is locked in (+${todayStat.xp} XP). Your progress is saved and growing.`;
  } else if (effectiveCurrent > 0) {
    encouragement = `Welcome back! One quick 5-minute check or lab keeps your ${effectiveCurrent}-day rhythm going smoothly.`;
  } else {
    encouragement = 'Fresh starts are always welcome. Your past knowledge and mastery stay safely saved — begin with one quick activity.';
  }

  return {
    currentStreak: effectiveCurrent,
    longestStreak: effectiveLongest,
    activeToday: todayStat.activities > 0,
    todayXp: todayStat.xp,
    dailyGoalXp,
    weeklyCalendar,
    monthlyHeatmap,
    milestones,
    encouragement,
  };
}

/**
 * ESCORE Learning Gap Detector:
 * Strictly enforces evidence rules — never labels a prerequisite weak without >= 2 graded responses.
 */
export function computeLearningGaps(
  db: DatabaseSchema,
  student: Student,
  masteries: TopicMastery[],
): LearningGapItem[] {
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));
  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));
  const completedLessons = new Set(db.completedLessons[student.id] ?? []);
  const studentLabs = (db.labAttempts ?? []).filter((l) => l.studentId === student.id);
  const unresolvedMistakes = db.mistakeNotebook.filter((m) => m.studentId === student.id && !m.resolved);

  const candidates = masteries.filter(
    (m) =>
      m.status === 'Weak' ||
      m.status === 'Needs practice' ||
      unresolvedMistakes.some((mk) => mk.topicId === m.topicId),
  );

  const gaps: LearningGapItem[] = [];
  for (const m of candidates) {
    const topic = topicMap.get(m.topicId);
    if (!topic) continue;

    const topicMistakes = unresolvedMistakes.filter((mk) => mk.topicId === m.topicId);
    const primaryPrereqId = topic.prerequisites[0] ?? null;
    const prereqTopic = primaryPrereqId ? topicMap.get(primaryPrereqId) : null;
    const prereqMastery = primaryPrereqId ? masteryMap.get(primaryPrereqId) : null;

    let prerequisite: LearningGapItem['prerequisite'] = null;
    if (prereqTopic) {
      const pAttempts = prereqMastery?.attempts ?? 0;
      const pScore = prereqMastery?.weightedMastery ?? null;
      if (pAttempts < 2) {
        prerequisite = {
          topicId: prereqTopic.id,
          topicName: prereqTopic.name,
          attempts: pAttempts,
          masteryPercent: pScore,
          status: 'insufficient_evidence',
          note: `Only ${pAttempts} graded response${pAttempts === 1 ? '' : 's'} recorded for ${prereqTopic.name}. Run a short prerequisite diagnostic before concluding it is weak.`,
        };
      } else if ((pScore ?? 0) < 70) {
        prerequisite = {
          topicId: prereqTopic.id,
          topicName: prereqTopic.name,
          attempts: pAttempts,
          masteryPercent: pScore,
          status: 'verified_weak',
          note: `Assessment evidence confirms ${prereqTopic.name} needs reinforcement (${pScore}% weighted mastery across ${pAttempts} answers).`,
        };
      } else {
        prerequisite = {
          topicId: prereqTopic.id,
          topicName: prereqTopic.name,
          attempts: pAttempts,
          masteryPercent: pScore,
          status: 'verified_strong',
          note: `${prereqTopic.name} is demonstrated (${pScore}% across ${pAttempts} answers), so the gap is likely specific to ${topic.name}.`,
        };
      }
    }

    const labRec = getRecommendedLabForTopic(m.topicId) ?? (prereqTopic ? getRecommendedLabForTopic(prereqTopic.id) : null);
    const didLesson = completedLessons.has(m.topicId);
    const didLab = labRec ? studentLabs.some((l) => l.labId === labRec.labId) : false;

    const confidence: LearningGapItem['confidence'] =
      m.attempts >= 4 ? 'High' : m.attempts >= 2 ? 'Moderate' : 'Low';

    let cycleStage: LearningGapItem['cycleStage'] = 'diagnose';
    if (prerequisite?.status === 'insufficient_evidence') {
      cycleStage = 'prereq_check';
    } else if (!didLesson) {
      cycleStage = 'teach';
    } else if (labRec && !didLab) {
      cycleStage = 'experiment';
    } else if (topicMistakes.length > 0 || (m.weightedMastery ?? 0) < 75) {
      cycleStage = 'retest';
    } else {
      cycleStage = 'updated';
    }

    const followUpStatus: LearningGapItem['followUpStatus'] =
      (m.weightedMastery ?? 0) >= 80 && topicMistakes.length === 0
        ? 'resolved'
        : m.latestAttempts >= 2 && m.latestCorrect > m.correct - m.latestCorrect
        ? 'retested_improving'
        : 'needs_retest';

    const suspectedGap = m.topMisconception
      ? `${topic.name}: ${m.topMisconception}`
      : `${topic.name}: conceptual accuracy gap (${m.accuracyPercent ?? 0}%)`;

    const classification: GapClassification =
      prerequisite?.status === 'verified_weak'
        ? 'possible_prerequisite_gap'
        : m.attempts >= 2 && (m.weightedMastery ?? 100) < 75
        ? 'assessment_confirmed_difficulty'
        : 'insufficient_evidence';

    gaps.push({
      id: `gap-${student.id}-${m.topicId}`,
      topicId: m.topicId,
      topicName: topic.name,
      subject: topic.subject,
      classification,
      suspectedGap,
      misconceptionName: m.topMisconception,
      evidenceSummary:
        m.attempts > 0
          ? `${m.correct}/${m.attempts} correct overall (${m.latestCorrect}/${m.latestAttempts} recent)${
              topicMistakes.length > 0 ? ` · ${topicMistakes.length} unresolved mistake${topicMistakes.length === 1 ? '' : 's'}` : ''
            }.`
          : 'No direct attempts yet.',
      attempts: m.attempts,
      correct: m.correct,
      masteryPercent: m.weightedMastery,
      confidence,
      prerequisite,
      recommendedLabId: labRec?.labId ?? null,
      recommendedLabTitle: labRec?.labTitle ?? null,
      followUpStatus,
      cycleStage,
    });
  }

  // Include student-reported difficulties that are NOT yet assessment-confirmed
  const existingTopicKeys = new Set(gaps.map((g) => `${g.topicId}|${g.topicName.toLowerCase()}`));
  const openProblems = (db.reportedProblems ?? []).filter(
    (p) => p.studentId === student.id && p.status === 'open' && p.requestType === 'difficulty',
  );
  for (const prob of openProblems) {
    const matchedM = prob.mappedTopicId ? masteryMap.get(prob.mappedTopicId) : null;
    if (matchedM && matchedM.attempts >= 2) continue; // already evaluated from real answers
    const key = `${prob.mappedTopicId ?? prob.id}|${prob.topicTitle.toLowerCase()}`;
    if (existingTopicKeys.has(key)) continue;
    existingTopicKeys.add(key);

    const labRec = prob.mappedTopicId ? getRecommendedLabForTopic(prob.mappedTopicId) : null;
    gaps.push({
      id: `gap-rep-${prob.id}`,
      topicId: prob.mappedTopicId ?? prob.nodeId ?? prob.id,
      topicName: prob.topicTitle,
      subject: prob.subject,
      classification: matchedM && matchedM.attempts === 1 ? 'insufficient_evidence' : 'student_reported_difficulty',
      suspectedGap: prob.description
        ? `${prob.topicTitle}: "${prob.description.slice(0, 120)}${prob.description.length > 120 ? '…' : ''}"`
        : `${prob.topicTitle}: reported as difficult by student`,
      misconceptionName: null,
      evidenceSummary:
        matchedM && matchedM.attempts === 1
          ? `Student reported difficulty + only 1 graded response (${matchedM.correct}/1 correct). Take a short diagnostic before confirming.`
          : 'Student-reported difficulty — no graded answers recorded yet. Not marked as an assessment-confirmed weakness.',
      attempts: matchedM?.attempts ?? 0,
      correct: matchedM?.correct ?? 0,
      masteryPercent: matchedM?.weightedMastery ?? null,
      confidence: 'Low',
      prerequisite: null,
      recommendedLabId: labRec?.labId ?? null,
      recommendedLabTitle: labRec?.labTitle ?? null,
      followUpStatus: 'needs_retest',
      cycleStage: 'diagnose',
    });
  }

  // Include active 1-attempt topics with wrong answer as insufficient_evidence
  for (const m of masteries) {
    if (m.attempts === 1 && m.correct === 0 && !gaps.some((g) => g.topicId === m.topicId)) {
      const labRec = getRecommendedLabForTopic(m.topicId);
      gaps.push({
        id: `gap-insuff-${student.id}-${m.topicId}`,
        topicId: m.topicId,
        topicName: m.topicName,
        subject: m.subject,
        classification: 'insufficient_evidence',
        suspectedGap: `${m.topicName}: 1 missed response (insufficient evidence)`,
        misconceptionName: m.topMisconception,
        evidenceSummary: `Only 1 graded response recorded (0/1 correct). Complete a short diagnostic to verify whether this is a real gap.`,
        attempts: 1,
        correct: 0,
        masteryPercent: m.weightedMastery,
        confidence: 'Low',
        prerequisite: null,
        recommendedLabId: labRec?.labId ?? null,
        recommendedLabTitle: labRec?.labTitle ?? null,
        followUpStatus: 'needs_retest',
        cycleStage: 'diagnose',
      });
    }
  }

  const priorityOrder: Record<GapClassification, number> = {
    assessment_confirmed_difficulty: 0,
    possible_prerequisite_gap: 1,
    student_reported_difficulty: 2,
    insufficient_evidence: 3,
  };

  return gaps.sort(
    (a, b) =>
      priorityOrder[a.classification] - priorityOrder[b.classification] ||
      (a.masteryPercent ?? 100) - (b.masteryPercent ?? 100),
  );
}

/**
 * Interactive Academic Readiness Map (DAG) strictly derived from stored assessment evidence.
 */
export function computeReadinessMap(
  db: DatabaseSchema,
  student: Student,
  masteries: TopicMastery[],
): ReadinessMapData {
  const masteryMap = new Map(masteries.map((m) => [m.topicId, m]));
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));
  const completedLessons = new Set(db.completedLessons[student.id] ?? []);
  const syllabusTopicIds = new Set<string>();
  const completedSylTopicIds = new Set<string>();
  for (const s of db.syllabuses.filter((x) => x.studentId === student.id)) {
    for (const c of s.chapters) {
      if (c.mappedTopicId) {
        syllabusTopicIds.add(c.mappedTopicId);
        if (c.completed) completedSylTopicIds.add(c.mappedTopicId);
      }
    }
  }

  // Real students NEVER receive a hardcoded academic pathway.
  // Only demo profiles without a confirmed syllabus show the demo track showcase.
  const orderedSpecs: Array<{ topicId: string; track: ReadinessNode['track'] }> = student.isDemo
    ? [
        { topicId: 'elem-fractions', track: 'calculus' },
        { topicId: 'mid-linear', track: 'calculus' },
        { topicId: 'c10-quadratics', track: 'calculus' },
        { topicId: 'int-diff', track: 'calculus' },
        { topicId: 'btech-integration', track: 'calculus' },
        { topicId: 'c10-trig', track: 'physics' },
        { topicId: 'c10-electricity', track: 'physics' },
        { topicId: 'c10-stats', track: 'algebra' },
        { topicId: 'btech-dsa', track: 'cse' },
        { topicId: 'btech-os', track: 'cse' },
        { topicId: 'btech-dbms', track: 'cse' },
      ]
    : Array.from(syllabusTopicIds).map((topicId) => ({ topicId, track: 'algebra' as const }));

  const nodes: ReadinessNode[] = [];
  const included = new Set<string>();

  for (const spec of orderedSpecs) {
    const topic = topicMap.get(spec.topicId);
    if (!topic) continue;
    included.add(topic.id);
    const m = masteryMap.get(topic.id);
    const attempts = m?.attempts ?? 0;
    const score = m?.weightedMastery ?? null;

    let state: ReadinessState = 'not_yet_assessed';
    let evidenceNote = 'No diagnostic questions answered yet.';
    if (attempts >= 2 && score !== null && score >= 75) {
      state = 'demonstrated_mastery';
      evidenceNote = `Demonstrated across ${attempts} graded answers (${score}% weighted mastery).`;
    } else if (attempts >= 2 && score !== null && score < 75) {
      state = 'needs_practice';
      evidenceNote = `${m?.correct ?? 0}/${attempts} correct (${score}% weighted mastery). Targeted practice recommended.`;
    } else if (attempts === 1 || completedLessons.has(topic.id)) {
      state = 'currently_learning';
      evidenceNote = attempts === 1
        ? `Only 1 question recorded so far — complete 1 more to confirm mastery.`
        : 'Lesson completed; run a short assessment to verify mastery.';
    } else if (syllabusTopicIds.has(topic.id) && !completedSylTopicIds.has(topic.id)) {
      state = 'upcoming_topic';
      evidenceNote = 'Marked upcoming in your syllabus plan.';
    }

    const demonstratedPrereqs: string[] = [];
    const pendingPrereqs: string[] = [];
    for (const pId of topic.prerequisites) {
      const pm = masteryMap.get(pId);
      if (pm && pm.attempts >= 2 && (pm.weightedMastery ?? 0) >= 75) {
        demonstratedPrereqs.push(pId);
      } else {
        pendingPrereqs.push(pId);
      }
    }

    nodes.push({
      topicId: topic.id,
      topicName: topic.name,
      subject: topic.subject,
      unit: topic.unit,
      track: spec.track,
      state,
      masteryPercent: score,
      attempts,
      prerequisites: topic.prerequisites,
      demonstratedPrereqs,
      pendingPrereqs,
      hasLesson: topic.hasLessonContent,
      recommendedLabId: getRecommendedLabForTopic(topic.id)?.labId ?? null,
      evidenceNote,
    });
  }

  const edges: ReadinessEdge[] = [];
  for (const n of nodes) {
    for (const pId of n.prerequisites) {
      if (included.has(pId)) {
        edges.push({ from: pId, to: n.topicId, track: n.track });
      }
    }
  }

  return { nodes, edges };
}

/**
 * Computes the strict per-student dashboard lifecycle state.
 */
export function computeDashboardState(
  db: DatabaseSchema,
  student: Student,
  confirmedSyllabuses: ConfirmedSyllabusMap[],
  goals: StudentGoal[],
  problems: ReportedProblem[],
  masteries: TopicMastery[],
): DashboardLifecycleState {
  if (confirmedSyllabuses.length === 0 && !student.isDemo) {
    return 'NEW_STUDENT';
  }
  const hasAnyResponses = db.assessmentResponses.some((r) => r.studentId === student.id);
  const hasMastered = masteries.some((m) => m.attempts >= 2 && (m.weightedMastery ?? 0) >= 85);
  const activeGoals = goals.filter((g) => g.status === 'active');
  const openProblems = problems.filter((p) => p.status === 'open');
  const hasGoalOrProblem = activeGoals.length > 0 || openProblems.length > 0;
  const completedLessons = (db.completedLessons[student.id] ?? []).length;
  const override = (db.missionOverrides ?? []).find((o) => o.studentId === student.id && o.status === 'accepted');

  if (hasMastered && activeGoals.every((g) => {
    const m = g.mappedTopicId ? masteries.find((x) => x.topicId === g.mappedTopicId) : null;
    return !m || (m.attempts >= 2 && (m.weightedMastery ?? 0) >= 85);
  }) && hasAnyResponses) {
    return 'TOPIC_MASTERED';
  }
  if (hasAnyResponses && (completedLessons > 0 || override)) {
    return 'LEARNING_IN_PROGRESS';
  }
  if (hasAnyResponses) {
    return 'ASSESSMENT_COMPLETED';
  }
  if (hasGoalOrProblem) {
    return 'GOAL_SELECTED';
  }
  return 'SYLLABUS_CONFIRMED';
}

/**
 * Dynamic Today's Mission — NEVER invents a default topic, subject, or unrelated lab!
 * Returns null when a real student has no confirmed syllabus or no goal/problem/assessment evidence.
 */
export function computeTodaysMission(
  db: DatabaseSchema,
  student: Student,
  gaps: LearningGapItem[],
  masteries: TopicMastery[],
): TodaysMission | null {
  const today = getLocalDateString();
  const confirmedSyllabuses = (db.confirmedSyllabuses ?? []).filter((m) => m.studentId === student.id);
  const activeGoals = (db.studentGoals ?? []).filter((g) => g.studentId === student.id && g.status === 'active');
  const openProblems = (db.reportedProblems ?? []).filter((p) => p.studentId === student.id && p.status === 'open');
  const responses = db.assessmentResponses.filter((r) => r.studentId === student.id);

  // Strict student-led gate for real accounts: no mission without confirmed syllabus + (goal OR problem OR assessment)
  if (!student.isDemo) {
    if (confirmedSyllabuses.length === 0) return null;
    if (activeGoals.length === 0 && openProblems.length === 0 && responses.length === 0) return null;
  }

  const completedLessons = new Set(db.completedLessons[student.id] ?? []);
  const studentLabs = (db.labAttempts ?? []).filter((l) => l.studentId === student.id);
  const studentTests = (db.smartTestAttempts ?? []).filter((s) => s.studentId === student.id);
  const topicMap = new Map(db.topics.map((t) => [t.id, t]));
  const override = (db.missionOverrides ?? []).find((o) => o.studentId === student.id && o.status !== 'archived');

  // Choose focus strictly from student evidence:
  // 1. Assessment-confirmed gap
  // 2. Active student-selected goal
  // 3. Open student-reported difficulty
  // 4. First assessed topic (demo only if nothing else exists)
  const confirmedGap = gaps.find((g) => g.classification === 'assessment_confirmed_difficulty' || g.classification === 'possible_prerequisite_gap') ?? null;
  const activeGoal = activeGoals[0] ?? null;
  const openProblem = openProblems[0] ?? null;
  const assessedFallback = masteries.find((m) => m.attempts > 0) ?? (student.isDemo ? masteries[0] : null) ?? null;

  let focusTopicId: string | null = null;
  let focusTopicName = '';
  let focusSubject = '';
  let evidenceSupported = false;
  let reason = '';

  if (confirmedGap) {
    focusTopicId = confirmedGap.topicId;
    focusTopicName = confirmedGap.topicName;
    focusSubject = confirmedGap.subject;
    evidenceSupported = true;
    const matchedGoal = activeGoals.find(
      (g) => g.mappedTopicId === confirmedGap.topicId || g.topicTitle.toLowerCase() === confirmedGap.topicName.toLowerCase(),
    );
    reason = matchedGoal
      ? `Recommended because you selected ${confirmedGap.topicName} as a goal and answered ${confirmedGap.correct} out of ${confirmedGap.attempts} graded questions correctly.`
      : `Recommended because you answered ${confirmedGap.correct} out of ${confirmedGap.attempts} graded questions correctly on ${confirmedGap.topicName}.`;
  } else if (activeGoal) {
    focusTopicId = activeGoal.mappedTopicId;
    focusTopicName = activeGoal.topicTitle;
    focusSubject = activeGoal.subject;
    const m = focusTopicId ? masteries.find((x) => x.topicId === focusTopicId) : null;
    if (m && m.attempts > 0) {
      evidenceSupported = m.attempts >= 2;
      reason = `Recommended because you selected ${activeGoal.topicTitle} (${activeGoal.mode.replace('_', ' ')}) and answered ${m.correct} out of ${m.attempts} graded questions correctly.`;
    } else {
      evidenceSupported = false;
      reason = `Recommended because you selected ${activeGoal.topicTitle} as your learning goal. No graded answers recorded yet — start with a short diagnostic or concept guide.`;
    }
  } else if (openProblem) {
    focusTopicId = openProblem.mappedTopicId;
    focusTopicName = openProblem.topicTitle;
    focusSubject = openProblem.subject;
    const m = focusTopicId ? masteries.find((x) => x.topicId === focusTopicId) : null;
    if (m && m.attempts > 0) {
      evidenceSupported = m.attempts >= 2;
      reason = `Recommended because you reported difficulty with ${openProblem.topicTitle} and answered ${m.correct} out of ${m.attempts} graded questions correctly.`;
    } else {
      evidenceSupported = false;
      reason = `Recommended because you reported difficulty with ${openProblem.topicTitle}. Complete a short diagnostic to verify exact gaps before concluding weakness.`;
    }
  } else if (assessedFallback) {
    focusTopicId = assessedFallback.topicId;
    focusTopicName = assessedFallback.topicName;
    focusSubject = assessedFallback.subject;
    evidenceSupported = assessedFallback.attempts >= 2;
    reason = assessedFallback.attempts > 0
      ? `Recommended based on your ${assessedFallback.correct}/${assessedFallback.attempts} graded answers in ${assessedFallback.topicName}.`
      : `Demo profile preview for ${assessedFallback.topicName}.`;
  } else {
    return null;
  }

  const focusTopic = focusTopicId ? topicMap.get(focusTopicId) : null;
  // ONLY include a lab when it is genuinely relevant to the focus topic — never force a math/science lab!
  const labInfo = focusTopicId ? getRecommendedLabForTopic(focusTopicId) : null;

  const lessonDone = focusTopicId ? completedLessons.has(focusTopicId) : false;
  const retestDone = studentTests.some(
    (st) =>
      st.completedAt.slice(0, 10) === today &&
      (st.topicId === focusTopicId || st.subject.toLowerCase() === focusSubject.toLowerCase()),
  );
  const labDone = labInfo
    ? studentLabs.some((l) => l.labId === labInfo.labId && l.createdAt.slice(0, 10) === today)
    : false;

  const steps: MissionStep[] = [];

  // Step 1: Relevant prerequisite ONLY if the topic actually has one in the confirmed syllabus or topic graph
  const prereqTopicId = confirmedGap?.prerequisite?.topicId ?? focusTopic?.prerequisites[0] ?? null;
  const prereqTopic = prereqTopicId ? topicMap.get(prereqTopicId) : null;
  if (prereqTopic && prereqTopicId) {
    const prereqDone =
      confirmedGap?.prerequisite?.status === 'verified_strong' ||
      responses.filter((r) => r.topicId === prereqTopicId && r.answeredAt.slice(0, 10) === today).length >= 1;
    steps.push({
      id: `mission-${student.id}-prereq`,
      kind: 'prerequisite',
      title: `Check prerequisite: ${prereqTopic.name}`,
      description:
        confirmedGap?.prerequisite?.status === 'insufficient_evidence'
          ? 'Verify this prerequisite with a short check before assuming it is weak.'
          : `Confirm the foundation helpful for ${focusTopicName}.`,
      minutes: 5,
      completed: prereqDone,
      targetTopicId: prereqTopicId,
      targetSubject: prereqTopic.subject,
    });
  }

  // Step 2: Study / Concept Explanation (works for ANY subject including History, Telugu, Hindi, custom syllabi)
  steps.push({
    id: `mission-${student.id}-lesson`,
    kind: 'lesson',
    title: `Study concept: ${focusTopicName}`,
    description: confirmedGap?.misconceptionName
      ? `Address the recurring pattern: "${confirmedGap.misconceptionName}".`
      : openProblem?.description
      ? `Focused on your note: "${openProblem.description.slice(0, 90)}${openProblem.description.length > 90 ? '…' : ''}"`
      : `Review key explanations and worked examples for ${focusTopicName}.`,
    minutes: 10,
    completed: lessonDone,
    targetTopicId: focusTopicId ?? '',
    targetSubject: focusSubject,
  });

  // Step 3: ONLY show Practical Lab when supported for this exact topic!
  if (labInfo && focusTopicId) {
    steps.push({
      id: `mission-${student.id}-lab`,
      kind: 'lab',
      title: `Experiment: ${labInfo.labTitle}`,
      description: 'Predict the result first, run the simulation, and compare with the calculated value.',
      minutes: 10,
      completed: labDone,
      targetTopicId: focusTopicId,
      targetLabId: labInfo.labId,
      targetSubject: focusSubject,
    });
  }

  // Step 4: Diagnostic / Mastery Check
  steps.push({
    id: `mission-${student.id}-retest`,
    kind: 'retest',
    title: evidenceSupported ? `Mastery check: ${focusTopicName}` : `Short diagnostic: ${focusTopicName}`,
    description: focusTopicId
      ? 'Verify your understanding with actual graded answers.'
      : 'Ask the AI Mentor for custom practice questions tailored to this syllabus topic.',
    minutes: 5,
    completed: retestDone,
    targetTopicId: focusTopicId ?? '',
    targetSubject: focusSubject,
  });

  const completedCount = steps.filter((s) => s.completed).length;
  const progressPercent = Math.round((completedCount / Math.max(1, steps.length)) * 100);
  const totalMinutes = steps.reduce((sum, s) => sum + s.minutes, 0);

  return {
    date: today,
    focusTopicId,
    focusTopicName: override?.customTitle || focusTopicName,
    focusSubject,
    summary: override?.customNote || (
      evidenceSupported
        ? `Targeted ${totalMinutes}-minute plan for ${focusTopicName} based on your real evidence.`
        : `Student-selected focus on ${focusTopicName} (${focusSubject}).`
    ),
    reason,
    evidenceSupported,
    status:
      override?.status === 'accepted' || override?.status === 'postponed' || override?.status === 'skipped'
        ? override.status
        : 'active',
    customTitle: override?.customTitle ?? null,
    customNote: override?.customNote ?? null,
    postponedUntil: override?.postponedUntil ?? null,
    totalMinutes,
    completedCount,
    progressPercent,
    steps,
  };
}
