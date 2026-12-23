import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseSchema, Question, Student, Topic } from '../src/types/escore.ts';
import {
  auditAndRepairLegacyTopics,
  isMeaninglessTopicTitle,
  parseMultiSubjectSyllabusText,
} from './customSyllabus.ts';
import { verifyDeterministicMathConsistency } from './questionGenerator.ts';
import {
  computeWeakTopicsForStudent,
  createAdaptiveQuizSession,
  submitAdaptiveQuizAnswer,
} from './adaptiveQuiz.ts';

function makeStudent(id = 'stu-pdf-1'): Student {
  return {
    id,
    name: 'Aarav Rao',
    educationLevel: 'B.Tech 1st Year',
    boardOrUniversity: 'JNTU',
    streamOrBranch: 'CSE',
    semesterOrYear: '1st Year · Sem 1',
    subjects: ['Engineering Mathematics'],
    preferredLanguage: 'en',
    dailyStudyMinutes: 45,
    upcomingExamDate: null,
    upcomingExamName: '',
    isDemo: false,
    demoTag: null,
    streakDays: 0,
    lastStudyDate: new Date().toISOString(),
    theta: 0,
    createdAt: new Date().toISOString(),
  };
}

function makeTopic(overrides: Partial<Topic> & { id: string; name: string; subject: string }): Topic {
  return {
    unit: 'Unit 1',
    educationLevels: ['B.Tech 1st Year'],
    prerequisites: [],
    hasLessonContent: false,
    sampleContent: false,
    lesson: null,
    ...overrides,
  };
}

function makeQuestion(overrides: Partial<Question> & { id: string; topicId: string; subject: string }): Question {
  return {
    difficulty: 'foundation',
    difficultyB: -0.8,
    discriminationA: 1.0,
    type: 'mcq',
    prompt: 'What is 12 + 15?',
    options: [
      { id: 'a', label: '25' },
      { id: 'b', label: '27' },
      { id: 'c', label: '29' },
      { id: 'd', label: '31' },
    ],
    correctAnswer: 'b',
    hint: 'Add the tens and ones separately.',
    explanation: '12 + 15 = 27 because 10 + 10 = 20 and 2 + 5 = 7.',
    conceptTag: 'Addition',
    educationLevels: ['B.Tech 1st Year'],
    topicName: 'Linear Arithmetic',
    questionKind: 'numerical',
    source: 'gemini',
    originType: 'generated_practice',
    validationStatus: 'validated',
    sampleContent: false,
    ...overrides,
  };
}

function makeDb(student: Student, topics: Topic[], questions: Question[]): DatabaseSchema {
  return {
    students: [student],
    subjects: [],
    topics,
    syllabuses: [],
    academicRecords: [],
    questions,
    assessments: [],
    assessmentResponses: [],
    topicMastery: [],
    studyPlans: [],
    revisionSchedules: [],
    mistakeNotebook: [],
    achievements: [],
    completedLessons: {},
    completedStudyItems: {},
    syllabusUploads: [],
    confirmedSyllabuses: [],
    documents: [],
    labAttempts: [],
    smartTestAttempts: [],
    studentGoals: [],
    reportedProblems: [],
    missionOverrides: [],
    adaptiveQuizSessions: [],
    questionGenerationJobs: [],
    archivedLegacyTopics: [],
  };
}

function makeResponse(overrides: {
  id: string;
  assessmentId: string;
  studentId: string;
  questionId: string;
  subject: string;
  topicId: string;
  topicName: string;
  selectedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  responseTimeSec: number;
}) {
  return {
    ...overrides,
    difficulty: 'foundation' as const,
    hintUsed: false,
    predictedProbCorrect: 0.5,
    informationGainBits: 0.4,
    thetaBefore: 0,
    thetaAfter: overrides.isCorrect ? 0.2 : -0.2,
    detectedMisconceptionId: null,
    detectedMisconceptionName: null,
    detectedMisconceptionExplanation: null,
    answeredAt: new Date().toISOString(),
  };
}

