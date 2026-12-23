import type { VerifiedPayload } from "@/lib/jwt";
import { prisma } from "@/lib/db";

export type CourseAccess = { all: boolean; topics: string[] };

const NO_ACCESS: CourseAccess = { all: false, topics: [] };

/** Calcula, a partir do banco, quais tópicos de curso o usuário pode assistir. */
export async function getCourseAccess(auth: VerifiedPayload | null): Promise<CourseAccess> {
  if (!auth) return NO_ACCESS;
  if (auth.role === "ADMIN") return { all: true, topics: [] };

  if (auth.type === "profissional") {
    // O cadastro é aberto: só profissionais aprovados têm acesso.
    const therapist = await prisma.therapist.findUnique({
      where: { id: auth.sub },
      select: { approved: true },
    });
    return { all: therapist?.approved === true, topics: [] };
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.sub },
    select: { profile: true },
  });
  const profile = (user?.profile as any) ?? {};
  const tags = Array.isArray(profile.tags) ? profile.tags : [];
  return {
    all:
      Boolean(profile.cursosMensal) ||
      profile.cursosPlano === "mensal" ||
      Boolean(profile.cursosLiberado) ||
      tags.includes("cursos"),
    topics: Array.isArray(profile.cursosLiberados) ? profile.cursosLiberados : [],
  };
}

/** Remove link e descrição dos vídeos dos tópicos que o usuário não comprou. */
export function redactSections(content: unknown, access: CourseAccess): unknown {
  if (!Array.isArray(content) || access.all) return content;
  return content.map((section: any) => {
    if (access.topics.includes(section?.id)) return section;
    const videos = Array.isArray(section?.videos) ? section.videos : [];
    return {
      id: section?.id,
      label: section?.label,
      locked: true,
      videos: videos.map((v: any) => ({ title: v?.title, duration: v?.duration })),
    };
  });
}
