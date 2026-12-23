import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  ConfirmedSyllabusMap,
  DatabaseSchema,
  Student,
} from '../src/types/escore.ts';
import {
  buildCustomSyllabusSubjectViews,
  parseCustomSyllabusText,
  validateAndBuildManualQuestion,
} from './customSyllabus.ts';
import {
  buildAdaptiveQuizCatalog,
  createAdaptiveQuizSession,
  submitAdaptiveQuizAnswer,
} from './adaptiveQuiz.ts';

function makeStudent(id: string, name: string): Student {
  return {
    id,
    name,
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

function makeEmptyDb(students: Student[]): DatabaseSchema {
  return {
    students,
    subjects: [],
    topics: [],
    syllabuses: [],
    academicRecords: [],
    questions: [],
    assessments: [],
    assessmentResponses: [],
    topicMastery: [],
    studyPlans: [],
    revisionSchedules: [],
    mistakeNotebook: [],
    achievements: [],
    completedLessons: {},
    completedStudyItems: {},
    confirmedSyllabuses: [],
    adaptiveQuizSessions: [],
  };
}

describe('parseCustomSyllabusText', () => {
  it('parses the B.Tech Engineering Mathematics example into 2 units and 8 topics with metadata', () => {
    const sample = `
Subject: Engineering Mathematics
Academic level: B.Tech
Year: 1st Year
Semester: 1

Unit 1: Differential Calculus
- Differentiation
- Chain Rule
- Rolle's Theorem
- Lagrange Mean Value Theorem
- Cauchy Mean Value Theorem

Unit 2: Integral Calculus
- Integration by Substitution
- Integration by Parts
- Definite Integrals
`;
    const parsed = parseCustomSyllabusText(sample);
    assert.equal(parsed.extracted, true);
    assert.equal(parsed.subject, 'Engineering Mathematics');
    assert.equal(parsed.academicLevelGroup, 'btech');
    assert.equal(parsed.classOrYear, '1st Year');
    assert.equal(parsed.semester, '1');
    assert.equal(parsed.units.length, 2);

    assert.equal(parsed.units[0].unitTitle, 'Differential Calculus');
    assert.deepEqual(
      parsed.units[0].topics.map((t) => t.title),
      [
        'Differentiation',
        'Chain Rule',
        "Rolle's Theorem",
        'Lagrange Mean Value Theorem',
        'Cauchy Mean Value Theorem',
      ],
    );

    assert.equal(parsed.units[1].unitTitle, 'Integral Calculus');
    assert.deepEqual(
      parsed.units[1].topics.map((t) => t.title),
      [
        'Integration by Substitution',
        'Integration by Parts',
        'Definite Integrals',
      ],
    );
  });

  it('returns extracted=false honestly for empty or unreadable text', () => {
    const empty = parseCustomSyllabusText('   \n  \n  ');
    assert.equal(empty.extracted, false);
    assert.equal(empty.units.length, 0);

    const noise = parseCustomSyllabusText('Page 1 of 4\nISBN 978-0-123456-47-2\nTextbooks:');
    assert.equal(noise.extracted, false);
    assert.equal(noise.units.length, 0);
  });
});

describe('custom syllabus validation, isolation, and adaptive quiz scoping', () => {
  it('validates manual questions and strictly scopes custom quizzes per student/unit/topic', () => {
    const alice = makeStudent('stu-alice', 'Alice');
    const bob = makeStudent('stu-bob', 'Bob');
    const db = makeEmptyDb([alice, bob]);

    const aliceMap: ConfirmedSyllabusMap = {
      id: 'cmap-alice-em',
      studentId: alice.id,
      uploadId: null,
      subject: 'Engineering Mathematics',
      subjectId: 'subj-eng-math',
      academicLevelGroup: 'btech',
      classOrYear: '1st Year',
      semester: '1',
      sourceType: 'manual',
      originalFileName: null,
      title: 'Engineering Mathematics',
      examDate: null,
      originalLanguageText: '',
      topics: [
        {
          id: 'node-rolle',
          unit: 'Unit 1',
          unitId: 'unit-1-diff',
          unitTitle: 'Differential Calculus',
          chapterTitle: 'Differential Calculus',
          topicTitle: "Rolle's Theorem",
          subtopics: [],
          order: 1,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'ctopic-rolle',
          hasContent: false,
        },
        {
          id: 'node-chain',
          unit: 'Unit 1',
          unitId: 'unit-1-diff',
          unitTitle: 'Differential Calculus',
          chapterTitle: 'Differential Calculus',
          topicTitle: 'Chain Rule',
          subtopics: [],
          order: 2,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'ctopic-chain',
          hasContent: false,
        },
        {
          id: 'node-int-parts',
          unit: 'Unit 2',
          unitId: 'unit-2-int',
          unitTitle: 'Integral Calculus',
          chapterTitle: 'Integral Calculus',
          topicTitle: 'Integration by Parts',
          subtopics: [],
          order: 3,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'ctopic-int-parts',
          hasContent: false,
        },
      ],
      prerequisiteLinks: [],
      confirmedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.confirmedSyllabuses!.push(aliceMap);
    db.topics.push(
      {
        id: 'ctopic-rolle',
        subject: 'Engineering Mathematics',
        unit: 'Unit 1: Differential Calculus',
        name: "Rolle's Theorem",
        prerequisites: [],
        educationLevels: ['B.Tech 1st Year'],
        hasLessonContent: false,
        lesson: null,
        sampleContent: false,
      },
      {
        id: 'ctopic-chain',
        subject: 'Engineering Mathematics',
        unit: 'Unit 1: Differential Calculus',
        name: 'Chain Rule',
        prerequisites: [],
        educationLevels: ['B.Tech 1st Year'],
        hasLessonContent: false,
        lesson: null,
        sampleContent: false,
      },
      {
        id: 'ctopic-int-parts',
        subject: 'Engineering Mathematics',
        unit: 'Unit 2: Integral Calculus',
        name: 'Integration by Parts',
        prerequisites: [],
        educationLevels: ['B.Tech 1st Year'],
        hasLessonContent: false,
        lesson: null,
        sampleContent: false,
      },
    );

    // 1. Refuse quiz when 0 valid questions exist
    const zeroResult = createAdaptiveQuizSession({
      db,
      student: alice,
      levelGroup: 'btech',
      subject: 'Engineering Mathematics',
      topicId: 'ctopic-rolle',
      sourceMode: 'custom_syllabus',
      syllabusId: aliceMap.id,
      subjectId: aliceMap.subjectId,
      unitId: 'unit-1-diff',
      unitLabel: 'Unit 1: Differential Calculus',
      topicIds: ['ctopic-rolle'],
      totalQuestions: 5,
    });
    assert.ok('error' in zeroResult);

    // 2. Reject invalid manual questions
    const dupOpts = validateAndBuildManualQuestion({
      student: alice,
      map: aliceMap,
      node: aliceMap.topics[0],
      prompt: "Which condition is required for Rolle's Theorem on [a, b]?",
      options: ['f(a) = f(b)', 'f(a) = f(b)', 'f(a) > f(b)', 'f is constant only'],
      correctIndex: 0,
      explanation: "Rolle's Theorem requires f(a) = f(b) along with continuity and differentiability.",
      hint: 'Compare the function values at the endpoints.',
      difficulty: 'foundation',
      questionKind: 'conceptual',
    });
    assert.ok('error' in dupOpts);

    const shortExp = validateAndBuildManualQuestion({
      student: alice,
      map: aliceMap,
      node: aliceMap.topics[0],
      prompt: "Which condition is required for Rolle's Theorem on [a, b]?",
      options: ['f(a) = f(b)', 'f(a) < f(b)', 'f(a) > f(b)', 'f(a) = 0'],
      correctIndex: 0,
      explanation: 'Too short',
      hint: 'Check endpoints.',
      difficulty: 'foundation',
      questionKind: 'conceptual',
    });
    assert.ok('error' in shortExp);

    // 3. Add valid questions to Rolle's Theorem (2) and Integration by Parts (1)
    const rolleQ1 = validateAndBuildManualQuestion({
      student: alice,
      map: aliceMap,
      node: aliceMap.topics[0],
      prompt: "For f(x) = x^2 - 4x + 3 on [1, 3], what value of c satisfies Rolle's Theorem?",
      options: ['c = 1', 'c = 2', 'c = 3', 'c = 4'],
      correctIndex: 1,
      explanation: "f'(x) = 2x - 4 = 0 gives x = 2, which lies strictly inside (1, 3).",
      hint: 'Set the first derivative equal to zero.',
      difficulty: 'foundation',
      questionKind: 'numerical',
    });
    assert.ok('question' in rolleQ1);
    db.questions.push(rolleQ1.question);

    const rolleQ2 = validateAndBuildManualQuestion({
      student: alice,
      map: aliceMap,
      node: aliceMap.topics[0],
      prompt: "Which hypothesis guarantees f'(c) = 0 in Rolle's Theorem on [a, b]?",
      options: [
        'Continuous on [a,b], differentiable on (a,b), and f(a)=f(b)',
        'Only continuous on (a,b)',
        'Strictly increasing on [a,b]',
        'Discontinuous at one interior point',
      ],
      correctIndex: 0,
      explanation: "Rolle's Theorem requires continuity on [a, b], differentiability on (a, b), and equal endpoint values f(a) = f(b).",
      hint: 'Think of all three standard conditions.',
      difficulty: 'core',
      questionKind: 'conceptual',
    });
    assert.ok('question' in rolleQ2);
    db.questions.push(rolleQ2.question);

    const intQ1 = validateAndBuildManualQuestion({
      student: alice,
      map: aliceMap,
      node: aliceMap.topics[2],
      prompt: 'Which formula defines integration by parts?',
      options: ['uv - integral(v du)', 'uv + integral(v du)', 'u/v - integral(v du)', 'du/dv'],
      correctIndex: 0,
      explanation: 'From the product rule (uv)\' = u v\' + v u\', integrating yields integral(u dv) = uv - integral(v du).',
      hint: 'Start from the derivative of the product u*v.',
      difficulty: 'foundation',
      questionKind: 'conceptual',
    });
    assert.ok('question' in intQ1);
    db.questions.push(intQ1.question);

    // 4. Student isolation: Bob must not see Alice's custom syllabus or questions
    const aliceViews = buildCustomSyllabusSubjectViews(db, alice, 'btech');
    assert.equal(aliceViews.length, 1);
    assert.equal(aliceViews[0].availableCount, 3);
    assert.equal(aliceViews[0].units[0].availableCount, 2);
    assert.equal(aliceViews[0].units[1].availableCount, 1);

    const bobCatalog = buildAdaptiveQuizCatalog(db, bob, 'btech');
    assert.equal(bobCatalog.customSyllabuses.length, 0);

    // 5. Quiz scoped ONLY to Rolle's Theorem must NEVER include Integration by Parts
    const rolleQuiz = createAdaptiveQuizSession({
      db,
      student: alice,
      levelGroup: 'btech',
      subject: 'Engineering Mathematics',
      topicId: 'ctopic-rolle',
      sourceMode: 'custom_syllabus',
      syllabusId: aliceMap.id,
      subjectId: aliceMap.subjectId,
      unitId: 'unit-1-diff',
      unitLabel: 'Unit 1: Differential Calculus',
      topicIds: ['ctopic-rolle'],
      totalQuestions: 5,
    });
    assert.ok('session' in rolleQuiz);
    assert.equal(rolleQuiz.session.totalQuestions, 2);
    assert.equal(rolleQuiz.session.sourceMode, 'custom_syllabus');
    assert.equal(rolleQuiz.session.unitLabel, 'Unit 1: Differential Calculus');
    assert.equal(rolleQuiz.currentQuestion.topicId, 'ctopic-rolle');

    // Submit wrong answer on first question, check results & mistake tracking on second
    const ans1 = submitAdaptiveQuizAnswer({
      db,
      session: rolleQuiz.session,
      student: alice,
      questionId: rolleQuiz.currentQuestion.id,
      selectedAnswer: 'a', // wrong on numerical c=2 (index 1 -> 'b')
      skipped: false,
      hintUsed: false,
      responseTimeSec: 12,
    });
    assert.ok('item' in ans1);
    assert.equal(ans1.finished, false);
    assert.equal(ans1.nextQuestion?.topicId, 'ctopic-rolle');

    const ans2 = submitAdaptiveQuizAnswer({
      db,
      session: rolleQuiz.session,
      student: alice,
      questionId: ans1.nextQuestion!.id,
      selectedAnswer: 'a', // correct on conceptual
      skipped: false,
      hintUsed: false,
      responseTimeSec: 10,
    });
    assert.ok('results' in ans2 && ans2.finished && ans2.results);
    assert.equal(ans2.results!.sourceMode, 'custom_syllabus');
    assert.equal(ans2.results!.syllabusId, aliceMap.id);
    assert.equal(ans2.results!.scorePercent, 50);
    assert.equal(ans2.results!.correctCount, 1);
    assert.equal(ans2.results!.incorrectCount, 1);
    assert.ok(db.assessmentResponses.length === 2);
    assert.ok(db.mistakeNotebook.length === 1);

    // 6. Practice Entire Syllabus spans both Unit 1 and Unit 2 (all 3 valid questions)
    const entireQuiz = createAdaptiveQuizSession({
      db,
      student: alice,
      levelGroup: 'btech',
      subject: 'Engineering Mathematics',
      topicId: null,
      sourceMode: 'custom_syllabus',
      syllabusId: aliceMap.id,
      subjectId: aliceMap.subjectId,
      unitId: null,
      unitLabel: 'Entire Syllabus',
      topicIds: ['ctopic-rolle', 'ctopic-chain', 'ctopic-int-parts'],
      totalQuestions: 5,
    });
    assert.ok('session' in entireQuiz);
    assert.equal(entireQuiz.session.totalQuestions, 3);
  });
});
