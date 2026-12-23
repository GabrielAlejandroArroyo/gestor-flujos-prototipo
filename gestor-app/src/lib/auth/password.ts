import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** Prefix for stored passwords: `scrypt$N$r$p$saltB64$hashB64` */
const HASH_PREFIX = "scrypt$";
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;
const SALT_LEN = 16;

const SCRYPT_OPTS = { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P };

export function isPasswordHash(stored: string): boolean {
  return stored.startsWith(HASH_PREFIX);
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const derived = scryptSync(plain, salt, KEY_LEN, SCRYPT_OPTS);
  return `${HASH_PREFIX}${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (!isPasswordHash(stored)) {
    if (plain.length !== stored.length) return false;
    return timingSafeEqual(Buffer.from(plain, "utf8"), Buffer.from(stored, "utf8"));
  }
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (expected.length !== KEY_LEN) return false;
  const derived = scryptSync(plain, salt, KEY_LEN, { N: n, r, p });
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/** Hash plaintext passwords; leave existing hashes unchanged. */
export async function passwordForStorage(value: string): Promise<string> {
  if (!value) return value;
  if (isPasswordHash(value)) return value;
  return hashPassword(value);
}