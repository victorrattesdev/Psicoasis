import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { toPublicTherapistProfile } from '@/lib/profile';

export async function GET() {
  try {
    const therapists = await prisma.therapist.findMany({
      where: { approved: true },
      select: {
        id: true,
        name: true,
        license: true,
        bio: true,
        specialties: true,
        photoUrl: true,
        profile: true,
      },
      orderBy: {
        name: 'asc'
      }
    });

    const formatted = therapists.map(t => {
      const parsedProfile = t.profile as any;
      return {
        ...t,
        specialties: (t.specialties as any) ?? [],
        // Rota pública: nunca expor telefone, endereço, nascimento etc.
        profile: toPublicTherapistProfile(t.profile),
        license: t.license ?? parsedProfile?.crp ?? null
      };
    });

    return NextResponse.json({ therapists: formatted });
  } catch (error) {
    console.error('Error loading approved therapists:', error);
    return NextResponse.json({ error: 'Failed to load therapists' }, { status: 500 });
  }
}
