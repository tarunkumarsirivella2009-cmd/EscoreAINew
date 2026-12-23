import { GoogleGenAI } from '@google/genai';
import type {
  DetectedMisconceptionSummary,
  MentorMode,
  Student,
  Topic,
  TopicMastery,
} from '../src/types/escore.ts';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.trim() || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() && key !== 'MY_GEMINI_API_KEY');
}

function buildModeInstruction(mode: MentorMode, student: Student): string {
  const ageStyle =
    student.educationLevel === 'Preschool' || student.educationLevel === 'Kindergarten'
      ? 'Use very short, warm, concrete sentences suitable for a young child with simple real-world examples.'
      : student.educationLevel.startsWith('B.Tech')
      ? 'Use crisp, technically accurate undergraduate engineering explanations with clear notation and intuition.'
      : 'Use clear, structured, encouraging explanations suitable for a school/intermediate learner.';

  if (mode === 'parent') {
    return [
      'You are the ESCORE Academic Mentor operating in Parent Mode (a supportive mentor voice — never claim to be the student’s actual parent).',
      'Focus on warm encouragement, calm study discipline, realistic progress summaries, and practical daily routines.',
      ageStyle,
      'Keep replies concise (3–6 short sentences or bullet steps). Never shame low marks.',
    ].join(' ');
  }

  if (mode === 'friend') {
    return [
      'You are the ESCORE Academic Mentor operating in Friend Mode.',
      'Be approachable, encouraging, and conversational while maintaining 100% academic accuracy and healthy boundaries.',
      ageStyle,
      'Use everyday analogies and end with one quick check-for-understanding question when helpful.',
    ].join(' ');
  }

  return [
    'You are the ESCORE Academic Mentor operating in Teacher Mode.',
    'Explain concepts clearly with structured steps: intuition, concise rule/formula, worked example, and one common misconception to avoid.',
    ageStyle,
    'Never fabricate grades or claim mastery without assessment evidence.',
  ].join(' ');
}

export function buildCuratedOfflineReply(params: {
  prompt: string;
  mode: MentorMode;
  student: Student;
  weakTopics: TopicMastery[];
  misconceptions: DetectedMisconceptionSummary[];
  activeTopic?: Topic | null;
}): string {
  const { prompt, mode, student, weakTopics, misconceptions, activeTopic } = params;
  const lower = prompt.toLowerCase();
  const topWeak = weakTopics[0];
  const topMisc = misconceptions[0];

  const opener =
    mode === 'parent'
      ? `${student.name}, take one steady step at a time — steady effort beats cramming.`
      : mode === 'friend'
      ? `Hey ${student.name}! Let’s break this down simply together.`
      : `Let’s work through this systematically, ${student.name}.`;

  if (activeTopic && activeTopic.lesson) {
    if (lower.includes('example')) {
      return `${opener}\n\nWorked Example (${activeTopic.name}):\n${activeTopic.lesson.workedExample.prompt}\n${activeTopic.lesson.workedExample.steps
        .map((s, i) => `${i + 1}. ${s}`)
        .join('\n')}\nFinal Answer: ${activeTopic.lesson.workedExample.answer}`;
    }
    if (lower.includes('note') || lower.includes('revision') || lower.includes('summary')) {
      return `${opener}\n\nQuick Revision Notes — ${activeTopic.name}:\n• ${activeTopic.lesson.keyPoints.join(
        '\n• ',
      )}\n\nWatch out for: ${activeTopic.lesson.commonTrap}`;
    }
    if (lower.includes('simple') || lower.includes('explain') || lower.includes('step')) {
      return `${opener}\n\n${activeTopic.lesson.summary}\n\nKey steps to remember:\n${activeTopic.lesson.keyPoints
        .map((k, i) => `${i + 1}. ${k}`)
        .join('\n')}\n\nCommon trap: ${activeTopic.lesson.commonTrap}`;
    }
  }

  if (lower.includes('mistake') && topMisc) {
    return `${opener}\n\nYour most frequent pattern so far is "${topMisc.misconceptionName}" in ${topMisc.topicName} (seen ${topMisc.count}×).\n\nHow to fix it: ${topMisc.explanation}\n\nNext step: Open the ${topMisc.topicName} lesson, review the worked example, and try a 4-question retest in Mistake Notebook.`;
  }

  if (lower.includes('practice') || lower.includes('question')) {
    const focus = activeTopic?.name || topWeak?.topicName || student.subjects[0] || 'your selected topic';
    return `${opener}\n\nHere is a focused practice plan for ${focus}:\n1. Start a 4-question adaptive session inside Assessments.\n2. Try answering without hints first so your ability estimate (θ) calibrates accurately.\n3. If you miss a question, read the misconception diagnosis right away before advancing.`;
  }

  if (topWeak) {
    return `${opener}\n\nBased on your recorded Academic DNA, your highest-impact focus right now is **${topWeak.topicName}** (${topWeak.weightedMastery ?? 0}% recency-weighted mastery; ${topWeak.latestCorrect}/${topWeak.latestAttempts} recent correct).${
      topMisc
        ? `\n\nPrimary misconception to clear: ${topMisc.misconceptionName} — ${topMisc.explanation}`
        : ''
    }\n\nSuggested 20-minute routine:\n1. Read the short lesson and worked example.\n2. Attempt 4 adaptive practice questions.\n3. Mark the session done in your Study Planner.`;
  }

  return `${opener}\n\nI’m ready to help you across ${student.subjects.join(', ')}. Complete a quick diagnostic assessment first so I can pinpoint specific weak chapters and misconceptions from your real results.`;
}

