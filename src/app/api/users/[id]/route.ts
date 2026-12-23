import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { isSafeImageValue } from "@/lib/security";
import { toLinkedPatientProfile } from "@/lib/profile";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;

    // Autorização: o próprio usuário, um admin, ou um terapeuta aprovado que o paciente autorizou.
    const isOwnerOrAdmin = auth.role === "ADMIN" || auth.sub === id;
    let isLinkedTherapist = false;
    if (!isOwnerOrAdmin && auth.type === "profissional") {
      const link = await prisma.therapistPatient.findFirst({
        where: {
          therapistId: auth.sub,
          userId: id,
          status: "ACCEPTED",
          therapist: { approved: true }
        },
        select: { userId: true }
      });
      isLinkedTherapist = link !== null;
    }
    if (!isOwnerOrAdmin && !isLinkedTherapist) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, profile: true, role: true }
    });
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (user.role === "ADMIN" && auth.role !== "ADMIN") {
      return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    }
    return NextResponse.json({
      id: user.id,
      name: user.name ?? "",
      email: user.email,
      profile: isOwnerOrAdmin
        ? (user.profile as any) ?? {}
        : toLinkedPatientProfile(user.profile)
    });
  } catch {
    return NextResponse.json({ error: "Failed to load user" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;

    // Só o próprio usuário ou um admin pode editar o perfil.
    if (auth.role !== "ADMIN" && auth.sub !== id) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const incomingProfile = body?.profile ?? {};

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, profile: true }
    });
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (user.role === "ADMIN" && auth.role !== "ADMIN") {
      return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    }

    if (incomingProfile?.photoUrl && !isSafeImageValue(incomingProfile.photoUrl)) {
      return NextResponse.json({ error: "URL de imagem inválida (use https)" }, { status: 400 });
    }

    const existingProfile = (user.profile as any) ?? {};
    const allowed = {
      cep: incomingProfile?.cep,
      endereco: incomingProfile?.endereco,
      cidade: incomingProfile?.cidade,
      estado: incomingProfile?.estado,
      photoUrl: incomingProfile?.photoUrl
    };
    const nextProfile = { ...existingProfile, ...allowed };

    await prisma.user.update({
      where: { id },
      data: { profile: nextProfile }
    });

    return NextResponse.json({ profile: nextProfile });
  } catch {
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
