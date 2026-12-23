import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { prisma, handlePrismaError } from '@/lib/db';
import { validateEmail, sanitizeEmail } from '@/lib/validations';
import { signUserToken } from '@/lib/jwt';
import { rateLimit, rateLimitKey } from '@/lib/rate-limit';
import { setAuthCookies } from '@/lib/auth-cookie';

const sha256 = (s: string) => createHash('sha256').update(s).digest();

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { id: 'auth-admin-login', limit: 5, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      console.error('ADMIN_EMAIL or ADMIN_PASSWORD env vars not set');
      return NextResponse.json({ error: 'Servidor mal configurado' }, { status: 500 });
    }

    const body = await req.json();
    const { email, password } = body as { email: string; password: string };

    if (!email || !password) {
      return NextResponse.json({ error: 'Email e senha são obrigatórios' }, { status: 400 });
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      return NextResponse.json({ error: emailValidation.error }, { status: 400 });
    }

    const sanitizedEmail = sanitizeEmail(email);

    // Limite por conta: vale mesmo que o atacante troque de IP.
    const accountLimited = rateLimitKey(`admin-login-account:${sanitizedEmail}`, 30, 5 * 60_000);
    if (accountLimited) return accountLimited;
    const expectedEmail = sanitizeEmail(adminEmail);

    const emailOk = timingSafeEqual(sha256(sanitizedEmail), sha256(expectedEmail));
    const passwordOk = timingSafeEqual(sha256(password), sha256(adminPassword));

    if (!emailOk || !passwordOk) {
      return NextResponse.json({ error: 'Email ou senha incorretos' }, { status: 401 });
    }

    const admin = await prisma.user.findFirst({
      where: { email: sanitizedEmail, role: 'ADMIN' }
    });

    if (!admin) {
      return NextResponse.json({ error: 'Email ou senha incorretos' }, { status: 401 });
    }

    const token = await signUserToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name ?? 'Administrador',
      type: 'profissional',
      role: 'ADMIN'
    });

    const publicUser = {
      id: admin.id,
      email: admin.email,
      name: admin.name ?? 'Administrador',
      type: 'profissional' as const,
      role: 'ADMIN' as const
    };

    return setAuthCookies(
      NextResponse.json({ success: true, user: publicUser }),
      token,
      publicUser
    );

  } catch (error: unknown) {
    const prismaError = handlePrismaError(error);
    console.error('Admin login error:', error);
    return NextResponse.json(
      { error: prismaError.message || 'Erro ao fazer login. Tente novamente.' },
      { status: 500 }
    );
  }
}
