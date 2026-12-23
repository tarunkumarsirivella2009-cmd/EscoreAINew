import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import type { EducationLevel, Student } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import {
  BRANCH_OPTIONS,
  DEFAULT_SUBJECTS_BY_LEVEL,
  EDUCATION_LEVEL_OPTIONS,
  HERO_STUDY_IMAGE,
  STREAM_OPTIONS,
} from '../lib/constants.ts';
import { EscoreLogo } from './EscoreLogo.tsx';

interface OnboardingViewProps {
  demoStudents: Student[];
  onSelectStudent: (studentId: string) => void;
  onCreatedStudent: (student: Student, options?: { openSyllabusUpload?: boolean }) => void;
  onCancel?: () => void;
  startAtForm?: boolean;
}

export function OnboardingView({
  demoStudents,
  onSelectStudent,
  onCreatedStudent,
  onCancel,
  startAtForm = false,
}: OnboardingViewProps) {
  const [step, setStep] = useState<'welcome' | 1 | 2 | 3>(startAtForm ? 1 : 'welcome');
  const [name, setName] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('Classes 9–10');
  const [boardOrUniversity, setBoardOrUniversity] = useState('');
  const [streamOrBranch, setStreamOrBranch] = useState('');
  const [semesterOrYear, setSemesterOrYear] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [customSubject, setCustomSubject] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [learningStyle, setLearningStyle] = useState('Visual & Worked Examples');
  const [initialDifficulty, setInitialDifficulty] = useState('');
  const [goToSyllabusUpload, setGoToSyllabusUpload] = useState(true);
  const [dailyStudyMinutes, setDailyStudyMinutes] = useState(45);
  const [upcomingExamDate, setUpcomingExamDate] = useState('');
  const [upcomingExamName, setUpcomingExamName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIntermediate =
    educationLevel === 'Intermediate 1st Year' || educationLevel === 'Intermediate 2nd Year';
  const isBTech = educationLevel.startsWith('B.Tech');

  const handleLevelChange = (level: EducationLevel) => {
    setEducationLevel(level);
    // Do NOT silently assume a student's subjects or syllabus based only on class/branch.
    if (!level.startsWith('B.Tech') && !level.startsWith('Intermediate')) {
      setStreamOrBranch('');
    }
  };

  const toggleSubject = (sub: string) => {
    setSubjects((prev) =>
      prev.includes(sub) ? prev.filter((item) => item !== sub) : [...prev, sub],
    );
  };

  const addCustomSubject = () => {
    const clean = customSubject.trim();
    if (!clean) return;
    if (!subjects.includes(clean)) {
      setSubjects((prev) => [...prev, clean]);
    }
    setCustomSubject('');
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Please enter a display name or nickname.');
      setStep(1);
      return;
    }
    if (subjects.length === 0) {
      setError('Please select at least one subject to personalize your dashboard.');
      setStep(2);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const { student } = await api.createStudent({
        name: name.trim(),
        educationLevel,
        boardOrUniversity: boardOrUniversity.trim(),
        streamOrBranch: streamOrBranch.trim(),
        semesterOrYear: semesterOrYear.trim(),
        subjects,
        preferredLanguage,
        learningStyle,
        academicGoals: '',
        dailyStudyMinutes,
        upcomingExamDate: upcomingExamDate || null,
        upcomingExamName: upcomingExamName.trim() || '',
      });
      if (initialDifficulty.trim()) {
        try {
          await api.reportProblem({
            studentId: student.id,
            subject: subjects[0] ?? 'General',
            topicTitle: subjects[0] ?? 'General Learning Goal',
            requestType: 'difficulty',
            description: initialDifficulty.trim(),
            createGoal: true,
          });
        } catch {
          // non-blocking
        }
      }
      onCreatedStudent(student, { openSyllabusUpload: goToSyllabusUpload });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'welcome') {
    return (
      <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-slate-200/80 dark:border-slate-800/80">
          <EscoreLogo />
          <div className="flex items-center gap-4">
            {onCancel && (
              <button
                onClick={onCancel}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Back to app
              </button>
            )}
            <button
              onClick={() => setStep(1)}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F172A] dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create Profile
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium text-violet-700 dark:text-violet-400">
                Your Personal Academic Intelligence Platform.
              </p>
              <h1 className="font-display text-4xl lg:text-[46px] font-bold tracking-tight leading-[1.12] text-slate-900 dark:text-white">
                Understand Your Weakness. Master Your Future.
              </h1>
              <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                ESCORE adapts from Preschool to B.Tech. Powered by Academic DNA, diagnostic response
                prediction inspired by the NeurIPS 2020 Educational Challenge, an OCR Syllabus
                Explorer, and a 3-mode AI Academic Mentor, it pinpoints exact misconceptions and
                guides what to study next.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Start Onboarding
                  <ArrowRight className="w-4 h-4" />
                </button>
                {demoStudents[0] && (
                  <button
                    onClick={() => onSelectStudent(demoStudents[0].id)}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Explore Class 10 Demo
                  </button>
                )}
              </div>

              <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                  Fictional Demo Profiles (separate from real student accounts)
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {demoStudents.map((stu) => (
                    <button
                      key={stu.id}
                      onClick={() => onSelectStudent(stu.id)}
                      className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {stu.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {stu.educationLevel} · {stu.streamOrBranch || stu.boardOrUniversity}
                      </div>
                      <div className="text-xs font-medium text-blue-700 dark:text-blue-400 mt-2.5 inline-flex items-center gap-1">
                        Open workspace <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                <img
                  src={HERO_STUDY_IMAGE}
                  alt="Minimalist sunlit study desk with mathematics diagrams and analytical tablet"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex items-end p-6 lg:p-8">
                  <div className="text-white space-y-2 max-w-md">
                    <p className="text-xs font-medium text-teal-300">
                      Diagnostic Intelligence Engine
                    </p>
                    <p className="font-display text-lg font-semibold leading-snug">
                      Every question targets maximum information gain — pairing predicted accuracy
                      with distractor-level misconception detection.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-14 pt-8 border-t border-slate-200 dark:border-slate-800">
            <div>
              <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                2PL IRT
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Predicts response probability before each question is answered.
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                Fisher Info
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Selects the single most informative question per student state.
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                OCR Ready
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Extract upcoming chapters from syllabus photos with Tesseract.js.
              </p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                Pre-K → B.Tech
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Supports custom boards, streams, branches, and subjects offline.
              </p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-3xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => {
            if (startAtForm && onCancel) {
              onCancel();
            } else {
              setStep('welcome');
            }
          }}
          className="cursor-pointer"
        >
          <EscoreLogo />
        </button>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          Step {step} of 3
        </span>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          {/* Progress indicator */}
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-colors ${
                  step >= n ? 'bg-blue-700' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Tell us about the learner
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  We collect only the academic context needed to calibrate difficulty and lessons.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Display name or nickname
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ananya Sharma"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Education level
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {EDUCATION_LEVEL_OPTIONS.map((lvl) => (
                    <button
                      type="button"
                      key={lvl}
                      onClick={() => handleLevelChange(lvl)}
                      className={`px-3 py-2.5 text-xs sm:text-sm font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        educationLevel === lvl
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-600 text-blue-800 dark:text-blue-200'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Board or university (optional)
                  </label>
                  <input
                    type="text"
                    value={boardOrUniversity}
                    onChange={(e) => setBoardOrUniversity(e.target.value)}
                    placeholder="e.g., CBSE, ICSE, State Board, JNTU"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Semester or academic year
                  </label>
                  <input
                    type="text"
                    value={semesterOrYear}
                    onChange={(e) => setSemesterOrYear(e.target.value)}
                    placeholder={isBTech ? 'e.g., Semester 4' : 'e.g., 2026–27'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {(isIntermediate || isBTech) && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {isBTech ? 'Branch' : 'Stream'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(isBTech ? BRANCH_OPTIONS : STREAM_OPTIONS).map((opt) => (
                      <button
                        type="button"
                        key={opt}
                        onClick={() => setStreamOrBranch(opt)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                          streamOrBranch === opt
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Choose your subjects
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Pick from suggested subjects for {educationLevel}, or add any custom subject from
                  your syllabus.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {Array.from(
                  new Set([
                    ...(DEFAULT_SUBJECTS_BY_LEVEL[educationLevel] ?? []),
                    ...subjects,
                  ]),
                ).map((sub) => {
                  const selected = subjects.includes(sub);
                  return (
                    <button
                      type="button"
                      key={sub}
                      onClick={() => toggleSubject(sub)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-600 text-blue-800 dark:text-blue-200'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {selected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      {sub}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSubject();
                    }
                  }}
                  placeholder="Add custom subject (e.g., Telugu, Discrete Math)"
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addCustomSubject}
                  className="px-4 py-2.5 text-sm font-medium bg-slate-900 dark:bg-slate-700 text-white rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Add
                </button>
              </div>

              {subjects.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    Selected ({subjects.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((sub) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md"
                      >
                        {sub}
                        <button
                          type="button"
                          onClick={() => toggleSubject(sub)}
                          aria-label={`Remove ${sub}`}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Set your study pace
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Your daily plan and exam countdown will fit inside this window.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Preferred study language
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="English">English</option>
                    <option value="Telugu">Telugu (తెలుగు)</option>
                    <option value="Hindi">Hindi (हिन्दी)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Daily study time: <span className="font-mono tabular-nums">{dailyStudyMinutes} min</span>
                  </label>
                  <input
                    type="range"
                    min={15}
                    max={180}
                    step={15}
                    value={dailyStudyMinutes}
                    onChange={(e) => setDailyStudyMinutes(Number(e.target.value))}
                    className="w-full accent-blue-700 mt-2"
                  />
                  <div className="flex justify-between text-xs text-slate-400 mt-1 tabular-nums">
                    <span>15 min</span>
                    <span>90 min</span>
                    <span>180 min</span>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Upcoming exam name (optional)
                  </label>
                  <input
                    type="text"
                    value={upcomingExamName}
                    onChange={(e) => setUpcomingExamName(e.target.value)}
                    placeholder="e.g., Term 2 Final Exam"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Upcoming exam date (optional)
                  </label>
                  <input
                    type="date"
                    value={upcomingExamDate}
                    onChange={(e) => setUpcomingExamDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Preferred learning style
                  </label>
                  <select
                    value={learningStyle}
                    onChange={(e) => setLearningStyle(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option>Visual &amp; Worked Examples</option>
                    <option>Practice-First</option>
                    <option>Step-by-Step Explanations</option>
                    <option>Quick Revision Notes</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Describe a learning difficulty (optional)
                  </label>
                  <input
                    type="text"
                    value={initialDifficulty}
                    onChange={(e) => setInitialDifficulty(e.target.value)}
                    placeholder="In your own words (optional — you can also add this later)"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={goToSyllabusUpload}
                  onChange={(e) => setGoToSyllabusUpload(e.target.checked)}
                  className="accent-blue-700 w-4 h-4"
                />
                Take me straight to upload or enter my syllabus after creating my profile
              </label>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (step === 1) {
                  if (startAtForm && onCancel) {
                    onCancel();
                  } else {
                    setStep('welcome');
                  }
                } else {
                  setStep(step === 2 ? 1 : 2);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !name.trim()) {
                    setError('Please enter a display name or nickname to continue.');
                    return;
                  }
                  if (step === 2 && subjects.length === 0) {
                    setError('Select at least one subject.');
                    return;
                  }
                  setError(null);
                  setStep(step === 1 ? 2 : 3);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {submitting ? 'Creating dashboard…' : 'Launch My Dashboard'}
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
