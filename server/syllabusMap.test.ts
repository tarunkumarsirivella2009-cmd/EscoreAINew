import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudentSyllabusReadiness,
  parseFlexibleSyllabus,
  suggestRelevantPrerequisites,
} from './syllabusMap.ts';
import { createInitialSeedData } from './seed.ts';
import type { ConfirmedSyllabusMap, SyllabusTopicNode } from '../src/types/escore.ts';

describe('Student-led Syllabus & Readiness Map', () => {
  it('parses EN/TE/HI unit headings, extracts subtopics, dedupes, and flags OCR noise', () => {
    const seed = createInitialSeedData();
    const raw = [
      'Mathematics Syllabus',
      'Unit 1: Vectors & Eigenvalues: dot product, eigenvectors',
      'Unit 1: Vectors & Eigenvalues: dot product, eigenvectors',
      'యూనిట్ 2: సమాకలన పద్ధతులు: ప్రతిక్షేపణ, ఖండశః సమాకలనం',
      'इकाई 3: अवकलन: शृंखला नियम',
      '~~@@bad##',
      '123456',
      'ab',
    ].join('\n');

    const result = parseFlexibleSyllabus(raw, 'Mathematics', seed.topics, '2026-08-15');

    assert.equal(result.duplicateCount, 1, 'Should remove exact duplicate topic');
    assert.ok(result.topics.some((t) => t.unit === 'Unit 1' && t.topicTitle === 'Vectors & Eigenvalues'));
    assert.ok(result.topics.some((t) => t.unit === 'యూనిట్ 2' && t.topicTitle === 'సమాకలన పద్ధతులు'));
    assert.ok(result.topics.some((t) => t.unit === 'इकाई 3' && t.topicTitle === 'अवकलन'));

    const vectors = result.topics.find((t) => t.topicTitle === 'Vectors & Eigenvalues');
    assert.deepEqual(vectors?.subtopics, ['dot product', 'eigenvectors']);
    assert.equal(vectors?.examDate, '2026-08-15');

    const badLine = result.topics.find((t) => t.topicTitle === '~~@@bad##');
    const numericLine = result.topics.find((t) => t.topicTitle === '123456');
    const shortLine = result.topics.find((t) => t.topicTitle === 'ab');
    assert.equal(badLine?.flaggedForReview, true);
    assert.equal(numericLine?.flaggedForReview, true);
    assert.equal(shortLine?.flaggedForReview, true);
  });

  it('does not invent prerequisites from chapter order for unrelated custom topics', () => {
    const seed = createInitialSeedData();
    const raw = [
      'Unit 1: Introduction to Botany',
      'Unit 2: Quantum Cryptography Basics',
      'Unit 3: Medieval Trade Routes',
    ].join('\n');

    const result = parseFlexibleSyllabus(raw, 'General', seed.topics);
    assert.equal(result.topics.length, 3);
    assert.equal(result.suggestedLinks.length, 0, 'Must never fabricate order-based prerequisite links');
  });

  it('marks prerequisite suggestions as unconfirmed and allows external supporting topics', () => {
    const seed = createInitialSeedData();
    const nodes: SyllabusTopicNode[] = [
      {
        id: 'n-int',
        unit: 'Unit 1',
        chapterTitle: 'Integration',
        topicTitle: 'Integration Techniques',
        subtopics: ['substitution', 'by parts'],
        order: 1,
        examDate: null,
        flaggedForReview: false,
        reviewReason: null,
        mappedTopicId: null,
        hasContent: false,
      },
    ];

    const links = suggestRelevantPrerequisites(nodes, seed.topics);
    assert.ok(links.length >= 1, 'Should suggest Differentiation as helpful before Integration');
    assert.ok(links.every((l) => l.status === 'suggested'), 'Every suggestion must start unconfirmed');
    assert.ok(links.some((l) => l.isExternalSupporting), 'Missing prerequisite should appear as optional outside-syllabus topic');
  });

  it('starts uploaded topics as not_yet_assessed and requires >=2 answers before weakness/mastery', () => {
    const db = createInitialSeedData();
    const student = {
      ...db.students[0],
      id: 'stu-test-readiness',
      isDemo: false,
    };
    db.students.push(student);

    const map: ConfirmedSyllabusMap = {
      id: 'cmap-test-1',
      studentId: student.id,
      uploadId: 'supl-test-1',
      subject: 'Mathematics',
      title: 'Test Syllabus',
      examDate: null,
      originalLanguageText: 'Unit 1: Quadratics\nUnit 2: Differentiation\nUnit 3: Custom Topic',
      topics: [
        {
          id: 't-quad',
          unit: 'Unit 1',
          chapterTitle: 'Quadratics',
          topicTitle: 'Quadratic Equations',
          subtopics: [],
          order: 1,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'c10-quadratics',
          hasContent: true,
        },
        {
          id: 't-diff',
          unit: 'Unit 2',
          chapterTitle: 'Differentiation',
          topicTitle: 'Differentiation',
          subtopics: [],
          order: 2,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: 'int-diff',
          hasContent: true,
        },
        {
          id: 't-custom',
          unit: 'Unit 3',
          chapterTitle: 'Custom Topic',
          topicTitle: 'Hyperbolic Geometry',
          subtopics: [],
          order: 3,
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

    // 0 responses: all start as not_yet_assessed
    const initial = computeStudentSyllabusReadiness(db, student, [map])[0];
    assert.equal(initial.topicStates['t-quad'].state, 'not_yet_assessed');
    assert.equal(initial.topicStates['t-diff'].state, 'not_yet_assessed');
    assert.equal(initial.topicStates['t-custom'].state, 'not_yet_assessed');

    // 1 incorrect response on Quadratics -> insufficient_evidence (NOT needs_practice)
    db.assessmentResponses.push({
      id: 'resp-1',
      assessmentId: 'a-1',
      studentId: student.id,
      questionId: 'q-1',
      subject: 'Mathematics',
      topicId: 'c10-quadratics',
      topicName: 'Quadratic Equations',
      difficulty: 'core',
      selectedAnswer: 'wrong',
      correctAnswer: 'right',
      isCorrect: false,
      hintUsed: false,
      predictedProbCorrect: 0.5,
      informationGainBits: 0.8,
      thetaBefore: 0,
      thetaAfter: -0.2,
      detectedMisconceptionId: null,
      detectedMisconceptionName: null,
      detectedMisconceptionExplanation: null,
      responseTimeSec: 12,
      answeredAt: new Date().toISOString(),
    });

    const afterOne = computeStudentSyllabusReadiness(db, student, [map])[0];
    assert.equal(afterOne.topicStates['t-quad'].state, 'insufficient_evidence');
    assert.equal(afterOne.topicStates['t-diff'].state, 'not_yet_assessed', 'Untested topic must stay untouched');

    // 2nd incorrect response on Quadratics -> needs_practice, others stay untouched
    db.assessmentResponses.push({
      id: 'resp-2',
      assessmentId: 'a-1',
      studentId: student.id,
      questionId: 'q-2',
      subject: 'Mathematics',
      topicId: 'c10-quadratics',
      topicName: 'Quadratic Equations',
      difficulty: 'core',
      selectedAnswer: 'wrong',
      correctAnswer: 'right',
      isCorrect: false,
      hintUsed: false,
      predictedProbCorrect: 0.45,
      informationGainBits: 0.8,
      thetaBefore: -0.2,
      thetaAfter: -0.4,
      detectedMisconceptionId: null,
      detectedMisconceptionName: null,
      detectedMisconceptionExplanation: null,
      responseTimeSec: 15,
      answeredAt: new Date().toISOString(),
    });

    const afterTwo = computeStudentSyllabusReadiness(db, student, [map])[0];
    assert.equal(afterTwo.topicStates['t-quad'].state, 'needs_practice');
    assert.equal(afterTwo.topicStates['t-quad'].attempts, 2);
    assert.equal(afterTwo.topicStates['t-diff'].state, 'not_yet_assessed');
    assert.equal(afterTwo.topicStates['t-custom'].state, 'not_yet_assessed');
  });
});
