import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const unauthorized = await requireAdmin(req);
    if (unauthorized) return unauthorized;

    // Get counts in parallel for better performance
    const [
      usersCount,
      therapistsCount,
      postsCount,
      sessionsCount,
      sessionsCompleted,
      sessionsScheduled
    ] = await Promise.all([
      // Count users (excluding admins or including them - adjust as needed)
      prisma.user.count({
        where: {
          role: { not: 'ADMIN' }
        }
      }),
      // Count therapists
      prisma.therapist.count(),
      // Count published posts only
      prisma.post.count({
        where: {
          published: true
        }
      }),
      // Count all sessions
      prisma.session.count(),
      // Count completed sessions
      prisma.session.count({
        where: {
          status: 'COMPLETED'
        }
      }),
      // Count scheduled sessions
      prisma.session.count({
        where: {
          status: 'SCHEDULED'
        }
      })
    ]);

    return NextResponse.json({
      users: usersCount,
      therapists: therapistsCount,
      posts: postsCount,
      sessions: sessionsCount,
      sessionsCompleted,
      sessionsScheduled
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return NextResponse.json(
      { error: 'Failed to load statistics' },
      { status: 500 }
    );
  }
}