test('isMeaninglessTopicTitle rejects bare variables, symbols, noise while keeping valid academic topics', () => {
  assert.equal(isMeaninglessTopicTitle('x'), true);
  assert.equal(isMeaninglessTopicTitle('y'), true);
  assert.equal(isMeaninglessTopicTitle('x y'), true);
  assert.equal(isMeaninglessTopicTitle('values'), true);
  assert.equal(isMeaninglessTopicTitle('Page 2'), true);
  assert.equal(isMeaninglessTopicTitle('dx/dy'), true);
  assert.equal(isMeaninglessTopicTitle('12345'), true);

  assert.equal(isMeaninglessTopicTitle("Rolle's Theorem"), false);
  assert.equal(isMeaninglessTopicTitle('Partial Differentiation of f(x, y)'), false);
  assert.equal(isMeaninglessTopicTitle('SQL'), false);
  assert.equal(isMeaninglessTopicTitle('CPU Scheduling'), false);
});

test('parseMultiSubjectSyllabusText splits multiple subjects, preserves pageRef, and filters noise', () => {
  const raw = `
[[PAGE 1]]
Subject: Engineering Mathematics
Academic level: B.Tech
Year: 1st Year
Semester: 1
Unit 1: Differential Calculus
- x
- y
- Rolle's Theorem
- Partial Differentiation of f(x, y)

[[PAGE 2]]
Subject: Programming for Problem Solving
Unit 1: C Basics
- Pointers and Arrays
- Recursion
- values
`;
  const parsed = parseMultiSubjectSyllabusText(raw);
  assert.equal(parsed.extracted, true);
  assert.ok(parsed.subjects && parsed.subjects.length === 2, 'expected 2 subjects');

  const math = parsed.subjects![0];
  assert.equal(math.subject, 'Engineering Mathematics');
  const mathTopics = math.units.flatMap((u) => u.topics);
  assert.equal(mathTopics.length, 2);
  assert.equal(mathTopics[0].title, "Rolle's Theorem");
  assert.equal(mathTopics[0].pageRef, 1);

  const prog = parsed.subjects![1];
  assert.equal(prog.subject, 'Programming for Problem Solving');
  const progTopics = prog.units.flatMap((u) => u.topics);
  assert.equal(progTopics.length, 2);
  assert.equal(progTopics[0].pageRef, 2);
  assert.ok((parsed.filteredNoiseCount ?? 0) >= 3);
});

test('verifyDeterministicMathConsistency catches contradictory arithmetic claims', () => {
  assert.equal(
    verifyDeterministicMathConsistency(
      'What is 12 + 15?',
      ['25', '27', '29', '31'],
      1,
      '12 + 15 = 27 directly.',
    ),
    true,
  );
  assert.equal(
    verifyDeterministicMathConsistency(
      'What is 12 + 15?',
      ['25', '27', '29', '31'],
      0,
      '12 + 15 = 27 directly.',
    ),
    false,
  );
  assert.equal(
    verifyDeterministicMathConsistency(
      'Calculate the result.',
      ['40', '42', '44', '46'],
      1,
      'Multiply 6 * 7 = 45 to get the value.',
    ),
    false,
  );
});

