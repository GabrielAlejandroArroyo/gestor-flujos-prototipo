import { cookies, headers } from "next/headers";
import type { AppUserRow } from "@/lib/supabase/types";
import { findAppUserById, findAppUserByUsername, saveAppUser } from "@/lib/db/repository";
import { isPasswordHash, passwordForStorage, verifyPassword } from "@/lib/auth/password";
import { openSessionCookieValue, sealSessionCookieValue } from "@/lib/auth/session-cookie";

const COOKIE_NAME = "gestor_mock_session";

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  /** Stored in cookie for convenience; authoritative value comes from DB on read. */
  clientId?: string;
}

export async function loginWithPassword(
  username: string,
  password: string,
): Promise<{ user?: SessionUser; error?: string }> {
  const user = await findAppUserByUsername(username);
  if (!user || !user.active || !user.login_allowed) {
    return { error: "Usuario o contraseña incorrectos." };
  }
  if (!(await verifyPassword(password, user.password))) {
    return { error: "Usuario o contraseña incorrectos." };
  }
  if (!isPasswordHash(user.password)) {
    await saveAppUser({ ...user, password: await passwordForStorage(password) });
  }
  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      clientId: user.client_id,
    },
  };
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

/** HTTPS behind a proxy (Vercel) is always Secure; plain HTTP on localhost must not be. */
async function isSecureRequest(): Promise<boolean> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  if (proto?.startsWith("https")) return true;
  if (proto === "http") return false;
  if (LOCAL_HOST.test((h.get("host") ?? "").toLowerCase())) return false;
  return process.env.NODE_ENV === "production";
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const jar = await cookies();
  const payload = JSON.stringify(user);
  jar.set(COOKIE_NAME, sealSessionCookieValue(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  try {
    const opened = openSessionCookieValue(raw);
    if (!opened) return null;
    const parsed = JSON.parse(opened) as SessionUser;
    const row = await findAppUserById(parsed.id);
    if (!row?.active || !row.login_allowed) return null;
    if (parsed.clientId && parsed.clientId !== row.client_id) return null;
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      clientId: row.client_id,
    };
  } catch {
    return null;
  }
}

export async function getSessionAppUser(): Promise<AppUserRow | null> {
  const session = await getSessionUser();
  if (!session) return null;
  return findAppUserById(session.id);
}
