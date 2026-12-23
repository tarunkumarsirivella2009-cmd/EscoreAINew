export type EducationLevel =
  | 'Preschool'
  | 'Kindergarten'
  | 'Classes 1–5'
  | 'Classes 6–8'
  | 'Classes 9–10'
  | 'Intermediate 1st Year'
  | 'Intermediate 2nd Year'
  | 'B.Tech 1st Year'
  | 'B.Tech 2nd Year'
  | 'B.Tech 3rd Year'
  | 'B.Tech 4th Year';

export type MasteryStatus =
  | 'Strong'
  | 'Proficient'
  | 'Needs practice'
  | 'Weak'
  | 'More assessment needed';

export type QuestionType = 'mcq' | 'true_false' | 'short_answer';
export type DifficultyLevel = 'foundation' | 'core' | 'stretch';
export type MentorMode = 'teacher' | 'parent' | 'friend';
export type DocumentCategory = 'report_card' | 'question_paper' | 'syllabus' | 'answer_sheet' | 'notes';
export type ChapterProgressStatus = 'upcoming' | 'in_progress' | 'completed';

export interface Student {
  id: string;
  name: string;
  educationLevel: EducationLevel;
  boardOrUniversity: string;
  streamOrBranch: string;
  semesterOrYear: string;
  subjects: string[];
  preferredLanguage: string;
  bilingualMode?: boolean;
  avatarColor?: string;
  learningStyle?: string;
  academicGoals?: string;
  dailyStudyMinutes: number;
  upcomingExamDate: string | null;
  upcomingExamName: string;
  isDemo: boolean;
  demoTag: string | null;
  streakDays: number;
  longestStreakDays?: number;
  lastStudyDate: string;
  theta: number; // Global latent ability estimate (-3 to +3)
  createdAt: string;
}

export interface SubjectRecord {
  id: string;
  studentId: string;
  name: string;
  isCustom: boolean;
  targetPercent: number;
}

export interface LessonContent {
  summary: string;
  keyPoints: string[];
  importantConcepts?: string[];
  formulas?: Array<{ symbol: string; expression: string; meaning: string; units?: string }>;
  workedExample: {
    prompt: string;
    steps: string[];
    answer: string;
  };
  workedExamples?: Array<{
    prompt: string;
    steps: string[];
    answer: string;
  }>;
  commonTrap: string;
  quickRevision?: string[];
  estimatedMinutes: number;
}

export interface Topic {
  id: string;
  educationLevels: EducationLevel[];
  subject: string;
  name: string;
  unit: string;
  unitId?: string | null;
  studentId?: string | null;
  syllabusId?: string | null;
  originalStatement?: string | null;
  prerequisites: string[]; // topic IDs
  hasLessonContent: boolean;
  lesson: LessonContent | null;
  sampleContent: boolean;
}

export interface QuestionOption {
  id: string;
  label: string;
  misconceptionId?: string;
  misconceptionName?: string;
  misconceptionExplanation?: string;
}

export interface Question {
  id: string;
  educationLevels: EducationLevel[];
  subject: string;
  subjectId?: string | null;
  topicId: string;
  topicName: string;
  unit?: string | null;
  unitId?: string | null;
  studentId?: string | null;
  syllabusId?: string | null;
  difficulty: DifficultyLevel;
  difficultyLevel?: AdaptiveDifficultyLevel; // 1=Foundation, 2=Easy, 3=Intermediate, 4=Advanced, 5=Challenge
  difficultyB: number; // IRT difficulty (-2.5 to +2.5)
  discriminationA: number; // IRT discrimination (0.7 to 2.2)
  type: QuestionType;
  prompt: string;
  visualAsset?: string;
  visualAlt?: string;
  options: QuestionOption[];
  correctAnswer: string;
  hint: string;
  explanation: string;
  conceptTag: string;
  conceptId?: string;
  sampleContent: boolean;
  source?: 'catalog' | 'gemini' | 'template' | 'manual';
  originType?: 'generated_practice' | 'source_based' | 'extracted_pdf' | 'catalog' | 'manual';
  validationStatus?: 'validated' | 'rejected';
  questionKind?: 'conceptual' | 'numerical';
  syllabusReference?: string | null;
  pageRef?: number | null;
  invalidReason?: string | null;
}

