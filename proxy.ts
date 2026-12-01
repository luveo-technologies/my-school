import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, accessToken } from '@/lib/ai/access';

/** With ACCESS_CODE set, the AI routes only answer people who typed the code. Lessons on the device stay open. */
export async function proxy(request: NextRequest) {
  const code = process.env.ACCESS_CODE;
  if (!code || request.cookies.get(ACCESS_COOKIE)?.value === (await accessToken(code))) return NextResponse.next();
  return NextResponse.json({ error: 'Type the class access code first.', locked: true }, { status: 401 });
}
export const config = { matcher: ['/api/((?!status|access).*)'] };
