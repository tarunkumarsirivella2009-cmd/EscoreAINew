import type {
  AcademicLevelGroup,
  AcademicRecord,
  AdaptiveDisplayDifficulty,
  AdaptiveQuizCatalogPayload,
  AdaptiveQuizPublicQuestion,
  AdaptiveQuizResults,
  AdaptiveQuizResultsSummary,
  AdaptiveQuizSession,
  AdaptiveQuizSessionItem,
  AdaptiveQuizSessionSummary,
  Assessment,
  CustomSyllabusSubjectView,
  CustomSyllabusUnitDraft,
  DashboardPayload,
  DifficultyLevel,
  DocumentCategory,
  EducationLevel,
  MentorMessage,
  MentorMode,
  MistakeEntry,
  MultiSubjectSyllabusDraft,
  NextQuestionSelection,
  QuestionGenerationJob,
  QuizType,
  RevisionItem,
  Student,
  Syllabus,
  SyllabusChapter,
  SyllabusSourceType,
  Topic,
} from '../types/escore.ts';

export class ApiError extends Error {
  status: number;
  retryable?: boolean;
  orphanedTopic?: boolean;
  canReturnToSyllabus?: boolean;
  aiUnavailable?: boolean;
  constructor(
    message: string,
    status: number,
    meta?: {
      retryable?: boolean;
      orphanedTopic?: boolean;
      canReturnToSyllabus?: boolean;
      aiUnavailable?: boolean;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = meta?.retryable;
    this.orphanedTopic = meta?.orphanedTopic;
    this.canReturnToSyllabus = meta?.canReturnToSyllabus;
    this.aiUnavailable = meta?.aiUnavailable;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, {
      retryable: Boolean(data.retryable),
      orphanedTopic: Boolean(data.orphanedTopic),
      canReturnToSyllabus: Boolean(data.canReturnToSyllabus),
      aiUnavailable: Boolean(data.aiUnavailable),
    });
  }
  return data as T;
}