export interface SyllabusChapter {
  id: string;
  unit: string;
  title: string;
  completed: boolean;
  status?: ChapterProgressStatus;
  needsRevision?: boolean;
  mappedTopicId: string | null;
  hasContent: boolean;
}

export interface Syllabus {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  rawText: string;
  chapters: SyllabusChapter[];
  savedImageName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  studentId: string;
  title: string;
  category: DocumentCategory;
  subject: string;
  fileName: string;
  mimeType: string;
  extractedText: string;
  verified: boolean;
  notes: string;
  createdAt: string;
}

export interface MentorMessage {
  id: string;
  studentId: string;
  role: 'user' | 'assistant';
  mode: MentorMode;
  content: string;
  source: 'user' | 'gemini' | 'curated_offline';
  topicContext?: string;
  flaggedInaccurate?: boolean;
  createdAt: string;
}

export interface AcademicRecord {
  id: string;
  studentId: string;
  subject: string;
  topicId: string | null;
  topicName: string | null;
  examName: string;
  marksObtained: number;
  maxMarks: number;
  examDate: string;
  source: 'manual' | 'ocr_entry' | 'assessment';
  notes: string;
  createdAt: string;
}

export interface Assessment {
  id: string;
  studentId: string;
  subject: string;
  topicId: string | null;
  mode: 'adaptive' | 'diagnostic' | 'retest' | 'topic_practice';
  title: string;
  startedAt: string;
  completedAt: string | null;
  totalQuestions: number;
  correctCount: number;
  startingTheta: number;
  endingTheta: number;
  currentDifficulty: DifficultyLevel;
  active: boolean;
}

export interface AssessmentResponse {
  id: string;
  assessmentId: string;
  studentId: string;
  questionId: string;
  subject: string;
  topicId: string;
  topicName: string;
  difficulty: DifficultyLevel;
  selectedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  hintUsed: boolean;
  predictedProbCorrect: number;
  informationGainBits: number;
  thetaBefore: number;
  thetaAfter: number;
  detectedMisconceptionId: string | null;
  detectedMisconceptionName: string | null;
  detectedMisconceptionExplanation: string | null;
  responseTimeSec: number;
  answeredAt: string;
}

export interface TopicMastery {
  id: string;
  studentId: string;
  subject: string;
  topicId: string;
  topicName: string;
  accuracyPercent: number | null;
  weightedMastery: number | null;
  attempts: number;
  correct: number;
  latestCorrect: number;
  latestAttempts: number;
  theta: number;
  status: MasteryStatus;
  evidence: string;
  lastAssessedAt: string | null;
  topMisconception: string | null;
}

export interface StudyPlanItem {
  id: string;
  studentId: string;
  subject: string;
  topicId: string;
  topicName: string;
  type: 'prerequisite' | 'weak_topic' | 'revision' | 'learn_ahead' | 'practice';
  title: string;
  reason: string;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
  scheduledFor: string;
  hasContent: boolean;
}

export interface RevisionItem {
  id: string;
  studentId: string;
  subject: string;
  topicId: string;
  topicName: string;
  intervalDays: 1 | 3 | 7 | 14;
  dueDate: string;
  lastAccuracy: number;
  completed: boolean;
  reason: string;
}

export interface MistakeEntry {
  id: string;
  studentId: string;
  questionId: string;
  subject: string;
  topicId: string;
  topicName: string;
  prompt: string;
  selectedAnswerLabel: string;
  correctAnswerLabel: string;
  explanation: string;
  misconceptionName: string | null;
  misconceptionExplanation: string | null;
  resolved: boolean;
  attemptsSinceWrong: number;
  createdAt: string;
  resolvedAt: string | null;
}

export interface Achievement {
  id: string;
  studentId: string;
  code: string;
  title: string;
  description: string;
  earnedAt: string | null;
  progress: number;
  unlocked: boolean;
}

export interface DetectedMisconceptionSummary {
  misconceptionId: string;
  misconceptionName: string;
  topicId: string;
  topicName: string;
  subject: string;
  count: number;
  explanation: string;
  lastSeenAt: string;
  affectedQuestionIds: string[];
}

export interface NextQuestionSelection {
  question: Question;
  predictedProbCorrect: number;
  informationGainBits: number;
  fisherInfo: number;
  selectionReason: string;
  targetTopicReason: string;
  currentDifficulty: DifficultyLevel;
  questionIndex: number;
  totalTarget: number;
  studentTheta: number;
}

