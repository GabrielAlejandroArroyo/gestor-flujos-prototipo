import { createHmac, timingSafeEqual } from "node:crypto";

/** Demo-only signing material for the prototype cookie session (not a production secret). */
const DEMO_SESSION_HMAC_KEY = "gestor-prototype-session-signing-v1";

function hmac(data: string): Buffer {
  return createHmac("sha256", DEMO_SESSION_HMAC_KEY).update(data, "utf8").digest();
}

export function sealSessionCookieValue(payloadJson: string): string {
  const payloadB64 = Buffer.from(payloadJson, "utf8").toString("base64url");
  const sig = hmac(payloadB64).toString("base64url");
  return `${payloadB64}.${sig}`;
}

export function openSessionCookieValue(sealed: string): string | null {
  const dot = sealed.lastIndexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = sealed.slice(0, dot);
  const sigB64 = sealed.slice(dot + 1);
  let expected: Buffer;
  let actual: Buffer;
  try {
    expected = hmac(payloadB64);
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