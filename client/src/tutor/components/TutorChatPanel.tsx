import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Send, Sparkles } from 'lucide-react';
import type { PlacedComponent, SimulationResult, Wire } from '../../features/ec-simulator/types';
import { detectCircuitMistakes } from '../rules/mistakeDetector';
import { sendTutorMessage } from '../services/llmService';
import { exportCircuitSnapshot } from '../services/snapshotExporter';
import type { LlmAdapter, TutorLogEvent, TutorMessage } from '../types';

const HISTORY_STORAGE_KEY = 'handsonhub.tutor.messages';
const GOAL_STORAGE_KEY = 'handsonhub.tutor.goal';

function loadStoredMessages(): TutorMessage[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TutorMessage[]) : [];
  } catch {
    return [];
  }
}

function loadStoredGoal(): string {
  try {
    return window.localStorage.getItem(GOAL_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export interface TutorChatPanelProps {
  components: readonly PlacedComponent[];
  wires: readonly Wire[];
  simResult: SimulationResult | null;
  onLogTutorEvent?: (event: TutorLogEvent) => void;
  adapter?: LlmAdapter;
}

export const TutorChatPanel: React.FC<TutorChatPanelProps> = ({
  components,
  wires,
  simResult,
  onLogTutorEvent,
  adapter,
}) => {
  const [lessonGoal, setLessonGoal] = useState<string>(loadStoredGoal);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<TutorMessage[]>(loadStoredMessages);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage quota / restricted environment errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GOAL_STORAGE_KEY, lessonGoal);
    } catch {
      // Ignore storage quota / restricted environment errors
    }
  }, [lessonGoal]);

  const snapshot = useMemo(
    () => exportCircuitSnapshot(components, wires, simResult),
    [components, wires, simResult],
  );

  const issues = useMemo(() => detectCircuitMistakes(snapshot), [snapshot]);

  const handleReset = () => {
    setMessages([]);
    setError(null);
    setInput('');
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const submitMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const now = new Date().toISOString();
    const userMsg: TutorMessage = {
      id: `tutor_user_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: now,
    };

    const detectedIssueIds = issues.map((i) => i.id);
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setIsLoading(true);

    onLogTutorEvent?.({
      role: 'user',
      message: trimmed,
      lessonGoal: lessonGoal.trim(),
      detectedIssueIds,
      timestamp: now,
    });

    try {
      const reply = await sendTutorMessage({
        history: messages,
        userMessage: trimmed,
        snapshot,
        issues,
        lessonGoal,
        adapter,
      });

      const assistantTime = new Date().toISOString();
      const assistantMsg: TutorMessage = {
        id: `tutor_assistant_${Date.now()}`,
        role: 'assistant',
        content: reply,
        timestamp: assistantTime,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      onLogTutorEvent?.({
        role: 'assistant',
        message: reply,
        lessonGoal: lessonGoal.trim(),
        detectedIssueIds,
        timestamp: assistantTime,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach AI Tutor.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage(input);
  };

  return (
    <div className="flex h-full flex-col bg-[var(--ecs-surface-1)] text-[var(--ecs-text)] transition-colors duration-150">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--ecs-border)] px-3 py-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-sm">
          <Sparkles size={15} className="text-[var(--ecs-accent)]" />
          <span>AI Guided Tutor</span>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--ecs-text-2)] transition-colors duration-150 hover:bg-[var(--ecs-surface-3)] hover:text-[var(--ecs-text)]"
          title="Clear tutor conversation"
          aria-label="Reset conversation"
        >
          <RotateCcw size={12} />
          <span>Reset</span>
        </button>
      </div>

      {/* Lesson Goal & Live Issue Badge */}
      <div className="space-y-2.5 border-b border-[var(--ecs-border)] px-3 py-2.5">
        <div>
          <label
            htmlFor="tutor-lesson-goal"
            className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-[var(--ecs-text-3)]"
          >
            Lesson Goal
          </label>
          <input
            id="tutor-lesson-goal"
            type="text"
            value={lessonGoal}
            onChange={(e) => setLessonGoal(e.target.value)}
            placeholder="e.g., Learn Ohm's Law"
            className="w-full rounded-md border border-[var(--ecs-border-strong)] bg-[var(--ecs-surface-2)] px-2.5 py-1.5 text-xs transition-colors duration-150 focus:border-[var(--ecs-accent)] focus:outline-none"
          />
        </div>

        <div
          className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs ${
            issues.length > 0
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          }`}
          role="status"
          aria-label="Circuit safety status"
        >
          {issues.length > 0 ? (
            <>
              <AlertTriangle size={13} className="shrink-0" />
              <span>
                {issues.length} {issues.length === 1 ? 'issue' : 'issues'} detected:{' '}
                {issues[0].rule}
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 size={13} className="shrink-0" />
              <span>No wiring mistakes detected</span>
            </>
          )}
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {messages.length === 0 ? (
          <div className="rounded-md border border-dashed border-[var(--border-color,#d1d5db)] p-3 text-[var(--text-secondary,#6b7280)]">
            Set a lesson goal above and ask about your circuit. I will guide you step by step using
            HandsOnHub components, check your progress, and answer "Why this?" anytime.
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg px-3 py-2 leading-relaxed transition-colors duration-150 ${
                msg.role === 'user'
                  ? 'ml-6 bg-[var(--ecs-accent)] text-white shadow-sm'
                  : 'mr-4 border border-[var(--ecs-border)] bg-[var(--ecs-surface-2)]'
              }`}
            >
              <div className="mb-0.5 text-[10px] font-semibold uppercase opacity-75">
                {msg.role === 'user' ? 'You' : 'Tutor'}
              </div>
              <div className="whitespace-pre-wrap">{msg.content}</div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="mr-4 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-black/5 px-3 py-2 text-xs italic opacity-75 dark:bg-white/5">
            Tutor is thinking...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}
      </div>

      {/* Input & Disclaimer */}
      <form
        onSubmit={handleSend}
        className="border-t border-[var(--border-color,#e5e7eb)] p-2.5 space-y-1.5"
      >
        {messages.some((m) => m.role === 'assistant') && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void submitMessage('Done')}
              className="rounded-md border border-[var(--ecs-accent)]/40 bg-[var(--ecs-accent-light)] px-2.5 py-1 text-[11px] font-medium text-[var(--ecs-accent)] transition-colors duration-150 hover:opacity-90 disabled:opacity-50"
            >
              Done, next step
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void submitMessage('Why this?')}
              className="rounded-md border border-[var(--ecs-border-strong)] bg-[var(--ecs-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--ecs-text-2)] transition-colors duration-150 hover:bg-[var(--ecs-surface-3)] hover:text-[var(--ecs-text)] disabled:opacity-50"
            >
              Why this?
            </button>
          </div>
        )}
        <div className="flex gap-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask for a hint or check your circuit..."
            aria-label="Message to AI Tutor"
            className="flex-1 rounded-md border border-[var(--ecs-border-strong)] bg-[var(--ecs-surface-2)] px-2.5 py-1.5 text-xs transition-colors duration-150 focus:border-[var(--ecs-accent)] focus:outline-none"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || input.trim().length === 0}
            aria-label="Send message"
            className="inline-flex items-center justify-center rounded-md bg-[var(--ecs-accent)] px-3 py-1.5 text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={13} />
          </button>
        </div>
        <p className="text-[10px] text-[var(--text-secondary,#6b7280)]">
          AI can make mistakes. Always verify voltages and currents in the Circuit Inspector.
        </p>
      </form>
    </div>
  );
};
