import {
  clearLoginFailures,
  getClientIpFromRequest,
  isLoginRateLimitEnabled,
  isLoginRateLimited,
  recordFailedLogin,
} from "@/lib/auth/login-rate-limit";
import { loginWithPassword, setSessionCookie } from "@/lib/auth/session";
import { isSessionSecretReady, SESSION_SECRET_MIN_LENGTH } from "@/lib/auth/session-cookie";
import { NextResponse } from "next/server";

export async function POST(request: Request): Promise<NextResponse> {
  // Checked before touching credentials so a broken config never reveals which passwords are valid.
  if (!isSessionSecretReady()) {
    console.error(
      `[auth/login] SESSION_SECRET is missing or shorter than ${SESSION_SECRET_MIN_LENGTH} characters`,
    );
    return NextResponse.json(
      { error: "Configuración de sesión incompleta en el servidor." },
      { status: 503 },
    );
  }
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const username = body.username ?? "";
    const password = body.password ?? "";
    const clientIp = getClientIpFromRequest(request);
    if (isLoginRateLimitEnabled() && isLoginRateLimited(clientIp, username)) {
      return NextResponse.json(
        { error: "Demasiados intentos. Probá de nuevo en unos minutos." },
        { status: 429 },
      );
    }
    const result = await loginWithPassword(username, password);
    if (result.error || !result.user) {
      if (isLoginRateLimitEnabled()) recordFailedLogin(clientIp, username);
      return NextResponse.json({ error: result.error ?? "Login fallido" }, { status: 401 });
    }
    if (isLoginRateLimitEnabled()) clearLoginFailures(clientIp, username);
    await setSessionCookie(result.user);
    return NextResponse.json({ user: result.user });
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json({ error: "No se pudo iniciar sesión." }, { status: 500 });
  }
}
