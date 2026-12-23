import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { parseFlexibleSyllabus } from './syllabusMap.ts';
import { repairQuestionBank, isGenericPlaceholderQuestion, isGenericPlaceholderLesson } from './questionRepair.ts';
import { getStrictlyScopedQuestions, resolveTopicsForSubject } from './smartTestOptions.ts';
import {
  ensureTopicRecordForSyllabusNode,
  generateQuestionsWithAI,
  generatePersonalizedLessonWithAI,
} from './questionGenerator.ts';
import type { ConfirmedSyllabusMap, Question, Student } from '../src/types/escore.ts';

function freshDb() {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  return db;
}

function makeStudent(id: string, name: string, subjects: string[]): Student {
  return {
    id,
    name,
    educationLevel: 'B.Tech 1st Year',
    boardOrUniversity: 'JNTU',
    streamOrBranch: 'ECE',
    semesterOrYear: 'Semester 1',
    subjects,
    preferredLanguage: 'English',
    dailyStudyMinutes: 45,
    upcomingExamDate: null,
    upcomingExamName: '',
    isDemo: false,
    demoTag: null,
    streakDays: 0,
    longestStreakDays: 0,
    lastStudyDate: '',
    theta: 0,
    createdAt: new Date().toISOString(),
  };
}

describe('Master Fix: Syllabus Cleaning, Question Repair, Profile Isolation & Failure Handling', () => {
  it('strips page numbers, textbooks, CO boilerplate, and Bloom verbs while keeping clean topic names', () => {
    const seed = createInitialSeedData();
    const raw = [
      'Page 4 of 18',
      'B.Tech CSE I Year I Semester (R23) L-T-P-C 3-0-0-3',
      'Unit 1: Matrices and Linear Systems',
      'CO1: At the end of the unit, students will be able to:',
      'Determine eigenvalues and eigenvectors of a square matrix (L3)',
      'Verify Cayley–Hamilton theorem and compute matrix inverse (L2)',
      'Rank of a matrix and echelon form',
      'Textbooks:',
      '1. Erwin Kreyszig, Advanced Engineering Mathematics, Wiley Publications, ISBN 978-0470458365',
      'Reference Books:',
      'B.S. Grewal, Higher Engineering Mathematics, Khanna Publishers',
    ].join('\n');

    const result = parseFlexibleSyllabus(raw, 'Engineering Mathematics', seed.topics);
    const titles = result.topics.map((t) => t.topicTitle);

    assert.ok(titles.some((t) => /Eigenvalues and Eigenvectors/i.test(t)), `Expected clean Eigenvalues title, got: ${titles.join(' | ')}`);
    assert.ok(titles.some((t) => /Cayley.?Hamilton Theorem/i.test(t)), `Expected clean Cayley-Hamilton title, got: ${titles.join(' | ')}`);
    assert.ok(titles.some((t) => /Rank of a Matrix/i.test(t)), `Expected clean Rank of a Matrix title, got: ${titles.join(' | ')}`);

    assert.equal(titles.some((t) => /Page 4/i.test(t)), false);
    assert.equal(titles.some((t) => /Kreyszig|Grewal|ISBN|Publications|Textbooks/i.test(t)), false);
    assert.equal(titles.some((t) => /At the end of the unit/i.test(t)), false);
    assert.equal(titles.some((t) => /L-T-P-C/i.test(t)), false);

    const eigenNode = result.topics.find((t) => /Eigenvalues/i.test(t.topicTitle));
    assert.ok(eigenNode?.chapterTitle.includes('Determine eigenvalues'), 'Original syllabus phrasing preserved in chapterTitle');
  });

  it('purges generic placeholder questions/lessons and repairs syllabus:<mapId>:<nodeId> links', () => {
    const db = freshDb();
    const stu = makeStudent('stu-repair', 'Aarav', ['Engineering Physics']);
    db.students.push(stu);

    const cmap: ConfirmedSyllabusMap = {
      id: 'cmap-phys-1',
      studentId: stu.id,
      uploadId: 'supl-phys-1',
      subject: 'Engineering Physics',
      title: 'Engineering Physics Sem 1',
      examDate: null,
      originalLanguageText: 'Unit 1: Hall Effect\nSemiconductor Laser',
      topics: [
        {
          id: 'sn-hall-1',
          unit: 'Unit 1',
          chapterTitle: 'Hall Effect in semiconductors',
          topicTitle: 'Hall Effect',
          subtopics: ['Hall voltage', 'carrier concentration'],
          order: 1,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'c10-trig', // Corrupted cross-subject mapping!
          hasContent: false,
        },
      ],
      prerequisiteLinks: [],
      confirmedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.confirmedSyllabuses = [cmap];

    const placeholderQ: Question = {
      id: 'q-bad-placeholder',
      subject: 'Engineering Physics',
      topicId: 'sn-hall-1',
      topicName: 'Hall Effect',
      educationLevels: ['B.Tech 1st Year'],
      difficulty: 'core',
      difficultyB: 0,
      discriminationA: 1.1,
      type: 'mcq',
      prompt: 'Which of the following best describes the core principle of Hall Effect?',
      options: [
        { id: 'a', label: 'It is a fundamental concept in Engineering Physics.' },
        { id: 'b', label: 'Other' },
        { id: 'c', label: 'None' },
        { id: 'd', label: 'All' },
      ],
      correctAnswer: 'a',
      explanation: 'Review the syllabus.',
      hint: 'Think about it.',
      conceptTag: 'Hall Effect',
      sampleContent: false,
    };

    const legacyPrefixedGoodQ: Question = {
      id: 'q-real-hall-1',
      subject: 'Engineering Physics',
      topicId: 'syllabus:cmap-phys-1:sn-hall-1',
      topicName: 'Hall Effect',
      studentId: stu.id,
      syllabusId: cmap.id,
      educationLevels: ['B.Tech 1st Year'],
      difficulty: 'core',
      difficultyB: 0,
      discriminationA: 1.2,
      type: 'mcq',
      prompt: 'What is the expression for the Hall coefficient R_H in an n-type semiconductor with electron density n?',
      options: [
        { id: 'a', label: 'R_H = -1 / (n e)' },
        { id: 'b', label: 'R_H = n e' },
        { id: 'c', label: 'R_H = B / I' },
        { id: 'd', label: 'R_H = e / n' },
      ],
      correctAnswer: 'a',
      explanation: 'For n-type semiconductors, majority carriers are electrons with charge -e, giving R_H = -1/(n e).',
      hint: 'Use Lorentz force balanced by transverse Hall electric field.',
      conceptTag: 'Hall Effect',
      sampleContent: false,
    };

    const unrecoverableOrphanQ: Question = {
      id: 'q-orphan-unknown',
      subject: 'Engineering Physics',
      topicId: 'deleted-nonexistent-topic',
      topicName: 'Obsolete Mystery Topic',
      studentId: stu.id,
      educationLevels: ['B.Tech 1st Year'],
      difficulty: 'core',
      difficultyB: 0,
      discriminationA: 1.0,
      type: 'mcq',
      prompt: 'What is the typical wavelength emitted by a Ruby laser in meters?',
      options: [
        { id: 'a', label: '694.3 nm' },
        { id: 'b', label: '1064 nm' },
        { id: 'c', label: '532 nm' },
        { id: 'd', label: '10.6 um' },
      ],
      correctAnswer: 'a',
      explanation: 'Ruby laser emits deep red light at 694.3 nm.',
      hint: 'Red ruby crystal.',
      conceptTag: 'Ruby Laser',
      sampleContent: false,
    };

    db.questions.push(placeholderQ, legacyPrefixedGoodQ, unrecoverableOrphanQ);

    const badTopicWithPlaceholderLesson = ensureTopicRecordForSyllabusNode(db, stu, cmap, cmap.topics[0]);
    badTopicWithPlaceholderLesson.hasLessonContent = true;
    badTopicWithPlaceholderLesson.lesson = {
      summary: 'Placeholder lesson generated for Hall Effect',
      keyPoints: ['Core concept overview'],
      workedExample: { prompt: 'Example', steps: ['Step 1'], answer: 'A' },
      commonTrap: 'None',
      estimatedMinutes: 5,
    };

    assert.equal(isGenericPlaceholderQuestion(placeholderQ), true);
    assert.equal(isGenericPlaceholderLesson(badTopicWithPlaceholderLesson.lesson), true);

    const report = repairQuestionBank(db);
    assert.ok(report.removedPlaceholders >= 1);
    assert.equal(db.questions.some((q) => q.id === 'q-bad-placeholder'), false, 'Placeholder question must be removed');
    assert.equal(cmap.topics[0].mappedTopicId, null, 'Cross-subject mappedTopicId bleed must be cleared');

    const repairedGoodQ = db.questions.find((q) => q.id === 'q-real-hall-1');
    assert.ok(repairedGoodQ, 'Real syllabus question must be preserved');
    assert.equal(repairedGoodQ?.topicId, 'sn-hall-1', 'syllabus:<mapId>:<nodeId> must normalize to canonical node ID');

    const orphan = db.questions.find((q) => q.id === 'q-orphan-unknown');
    assert.ok(orphan?.invalidReason, 'Unrecoverable orphan must be flagged with invalidReason');

    assert.equal(badTopicWithPlaceholderLesson.hasLessonContent, false, 'Placeholder lesson must be cleared');
    assert.equal(badTopicWithPlaceholderLesson.lesson, null);
  });

  it('keeps custom syllabus topics and generated questions strictly isolated between students and matches dropdown count to quiz count', () => {
    const db = freshDb();
    const stuA = makeStudent('stu-a', 'Student A', ['Engineering Physics']);
    const stuB = makeStudent('stu-b', 'Student B', ['Engineering Physics']);
    db.students.push(stuA, stuB);

    const cmapA: ConfirmedSyllabusMap = {
      id: 'cmap-a',
      studentId: stuA.id,
      uploadId: 'supl-a',
      subject: 'Engineering Physics',
      title: 'Physics Syllabus A',
      examDate: null,
      originalLanguageText: 'Unit 1: Optical Fibres',
      topics: [
        {
          id: 'sn-opt-fibre',
          unit: 'Unit 1',
          chapterTitle: 'Optical Fibres and Numerical Aperture',
          topicTitle: 'Optical Fibres',
          subtopics: ['total internal reflection', 'numerical aperture'],
          order: 1,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: null,
          hasContent: false,
        },
      ],
      prerequisiteLinks: [],
      confirmedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.confirmedSyllabuses = [cmapA];

    const qA: Question = {
      id: 'q-opt-1',
      subject: 'Engineering Physics',
      topicId: 'sn-opt-fibre',
      topicName: 'Optical Fibres',
      studentId: stuA.id,
      syllabusId: cmapA.id,
      educationLevels: ['B.Tech 1st Year'],
      difficulty: 'core',
      difficultyB: 0,
      discriminationA: 1.2,
      type: 'mcq',
      prompt: 'Which physical phenomenon keeps light confined inside the core of an optical fibre?',
      options: [
        { id: 'a', label: 'Total internal reflection at the core-cladding interface' },
        { id: 'b', label: 'Compton scattering' },
        { id: 'c', label: 'Photoelectric emission' },
        { id: 'd', label: 'Hall effect' },
      ],
      correctAnswer: 'a',
      explanation: 'When n_core > n_cladding and angle of incidence exceeds critical angle, total internal reflection confines light.',
      hint: 'Compare refractive indices of core and cladding.',
      conceptTag: 'Total internal reflection',
      sampleContent: false,
    };
    db.questions.push(qA);

    const topicsA = resolveTopicsForSubject(db, stuA, 'Engineering Physics');
    const scopedA = getStrictlyScopedQuestions({
      db,
      student: stuA,
      subject: 'Engineering Physics',
      topicId: 'sn-opt-fibre',
      difficulty: 'mixed',
    });

    assert.equal(topicsA.length, 1);
    assert.equal(topicsA[0].id, 'sn-opt-fibre');
    assert.equal(topicsA[0].questionCount, scopedA.questions.length, 'Dropdown count must exactly match quiz query count');
    assert.equal(scopedA.questions.length, 1);

    const topicsB = resolveTopicsForSubject(db, stuB, 'Engineering Physics');
    const scopedB = getStrictlyScopedQuestions({
      db,
      student: stuB,
      subject: 'Engineering Physics',
      topicId: 'sn-opt-fibre',
      difficulty: 'mixed',
    });
    assert.equal(topicsB.length, 0, 'Student B must not see Student A custom syllabus topics');
    assert.equal(scopedB.questions.length, 0, 'Student B must not receive Student A custom questions');
  });

  it('rejects gracefully on simulated AI generation failure without fabricating placeholder content', async () => {
    const db = freshDb();
    const stu = makeStudent('stu-fail', 'Failure Check', ['Engineering Physics']);
    const cmap: ConfirmedSyllabusMap = {
      id: 'cmap-fail',
      studentId: stu.id,
      uploadId: 'supl-fail',
      subject: 'Engineering Physics',
      title: 'Physics',
      examDate: null,
      originalLanguageText: 'Unit 1: Semiconductor Laser',
      topics: [
        {
          id: 'sn-laser',
          unit: 'Unit 1',
          chapterTitle: 'Semiconductor Laser',
          topicTitle: 'Semiconductor Laser',
          subtopics: [],
          order: 1,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: null,
          hasContent: false,
        },
      ],
      prerequisiteLinks: [],
      confirmedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const topic = ensureTopicRecordForSyllabusNode(db, stu, cmap, cmap.topics[0]);

    await assert.rejects(
      () =>
        generateQuestionsWithAI({
          db,
          student: stu,
          subject: 'Engineering Physics',
          topicId: 'sn-laser',
          topicName: 'Semiconductor Laser',
          syllabus: cmap,
          difficulty: 'mixed',
          count: 4,
          simulateFailure: true,
        }),
      /unavailable/i,
    );

    await assert.rejects(
      () =>
        generatePersonalizedLessonWithAI({
          student: stu,
          topic,
          syllabus: cmap,
          simulateFailure: true,
        }),
      /unavailable/i,
    );
  });
});