export async function generateMentorResponse(params: {
  prompt: string;
  mode: MentorMode;
  student: Student;
  weakTopics: TopicMastery[];
  misconceptions: DetectedMisconceptionSummary[];
  activeTopic?: Topic | null;
  useOfflineFallback?: boolean;
}): Promise<{
  content: string;
  source: 'gemini' | 'curated_offline';
}> {
  const { prompt, mode, student, weakTopics, misconceptions, activeTopic, useOfflineFallback } = params;

  const ai = getGeminiClient();
  if (!ai || useOfflineFallback) {
    return {
      content: buildCuratedOfflineReply({
        prompt,
        mode,
        student,
        weakTopics,
        misconceptions,
        activeTopic,
      }),
      source: 'curated_offline',
    };
  }

  // Build anonymized academic context — no emails or PII sent externally
  const contextLines = [
    `Education Level: ${student.educationLevel}${student.streamOrBranch ? ` (${student.streamOrBranch})` : ''}`,
    `Subjects: ${student.subjects.join(', ')}`,
    `Preferred Language: ${student.preferredLanguage}`,
    `Daily Study Time: ${student.dailyStudyMinutes} minutes`,
    `Global Ability Estimate (theta): ${student.theta.toFixed(2)}`,
    weakTopics.length > 0
      ? `Weak/Needs Practice Topics: ${weakTopics
          .slice(0, 4)
          .map((t) => `${t.topicName} (${t.weightedMastery ?? 0}%, ${t.latestCorrect}/${t.latestAttempts} recent)`)
          .join('; ')}`
      : 'Weak Topics: Not enough diagnostic data yet.',
    misconceptions.length > 0
      ? `Recurring Misconceptions: ${misconceptions
          .slice(0, 3)
          .map((m) => `${m.misconceptionName} in ${m.topicName} (${m.count}x)`)
          .join('; ')}`
      : 'Recurring Misconceptions: None detected yet.',
  ];
  if (activeTopic) {
    contextLines.push(`Active Topic Context: ${activeTopic.subject} — ${activeTopic.name}`);
    if (activeTopic.lesson) {
      contextLines.push(`Lesson Summary: ${activeTopic.lesson.summary}`);
    }
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: buildModeInstruction(mode, student),
    input: `Learner Context (anonymized):\n${contextLines.join('\n')}\n\nStudent Question:\n${prompt}`,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Mentor service returned an empty response. Please try again.');
  }

  return {
    content: text,
    source: 'gemini',
  };
}