export const api = {
  getStudents: () => request<{ students: Student[] }>('/api/students'),
  createStudent: (body: {
    name: string;
    educationLevel: EducationLevel;
    boardOrUniversity?: string;
    streamOrBranch?: string;
    semesterOrYear?: string;
    subjects: string[];
    preferredLanguage?: string;
    learningStyle?: string;
    academicGoals?: string;
    dailyStudyMinutes?: number;
    upcomingExamDate?: string | null;
    upcomingExamName?: string;
  }) => request<{ student: Student }>('/api/students', { method: 'POST', body: JSON.stringify(body) }),
  updateStudent: (studentId: string, body: Partial<Student>) =>
    request<{ student: Student }>(`/api/students/${studentId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteStudent: (studentId: string) =>
    request<{ ok: boolean }>(`/api/students/${studentId}`, { method: 'DELETE' }),
  getDashboard: (studentId: string) => request<DashboardPayload>(`/api/dashboard/${studentId}`),
  getLesson: (topicId: string, opts?: { studentId?: string; questionId?: string | null }) => {
    const qs = new URLSearchParams();
    if (opts?.studentId) qs.set('studentId', opts.studentId);
    if (opts?.questionId) qs.set('questionId', opts.questionId);
    const query = qs.toString();
    return request<{
      topic: Topic;
      prerequisites: Topic[];
      practiceCount: number;
      recommendationContext?: {
        missedPrompt: string;
        selectedAnswerLabel: string | null;
        correctAnswerLabel: string | null;
      } | null;
    }>(`/api/lessons/${encodeURIComponent(topicId)}${query ? `?${query}` : ''}`);
  },
  completeLesson: (topicId: string, studentId: string) =>
    request<{ completedLessons: string[] }>(`/api/lessons/${topicId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }),
  addAcademicRecord: (body: {
    studentId: string;
    subject: string;
    topicId?: string | null;
    topicName?: string | null;
    examName: string;
    marksObtained: number;
    maxMarks: number;
    examDate: string;
    source?: 'manual' | 'ocr_entry' | 'assessment';
    notes?: string;
  }) => request<{ record: AcademicRecord }>('/api/academics', { method: 'POST', body: JSON.stringify(body) }),
  deleteAcademicRecord: (recordId: string, studentId: string) =>
    request<{ ok: boolean }>(`/api/academics/${recordId}?studentId=${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    }),
  startAssessment: (body: {
    studentId: string;
    subject: string;
    topicId?: string | null;
    mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice';
    totalQuestions: number;
  }) =>
    request<{ assessment: Assessment; nextQuestion: NextQuestionSelection; warning?: string | null }>('/api/assessments/start', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  submitAnswer: (
    assessmentId: string,
    body: {
      studentId: string;
      questionId: string;
      selectedAnswer: string;
      hintUsed: boolean;
      responseTimeSec: number;
    },
  ) =>
    request<{
      result: {
        isCorrect: boolean;
        correctAnswerLabel: string;
        explanation: string;
        misconceptionName: string | null;
        misconceptionExplanation: string | null;
        predictedProbCorrect: number;
        informationGainBits: number;
        thetaBefore: number;
        thetaAfter: number;
        nextDifficulty: string;
      };
      assessment: Assessment;
      finished: boolean;
      nextQuestion: NextQuestionSelection | null;
    }>(`/api/assessments/${assessmentId}/answer`, { method: 'POST', body: JSON.stringify(body) }),
  parseSyllabus: (rawText: string, subject: string) =>
    request<{ chapters: SyllabusChapter[] }>('/api/learn-ahead/parse', {
      method: 'POST',
      body: JSON.stringify({ rawText, subject }),
    }),
  saveSyllabus: (body: {
    studentId: string;
    subject: string;
    title: string;
    rawText: string;
    saveImageReference: boolean;
    savedImageName: string | null;
    chapters: Array<{ id?: string; unit: string; title: string; completed?: boolean }>;
  }) => request<{ syllabus: Syllabus }>('/api/learn-ahead', { method: 'POST', body: JSON.stringify(body) }),
  toggleChapter: (
    syllabusId: string,
    chapterId: string,
    payload: { completed?: boolean; status?: 'upcoming' | 'in_progress' | 'completed'; needsRevision?: boolean },
  ) =>
    request<{ syllabus: Syllabus }>(`/api/learn-ahead/${syllabusId}/chapter/${chapterId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  addChapter: (syllabusId: string, unit: string, title: string) =>
    request<{ syllabus: Syllabus }>(`/api/learn-ahead/${syllabusId}/chapter`, {
      method: 'POST',
      body: JSON.stringify({ unit, title }),
    }),
  deleteSyllabus: (syllabusId: string) =>
    request<{ ok: boolean }>(`/api/learn-ahead/${syllabusId}`, { method: 'DELETE' }),
  addDocument: (body: {
    studentId: string;
    title: string;
    category: DocumentCategory;
    subject: string;
    fileName: string;
    mimeType: string;
    extractedText: string;
    verified: boolean;
    notes?: string;
  }) => request<{ document: unknown }>('/api/documents', { method: 'POST', body: JSON.stringify(body) }),
  deleteDocument: (docId: string, studentId: string) =>
    request<{ ok: boolean }>(`/api/documents/${docId}?studentId=${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    }),
  sendMentorMessage: (body: {
    studentId: string;
    mode: MentorMode;
    prompt: string;
    topicId?: string | null;
    useOfflineFallback?: boolean;
  }) =>
    request<{ userMessage: MentorMessage; assistantMessage: MentorMessage }>('/api/mentor/chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  flagMentorMessage: (messageId: string, flagged: boolean) =>
    request<{ ok: boolean }>(`/api/mentor/${messageId}/flag`, {
      method: 'PATCH',
      body: JSON.stringify({ flagged }),
    }),
  clearMentorChat: (studentId: string) =>
    request<{ ok: boolean }>(`/api/mentor/${studentId}`, { method: 'DELETE' }),
  toggleStudyItem: (studentId: string, itemId: string) =>
    request<{ completedStudyItems: string[] }>('/api/study-plan/toggle', {
      method: 'POST',
      body: JSON.stringify({ studentId, itemId }),
    }),
  toggleRevision: (revisionId: string, completed: boolean) =>
    request<{ revision: RevisionItem }>(`/api/revisions/${revisionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    }),
  toggleMistake: (mistakeId: string, resolved: boolean) =>
    request<{ mistake: MistakeEntry }>(`/api/mistakes/${mistakeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ resolved }),
    }),
  submitLab: (body: {
    studentId: string;
    labId:
      | 'math-slope-diff'
      | 'math-area-curve'
      | 'math-functions'
      | 'math-probability'
      | 'physics-ohms-law'
      | 'physics-circuits'
      | 'physics-projectile'
      | 'prog-loop-array';
    labTitle: string;
    topicId: string;
    parameters: Record<string, number | string>;
    predictedValue: number | null;
    masteryCheckPassed: boolean;
  }) =>
    request<{
      attempt: import('../types/escore.ts').LabAttempt;
      evaluation: {
        labId: string;
        category: string;
        actualValue: number;
        actualUnit: string;
        actualLabel: string;
        secondaryValues: Record<string, number | string>;
        predictionErrorPercent: number | null;
        predictionAccuracyLabel: 'Spot on' | 'Close estimate' | 'Needs review' | 'No prediction';
        comparisonExplanation: string;
      };
      streakRecorded: boolean;
    }>('/api/labs/submit', { method: 'POST', body: JSON.stringify(body) }),
  getSmartTestOptions: (studentId: string, subject?: string) => {
    const qs = new URLSearchParams({ studentId });
    if (subject) qs.set('subject', subject);
    return request<import('../types/escore.ts').SmartTestOptionsPayload>(`/api/smart-tests/options?${qs.toString()}`);
  },
  generateQuestions: (body: {
    studentId: string;
    subject: string;
    topicId: string;
    difficulty?: 'mixed' | 'foundation' | 'core' | 'stretch';
    count?: number;
  }) =>
    request<{
      ok: boolean;
      addedCount: number;
      availableCount: number;
      questions: Array<{
        id: string;
        subject: string;
        topicId: string;
        topicName: string;
        difficulty: 'foundation' | 'core' | 'stretch';
        type: 'mcq' | 'true_false' | 'short_answer';
        prompt: string;
        options: Array<{ id: string; label: string }>;
        hint: string;
        conceptTag: string;
      }>;
    }>('/api/smart-tests/generate', { method: 'POST', body: JSON.stringify(body) }),
  getSmartTestQuestions: (body: {
    studentId: string;
    subject?: string;
    topicId?: string | null;
    difficulty?: 'mixed' | 'foundation' | 'core' | 'stretch';
    questionCount?: number;
    testType?: import('../types/escore.ts').SmartTestType;
  }) =>
    request<{
      questions: Array<{
        id: string;
        subject: string;
        topicId: string;
        topicName: string;
        difficulty: 'foundation' | 'core' | 'stretch';
        type: 'mcq' | 'true_false' | 'short_answer';
        prompt: string;
        options: Array<{ id: string; label: string }>;
        hint: string;
        conceptTag: string;
        syllabusReference?: string | null;
        pageRef?: number | null;
      }>;
      availableCount: number;
      generatedCount?: number;
      warning?: string | null;
      message: string | null;
    }>('/api/smart-tests/questions', { method: 'POST', body: JSON.stringify(body) }),
  submitSmartTest: (body: {
    studentId: string;
    title: string;
    testType: import('../types/escore.ts').SmartTestType;
    subject: string;
    topicId?: string | null;
    difficulty?: 'mixed' | 'foundation' | 'core' | 'stretch';
    answers: Array<{ questionId: string; selectedAnswer: string }>;
    timeTakenSec?: number;
    timedLimitSec?: number | null;
    autoSubmitted?: boolean;
  }) =>
    request<{
      attempt: import('../types/escore.ts').SmartTestAttempt;
      detailedReview: Array<{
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
        whySelectedWrong?: string | null;
        conceptTag?: string;
        syllabusReference?: string | null;
      }>;
      unansweredCount: number;
      incorrectCount: number;
      strongTopics?: Array<{
        topicId: string;
        topicName: string;
        subject: string;
        correct: number;
        incorrect: number;
        total: number;
        percent: number;
      }>;
      weakTopics: Array<{
        topicId: string;
        topicName: string;
        subject: string;
        correct: number;
        incorrect: number;
        total: number;
        percent: number;
      }>;
      recommendedLessonTarget: {
        topicId: string;
        topicName: string;
        subject: string;
        questionId: string | null;
      } | null;
    }>('/api/smart-tests/submit', { method: 'POST', body: JSON.stringify(body) }),
  replayMistake: (mistakeId: string, body: { studentId: string; questionId: string; selectedAnswer: string }) =>
    request<{ isCorrect: boolean; explanation: string; resolved: boolean }>(`/api/mistakes/${mistakeId}/replay`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  parseSyllabusMap: (body: { rawText: string; subject: string; examDate?: string | null }) =>
    request<{
      topics: import('../types/escore.ts').SyllabusTopicNode[];
      suggestedLinks: import('../types/escore.ts').PrerequisiteLink[];
      duplicateCount: number;
    }>('/api/syllabus-map/parse', { method: 'POST', body: JSON.stringify(body) }),
  confirmSyllabusMap: (body: {
    studentId: string;
    subject: string;
    title: string;
    sourceType: import('../types/escore.ts').SyllabusSourceType;
    originalFileName: string | null;
    originalMimeType: string | null;
    originalRawText: string;
    extractionStatus: 'extracted' | 'partial_ocr' | 'failed_manual_fallback';
    extractionNotes: string;
    examDate: string | null;
    topics: import('../types/escore.ts').SyllabusTopicNode[];
    prerequisiteLinks: import('../types/escore.ts').PrerequisiteLink[];
  }) =>
    request<{
      upload: import('../types/escore.ts').StudentSyllabusUpload;
      confirmedMap: import('../types/escore.ts').ConfirmedSyllabusMap;
    }>('/api/syllabus-map/confirm', { method: 'POST', body: JSON.stringify(body) }),
  updateSyllabusMapTopics: (
    mapId: string,
    body: {
      topics: import('../types/escore.ts').SyllabusTopicNode[];
      title?: string;
      examDate?: string | null;
    },
  ) =>
    request<{ confirmedMap: import('../types/escore.ts').ConfirmedSyllabusMap }>(
      `/api/syllabus-map/${mapId}/topics`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  updateSyllabusMapLinks: (
    mapId: string,
    prerequisiteLinks: import('../types/escore.ts').PrerequisiteLink[],
  ) =>
    request<{ confirmedMap: import('../types/escore.ts').ConfirmedSyllabusMap }>(
      `/api/syllabus-map/${mapId}/links`,
      { method: 'PATCH', body: JSON.stringify({ prerequisiteLinks }) },
    ),
  deleteSyllabusMap: (mapId: string, deleteOriginal = false) =>
    request<{ ok: boolean }>(`/api/syllabus-map/${mapId}?deleteOriginal=${deleteOriginal ? 'true' : 'false'}`, {
      method: 'DELETE',
    }),
  deleteSyllabusUpload: (uploadId: string) =>
    request<{ ok: boolean }>(`/api/syllabus-uploads/${uploadId}`, { method: 'DELETE' }),
  createGoal: (body: {
    studentId: string;
    mapId?: string | null;
    nodeId?: string | null;
    topicTitle: string;
    subject: string;
    mappedTopicId?: string | null;
    mode?: 'fix_difficulty' | 'learn_ahead' | 'exam_prep';
    description?: string;
  }) =>
    request<{ goal: import('../types/escore.ts').StudentGoal }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateGoal: (goalId: string, body: { status?: 'active' | 'achieved' | 'archived'; description?: string }) =>
    request<{ goal: import('../types/escore.ts').StudentGoal }>(`/api/goals/${goalId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteGoal: (goalId: string) =>
    request<{ ok: boolean }>(`/api/goals/${goalId}`, { method: 'DELETE' }),
  reportProblem: (body: {
    studentId: string;
    mapId?: string | null;
    nodeId?: string | null;
    topicTitle: string;
    subject: string;
    mappedTopicId?: string | null;
    requestType?: import('../types/escore.ts').ProblemRequestType;
    description: string;
    documentName?: string | null;
    extractedText?: string;
    createGoal?: boolean;
  }) =>
    request<{
      problem: import('../types/escore.ts').ReportedProblem;
      goal: import('../types/escore.ts').StudentGoal | null;
    }>('/api/problems', { method: 'POST', body: JSON.stringify(body) }),
  deleteProblem: (problemId: string) =>
    request<{ ok: boolean }>(`/api/problems/${problemId}`, { method: 'DELETE' }),
  updateMissionOverride: (body: {
    studentId: string;
    status: 'active' | 'accepted' | 'postponed' | 'skipped';
    customTitle?: string | null;
    customNote?: string | null;
    postponedUntil?: string | null;
  }) =>
    request<{ override: import('../types/escore.ts').MissionOverride }>('/api/mission/override', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getTopicVisual: (body: {
    studentId: string;
    mapId: string;
    nodeId: string;
    topicTitle: string;
    subject: string;
    unit: string;
    subtopics?: string[];
    language: 'en' | 'te' | 'hi';
    forceRefresh?: boolean;
  }) =>
    request<{ visual: import('../types/escore.ts').TopicVisualContent; cached: boolean }>(
      '/api/topic-explorer/visual',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  toggleTopicBookmark: (body: { studentId: string; nodeId: string }) =>
    request<{ bookmarkedTopicNodeIds: string[]; bookmarked: boolean }>('/api/topic-explorer/bookmark', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getAdaptiveQuizCatalog: (studentId: string, levelGroup?: AcademicLevelGroup) => {
    const qs = new URLSearchParams({ studentId });
    if (levelGroup) qs.set('levelGroup', levelGroup);
    return request<AdaptiveQuizCatalogPayload>(`/api/adaptive-quiz/catalog?${qs.toString()}`);
  },
  getAdaptiveQuizSessions: (studentId: string) =>
    request<{
      activeSession: AdaptiveQuizSessionSummary | null;
      activeSessions: AdaptiveQuizSessionSummary[];
      recentResults: AdaptiveQuizResultsSummary[];
    }>(`/api/adaptive-quiz/sessions/${encodeURIComponent(studentId)}`),
  startAdaptiveQuiz: (body: {
    studentId: string;
    levelGroup: AcademicLevelGroup;
    subject: string;
    topicId?: string | null;
    totalQuestions: number;
    sourceMode?: 'catalog' | 'custom_syllabus';
    syllabusId?: string | null;
    subjectId?: string | null;
    unitId?: string | null;
    unitLabel?: string | null;
    topicIds?: string[] | null;
    quizType?: QuizType;
  }) =>
    request<{ session: AdaptiveQuizSession; currentQuestion: AdaptiveQuizPublicQuestion }>(
      '/api/adaptive-quiz/sessions',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  parseCustomSyllabus: (rawText: string, options?: { useAI?: boolean; fileName?: string | null }) =>
    request<{
      extracted: boolean;
      method?: 'ai' | 'rules';
      subject: string | null;
      subjects?: MultiSubjectSyllabusDraft[];
      academicLevelGroup: AcademicLevelGroup | null;
      classOrYear: string | null;
      semester: string | null;
      units: CustomSyllabusUnitDraft[];
      duplicateCount: number;
      filteredNoiseCount?: number;
      notes: string;
    }>('/api/custom-syllabus/parse', {
      method: 'POST',
      body: JSON.stringify({
        rawText,
        useAI: Boolean(options?.useAI),
        fileName: options?.fileName ?? null,
      }),
    }),
  confirmMultiSubjectSyllabus: (body: {
    studentId: string;
    academicLevelGroup: AcademicLevelGroup;
    classOrYear?: string;
    semester?: string;
    syllabusContent?: string;
    sourceType?: SyllabusSourceType;
    originalFileName?: string | null;
    originalMimeType?: string | null;
    extractionStatus?: 'extracted' | 'partial_ocr' | 'failed_manual_fallback';
    extractionNotes?: string;
    subjects: Array<{
      subject: string;
      units: Array<{
        id?: string;
        unitNumber: string;
        unitTitle?: string;
        topics: Array<{ id?: string; title: string; subtopics?: string[]; pageRef?: number | null }>;
      }>;
    }>;
  }) =>
    request<{ groupId: string; syllabuses: CustomSyllabusSubjectView[]; aiConfigured: boolean }>(
      '/api/pdf-syllabus/confirm-multi',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  getQuestionJobs: (studentId: string, syllabusId?: string) => {
    const qs = syllabusId ? `?syllabusId=${encodeURIComponent(syllabusId)}` : '';
    return request<{ jobs: QuestionGenerationJob[] }>(
      `/api/question-jobs/${encodeURIComponent(studentId)}${qs}`,
    );
  },
  repairLegacyTopics: (studentId?: string) =>
    request<{ archivedCount: number; archivedNames: string[]; flaggedSyllabusNodes: number }>(
      '/api/adaptive-quiz/repair-legacy-topics',
      { method: 'POST', body: JSON.stringify({ studentId }) },
    ),
  saveCustomSyllabus: (body: {
    studentId: string;
    subject: string;
    academicLevelGroup: AcademicLevelGroup;
    classOrYear?: string;
    semester?: string;
    syllabusContent?: string;
    sourceType?: SyllabusSourceType;
    originalFileName?: string | null;
    originalMimeType?: string | null;
    extractionStatus?: 'extracted' | 'partial_ocr' | 'failed_manual_fallback';
    extractionNotes?: string;
    units: Array<{
      id?: string;
      unitNumber: string;
      unitTitle?: string;
      topics: Array<{ id?: string; title: string; subtopics?: string[] }>;
    }>;
  }) =>
    request<{ syllabus: CustomSyllabusSubjectView; aiConfigured: boolean }>('/api/custom-syllabus', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateCustomSyllabus: (
    syllabusId: string,
    body: {
      studentId: string;
      subject: string;
      academicLevelGroup: AcademicLevelGroup;
      classOrYear?: string;
      semester?: string;
      syllabusContent?: string;
      units: Array<{
        id?: string;
        unitNumber: string;
        unitTitle?: string;
        topics: Array<{ id?: string; title: string; subtopics?: string[] }>;
      }>;
    },
  ) =>
    request<{ syllabus: CustomSyllabusSubjectView; aiConfigured: boolean }>(
      `/api/custom-syllabus/${encodeURIComponent(syllabusId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    ),
  deleteCustomSyllabus: (syllabusId: string, studentId: string) =>
    request<{ ok: boolean }>(
      `/api/custom-syllabus/${encodeURIComponent(syllabusId)}?studentId=${encodeURIComponent(studentId)}`,
      { method: 'DELETE' },
    ),
  generateCustomSyllabusQuestions: (
    syllabusId: string,
    body: {
      studentId: string;
      topicIds?: string[];
      unitId?: string | null;
      questionsPerTopic?: number;
      targetPerTopic?: number;
    },
  ) =>
    request<{
      ok: boolean;
      addedCount: number;
      errors: Array<{ topicTitle: string; error: string }>;
      skippedBatchCount?: number;
      jobs?: QuestionGenerationJob[];
      syllabus?: CustomSyllabusSubjectView;
    }>(`/api/custom-syllabus/${encodeURIComponent(syllabusId)}/generate-questions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  addManualCustomQuestion: (
    syllabusId: string,
    body: {
      studentId: string;
      topicId: string;
      prompt: string;
      options: [string, string, string, string];
      correctIndex: number;
      explanation: string;
      hint: string;
      difficulty: DifficultyLevel;
      questionKind: 'conceptual' | 'numerical';
    },
  ) =>
    request<{
      ok: boolean;
      syllabus?: CustomSyllabusSubjectView;
    }>(`/api/custom-syllabus/${encodeURIComponent(syllabusId)}/manual-question`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resumeAdaptiveQuiz: (sessionId: string, studentId: string) =>
    request<{
      session: AdaptiveQuizSession;
      currentQuestion: AdaptiveQuizPublicQuestion | null;
      results: AdaptiveQuizResults | null;
    }>(
      `/api/adaptive-quiz/sessions/${encodeURIComponent(sessionId)}/resume?studentId=${encodeURIComponent(studentId)}`,
    ),
  recordAdaptiveQuizHint: (sessionId: string, body: { studentId: string; questionId: string }) =>
    request<{ ok: boolean; hint: string }>(
      `/api/adaptive-quiz/sessions/${encodeURIComponent(sessionId)}/hint`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  submitAdaptiveQuizAnswer: (
    sessionId: string,
    body: {
      studentId: string;
      questionId: string;
      selectedAnswer?: string;
      skipped?: boolean;
      hintUsed?: boolean;
      responseTimeSec?: number;
    },
  ) =>
    request<{
      item: AdaptiveQuizSessionItem;
      session: AdaptiveQuizSession;
      finished: boolean;
      nextQuestion: AdaptiveQuizPublicQuestion | null;
      nextDifficultyLabel: AdaptiveDisplayDifficulty;
      easierFollowUpQueued: boolean;
      results: AdaptiveQuizResults | null;
      duplicate?: boolean;
    }>(`/api/adaptive-quiz/sessions/${encodeURIComponent(sessionId)}/answer`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  exitAdaptiveQuiz: (sessionId: string, body: { studentId: string; action: 'save' | 'abandon' }) =>
    request<{ ok: boolean; session: AdaptiveQuizSessionSummary }>(
      `/api/adaptive-quiz/sessions/${encodeURIComponent(sessionId)}/exit`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  resetDemo: () => request<{ ok: boolean; students: Student[] }>('/api/reset-demo', { method: 'POST' }),
};
