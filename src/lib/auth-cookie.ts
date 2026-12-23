import { NextResponse } from "next/server";
import { decodeJwt } from "jose";

// Cookie do JWT: httpOnly (JS não acessa → mitiga roubo via XSS).
export const AUTH_COOKIE = "psicoasis_token";
// Cookie "de exibição": legível pelo JS, contém só dados não sensíveis para a
// UI montar instantaneamente (sem flash). O servidor NUNCA confia nele para
// autorização — a verdade é sempre o JWT httpOnly.
export const USER_COOKIE = "psicoasis_user";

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
  // Os cookies expiram junto com o token (JWT_EXPIRES).
  const { exp = 0 } = decodeJwt(token);
  const maxAge = Math.max(0, exp - Math.floor(Date.now() / 1000));
  res.cookies.set(AUTH_COOKIE, token, {
    ...baseOptions,
    httpOnly: true,
    maxAge,
  });
  // cookies.set já codifica o valor; codificar aqui também quebraria a leitura.
  res.cookies.set(USER_COOKIE, JSON.stringify(user), {
    ...baseOptions,
    httpOnly: false,
    maxAge,
  });
  return res;
};

/** Remove ambos os cookies (logout). */
export const clearAuthCookies = (res: NextResponse) => {
  res.cookies.set(AUTH_COOKIE, "", { ...baseOptions, httpOnly: true, maxAge: 0 });
  res.cookies.set(USER_COOKIE, "", { ...baseOptions, httpOnly: false, maxAge: 0 });
  return res;
};
