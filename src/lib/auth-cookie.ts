import { NextResponse } from "next/server";

// Cookie do JWT: httpOnly (JS não acessa → mitiga roubo via XSS).
export const AUTH_COOKIE = "psicoasis_token";
// Cookie "de exibição": legível pelo JS, contém só dados não sensíveis para a
// UI montar instantaneamente (sem flash). O servidor NUNCA confia nele para
// autorização — a verdade é sempre o JWT httpOnly.
export const USER_COOKIE = "psicoasis_user";

// 2 dias, alinhado com o default de JWT_EXPIRES em lib/jwt.ts.
const MAX_AGE = 60 * 60 * 24 * 2;

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  type: "paciente" | "profissional";
  role: "USER" | "ADMIN";
};

const baseOptions = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};

/** Grava o JWT (httpOnly) e os dados de exibição (legíveis) na resposta. */
export const setAuthCookies = (res: NextResponse, token: string, user: PublicUser) => {
  res.cookies.set(AUTH_COOKIE, token, {
    ...baseOptions,
    httpOnly: true,
    maxAge: MAX_AGE,
  });
  res.cookies.set(USER_COOKIE, encodeURIComponent(JSON.stringify(user)), {
    ...baseOptions,
    httpOnly: false,
    maxAge: MAX_AGE,
  });
  return res;
};

/** Remove ambos os cookies (logout). */
export const clearAuthCookies = (res: NextResponse) => {
  res.cookies.set(AUTH_COOKIE, "", { ...baseOptions, httpOnly: true, maxAge: 0 });
  res.cookies.set(USER_COOKIE, "", { ...baseOptions, httpOnly: false, maxAge: 0 });
  return res;
};
