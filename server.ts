import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import type {
  AcademicRecord,
  Assessment,
  AssessmentResponse,
  DashboardPayload,
  DifficultyLevel,
  EducationLevel,
  QuestionGenerationJob,
  QuizType,
  Student,
  Syllabus,
  SyllabusChapter,
  Topic,
} from './src/types/escore.ts';
import { loadDb, makeId, resetDbToSeed, saveDb } from './server/db.ts';
import {
  buildPerformanceTrend,
  buildStudyPlan,
  computeAchievements,
  computeCalibrationBuckets,
  computeGamification,
  computeStudentTopicMasteries,
  daysUntilDate,
  detectStudentMisconceptions,
  difficultyFromTheta,
  mapChapterTitleToTopic,
  masteryStatusFromScore,
  scheduleRevisionForTopic,
  selectNextAdaptiveQuestion,
  stepDifficulty,
  updateStudentAbility,
} from './server/engine.ts';
import { generateMentorResponse, isGeminiConfigured } from './server/mentor.ts';
import {
  computeDashboardState,
  computeLearningGaps,
  computeReadinessMap,
  computeStreakSummary,
  computeTodaysMission,
  recordStreakActivity,
} from './server/intelligence.ts';
import {
  computeStudentSyllabusReadiness,
  parseFlexibleSyllabus,
} from './server/syllabusMap.ts';
import {
  evaluateAreaCurve,
  evaluateCircuits,
  evaluateLoopArray,
  evaluateOhmsLaw,
  evaluateProbability,
  evaluateProjectile,
  evaluateQuadraticFunctions,
  evaluateSlopeDiff,
} from './server/labs.ts';
import { generateOrFetchTopicVisual, normalizeCacheKey } from './server/topicExplorer.ts';
import {
  buildSmartTestOptions,
  getStrictlyScopedQuestions,
  resolveTopicsForSubject,
  subjectsMatch,
} from './server/smartTestOptions.ts';
import {
  ensureTopicRecordForSyllabusNode,
  extractStructuredSyllabusWithAI,
  generatePersonalizedLessonWithAI,
  generateQuestionsWithAI,
} from './server/questionGenerator.ts';
import {
  findSyllabusNodeByAnyId,
  isGenericPlaceholderLesson,
  repairQuestionBank,
} from './server/questionRepair.ts';
import {
  buildAdaptiveQuizCatalog,
  buildSessionSummary,
  computeAdaptiveQuizResults,
  createAdaptiveQuizSession,
  getActiveSessionsForStudent,
  getRecentCompletedSessions,
  submitAdaptiveQuizAnswer,
  toPublicQuestion,
} from './server/adaptiveQuiz.ts';
import {
  auditAndRepairLegacyTopics,
  buildCustomSyllabusSubjectViews,
  defaultEducationLevelForGroup,
  formatAcademicLevelLabel,
  formatUnitLabel,
  getValidQuestionsForSyllabusNode,
  makeSlugId,
  parseCustomSyllabusText,
  parseMultiSubjectSyllabusText,
  validateAndBuildManualQuestion,
} from './server/customSyllabus.ts';
import { isAiQuestionGeneratorConfigured } from './server/questionGenerator.ts';

const EDUCATION_LEVELS: [EducationLevel, ...EducationLevel[]] = [
  'Preschool',
  'Kindergarten',
  'Classes 1–5',
  'Classes 6–8',
  'Classes 9–10',
  'Intermediate 1st Year',
  'Intermediate 2nd Year',
  'B.Tech 1st Year',
  'B.Tech 2nd Year',
  'B.Tech 3rd Year',
  'B.Tech 4th Year',
];

const createStudentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  educationLevel: z.enum(EDUCATION_LEVELS),
  boardOrUniversity: z.string().trim().max(100).optional().default(''),
  streamOrBranch: z.string().trim().max(80).optional().default(''),
  semesterOrYear: z.string().trim().max(60).optional().default(''),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1).max(16),
  preferredLanguage: z.string().trim().min(1).max(40).optional().default('English'),
  bilingualMode: z.boolean().optional().default(false),
  avatarColor: z.string().trim().max(30).optional().default('blue'),
  learningStyle: z.string().trim().max(60).optional().default('Visual & Worked Examples'),
  academicGoals: z.string().trim().max(240).optional().default(''),
  dailyStudyMinutes: z.number().int().min(10).max(480).optional().default(45),
  upcomingExamDate: z.string().trim().nullable().optional().default(null),
  upcomingExamName: z.string().trim().max(100).optional().default(''),
});

const updateStudentSchema = createStudentSchema.partial();

const createAcademicRecordSchema = z.object({
  studentId: z.string().min(1),
  subject: z.string().trim().min(1).max(80),
  topicId: z.string().nullable().optional().default(null),
  topicName: z.string().nullable().optional().default(null),
  examName: z.string().trim().min(1).max(100),
  marksObtained: z.number().min(0).max(10000),
  maxMarks: z.number().positive().max(10000),
  examDate: z.string().trim().min(4).max(30),
  source: z.enum(['manual', 'ocr_entry', 'assessment']).optional().default('manual'),
  notes: z.string().trim().max(500).optional().default(''),
});

const startAssessmentSchema = z.object({
  studentId: z.string().min(1),
  subject: z.string().trim().min(1).max(80).optional().default('All Subjects'),
  topicId: z.string().nullable().optional().default(null),
  mode: z.enum(['adaptive', 'diagnostic', 'retest', 'topic_practice']).optional().default('adaptive'),
  totalQuestions: z.number().int().min(1).max(12).optional().default(5),
});

const answerSchema = z.object({
  studentId: z.string().min(1),
  questionId: z.string().min(1),
  selectedAnswer: z.string().trim().min(1).max(200),
  hintUsed: z.boolean().optional().default(false),
  responseTimeSec: z.number().min(0).max(3600).optional().default(15),
});

const saveSyllabusSchema = z.object({
  studentId: z.string().min(1),
  subject: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  rawText: z.string().trim().min(1).max(15000),
  saveImageReference: z.boolean().optional().default(false),
  savedImageName: z.string().trim().max(140).nullable().optional().default(null),
  chapters: z
    .array(
      z.object({
        id: z.string().optional(),
        unit: z.string().trim().max(80),
        title: z.string().trim().min(1).max(160),
        completed: z.boolean().optional().default(false),
      }),
    )
    .optional(),
});