test('auditAndRepairLegacyTopics archives only unreferenced meaningless custom topics', () => {
  const student = makeStudent();
  const catalogBad = makeTopic({ id: 'cat-x', name: 'x', subject: 'Math' });
  const customBad = makeTopic({
    id: 'cust-y',
    name: 'y',
    subject: 'Math',
    studentId: student.id,
  });
  const customWithHistory = makeTopic({
    id: 'cust-z',
    name: 'z',
    subject: 'Math',
    studentId: student.id,
  });
  const customGood = makeTopic({
    id: 'cust-good',
    name: 'Laplace Transforms',
    subject: 'Math',
    studentId: student.id,
  });

  const db = makeDb(student, [catalogBad, customBad, customWithHistory, customGood], []);
  db.assessmentResponses.push(
    makeResponse({
      id: 'resp-1',
      assessmentId: 'a-1',
      studentId: student.id,
      questionId: 'q-1',
      subject: 'Math',
      topicId: 'cust-z',
      topicName: 'z',
      selectedAnswer: 'a',
      correctAnswer: 'b',
      isCorrect: false,
      responseTimeSec: 10,
    }),
  );

  const report = auditAndRepairLegacyTopics(db, student.id);
  assert.equal(report.archivedCount, 1);
  assert.deepEqual(report.archivedNames, ['y']);
  assert.equal(db.topics.some((t) => t.id === 'cat-x'), true);
  assert.equal(db.topics.some((t) => t.id === 'cust-z'), true);
  assert.equal(db.topics.some((t) => t.id === 'cust-good'), true);
  assert.equal(db.topics.some((t) => t.id === 'cust-y'), false);
  assert.equal(db.archivedLegacyTopics?.length, 1);
});

test('computeWeakTopicsForStudent surfaces real weak topics and ignores clean history', () => {
  const student = makeStudent();
  const t1 = makeTopic({ id: 't-calc', name: 'Partial Derivatives', subject: 'Engineering Mathematics' });
  const t2 = makeTopic({ id: 't-int', name: 'Definite Integrals', subject: 'Engineering Mathematics' });
  const q1 = makeQuestion({ id: 'q-1', topicId: t1.id, subject: t1.subject });
  const q2 = makeQuestion({ id: 'q-2', topicId: t2.id, subject: t2.subject });

  const db = makeDb(student, [t1, t2], [q1, q2]);
  assert.equal(computeWeakTopicsForStudent(db, student, 'btech', []).length, 0);

  db.assessmentResponses.push(
    makeResponse({
      id: 'r1',
      assessmentId: 'as1',
      studentId: student.id,
      questionId: q1.id,
      subject: t1.subject,
      topicId: t1.id,
      topicName: t1.name,
      selectedAnswer: 'a',
      correctAnswer: 'b',
      isCorrect: false,
      responseTimeSec: 12,
    }),
    makeResponse({
      id: 'r2',
      assessmentId: 'as1',
      studentId: student.id,
      questionId: q1.id,
      subject: t1.subject,
      topicId: t1.id,
      topicName: t1.name,
      selectedAnswer: 'c',
      correctAnswer: 'b',
      isCorrect: false,
      responseTimeSec: 15,
    }),
  );

  const weak = computeWeakTopicsForStudent(db, student, 'btech', []);
  assert.equal(weak.length, 1);
  assert.equal(weak[0].topicId, t1.id);
  assert.equal(weak[0].accuracyPercent, 0);
  assert.equal(weak[0].attempts, 2);
});

test('createAdaptiveQuizSession persists quizType and submitAdaptiveQuizAnswer populates workedExample for numerical questions', () => {
  const student = makeStudent();
  const topic = makeTopic({ id: 't-num', name: 'Linear Arithmetic', subject: 'Engineering Mathematics' });
  const q1 = makeQuestion({ id: 'q-num-1', topicId: topic.id, subject: topic.subject });
  const db = makeDb(student, [topic], [q1]);

  const created = createAdaptiveQuizSession({
    db,
    student,
    levelGroup: 'btech',
    subject: topic.subject,
    topicId: topic.id,
    totalQuestions: 1,
    quizType: 'topic',
  });
  assert.ok(!('error' in created));
  assert.equal(created.session.quizType, 'topic');

  const submitted = submitAdaptiveQuizAnswer({
    db,
    student,
    session: created.session,
    questionId: q1.id,
    selectedAnswer: 'a',
    skipped: false,
    hintUsed: false,
    responseTimeSec: 8,
  });
  assert.ok(!('error' in submitted));
  assert.equal(submitted.item.status, 'incorrect');
  assert.ok(submitted.item.workedExample && submitted.item.workedExample.length > 0);
});
