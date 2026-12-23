import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTokenFromRequest, verifyUserToken, type VerifiedPayload } from "@/lib/jwt";

const unauthorized = () =>
  NextResponse.json({ error: "Não autenticado" }, { status: 401 });
const forbidden = () =>
  NextResponse.json({ error: "Acesso negado" }, { status: 403 });

/** Confere no banco se a sessão não foi encerrada e se a conta ainda vale. */
const isSessionActive = async (payload: VerifiedPayload): Promise<boolean> => {
  if (!payload.jti) return false;
  const isUser = payload.type === "paciente" || payload.role === "ADMIN";
  const [revoked, account] = await Promise.all([
    prisma.revokedToken.findUnique({ where: { jti: payload.jti }, select: { jti: true } }),
    isUser
      ? prisma.user.findUnique({ where: { id: payload.sub }, select: { role: true } })
      : prisma.therapist.findUnique({ where: { id: payload.sub }, select: { id: true } }),
  ]);
  if (revoked || !account) return false;
  // Admin rebaixado perde o acesso na hora, sem esperar o token expirar.
  return payload.role !== "ADMIN" || ("role" in account && account.role === "ADMIN");
};

/**
 * Verifica o token da requisição e se a sessão continua ativa.
 * Retorna o payload ou null (token ausente/inválido/expirado/revogado).
 */
export const getAuthPayload = async (
  req: NextRequest
): Promise<VerifiedPayload | null> => {
  const token = getTokenFromRequest(req);
  if (!token) return null;
  try {
    const payload = await verifyUserToken(token);
    return (await isSessionActive(payload)) ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Exige um usuário autenticado. Use assim:
 *   const auth = await requireAuth(req);
 *   if (auth instanceof NextResponse) return auth;
 *   // auth é o payload verificado
 */
export const requireAuth = async (
  req: NextRequest
): Promise<VerifiedPayload | NextResponse> => {
  const payload = await getAuthPayload(req);
  if (!payload) return unauthorized();
  return payload;
};

/**
 * Exige um usuário ADMIN, retornando o payload. Use assim:
 *   const auth = await requireAdminPayload(req);
 *   if (auth instanceof NextResponse) return auth;
 */
export const requireAdminPayload = async (
  req: NextRequest
): Promise<VerifiedPayload | NextResponse> => {
  const payload = await getAuthPayload(req);
  if (!payload) return unauthorized();
  if (payload.role !== "ADMIN") return forbidden();
  return payload;
};

/**
 * Guard de admin no formato legado (retorna NextResponse de erro ou null em caso de sucesso).
 * Mantido para as rotas /api/admin/* que já usam este padrão.
 */
export const requireAdmin = async (
  req: NextRequest
): Promise<NextResponse | null> => {
  const auth = await requireAdminPayload(req);
  return auth instanceof NextResponse ? auth : null;
};