function buildDashboard(studentId: string): DashboardPayload | null {
  const db = loadDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return null;

  const masteries = computeStudentTopicMasteries(db, student);
  const academicRecords = db.academicRecords
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => new Date(b.examDate).getTime() - new Date(a.examDate).getTime());

  const responses = db.assessmentResponses
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => new Date(a.answeredAt).getTime() - new Date(b.answeredAt).getTime());

  const recentAssessments = db.assessments
    .filter((a) => a.studentId === studentId && !a.active)
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, 8);

  const revisions = db.revisionSchedules
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const mistakes = db.mistakeNotebook
    .filter((m) => m.studentId === studentId)
    .sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.createdAt.localeCompare(a.createdAt));

  const syllabuses = db.syllabuses.filter((s) => s.studentId === studentId);
  const misconceptions = detectStudentMisconceptions(db, studentId);
  const studyPlan = buildStudyPlan(db, student, masteries, revisions);
  const achievements = computeAchievements(db, student, masteries);
  const gamification = computeGamification(db, student, masteries);
  const documents = (db.documents ?? []).filter((d) => d.studentId === studentId);
  const mentorMessages = (db.mentorConversations ?? []).filter((m) => m.studentId === studentId);

  // Subject-wise performance computed strictly from stored academicRecords
  const subjectSet = new Set<string>(student.subjects);
  for (const r of academicRecords) subjectSet.add(r.subject);
  for (const m of masteries) subjectSet.add(m.subject);

  const subjectSummaries = Array.from(subjectSet).map((subject) => {
    const recs = academicRecords
      .filter((r) => r.subject.toLowerCase() === subject.toLowerCase())
      .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());

    const marksObtained = recs.reduce((sum, r) => sum + r.marksObtained, 0);
    const maxMarks = recs.reduce((sum, r) => sum + r.maxMarks, 0);
    const averagePercent = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 100) : null;
    const latestPercent =
      recs.length > 0 && recs[recs.length - 1].maxMarks > 0
        ? Math.round((recs[recs.length - 1].marksObtained / recs[recs.length - 1].maxMarks) * 100)
        : null;
    const prevPercent =
      recs.length >= 2 && recs[recs.length - 2].maxMarks > 0
        ? Math.round((recs[recs.length - 2].marksObtained / recs[recs.length - 2].maxMarks) * 100)
        : null;
    const delta = latestPercent !== null && prevPercent !== null ? latestPercent - prevPercent : null;

    const subjectMasteries = masteries.filter((m) => m.subject.toLowerCase() === subject.toLowerCase());
    const topicAssessedCount = subjectMasteries.filter((m) => m.attempts > 0).length;
    const weakTopicCount = subjectMasteries.filter((m) => m.status === 'Weak' || m.status === 'Needs practice').length;

    return {
      subject,
      averagePercent,
      latestPercent,
      delta,
      marksObtained,
      maxMarks,
      recordCount: recs.length,
      topicAssessedCount,
      weakTopicCount,
      status: masteryStatusFromScore(averagePercent, recs.length >= 1 ? 2 : 0),
    };
  });

  const totalObtained = academicRecords.reduce((sum, r) => sum + r.marksObtained, 0);
  const totalMax = academicRecords.reduce((sum, r) => sum + r.maxMarks, 0);
  const overallPerformance = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : null;

  // Overall improvement delta comparing newest half vs older half of records
  let overallDelta: number | null = null;
  if (academicRecords.length >= 2) {
    const chrono = [...academicRecords].sort(
      (a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime(),
    );
    const first = chrono[0];
    const last = chrono[chrono.length - 1];
    const firstPct = first.maxMarks > 0 ? (first.marksObtained / first.maxMarks) * 100 : 0;
    const lastPct = last.maxMarks > 0 ? (last.marksObtained / last.maxMarks) * 100 : 0;
    overallDelta = Math.round(lastPct - firstPct);
  }

  const recentWindow = responses.slice(-10);
  const recentAccuracy =
    recentWindow.length > 0
      ? Math.round((recentWindow.filter((r) => r.isCorrect).length / recentWindow.length) * 100)
      : null;

  const weakTopics = masteries.filter((m) => m.status === 'Weak' || m.status === 'Needs practice');
  const strongTopics = masteries.filter((m) => m.status === 'Strong' || m.status === 'Proficient');

  let totalChapters = 0;
  let completedChapters = 0;
  for (const s of syllabuses) {
    totalChapters += s.chapters.length;
    completedChapters += s.chapters.filter((c) => c.completed).length;
  }

  const learningGaps = computeLearningGaps(db, student, masteries);
  const readinessMap = computeReadinessMap(db, student, masteries);
  const syllabusUploads = (db.syllabusUploads ?? [])
    .filter((u) => u.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const confirmedSyllabuses = (db.confirmedSyllabuses ?? [])
    .filter((m) => m.studentId === studentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const studentReadinessMaps = computeStudentSyllabusReadiness(db, student, confirmedSyllabuses);
  const studentGoals = (db.studentGoals ?? [])
    .filter((g) => g.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const reportedProblems = (db.reportedProblems ?? [])
    .filter((p) => p.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const archivedMissionsCount = (db.archivedMissions ?? []).filter((m) => m.studentId === studentId).length;
  const dashboardState = computeDashboardState(db, student, confirmedSyllabuses, studentGoals, reportedProblems, masteries);
  const streakSummary = computeStreakSummary(db, student);
  const todaysMission = computeTodaysMission(db, student, learningGaps, masteries);
  const labAttempts = (db.labAttempts ?? [])
    .filter((l) => l.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const smartTestAttempts = (db.smartTestAttempts ?? [])
    .filter((s) => s.studentId === studentId)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const streakEvents = (db.streakEvents ?? [])
    .filter((e) => e.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    student,
    overallPerformance,
    overallDelta,
    recentAccuracy,
    subjectSummaries,
    topicMasteries: masteries,
    weakTopics,
    strongTopics,
    recentAssessments,
    academicRecords,
    studyPlan,
    revisions,
    mistakes,
    misconceptions,
    syllabuses,
    documents,
    achievements,
    gamification,
    mentorMessages,
    aiConfigured: isGeminiConfigured(),
    completedLessons: db.completedLessons[studentId] ?? [],
    examCountdownDays: daysUntilDate(student.upcomingExamDate),
    performanceTrend: buildPerformanceTrend(academicRecords),
    syllabusProgress: {
      totalChapters,
      completedChapters,
      percent: totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0,
    },
    responseCalibration: computeCalibrationBuckets(responses),
    learningGaps,
    readinessMap,
    streakSummary,
    todaysMission,
    labAttempts,
    smartTestAttempts,
    streakEvents,
    syllabusUploads,
    confirmedSyllabuses,
    studentReadinessMaps,
    dashboardState,
    studentGoals,
    reportedProblems,
    archivedMissionsCount,
    bookmarkedTopicNodeIds: (db.topicBookmarks ?? {})[studentId] ?? [],
  };
}

function invalidateStudentMissions(db: ReturnType<typeof loadDb>, studentId: string, reason: string): void {
  db.missionOverrides = db.missionOverrides ?? [];
  db.archivedMissions = db.archivedMissions ?? [];
  const activeOverrides = db.missionOverrides.filter((o) => o.studentId === studentId);
  for (const o of activeOverrides) {
    db.archivedMissions.push({
      ...o,
      status: 'archived',
      archivedReason: reason,
      updatedAt: new Date().toISOString(),
    });
  }
  db.missionOverrides = db.missionOverrides.filter((o) => o.studentId !== studentId);
  // Also archive goals attached to deleted/replaced syllabus items
  db.archivedMissions.push({
    studentId,
    date: new Date().toISOString().slice(0, 10),
    status: 'archived',
    customTitle: null,
    customNote: null,
    postponedUntil: null,
    archivedReason: reason,
    updatedAt: new Date().toISOString(),
  });
}

function parseSyllabusTextToChapters(rawText: string, subject: string): SyllabusChapter[] {
  const db = loadDb();
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\s]+/, '').trim())
    .filter((line) => line.length >= 3);

  const chapters: SyllabusChapter[] = [];
  let unitCounter = 1;

  for (const line of lines) {
    // Ignore obvious title headers like "CLASS 10 MATHEMATICS SYLLABUS"
    if (/syllabus$/i.test(line) && !/unit\s*\d+/i.test(line) && !/chapter\s*\d+/i.test(line)) {
      continue;
    }

    const unitMatch = line.match(/^(unit\s*\d+|chapter\s*\d+|module\s*\d+)[:\s-]+(.+)$/i);
    let unit = `Unit ${unitCounter}`;
    let title = line;
    if (unitMatch) {
      unit = unitMatch[1].replace(/\s+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
      title = unitMatch[2].trim();
    } else {
      unitCounter += 1;
    }

    if (title.length < 3) continue;
    const mapped = mapChapterTitleToTopic(title, subject, db.topics);
    chapters.push({
      id: makeId('ch'),
      unit,
      title,
      completed: false,
      mappedTopicId: mapped ? mapped.id : null,
      hasContent: Boolean(mapped?.hasLessonContent),
    });
  }

  return chapters;
}

// Streak updates are handled strictly via idempotent recordStreakActivity in server/intelligence.ts

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Ensure DB initializes cleanly on boot
  loadDb();

  // ---- Students & Onboarding ----
  app.get('/api/students', (_req, res) => {
    const db = loadDb();
    res.json({ students: db.students });
  });

  app.post('/api/students', (req, res) => {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid onboarding details', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const data = parsed.data;
    const student: Student = {
      id: makeId('stu'),
      name: data.name,
      educationLevel: data.educationLevel,
      boardOrUniversity: data.boardOrUniversity,
      streamOrBranch: data.streamOrBranch,
      semesterOrYear: data.semesterOrYear,
      subjects: Array.from(new Set(data.subjects)),
      preferredLanguage: data.preferredLanguage,
      bilingualMode: data.bilingualMode,
      avatarColor: data.avatarColor,
      learningStyle: data.learningStyle,
      academicGoals: data.academicGoals,
      dailyStudyMinutes: data.dailyStudyMinutes,
      upcomingExamDate: data.upcomingExamDate || null,
      upcomingExamName: data.upcomingExamName || (data.educationLevel ? `${data.educationLevel} Assessment` : ''),
      isDemo: false,
      demoTag: null,
      streakDays: 0,
      longestStreakDays: 0,
      lastStudyDate: '',
      theta: 0.0,
      createdAt: new Date().toISOString(),
    };
    db.students.push(student);
    saveDb(db);
    res.status(201).json({ student });
  });

  app.patch('/api/students/:studentId', (req, res) => {
    const parsed = updateStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.params.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    Object.assign(student, parsed.data);
    saveDb(db);
    res.json({ student });
  });

  app.delete('/api/students/:studentId', (req, res) => {
    const db = loadDb();
    const idx = db.students.findIndex((s) => s.id === req.params.studentId);
    if (idx === -1) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    if (db.students[idx].isDemo) {
      res.status(400).json({ error: 'Demo profiles cannot be deleted. You can reset demo data in Settings.' });
      return;
    }
    const id = req.params.studentId;
    db.students.splice(idx, 1);
    db.academicRecords = db.academicRecords.filter((r) => r.studentId !== id);
    db.assessments = db.assessments.filter((a) => a.studentId !== id);
    db.assessmentResponses = db.assessmentResponses.filter((r) => r.studentId !== id);
    db.syllabuses = db.syllabuses.filter((s) => s.studentId !== id);
    db.mistakeNotebook = db.mistakeNotebook.filter((m) => m.studentId !== id);
    db.revisionSchedules = db.revisionSchedules.filter((r) => r.studentId !== id);
    db.documents = (db.documents ?? []).filter((d) => d.studentId !== id);
    db.mentorConversations = (db.mentorConversations ?? []).filter((m) => m.studentId !== id);
    db.syllabusUploads = (db.syllabusUploads ?? []).filter((u) => u.studentId !== id);
    db.confirmedSyllabuses = (db.confirmedSyllabuses ?? []).filter((c) => c.studentId !== id);
    db.labAttempts = (db.labAttempts ?? []).filter((l) => l.studentId !== id);
    db.smartTestAttempts = (db.smartTestAttempts ?? []).filter((s) => s.studentId !== id);
    db.streakEvents = (db.streakEvents ?? []).filter((e) => e.studentId !== id);
    db.studentGoals = (db.studentGoals ?? []).filter((g) => g.studentId !== id);
    db.reportedProblems = (db.reportedProblems ?? []).filter((p) => p.studentId !== id);
    db.missionOverrides = (db.missionOverrides ?? []).filter((o) => o.studentId !== id);
    db.archivedMissions = (db.archivedMissions ?? []).filter((o) => o.studentId !== id);
    db.topics = db.topics.filter((t) => t.studentId !== id);
    db.questions = db.questions.filter((q) => q.studentId !== id);
    db.adaptiveQuizSessions = (db.adaptiveQuizSessions ?? []).filter((s) => s.studentId !== id);
    delete db.completedLessons[id];
    delete db.completedStudyItems[id];
    if (db.topicBookmarks) {
      delete db.topicBookmarks[id];
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- Dashboard ----
  app.get('/api/dashboard/:studentId', (req, res) => {
    const payload = buildDashboard(req.params.studentId);
    if (!payload) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    res.json(payload);
  });

  // ---- Topics & Lessons ----
  app.get('/api/topics', (req, res) => {
    const db = loadDb();
    const subject = typeof req.query.subject === 'string' ? req.query.subject.toLowerCase() : null;
    const list = subject ? db.topics.filter((t) => t.subject.toLowerCase() === subject) : db.topics;
    res.json({ topics: list });
  });

  app.get('/api/lessons/:topicId', async (req, res) => {
    const db = loadDb();
    const requestedId = req.params.topicId;
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : null;
    const questionId = typeof req.query.questionId === 'string' ? req.query.questionId : null;
    const simulateFailure = req.headers['x-simulate-ai-error'] === '1' || req.query.simulateFailure === '1';

    let topic = db.topics.find((t) => t.id === requestedId);
    let matchedSyllabus: import('./src/types/escore.ts').ConfirmedSyllabusMap | null = null;
    let dbMutated = false;

    const sylMatch = findSyllabusNodeByAnyId(db, requestedId, studentId);
    if (sylMatch) {
      matchedSyllabus = sylMatch.map;
      topic = ensureTopicRecordForSyllabusNode(db, db.students.find((s) => s.id === sylMatch.map.studentId) ?? db.students[0], sylMatch.map, sylMatch.node);
    }

    // Legacy syllabus chapter recovery (if chapter ID or mappedTopicId was passed)
    if (!topic) {
      for (const syl of db.syllabuses ?? []) {
        if (studentId && syl.studentId !== studentId) continue;
        const ch = syl.chapters.find((c) => c.id === requestedId);
        if (ch) {
          if (ch.mappedTopicId) {
            topic = db.topics.find((t) => t.id === ch.mappedTopicId);
          }
          if (!topic) {
            topic = mapChapterTitleToTopic(ch.title, syl.subject, db.topics) ?? undefined;
          }
          if (topic) break;
        }
      }
    }

    // Attempt recovery via missed question ID if older question had mismatched topicId
    let missedPrompt: string | null = null;
    let selectedAnswerLabel: string | null = null;
    let correctAnswerLabel: string | null = null;
    if (questionId) {
      const q = db.questions.find((item) => item.id === questionId);
      if (q) {
        missedPrompt = q.prompt;
        const cOpt = q.options.find((o) => o.id.toLowerCase() === q.correctAnswer.toLowerCase());
        correctAnswerLabel = cOpt?.label ?? q.correctAnswer;
        if (!topic && q.topicId) {
          const qSyl = findSyllabusNodeByAnyId(db, q.topicId, studentId || q.studentId);
          if (qSyl) {
            matchedSyllabus = qSyl.map;
            topic = ensureTopicRecordForSyllabusNode(
              db,
              db.students.find((s) => s.id === qSyl.map.studentId) ?? db.students[0],
              qSyl.map,
              qSyl.node,
            );
          } else {
            topic = db.topics.find((t) => t.id === q.topicId);
          }
        }
        if (!topic && q.topicName) {
          topic = mapChapterTitleToTopic(q.topicName, q.subject, db.topics) ?? undefined;
        }
        if (topic && q.topicId !== topic.id) {
          q.topicId = topic.id;
          q.topicName = topic.name;
          dbMutated = true;
        }
      }
      if (studentId) {
        const resp = [...db.assessmentResponses]
          .reverse()
          .find((r) => r.studentId === studentId && r.questionId === questionId);
        if (resp) {
          selectedAnswerLabel = resp.selectedAnswer;
        }
      }
    }

    if (dbMutated) {
      saveDb(db);
    }

    if (!topic) {
      res.status(404).json({
        error: 'This historical question has no linked syllabus topic lesson. Return to your syllabus to take a properly linked assessment.',
        orphanedTopic: true,
        canReturnToSyllabus: true,
      });
      return;
    }

    if (!matchedSyllabus && topic.syllabusId) {
      matchedSyllabus = (db.confirmedSyllabuses ?? []).find((m) => m.id === topic!.syllabusId) ?? null;
    }

    // If topic exists without saved real lesson content, generate & persist one automatically
    if (!topic.hasLessonContent || isGenericPlaceholderLesson(topic.lesson)) {
      const student =
        (studentId ? db.students.find((s) => s.id === studentId) : null) ??
        (topic.studentId ? db.students.find((s) => s.id === topic!.studentId) : null) ??
        db.students[0];

      if (!student) {
        res.status(404).json({ error: 'Student profile not found for lesson generation.' });
        return;
      }

      try {
        const generatedLesson = await generatePersonalizedLessonWithAI({
          student,
          topic,
          syllabus: matchedSyllabus,
          missedQuestionPrompt: missedPrompt,
          selectedAnswerLabel,
          correctAnswerLabel,
          simulateFailure,
        });
        topic.lesson = generatedLesson;
        topic.hasLessonContent = true;
        if (matchedSyllabus) {
          const node = matchedSyllabus.topics.find((n) => n.id === topic!.id || n.mappedTopicId === topic!.id);
          if (node) node.hasContent = true;
        }
        saveDb(db);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to prepare personalized lesson.';
        res.status(503).json({
          error: msg,
          retryable: true,
          topicMeta: {
            id: topic.id,
            name: topic.name,
            subject: topic.subject,
            unit: topic.unit,
          },
        });
        return;
      }
    }

    const prerequisites = topic.prerequisites
      .map((id) => db.topics.find((t) => t.id === id))
      .filter((t): t is Topic => Boolean(t));
    const practiceCount = db.questions.filter((q) => q.topicId === topic!.id && !q.invalidReason).length;
    res.json({
      topic,
      prerequisites,
      practiceCount,
      recommendationContext: missedPrompt
        ? {
            missedPrompt,
            selectedAnswerLabel,
            correctAnswerLabel,
          }
        : null,
    });
  });

  app.post('/api/lessons/:topicId/complete', (req, res) => {
    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId : '';
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    const list = db.completedLessons[studentId] ?? [];
    const isNew = !list.includes(req.params.topicId);
    if (isNew) {
      list.push(req.params.topicId);
    }
    db.completedLessons[studentId] = list;
    const topicName = db.topics.find((t) => t.id === req.params.topicId)?.name ?? 'Lesson';
    recordStreakActivity(db, student, {
      activityType: 'lesson',
      refId: req.params.topicId,
      label: `Completed lesson: ${topicName}`,
      xpAwarded: isNew ? 60 : 0,
    });
    saveDb(db);
    res.json({ completedLessons: list });
  });

  // ---- Academic Records ----
  app.post('/api/academics', (req, res) => {
    const parsed = createAcademicRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic record', issues: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    if (data.marksObtained > data.maxMarks) {
      res.status(400).json({ error: 'Marks obtained cannot exceed maximum marks.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    const record: AcademicRecord = {
      id: makeId('rec'),
      studentId: data.studentId,
      subject: data.subject,
      topicId: data.topicId,
      topicName: data.topicName,
      examName: data.examName,
      marksObtained: data.marksObtained,
      maxMarks: data.maxMarks,
      examDate: data.examDate,
      source: data.source,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };
    db.academicRecords.push(record);
    if (!student.subjects.some((s) => s.toLowerCase() === data.subject.toLowerCase())) {
      student.subjects.push(data.subject);
    }
    saveDb(db);
    res.status(201).json({ record });
  });

  app.delete('/api/academics/:recordId', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : '';
    const db = loadDb();
    const idx = db.academicRecords.findIndex(
      (r) => r.id === req.params.recordId && (!studentId || r.studentId === studentId),
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Record not found' });
      return;
    }
    db.academicRecords.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- Adaptive Diagnostic Assessments ----
  app.post('/api/assessments/start', async (req, res) => {
    const parsed = startAssessmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assessment options', issues: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const db = loadDb();
    const student = db.students.find((s) => s.id === data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const startDiff = difficultyFromTheta(student.theta);
    const sylMatch = data.topicId ? findSyllabusNodeByAnyId(db, data.topicId, student.id) : null;
    const topicRecord = data.topicId ? db.topics.find((t) => t.id === data.topicId) : null;
    const topicName = topicRecord?.name ?? sylMatch?.node.topicTitle ?? null;
    const title =
      data.mode === 'retest'
        ? 'Mistake Notebook Retest'
        : topicName
        ? `${topicName} Adaptive Practice`
        : data.mode === 'diagnostic'
        ? `${data.subject} Diagnostic Check`
        : `${data.subject} Adaptive Assessment`;

    const assessment: Assessment = {
      id: makeId('asmt'),
      studentId: student.id,
      subject: data.subject,
      topicId: data.topicId,
      mode: data.mode,
      title,
      startedAt: new Date().toISOString(),
      completedAt: null,
      totalQuestions: data.totalQuestions,
      correctCount: 0,
      startingTheta: student.theta,
      endingTheta: student.theta,
      currentDifficulty: startDiff,
      active: true,
    };

    let nextQuestion = selectNextAdaptiveQuestion({
      db,
      student,
      subject: data.subject,
      targetTopicId: data.topicId,
      mode: data.mode,
      answeredQuestionIds: [],
      currentDifficulty: startDiff,
      questionIndex: 1,
      totalTarget: data.totalQuestions,
      currentTheta: student.theta,
    });

    // Auto-generate missing questions for both Scenario B (some exist < totalQuestions) and Scenario C (0 exist)
    let warning: string | null = null;
    if (data.mode !== 'retest' && (data.topicId || sylMatch)) {
      const targetSubject = topicRecord?.subject ?? sylMatch?.map.subject ?? data.subject;
      const resolvedTopicId = sylMatch ? (sylMatch.node.mappedTopicId || sylMatch.node.id) : data.topicId!;
      const resolvedName = topicName || 'Syllabus Topic';
      const scopedExisting = getStrictlyScopedQuestions({
        db,
        student,
        subject: targetSubject,
        topicId: resolvedTopicId,
        difficulty: 'mixed',
      });
      const existingCount = scopedExisting.error ? (nextQuestion ? 1 : 0) : scopedExisting.questions.length;
      const missingCount = Math.max(0, data.totalQuestions - existingCount);

      if (!nextQuestion || missingCount > 0) {
        const countToGenerate = Math.max(missingCount, nextQuestion ? 0 : Math.max(4, data.totalQuestions));
        if (countToGenerate > 0) {
          try {
            if (sylMatch) {
              ensureTopicRecordForSyllabusNode(db, student, sylMatch.map, sylMatch.node);
            }
            const newQs = await generateQuestionsWithAI({
              db,
              student,
              subject: targetSubject,
              topicId: resolvedTopicId,
              topicName: resolvedName,
              unit: sylMatch?.node.unit ?? topicRecord?.unit ?? null,
              subtopics: sylMatch?.node.subtopics ?? [],
              syllabus: sylMatch?.map ?? null,
              difficulty: 'mixed',
              count: countToGenerate,
            });
            const existingQIds = new Set(db.questions.map((q) => q.id));
            for (const q of newQs) {
              if (!existingQIds.has(q.id)) {
                db.questions.push(q);
                existingQIds.add(q.id);
              }
            }
            saveDb(db);
            if (!nextQuestion) {
              nextQuestion = selectNextAdaptiveQuestion({
                db,
                student,
                subject: targetSubject,
                targetTopicId: resolvedTopicId,
                mode: data.mode,
                answeredQuestionIds: [],
                currentDifficulty: startDiff,
                questionIndex: 1,
                totalTarget: data.totalQuestions,
                currentTheta: student.theta,
              });
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unable to generate questions for this topic right now.';
            if (!nextQuestion) {
              res.status(503).json({
                error: msg,
                retryable: true,
              });
              return;
            }
            warning = `Could not generate additional questions (${msg}). Starting with ${existingCount} existing question${existingCount === 1 ? '' : 's'}.`;
          }
        }
      }
    }

    if (!nextQuestion) {
      res.status(400).json({ error: 'No questions available yet for this subject/topic.' });
      return;
    }

    db.assessments.push(assessment);
    saveDb(db);
    res.status(201).json({ assessment, nextQuestion, warning });
  });

  app.post('/api/assessments/:assessmentId/answer', (req, res) => {
    const parsed = answerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid answer payload', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const assessment = db.assessments.find((a) => a.id === req.params.assessmentId);
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found' });
      return;
    }
    const student = db.students.find((s) => s.id === assessment.studentId);
    if (!student || student.id !== parsed.data.studentId) {
      res.status(403).json({ error: 'Student mismatch for assessment' });
      return;
    }
    const question = db.questions.find((q) => q.id === parsed.data.questionId);
    if (!question) {
      res.status(404).json({ error: 'Question not found' });
      return;
    }

    const priorResponses = db.assessmentResponses.filter((r) => r.assessmentId === assessment.id);
    const thetaBefore = assessment.endingTheta;

    const normalizedSelected = parsed.data.selectedAnswer.trim().toLowerCase();
    const normalizedCorrect = question.correctAnswer.trim().toLowerCase();
    const isCorrect = normalizedSelected === normalizedCorrect;

    const selectionSnapshot = selectNextAdaptiveQuestion({
      db,
      student,
      subject: assessment.subject,
      targetTopicId: assessment.topicId,
      mode: assessment.mode,
      answeredQuestionIds: priorResponses.map((r) => r.questionId),
      currentDifficulty: assessment.currentDifficulty,
      questionIndex: priorResponses.length + 1,
      totalTarget: assessment.totalQuestions,
      currentTheta: thetaBefore,
    });

    const predictedProb =
      selectionSnapshot && selectionSnapshot.question.id === question.id
        ? selectionSnapshot.predictedProbCorrect
        : Number((1 / (1 + Math.exp(-question.discriminationA * (thetaBefore - question.difficultyB)))).toFixed(3));
    const infoBits =
      selectionSnapshot && selectionSnapshot.question.id === question.id
        ? selectionSnapshot.informationGainBits
        : 0.8;

    const thetaAfter = updateStudentAbility(
      thetaBefore,
      question.difficultyB,
      question.discriminationA,
      isCorrect,
      parsed.data.hintUsed,
    );

    const chosenOption = question.options.find((o) => o.id.toLowerCase() === normalizedSelected);
    const correctOption = question.options.find((o) => o.id.toLowerCase() === normalizedCorrect);

    const response: AssessmentResponse = {
      id: makeId('resp'),
      assessmentId: assessment.id,
      studentId: student.id,
      questionId: question.id,
      subject: question.subject,
      topicId: question.topicId,
      topicName: question.topicName,
      difficulty: question.difficulty,
      selectedAnswer: parsed.data.selectedAnswer,
      correctAnswer: question.correctAnswer,
      isCorrect,
      hintUsed: parsed.data.hintUsed,
      predictedProbCorrect: predictedProb,
      informationGainBits: infoBits,
      thetaBefore,
      thetaAfter,
      detectedMisconceptionId: !isCorrect && chosenOption?.misconceptionId ? chosenOption.misconceptionId : null,
      detectedMisconceptionName:
        !isCorrect && chosenOption?.misconceptionName ? chosenOption.misconceptionName : null,
      detectedMisconceptionExplanation:
        !isCorrect && chosenOption?.misconceptionExplanation ? chosenOption.misconceptionExplanation : null,
      responseTimeSec: Math.round(parsed.data.responseTimeSec),
      answeredAt: new Date().toISOString(),
    };
    db.assessmentResponses.push(response);

    // Mistake notebook automation
    const existingMistake = db.mistakeNotebook.find(
      (m) => m.studentId === student.id && m.questionId === question.id && !m.resolved,
    );
    if (!isCorrect) {
      if (!existingMistake) {
        db.mistakeNotebook.push({
          id: makeId('mk'),
          studentId: student.id,
          questionId: question.id,
          subject: question.subject,
          topicId: question.topicId,
          topicName: question.topicName,
          prompt: question.prompt,
          selectedAnswerLabel: chosenOption?.label ?? parsed.data.selectedAnswer,
          correctAnswerLabel: correctOption?.label ?? question.correctAnswer,
          explanation: question.explanation,
          misconceptionName: response.detectedMisconceptionName,
          misconceptionExplanation: response.detectedMisconceptionExplanation,
          resolved: false,
          attemptsSinceWrong: 0,
          createdAt: new Date().toISOString(),
          resolvedAt: null,
        });
      } else {
        existingMistake.attemptsSinceWrong += 1;
        existingMistake.selectedAnswerLabel = chosenOption?.label ?? parsed.data.selectedAnswer;
      }
    } else if (existingMistake) {
      existingMistake.resolved = true;
      existingMistake.resolvedAt = new Date().toISOString();
    }

    // Update assessment running difficulty & stats
    const allResponses = [...priorResponses, response];
    const lastTwo = allResponses.slice(-2);
    const consecutiveCorrect =
      lastTwo.length === 2 && lastTwo.every((r) => r.isCorrect) ? 2 : isCorrect ? 1 : 0;
    const consecutiveWrong =
      lastTwo.length === 2 && lastTwo.every((r) => !r.isCorrect) ? 2 : !isCorrect ? 1 : 0;

    assessment.currentDifficulty = stepDifficulty(
      assessment.currentDifficulty,
      consecutiveCorrect,
      consecutiveWrong,
    );
    assessment.endingTheta = thetaAfter;
    assessment.correctCount = allResponses.filter((r) => r.isCorrect).length;

    student.theta = thetaAfter;
    recordStreakActivity(db, student, {
      activityType: 'assessment',
      refId: response.id,
      label: `Adaptive question: ${question.topicName}`,
      xpAwarded: isCorrect ? 20 : 10,
    });

    // Update spaced repetition for the answered topic
    const topicResps = db.assessmentResponses.filter(
      (r) => r.studentId === student.id && r.topicId === question.topicId,
    );
    const topicAcc = Math.round(
      (topicResps.filter((r) => r.isCorrect).length / Math.max(1, topicResps.length)) * 100,
    );
    scheduleRevisionForTopic(db, student.id, question.subject, question.topicId, question.topicName, topicAcc);

    let nextQuestion = null;
    const reachedTarget = allResponses.length >= assessment.totalQuestions;
    if (!reachedTarget) {
      nextQuestion = selectNextAdaptiveQuestion({
        db,
        student,
        subject: assessment.subject,
        targetTopicId: assessment.topicId,
        mode: assessment.mode,
        answeredQuestionIds: allResponses.map((r) => r.questionId),
        currentDifficulty: assessment.currentDifficulty,
        questionIndex: allResponses.length + 1,
        totalTarget: assessment.totalQuestions,
        currentTheta: thetaAfter,
      });
    }

    const finished = reachedTarget || !nextQuestion;
    if (finished) {
      assessment.active = false;
      assessment.completedAt = new Date().toISOString();
      assessment.totalQuestions = allResponses.length;
      // Record completed adaptive assessment into academic history automatically
      db.academicRecords.push({
        id: makeId('rec'),
        studentId: student.id,
        subject: assessment.subject === 'All Subjects' ? question.subject : assessment.subject,
        topicId: assessment.topicId,
        topicName: assessment.topicId ? question.topicName : null,
        examName: assessment.title,
        marksObtained: assessment.correctCount,
        maxMarks: allResponses.length,
        examDate: new Date().toISOString().slice(0, 10),
        source: 'assessment',
        notes: `Adaptive diagnostic finished (${assessment.correctCount}/${allResponses.length}). Ability shifted ${assessment.startingTheta.toFixed(
          2,
        )} → ${thetaAfter.toFixed(2)}.`,
        createdAt: new Date().toISOString(),
      });
    }

    saveDb(db);

    res.json({
      result: {
        isCorrect,
        correctAnswerLabel: correctOption?.label ?? question.correctAnswer,
        explanation: question.explanation,
        misconceptionName: response.detectedMisconceptionName,
        misconceptionExplanation: response.detectedMisconceptionExplanation,
        predictedProbCorrect: predictedProb,
        informationGainBits: infoBits,
        thetaBefore,
        thetaAfter,
        nextDifficulty: assessment.currentDifficulty,
      },
      assessment,
      finished,
      nextQuestion,
    });
  });

  // ---- Student-Friendly Adaptive Quiz (Rule-Based 5-Level Engine) ----
  const levelGroupEnum = z.enum(['preschool', 'classes_1_5', 'classes_6_10', 'intermediate', 'btech']);

  app.get('/api/adaptive-quiz/catalog', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
    const rawLevel = typeof req.query.levelGroup === 'string' ? req.query.levelGroup.trim() : '';
    if (!studentId) {
      res.status(400).json({ error: 'studentId is required.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const parsedLevel = levelGroupEnum.safeParse(rawLevel);
    const catalog = buildAdaptiveQuizCatalog(db, student, parsedLevel.success ? parsedLevel.data : null);
    res.json(catalog);
  });

  app.get('/api/adaptive-quiz/sessions/:studentId', (req, res) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.params.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const activeSessions = getActiveSessionsForStudent(db, student.id).map(buildSessionSummary);
    res.json({
      activeSession: activeSessions[0] ?? null,
      activeSessions,
      recentResults: getRecentCompletedSessions(db, student.id),
    });
  });

  app.post('/api/adaptive-quiz/sessions', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      levelGroup: levelGroupEnum,
      subject: z.string().min(1),
      topicId: z.string().nullable().optional(),
      totalQuestions: z.number().int().min(1).max(30),
      sourceMode: z.enum(['catalog', 'custom_syllabus']).optional().default('catalog'),
      syllabusId: z.string().nullable().optional(),
      subjectId: z.string().nullable().optional(),
      unitId: z.string().nullable().optional(),
      unitLabel: z.string().nullable().optional(),
      topicIds: z.array(z.string().min(1)).optional().nullable(),
      quizType: z.enum(['adaptive', 'topic', 'unit', 'full_syllabus', 'weak_topics']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid quiz setup request.', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const created = createAdaptiveQuizSession({
      db,
      student,
      levelGroup: parsed.data.levelGroup,
      subject: parsed.data.subject,
      topicId: parsed.data.topicId ?? null,
      totalQuestions: parsed.data.totalQuestions,
      sourceMode: parsed.data.sourceMode,
      syllabusId: parsed.data.syllabusId ?? null,
      subjectId: parsed.data.subjectId ?? null,
      unitId: parsed.data.unitId ?? null,
      unitLabel: parsed.data.unitLabel ?? null,
      topicIds: parsed.data.topicIds ?? null,
      quizType: parsed.data.quizType as QuizType | undefined,
    });
    if ('error' in created) {
      res.status(400).json({ error: created.error, availableCount: created.availableCount });
      return;
    }
    saveDb(db);
    res.status(201).json(created);
  });

  // ---- Custom Subjects & Syllabus for Adaptive Quiz ----
  const customUnitDraftSchema = z.object({
    id: z.string().min(1).optional(),
    unitNumber: z.string().trim().min(1).max(60),
    unitTitle: z.string().trim().max(140).optional().default(''),
    topics: z
      .array(
        z.object({
          id: z.string().min(1).optional(),
          title: z.string().trim().min(1).max(180),
          subtopics: z.array(z.string().trim().max(120)).optional().default([]),
          pageRef: z.number().int().positive().nullable().optional(),
        }),
      )
      .min(1),
  });

  const customSyllabusPayloadSchema = z.object({
    studentId: z.string().min(1),
    subject: z.string().trim().min(1).max(100),
    academicLevelGroup: levelGroupEnum,
    classOrYear: z.string().trim().max(60).optional().default(''),
    semester: z.string().trim().max(40).optional().default(''),
    syllabusContent: z.string().max(40000).optional().default(''),
    sourceType: z.enum(['text', 'image', 'pdf', 'docx', 'manual']).optional().default('manual'),
    originalFileName: z.string().trim().max(180).nullable().optional().default(null),
    originalMimeType: z.string().trim().max(100).nullable().optional().default(null),
    extractionStatus: z
      .enum(['extracted', 'partial_ocr', 'failed_manual_fallback'])
      .optional()
      .default('extracted'),
    extractionNotes: z.string().max(500).optional().default(''),
    units: z.array(customUnitDraftSchema).min(1),
  });

  app.post('/api/custom-syllabus/parse', async (req, res) => {
    const schema = z.object({
      rawText: z.string().max(40000),
      useAI: z.boolean().optional().default(false),
      fileName: z.string().max(180).nullable().optional().default(null),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid syllabus text.' });
      return;
    }

    if (parsed.data.useAI && isAiQuestionGeneratorConfigured()) {
      try {
        const aiResult = await extractStructuredSyllabusWithAI({
          rawText: parsed.data.rawText,
          fileName: parsed.data.fileName,
        });
        if (aiResult.subjects.length > 0) {
          const first = aiResult.subjects[0];
          res.json({
            extracted: true,
            method: 'ai',
            subject: first.subject,
            subjects: aiResult.subjects,
            academicLevelGroup: first.academicLevelGroup,
            classOrYear: first.classOrYear,
            semester: first.semester,
            units: first.units,
            duplicateCount: 0,
            filteredNoiseCount: 0,
            notes: aiResult.notes,
          });
          return;
        }
      } catch (err) {
        console.warn('[syllabus-parse] AI extraction failed, falling back to structured rules:', err);
      }
    }

    const result = parseMultiSubjectSyllabusText(parsed.data.rawText);
    res.json({
      ...result,
      method: 'rules',
    });
  });

  app.post('/api/pdf-syllabus/confirm-multi', (req, res) => {
    const multiSchema = z.object({
      studentId: z.string().min(1),
      academicLevelGroup: levelGroupEnum,
      classOrYear: z.string().trim().max(60).optional().default(''),
      semester: z.string().trim().max(40).optional().default(''),
      sourceType: z.enum(['text', 'image', 'pdf', 'docx', 'manual']).optional().default('pdf'),
      originalFileName: z.string().trim().max(180).nullable().optional().default(null),
      originalMimeType: z.string().trim().max(100).nullable().optional().default(null),
      syllabusContent: z.string().max(40000).optional().default(''),
      extractionStatus: z
        .enum(['extracted', 'partial_ocr', 'failed_manual_fallback'])
        .optional()
        .default('extracted'),
      extractionNotes: z.string().max(500).optional().default(''),
      subjects: z
        .array(
          z.object({
            subject: z.string().trim().min(1).max(120),
            units: z.array(customUnitDraftSchema).min(1),
          }),
        )
        .min(1)
        .max(12),
    });

    const parsed = multiSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please review your syllabus and ensure each subject has at least one unit and topic.',
        issues: parsed.error.issues,
      });
      return;
    }

    const data = parsed.data;
    const db = loadDb();
    const student = db.students.find((s) => s.id === data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }

    db.syllabusUploads = db.syllabusUploads ?? [];
    db.confirmedSyllabuses = db.confirmedSyllabuses ?? [];
    db.questionGenerationJobs = db.questionGenerationJobs ?? [];

    const now = new Date().toISOString();
    const groupId = makeId('sgrp');
    const levelLabel = formatAcademicLevelLabel(data.academicLevelGroup, data.classOrYear, data.semester);
    const targetEduLevel = defaultEducationLevelForGroup(data.academicLevelGroup, data.classOrYear);
    const createdIds: string[] = [];

    for (const subj of data.subjects) {
      const subjectId = makeSlugId('subj', subj.subject);
      const syllabusId = makeId('cmap');
      const uploadId = makeId('supl');

      const topics: import('./src/types/escore.ts').SyllabusTopicNode[] = [];
      let order = 1;
      const generatedRawLines: string[] = [
        `Subject: ${subj.subject}`,
        `Academic level: ${levelLabel}`,
      ];

      for (const u of subj.units) {
        const unitLabel = formatUnitLabel(u.unitNumber, u.unitTitle);
        const unitId = u.id && u.id.trim() ? u.id.trim() : makeSlugId('unit', unitLabel);
        generatedRawLines.push('', unitLabel);
        for (const tp of u.topics) {
          const nodeId = makeId('sn');
          const subtopics = (tp.subtopics || []).map((s) => s.trim()).filter(Boolean);
          generatedRawLines.push(`- ${tp.title}`);
          topics.push({
            id: nodeId,
            unit: u.unitNumber,
            unitId,
            unitTitle: u.unitTitle || '',
            chapterTitle: u.unitTitle || tp.title,
            topicTitle: tp.title,
            subtopics,
            order: order++,
            examDate: null,
            pageRef: tp.pageRef ?? null,
            flaggedForReview: false,
            reviewReason: null,
            mappedTopicId: null,
            hasContent: false,
            completed: false,
          });
        }
      }

      const finalRawText = data.syllabusContent.trim() || generatedRawLines.join('\n');

      db.syllabusUploads.unshift({
        id: uploadId,
        studentId: student.id,
        subject: subj.subject,
        title: subj.subject,
        sourceType: data.sourceType,
        originalFileName: data.originalFileName,
        originalMimeType: data.originalMimeType,
        originalRawText: finalRawText,
        extractionStatus: data.extractionStatus,
        extractionNotes: data.extractionNotes || 'Confirmed from PDF Syllabus Wizard.',
        examDate: null,
        createdAt: now,
      });

      const confirmedMap: import('./src/types/escore.ts').ConfirmedSyllabusMap = {
        id: syllabusId,
        groupId,
        studentId: student.id,
        uploadId,
        subject: subj.subject,
        subjectId,
        academicLevelGroup: data.academicLevelGroup,
        classOrYear: data.classOrYear,
        semester: data.semester,
        sourceType: data.sourceType,
        originalFileName: data.originalFileName,
        title: subj.subject,
        examDate: null,
        originalLanguageText: finalRawText,
        topics,
        prerequisiteLinks: [],
        confirmedAt: now,
        updatedAt: now,
      };
      db.confirmedSyllabuses.unshift(confirmedMap);

      if (!student.subjects.some((s) => s.toLowerCase() === subj.subject.toLowerCase())) {
        student.subjects.push(subj.subject);
      }

      for (const tp of confirmedMap.topics) {
        const createdTopic = ensureTopicRecordForSyllabusNode(db, student, confirmedMap, tp);
        createdTopic.unit = formatUnitLabel(tp.unit, tp.unitTitle);
        createdTopic.unitId = tp.unitId || makeSlugId('unit', createdTopic.unit);
        if (!createdTopic.educationLevels.includes(targetEduLevel)) {
          createdTopic.educationLevels.push(targetEduLevel);
        }

        const existingCount = getValidQuestionsForSyllabusNode(db, student, confirmedMap, tp).length;
        const jobStatus: QuestionGenerationJob['status'] =
          existingCount >= 20 ? 'ready' : existingCount > 0 ? 'partially_ready' : 'not_generated';
        db.questionGenerationJobs.push({
          id: makeId('qjob'),
          studentId: student.id,
          syllabusId,
          topicId: tp.mappedTopicId || tp.id,
          topicNodeId: tp.id,
          topicTitle: tp.topicTitle,
          status: jobStatus,
          targetCount: 20,
          generatedCount: existingCount,
          validCount: existingCount,
          attempts: 0,
          lastError: null,
          updatedAt: now,
        });
      }

      createdIds.push(syllabusId);
    }

    repairQuestionBank(db);
    saveDb(db);

    const allViews = buildCustomSyllabusSubjectViews(db, student, data.academicLevelGroup);
    const syllabuses = createdIds
      .map((id) => allViews.find((v) => v.syllabusId === id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));

    res.status(201).json({
      groupId,
      syllabuses,
      aiConfigured: isAiQuestionGeneratorConfigured(),
    });
  });

  app.get('/api/question-jobs/:studentId', (req, res) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.params.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const syllabusId = typeof req.query.syllabusId === 'string' ? req.query.syllabusId : null;
    const jobs = (db.questionGenerationJobs ?? []).filter(
      (j) => j.studentId === student.id && (!syllabusId || j.syllabusId === syllabusId),
    );
    res.json({ jobs });
  });

  app.post('/api/adaptive-quiz/repair-legacy-topics', (req, res) => {
    const schema = z.object({ studentId: z.string().min(1).optional() });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid repair request.' });
      return;
    }
    const db = loadDb();
    const report = auditAndRepairLegacyTopics(db, parsed.data.studentId);
    if (report.archivedCount > 0 || report.flaggedSyllabusNodes > 0) {
      saveDb(db);
    }
    res.json(report);
  });

  app.get('/api/custom-syllabus/:studentId', (req, res) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.params.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const defaultLevel =
      student.educationLevel === 'Preschool' || student.educationLevel === 'Kindergarten'
        ? 'preschool'
        : student.educationLevel === 'Classes 1–5'
        ? 'classes_1_5'
        : student.educationLevel === 'Classes 6–8' || student.educationLevel === 'Classes 9–10'
        ? 'classes_6_10'
        : student.educationLevel.startsWith('Intermediate')
        ? 'intermediate'
        : 'btech';
    res.json({
      syllabuses: buildCustomSyllabusSubjectViews(db, student, defaultLevel),
      aiConfigured: isAiQuestionGeneratorConfigured(),
    });
  });

  app.post('/api/custom-syllabus', (req, res) => {
    const parsed = customSyllabusPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a subject name and at least one unit with one topic.',
        issues: parsed.error.issues,
      });
      return;
    }
    const data = parsed.data;
    const db = loadDb();
    const student = db.students.find((s) => s.id === data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }

    db.syllabusUploads = db.syllabusUploads ?? [];
    db.confirmedSyllabuses = db.confirmedSyllabuses ?? [];

    const now = new Date().toISOString();
    const subjectId = makeSlugId('subj', data.subject);
    const syllabusId = makeId('cmap');
    const uploadId = makeId('supl');
    const levelLabel = formatAcademicLevelLabel(data.academicLevelGroup, data.classOrYear, data.semester);
    const targetEduLevel = defaultEducationLevelForGroup(data.academicLevelGroup, data.classOrYear);

    const topics: import('./src/types/escore.ts').SyllabusTopicNode[] = [];
    let order = 1;
    const generatedRawLines: string[] = [
      `Subject: ${data.subject}`,
      `Academic level: ${levelLabel}`,
    ];
    for (const u of data.units) {
      const unitLabel = formatUnitLabel(u.unitNumber, u.unitTitle);
      const unitId = u.id && u.id.trim() ? u.id.trim() : makeSlugId('unit', unitLabel);
      generatedRawLines.push('', unitLabel);
      for (const tp of u.topics) {
        const nodeId = makeId('sn');
        const subtopics = (tp.subtopics || []).map((s) => s.trim()).filter(Boolean);
        generatedRawLines.push(`- ${tp.title}`);
        topics.push({
          id: nodeId,
          unit: u.unitNumber,
          unitId,
          unitTitle: u.unitTitle || '',
          chapterTitle: u.unitTitle || tp.title,
          topicTitle: tp.title,
          subtopics,
          order: order++,
          examDate: null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: null,
          hasContent: false,
          completed: false,
        });
      }
    }

    const finalRawText = data.syllabusContent.trim() || generatedRawLines.join('\n');

    db.syllabusUploads.unshift({
      id: uploadId,
      studentId: student.id,
      subject: data.subject,
      title: data.subject,
      sourceType: data.sourceType,
      originalFileName: data.originalFileName,
      originalMimeType: data.originalMimeType,
      originalRawText: finalRawText,
      extractionStatus: data.extractionStatus,
      extractionNotes: data.extractionNotes || 'Saved from Adaptive Quiz custom syllabus setup.',
      examDate: null,
      createdAt: now,
    });

    const confirmedMap: import('./src/types/escore.ts').ConfirmedSyllabusMap = {
      id: syllabusId,
      studentId: student.id,
      uploadId,
      subject: data.subject,
      subjectId,
      academicLevelGroup: data.academicLevelGroup,
      classOrYear: data.classOrYear,
      semester: data.semester,
      sourceType: data.sourceType,
      originalFileName: data.originalFileName,
      title: data.subject,
      examDate: null,
      originalLanguageText: finalRawText,
      topics,
      prerequisiteLinks: [],
      confirmedAt: now,
      updatedAt: now,
    };
    db.confirmedSyllabuses.unshift(confirmedMap);

    if (!student.subjects.some((s) => s.toLowerCase() === data.subject.toLowerCase())) {
      student.subjects.push(data.subject);
    }

    for (const tp of confirmedMap.topics) {
      const createdTopic = ensureTopicRecordForSyllabusNode(db, student, confirmedMap, tp);
      createdTopic.unit = formatUnitLabel(tp.unit, tp.unitTitle);
      createdTopic.unitId = tp.unitId || makeSlugId('unit', createdTopic.unit);
      if (!createdTopic.educationLevels.includes(targetEduLevel)) {
        createdTopic.educationLevels.push(targetEduLevel);
      }
    }
    repairQuestionBank(db);
    saveDb(db);

    const view = buildCustomSyllabusSubjectViews(db, student, data.academicLevelGroup).find(
      (s) => s.syllabusId === syllabusId,
    );
    res.status(201).json({ syllabus: view, aiConfigured: isAiQuestionGeneratorConfigured() });
  });

  app.put('/api/custom-syllabus/:syllabusId', (req, res) => {
    const parsed = customSyllabusPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a subject name and at least one unit with one topic.',
        issues: parsed.error.issues,
      });
      return;
    }
    const data = parsed.data;
    const db = loadDb();
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.syllabusId);
    if (!map) {
      res.status(404).json({ error: 'Custom syllabus not found.' });
      return;
    }
    if (map.studentId !== data.studentId) {
      res.status(403).json({ error: 'You do not have permission to edit this syllabus.' });
      return;
    }
    const student = db.students.find((s) => s.id === data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }

    const existingById = new Map(map.topics.map((t) => [t.id, t]));
    const existingByMappedId = new Map(
      map.topics.filter((t) => t.mappedTopicId).map((t) => [t.mappedTopicId!, t]),
    );

    const updatedTopics: import('./src/types/escore.ts').SyllabusTopicNode[] = [];
    let order = 1;
    const targetEduLevel = defaultEducationLevelForGroup(data.academicLevelGroup, data.classOrYear);

    for (const u of data.units) {
      const unitLabel = formatUnitLabel(u.unitNumber, u.unitTitle);
      const unitId = u.id && u.id.trim() ? u.id.trim() : makeSlugId('unit', unitLabel);
      for (const tp of u.topics) {
        const prev =
          (tp.id ? existingById.get(tp.id) ?? existingByMappedId.get(tp.id) : undefined) ?? undefined;
        const nodeId = prev ? prev.id : makeId('sn');
        const subtopics = (tp.subtopics || []).map((s) => s.trim()).filter(Boolean);
        updatedTopics.push({
          id: nodeId,
          unit: u.unitNumber,
          unitId,
          unitTitle: u.unitTitle || '',
          chapterTitle: u.unitTitle || tp.title,
          topicTitle: tp.title,
          subtopics,
          order: order++,
          examDate: prev?.examDate ?? null,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: prev?.mappedTopicId ?? null,
          hasContent: prev?.hasContent ?? false,
          completed: prev?.completed ?? false,
          pageRef: prev?.pageRef ?? null,
        });
      }
    }

    const oldSubject = map.subject;
    map.subject = data.subject;
    map.title = data.subject;
    map.subjectId = makeSlugId('subj', data.subject);
    map.academicLevelGroup = data.academicLevelGroup;
    map.classOrYear = data.classOrYear;
    map.semester = data.semester;
    if (data.syllabusContent.trim()) {
      map.originalLanguageText = data.syllabusContent.trim();
    }
    map.topics = updatedTopics;
    map.updatedAt = new Date().toISOString();

    // Update topic & linked question metadata when subject or unit names change so questions remain matched
    const validNodeIds = new Set(updatedTopics.flatMap((t) => [t.id, ...(t.mappedTopicId ? [t.mappedTopicId] : [])]));
    for (const q of db.questions) {
      if (q.syllabusId === map.id && q.studentId === student.id && validNodeIds.has(q.topicId)) {
        const node = updatedTopics.find((n) => n.id === q.topicId || n.mappedTopicId === q.topicId);
        if (node) {
          q.subject = map.subject;
          q.subjectId = map.subjectId;
          q.topicName = node.topicTitle;
          q.unit = formatUnitLabel(node.unit, node.unitTitle);
          q.unitId = node.unitId || null;
        }
      }
    }

    if (oldSubject.toLowerCase() !== data.subject.toLowerCase()) {
      if (!student.subjects.some((s) => s.toLowerCase() === data.subject.toLowerCase())) {
        student.subjects.push(data.subject);
      }
    }

    for (const tp of map.topics) {
      const rec = ensureTopicRecordForSyllabusNode(db, student, map, tp);
      rec.subject = map.subject;
      rec.name = tp.topicTitle;
      rec.unit = formatUnitLabel(tp.unit, tp.unitTitle);
      rec.unitId = tp.unitId || makeSlugId('unit', rec.unit);
      if (!rec.educationLevels.includes(targetEduLevel)) {
        rec.educationLevels.push(targetEduLevel);
      }
    }
    repairQuestionBank(db);
    saveDb(db);

    const view = buildCustomSyllabusSubjectViews(db, student, data.academicLevelGroup).find(
      (s) => s.syllabusId === map.id,
    );
    res.json({ syllabus: view, aiConfigured: isAiQuestionGeneratorConfigured() });
  });

  app.delete('/api/custom-syllabus/:syllabusId', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
    const db = loadDb();
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.syllabusId);
    if (!map) {
      res.status(404).json({ error: 'Custom syllabus not found.' });
      return;
    }
    if (!studentId || map.studentId !== studentId) {
      res.status(403).json({ error: 'You do not have permission to delete this syllabus.' });
      return;
    }
    db.confirmedSyllabuses = (db.confirmedSyllabuses ?? []).filter((m) => m.id !== req.params.syllabusId);
    saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/custom-syllabus/:syllabusId/questions', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
    const topicId = typeof req.query.topicId === 'string' ? req.query.topicId.trim() : '';
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.syllabusId);
    if (!student || !map || map.studentId !== student.id) {
      res.status(404).json({ error: 'Custom syllabus not found.' });
      return;
    }
    const targetNodes = topicId
      ? map.topics.filter((n) => n.id === topicId || n.mappedTopicId === topicId)
      : map.topics;
    const questions = targetNodes.flatMap((node) =>
      getValidQuestionsForSyllabusNode(db, student, map, node).map((q) => ({
        id: q.id,
        topicId: q.topicId,
        topicName: q.topicName,
        unit: q.unit || formatUnitLabel(node.unit, node.unitTitle),
        prompt: q.prompt,
        options: q.options.map((o) => ({ id: o.id, label: o.label })),
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        hint: q.hint,
        difficulty: q.difficulty,
        questionKind: q.questionKind ?? 'conceptual',
        source: q.source ?? 'catalog',
      })),
    );
    res.json({ questions, count: questions.length });
  });

  app.post('/api/custom-syllabus/:syllabusId/generate-questions', async (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      topicIds: z.array(z.string().min(1)).optional().default([]),
      unitId: z.string().nullable().optional(),
      questionsPerTopic: z.number().int().min(1).max(20).optional().default(5),
      targetPerTopic: z.number().int().min(1).max(20).optional().default(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question generation request.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.syllabusId);
    if (!student || !map) {
      res.status(404).json({ error: 'Custom syllabus not found.' });
      return;
    }
    if (map.studentId !== student.id) {
      res.status(403).json({ error: 'You do not have permission to generate questions for this syllabus.' });
      return;
    }

    if (!isAiQuestionGeneratorConfigured()) {
      res.status(503).json({
        aiUnavailable: true,
        error:
          'AI question generation is currently unavailable because no AI service key is configured. You can add validated practice questions manually for any topic.',
      });
      return;
    }

    db.questionGenerationJobs = db.questionGenerationJobs ?? [];

    const wantedSet = new Set(parsed.data.topicIds);
    const candidateNodes = map.topics.filter((n) => {
      const nodeLabel = formatUnitLabel(n.unit || 'Unit 1', n.unitTitle);
      const nodeUnitId = n.unitId || makeSlugId('unit', nodeLabel);
      if (parsed.data.unitId && nodeUnitId !== parsed.data.unitId) return false;
      if (wantedSet.size > 0 && !wantedSet.has(n.id) && !(n.mappedTopicId && wantedSet.has(n.mappedTopicId))) {
        return false;
      }
      return true;
    });

    if (candidateNodes.length === 0) {
      res.status(400).json({ error: 'Select at least one valid topic from your syllabus.' });
      return;
    }

    const levelLabel = formatAcademicLevelLabel(
      map.academicLevelGroup || 'btech',
      map.classOrYear || student.semesterOrYear || '',
      map.semester || '',
    );
    const subjectId = map.subjectId || makeSlugId('subj', map.subject);

    // Cap total topics per click to avoid long timeouts; prioritize topics with fewest existing questions
    const sortedNodes = [...candidateNodes]
      .sort(
        (a, b) =>
          getValidQuestionsForSyllabusNode(db, student, map, a).length -
          getValidQuestionsForSyllabusNode(db, student, map, b).length,
      )
      .slice(0, 6);

    const targetPerTopic = Math.max(parsed.data.targetPerTopic, parsed.data.questionsPerTopic);
    let addedCount = 0;
    const errors: Array<{ topicTitle: string; error: string }> = [];
    const existingIds = new Set(db.questions.map((q) => q.id));

    const upsertJob = (
      node: import('./src/types/escore.ts').SyllabusTopicNode,
      unitId: string,
      unitLabel: string,
    ): QuestionGenerationJob => {
      const canonicalId = node.mappedTopicId || node.id;
      const existing = db.questionGenerationJobs!.find(
        (j) =>
          j.studentId === student.id &&
          j.syllabusId === map.id &&
          (j.topicNodeId === node.id || j.topicId === canonicalId),
      );
      if (existing) {
        existing.topicId = canonicalId;
        existing.topicNodeId = node.id;
        existing.topicTitle = node.topicTitle;
        existing.subjectId = subjectId;
        existing.subject = map.subject;
        existing.unitId = unitId;
        existing.unitLabel = unitLabel;
        existing.targetCount = Math.max(existing.targetCount || 20, targetPerTopic);
        return existing;
      }
      const created: QuestionGenerationJob = {
        id: makeId('qjob'),
        studentId: student.id,
        syllabusId: map.id,
        subjectId,
        subject: map.subject,
        unitId,
        unitLabel,
        topicId: canonicalId,
        topicNodeId: node.id,
        topicTitle: node.topicTitle,
        status: 'not_generated',
        targetCount: targetPerTopic,
        generatedCount: 0,
        validCount: 0,
        attempts: 0,
        lastError: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.questionGenerationJobs!.push(created);
      return created;
    };

    for (const node of sortedNodes) {
      const canonicalId = node.mappedTopicId || node.id;
      const unitLabel = formatUnitLabel(node.unit || 'Unit 1', node.unitTitle);
      const unitId = node.unitId || makeSlugId('unit', unitLabel);
      ensureTopicRecordForSyllabusNode(db, student, map, node);

      const job = upsertJob(node, unitId, unitLabel);
      const existingValid = getValidQuestionsForSyllabusNode(db, student, map, node).length;
      const needed = Math.max(0, job.targetCount - existingValid);
      if (needed === 0) {
        job.validCount = existingValid;
        job.generatedCount = Math.max(job.generatedCount, existingValid);
        job.status = 'ready';
        job.lastError = null;
        job.updatedAt = new Date().toISOString();
        continue;
      }

      const batchRequestCount = Math.min(parsed.data.questionsPerTopic, needed);
      job.status = 'preparing';
      job.attempts += 1;
      job.lastError = null;
      job.updatedAt = new Date().toISOString();

      try {
        const generated = await generateQuestionsWithAI({
          db,
          student,
          subject: map.subject,
          subjectId,
          topicId: canonicalId,
          topicName: node.topicTitle,
          unit: unitLabel,
          unitId,
          subtopics: node.subtopics,
          academicLevelLabel: levelLabel,
          syllabusContent: map.originalLanguageText,
          syllabus: map,
          difficulty: 'mixed',
          count: batchRequestCount,
        });
        let batchAdded = 0;
        for (const q of generated) {
          if (!existingIds.has(q.id)) {
            db.questions.push(q);
            existingIds.add(q.id);
            addedCount += 1;
            batchAdded += 1;
          }
        }
        const totalValidNow = getValidQuestionsForSyllabusNode(db, student, map, node).length;
        job.validCount = totalValidNow;
        job.generatedCount = Math.max(job.generatedCount + batchAdded, totalValidNow);
        job.status = totalValidNow >= job.targetCount ? 'ready' : totalValidNow > 0 ? 'partially_ready' : 'failed';
        job.lastError = totalValidNow === 0 ? 'No valid questions passed verification for this topic.' : null;
        job.updatedAt = new Date().toISOString();
        // Save immediately after every topic batch so partial progress is never lost
        saveDb(db);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to generate questions for this topic.';
        const totalValidNow = getValidQuestionsForSyllabusNode(db, student, map, node).length;
        job.validCount = totalValidNow;
        job.status = totalValidNow > 0 ? 'partially_ready' : 'failed';
        job.lastError = message;
        job.updatedAt = new Date().toISOString();
        saveDb(db);
        errors.push({
          topicTitle: node.topicTitle,
          error: message,
        });
      }
    }

    const defaultLevel = map.academicLevelGroup || 'btech';
    const refreshedView = buildCustomSyllabusSubjectViews(db, student, defaultLevel).find(
      (s) => s.syllabusId === map.id,
    );
    const jobs = (db.questionGenerationJobs ?? []).filter(
      (j) => j.studentId === student.id && j.syllabusId === map.id,
    );

    if (addedCount === 0 && errors.length > 0) {
      res.status(503).json({
        error: errors[0].error,
        errors,
        addedCount: 0,
        jobs,
        syllabus: refreshedView,
      });
      return;
    }

    res.status(201).json({
      ok: true,
      addedCount,
      errors,
      skippedBatchCount: Math.max(0, candidateNodes.length - sortedNodes.length),
      jobs,
      syllabus: refreshedView,
    });
  });

  app.post('/api/custom-syllabus/:syllabusId/manual-question', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      topicId: z.string().min(1),
      prompt: z.string().min(1).max(1000),
      options: z.array(z.string().max(300)).length(4),
      correctIndex: z.number().int().min(0).max(3),
      explanation: z.string().min(1).max(1200),
      hint: z.string().min(1).max(400),
      difficulty: z.enum(['foundation', 'core', 'stretch']).optional().default('foundation'),
      questionKind: z.enum(['conceptual', 'numerical']).optional().default('conceptual'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete every field including all 4 answer options.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.syllabusId);
    if (!student || !map) {
      res.status(404).json({ error: 'Custom syllabus not found.' });
      return;
    }
    if (map.studentId !== student.id) {
      res.status(403).json({ error: 'You do not have permission to add questions to this syllabus.' });
      return;
    }
    const node = map.topics.find(
      (n) => n.id === parsed.data.topicId || n.mappedTopicId === parsed.data.topicId,
    );
    if (!node) {
      res.status(404).json({ error: 'Selected topic not found in this syllabus.' });
      return;
    }

    ensureTopicRecordForSyllabusNode(db, student, map, node);
    const built = validateAndBuildManualQuestion({
      student,
      map,
      node,
      prompt: parsed.data.prompt,
      options: parsed.data.options,
      correctIndex: parsed.data.correctIndex,
      explanation: parsed.data.explanation,
      hint: parsed.data.hint,
      difficulty: parsed.data.difficulty,
      questionKind: parsed.data.questionKind,
    });
    if ('error' in built) {
      res.status(400).json({ error: built.error });
      return;
    }

    db.questions.push(built.question);
    saveDb(db);

    const view = buildCustomSyllabusSubjectViews(db, student, map.academicLevelGroup || 'btech').find(
      (s) => s.syllabusId === map.id,
    );
    res.status(201).json({
      ok: true,
      question: built.question,
      syllabus: view,
    });
  });

  app.get('/api/adaptive-quiz/sessions/:sessionId/resume', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
    if (!studentId) {
      res.status(400).json({ error: 'studentId is required.' });
      return;
    }
    const db = loadDb();
    const session = (db.adaptiveQuizSessions ?? []).find(
      (s) => s.id === req.params.sessionId && s.studentId === studentId,
    );
    if (!session) {
      res.status(404).json({ error: 'Saved quiz session could not be found or has expired.' });
      return;
    }
    if (session.status === 'abandoned') {
      res.status(404).json({ error: 'This quiz session was closed. Please start a new quiz.' });
      return;
    }
    if (session.status === 'completed') {
      res.json({
        session,
        currentQuestion: null,
        results: computeAdaptiveQuizResults(session),
      });
      return;
    }
    const currentQ = session.currentQuestionId
      ? db.questions.find((q) => q.id === session.currentQuestionId) ?? null
      : null;
    if (!currentQ) {
      res.status(404).json({ error: 'The saved question is no longer available. Please start a new quiz.' });
      return;
    }
    session.status = 'active';
    session.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({
      session,
      currentQuestion: toPublicQuestion(currentQ),
      results: null,
    });
  });

  app.post('/api/adaptive-quiz/sessions/:sessionId/hint', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      questionId: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid hint request.' });
      return;
    }
    const db = loadDb();
    const session = (db.adaptiveQuizSessions ?? []).find(
      (s) => s.id === req.params.sessionId && s.studentId === parsed.data.studentId,
    );
    if (!session) {
      res.status(404).json({ error: 'Quiz session not found.' });
      return;
    }
    const q = db.questions.find((item) => item.id === parsed.data.questionId);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    session.currentHintUsed = true;
    session.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ ok: true, hint: q.hint });
  });

  app.post('/api/adaptive-quiz/sessions/:sessionId/answer', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      questionId: z.string().min(1),
      selectedAnswer: z.string().optional().default(''),
      skipped: z.boolean().optional().default(false),
      hintUsed: z.boolean().optional().default(false),
      responseTimeSec: z.number().min(0).max(3600).optional().default(15),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid answer submission.', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const session = (db.adaptiveQuizSessions ?? []).find(
      (s) => s.id === req.params.sessionId && s.studentId === student.id,
    );
    if (!session) {
      res.status(404).json({ error: 'Quiz session not found.' });
      return;
    }
    try {
      const outcome = submitAdaptiveQuizAnswer({
        db,
        session,
        student,
        questionId: parsed.data.questionId,
        selectedAnswer: parsed.data.selectedAnswer,
        skipped: parsed.data.skipped,
        hintUsed: parsed.data.hintUsed,
        responseTimeSec: parsed.data.responseTimeSec,
      });
      saveDb(db);
      res.json(outcome);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save your answer.';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/adaptive-quiz/sessions/:sessionId/exit', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      action: z.enum(['save', 'abandon']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exit request.' });
      return;
    }
    const db = loadDb();
    const session = (db.adaptiveQuizSessions ?? []).find(
      (s) => s.id === req.params.sessionId && s.studentId === parsed.data.studentId,
    );
    if (!session) {
      res.status(404).json({ error: 'Quiz session not found.' });
      return;
    }
    if (session.status !== 'completed') {
      session.status = parsed.data.action === 'abandon' ? 'abandoned' : 'saved';
      session.updatedAt = new Date().toISOString();
      saveDb(db);
    }
    res.json({ ok: true, session: buildSessionSummary(session) });
  });

  // ---- Learn Ahead Syllabuses ----
  app.post('/api/learn-ahead/parse', (req, res) => {
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : 'Mathematics';
    if (!rawText.trim()) {
      res.status(400).json({ error: 'Provide extracted syllabus text to organize.' });
      return;
    }
    const chapters = parseSyllabusTextToChapters(rawText, subject);
    res.json({ chapters });
  });

  app.post('/api/learn-ahead', (req, res) => {
    const parsed = saveSyllabusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid syllabus payload', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const chapters: SyllabusChapter[] =
      parsed.data.chapters && parsed.data.chapters.length > 0
        ? parsed.data.chapters.map((ch) => {
            const mapped = mapChapterTitleToTopic(ch.title, parsed.data.subject, db.topics);
            return {
              id: ch.id || makeId('ch'),
              unit: ch.unit || 'Unit',
              title: ch.title,
              completed: Boolean(ch.completed),
              mappedTopicId: mapped ? mapped.id : null,
              hasContent: Boolean(mapped?.hasLessonContent),
            };
          })
        : parseSyllabusTextToChapters(parsed.data.rawText, parsed.data.subject);

    const syllabus: Syllabus = {
      id: makeId('syl'),
      studentId: student.id,
      subject: parsed.data.subject,
      title: parsed.data.title,
      rawText: parsed.data.rawText,
      chapters,
      savedImageName: parsed.data.saveImageReference ? parsed.data.savedImageName : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.syllabuses.push(syllabus);
    if (!student.subjects.some((s) => s.toLowerCase() === parsed.data.subject.toLowerCase())) {
      student.subjects.push(parsed.data.subject);
    }
    saveDb(db);
    res.status(201).json({ syllabus });
  });

  app.patch('/api/learn-ahead/:syllabusId/chapter/:chapterId', (req, res) => {
    const db = loadDb();
    const syllabus = db.syllabuses.find((s) => s.id === req.params.syllabusId);
    if (!syllabus) {
      res.status(404).json({ error: 'Syllabus not found' });
      return;
    }
    const ch = syllabus.chapters.find((c) => c.id === req.params.chapterId);
    if (!ch) {
      res.status(404).json({ error: 'Chapter not found' });
      return;
    }
    if (typeof req.body?.completed === 'boolean') {
      ch.completed = req.body.completed;
      ch.status = req.body.completed ? 'completed' : 'upcoming';
    }
    if (req.body?.status === 'upcoming' || req.body?.status === 'in_progress' || req.body?.status === 'completed') {
      ch.status = req.body.status;
      ch.completed = req.body.status === 'completed';
    }
    if (typeof req.body?.needsRevision === 'boolean') {
      ch.needsRevision = req.body.needsRevision;
    }
    syllabus.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ syllabus });
  });

  app.post('/api/learn-ahead/:syllabusId/chapter', (req, res) => {
    const unit = typeof req.body?.unit === 'string' && req.body.unit.trim() ? req.body.unit.trim() : 'Unit';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Chapter title is required.' });
      return;
    }
    const db = loadDb();
    const syllabus = db.syllabuses.find((s) => s.id === req.params.syllabusId);
    if (!syllabus) {
      res.status(404).json({ error: 'Syllabus not found' });
      return;
    }
    const mapped = mapChapterTitleToTopic(title, syllabus.subject, db.topics);
    syllabus.chapters.push({
      id: makeId('ch'),
      unit,
      title,
      completed: false,
      status: 'upcoming',
      needsRevision: false,
      mappedTopicId: mapped ? mapped.id : null,
      hasContent: Boolean(mapped?.hasLessonContent),
    });
    syllabus.updatedAt = new Date().toISOString();
    saveDb(db);
    res.status(201).json({ syllabus });
  });

  app.delete('/api/learn-ahead/:syllabusId', (req, res) => {
    const db = loadDb();
    const idx = db.syllabuses.findIndex((s) => s.id === req.params.syllabusId);
    if (idx === -1) {
      res.status(404).json({ error: 'Syllabus not found' });
      return;
    }
    db.syllabuses.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- Documents Vault (Privacy-preserving metadata & OCR text) ----
  app.post('/api/documents', (req, res) => {
    const docSchema = z.object({
      studentId: z.string().min(1),
      title: z.string().trim().min(1).max(120),
      category: z.enum(['report_card', 'question_paper', 'syllabus', 'answer_sheet', 'notes']),
      subject: z.string().trim().min(1).max(80),
      fileName: z.string().trim().min(1).max(180),
      mimeType: z.string().trim().max(80).optional().default('text/plain'),
      extractedText: z.string().max(30000).optional().default(''),
      verified: z.boolean().optional().default(true),
      notes: z.string().max(500).optional().default(''),
    });
    const parsed = docSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document details', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.documents = db.documents || [];
    const doc = {
      id: makeId('doc'),
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    db.documents.unshift(doc);
    saveDb(db);
    res.status(201).json({ document: doc });
  });

  app.delete('/api/documents/:docId', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : '';
    const db = loadDb();
    db.documents = (db.documents || []).filter(
      (d) => !(d.id === req.params.docId && (!studentId || d.studentId === studentId)),
    );
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- AI Academic Mentor (Server-side Gemini + explicit Offline Demo Guide) ----
  app.post('/api/mentor/chat', async (req, res) => {
    const mentorSchema = z.object({
      studentId: z.string().min(1),
      mode: z.enum(['teacher', 'parent', 'friend']),
      prompt: z.string().trim().min(1).max(2000),
      topicId: z.string().nullable().optional().default(null),
      useOfflineFallback: z.boolean().optional().default(false),
    });
    const parsed = mentorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid question for the mentor.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const masteries = computeStudentTopicMasteries(db, student);
    const weakTopics = masteries.filter((m) => m.status === 'Weak' || m.status === 'Needs practice');
    const misconceptions = detectStudentMisconceptions(db, student.id);
    const activeTopic = parsed.data.topicId ? db.topics.find((t) => t.id === parsed.data.topicId) ?? null : null;

    try {
      const reply = await generateMentorResponse({
        prompt: parsed.data.prompt,
        mode: parsed.data.mode,
        student,
        weakTopics,
        misconceptions,
        activeTopic,
        useOfflineFallback: parsed.data.useOfflineFallback,
      });

      db.mentorConversations = db.mentorConversations || [];
      const userMessage = {
        id: makeId('msg'),
        studentId: student.id,
        role: 'user' as const,
        mode: parsed.data.mode,
        content: parsed.data.prompt,
        source: 'user' as const,
        topicContext: activeTopic?.name,
        createdAt: new Date().toISOString(),
      };
      const assistantMessage = {
        id: makeId('msg'),
        studentId: student.id,
        role: 'assistant' as const,
        mode: parsed.data.mode,
        content: reply.content,
        source: reply.source,
        topicContext: activeTopic?.name,
        flaggedInaccurate: false,
        createdAt: new Date().toISOString(),
      };
      db.mentorConversations.push(userMessage, assistantMessage);
      saveDb(db);
      res.json({ userMessage, assistantMessage });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI mentor service.';
      res.status(502).json({ error: msg });
    }
  });

  app.patch('/api/mentor/:messageId/flag', (req, res) => {
    const db = loadDb();
    const msg = (db.mentorConversations || []).find((m) => m.id === req.params.messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    msg.flaggedInaccurate = Boolean(req.body?.flagged);
    saveDb(db);
    res.json({ ok: true });
  });

  app.delete('/api/mentor/:studentId', (req, res) => {
    const db = loadDb();
    db.mentorConversations = (db.mentorConversations || []).filter((m) => m.studentId !== req.params.studentId);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- Study Plan & Revisions & Mistakes ----
  app.post('/api/study-plan/toggle', (req, res) => {
    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId : '';
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student || !itemId) {
      res.status(400).json({ error: 'Missing studentId or itemId' });
      return;
    }
    const list = db.completedStudyItems[studentId] ?? [];
    if (list.includes(itemId)) {
      db.completedStudyItems[studentId] = list.filter((id) => id !== itemId);
    } else {
      db.completedStudyItems[studentId] = [...list, itemId];
      recordStreakActivity(db, student, {
        activityType: 'mission_complete',
        refId: itemId,
        label: 'Completed study mission item',
        xpAwarded: 30,
      });
    }
    saveDb(db);
    res.json({ completedStudyItems: db.completedStudyItems[studentId] });
  });

  app.patch('/api/revisions/:revisionId', (req, res) => {
    const db = loadDb();
    const rev = db.revisionSchedules.find((r) => r.id === req.params.revisionId);
    if (!rev) {
      res.status(404).json({ error: 'Revision item not found' });
      return;
    }
    rev.completed = Boolean(req.body?.completed);
    saveDb(db);
    res.json({ revision: rev });
  });

  app.patch('/api/mistakes/:mistakeId', (req, res) => {
    const db = loadDb();
    const mk = db.mistakeNotebook.find((m) => m.id === req.params.mistakeId);
    if (!mk) {
      res.status(404).json({ error: 'Mistake entry not found' });
      return;
    }
    mk.resolved = Boolean(req.body?.resolved);
    mk.resolvedAt = mk.resolved ? new Date().toISOString() : null;
    saveDb(db);
    res.json({ mistake: mk });
  });

  // ---- Practical Lab Submission & Prediction Verification ----
  app.post('/api/labs/submit', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      labId: z.enum([
        'math-slope-diff',
        'math-area-curve',
        'math-functions',
        'math-probability',
        'physics-ohms-law',
        'physics-circuits',
        'physics-projectile',
        'prog-loop-array',
      ]),
      labTitle: z.string().trim().min(1).max(120),
      topicId: z.string().trim().min(1).max(80),
      parameters: z.record(z.string(), z.union([z.number(), z.string()])),
      predictedValue: z.number().nullable().optional().default(null),
      masteryCheckPassed: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lab submission', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const p = parsed.data.parameters;
    const pred = parsed.data.predictedValue;
    let evaluation;
    switch (parsed.data.labId) {
      case 'physics-ohms-law':
        evaluation = evaluateOhmsLaw(Number(p.voltage ?? 12), Number(p.resistance ?? 4), pred);
        break;
      case 'physics-circuits':
        evaluation = evaluateCircuits(
          Number(p.voltage ?? 12),
          Number(p.r1 ?? 4),
          Number(p.r2 ?? 4),
          p.connection === 'series' ? 'series' : 'parallel',
          pred,
        );
        break;
      case 'physics-projectile':
        evaluation = evaluateProjectile(Number(p.speed ?? 20), Number(p.angleDeg ?? 45), pred);
        break;
      case 'math-slope-diff':
        evaluation = evaluateSlopeDiff(Number(p.a ?? 1), Number(p.b ?? 0), Number(p.c ?? 0), Number(p.x0 ?? 2), pred);
        break;
      case 'math-area-curve':
        evaluation = evaluateAreaCurve(Number(p.a ?? 1), Number(p.b ?? 0), Number(p.upper ?? 2), Number(p.intervals ?? 8), pred);
        break;
      case 'math-functions':
        evaluation = evaluateQuadraticFunctions(Number(p.a ?? 1), Number(p.b ?? -5), Number(p.c ?? 6), pred);
        break;
      case 'math-probability':
        evaluation = evaluateProbability(Number(p.headsProbPercent ?? 50), Number(p.trials ?? 20), Number(p.observedHeads ?? 10), pred);
        break;
      case 'prog-loop-array': {
        const rawArr = typeof p.values === 'string'
          ? p.values.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n))
          : [4, 12, 7, 15, 3, 9];
        evaluation = evaluateLoopArray(rawArr, Number(p.threshold ?? 6), pred);
        break;
      }
    }

    db.labAttempts = db.labAttempts ?? [];
    const attempt = {
      id: makeId('lab'),
      studentId: student.id,
      labId: parsed.data.labId,
      labTitle: parsed.data.labTitle,
      category: evaluation.category,
      topicId: parsed.data.topicId,
      parameters: parsed.data.parameters,
      predictedValue: pred,
      actualValue: evaluation.actualValue,
      actualUnit: evaluation.actualUnit,
      predictionErrorPercent: evaluation.predictionErrorPercent,
      predictionAccuracyLabel: evaluation.predictionAccuracyLabel,
      comparisonExplanation: evaluation.comparisonExplanation,
      masteryCheckPassed: parsed.data.masteryCheckPassed,
      createdAt: new Date().toISOString(),
    };
    db.labAttempts.unshift(attempt);

    // Idempotent daily streak + XP credit per lab per day
    const todayKey = `${parsed.data.labId}:${new Date().toISOString().slice(0, 10)}`;
    const streakRes = recordStreakActivity(db, student, {
      activityType: 'lab_experiment',
      refId: todayKey,
      label: `Completed ${parsed.data.labTitle}`,
      xpAwarded: parsed.data.masteryCheckPassed ? 65 : 40,
    });

    saveDb(db);
    res.status(201).json({ attempt, evaluation, streakRecorded: streakRes.recorded });
  });

  // ---- Smart Test Centre ----
  app.get('/api/smart-tests/options', (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
    const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
    if (!studentId) {
      res.status(400).json({ error: 'studentId is required' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    res.json(buildSmartTestOptions(db, student, subject || null));
  });

  app.post('/api/smart-tests/questions', async (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      subject: z.string().optional().default('All Subjects'),
      topicId: z.string().nullable().optional().default(null),
      difficulty: z.enum(['mixed', 'foundation', 'core', 'stretch']).optional().default('mixed'),
      questionCount: z.number().int().min(1).max(12).optional().default(5),
      testType: z.enum(['diagnostic', 'topic', 'chapter', 'daily_challenge', 'weekly', 'prerequisite', 'mastery', 'custom']).optional().default('custom'),
      autoGenerate: z.boolean().optional().default(true),
      simulateFailure: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test configuration' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const simulateFailure =
      parsed.data.simulateFailure || req.headers['x-simulate-ai-error'] === '1';

    let scopeRes = getStrictlyScopedQuestions({
      db,
      student,
      subject: parsed.data.subject,
      topicId: parsed.data.topicId || null,
      difficulty: parsed.data.difficulty,
    });

    if (scopeRes.error) {
      res.status(400).json({ error: scopeRes.error, questions: [], availableCount: 0 });
      return;
    }

    let generatedCount = 0;
    let warning: string | null = null;

    // Automatically generate any missing questions when existing valid pool < requested questionCount
    if (parsed.data.autoGenerate && scopeRes.questions.length < parsed.data.questionCount) {
      const missingCount = parsed.data.questionCount - scopeRes.questions.length;

      try {
        if (parsed.data.topicId) {
          const sylMatch = findSyllabusNodeByAnyId(db, parsed.data.topicId, student.id);
          const catalogTopic = db.topics.find((t) => t.id === parsed.data.topicId);
          const resolvedTopicId = sylMatch
            ? sylMatch.node.mappedTopicId || sylMatch.node.id
            : catalogTopic?.id ?? parsed.data.topicId;
          const resolvedTopicName =
            sylMatch?.node.topicTitle ?? catalogTopic?.name ?? 'Syllabus Topic';
          const resolvedSubject =
            catalogTopic?.subject ?? sylMatch?.map.subject ?? parsed.data.subject;
          const resolvedUnit = sylMatch?.node.unit ?? catalogTopic?.unit ?? null;
          const subtopics = sylMatch?.node.subtopics ?? [];

          if (sylMatch) {
            ensureTopicRecordForSyllabusNode(db, student, sylMatch.map, sylMatch.node);
          }

          const newQs = await generateQuestionsWithAI({
            db,
            student,
            subject: resolvedSubject,
            topicId: resolvedTopicId,
            topicName: resolvedTopicName,
            unit: resolvedUnit,
            subtopics,
            syllabus: sylMatch?.map ?? null,
            difficulty: parsed.data.difficulty,
            count: missingCount,
            simulateFailure,
          });
          const existingQIds = new Set(db.questions.map((q) => q.id));
          for (const q of newQs) {
            if (!existingQIds.has(q.id)) {
              db.questions.push(q);
              existingQIds.add(q.id);
              generatedCount += 1;
            }
          }
          saveDb(db);
        } else if (parsed.data.subject && parsed.data.subject.trim().toLowerCase() !== 'all subjects') {
          // "Any topic in subject" — iterate across valid syllabus/catalog topics in that subject until remaining === 0
          const subjectTopics = resolveTopicsForSubject(db, student, parsed.data.subject);
          if (subjectTopics.length > 0) {
            const sorted = [...subjectTopics].sort((a, b) => a.questionCount - b.questionCount);
            const targetTopics = sorted.slice(0, Math.min(5, sorted.length));
            let remaining = missingCount;
            const existingQIds = new Set(db.questions.map((q) => q.id));

            for (let i = 0; i < targetTopics.length && remaining > 0; i++) {
              const tp = targetTopics[i];
              const batchCount =
                i === targetTopics.length - 1
                  ? remaining
                  : Math.max(1, Math.ceil(remaining / (targetTopics.length - i)));
              const sylMatch = findSyllabusNodeByAnyId(db, tp.id, student.id);
              if (sylMatch) {
                ensureTopicRecordForSyllabusNode(db, student, sylMatch.map, sylMatch.node);
              }
              const newQs = await generateQuestionsWithAI({
                db,
                student,
                subject: tp.subject,
                topicId: tp.id,
                topicName: tp.name,
                unit: tp.unit ?? sylMatch?.node.unit ?? null,
                subtopics: sylMatch?.node.subtopics ?? [],
                syllabus: sylMatch?.map ?? null,
                difficulty: parsed.data.difficulty,
                count: batchCount,
                simulateFailure,
              });
              for (const q of newQs) {
                if (!existingQIds.has(q.id)) {
                  db.questions.push(q);
                  existingQIds.add(q.id);
                  generatedCount += 1;
                  remaining -= 1;
                }
              }
            }
            saveDb(db);
          }
        }
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'AI question generation is currently unavailable. Please retry.';
        // If we had zero questions to begin with, return honest error with retry
        if (scopeRes.questions.length === 0) {
          res.status(503).json({
            error: errMsg,
            retryable: true,
            questions: [],
            availableCount: 0,
          });
          return;
        }
        warning = `Loaded ${scopeRes.questions.length} existing question${scopeRes.questions.length === 1 ? '' : 's'}. Could not generate ${missingCount} additional question${missingCount === 1 ? '' : 's'}: ${errMsg}`;
      }

      // Re-run shared scoped query so dropdown counts and test selection are strictly unified
      scopeRes = getStrictlyScopedQuestions({
        db,
        student,
        subject: parsed.data.subject,
        topicId: parsed.data.topicId || null,
        difficulty: parsed.data.difficulty,
      });
    }

    const pool = scopeRes.questions;
    const selected = pool.slice(0, parsed.data.questionCount).map((q) => ({
      id: q.id,
      subject: q.subject,
      topicId: q.topicId,
      topicName: q.topicName,
      difficulty: q.difficulty,
      type: q.type,
      prompt: q.prompt,
      options: q.options.map((o) => ({ id: o.id, label: o.label })),
      hint: q.hint,
      conceptTag: q.conceptTag,
      syllabusReference: q.syllabusReference ?? null,
      pageRef: q.pageRef ?? null,
    }));

    const message =
      selected.length === 0
        ? parsed.data.topicId
          ? 'No questions available for the selected topic and difficulty yet.'
          : parsed.data.subject !== 'All Subjects'
          ? `No questions available for ${parsed.data.subject} yet.`
          : 'No questions available for this student profile yet.'
        : null;

    res.json({
      questions: selected,
      availableCount: pool.length,
      generatedCount,
      warning,
      message,
    });
  });

  app.post('/api/smart-tests/generate', async (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      subject: z.string().min(1),
      topicId: z.string().min(1),
      difficulty: z.enum(['mixed', 'foundation', 'core', 'stretch']).optional().default('mixed'),
      count: z.number().int().min(1).max(8).optional().default(4),
      simulateFailure: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid generation payload' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const { subject, topicId, difficulty, count } = parsed.data;
    const simulateFailure =
      parsed.data.simulateFailure || req.headers['x-simulate-ai-error'] === '1';

    const resolvedTopics = resolveTopicsForSubject(db, student, subject);
    const foundTopic = resolvedTopics.find((t) => t.id === topicId);
    const sylMatch = findSyllabusNodeByAnyId(db, topicId, student.id);
    if (!foundTopic && !sylMatch) {
      res.status(400).json({ error: 'Selected topic does not belong to this student syllabus or subject.' });
      return;
    }

    const canonicalTopicId = sylMatch ? sylMatch.node.mappedTopicId || sylMatch.node.id : foundTopic!.id;
    const topicName = foundTopic?.name ?? sylMatch?.node.topicTitle ?? 'Syllabus Topic';
    const unit = foundTopic?.unit ?? sylMatch?.node.unit ?? null;
    if (sylMatch) {
      ensureTopicRecordForSyllabusNode(db, student, sylMatch.map, sylMatch.node);
    }

    let newQuestions: import('./src/types/escore.ts').Question[] = [];
    try {
      newQuestions = await generateQuestionsWithAI({
        db,
        student,
        subject: foundTopic?.subject ?? sylMatch?.map.subject ?? subject,
        topicId: canonicalTopicId,
        topicName,
        unit,
        subtopics: sylMatch?.node.subtopics ?? [],
        syllabus: sylMatch?.map ?? null,
        difficulty,
        count,
        simulateFailure,
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Unable to generate questions right now.',
        retryable: true,
      });
      return;
    }

    const existingQIds = new Set(db.questions.map((q) => q.id));
    let added = 0;
    for (const q of newQuestions) {
      if (!existingQIds.has(q.id)) {
        db.questions.push(q);
        existingQIds.add(q.id);
        added += 1;
      }
    }
    saveDb(db);

    const refreshed = getStrictlyScopedQuestions({
      db,
      student,
      subject,
      topicId: canonicalTopicId,
      difficulty,
    });

    res.status(201).json({
      ok: true,
      addedCount: added,
      availableCount: refreshed.questions.length,
      questions: refreshed.questions.map((q) => ({
        id: q.id,
        subject: q.subject,
        topicId: q.topicId,
        topicName: q.topicName,
        difficulty: q.difficulty,
        type: q.type,
        prompt: q.prompt,
        options: q.options.map((o) => ({ id: o.id, label: o.label })),
        hint: q.hint,
        conceptTag: q.conceptTag,
      })),
    });
  });

  app.post('/api/smart-tests/submit', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      title: z.string().trim().min(1).max(120),
      testType: z.enum(['diagnostic', 'topic', 'chapter', 'daily_challenge', 'weekly', 'prerequisite', 'mastery', 'custom']),
      subject: z.string().trim().min(1).max(80),
      topicId: z.string().nullable().optional().default(null),
      difficulty: z.enum(['mixed', 'foundation', 'core', 'stretch']).optional().default('mixed'),
      answers: z.array(
        z.object({
          questionId: z.string().min(1),
          selectedAnswer: z.string(),
        }),
      ).min(1),
      timeTakenSec: z.number().min(0).max(10800).optional().default(60),
      timedLimitSec: z.number().nullable().optional().default(null),
      autoSubmitted: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test submission', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const assessmentId = makeId('asmt');
    const isAllSubjects = parsed.data.subject.trim().toLowerCase() === 'all subjects';
    let expectedAliases: Set<string> | null = null;
    const allowedMapSubjects = new Set<string>();
    if (!isAllSubjects) {
      for (const cmap of (db.confirmedSyllabuses ?? []).filter(
        (m) => m.studentId === student.id && subjectsMatch(m.subject, parsed.data.subject),
      )) {
        for (const node of cmap.topics) {
          if (node.mappedTopicId) {
            const mt = db.topics.find((t) => t.id === node.mappedTopicId);
            if (mt) allowedMapSubjects.add(mt.subject);
          }
        }
      }
    }
    if (parsed.data.topicId) {
      const sylMatch = findSyllabusNodeByAnyId(db, parsed.data.topicId, student.id);
      const targetTopic = db.topics.find((t) => t.id === parsed.data.topicId);
      const matchesMapSubject = Boolean(sylMatch && subjectsMatch(sylMatch.map.subject, parsed.data.subject));
      if (targetTopic && !isAllSubjects && !subjectsMatch(targetTopic.subject, parsed.data.subject) && !matchesMapSubject) {
        res.status(400).json({ error: `Topic "${targetTopic.name}" does not belong to ${parsed.data.subject}.` });
        return;
      }
      if (sylMatch) {
        expectedAliases = new Set([
          sylMatch.node.mappedTopicId || sylMatch.node.id,
          sylMatch.node.id,
          `syllabus:${sylMatch.map.id}:${sylMatch.node.id}`,
        ]);
      } else {
        expectedAliases = new Set([parsed.data.topicId]);
      }
    }

    let correctCount = 0;
    let unansweredCount = 0;
    let firstValidSubject: string | null = null;
    const topicAgg = new Map<string, { topicId: string; topicName: string; subject: string; correct: number; incorrect: number; total: number }>();
    const detailedReview: Array<{
      questionId: string;
      prompt: string;
      subject: string;
      topicId: string;
      topicName: string;
      selectedAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      isUnanswered: boolean;
      explanation: string;
      misconceptionName: string | null;
      whySelectedWrong: string | null;
      conceptTag: string;
      syllabusReference: string | null;
    }> = [];

    for (const ans of parsed.data.answers) {
      const q = db.questions.find((item) => item.id === ans.questionId);
      if (!q) continue;
      const matchesSubj =
        isAllSubjects ||
        subjectsMatch(q.subject, parsed.data.subject) ||
        Array.from(allowedMapSubjects).some((s) => subjectsMatch(q.subject, s));
      if (!matchesSubj) continue;
      if (expectedAliases && !expectedAliases.has(q.topicId)) continue;
      if (!firstValidSubject) firstValidSubject = q.subject;
      const cleanSel = ans.selectedAnswer.trim();
      const isUnanswered = cleanSel.length === 0;
      if (isUnanswered) unansweredCount += 1;

      const cleanCorr = q.correctAnswer.trim();
      const isNumeric = !Number.isNaN(Number(cleanSel)) && !Number.isNaN(Number(cleanCorr)) && cleanSel !== '';
      const isCorrect = isNumeric
        ? Math.abs(Number(cleanSel) - Number(cleanCorr)) <= 0.01
        : cleanSel.toLowerCase() === cleanCorr.toLowerCase();

      if (isCorrect) correctCount += 1;

      const tEntry = topicAgg.get(q.topicId) ?? {
        topicId: q.topicId,
        topicName: q.topicName,
        subject: q.subject,
        correct: 0,
        incorrect: 0,
        total: 0,
      };
      tEntry.total += 1;
      if (isCorrect) tEntry.correct += 1;
      else tEntry.incorrect += 1;
      topicAgg.set(q.topicId, tEntry);

      const chosenOpt = q.options.find((o) => o.id.toLowerCase() === cleanSel.toLowerCase());
      const correctOpt = q.options.find((o) => o.id.toLowerCase() === cleanCorr.toLowerCase());
      const thetaBefore = student.theta;
      const predictedProb = Number((1 / (1 + Math.exp(-q.discriminationA * (thetaBefore - q.difficultyB)))).toFixed(3));
      const thetaAfter = updateStudentAbility(thetaBefore, q.difficultyB, q.discriminationA, isCorrect, false);
      student.theta = thetaAfter;

      db.assessmentResponses.push({
        id: makeId('resp'),
        assessmentId,
        studentId: student.id,
        questionId: q.id,
        subject: q.subject,
        topicId: q.topicId,
        topicName: q.topicName,
        difficulty: q.difficulty,
        selectedAnswer: cleanSel || '(unanswered)',
        correctAnswer: q.correctAnswer,
        isCorrect,
        hintUsed: false,
        predictedProbCorrect: predictedProb,
        informationGainBits: Number((-(predictedProb * Math.log2(Math.max(1e-6, predictedProb)) + (1 - predictedProb) * Math.log2(Math.max(1e-6, 1 - predictedProb)))).toFixed(3)),
        thetaBefore,
        thetaAfter,
        detectedMisconceptionId: !isCorrect && chosenOpt?.misconceptionId ? chosenOpt.misconceptionId : null,
        detectedMisconceptionName: !isCorrect && chosenOpt?.misconceptionName ? chosenOpt.misconceptionName : null,
        detectedMisconceptionExplanation: !isCorrect && chosenOpt?.misconceptionExplanation ? chosenOpt.misconceptionExplanation : null,
        responseTimeSec: Math.round(parsed.data.timeTakenSec / Math.max(1, parsed.data.answers.length)),
        answeredAt: new Date().toISOString(),
      });

      const existingMk = db.mistakeNotebook.find(
        (m) => m.studentId === student.id && m.questionId === q.id && !m.resolved,
      );
      if (!isCorrect) {
        if (!existingMk) {
          db.mistakeNotebook.push({
            id: makeId('mk'),
            studentId: student.id,
            questionId: q.id,
            subject: q.subject,
            topicId: q.topicId,
            topicName: q.topicName,
            prompt: q.prompt,
            selectedAnswerLabel: chosenOpt?.label ?? (cleanSel || 'Unanswered'),
            correctAnswerLabel: correctOpt?.label ?? q.correctAnswer,
            explanation: q.explanation,
            misconceptionName: chosenOpt?.misconceptionName ?? null,
            misconceptionExplanation: chosenOpt?.misconceptionExplanation ?? null,
            resolved: false,
            attemptsSinceWrong: 0,
            createdAt: new Date().toISOString(),
            resolvedAt: null,
          });
        } else {
          existingMk.attemptsSinceWrong += 1;
        }
      } else if (existingMk) {
        existingMk.resolved = true;
        existingMk.resolvedAt = new Date().toISOString();
      }

      detailedReview.push({
        questionId: q.id,
        prompt: q.prompt,
        subject: q.subject,
        topicId: q.topicId,
        topicName: q.topicName,
        selectedAnswer: chosenOpt?.label ?? (cleanSel || 'Unanswered'),
        correctAnswer: correctOpt?.label ?? q.correctAnswer,
        isCorrect,
        isUnanswered,
        explanation: q.explanation,
        misconceptionName: !isCorrect ? chosenOpt?.misconceptionName ?? null : null,
        whySelectedWrong: !isCorrect ? chosenOpt?.misconceptionExplanation ?? null : null,
        conceptTag: q.conceptTag,
        syllabusReference: q.syllabusReference ?? null,
      });
    }

    const totalQuestions = detailedReview.length;
    if (totalQuestions === 0) {
      res.status(400).json({ error: 'No submitted answers matched the selected subject and topic.' });
      return;
    }
    const scorePercent = Math.round((correctCount / totalQuestions) * 100);
    const topicBreakdown = Array.from(topicAgg.values())
      .map((t) => ({
        topicId: t.topicId,
        topicName: t.topicName,
        subject: t.subject,
        correct: t.correct,
        incorrect: t.incorrect,
        total: t.total,
        percent: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
      }))
      .sort((a, b) => a.percent - b.percent || b.incorrect - a.incorrect);

    const strongTopics = topicBreakdown.filter((tb) => tb.incorrect === 0 && tb.percent >= 75);
    const weakTopics = topicBreakdown.filter((tb) => tb.incorrect > 0 || tb.percent < 75);
    const highestPriorityWeak = weakTopics[0] ?? topicBreakdown[0] ?? null;
    const firstMissedForTop = highestPriorityWeak
      ? detailedReview.find((d) => !d.isCorrect && d.topicId === highestPriorityWeak.topicId) ?? null
      : null;

    const attempt = {
      id: makeId('st'),
      studentId: student.id,
      title: parsed.data.title,
      testType: parsed.data.testType,
      subject: parsed.data.subject,
      topicId: parsed.data.topicId,
      difficulty: parsed.data.difficulty,
      totalQuestions,
      correctCount,
      scorePercent,
      timeTakenSec: Math.round(parsed.data.timeTakenSec),
      timedLimitSec: parsed.data.timedLimitSec,
      autoSubmitted: parsed.data.autoSubmitted,
      topicBreakdown: topicBreakdown.map((t) => ({
        topicId: t.topicId,
        topicName: t.topicName,
        correct: t.correct,
        total: t.total,
        percent: t.percent,
      })),
      completedAt: new Date().toISOString(),
    };

    db.smartTestAttempts = db.smartTestAttempts ?? [];
    db.smartTestAttempts.unshift(attempt);

    db.academicRecords.push({
      id: makeId('rec'),
      studentId: student.id,
      subject: isAllSubjects ? (firstValidSubject ?? 'General') : parsed.data.subject,
      topicId: parsed.data.topicId,
      topicName: parsed.data.topicId ? (detailedReview[0]?.topicName ?? null) : null,
      examName: parsed.data.title,
      marksObtained: correctCount,
      maxMarks: totalQuestions,
      examDate: new Date().toISOString().slice(0, 10),
      source: 'assessment',
      notes: `Smart Test Centre (${parsed.data.testType}): ${correctCount}/${totalQuestions} (${scorePercent}%).`,
      createdAt: new Date().toISOString(),
    });

    recordStreakActivity(db, student, {
      activityType: 'smart_test',
      refId: attempt.id,
      label: `Completed ${parsed.data.title} (${scorePercent}%)`,
      xpAwarded: 40 + correctCount * 10,
    });

    saveDb(db);
    res.status(201).json({
      attempt,
      detailedReview,
      unansweredCount,
      incorrectCount: totalQuestions - correctCount - unansweredCount,
      strongTopics,
      weakTopics,
      recommendedLessonTarget: highestPriorityWeak
        ? {
            topicId: highestPriorityWeak.topicId,
            topicName: highestPriorityWeak.topicName,
            subject: highestPriorityWeak.subject,
            questionId: firstMissedForTop?.questionId ?? null,
          }
        : null,
    });
  });

  // ---- Mistake Replay Verification ----
  app.post('/api/mistakes/:mistakeId/replay', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      questionId: z.string().min(1),
      selectedAnswer: z.string().trim().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid replay answer' });
      return;
    }
    const db = loadDb();
    const mk = db.mistakeNotebook.find((m) => m.id === req.params.mistakeId);
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    const q = db.questions.find((item) => item.id === parsed.data.questionId);
    if (!mk || !student || !q) {
      res.status(404).json({ error: 'Mistake replay item not found' });
      return;
    }

    const cleanSel = parsed.data.selectedAnswer.trim();
    const cleanCorr = q.correctAnswer.trim();
    const isNumeric = !Number.isNaN(Number(cleanSel)) && !Number.isNaN(Number(cleanCorr));
    const isCorrect = isNumeric
      ? Math.abs(Number(cleanSel) - Number(cleanCorr)) <= 0.01
      : cleanSel.toLowerCase() === cleanCorr.toLowerCase();

    const thetaBefore = student.theta;
    const thetaAfter = updateStudentAbility(thetaBefore, q.difficultyB, q.discriminationA, isCorrect, false);
    student.theta = thetaAfter;
    mk.attemptsSinceWrong += 1;

    db.assessmentResponses.push({
      id: makeId('resp'),
      assessmentId: `replay-${mk.id}`,
      studentId: student.id,
      questionId: q.id,
      subject: q.subject,
      topicId: q.topicId,
      topicName: q.topicName,
      difficulty: q.difficulty,
      selectedAnswer: cleanSel,
      correctAnswer: q.correctAnswer,
      isCorrect,
      hintUsed: false,
      predictedProbCorrect: 0.55,
      informationGainBits: 0.99,
      thetaBefore,
      thetaAfter,
      detectedMisconceptionId: null,
      detectedMisconceptionName: null,
      detectedMisconceptionExplanation: null,
      responseTimeSec: 20,
      answeredAt: new Date().toISOString(),
    });

    if (isCorrect) {
      mk.resolved = true;
      mk.resolvedAt = new Date().toISOString();
      recordStreakActivity(db, student, {
        activityType: 'mistake_replay',
        refId: mk.id,
        label: `Resolved mistake: ${mk.topicName}`,
        xpAwarded: 50,
      });
    }

    saveDb(db);
    res.json({ isCorrect, explanation: q.explanation, resolved: mk.resolved });
  });

  // ---- Student-Led Syllabus & Readiness Map ----
  app.post('/api/syllabus-map/parse', (req, res) => {
    const schema = z.object({
      rawText: z.string().trim().min(1).max(30000),
      subject: z.string().trim().min(1).max(100),
      examDate: z.string().trim().nullable().optional().default(null),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide syllabus text to organize.' });
      return;
    }
    const db = loadDb();
    const result = parseFlexibleSyllabus(parsed.data.rawText, parsed.data.subject, db.topics, parsed.data.examDate);
    res.json(result);
  });

  app.post('/api/syllabus-map/confirm', (req, res) => {
    const topicNodeSchema = z.object({
      id: z.string().min(1),
      unit: z.string().trim().max(80).default('Unit 1'),
      chapterTitle: z.string().trim().max(180).default(''),
      topicTitle: z.string().trim().min(1).max(180),
      subtopics: z.array(z.string().trim().max(120)).optional().default([]),
      order: z.number().int().min(1).optional().default(1),
      examDate: z.string().trim().nullable().optional().default(null),
      flaggedForReview: z.boolean().optional().default(false),
      reviewReason: z.string().nullable().optional().default(null),
      mappedTopicId: z.string().nullable().optional().default(null),
      pageRef: z.number().int().positive().nullable().optional().default(null),
      hasContent: z.boolean().optional().default(false),
      completed: z.boolean().optional().default(false),
    });
    const linkSchema = z.object({
      id: z.string().min(1),
      fromId: z.string().min(1),
      toId: z.string().min(1),
      fromLabel: z.string().trim().min(1).max(140),
      toLabel: z.string().trim().min(1).max(140),
      isExternalSupporting: z.boolean().optional().default(false),
      status: z.enum(['suggested', 'confirmed', 'rejected']).optional().default('suggested'),
      reason: z.string().max(400).optional().default(''),
    });
    const schema = z.object({
      studentId: z.string().min(1),
      subject: z.string().trim().min(1).max(100),
      title: z.string().trim().min(1).max(140),
      sourceType: z.enum(['text', 'image', 'pdf', 'docx', 'manual']),
      originalFileName: z.string().nullable().optional().default(null),
      originalMimeType: z.string().nullable().optional().default(null),
      originalRawText: z.string().max(40000).optional().default(''),
      extractionStatus: z.enum(['extracted', 'partial_ocr', 'failed_manual_fallback']).optional().default('extracted'),
      extractionNotes: z.string().max(500).optional().default(''),
      examDate: z.string().trim().nullable().optional().default(null),
      topics: z.array(topicNodeSchema).min(1),
      prerequisiteLinks: z.array(linkSchema).optional().default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid confirmed syllabus payload', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    db.syllabusUploads = db.syllabusUploads ?? [];
    db.confirmedSyllabuses = db.confirmedSyllabuses ?? [];

    const uploadId = makeId('supl');
    const upload = {
      id: uploadId,
      studentId: student.id,
      subject: parsed.data.subject,
      title: parsed.data.title,
      sourceType: parsed.data.sourceType,
      originalFileName: parsed.data.originalFileName,
      originalMimeType: parsed.data.originalMimeType,
      originalRawText: parsed.data.originalRawText,
      extractionStatus: parsed.data.extractionStatus,
      extractionNotes: parsed.data.extractionNotes,
      examDate: parsed.data.examDate,
      createdAt: new Date().toISOString(),
    };
    db.syllabusUploads.unshift(upload);

    // Save confirmed version separately. Ensure every topic starts cleanly with student-controlled order.
    const confirmedMap = {
      id: makeId('cmap'),
      studentId: student.id,
      uploadId,
      subject: parsed.data.subject,
      title: parsed.data.title,
      examDate: parsed.data.examDate,
      originalLanguageText: parsed.data.originalRawText,
      topics: parsed.data.topics.map((tp, idx) => {
        const mapped = tp.mappedTopicId
          ? db.topics.find((t) => t.id === tp.mappedTopicId)
          : mapChapterTitleToTopic(tp.topicTitle, parsed.data.subject, db.topics);
        return {
          ...tp,
          order: idx + 1,
          chapterTitle: tp.chapterTitle || tp.topicTitle,
          flaggedForReview: false,
          reviewReason: null,
          mappedTopicId: mapped ? mapped.id : null,
          hasContent: Boolean(mapped?.hasLessonContent),
        };
      }),
      prerequisiteLinks: parsed.data.prerequisiteLinks.filter((l) => l.status !== 'rejected'),
      confirmedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.confirmedSyllabuses.unshift(confirmedMap);

    if (!student.subjects.some((s) => s.toLowerCase() === parsed.data.subject.toLowerCase())) {
      student.subjects.push(parsed.data.subject);
    }

    // Register canonical Topic records for every confirmed syllabus topic (without generating generic placeholders)
    for (const tp of confirmedMap.topics) {
      ensureTopicRecordForSyllabusNode(db, student, confirmedMap, tp);
    }
    repairQuestionBank(db);

    invalidateStudentMissions(db, student.id, 'Syllabus updated — previous mission archived.');
    saveDb(db);
    res.status(201).json({ upload, confirmedMap });
  });

  app.patch('/api/syllabus-map/:mapId/topics', (req, res) => {
    const db = loadDb();
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.mapId);
    if (!map) {
      res.status(404).json({ error: 'Confirmed syllabus map not found' });
      return;
    }
    if (Array.isArray(req.body?.topics)) {
      map.topics = req.body.topics.map((tp: Record<string, unknown>, idx: number) => ({
        id: typeof tp.id === 'string' && tp.id ? tp.id : makeId('sn'),
        unit: typeof tp.unit === 'string' ? tp.unit : 'Unit',
        chapterTitle: typeof tp.chapterTitle === 'string' ? tp.chapterTitle : String(tp.topicTitle ?? ''),
        topicTitle: typeof tp.topicTitle === 'string' ? tp.topicTitle : 'Untitled topic',
        subtopics: Array.isArray(tp.subtopics) ? tp.subtopics.map(String) : [],
        order: idx + 1,
        examDate: typeof tp.examDate === 'string' ? tp.examDate : null,
        flaggedForReview: false,
        reviewReason: null,
        mappedTopicId: typeof tp.mappedTopicId === 'string' ? tp.mappedTopicId : null,
        pageRef: typeof tp.pageRef === 'number' && tp.pageRef > 0 ? tp.pageRef : null,
        hasContent: Boolean(tp.hasContent),
        completed: Boolean(tp.completed),
      }));
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      map.title = req.body.title.trim();
    }
    if (req.body?.examDate !== undefined) {
      map.examDate = typeof req.body.examDate === 'string' && req.body.examDate ? req.body.examDate : null;
    }
    map.updatedAt = new Date().toISOString();
    const mapStudent = db.students.find((s) => s.id === map.studentId);
    if (mapStudent) {
      for (const tp of map.topics) {
        ensureTopicRecordForSyllabusNode(db, mapStudent, map, tp);
      }
      repairQuestionBank(db);
    }
    invalidateStudentMissions(db, map.studentId, 'Syllabus topics edited — previous mission archived.');
    saveDb(db);
    res.json({ confirmedMap: map });
  });

  app.patch('/api/syllabus-map/:mapId/links', (req, res) => {
    const db = loadDb();
    const map = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.mapId);
    if (!map) {
      res.status(404).json({ error: 'Confirmed syllabus map not found' });
      return;
    }
    if (Array.isArray(req.body?.prerequisiteLinks)) {
      map.prerequisiteLinks = req.body.prerequisiteLinks.filter(
        (l: { status?: string }) => l.status !== 'rejected',
      );
      map.updatedAt = new Date().toISOString();
      saveDb(db);
    }
    res.json({ confirmedMap: map });
  });

  app.delete('/api/syllabus-map/:mapId', (req, res) => {
    const deleteOriginal = req.query.deleteOriginal === 'true';
    const db = loadDb();
    const target = (db.confirmedSyllabuses ?? []).find((m) => m.id === req.params.mapId);
    if (!target) {
      res.status(404).json({ error: 'Confirmed syllabus map not found' });
      return;
    }
    db.confirmedSyllabuses = (db.confirmedSyllabuses ?? []).filter((m) => m.id !== req.params.mapId);
    if (deleteOriginal && target.uploadId) {
      db.syllabusUploads = (db.syllabusUploads ?? []).filter((u) => u.id !== target.uploadId);
    }
    invalidateStudentMissions(db, target.studentId, 'Syllabus removed — previous mission archived.');
    saveDb(db);
    res.json({ ok: true });
  });

  app.delete('/api/syllabus-uploads/:uploadId', (req, res) => {
    const db = loadDb();
    db.syllabusUploads = (db.syllabusUploads ?? []).filter((u) => u.id !== req.params.uploadId);
    saveDb(db);
    res.json({ ok: true });
  });

  // ---- Student-Led Learning Goals, Problems & Mission Controls ----
  app.post('/api/goals', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      mapId: z.string().nullable().optional().default(null),
      nodeId: z.string().nullable().optional().default(null),
      topicTitle: z.string().trim().min(1).max(160),
      subject: z.string().trim().min(1).max(80),
      mappedTopicId: z.string().nullable().optional().default(null),
      mode: z.enum(['fix_difficulty', 'learn_ahead', 'exam_prep']).optional().default('fix_difficulty'),
      description: z.string().trim().max(600).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid learning goal details', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.studentGoals = db.studentGoals ?? [];
    const mapped = parsed.data.mappedTopicId
      ? db.topics.find((t) => t.id === parsed.data.mappedTopicId)
      : mapChapterTitleToTopic(parsed.data.topicTitle, parsed.data.subject, db.topics);
    const goal = {
      id: makeId('goal'),
      studentId: student.id,
      mapId: parsed.data.mapId,
      nodeId: parsed.data.nodeId,
      topicTitle: parsed.data.topicTitle,
      subject: parsed.data.subject,
      mappedTopicId: mapped ? mapped.id : null,
      mode: parsed.data.mode,
      description: parsed.data.description,
      status: 'active' as const,
      createdAt: new Date().toISOString(),
    };
    db.studentGoals.unshift(goal);
    saveDb(db);
    res.status(201).json({ goal });
  });

  app.patch('/api/goals/:goalId', (req, res) => {
    const db = loadDb();
    const goal = (db.studentGoals ?? []).find((g) => g.id === req.params.goalId);
    if (!goal) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'achieved' || req.body?.status === 'archived') {
      goal.status = req.body.status;
    }
    if (typeof req.body?.description === 'string') {
      goal.description = req.body.description.trim();
    }
    saveDb(db);
    res.json({ goal });
  });

  app.delete('/api/goals/:goalId', (req, res) => {
    const db = loadDb();
    db.studentGoals = (db.studentGoals ?? []).filter((g) => g.id !== req.params.goalId);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/problems', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      mapId: z.string().nullable().optional().default(null),
      nodeId: z.string().nullable().optional().default(null),
      topicTitle: z.string().trim().min(1).max(160),
      subject: z.string().trim().min(1).max(80),
      mappedTopicId: z.string().nullable().optional().default(null),
      requestType: z
        .enum(['difficulty', 'learn_ahead', 'exam_paper', 'report_card', 'handwritten_question', 'assignment'])
        .optional()
        .default('difficulty'),
      description: z.string().trim().min(1).max(2000),
      documentName: z.string().nullable().optional().default(null),
      extractedText: z.string().max(20000).optional().default(''),
      createGoal: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please describe your difficulty and select a topic.', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.reportedProblems = db.reportedProblems ?? [];
    const mapped = parsed.data.mappedTopicId
      ? db.topics.find((t) => t.id === parsed.data.mappedTopicId)
      : mapChapterTitleToTopic(parsed.data.topicTitle, parsed.data.subject, db.topics);

    const problem = {
      id: makeId('prob'),
      studentId: student.id,
      mapId: parsed.data.mapId,
      nodeId: parsed.data.nodeId,
      topicTitle: parsed.data.topicTitle,
      subject: parsed.data.subject,
      mappedTopicId: mapped ? mapped.id : null,
      requestType: parsed.data.requestType,
      description: parsed.data.description,
      documentName: parsed.data.documentName,
      extractedText: parsed.data.extractedText,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.reportedProblems.unshift(problem);

    let goal = null;
    if (parsed.data.createGoal) {
      db.studentGoals = db.studentGoals ?? [];
      goal = {
        id: makeId('goal'),
        studentId: student.id,
        mapId: parsed.data.mapId,
        nodeId: parsed.data.nodeId,
        topicTitle: parsed.data.topicTitle,
        subject: parsed.data.subject,
        mappedTopicId: mapped ? mapped.id : null,
        mode: (parsed.data.requestType === 'learn_ahead' ? 'learn_ahead' : 'fix_difficulty') as 'learn_ahead' | 'fix_difficulty',
        description: parsed.data.description,
        status: 'active' as const,
        createdAt: new Date().toISOString(),
      };
      db.studentGoals.unshift(goal);
    }

    saveDb(db);
    res.status(201).json({ problem, goal });
  });

  app.delete('/api/problems/:problemId', (req, res) => {
    const db = loadDb();
    db.reportedProblems = (db.reportedProblems ?? []).filter((p) => p.id !== req.params.problemId);
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/mission/override', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      status: z.enum(['active', 'accepted', 'postponed', 'skipped']),
      customTitle: z.string().trim().max(140).nullable().optional().default(null),
      customNote: z.string().trim().max(400).nullable().optional().default(null),
      postponedUntil: z.string().trim().max(30).nullable().optional().default(null),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mission update', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.missionOverrides = db.missionOverrides ?? [];
    const existing = db.missionOverrides.find((o) => o.studentId === student.id);
    const updated = {
      studentId: student.id,
      date: new Date().toISOString().slice(0, 10),
      status: parsed.data.status,
      customTitle: parsed.data.customTitle,
      customNote: parsed.data.customNote,
      postponedUntil: parsed.data.postponedUntil,
      archivedReason: null,
      updatedAt: new Date().toISOString(),
    };
    if (existing) {
      Object.assign(existing, updated);
    } else {
      db.missionOverrides.push(updated);
    }
    saveDb(db);
    res.json({ override: updated });
  });

  // ---- Interactive Visual Topic Explorer ----
  app.post('/api/topic-explorer/visual', async (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      mapId: z.string().min(1),
      nodeId: z.string().min(1),
      topicTitle: z.string().trim().min(1).max(200),
      subject: z.string().trim().min(1).max(120),
      unit: z.string().trim().max(120).optional().default(''),
      subtopics: z.array(z.string().trim().max(140)).optional().default([]),
      language: z.enum(['en', 'te', 'hi']).optional().default('en'),
      forceRefresh: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid topic explorer request', issues: parsed.error.issues });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    const cacheKey = normalizeCacheKey(
      student.educationLevel,
      parsed.data.subject,
      parsed.data.topicTitle,
      parsed.data.language,
    );
    db.topicExplorerCache = db.topicExplorerCache ?? {};
    const existing = db.topicExplorerCache[cacheKey];
    if (existing && !parsed.data.forceRefresh) {
      res.json({ visual: existing, cached: true });
      return;
    }
    try {
      const visual = await generateOrFetchTopicVisual({
        topicTitle: parsed.data.topicTitle,
        subject: parsed.data.subject,
        unit: parsed.data.unit,
        subtopics: parsed.data.subtopics,
        language: parsed.data.language,
        educationLevel: student.educationLevel,
        cacheKey,
      });
      db.topicExplorerCache[cacheKey] = visual;
      saveDb(db);
      res.json({ visual, cached: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate topic visual.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/topic-explorer/bookmark', (req, res) => {
    const schema = z.object({
      studentId: z.string().min(1),
      nodeId: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bookmark request' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.id === parsed.data.studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.topicBookmarks = db.topicBookmarks ?? {};
    const current = db.topicBookmarks[student.id] ?? [];
    const exists = current.includes(parsed.data.nodeId);
    const next = exists ? current.filter((id) => id !== parsed.data.nodeId) : [...current, parsed.data.nodeId];
    db.topicBookmarks[student.id] = next;
    saveDb(db);
    res.json({ bookmarkedTopicNodeIds: next, bookmarked: !exists });
  });

  app.post('/api/reset-demo', (_req, res) => {
    const seed = resetDbToSeed();
    res.json({ ok: true, students: seed.students });
  });

  // Serve generated images safely even in production
  const srcAssets = path.resolve(process.cwd(), 'src/assets');
  if (fs.existsSync(srcAssets)) {
    app.use('/src/assets', express.static(srcAssets));
  }

  // Mount Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Escore server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Escore server:', err);
  process.exit(1);
});
