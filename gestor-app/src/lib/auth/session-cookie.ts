import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_SECRET_MIN_LENGTH = 32;

const g = globalThis as typeof globalThis & { __gestorDevSessionSecret?: Buffer };

export class SessionSecretMissingError extends Error {
  constructor() {
    super(
      `SESSION_SECRET must be at least ${SESSION_SECRET_MIN_LENGTH} characters (required in production)`,
    );
    this.name = "SessionSecretMissingError";
  }
}

/**
 * Resolved at call time, never at import: `next build` runs with NODE_ENV=production and no
 * secrets. Outside production a random per-process secret is used when none is configured;
 * an explicitly configured secret must meet the minimum length in every environment.
 */
function resolveSessionSecret(): Buffer | string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured.length >= SESSION_SECRET_MIN_LENGTH ? configured : null;
  if (process.env.NODE_ENV === "production") return null;
  if (!g.__gestorDevSessionSecret) g.__gestorDevSessionSecret = randomBytes(32);
  return g.__gestorDevSessionSecret;
}

export function isSessionSecretReady(): boolean {
  return resolveSessionSecret() !== null;
}

function hmac(secret: Buffer | string, data: string): Buffer {
  return createHmac("sha256", secret).update(data, "utf8").digest();
}

export function sealSessionCookieValue(payloadJson: string): string {
  const secret = resolveSessionSecret();
  if (!secret) throw new SessionSecretMissingError();
  const payloadB64 = Buffer.from(payloadJson, "utf8").toString("base64url");
  const sig = hmac(secret, payloadB64).toString("base64url");
  return `${payloadB64}.${sig}`;
}

export function openSessionCookieValue(sealed: string): string | null {
  const secret = resolveSessionSecret();
  if (!secret) return null;
  const dot = sealed.lastIndexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = sealed.slice(0, dot);
  const sigB64 = sealed.slice(dot + 1);
  let expected: Buffer;
  let actual: Buffer;
  try {
    expected = hmac(secret, payloadB64);
    actual = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    return Buffer.from(payloadB64, "base64url").toString("utf8");
  } catch {
    return null;
  }
}
