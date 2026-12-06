import type {
  ChatCompletionMessage,
  ChatCompletionRequest,
  CircuitSnapshot,
  DetectedIssue,
  LlmAdapter,
  TutorMessage,
} from '../types';
import { buildTutorSystemPrompt } from './tutorPrompt';

export interface LlmConfig {
  endpoint: string;
  model: string;
  apiKey: string;
}

const DEFAULT_GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';

export function getLlmConfigFromEnv(): LlmConfig {
  const env = import.meta.env as Record<string, string | undefined>;
  return {
    endpoint: env.VITE_LLM_ENDPOINT?.trim() || DEFAULT_GROQ_ENDPOINT,
    model: env.VITE_LLM_MODEL?.trim() || DEFAULT_GROQ_MODEL,
    apiKey: env.VITE_LLM_API_KEY?.trim() || '',
  };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

export function createOpenAiCompatibleAdapter(
  config: LlmConfig,
  fetchFn: typeof fetch = fetch,
): LlmAdapter {
  return {
    async complete(request: ChatCompletionRequest): Promise<string> {
      if (!config.apiKey) {
        throw new Error(
          'Missing VITE_LLM_API_KEY. Set it in client/.env to enable the AI Tutor.',
        );
      }

      const response = await fetchFn(config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          temperature: request.temperature ?? 0.3,
          max_tokens: request.maxTokens ?? 2048,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;
      if (!response.ok) {
        const apiMessage = data.error?.message || `HTTP ${response.status}`;
        throw new Error(`AI Tutor request failed: ${apiMessage}`);
      }

      const rawContent = data.choices?.[0]?.message?.content?.trim();
      if (!rawContent) {
        throw new Error('AI Tutor returned an empty response.');
      }
      return rawContent.replace(/\*\*/g, '');
    },
  };
}

export interface SendTutorMessageParams {
  history: readonly TutorMessage[];
  userMessage: string;
  snapshot: CircuitSnapshot;
  issues: readonly DetectedIssue[];
  lessonGoal: string;
  adapter?: LlmAdapter;
  model?: string;
}

export async function sendTutorMessage(params: SendTutorMessageParams): Promise<string> {
  const config = getLlmConfigFromEnv();
  const adapter = params.adapter ?? createOpenAiCompatibleAdapter(config);
  const systemPrompt = buildTutorSystemPrompt(
    params.snapshot,
    params.issues,
    params.lessonGoal,
  );

  const messages: ChatCompletionMessage[] = [
    { role: 'system', content: systemPrompt },
    ...params.history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: params.userMessage },
  ];

  return adapter.complete({
    model: params.model ?? config.model,
    messages,
    temperature: 0.3,
    maxTokens: 2048,
  });
}
