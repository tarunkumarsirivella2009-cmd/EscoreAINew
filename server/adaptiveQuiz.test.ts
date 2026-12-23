import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { repairQuestionBank } from './questionRepair.ts';
import {
  buildAdaptiveQuizCatalog,
  computeAdaptiveQuizResults,
  computeStartingDifficultyLevel,
  createAdaptiveQuizSession,
  getActiveSessionsForStudent,
  isValidQuizQuestion,
  selectNextRuleBasedQuestion,
  submitAdaptiveQuizAnswer,
} from './adaptiveQuiz.ts';
import { ADAPTIVE_EXTRA_QUESTIONS, ADAPTIVE_EXTRA_TOPICS } from './adaptiveQuestionBank.ts';
import type { DatabaseSchema, Question, Student } from '../src/types/escore.ts';

function createFreshDb(): DatabaseSchema {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  repairQuestionBank(db);
  return db;
}

function makeStudent(overrides: Partial<Student>): Student {
  return {
    id: 'test-student',
    name: 'Test Learner',
    educationLevel: 'Classes 9–10',
    boardOrUniversity: 'CBSE',
    streamOrBranch: '',
    semesterOrYear: '',
    subjects: ['Mathematics', 'Science'],
    preferredLanguage: 'English',
    bilingualMode: false,
    avatarColor: 'indigo',
    learningStyle: 'Visual',
    academicGoals: 'Practice steadily',
    dailyStudyMinutes: 30,
    upcomingExamDate: null,
    upcomingExamName: '',
    isDemo: false,
    demoTag: '',
    streakDays: 0,
    longestStreakDays: 0,
    lastStudyDate: '',
    theta: 0,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('Adaptive Quiz question bank integrity', () => {
  it('merges extra topics and questions with unique IDs and valid answer keys', () => {
    const db = createFreshDb();
    const topicIds = db.topics.map((t) => t.id);
    assert.equal(new Set(topicIds).size, topicIds.length, 'Duplicate topic IDs detected');

    const questionIds = db.questions.map((q) => q.id);
    assert.equal(new Set(questionIds).size, questionIds.length, 'Duplicate question IDs detected');

    const topicMap = new Map(db.topics.map((t) => [t.id, t]));
    for (const t of ADAPTIVE_EXTRA_TOPICS) {
      assert.ok(topicMap.has(t.id), `Missing topic ${t.id} after migration`);
    }
    for (const q of ADAPTIVE_EXTRA_QUESTIONS) {
      assert.ok(
        isValidQuizQuestion(q, topicMap),
        `Invalid adaptive question ${q.id}`,
      );
      const t = topicMap.get(q.topicId);
      assert.ok(t, `Question ${q.id} references missing topic ${q.topicId}`);
      assert.equal(
        q.subject.toLowerCase(),
        t.subject.toLowerCase(),
        `Question ${q.id} subject mismatch: ${q.subject} vs ${t.subject}`,
      );
      assert.ok(
        q.difficultyLevel && q.difficultyLevel >= 1 && q.difficultyLevel <= 5,
        `Question ${q.id} missing valid difficultyLevel 1..5`,
      );
    }
  });
});

describe('Adaptive Quiz catalog scoping & zero-question honesty', () => {
  it('exposes real topics and counts across all 5 academic level groups', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'scope-tester', educationLevel: 'Classes 9–10' });
    db.students.push(student);

    const groups = ['preschool', 'classes_1_5', 'classes_6_10', 'intermediate', 'btech'] as const;
    for (const grp of groups) {
      const catalog = buildAdaptiveQuizCatalog(db, student, grp);
      assert.equal(catalog.selectedLevelGroup, grp);
      assert.ok(catalog.subjects.length >= 1, `Expected subjects for ${grp}`);
      const totalQs = catalog.subjects.reduce((sum, s) => sum + s.availableCount, 0);
      assert.ok(totalQs >= 5, `Expected at least 5 valid questions for ${grp}, got ${totalQs}`);
    }
  });

  it('refuses to start a 0-question topic and returns the exact honest empty message', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'zero-tester', educationLevel: 'B.Tech 1st Year' });
    db.students.push(student);

    const outcome = createAdaptiveQuizSession({
      db,
      student,
      levelGroup: 'btech',
      subject: 'Engineering Physics',
      topicId: 'non-existent-topic',
      totalQuestions: 5,
    });

    assert.ok('error' in outcome);
    assert.equal(
      outcome.error,
      'No practice questions are available for this topic yet. Please select another topic.',
    );
    assert.equal(outcome.availableCount, 0);
  });
});

