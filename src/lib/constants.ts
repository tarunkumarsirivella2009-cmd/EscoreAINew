import type { EducationLevel, MasteryStatus } from '../types/escore.ts';

export const EDUCATION_LEVEL_OPTIONS: EducationLevel[] = [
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

export const STREAM_OPTIONS = ['MPC', 'BiPC', 'CEC', 'MEC', 'Custom Stream'];
export const BRANCH_OPTIONS = ['CSE', 'AI & ML', 'IT', 'ECE', 'EEE', 'Mechanical', 'Civil', 'Custom Branch'];

export const DEFAULT_SUBJECTS_BY_LEVEL: Record<EducationLevel, string[]> = {
  Preschool: ['Mathematics', 'Shapes & Colors', 'Rhymes & Language'],
  Kindergarten: ['Mathematics', 'English', 'General Awareness'],
  'Classes 1–5': ['Mathematics', 'English', 'Environmental Science', 'Regional Language'],
  'Classes 6–8': ['Mathematics', 'Science', 'English', 'Social Studies', 'Regional Language'],
  'Classes 9–10': ['Mathematics', 'Science', 'English', 'Social Studies', 'Regional Language'],
  'Intermediate 1st Year': ['Mathematics', 'Physics', 'Chemistry', 'English'],
  'Intermediate 2nd Year': ['Mathematics', 'Physics', 'Chemistry', 'English'],
  'B.Tech 1st Year': ['Engineering Mathematics', 'Programming in C', 'Engineering Physics', 'Data Structures'],
  'B.Tech 2nd Year': ['Data Structures', 'Operating Systems', 'DBMS', 'Engineering Mathematics'],
  'B.Tech 3rd Year': ['Computer Networks', 'Machine Learning', 'DBMS', 'Operating Systems'],
  'B.Tech 4th Year': ['Distributed Systems', 'Cloud Computing', 'Data Structures', 'DBMS'],
};

export function isYoungLearner(level: EducationLevel): boolean {
  return level === 'Preschool' || level === 'Kindergarten';
}

export function getMasteryStyle(status: MasteryStatus): {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
} {
  switch (status) {
    case 'Strong':
      return {
        bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        text: 'text-emerald-800 dark:text-emerald-300',
        border: 'border-emerald-200 dark:border-emerald-800',
        dot: 'bg-emerald-600',
        label: 'Strong',
      };
    case 'Proficient':
      return {
        bg: 'bg-teal-50 dark:bg-teal-950/50',
        text: 'text-teal-800 dark:text-teal-300',
        border: 'border-teal-200 dark:border-teal-800',
        dot: 'bg-teal-600',
        label: 'Proficient',
      };
    case 'Needs practice':
      return {
        bg: 'bg-amber-50 dark:bg-amber-950/50',
        text: 'text-amber-800 dark:text-amber-300',
        border: 'border-amber-200 dark:border-amber-800',
        dot: 'bg-amber-500',
        label: 'Needs practice',
      };
    case 'Weak':
      return {
        bg: 'bg-rose-50 dark:bg-rose-950/50',
        text: 'text-rose-800 dark:text-rose-300',
        border: 'border-rose-200 dark:border-rose-800',
        dot: 'bg-rose-600',
        label: 'Weak',
      };
    default:
      return {
        bg: 'bg-slate-100 dark:bg-slate-800/70',
        text: 'text-slate-600 dark:text-slate-300',
        border: 'border-slate-200 dark:border-slate-700',
        dot: 'bg-slate-400',
        label: 'Not assessed',
      };
  }
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const SAMPLE_SYLLABUS_IMAGE = '/src/assets/images/sample_syllabus_math_1797922466332.jpg';
export const HERO_STUDY_IMAGE = '/src/assets/images/hero_escore_study_1797922466255.jpg';
export const LANDING_HERO_IMAGE = '/src/assets/images/escore_hero_editorial_1797951114330.jpg';
export const LANDING_DESK_IMAGE = '/src/assets/images/escore_journey_syllabus_1797951114625.jpg';
export const LANDING_STAGES_IMAGE = '/src/assets/images/escore_mastery_stages_1797951114209.jpg';
