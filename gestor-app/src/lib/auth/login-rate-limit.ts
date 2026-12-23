type Bucket = { failures: number; resetAtMs: number };

const buckets = new Map<string, Bucket>();

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Disabled on the Playwright dev server (separate process); enabled in production.
 * Set GESTOR_LOGIN_RATE_LIMIT=1 to exercise the limiter in-process during e2e.
 */
export function isLoginRateLimitEnabled(): boolean {
  if (process.env.GESTOR_LOGIN_RATE_LIMIT === "1") return true;
  return process.env.GESTOR_FORCE_MEMORY_DB !== "1";
}

function bucketKey(ip: string, username: string): string {
  return `${ip.trim().toLowerCase()}|${username.trim().toLocaleLowerCase("es")}`;
}

/** @internal reset for tests */
export function resetLoginRateLimitsForTests(): void {
  buckets.clear();
}

export function getClientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function isLoginRateLimited(ip: string, username: string): boolean {
  const key = bucketKey(ip, username);
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket) return false;
  if (now >= bucket.resetAtMs) {
    buckets.delete(key);
    return false;
  }
  return bucket.failures >= MAX_FAILURES;
}

export function recordFailedLogin(ip: string, username: string): void {
  const key = bucketKey(ip, username);
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAtMs) {
    buckets.set(key, { failures: 1, resetAtMs: now + WINDOW_MS });
    return;
  }
  bucket.failures += 1;
}

export function clearLoginFailures(ip: string, username: string): void {
  buckets.delete(bucketKey(ip, username));
}