describe('Adaptive Quiz rule-based 5-level engine', () => {
  it('starts at level 1 when no reliable independent history exists', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'fresh-start', educationLevel: 'Classes 1–5' });
    db.students.push(student);

    assert.equal(
      computeStartingDifficultyLevel(db, student.id, 'Mathematics', 'elem-fractions'),
      1,
    );
  });

  it('steps up after 2 consecutive independent correct answers, holds on hint, and drops on incorrect', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'rule-tester', educationLevel: 'B.Tech 1st Year' });
    db.students.push(student);

    // Ensure clean pool with exact levels 1..5 in same topic
    const created = createAdaptiveQuizSession({
      db,
      student,
      levelGroup: 'btech',
      subject: 'Data Structures',
      topicId: 'btech-dsa',
      totalQuestions: 6,
    });
    assert.ok(!('error' in created));
    const { session } = created;
    const firstQ = db.questions.find((q) => q.id === session.currentQuestionId)!;
    assert.equal(session.currentDifficultyLevel, 1);

    // Q1: Independent correct -> streak = 1, still near level 1
    const r1 = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: firstQ.id,
      selectedAnswer: firstQ.correctAnswer,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 12,
    });
    assert.equal(r1.item.status, 'correct');
    assert.equal(session.consecutiveIndependentCorrect, 1);

    // Q2: Hint-assisted correct -> streak MUST reset to 0 and NOT escalate difficulty
    const q2 = db.questions.find((q) => q.id === session.currentQuestionId)!;
    const r2 = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q2.id,
      selectedAnswer: q2.correctAnswer,
      skipped: false,
      hintUsed: true,
      responseTimeSec: 18,
    });
    assert.equal(r2.item.status, 'correct');
    assert.equal(r2.item.hintUsed, true);
    assert.equal(session.consecutiveIndependentCorrect, 0);

    // Q3 + Q4: Two consecutive independent correct answers -> difficulty steps up
    const q3 = db.questions.find((q) => q.id === session.currentQuestionId)!;
    submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q3.id,
      selectedAnswer: q3.correctAnswer,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 10,
    });
    const q4 = db.questions.find((q) => q.id === session.currentQuestionId)!;
    const levelBeforeStepUp = session.currentDifficultyLevel;
    submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q4.id,
      selectedAnswer: q4.correctAnswer,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 10,
    });
    assert.ok(
      session.currentDifficultyLevel >= Math.min(5, levelBeforeStepUp + 1),
      `Expected difficulty to step up from ${levelBeforeStepUp}, got ${session.currentDifficultyLevel}`,
    );

    // Q5: Wrong answer -> drops difficulty (min 1) & queues struggling concept
    const q5 = db.questions.find((q) => q.id === session.currentQuestionId)!;
    const levelBeforeDrop = session.currentDifficultyLevel;
    const wrongOpt = q5.options.find((o) => o.id !== q5.correctAnswer)?.id ?? 'WRONG_VALUE';
    const r5 = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q5.id,
      selectedAnswer: wrongOpt,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 20,
    });
    assert.equal(r5.item.status, 'incorrect');
    assert.equal(
      r5.nextDifficultyLabel,
      'Easy',
      `Expected target difficulty label to drop to Easy after wrong answer from level ${levelBeforeDrop}`,
    );
    assert.ok(
      session.currentDifficultyLevel <= levelBeforeDrop,
      `Expected chosen question difficulty to not increase after wrong answer (was ${levelBeforeDrop}, got ${session.currentDifficultyLevel})`,
    );
    assert.ok(session.strugglingConceptIds.length >= 1);
  });

  it('tracks skipped questions separately without adding mistakes or responses', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'skip-tester', educationLevel: 'Classes 1–5' });
    db.students.push(student);

    const created = createAdaptiveQuizSession({
      db,
      student,
      levelGroup: 'classes_1_5',
      subject: 'Mathematics',
      topicId: 'elem-arith',
      totalQuestions: 5,
    });
    assert.ok(!('error' in created));
    const { session } = created;

    const respBefore = db.assessmentResponses.filter((r) => r.studentId === student.id).length;
    const mistakesBefore = db.mistakeNotebook.filter((m) => m.studentId === student.id).length;

    const q1Id = session.currentQuestionId!;
    const skipped = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q1Id,
      selectedAnswer: '',
      skipped: true,
      hintUsed: false,
      responseTimeSec: 5,
    });

    assert.equal(skipped.item.status, 'skipped');
    assert.equal(
      db.assessmentResponses.filter((r) => r.studentId === student.id).length,
      respBefore,
      'Skipped question must not be added to assessmentResponses',
    );
    assert.equal(
      db.mistakeNotebook.filter((m) => m.studentId === student.id).length,
      mistakesBefore,
      'Skipped question must not be added to mistakeNotebook',
    );
  });

  it('guards against duplicate answer submissions and never repeats questions in a session', () => {
    const db = createFreshDb();
    const student = makeStudent({ id: 'dup-tester', educationLevel: 'Preschool' });
    db.students.push(student);

    const created = createAdaptiveQuizSession({
      db,
      student,
      levelGroup: 'preschool',
      subject: 'Mathematics',
      topicId: 'pre-counting',
      totalQuestions: 5,
    });
    assert.ok(!('error' in created));
    const { session } = created;
    const q1 = db.questions.find((q) => q.id === session.currentQuestionId)!;

    const first = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q1.id,
      selectedAnswer: q1.correctAnswer,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 8,
    });
    const dup = submitAdaptiveQuizAnswer({
      db,
      session,
      student,
      questionId: q1.id,
      selectedAnswer: 'WRONG',
      skipped: false,
      hintUsed: false,
      responseTimeSec: 2,
    });

    assert.equal(dup.duplicate, true);
    assert.equal(dup.item.status, first.item.status);
    assert.equal(session.items.length, 1, 'Duplicate submission must not double-count');

    // Finish remaining questions and verify zero repetition
    while (session.status !== 'completed' && session.currentQuestionId) {
      const q = db.questions.find((x) => x.id === session.currentQuestionId)!;
      submitAdaptiveQuizAnswer({
        db,
        session,
        student,
        questionId: q.id,
        selectedAnswer: q.correctAnswer,
        skipped: false,
        hintUsed: false,
        responseTimeSec: 9,
      });
    }
    const ids = session.items.map((i) => i.questionId);
    assert.equal(new Set(ids).size, ids.length, 'Questions must never repeat within a session');
  });

  it('prefers easier same-concept follow-up after an incorrect answer without cross-topic substitution', () => {
    const pool: Question[] = [
      {
        id: 'q-a-hard',
        educationLevels: ['B.Tech 1st Year'],
        subject: 'Computer Science',
        topicId: 't-1',
        topicName: 'Trees',
        difficulty: 'stretch',
        difficultyLevel: 4,
        difficultyB: 0.8,
        discriminationA: 1.2,
        type: 'mcq',
        prompt: 'Hard tree Q',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        correctAnswer: 'a',
        hint: 'h',
        explanation: 'e',
        conceptId: 'concept-bst',
        conceptTag: 'BST',
        sampleContent: true,
      },
      {
        id: 'q-a-easy',
        educationLevels: ['B.Tech 1st Year'],
        subject: 'Computer Science',
        topicId: 't-1',
        topicName: 'Trees',
        difficulty: 'foundation',
        difficultyLevel: 1,
        difficultyB: -1.1,
        discriminationA: 1.1,
        type: 'mcq',
        prompt: 'Easy tree Q',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        correctAnswer: 'a',
        hint: 'h',
        explanation: 'e',
        conceptId: 'concept-bst',
        conceptTag: 'BST',
        sampleContent: true,
      },
      {
        id: 'q-b-easy',
        educationLevels: ['B.Tech 1st Year'],
        subject: 'Computer Science',
        topicId: 't-1',
        topicName: 'Trees',
        difficulty: 'foundation',
        difficultyLevel: 1,
        difficultyB: -1.0,
        discriminationA: 1.1,
        type: 'mcq',
        prompt: 'Other concept easy Q',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        correctAnswer: 'a',
        hint: 'h',
        explanation: 'e',
        conceptId: 'concept-heap',
        conceptTag: 'Heap',
        sampleContent: true,
      },
    ];

    const picked = selectNextRuleBasedQuestion({
      pool,
      usedQuestionIds: ['q-a-hard'],
      targetDifficulty: 2,
      strugglingConceptIds: ['concept-bst'],
      preferEasierConceptFollowUp: true,
    });
    assert.equal(picked?.id, 'q-a-easy');
  });

  it('keeps results honest when only 1 question per concept exists and isolates sessions per student', () => {
    const db = createFreshDb();
    const studentA = makeStudent({ id: 'iso-a', educationLevel: 'Classes 9–10' });
    const studentB = makeStudent({ id: 'iso-b', educationLevel: 'Classes 9–10' });
    db.students.push(studentA, studentB);

    const created = createAdaptiveQuizSession({
      db,
      student: studentA,
      levelGroup: 'classes_6_10',
      subject: 'Mathematics',
      topicId: 'c10-quadratics',
      totalQuestions: 5,
    });
    assert.ok(!('error' in created));
    const { session } = created;

    assert.equal(getActiveSessionsForStudent(db, studentA.id).length, 1);
    assert.equal(getActiveSessionsForStudent(db, studentB.id).length, 0);

    // Answer only 1 question and compute partial results honesty check
    const q1 = db.questions.find((q) => q.id === session.currentQuestionId)!;
    submitAdaptiveQuizAnswer({
      db,
      session,
      student: studentA,
      questionId: q1.id,
      selectedAnswer: q1.correctAnswer,
      skipped: false,
      hintUsed: false,
      responseTimeSec: 10,
    });
    const res = computeAdaptiveQuizResults(session);
    assert.equal(res.strongConcepts.length, 0, 'Must NOT claim Strong mastery from 1 single answer');
    assert.equal(res.developingConcepts.length, 1);
    assert.equal(res.developingConcepts[0].statusLabel, 'Not enough data');
  });
});
