import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AI_MODE: z.enum(['auto', 'online', 'offline']).default('auto'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  VOYAGE_API_KEY: z.string().optional(),
  EMBEDDING_PROVIDER: z.enum(['openai', 'voyage']).default('openai'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  OLLAMA_API_KEY: z.string().optional(),
  OLLAMA_CHAT_MODEL: z.string().default('llama3.2:3b'),
  OLLAMA_EMBED_MODEL: z.string().default('bge-small-en-v1.5'),
  WHISPER_CLI_PATH: z.string().default('whisper-cli'),
  WHISPER_MODEL_PATH: z.string().default('/models/ggml-base.en.bin'),
});

export const env = envSchema.parse(process.env);
