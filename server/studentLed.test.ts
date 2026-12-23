import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { buildStudyPlan, computeStudentTopicMasteries } from './engine.ts';
import {
  computeDashboardState,
  computeLearningGaps,
  computeReadinessMap,
  computeTodaysMission,
} from './intelligence.ts';
import { computeStudentSyllabusReadiness } from './syllabusMap.ts';
import type { ConfirmedSyllabusMap, Student } from '../src/types/escore.ts';

function makeRealStudent(id: string, name: string, subjects: string[], lang = 'English'): Student {
  return {
    id,
    name,
    educationLevel: 'Classes 9–10',
    boardOrUniversity: 'State Board',
    streamOrBranch: '',
    semesterOrYear: '2026-27',
    subjects,
    preferredLanguage: lang,
    learningStyle: 'Visual & Worked Examples',
    academicGoals: '',
    dailyStudyMinutes: 45,
    upcomingExamDate: null,
    upcomingExamName: '',
    streakDays: 0,
    longestStreakDays: 0,
    lastStudyDate: '',
    isDemo: false,
    demoTag: null,
    theta: 0,
    createdAt: new Date().toISOString(),
  };
}

function makeHistoryMap(studentId: string): ConfirmedSyllabusMap {
  return {
    id: `map-hist-${studentId}`,
    studentId,
    uploadId: `up-hist-${studentId}`,
    title: 'Modern World History',
    subject: 'History',
    examDate: null,
    originalLanguageText: 'Unit 1: Industrial Revolution\nUnit 2: World Wars',
    confirmedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    topics: [
      {
        id: 'node-ind-rev',
        unit: 'Unit 1',
        chapterTitle: 'Unit 1: Industrial Revolution',
        topicTitle: 'Industrial Revolution Causes',
        subtopics: ['Textile mechanization', 'Steam power'],
        examDate: null,
        mappedTopicId: null,
        flaggedForReview: false,
        reviewReason: null,
        hasContent: false,
        order: 0,
      },
      {
        id: 'node-ww1',
        unit: 'Unit 2',
        chapterTitle: 'Unit 2: World Wars',
        topicTitle: 'Treaty of Versailles',
        subtopics: [],
        examDate: null,
        mappedTopicId: null,
        flaggedForReview: false,
        reviewReason: null,
        hasContent: false,
        order: 1,
      },
    ],
    prerequisiteLinks: [],
  };
}

test('New real student has strictly empty dashboard state, null mission, and zero fake data', () => {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  const stu = makeRealStudent('stu-empty', 'New Learner', ['History']);
  db.students.push(stu);

  const masteries = computeStudentTopicMasteries(db, stu);
  const gaps = computeLearningGaps(db, stu, masteries);
  const map = computeReadinessMap(db, stu, masteries);
  const mission = computeTodaysMission(db, stu, gaps, masteries);
  const plan = buildStudyPlan(db, stu, masteries, []);
  const state = computeDashboardState(db, stu, [], [], [], masteries);

  assert.equal(state, 'NEW_STUDENT');
  assert.equal(masteries.length, 0);
  assert.equal(gaps.length, 0);
  assert.equal(map.nodes.length, 0);
  assert.equal(mission, null);
  assert.equal(plan.length, 0);
  assert.equal(stu.streakDays, 0);
});

test('History syllabus never leaks Math, Differentiation, Chain Rule, or Quadratic topics/labs', () => {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  const stu = makeRealStudent('stu-hist', 'Priya', ['History']);
  db.students.push(stu);
  const histMap = makeHistoryMap(stu.id);
  db.confirmedSyllabuses = [...(db.confirmedSyllabuses ?? []), histMap];

  const masteries = computeStudentTopicMasteries(db, stu);
  const gaps = computeLearningGaps(db, stu, masteries);
  const readinessPayloads = computeStudentSyllabusReadiness(db, stu, [histMap]);
  const stateNoGoal = computeDashboardState(db, stu, [histMap], [], [], masteries);
  const missionNoGoal = computeTodaysMission(db, stu, gaps, masteries);

  assert.equal(stateNoGoal, 'SYLLABUS_CONFIRMED');
  assert.equal(missionNoGoal, null);
  const initialStates = Object.values(readinessPayloads[0].topicStates);
  assert.equal(initialStates.every((s) => s.state === 'not_yet_assessed'), true);

  // Add a student-reported difficulty on History
  db.reportedProblems = [
    ...(db.reportedProblems ?? []),
    {
      id: 'prob-hist-1',
      studentId: stu.id,
      mapId: histMap.id,
      nodeId: 'node-ind-rev',
      topicTitle: 'Industrial Revolution Causes',
      subject: 'History',
      mappedTopicId: null,
      requestType: 'difficulty',
      description: 'Struggling to remember causes and timeline.',
      documentName: null,
      extractedText: '',
      status: 'open',
      createdAt: new Date().toISOString(),
    },
  ];

  const gapsWithProblem = computeLearningGaps(db, stu, masteries);
  const missionWithProblem = computeTodaysMission(db, stu, gapsWithProblem, masteries);
  const readinessWithProblem = computeStudentSyllabusReadiness(db, stu, [histMap]);
  const stateWithGoal = computeDashboardState(
    db,
    stu,
    [histMap],
    [],
    db.reportedProblems.filter((p) => p.studentId === stu.id),
    masteries,
  );

  assert.equal(stateWithGoal, 'GOAL_SELECTED');
  assert.equal(gapsWithProblem.length, 1);
  assert.equal(gapsWithProblem[0].classification, 'student_reported_difficulty');
  assert.equal(readinessWithProblem[0].topicStates['node-ind-rev']?.state, 'student_reported_difficulty');
  assert.equal(readinessWithProblem[0].topicStates['node-ww1']?.state, 'not_yet_assessed');

  assert.ok(missionWithProblem, 'Mission should exist once student reports a problem on confirmed syllabus');
  assert.equal(missionWithProblem!.focusSubject, 'History');
  assert.equal(missionWithProblem!.focusTopicName, 'Industrial Revolution Causes');
  assert.equal(missionWithProblem!.evidenceSupported, false);
  assert.ok(missionWithProblem!.steps.every((s) => s.kind !== 'lab'), 'History topic must NOT force an unrelated science/math lab');

  const serialized = JSON.stringify({ gapsWithProblem, missionWithProblem, readinessWithProblem }).toLowerCase();
  assert.equal(serialized.includes('differentiation'), false);
  assert.equal(serialized.includes('chain rule'), false);
  assert.equal(serialized.includes('quadratic'), false);
  assert.equal(serialized.includes('math-slope-diff'), false);
});

