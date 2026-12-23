import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clearAuthCookies } from "@/lib/auth-cookie";
import { getTokenFromRequest, verifyUserToken } from "@/lib/jwt";

// Revoga o token no servidor e limpa os cookies (o JWT é httpOnly, o JS do
// cliente não consegue removê-lo).
export async function POST(req: NextRequest) {
  const token = getTokenFromRequest(req);
  const payload = token ? await verifyUserToken(token).catch(() => null) : null;

  if (payload?.jti && payload.exp) {
    try {
      await prisma.revokedToken.createMany({
        data: [{ jti: payload.jti, expiresAt: new Date(payload.exp * 1000) }],
        skipDuplicates: true,
      });
      await prisma.revokedToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    } catch (error) {
      console.error("Logout: falha ao revogar token:", error);
    }
  }

  return clearAuthCookies(NextResponse.json({ success: true }));
}
