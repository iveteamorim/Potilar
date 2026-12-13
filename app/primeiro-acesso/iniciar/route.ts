import { NextResponse } from 'next/server';
import { validBrokerToken } from '@/lib/brokerPortfolio.server';

export function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('token') ?? '';
  const valid = validBrokerToken(token);
  const response = NextResponse.redirect(new URL(valid ? '/primeiro-acesso' : '/primeiro-acesso?estado=invalido', url), 303);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  if (valid) response.cookies.set('potilar-primeiro-acesso', token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/primeiro-acesso', maxAge: 600
  });
  return response;
}