test('Confirmed diagnostic evidence produces assessment_confirmed_difficulty and distinct missions per student', () => {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);

  const histStu = makeRealStudent('stu-a', 'History Student', ['History']);
  const mathStu = makeRealStudent('stu-b', 'Math Student', ['Mathematics']);
  db.students.push(histStu, mathStu);

  const histMap = makeHistoryMap(histStu.id);
  const mathMap: ConfirmedSyllabusMap = {
    id: 'map-math-stu-b',
    studentId: mathStu.id,
    uploadId: 'up-math-stu-b',
    title: 'Algebra Term 1',
    subject: 'Mathematics',
    examDate: null,
    originalLanguageText: 'Unit 1: Quadratics',
    confirmedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    topics: [
      {
        id: 'node-eq',
        unit: 'Unit 1',
        chapterTitle: 'Unit 1: Quadratics',
        topicTitle: 'Quadratic Equations',
        subtopics: [],
        examDate: null,
        mappedTopicId: 'c10-quadratics',
        flaggedForReview: false,
        reviewReason: null,
        hasContent: true,
        order: 0,
      },
    ],
    prerequisiteLinks: [],
  };
  db.confirmedSyllabuses = [...(db.confirmedSyllabuses ?? []), histMap, mathMap];

  db.reportedProblems = [
    ...(db.reportedProblems ?? []),
    {
      id: 'prob-a',
      studentId: histStu.id,
      mapId: histMap.id,
      nodeId: 'node-ww1',
      topicTitle: 'Treaty of Versailles',
      subject: 'History',
      mappedTopicId: null,
      requestType: 'difficulty',
      description: 'Need help summarizing terms.',
      documentName: null,
      extractedText: '',
      status: 'open',
      createdAt: new Date().toISOString(),
    },
  ];

  // Add 2 real wrong answers for mathStu on c10-quadratics
  db.assessmentResponses.push(
    {
      id: 'r-test-1',
      assessmentId: 'a-test',
      studentId: mathStu.id,
      questionId: 'q-c10-q1',
      topicId: 'c10-quadratics',
      topicName: 'Quadratic Equations',
      subject: 'Mathematics',
      difficulty: 'core',
      selectedAnswer: 'b',
      correctAnswer: 'a',
      isCorrect: false,
      hintUsed: false,
      responseTimeSec: 18,
      detectedMisconceptionId: null,
      detectedMisconceptionName: 'Sign error',
      detectedMisconceptionExplanation: null,
      predictedProbCorrect: 0.5,
      informationGainBits: 0.7,
      thetaBefore: 0,
      thetaAfter: -0.3,
      answeredAt: new Date().toISOString(),
    },
    {
      id: 'r-test-2',
      assessmentId: 'a-test',
      studentId: mathStu.id,
      questionId: 'q-c10-q2',
      topicId: 'c10-quadratics',
      topicName: 'Quadratic Equations',
      subject: 'Mathematics',
      difficulty: 'core',
      selectedAnswer: 'c',
      correctAnswer: 'a',
      isCorrect: false,
      hintUsed: false,
      responseTimeSec: 22,
      detectedMisconceptionId: null,
      detectedMisconceptionName: 'Sign error',
      detectedMisconceptionExplanation: null,
      predictedProbCorrect: 0.45,
      informationGainBits: 0.65,
      thetaBefore: -0.3,
      thetaAfter: -0.5,
      answeredAt: new Date().toISOString(),
    },
  );

  const histMasteries = computeStudentTopicMasteries(db, histStu);
  const histGaps = computeLearningGaps(db, histStu, histMasteries);
  const histMission = computeTodaysMission(db, histStu, histGaps, histMasteries);

  const mathMasteries = computeStudentTopicMasteries(db, mathStu);
  const mathGaps = computeLearningGaps(db, mathStu, mathMasteries);
  const mathMission = computeTodaysMission(db, mathStu, mathGaps, mathMasteries);

  assert.equal(histMission?.focusSubject, 'History');
  assert.equal(mathMission?.focusSubject, 'Mathematics');
  assert.equal(mathGaps.find((g) => g.topicId === 'c10-quadratics')?.classification, 'assessment_confirmed_difficulty');
  assert.equal(mathMission?.evidenceSupported, true);
  assert.ok(mathMission?.reason.includes('0 out of 2'), `Expected '0 out of 2' in reason: ${mathMission?.reason}`);
  assert.notEqual(histMission?.focusTopicName, mathMission?.focusTopicName);
});
