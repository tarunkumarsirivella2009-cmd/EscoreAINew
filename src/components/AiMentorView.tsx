import { useState } from 'react';
import {
  Flag,
  Heart,
  MessageSquare,
  Send,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { DashboardPayload, MentorMode } from '../types/escore.ts';
import { api } from '../lib/api.ts';

interface AiMentorViewProps {
  data: DashboardPayload;
  onDataChanged: () => Promise<void>;
}

const MODE_OPTIONS: Array<{
  id: MentorMode;
  label: string;
  desc: string;
  icon: typeof UserCheck;
}> = [
  {
    id: 'teacher',
    label: 'Teacher Mode',
    desc: 'Structured explanations, worked examples, and step-by-step solutions.',
    icon: UserCheck,
  },
  {
    id: 'parent',
    label: 'Parent Mode',
    desc: 'Supportive encouragement, study discipline, and calm progress summaries.',
    icon: Heart,
  },
  {
    id: 'friend',
    label: 'Friend Mode',
    desc: 'Friendly, approachable analogies with solid academic accuracy.',
    icon: Users,
  },
];

const QUICK_ACTIONS = [
  'Explain this topic',
  'Explain in simpler words',
  'Give another example',
  'Generate practice questions',
  'Explain my mistakes',
  'Create revision notes',
  'Teach me step by step',
];

export function AiMentorView({ data, onDataChanged }: AiMentorViewProps) {
  const [mode, setMode] = useState<MentorMode>('teacher');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    data.weakTopics[0]?.topicId ?? data.topicMasteries[0]?.topicId ?? '',
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useOfflineMode, setUseOfflineMode] = useState(!data.aiConfigured);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setSending(true);
    setError(null);
    setInput('');
    try {
      await api.sendMentorMessage({
        studentId: data.student.id,
        mode,
        prompt: clean,
        topicId: selectedTopicId || null,
        useOfflineFallback: useOfflineMode || !data.aiConfigured,
      });
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message to AI Mentor.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            {data.aiConfigured && !useOfflineMode
              ? 'Live AI Tutoring · Powered server-side'
              : 'Offline Curated Guide Mode · Works without an API key'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
            AI Academic Mentor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Adapts to your education level ({data.student.educationLevel}), weak topics, and recent mistakes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.aiConfigured && (
            <button
              onClick={() => setUseOfflineMode((prev) => !prev)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:border-blue-500 cursor-pointer"
            >
              {useOfflineMode ? 'Switch to Live AI' : 'Use Offline Guide'}
            </button>
          )}
          {data.mentorMessages.length > 0 && (
            <button
              onClick={async () => {
                await api.clearMentorChat(data.student.id);
                await onDataChanged();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear chat
            </button>
          )}
        </div>
      </div>

      {/* Mode Selector */}
      <div className="grid sm:grid-cols-3 gap-3">
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              onClick={() => setMode(opt.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-gradient-to-br from-blue-50 to-violet-50 dark:from-blue-950/50 dark:to-violet-950/40 border-violet-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Icon className={`w-4 h-4 ${active ? 'text-violet-700 dark:text-violet-400' : 'text-slate-400'}`} />
                {opt.label}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {opt.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Topic Context + Quick Actions */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
            Topic context:
          </label>
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            className="flex-1 max-w-sm px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">General Academic DNA &amp; Weaknesses</option>
            {data.topicMasteries.map((tm) => (
              <option key={tm.topicId} value={tm.topicId}>
                {tm.subject} — {tm.topicName} ({tm.weightedMastery !== null ? `${tm.weightedMastery}%` : 'unassessed'})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((qa) => (
            <button
              key={qa}
              disabled={sending}
              onClick={() => sendPrompt(qa)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-800 dark:hover:text-blue-300 rounded-lg transition-colors cursor-pointer"
            >
              {qa}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Conversation History */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-h-[360px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[480px]">
          {data.mentorMessages.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-4">
              <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Ask your mentor anything about your topics or mistakes
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Try clicking “Explain my mistakes” or “Teach me step by step” above. No personal email or private identity details are sent to external services.
              </p>
            </div>
          ) : (
            data.mentorMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1.5 ${
                    msg.role === 'user'
                      ? 'bg-[#0F172A] dark:bg-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="capitalize">
                        {msg.mode} mode ·{' '}
                        {msg.source === 'gemini' ? 'AI-generated' : 'Curated offline guide'}
                        {msg.topicContext ? ` · ${msg.topicContext}` : ''}
                      </span>
                      <button
                        onClick={async () => {
                          await api.flagMentorMessage(msg.id, !msg.flaggedInaccurate);
                          await onDataChanged();
                        }}
                        title="Report inaccurate answer"
                        className={`inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer ${
                          msg.flaggedInaccurate ? 'text-rose-600 font-semibold' : ''
                        }`}
                      >
                        <Flag className="w-3 h-3" />
                        {msg.flaggedInaccurate ? 'Flagged' : 'Report'}
                      </button>
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="text-xs text-slate-500 italic">Thinking through your Academic DNA…</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask in ${mode} mode...`}
            className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
