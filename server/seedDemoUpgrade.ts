import type {
  AcademicRecord,
  Assessment,
  AssessmentResponse,
  DatabaseSchema,
  LabAttempt,
  MistakeEntry,
  Question,
  SmartTestAttempt,
  StreakEvent,
  Student,
} from '../src/types/escore.ts';
import { ADAPTIVE_EXTRA_QUESTIONS, ADAPTIVE_EXTRA_TOPICS } from './adaptiveQuestionBank.ts';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function dateDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const EXTRA_QUESTIONS: Question[] = [
  {
    id: 'q-int-up-1',
    educationLevels: ['Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Engineering Mathematics',
    topicId: 'btech-integration',
    topicName: 'Integration Techniques',
    difficulty: 'foundation',
    difficultyB: -0.4,
    discriminationA: 1.35,
    type: 'mcq',
    prompt: 'Evaluate the indefinite integral ∫ 3x² dx (with constant C).',
    options: [
      { id: 'a', label: 'x³ + C' },
      {
        id: 'b',
        label: '6x + C',
        misconceptionId: 'misc-int-diff-swap',
        misconceptionName: 'Differentiated instead of integrating',
        misconceptionExplanation: 'You multiplied by the exponent and decreased it (6x), which is d/dx(3x²), not ∫ 3x² dx.',
      },
      {
        id: 'c',
        label: '3x³ + C',
        misconceptionId: 'misc-int-no-divide',
        misconceptionName: 'Forgot to divide by new exponent',
        misconceptionExplanation: 'The power rule divides by (n + 1): 3 · x³ / 3 simplifies to x³.',
      },
      { id: 'd', label: 'x² + C' },
    ],
    correctAnswer: 'a',
    hint: 'Apply the power rule: increase the exponent by 1 and divide by the new exponent.',
    explanation: '∫ 3x² dx = 3 · (x³ / 3) + C = x³ + C. Differentiating x³ confirms 3x².',
    conceptTag: 'Power rule integration',
    sampleContent: true,
  },
  {
    id: 'q-int-num-1',
    educationLevels: ['Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Engineering Mathematics',
    topicId: 'btech-integration',
    topicName: 'Integration Techniques',
    difficulty: 'core',
    difficultyB: 0.35,
    discriminationA: 1.4,
    type: 'short_answer',
    prompt: 'Numerical: Evaluate the definite integral ∫₀² 3x² dx. Enter the exact number.',
    options: [],
    correctAnswer: '8',
    hint: 'Find the antiderivative F(x) = x³, then compute F(2) − F(0).',
    explanation: 'F(x) = x³. Evaluating from 0 to 2 gives 2³ − 0³ = 8.',
    conceptTag: 'Definite integral',
    sampleContent: true,
  },
  {
    id: 'q-diff-up-1',
    educationLevels: ['Intermediate 1st Year', 'Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Engineering Mathematics',
    topicId: 'int-diff',
    topicName: 'Differentiation & Chain Rule',
    difficulty: 'foundation',
    difficultyB: -0.35,
    discriminationA: 1.3,
    type: 'mcq',
    prompt: 'Find the derivative f′(x) of f(x) = (2x + 3)².',
    options: [
      { id: 'a', label: '4(2x + 3)' },
      {
        id: 'b',
        label: '2(2x + 3)',
        misconceptionId: 'misc-chain-inner',
        misconceptionName: 'Dropped inner derivative in chain rule',
        misconceptionExplanation: 'Chain rule requires multiplying by d/dx(2x + 3) = 2: 2(2x + 3) · 2 = 4(2x + 3).',
      },
      { id: 'c', label: '(2x + 3)³ / 3' },
      { id: 'd', label: '2x + 3' },
    ],
    correctAnswer: 'a',
    hint: 'Differentiate the outer square first, then multiply by the derivative of 2x + 3.',
    explanation: 'By the chain rule, f′(x) = 2(2x + 3) · 2 = 4(2x + 3).',
    conceptTag: 'Chain rule',
    sampleContent: true,
  },
  {
    id: 'q-diff-2',
    educationLevels: ['Intermediate 1st Year', 'Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Engineering Mathematics',
    topicId: 'int-diff',
    topicName: 'Differentiation & Chain Rule',
    difficulty: 'core',
    difficultyB: 0.15,
    discriminationA: 1.25,
    type: 'short_answer',
    prompt: 'Numerical: What is the slope of the tangent to f(x) = x² + 3x at x = 2?',
    options: [],
    correctAnswer: '7',
    hint: 'Compute f′(x) = 2x + 3, then substitute x = 2.',
    explanation: 'f′(x) = 2x + 3. At x = 2, f′(2) = 2(2) + 3 = 7.',
    conceptTag: 'Tangent slope',
    sampleContent: true,
  },
  {
    id: 'q-diff-3',
    educationLevels: ['Intermediate 1st Year', 'Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Engineering Mathematics',
    topicId: 'int-diff',
    topicName: 'Differentiation & Chain Rule',
    difficulty: 'foundation',
    difficultyB: -0.6,
    discriminationA: 1.15,
    type: 'true_false',
    prompt: 'True or False: Adding a constant c to f(x) changes the derivative f′(x).',
    options: [
      { id: 'true', label: 'True', misconceptionId: 'misc-const-deriv', misconceptionName: 'Treated constant derivative as non-zero', misconceptionExplanation: 'Vertical shifts do not tilt the curve, so d/dx(c) = 0.' },
      { id: 'false', label: 'False' },
    ],
    correctAnswer: 'false',
    hint: 'Think about whether shifting a curve vertically changes the steepness of its tangent line.',
    explanation: 'False. The derivative of any constant is 0, so f(x) + c has the same slope as f(x).',
    conceptTag: 'Constant rule',
    sampleContent: true,
  },
  {
    id: 'q-elec-num-1',
    educationLevels: ['Classes 9–10', 'Intermediate 1st Year', 'Intermediate 2nd Year', 'B.Tech 1st Year', 'B.Tech 2nd Year'],
    subject: 'Science',
    topicId: 'c10-electricity',
    topicName: 'Electricity & Ohm’s Law',
    difficulty: 'foundation',
    difficultyB: -0.5,
    discriminationA: 1.3,
    type: 'short_answer',
    prompt: 'Numerical: A 12V battery is connected across a 4Ω resistor. Calculate the current I in Amperes (enter number only).',
    options: [],
    correctAnswer: '3',
    hint: 'Apply Ohm’s Law: I = V / R.',
    explanation: 'By Ohm’s Law, I = V / R = 12 / 4 = 3 A.',
    conceptTag: 'Ohms law',
    sampleContent: true,
  },
];

export function applyDemoUpgradeMigration(db: DatabaseSchema): void {
  // Ensure additive arrays exist safely
  db.documents = db.documents ?? [];
  db.mentorConversations = db.mentorConversations ?? [];
  db.labAttempts = db.labAttempts ?? [];
  db.streakEvents = db.streakEvents ?? [];
  db.smartTestAttempts = db.smartTestAttempts ?? [];
  db.adaptiveQuizSessions = db.adaptiveQuizSessions ?? [];

  // Ensure extra verified Adaptive Quiz topics exist BEFORE merging questions
  const existingTopics = new Set(db.topics.map((t) => t.id));
  for (const t of ADAPTIVE_EXTRA_TOPICS) {
    if (!existingTopics.has(t.id)) {
      db.topics.push(t);
      existingTopics.add(t.id);
    }
  }

  // Ensure extra verified questions exist
  const existingQ = new Set(db.questions.map((q) => q.id));
  for (const q of [...EXTRA_QUESTIONS, ...ADAPTIVE_EXTRA_QUESTIONS]) {
    if (!existingQ.has(q.id)) {
      db.questions.push(q);
      existingQ.add(q.id);
    }
  }

  // Ensure fictional B.Tech demonstration student "Arjun Verma" exists for the full learning cycle demo
  const arjunId = 'demo-btech-arjun';
  if (!db.students.some((s) => s.id === arjunId)) {
    const arjun: Student = {
      id: arjunId,
      name: 'Arjun Verma',
      educationLevel: 'B.Tech 1st Year',
      boardOrUniversity: 'NIT Warangal (Fictional Demo)',
      streamOrBranch: 'CSE',
      semesterOrYear: 'Semester 2',
      subjects: ['Engineering Mathematics', 'Science', 'Data Structures'],
      preferredLanguage: 'English',
      bilingualMode: false,
      avatarColor: 'cyan',
      learningStyle: 'Interactive Labs & Visual Proofs',
      academicGoals: 'Master calculus foundations and raise Engineering Mathematics above 85% before End-Terms.',
      dailyStudyMinutes: 35,
      upcomingExamDate: dateDaysFromNow(11),
      upcomingExamName: 'Calculus & Physics End-Term',
      isDemo: true,
      demoTag: 'B.Tech Full Cycle Demo',
      streakDays: 4,
      longestStreakDays: 7,
      lastStudyDate: dateDaysAgo(0),
      theta: -0.05,
      createdAt: isoDaysAgo(24),
    };
    db.students.push(arjun);

    const arjunRecords: AcademicRecord[] = [
      {
        id: 'rec-arj-1',
        studentId: arjunId,
        subject: 'Engineering Mathematics',
        topicId: null,
        topicName: null,
        examName: 'Math Quiz 1',
        marksObtained: 14,
        maxMarks: 25,
        examDate: dateDaysAgo(21),
        source: 'manual',
        notes: 'Fictional demo record: algebra solid, struggled with calculus signs.',
        createdAt: isoDaysAgo(21),
      },
      {
        id: 'rec-arj-2',
        studentId: arjunId,
        subject: 'Science',
        topicId: 'c10-electricity',
        topicName: 'Electricity & Ohm’s Law',
        examName: 'Circuit Lab Check',
        marksObtained: 19,
        maxMarks: 25,
        examDate: dateDaysAgo(10),
        source: 'manual',
        notes: 'Fictional demo record: good grasp of Ohm’s Law.',
        createdAt: isoDaysAgo(10),
      },
      {
        id: 'rec-arj-3',
        studentId: arjunId,
        subject: 'Engineering Mathematics',
        topicId: 'btech-integration',
        topicName: 'Integration Techniques',
        examName: 'Integration Diagnostic',
        marksObtained: 1,
        maxMarks: 3,
        examDate: dateDaysAgo(2),
        source: 'assessment',
        notes: 'Fictional demo record: flagged suspected learning gap in integration power rule.',
        createdAt: isoDaysAgo(2),
      },
    ];
    db.academicRecords.push(...arjunRecords);

    const arjunAssessment: Assessment = {
      id: 'asmt-arj-1',
      studentId: arjunId,
      subject: 'Engineering Mathematics',
      topicId: 'btech-integration',
      mode: 'diagnostic',
      title: 'Calculus Diagnostic (Demo)',
      startedAt: isoDaysAgo(2),
      completedAt: isoDaysAgo(2),
      totalQuestions: 3,
      correctCount: 1,
      startingTheta: 0.1,
      endingTheta: -0.05,
      currentDifficulty: 'foundation',
      active: false,
    };
    db.assessments.push(arjunAssessment);

    const arjunResponses: AssessmentResponse[] = [
      {
        id: 'resp-arj-1',
        assessmentId: 'asmt-arj-1',
        studentId: arjunId,
        questionId: 'q-int-up-1',
        subject: 'Engineering Mathematics',
        topicId: 'btech-integration',
        topicName: 'Integration Techniques',
        difficulty: 'foundation',
        selectedAnswer: 'b',
        correctAnswer: 'a',
        isCorrect: false,
        hintUsed: false,
        predictedProbCorrect: 0.62,
        informationGainBits: 0.96,
        thetaBefore: 0.1,
        thetaAfter: -0.1,
        detectedMisconceptionId: 'misc-int-diff-swap',
        detectedMisconceptionName: 'Differentiated instead of integrating',
        detectedMisconceptionExplanation:
          'You multiplied by the exponent and decreased it (6x), which is d/dx(3x²), not ∫ 3x² dx.',
        responseTimeSec: 26,
        answeredAt: isoDaysAgo(2),
      },
      {
        id: 'resp-arj-2',
        assessmentId: 'asmt-arj-1',
        studentId: arjunId,
        questionId: 'q-int-num-1',
        subject: 'Engineering Mathematics',
        topicId: 'btech-integration',
        topicName: 'Integration Techniques',
        difficulty: 'core',
        selectedAnswer: '6',
        correctAnswer: '8',
        isCorrect: false,
        hintUsed: false,
        predictedProbCorrect: 0.45,
        informationGainBits: 0.99,
        thetaBefore: -0.1,
        thetaAfter: -0.22,
        detectedMisconceptionId: 'misc-int-no-divide',
        detectedMisconceptionName: 'Forgot to divide by new exponent',
        detectedMisconceptionExplanation:
          'Evaluate the antiderivative F(x) = x³ at upper and lower limits: 2³ − 0³ = 8.',
        responseTimeSec: 34,
        answeredAt: isoDaysAgo(2),
      },
      {
        id: 'resp-arj-3',
        assessmentId: 'asmt-arj-1',
        studentId: arjunId,
        questionId: 'q-elec-num-1',
        subject: 'Science',
        topicId: 'c10-electricity',
        topicName: 'Electricity & Ohm’s Law',
        difficulty: 'foundation',
        selectedAnswer: '3',
        correctAnswer: '3',
        isCorrect: true,
        hintUsed: false,
        predictedProbCorrect: 0.71,
        informationGainBits: 0.87,
        thetaBefore: -0.22,
        thetaAfter: -0.05,
        detectedMisconceptionId: null,
        detectedMisconceptionName: null,
        detectedMisconceptionExplanation: null,
        responseTimeSec: 15,
        answeredAt: isoDaysAgo(1),
      },
    ];
    db.assessmentResponses.push(...arjunResponses);

    // Ensure foundational algebra has verified mastery evidence so the readiness map is truthful
    const extraBaseResponses: AssessmentResponse[] = [
      {
        id: 'resp-arj-alg-1',
        assessmentId: 'asmt-arj-1',
        studentId: arjunId,
        questionId: 'q-quad-1',
        subject: 'Mathematics',
        topicId: 'c10-quadratics',
        topicName: 'Quadratic Equations',
        difficulty: 'core',
        selectedAnswer: 'b',
        correctAnswer: 'b',
        isCorrect: true,
        hintUsed: false,
        predictedProbCorrect: 0.74,
        informationGainBits: 0.83,
        thetaBefore: 0.0,
        thetaAfter: 0.08,
        detectedMisconceptionId: null,
        detectedMisconceptionName: null,
        detectedMisconceptionExplanation: null,
        responseTimeSec: 19,
        answeredAt: isoDaysAgo(6),
      },
      {
        id: 'resp-arj-alg-2',
        assessmentId: 'asmt-arj-1',
        studentId: arjunId,
        questionId: 'q-quad-2',
        subject: 'Mathematics',
        topicId: 'c10-quadratics',
        topicName: 'Quadratic Equations',
        difficulty: 'core',
        selectedAnswer: 'b',
        correctAnswer: 'b',
        isCorrect: true,
        hintUsed: false,
        predictedProbCorrect: 0.7,
        informationGainBits: 0.88,
        thetaBefore: 0.08,
        thetaAfter: 0.16,
        detectedMisconceptionId: null,
        detectedMisconceptionName: null,
        detectedMisconceptionExplanation: null,
        responseTimeSec: 21,
        answeredAt: isoDaysAgo(5),
      },
    ];
    db.assessmentResponses.push(...extraBaseResponses);

    const arjunMistakes: MistakeEntry[] = [
      {
        id: 'mk-arj-1',
        studentId: arjunId,
        questionId: 'q-int-up-1',
        subject: 'Engineering Mathematics',
        topicId: 'btech-integration',
        topicName: 'Integration Techniques',
        prompt: 'Evaluate the indefinite integral ∫ 3x² dx (with constant C).',
        selectedAnswerLabel: '6x + C',
        correctAnswerLabel: 'x³ + C',
        explanation: '∫ 3x² dx = 3 · (x³ / 3) + C = x³ + C. Differentiating x³ confirms 3x².',
        misconceptionName: 'Differentiated instead of integrating',
        misconceptionExplanation:
          'You multiplied by the exponent and decreased it (6x), which is d/dx(3x²), not ∫ 3x² dx.',
        resolved: false,
        attemptsSinceWrong: 0,
        createdAt: isoDaysAgo(2),
        resolvedAt: null,
      },
      {
        id: 'mk-arj-2',
        studentId: arjunId,
        questionId: 'q-int-num-1',
        subject: 'Engineering Mathematics',
        topicId: 'btech-integration',
        topicName: 'Integration Techniques',
        prompt: 'Numerical: Evaluate the definite integral ∫₀² 3x² dx. Enter the exact number.',
        selectedAnswerLabel: '6',
        correctAnswerLabel: '8',
        explanation: 'F(x) = x³. Evaluating from 0 to 2 gives 2³ − 0³ = 8.',
        misconceptionName: 'Forgot to divide by new exponent',
        misconceptionExplanation: 'Remember to divide by n + 1 before substituting the integration limits.',
        resolved: false,
        attemptsSinceWrong: 0,
        createdAt: isoDaysAgo(2),
        resolvedAt: null,
      },
    ];
    db.mistakeNotebook.push(...arjunMistakes);

    const arjunLab: LabAttempt = {
      id: 'lab-arj-seed-1',
      studentId: arjunId,
      labId: 'physics-ohms-law',
      labTitle: "Ohm's Law Circuit Lab",
      category: 'physics',
      topicId: 'c10-electricity',
      parameters: { voltage: 12, resistance: 4 },
      predictedValue: 3,
      actualValue: 3,
      actualUnit: 'A',
      predictionErrorPercent: 0,
      predictionAccuracyLabel: 'Spot on',
      comparisonExplanation: 'Excellent intuition! I = V / R = 12V / 4Ω = 3 A.',
      masteryCheckPassed: true,
      createdAt: isoDaysAgo(1),
    };
    db.labAttempts.push(arjunLab);

    const arjunSmartTest: SmartTestAttempt = {
      id: 'st-arj-seed-1',
      studentId: arjunId,
      title: 'Calculus Diagnostic (Demo)',
      testType: 'diagnostic',
      subject: 'Engineering Mathematics',
      topicId: 'btech-integration',
      difficulty: 'foundation',
      totalQuestions: 2,
      correctCount: 0,
      scorePercent: 0,
      timeTakenSec: 118,
      timedLimitSec: 300,
      autoSubmitted: false,
      topicBreakdown: [
        { topicId: 'btech-integration', topicName: 'Integration Techniques', correct: 0, total: 2, percent: 0 },
      ],
      completedAt: isoDaysAgo(2),
    };
    db.smartTestAttempts.push(arjunSmartTest);

    const arjunStreakEvents: StreakEvent[] = [
      { id: 'se-arj-1', studentId: arjunId, localDate: dateDaysAgo(3), activityType: 'lesson', refId: 'c10-quadratics', label: 'Reviewed Quadratic Equations', xpAwarded: 40, createdAt: isoDaysAgo(3) },
      { id: 'se-arj-2', studentId: arjunId, localDate: dateDaysAgo(2), activityType: 'smart_test', refId: 'st-arj-seed-1', label: 'Completed Calculus Diagnostic', xpAwarded: 60, createdAt: isoDaysAgo(2) },
      { id: 'se-arj-3', studentId: arjunId, localDate: dateDaysAgo(1), activityType: 'lab_experiment', refId: 'lab-arj-seed-1', label: "Completed Ohm's Law Circuit Lab", xpAwarded: 55, createdAt: isoDaysAgo(1) },
      { id: 'se-arj-4', studentId: arjunId, localDate: dateDaysAgo(0), activityType: 'assessment', refId: 'resp-arj-3', label: 'Answered Electricity Check', xpAwarded: 25, createdAt: isoDaysAgo(0) },
    ];
    db.streakEvents.push(...arjunStreakEvents);

    db.completedLessons[arjunId] = ['c10-quadratics'];
  }

  // Seed historical streak events for existing demo students once so calendars render real activity
  for (const sid of ['demo-class10', 'demo-btech']) {
    const hasEvents = db.streakEvents.some((e) => e.studentId === sid);
    const exists = db.students.some((s) => s.id === sid);
    if (!hasEvents && exists) {
      const days = sid === 'demo-class10' ? 6 : 9;
      for (let i = 0; i < Math.min(days, 7); i++) {
        db.streakEvents.push({
          id: `se-${sid}-seed-${i}`,
          studentId: sid,
          localDate: dateDaysAgo(i),
          activityType: i % 2 === 0 ? 'assessment' : 'lesson',
          refId: `seed-${sid}-${i}`,
          label: i % 2 === 0 ? 'Adaptive practice session (Demo)' : 'Topic lesson & check (Demo)',
          xpAwarded: i % 2 === 0 ? 45 : 35,
          createdAt: isoDaysAgo(i),
        });
      }
    }
  }

  // Safe additive migration for Student-led Syllabus & Readiness Map
  db.syllabusUploads = db.syllabusUploads ?? [];
  db.confirmedSyllabuses = db.confirmedSyllabuses ?? [];

  const arjunMapId = 'cmap-arj-demo-1';
  if (
    db.students.some((s) => s.id === 'demo-btech-arjun') &&
    !db.confirmedSyllabuses.some((m) => m.id === arjunMapId)
  ) {
    const uploadId = 'supl-arj-demo-1';
    const rawText = [
      'Unit 1: Quadratic Equations & Algebra Review',
      'Unit 2: Differentiation & Chain Rule: Power rule, product rule, chain rule',
      'Unit 3: Integration Techniques: Definite integrals, area under curves',
      'Unit 4: Electricity & Ohm’s Law: DC circuits, series and parallel resistors',
      'Unit 5: Vectors & Eigenvalues: Dot product, matrix rank, characteristic equation',
    ].join('\n');

    db.syllabusUploads.push({
      id: uploadId,
      studentId: 'demo-btech-arjun',
      subject: 'Engineering Mathematics & Physics',
      title: 'Semester 2 Fictional Demo Syllabus',
      sourceType: 'text',
      originalFileName: 'sem2-fictional-syllabus.txt',
      originalMimeType: 'text/plain',
      originalRawText: rawText,
      extractionStatus: 'extracted',
      extractionNotes: 'Fictional demonstration syllabus loaded safely for interactive showcase.',
      examDate: dateDaysFromNow(11),
      createdAt: isoDaysAgo(4),
    });

    db.confirmedSyllabuses.push({
      id: arjunMapId,
      studentId: 'demo-btech-arjun',
      uploadId,
      subject: 'Engineering Mathematics & Physics',
      title: 'Semester 2 Fictional Demo Syllabus',
      examDate: dateDaysFromNow(11),
      originalLanguageText: rawText,
      topics: [
        {
          id: 'sn-arj-quad',
          unit: 'Unit 1',
          chapterTitle: 'Quadratic Equations & Algebra Review',
          topicTitle: 'Quadratic Equations',
          subtopics: ['Factoring', 'Discriminant', 'Roots'],
          order: 1,
          examDate: dateDaysFromNow(11),
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'c10-quadratics',
          hasContent: true,
          completed: true,
        },
        {
          id: 'sn-arj-diff',
          unit: 'Unit 2',
          chapterTitle: 'Differentiation & Chain Rule',
          topicTitle: 'Differentiation & Chain Rule',
          subtopics: ['Power rule', 'Product rule', 'Chain rule'],
          order: 2,
          examDate: dateDaysFromNow(11),
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'int-diff',
          hasContent: true,
          completed: false,
        },
        {
          id: 'sn-arj-int',
          unit: 'Unit 3',
          chapterTitle: 'Integration Techniques',
          topicTitle: 'Integration Techniques',
          subtopics: ['Definite integrals', 'Area under curves'],
          order: 3,
          examDate: dateDaysFromNow(11),
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'btech-integration',
          hasContent: true,
          completed: false,
        },
        {
          id: 'sn-arj-elec',
          unit: 'Unit 4',
          chapterTitle: 'Electricity & Ohm’s Law',
          topicTitle: 'Electricity & Ohm’s Law',
          subtopics: ['DC circuits', 'Series and parallel resistors'],
          order: 4,
          examDate: dateDaysFromNow(11),
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'c10-electricity',
          hasContent: true,
          completed: false,
        },
        {
          id: 'sn-arj-vec',
          unit: 'Unit 5',
          chapterTitle: 'Vectors & Eigenvalues',
          topicTitle: 'Vectors & Eigenvalues',
          subtopics: ['Dot product', 'Matrix rank', 'Characteristic equation'],
          order: 5,
          examDate: dateDaysFromNow(11),
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: null,
          hasContent: false,
          completed: false,
        },
      ],
      prerequisiteLinks: [
        {
          id: 'pl-arj-1',
          fromId: 'sn-arj-quad',
          toId: 'sn-arj-diff',
          fromLabel: 'Quadratic Equations',
          toLabel: 'Differentiation & Chain Rule',
          isExternalSupporting: false,
          status: 'confirmed',
          reason: 'Confirmed by student: polynomial algebra helps differentiate quadratic terms.',
        },
        {
          id: 'pl-arj-2',
          fromId: 'sn-arj-diff',
          toId: 'sn-arj-int',
          fromLabel: 'Differentiation & Chain Rule',
          toLabel: 'Integration Techniques',
          isExternalSupporting: false,
          status: 'suggested',
          reason: 'Suggested (unconfirmed): integration reverses differentiation rules.',
        },
        {
          id: 'pl-arj-3',
          fromId: 'ext:basic-trigonometry',
          toId: 'sn-arj-vec',
          fromLabel: 'Basic Trigonometry (cos θ)',
          toLabel: 'Vectors & Eigenvalues',
          isExternalSupporting: true,
          status: 'suggested',
          reason: 'Optional supporting topic outside your uploaded syllabus for vector dot products.',
        },
      ],
      confirmedAt: isoDaysAgo(4),
      updatedAt: isoDaysAgo(1),
    });
  }
}
