import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { selectNextAdaptiveQuestion } from './engine.ts';
import {
  buildSmartTestOptions,
  getStrictlyScopedQuestions,
  resolveTopicsForSubject,
} from './smartTestOptions.ts';
import type { Student } from '../src/types/escore.ts';

function freshDb() {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  return db;
}

describe('Smart Test Centre strict subject/topic scoping', () => {
  it('returns zero topics and zero questions for Engineering Physics without mixing unrelated topics', () => {
    const db = freshDb();
    const engPhysStudent: Student = {
      id: 'test-btech-phys',
      name: 'Kavya Rao',
      educationLevel: 'B.Tech 1st Year',
      boardOrUniversity: 'JNTU',
      streamOrBranch: 'ECE',
      semesterOrYear: 'Semester 1',
      subjects: ['Engineering Physics', 'Engineering Mathematics', 'Data Structures'],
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
    db.students.push(engPhysStudent);

    const options = buildSmartTestOptions(db, engPhysStudent, 'Engineering Physics');
    assert.equal(options.selectedSubject, 'Engineering Physics');
    assert.equal(options.topics.length, 0);
    assert.equal(options.selectedSubjectDifficultyCounts.mixed, 0);

    const qRes = getStrictlyScopedQuestions({
      db,
      student: engPhysStudent,
      subject: 'Engineering Physics',
      topicId: null,
      difficulty: 'mixed',
    });
    assert.equal(qRes.error, null);
    assert.equal(qRes.questions.length, 0);
  });

  it('rejects mismatched topicId belonging to a different subject', () => {
    const db = freshDb();
    const student: Student = {
      id: 'test-mismatch',
      name: 'Rohan',
      educationLevel: 'B.Tech 1st Year',
      boardOrUniversity: 'JNTU',
      streamOrBranch: 'CSE',
      semesterOrYear: 'Semester 1',
      subjects: ['Engineering Physics', 'Engineering Mathematics', 'Data Structures'],
      preferredLanguage: 'English',
      dailyStudyMinutes: 30,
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
    db.students.push(student);

    // Attempt to request Trigonometry Ratios (Mathematics) under Engineering Physics
    const trigRes = getStrictlyScopedQuestions({
      db,
      student,
      subject: 'Engineering Physics',
      topicId: 'c10-trig',
    });
    assert.ok(trigRes.error, 'Should return an error for cross-subject topic');
    assert.equal(trigRes.questions.length, 0);

    // Attempt to request Time Complexity & Trees (Data Structures) under Engineering Mathematics
    const dsaRes = getStrictlyScopedQuestions({
      db,
      student,
      subject: 'Engineering Mathematics',
      topicId: 'btech-dsa',
    });
    assert.ok(dsaRes.error, 'Should return an error for cross-subject topic');
    assert.equal(dsaRes.questions.length, 0);
  });

  it('merges confirmed syllabus topics with matching catalog topics for Arjun without cross-subject bleed', () => {
    const db = freshDb();
    const arjun = db.students.find((s) => s.id === 'demo-btech-arjun');
    assert.ok(arjun, 'Arjun demo student should exist');

    const mathTopics = resolveTopicsForSubject(db, arjun, 'Engineering Mathematics');
    assert.ok(mathTopics.length >= 2);
    for (const tp of mathTopics) {
      assert.equal(tp.subject, 'Engineering Mathematics');
    }
    assert.ok(mathTopics.some((tp) => tp.id === 'int-diff' && tp.source === 'merged'));
    assert.ok(mathTopics.some((tp) => tp.id === 'btech-integration' && tp.source === 'merged'));
    // Must never leak Mathematics (c10-trig) or Data Structures (btech-dsa)
    assert.equal(mathTopics.some((tp) => tp.id === 'c10-trig'), false);
    assert.equal(mathTopics.some((tp) => tp.id === 'btech-dsa'), false);

    const dsaTopics = resolveTopicsForSubject(db, arjun, 'Data Structures');
    assert.ok(dsaTopics.length >= 1);
    for (const tp of dsaTopics) {
      assert.equal(tp.subject, 'Data Structures');
    }
    assert.equal(dsaTopics.some((tp) => tp.id === 'btech-integration'), false);
  });

  it('returns only matching subject questions when Any topic in subject is used', () => {
    const db = freshDb();
    const meera = db.students.find((s) => s.id === 'demo-btech');
    assert.ok(meera, 'Meera demo student should exist');

    const qRes = getStrictlyScopedQuestions({
      db,
      student: meera,
      subject: 'Engineering Mathematics',
      topicId: null,
      difficulty: 'mixed',
    });
    assert.equal(qRes.error, null);
    assert.ok(qRes.questions.length > 0);
    for (const q of qRes.questions) {
      assert.equal(q.subject, 'Engineering Mathematics');
    }
  });

  it('adaptive question selector does not fall back to unrelated subjects or topics', () => {
    const db = freshDb();
    const student: Student = {
      id: 'test-adaptive-strict',
      name: 'Priya',
      educationLevel: 'B.Tech 1st Year',
      boardOrUniversity: 'AU',
      streamOrBranch: 'ECE',
      semesterOrYear: 'Semester 1',
      subjects: ['Engineering Physics', 'Data Structures'],
      preferredLanguage: 'English',
      dailyStudyMinutes: 30,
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
    db.students.push(student);

    const nextQ = selectNextAdaptiveQuestion({
      db,
      student,
      subject: 'Engineering Physics',
      targetTopicId: null,
      mode: 'diagnostic',
      answeredQuestionIds: [],
      currentDifficulty: 'core',
      questionIndex: 1,
      totalTarget: 4,
      currentTheta: 0,
    });
    assert.equal(nextQ, null, 'Must return null instead of leaking another subject question');

    const validDsaQ = selectNextAdaptiveQuestion({
      db,
      student,
      subject: 'Data Structures',
      targetTopicId: 'btech-dsa',
      mode: 'topic_practice',
      answeredQuestionIds: [],
      currentDifficulty: 'core',
      questionIndex: 1,
      totalTarget: 4,
      currentTheta: 0,
    });
    assert.ok(validDsaQ);
    assert.equal(validDsaQ.question.subject, 'Data Structures');
    assert.equal(validDsaQ.question.topicId, 'btech-dsa');
  });

  it('maintains unique IDs and valid question-to-topic-to-subject relations in seed DB', () => {
    const db = freshDb();
    const checkUnique = (items: Array<{ id: string }>, label: string) => {
      const seen = new Set<string>();
      for (const item of items) {
        assert.equal(seen.has(item.id), false, `Duplicate ID in ${label}: ${item.id}`);
        seen.add(item.id);
      }
    };
    checkUnique(db.students, 'students');
    checkUnique(db.topics, 'topics');
    checkUnique(db.questions, 'questions');

    const topicMap = new Map(db.topics.map((t) => [t.id, t]));
    for (const q of db.questions) {
      const topic = topicMap.get(q.topicId);
      assert.ok(topic, `Question ${q.id} references missing topic ${q.topicId}`);
      assert.equal(q.subject.toLowerCase(), topic.subject.toLowerCase());
    }
  });
});
