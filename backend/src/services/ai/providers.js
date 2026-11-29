import { env } from '../../config/env.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiProvider {
  constructor() {
    this.name = 'gemini';
    this.apiKey = env.GEMINI_API_KEY;
    this.model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  }

  isAvailable() {
    return Boolean(this.apiKey);
  }

  async answer({ messages, systemInstruction, tools = [] }) {
    if (!this.apiKey) throw new Error('GEMINI_API_KEY not configured');

    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : m.role === 'function' ? 'user' : 'user',
      parts: m.parts || [{ text: m.content || '' }],
    }));

    const body = {
      contents,
      ...(systemInstruction
        ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
        : {}),
      ...(tools.length > 0
        ? {
            tools: [
              {
                functionDeclarations: tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  parameters: t.parameters,
                })),
              },
            ],
          }
        : {}),
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    };

    const res = await fetch(
      `${GEMINI_BASE}/models/${this.model}:generateContent?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || `Gemini API error (${res.status})`);
    }

    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const functionCalls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
    const text = parts
      .filter((p) => p.text)
      .map((p) => p.text)
      .join('\n');

    return {
      provider: this.name,
      model: this.model,
      text,
      functionCalls,
      rawParts: parts,
    };
  }

  async summarize(text, instruction = 'Summarize concisely with key action items.') {
    const res = await this.answer({
      systemInstruction: instruction,
      messages: [{ role: 'user', content: text }],
    });
    return res.text;
  }

  async embed(text) {
    if (!this.apiKey) throw new Error('GEMINI_API_KEY not configured');
    const res = await fetch(
      `${GEMINI_BASE}/models/text-embedding-004:embedContent?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text }] },
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Gemini embed error');
    return data.embedding?.values || [];
  }

  async transcribe() {
    throw new Error('Use Whisper.cpp or Gemini audio upload in Phase 3');
  }
}

export class OllamaProvider {
  constructor() {
    this.name = 'ollama';
    this.baseUrl = env.OLLAMA_BASE_URL;
    this.apiKey = env.OLLAMA_API_KEY;
    this.model = env.OLLAMA_CHAT_MODEL;
    this.embedModel = env.OLLAMA_EMBED_MODEL;
  }

  async isReachable() {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        headers: this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {},
        signal: AbortSignal.timeout(1500),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async answer({ messages, systemInstruction }) {
    const chatMessages = [
      ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
      ...messages.map((m) => ({
        role: m.role === 'model' ? 'assistant' : m.role,
        content: m.content || m.parts?.map((p) => p.text).join('\n') || '',
      })),
    ];

    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        messages: chatMessages,
        stream: false,
      }),
    });

    if (!res.ok) throw new Error(`Ollama error (${res.status})`);
    const data = await res.json();
    return {
      provider: this.name,
      model: this.model,
      text: data.message?.content || '',
      functionCalls: [],
      rawParts: [{ text: data.message?.content || '' }],
    };
  }

  async summarize(text, instruction = 'Summarize concisely.') {
    const res = await this.answer({
      systemInstruction: instruction,
      messages: [{ role: 'user', content: text }],
    });
    return res.text;
  }

  async embed(text) {
    const res = await fetch(`${this.baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.embedModel, prompt: text }),
    });
    if (!res.ok) throw new Error(`Ollama embed error (${res.status})`);
    const data = await res.json();
    return data.embedding || [];
  }

  async transcribe() {
    throw new Error('Local Whisper.cpp transcription configured in Phase 3');
  }
}

export const geminiProvider = new GeminiProvider();
export const ollamaProvider = new OllamaProvider();

export async function getActiveProvider() {
  if (env.AI_MODE === 'offline') {
    return ollamaProvider;
  }
  if (geminiProvider.isAvailable()) {
    return geminiProvider;
  }
  return ollamaProvider;
}
