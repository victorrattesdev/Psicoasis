import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sanitizeEmail, validateEmail } from "@/lib/validations";
import { requireAuth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import type { VerifiedPayload } from "@/lib/jwt";

// Mesma resposta exista ou não o paciente, para não revelar quem tem cadastro.
const INVITE_MESSAGE =
  "Se houver um paciente com este email, ele verá o pedido no painel. O perfil aparece aqui depois que ele autorizar.";

// Só o próprio terapeuta ou um admin pode ver/gerenciar a lista de pacientes.
function ownsOrAdmin(auth: VerifiedPayload, therapistId: string): boolean {
  return auth.role === "ADMIN" || (auth.type === "profissional" && auth.sub === therapistId);
}

/** Exige terapeuta aprovado; retorna a resposta de erro ou null. */
async function requireApproved(id: string): Promise<NextResponse | null> {
  const therapist = await prisma.therapist.findUnique({
    where: { id },
    select: { approved: true }
  });
  if (!therapist) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!therapist.approved) {
    return NextResponse.json(
      { error: "Seu cadastro ainda não foi aprovado" },
      { status: 403 }
    );
  }
  return null;
}

// Apenas vínculos que o paciente autorizou.
async function listPatients(therapistId: string) {
  const links = await prisma.therapistPatient.findMany({
    where: { therapistId, status: "ACCEPTED", user: { role: { not: "ADMIN" } } },
    select: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "desc" }
  });
  return links.map(({ user }) => ({
    id: user.id,
    name: user.name ?? user.email.split("@")[0],
    email: user.email
  }));
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    if (!ownsOrAdmin(auth, id)) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    const denied = await requireApproved(id);
    if (denied) return denied;

    return NextResponse.json({ patients: await listPatients(id) });
  } catch {
    return NextResponse.json({ error: "Failed to load patients" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    if (!ownsOrAdmin(auth, id)) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    const limited = rateLimit(req, { id: `patient-invite:${id}`, limit: 20, windowMs: 10 * 60_000 });
    if (limited) return limited;
    const denied = await requireApproved(id);
    if (denied) return denied;

    const body = await req.json().catch(() => ({}));
    const { email } = body as { email?: string };
    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email é obrigatório" }, { status: 400 });
    }
    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      return NextResponse.json({ error: emailValidation.error }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email: sanitizeEmail(email) },
      select: { id: true, role: true }
    });
    if (user && user.role !== "ADMIN") {
      // Pedido já existente (inclusive recusado) permanece como está.
      await prisma.therapistPatient.createMany({
        data: [{ therapistId: id, userId: user.id }],
        skipDuplicates: true
      });
    }

    return NextResponse.json({ patients: await listPatients(id), message: INVITE_MESSAGE });
  } catch {
    return NextResponse.json({ error: "Falha ao adicionar paciente" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    if (!ownsOrAdmin(auth, id)) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const { patientId } = body as { patientId?: string };
    if (!patientId || typeof patientId !== "string") {
      return NextResponse.json({ error: "Paciente inválido" }, { status: 400 });
    }

    // Recusas não são apagadas, para o terapeuta não conseguir refazer o pedido.
    await prisma.therapistPatient.deleteMany({
      where: { therapistId: id, userId: patientId, status: "ACCEPTED" }
    });

    return NextResponse.json({ patients: await listPatients(id) });
  } catch {
    return NextResponse.json({ error: "Falha ao remover paciente" }, { status: 500 });
  }
}
