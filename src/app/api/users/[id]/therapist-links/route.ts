import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import type { VerifiedPayload } from "@/lib/jwt";

// Consentimento é pessoal: só o próprio paciente responde (nem admin, nem terapeuta).
const isOwner = (auth: VerifiedPayload, id: string) =>
  auth.type === "paciente" && auth.sub === id;

async function listLinks(userId: string) {
  const links = await prisma.therapistPatient.findMany({
    where: {
      userId,
      // Pedidos de quem não está aprovado não aparecem; vínculos já respondidos sim.
      OR: [{ status: { not: "PENDING" } }, { therapist: { approved: true } }],
    },
    select: {
      status: true,
      therapist: { select: { id: true, name: true, license: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return links.map((l) => ({ ...l.therapist, status: l.status }));
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    if (!isOwner(auth, id)) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    return NextResponse.json({ links: await listLinks(id) });
  } catch {
    return NextResponse.json({ error: "Falha ao carregar vínculos" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    if (!isOwner(auth, id)) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const therapistId = body?.therapistId;
    const accept = body?.accept;
    if (typeof therapistId !== "string" || typeof accept !== "boolean") {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }

    const { count } = await prisma.therapistPatient.updateMany({
      where: {
        userId: id,
        therapistId,
        ...(accept ? { therapist: { approved: true } } : {}),
      },
      data: { status: accept ? "ACCEPTED" : "DECLINED", respondedAt: new Date() },
    });
    if (count === 0) {
      return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ links: await listLinks(id) });
  } catch {
    return NextResponse.json({ error: "Falha ao responder pedido" }, { status: 500 });
  }
}
