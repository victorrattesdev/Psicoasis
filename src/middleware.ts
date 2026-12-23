import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

// Espelha AUTH_COOKIE de lib/auth-cookie.ts (middleware roda no Edge runtime;
// mantemos a dependência mínima para não arrastar imports server-only).
const AUTH_COOKIE = "psicoasis_token";

const getSecret = () => {
  const secret = process.env.JWT_SECRET ?? "";
  if (secret) return new TextEncoder().encode(secret);
  if (process.env.NODE_ENV !== "production") {
    return new TextEncoder().encode("dev-secret-change-me");
  }
  return null;
};

type Payload = { role?: "USER" | "ADMIN"; type?: "paciente" | "profissional" };

async function verify(token: string): Promise<Payload | null> {
  const secret = getSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    return payload as Payload;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  const payload = token ? await verify(token) : null;

  // Área administrativa exige sessão de ADMIN.
  const isAdminArea = pathname.startsWith("/dashboard/admin");

  if (!payload) {
    const url = req.nextUrl.clone();
    url.pathname = isAdminArea ? "/admin/login" : "/login";
    url.searchParams.set("next", pathname);
    // Limpa os cookies: se só o token venceu, a tela de login voltaria para cá em loop.
    const res = NextResponse.redirect(url);
    res.cookies.delete(AUTH_COOKIE);
    res.cookies.delete("psicoasis_user");
    return res;
  }

  if (isAdminArea && payload.role !== "ADMIN") {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Protege apenas as rotas de dashboard no servidor.
export const config = {
  matcher: ["/dashboard/:path*"],
};
