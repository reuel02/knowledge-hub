import { AppError } from "@/lib/supabase/server";

interface BucketEntry {
  timestamps: number[];
}

const RATE_BUCKETS = new Map<string, BucketEntry>();

export interface RateLimitConfig {
  bucketKey: string;
  limit: number;
  windowMs: number;
}

/**
 * Lightweight per-user sliding-window rate limiter protecting `/api/ai/*` endpoints
 * from accidental tight loops or burst double-submits.
 */
export function enforceRateLimit(
  userId: string,
  config: RateLimitConfig,
): void {
  const key = `${userId}:${config.bucketKey}`;
  const now = Date.now();
  const cutoff = now - config.windowMs;

  const existing = RATE_BUCKETS.get(key);
  const active = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (active.length >= config.limit) {
    throw new AppError(
      "Too many AI requests in a short window. Wait a few seconds and try again.",
      429,
      "AI_RATE_LIMITED",
    );
  }

  active.push(now);
  RATE_BUCKETS.set(key, { timestamps: active });
}