export interface GamificationSummary {
  xp: number;
  level: number;
  levelTitle: string;
  nextLevelXp: number;
  xpIntoLevel: number;
  weeklyGoalTarget: number;
  weeklyCompleted: number;
}

export type LabCategory = 'mathematics' | 'physics' | 'programming';

export interface LabAttempt {
  id: string;
  studentId: string;
  labId: string;
  labTitle: string;
  category: LabCategory;
  topicId: string;
  parameters: Record<string, number | string>;
  predictedValue: number | null;
  actualValue: number;
  actualUnit: string;
  predictionErrorPercent: number | null;
  predictionAccuracyLabel: 'Spot on' | 'Close estimate' | 'Needs review' | 'No prediction';
  comparisonExplanation: string;
  masteryCheckPassed: boolean;
  createdAt: string;
}

export type StreakActivityType =
  | 'assessment'
  | 'lesson'
  | 'lab_experiment'
  | 'mistake_replay'
  | 'mission_complete'
  | 'smart_test';

export interface StreakEvent {
  id: string;
  studentId: string;
  localDate: string; // YYYY-MM-DD local calendar date
  activityType: StreakActivityType;
  refId: string; // idempotency key per student+activityType
  label: string;
  xpAwarded: number;
  createdAt: string;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  todayXp: number;
  dailyGoalXp: number;
  weeklyCalendar: Array<{
    date: string;
    dayLabel: string;
    active: boolean;
    activities: number;
    isToday: boolean;
  }>;
  monthlyHeatmap: Array<{
    date: string;
    level: 0 | 1 | 2 | 3;
    activities: number;
    xp: number;
  }>;
  milestones: Array<{
    days: number;
    title: string;
    achieved: boolean;
  }>;
  encouragement: string;
}

export type GapClassification =
  | 'student_reported_difficulty'
  | 'assessment_confirmed_difficulty'
  | 'possible_prerequisite_gap'
  | 'insufficient_evidence';

export interface LearningGapItem {
  id: string;
  topicId: string;
  topicName: string;
  subject: string;
  classification: GapClassification;
  suspectedGap: string;
  misconceptionName: string | null;
  evidenceSummary: string;
  attempts: number;
  correct: number;
  masteryPercent: number | null;
  confidence: 'High' | 'Moderate' | 'Low';
  prerequisite: {
    topicId: string;
    topicName: string;
    attempts: number;
    masteryPercent: number | null;
    status: 'verified_strong' | 'verified_weak' | 'insufficient_evidence';
    note: string;
  } | null;
  recommendedLabId: string | null;
  recommendedLabTitle: string | null;
  followUpStatus: 'needs_retest' | 'retested_improving' | 'resolved';
  cycleStage: 'diagnose' | 'prereq_check' | 'teach' | 'experiment' | 'retest' | 'updated';
}

export type DashboardLifecycleState =
  | 'NEW_STUDENT'
  | 'SYLLABUS_CONFIRMED'
  | 'GOAL_SELECTED'
  | 'ASSESSMENT_COMPLETED'
  | 'LEARNING_IN_PROGRESS'
  | 'TOPIC_MASTERED';

export interface StudentGoal {
  id: string;
  studentId: string;
  mapId: string | null;
  nodeId: string | null;
  topicTitle: string;
  subject: string;
  mappedTopicId: string | null;
  mode: 'fix_difficulty' | 'learn_ahead' | 'exam_prep';
  description: string;
  status: 'active' | 'achieved' | 'archived';
  createdAt: string;
}

export type ProblemRequestType =
  | 'difficulty'
  | 'learn_ahead'
  | 'exam_paper'
  | 'report_card'
  | 'handwritten_question'
  | 'assignment';

