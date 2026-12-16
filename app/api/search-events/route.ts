import { NextRequest } from 'next/server';
import { recordInteraction } from '@/lib/searchEvents.server';

export async function POST(request: NextRequest) {
  const h = request.headers;
  const response = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') ||
    process.env.NODE_ENV !== 'production' ||
    request.cookies.has('potilar_admin_return') ||
    h.get('origin') !== request.nextUrl.origin ||
    !h.get('content-type')?.startsWith('application/json') ||
    h.has('next-router-prefetch') ||
    h.has('next-router-segment-prefetch') ||
    h.has('x-vercel-cron') ||
    /prefetch|prerender/i.test([h.get('purpose'), h.get('sec-purpose')].join(' ')) ||
    !h.get('content-length') ||
    Number(h.get('content-length')) > 16000
  )
    return response();
  const body = await request.json().catch(() => null);
  if (body)
    try {
      await recordInteraction(body, h);
    } catch {
      console.warn('[PotiLar] Falha ao registrar interação de busca');
    }
  return response();
}
