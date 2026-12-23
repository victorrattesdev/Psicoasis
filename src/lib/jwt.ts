import { SignJWT } from "jose";
import { jwtVerify } from "jose";
import type { NextRequest } from "next/server";

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET ?? "";
  if (secret) {
    return new TextEncoder().encode(secret);
  }
  if (process.env.NODE_ENV !== "production") {
    return new TextEncoder().encode("dev-secret-change-me");
  }
  throw new Error("JWT_SECRET is not set");
};

export type TokenPayload = {
  sub: string;
  email: string;
  name: string;
  type: "paciente" | "profissional";
  role: "USER" | "ADMIN";
};

export type VerifiedPayload = TokenPayload & { exp?: number; iat?: number; jti?: string };

// Expiração da sessão. Configurável via JWT_EXPIRES.
const TOKEN_EXPIRATION = process.env.JWT_EXPIRES || "2d";

export const signUserToken = async (payload: TokenPayload) => {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setJti(crypto.randomUUID()) // permite revogar esta sessão no logout
    .setExpirationTime(TOKEN_EXPIRATION)
    .sign(getJwtSecret());
};

export const verifyUserToken = async (token: string) => {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });

  return payload as VerifiedPayload;
};

// Nome do cookie httpOnly que guarda o JWT (espelha AUTH_COOKIE em
// lib/auth-cookie.ts — duplicado aqui para evitar import client→server).
const AUTH_COOKIE = "psicoasis_token";

/** Extrai o token do cookie httpOnly (única forma aceita). */
export const getTokenFromRequest = (req: NextRequest): string | null =>
  req.cookies.get(AUTH_COOKIE)?.value ?? null;