export interface ReportedProblem {
  id: string;
  studentId: string;
  mapId: string | null;
  nodeId: string | null;
  topicTitle: string;
  subject: string;
  mappedTopicId: string | null;
  requestType: ProblemRequestType;
  description: string;
  documentName: string | null;
  extractedText: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface MissionOverride {
  studentId: string;
  date: string;
  status: 'active' | 'accepted' | 'postponed' | 'skipped' | 'archived';
  customTitle: string | null;
  customNote: string | null;
  postponedUntil: string | null;
  archivedReason: string | null;
  updatedAt: string;
}

export type ReadinessState =
  | 'demonstrated_mastery'
  | 'needs_practice'
  | 'student_reported_difficulty'
  | 'currently_learning'
  | 'insufficient_evidence'
  | 'not_yet_assessed'
  | 'upcoming_topic';

export interface SyllabusTopicNode {
  id: string;
  unit: string;
  unitId?: string;
  unitTitle?: string;
  chapterTitle: string;
  topicTitle: string;
  subtopics: string[];
  order: number;
  examDate: string | null;
  flaggedForReview: boolean;
  reviewReason: string | null;
  mappedTopicId: string | null;
  hasContent: boolean;
  completed?: boolean;
  pageRef?: number | null;
}

export interface PrerequisiteLink {
  id: string;
  fromId: string; // topic node id or external label id
  toId: string;   // topic node id
  fromLabel: string;
  toLabel: string;
  isExternalSupporting: boolean;
  status: 'suggested' | 'confirmed' | 'rejected';
  reason: string;
}

export type SyllabusSourceType = 'text' | 'image' | 'pdf' | 'docx' | 'manual';

export interface StudentSyllabusUpload {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  sourceType: SyllabusSourceType;
  originalFileName: string | null;
  originalMimeType: string | null;
  originalRawText: string;
  extractionStatus: 'extracted' | 'partial_ocr' | 'failed_manual_fallback';
  extractionNotes: string;
  examDate: string | null;
  createdAt: string;
}

export interface ConfirmedSyllabusMap {
  id: string;
  studentId: string;
  uploadId: string | null;
  groupId?: string | null;
  subject: string;
  subjectId?: string;
  academicLevelGroup?: AcademicLevelGroup;
  classOrYear?: string;
  semester?: string;
  sourceType?: SyllabusSourceType;
  originalFileName?: string | null;
  title: string;
  examDate: string | null;
  originalLanguageText: string;
  topics: SyllabusTopicNode[];
  prerequisiteLinks: PrerequisiteLink[];
  confirmedAt: string;
  updatedAt: string;
}

export interface StudentReadinessTopicState {
  nodeId: string;
  state: ReadinessState;
  masteryPercent: number | null;
  attempts: number;
  correct: number;
  lastAssessedAt: string | null;
  evidenceNote: string;
  recommendation: string | null;
  recommendedLabId: string | null;
  hasLesson: boolean;
}

export interface StudentReadinessMapPayload {
  mapId: string;
  subject: string;
  title: string;
  examDate: string | null;
  topicStates: Record<string, StudentReadinessTopicState>;
}

export interface ReadinessNode {
  topicId: string;
  topicName: string;
  subject: string;
  unit: string;
  track: 'calculus' | 'algebra' | 'physics' | 'cse';
  state: ReadinessState;
  masteryPercent: number | null;
  attempts: number;
  prerequisites: string[];
  demonstratedPrereqs: string[];
  pendingPrereqs: string[];
  hasLesson: boolean;
  recommendedLabId: string | null;
  evidenceNote: string;
}

export interface ReadinessEdge {
  from: string;
  to: string;
  track: 'calculus' | 'algebra' | 'physics' | 'cse';
}

export interface ReadinessMapData {
  nodes: ReadinessNode[];
  edges: ReadinessEdge[];
}

export type SmartTestType =
  | 'diagnostic'
  | 'topic'
  | 'chapter'
  | 'daily_challenge'
  | 'weekly'
  | 'prerequisite'
  | 'mastery'
  | 'custom';

export interface SmartTestAttempt {
  id: string;
  studentId: string;
  title: string;
  testType: SmartTestType;
  subject: string;
  topicId: string | null;
  difficulty: DifficultyLevel | 'mixed';
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  timeTakenSec: number;
  timedLimitSec: number | null;
  autoSubmitted: boolean;
  topicBreakdown: Array<{
    topicId: string;
    topicName: string;
    correct: number;
    total: number;
    percent: number;
  }>;
  completedAt: string;
}

export interface MissionStep {
  id: string;
  kind: 'prerequisite' | 'lesson' | 'lab' | 'retest';
  title: string;
  description: string;
  minutes: number;
  completed: boolean;
  targetTopicId: string;
  targetLabId?: string | null;
  targetSubject: string;
}

export interface TodaysMission {
  date: string;
  focusTopicId: string | null;
  focusTopicName: string;
  focusSubject: string;
  summary: string;
  reason: string;
  evidenceSupported: boolean;
  status: 'active' | 'accepted' | 'postponed' | 'skipped';
  customTitle: string | null;
  customNote: string | null;
  postponedUntil: string | null;
  totalMinutes: number;
  completedCount: number;
  progressPercent: number;
  steps: MissionStep[];
}

export interface DashboardPayload {
  student: Student;
  overallPerformance: number | null;
  overallDelta: number | null;
  recentAccuracy: number | null;
  subjectSummaries: Array<{
    subject: string;
    averagePercent: number | null;
    latestPercent: number | null;
    delta: number | null;
    marksObtained: number;
    maxMarks: number;
    recordCount: number;
    topicAssessedCount: number;
    weakTopicCount: number;
    status: MasteryStatus;
  }>;
  topicMasteries: TopicMastery[];
  weakTopics: TopicMastery[];
  strongTopics: TopicMastery[];
  recentAssessments: Assessment[];
  academicRecords: AcademicRecord[];
  studyPlan: StudyPlanItem[];
  revisions: RevisionItem[];
  mistakes: MistakeEntry[];
  misconceptions: DetectedMisconceptionSummary[];
  syllabuses: Syllabus[];
  documents: DocumentRecord[];
  achievements: Achievement[];
  gamification: GamificationSummary;
  mentorMessages: MentorMessage[];
  aiConfigured: boolean;
  completedLessons: string[];
  examCountdownDays: number | null;
  performanceTrend: Array<{
    label: string;
    date: string;
    percent: number;
    subject: string;
    source: string;
  }>;
  syllabusProgress: {
    totalChapters: number;
    completedChapters: number;
    percent: number;
  };
  responseCalibration: Array<{
    bucket: string;
    predictedAvg: number;
    actualAvg: number;
    count: number;
  }>;
  // ESCORE Upgrade fields
  learningGaps: LearningGapItem[];
  readinessMap: ReadinessMapData;
  streakSummary: StreakSummary;
  todaysMission: TodaysMission | null;
  labAttempts: LabAttempt[];
  smartTestAttempts: SmartTestAttempt[];
  streakEvents: StreakEvent[];
  // Student-led Syllabus & Readiness Map
  syllabusUploads: StudentSyllabusUpload[];
  confirmedSyllabuses: ConfirmedSyllabusMap[];
  studentReadinessMaps: StudentReadinessMapPayload[];
  // Student-led lifecycle, goals, and problem reports
  dashboardState: DashboardLifecycleState;
  studentGoals: StudentGoal[];
  reportedProblems: ReportedProblem[];
  archivedMissionsCount: number;
  // Interactive Visual Topic Explorer
  bookmarkedTopicNodeIds?: string[];
}

export type TopicExplorerDiscipline =
  | 'physics'
  | 'mathematics'
  | 'chemistry'
  | 'computer_science'
  | 'biology'
  | 'general';

export type TopicExplorerSimulationId =
  | 'total_internal_reflection'
  | 'fiber_optics'
  | 'semiconductor_pn'
  | 'hall_effect'
  | 'differentiation_tangent'
  | 'integration_area'
  | 'matrices_transform'
  | 'trigonometry_unit_circle'
  | 'atomic_structure'
  | 'chemical_bonding'
  | 'electrolysis'
  | 'data_structures'
  | 'algorithm_sorting'
  | 'os_process_memory'
  | 'human_heart'
  | 'photosynthesis'
  | 'cell_structure';

export interface TopicVisualComponent {
  label: string;
  role: string;
}

export interface TopicWorkedExample {
  title: string;
  problem: string;
  steps: string[];
  answer: string;
}

export interface TopicSelfCheckQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TopicVisualContent {
  cacheKey: string;
  topicTitle: string;
  subject: string;
  unit: string;
  language: 'en' | 'te' | 'hi';
  educationLevel: EducationLevel;
  discipline: TopicExplorerDiscipline;
  simulationId: TopicExplorerSimulationId | null;
  source: 'interactive_curated' | 'gemini_cached' | 'structured_fallback';
  translationStatus: 'verified' | 'english_fallback' | 'ai_generated';
  visualCaption: string;
  simpleDefinition: string;
  beginnerExplanation: string;
  stepByStepWorking: string[];
  keyTerms: Array<{ term: string; meaning: string }>;
  formulas: Array<{ label: string; expression: string }>;
  diagramComponents: TopicVisualComponent[];
  realWorldApplications: string[];
  workedExamples: TopicWorkedExample[];
  selfCheckQuestions: TopicSelfCheckQuestion[];
  schematicNodes?: Array<{ title: string; detail: string }>;
  needsClarification?: boolean;
  clarificationPrompt?: string | null;
  generatedAt: string;
}

export type SmartTestDifficultyFilter = 'mixed' | 'foundation' | 'core' | 'stretch';

export interface SmartTestTopicOption {
  id: string;
  name: string;
  subject: string;
  unit?: string;
  source: 'syllabus' | 'catalog' | 'merged';
  questionCount: number;
  difficultyCounts: Record<SmartTestDifficultyFilter, number>;
  hasQuestions: boolean;
}

export interface SmartTestSubjectOption {
  name: string;
  topicCount: number;
  questionCount: number;
  difficultyCounts: Record<SmartTestDifficultyFilter, number>;
}

export interface SmartTestOptionsPayload {
  studentScope: {
    studentId: string;
    name: string;
    educationLevel: EducationLevel;
    streamOrBranch: string;
    semesterOrYear: string;
    boardOrUniversity: string;
  };
  subjects: SmartTestSubjectOption[];
  allSubjectsQuestionCount: number;
  allSubjectsDifficultyCounts: Record<SmartTestDifficultyFilter, number>;
  selectedSubject: string;
  topics: SmartTestTopicOption[];
  selectedSubjectDifficultyCounts: Record<SmartTestDifficultyFilter, number>;
}

export interface DatabaseSchema {
  students: Student[];
  subjects: SubjectRecord[];
  topics: Topic[];
  syllabuses: Syllabus[];
  documents?: DocumentRecord[];
  mentorConversations?: MentorMessage[];
  academicRecords: AcademicRecord[];
  questions: Question[];
  assessments: Assessment[];
  assessmentResponses: AssessmentResponse[];
  topicMastery: TopicMastery[];
  studyPlans: StudyPlanItem[];
  revisionSchedules: RevisionItem[];
  mistakeNotebook: MistakeEntry[];
  achievements: Achievement[];
  completedLessons: Record<string, string[]>;
  completedStudyItems: Record<string, string[]>;
  // Safe additive collections for upgraded ESCORE features
  labAttempts?: LabAttempt[];
  streakEvents?: StreakEvent[];
  smartTestAttempts?: SmartTestAttempt[];
  syllabusUploads?: StudentSyllabusUpload[];
  confirmedSyllabuses?: ConfirmedSyllabusMap[];
  studentGoals?: StudentGoal[];
  reportedProblems?: ReportedProblem[];
  missionOverrides?: MissionOverride[];
  archivedMissions?: MissionOverride[];
  topicExplorerCache?: Record<string, TopicVisualContent>;
  topicBookmarks?: Record<string, string[]>;
  adaptiveQuizSessions?: AdaptiveQuizSession[];
  questionGenerationJobs?: QuestionGenerationJob[];
  archivedLegacyTopics?: Topic[];
}

export type AdaptiveDifficultyLevel = 1 | 2 | 3 | 4 | 5;
export type AdaptiveDisplayDifficulty = 'Easy' | 'Medium' | 'Challenging';
export type AcademicLevelGroup = 'preschool' | 'classes_1_5' | 'classes_6_10' | 'intermediate' | 'btech';

export interface AdaptiveAcademicLevelOption {
  id: AcademicLevelGroup;
  label: string;
  shortLabel: string;
  description: string;
  educationLevels: EducationLevel[];
}

export interface AdaptiveQuizTopicCard {
  id: string;
  name: string;
  subject: string;
  unit: string;
  description: string;
  iconKey: string;
  availableCount: number;
  hasQuestions: boolean;
  masteryPercent: number | null;
  masteryLabel: 'Strong' | 'Making progress' | 'Needs practice' | 'Not enough data';
  attempts: number;
  sampleContent: boolean;
  hasLessonContent: boolean;
  source: 'syllabus' | 'catalog';
}

export interface AdaptiveQuizSubjectCard {
  id: string;
  name: string;
  description: string;
  iconKey: string;
  availableCount: number;
  topicCount: number;
  topics: AdaptiveQuizTopicCard[];
}

export type QuizType = 'adaptive' | 'topic' | 'unit' | 'full_syllabus' | 'weak_topics';

export type TopicGenerationStatus =
  | 'not_generated'
  | 'preparing'
  | 'ready'
  | 'partially_ready'
  | 'failed';

export interface QuestionGenerationJob {
  id: string;
  studentId: string;
  syllabusId: string;
  subjectId?: string;
  subject?: string;
  unitId?: string;
  unitLabel?: string;
  topicId: string;
  topicNodeId?: string;
  topicTitle: string;
  status: TopicGenerationStatus;
  targetCount: number;
  generatedCount: number;
  validCount?: number;
  lastError: string | null;
  attempts: number;
  updatedAt: string;
  createdAt?: string;
}

export interface CustomSyllabusUnitDraft {
  id: string;
  unitNumber: string;
  unitTitle: string;
  topics: Array<{
    id: string;
    title: string;
    subtopics: string[];
    pageRef?: number | null;
  }>;
}

export interface MultiSubjectSyllabusDraft {
  id: string;
  subject: string;
  academicLevelGroup: AcademicLevelGroup | null;
  classOrYear: string | null;
  semester: string | null;
  units: CustomSyllabusUnitDraft[];
}

export interface CustomSyllabusTopicView {
  id: string;
  nodeId: string;
  title: string;
  subtopics: string[];
  unitId: string;
  unitLabel: string;
  pageRef?: number | null;
  availableCount: number;
  hasQuestions: boolean;
  generationStatus?: TopicGenerationStatus;
  generationTarget?: number;
  generationError?: string | null;
  masteryPercent: number | null;
  masteryLabel: 'Strong' | 'Making progress' | 'Needs practice' | 'Not enough data';
  attempts: number;
  hasLessonContent: boolean;
}

export interface CustomSyllabusUnitView {
  id: string;
  unitNumber: string;
  unitTitle: string;
  unitLabel: string;
  availableCount: number;
  topics: CustomSyllabusTopicView[];
}

export interface CustomSyllabusSubjectView {
  id: string;
  syllabusId: string;
  groupId?: string | null;
  subjectId: string;
  subject: string;
  title: string;
  academicLevelGroup: AcademicLevelGroup;
  classOrYear: string;
  semester: string;
  sourceType: SyllabusSourceType;
  originalFileName: string | null;
  syllabusContent: string;
  units: CustomSyllabusUnitView[];
  totalTopics: number;
  availableCount: number;
  updatedAt: string;
}

export interface WeakTopicPracticeItem {
  topicId: string;
  topicName: string;
  subject: string;
  unitLabel?: string;
  sourceMode: 'catalog' | 'custom_syllabus';
  syllabusId: string | null;
  accuracyPercent: number | null;
  attempts: number;
  unresolvedMistakes: number;
  availableCount: number;
}

export interface AdaptiveQuizCatalogPayload {
  studentId: string;
  defaultLevelGroup: AcademicLevelGroup;
  selectedLevelGroup: AcademicLevelGroup;
  levelGroups: AdaptiveAcademicLevelOption[];
  subjects: AdaptiveQuizSubjectCard[];
  customSyllabuses: CustomSyllabusSubjectView[];
  weakTopics?: WeakTopicPracticeItem[];
  aiConfigured: boolean;
  activeSession: AdaptiveQuizSessionSummary | null;
  recentResults: AdaptiveQuizResultsSummary[];
  hasSampleNotice: boolean;
}

export interface AdaptiveQuizPublicQuestion {
  id: string;
  subject: string;
  topicId: string;
  topicName: string;
  conceptId: string;
  conceptTag: string;
  difficultyLevel: AdaptiveDifficultyLevel;
  difficultyLabel: AdaptiveDisplayDifficulty;
  internalDifficultyName: 'Foundation' | 'Easy' | 'Intermediate' | 'Advanced' | 'Challenge';
  type: QuestionType;
  prompt: string;
  visualAsset?: string;
  visualAlt?: string;
  options: Array<{ id: string; label: string }>;
  hint: string;
  sampleContent: boolean;
}

export interface AdaptiveQuizSessionItem {
  questionNumber: number;
  questionId: string;
  topicId: string;
  topicName: string;
  subject: string;
  conceptId: string;
  conceptTag: string;
  difficultyLevel: AdaptiveDifficultyLevel;
  difficultyLabel: AdaptiveDisplayDifficulty;
  status: 'correct' | 'incorrect' | 'skipped';
  selectedAnswer: string;
  selectedAnswerLabel: string;
  correctAnswer: string;
  correctAnswerLabel: string;
  hintUsed: boolean;
  explanation: string;
  workedExample?: string | null;
  misconceptionNote?: string | null;
  responseTimeSec: number;
  answeredAt: string;
}

export interface AdaptiveQuizDifficultyStep {
  questionNumber: number;
  difficultyLevel: AdaptiveDifficultyLevel;
  difficultyLabel: AdaptiveDisplayDifficulty;
  status: 'correct' | 'incorrect' | 'skipped' | 'current';
}

export interface AdaptiveQuizConceptSummary {
  conceptId: string;
  conceptName: string;
  topicId: string;
  topicName: string;
  subject: string;
  attempted: number;
  correct: number;
  independentAttempts: number;
  independentCorrect: number;
  hintUsedCount: number;
  skippedCount: number;
  accuracyPercent: number | null;
  status: 'strong' | 'needs_improvement' | 'not_enough_data';
  statusLabel: string;
}

export interface AdaptiveQuizResults {
  sessionId: string;
  sourceMode?: 'catalog' | 'custom_syllabus';
  quizType?: QuizType;
  syllabusId?: string | null;
  unitId?: string | null;
  unitLabel?: string | null;
  topicIds?: string[] | null;
  subject: string;
  topicId: string | null;
  topicName: string;
  levelGroup: AcademicLevelGroup;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  hintUsedCount: number;
  scorePercent: number;
  timeTakenSec: number;
  strongConcepts: AdaptiveQuizConceptSummary[];
  weakConcepts: AdaptiveQuizConceptSummary[];
  developingConcepts: AdaptiveQuizConceptSummary[];
  difficultyProgression: AdaptiveQuizDifficultyStep[];
  recommendations: Array<{
    type: 'learn' | 'practice';
    title: string;
    description: string;
    topicId: string;
    subject: string;
  }>;
  reviewItems: AdaptiveQuizSessionItem[];
  completedAt: string;
}

export interface AdaptiveQuizResultsSummary {
  sessionId: string;
  subject: string;
  topicId: string | null;
  topicName: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  scorePercent: number;
  completedAt: string;
}

export interface AdaptiveQuizSessionSummary {
  id: string;
  studentId: string;
  sourceMode?: 'catalog' | 'custom_syllabus';
  syllabusId?: string | null;
  unitId?: string | null;
  unitLabel?: string | null;
  topicIds?: string[] | null;
  levelGroup: AcademicLevelGroup;
  subject: string;
  topicId: string | null;
  topicName: string;
  totalQuestions: number;
  answeredCount: number;
  currentQuestionNumber: number;
  status: 'active' | 'saved' | 'completed' | 'abandoned';
  updatedAt: string;
}

export interface AdaptiveQuizSession {
  id: string;
  studentId: string;
  sourceMode?: 'catalog' | 'custom_syllabus';
  quizType?: QuizType;
  syllabusId?: string | null;
  subjectId?: string | null;
  unitId?: string | null;
  unitLabel?: string | null;
  topicIds?: string[] | null;
  levelGroup: AcademicLevelGroup;
  subject: string;
  topicId: string | null;
  topicName: string;
  totalQuestions: number;
  status: 'active' | 'saved' | 'completed' | 'abandoned';
  currentDifficultyLevel: AdaptiveDifficultyLevel;
  startingDifficultyLevel: AdaptiveDifficultyLevel;
  consecutiveIndependentCorrect: number;
  strugglingConceptIds: string[];
  questionSequence: string[];
  currentQuestionId: string | null;
  currentHintUsed: boolean;
  items: AdaptiveQuizSessionItem[];
  difficultyProgression: AdaptiveQuizDifficultyStep[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

