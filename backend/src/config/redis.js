import Redis from 'ioredis';
import { env } from './env.js';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
  retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1000)),
});

redis.on('error', (err) => {
  console.warn('[Redis] connection warning:', err.message);
});

export async function getCached(key) {
  try {
    if (redis.status !== 'ready') return null;
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setCached(key, value, ttlSeconds = 30) {
  try {
    if (redis.status !== 'ready') return;
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Ignore cache write failures
  }
}

export async function invalidateCachePrefix(prefix) {
  try {
    if (redis.status !== 'ready') return;
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch {
    // Ignore cache invalidation failures
  }
}
