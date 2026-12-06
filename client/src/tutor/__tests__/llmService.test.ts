import { describe, expect, it, vi } from 'vitest';
import type { LlmAdapter, TutorMessage } from '../types';
import { createOpenAiCompatibleAdapter, sendTutorMessage } from '../services/llmService';
import { exportCircuitSnapshot } from '../services/snapshotExporter';
import { buildTutorSystemPrompt } from '../services/tutorPrompt';
import { detectCircuitMistakes } from '../rules/mistakeDetector';

describe('buildTutorSystemPrompt', () => {
  it('includes HandsOnHub inventory, step-by-step check-in, and detected issues', () => {
    const snapshot = exportCircuitSnapshot(
      [
        {
          id: 'bat_1',
          kind: 'battery',
          rotation: 0,
          flipH: false,
          leads: {
            '+': { kind: 'terminal', strip: 'upper', col: 2, row: 'a' },
            '-': { kind: 'terminal', strip: 'upper', col: 5, row: 'a' },
          },
          props: { voltage: 9, label: 'BAT1' },
        },
        {
          id: 'led_1',
          kind: 'led',
          rotation: 0,
          flipH: false,
          leads: {
            '+': { kind: 'terminal', strip: 'upper', col: 2, row: 'b' },
            '-': { kind: 'terminal', strip: 'upper', col: 5, row: 'b' },
          },
          props: { color: 'red', label: 'D1' },
        },
      ],
      [],
      null,
    );
    const issues = detectCircuitMistakes(snapshot);
    const prompt = buildTutorSystemPrompt(snapshot, issues, "Learn Ohm's Law");

    expect(prompt).toContain('Available HandsOnHub components ONLY');
    expect(prompt).toContain('pins:');
    expect(prompt).toContain('PLAIN TEXT ONLY');
    expect(prompt).toContain('Have you done this?');
    expect(prompt).toContain('Why this?');
    expect(prompt).toContain('NEVER use "..."');
    expect(prompt).toContain("Learn Ohm's Law");
    expect(prompt).toContain('led-no-resistor');
    expect(prompt).toContain('missing-ground');
    expect(prompt).toContain('BAT1');
  });
});

describe('sendTutorMessage', () => {
  it('sends system prompt, history, and user message to mocked LLM adapter', async () => {
    const mockAdapter: LlmAdapter = {
      complete: vi.fn(async () => 'Check LED D1 at b2 — what happens if current is not limited?'),
    };

    const snapshot = exportCircuitSnapshot([], [], null);
    const history: TutorMessage[] = [
      { id: 'm1', role: 'user', content: 'Hi', timestamp: '2026-12-06T00:00:00Z' },
    ];

    const reply = await sendTutorMessage({
      history,
      userMessage: 'Why is my LED unsafe?',
      snapshot,
      issues: [],
      lessonGoal: "Learn Ohm's Law",
      adapter: mockAdapter,
      model: 'test-model',
    });

    expect(reply).toContain('LED D1');
    expect(mockAdapter.complete).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(mockAdapter.complete).mock.calls[0][0];
    expect(callArg.model).toBe('test-model');
    expect(callArg.messages[0].role).toBe('system');
    expect(callArg.messages[1]).toEqual({ role: 'user', content: 'Hi' });
    expect(callArg.messages[2]).toEqual({ role: 'user', content: 'Why is my LED unsafe?' });
  });
});

describe('createOpenAiCompatibleAdapter', () => {
  it('throws a clear error when API key is missing', async () => {
    const adapter = createOpenAiCompatibleAdapter({
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'llama-3.3-70b-versatile',
      apiKey: '',
    });

    await expect(
      adapter.complete({ model: 'llama-3.3-70b-versatile', messages: [] }),
    ).rejects.toThrow('VITE_LLM_API_KEY');
  });

  it('parses response content from fetch', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: 'Try adding a resistor in series.' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    const adapter = createOpenAiCompatibleAdapter(
      {
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        model: 'llama-3.3-70b-versatile',
        apiKey: 'test-key',
      },
      mockFetch,
    );

    const result = await adapter.complete({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: 'Help' }],
    });

    expect(result).toBe('Try adding a resistor in series.');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
