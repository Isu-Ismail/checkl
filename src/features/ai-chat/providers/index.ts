/**
 * Chat providers shown in the provider dropdown. Several share the OpenAI-compatible
 * adapter and differ only by base URL. Default models: only where a safe default is
 * known (see each adapter); otherwise the user picks from the list loaded with their key.
 */
import { anthropicAdapter, ANTHROPIC_DEFAULT_MODEL } from './anthropic';
import { DEFAULT_MODEL as GEMINI_DEFAULT_MODEL, GEMINI_KEY_URL, geminiAdapter } from './gemini';
import { openaiAdapter } from './openai';
import type { ApiKind, ProviderAdapter } from './types';

export type ProviderId = 'gemini' | 'anthropic' | 'openai' | 'openrouter' | 'groq' | 'ollama' | 'custom';

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  kind: ApiKind;
  /** default API base URL (OpenAI-compatible); '' = user must enter one */
  baseUrl: string;
  /** the user may change the base URL */
  editableUrl: boolean;
  /** a key is required (local servers usually need none) */
  needsKey: boolean;
  keyUrl?: string;
  keyPlaceholder: string;
  defaultModel: string;
  note?: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    kind: 'gemini',
    baseUrl: '',
    editableUrl: false,
    needsKey: true,
    keyUrl: GEMINI_KEY_URL,
    keyPlaceholder: 'AIza…',
    defaultModel: GEMINI_DEFAULT_MODEL,
    note: 'Free tier available in Google AI Studio.',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    kind: 'anthropic',
    baseUrl: '',
    editableUrl: false,
    needsKey: true,
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyPlaceholder: 'sk-ant-…',
    defaultModel: ANTHROPIC_DEFAULT_MODEL,
    note: 'Pay as you go. A Claude.ai subscription is not an API key.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    editableUrl: false,
    needsKey: true,
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-…',
    defaultModel: '',
    note: 'Pay as you go. A ChatGPT subscription is not an API key.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (many models)',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    editableUrl: false,
    needsKey: true,
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-…',
    defaultModel: '',
    note: 'One key for models from many companies. Pick one that supports tool calling.',
  },
  {
    id: 'groq',
    label: 'Groq',
    kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    editableUrl: false,
    needsKey: true,
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_…',
    defaultModel: '',
    note: 'Very fast. Free tier available.',
  },
  {
    id: 'ollama',
    label: 'Ollama (on this computer)',
    kind: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    editableUrl: true,
    needsKey: false,
    keyPlaceholder: '(not needed)',
    defaultModel: '',
    note: 'Runs models locally. Allow this site with OLLAMA_ORIGINS, and pick a model with tool support.',
  },
  {
    id: 'custom',
    label: 'Other (OpenAI-compatible)',
    kind: 'openai',
    baseUrl: '',
    editableUrl: true,
    needsKey: false,
    keyPlaceholder: 'API key, if the service needs one',
    defaultModel: '',
    note: 'LM Studio, Together, Mistral, DeepSeek … any service with an OpenAI-style /chat/completions API.',
  },
];

export const ADAPTERS: Record<ApiKind, ProviderAdapter> = {
  gemini: geminiAdapter,
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
};

export function providerInfo(id: string): ProviderInfo {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}
