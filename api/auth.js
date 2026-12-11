import { createHmac, timingSafeEqual } from 'node:crypto';
import DescopeClient from '@descope/node-sdk';

const ORIGIN = 'https://open-source-hunter.vercel.app';
const SESSION = '__Host-hunter_email_session';
const SESSION_SECONDS = 60 * 60 * 24;

function configuration() {
 const projectId = (process.env.DESCOPE_PROJECT_ID || process.env.NEXT_PUBLIC_DESCOPE_PROJECT_ID)?.trim();
 const secret = process.env.HUNTER_SESSION_SECRET;
 const base = process.env.NEXT_PUBLIC_DESCOPE_BASE_URL || 'https://api.descope.com';
 if (!projectId || !secret || secret.length < 32) return null;
 const provider = new URL(base);
 if (provider.protocol !== 'https:' || provider.username || provider.password) return null;
 return { projectId, secret, provider: provider.origin };
}

function sign(payload, secret) {
 return createHmac('sha256', secret).update(payload).digest('base64url');
}

function encode(value, purpose, duration, secret) {
 const payload = Buffer.from(JSON.stringify({ ...value, purpose, expires: Date.now() + duration * 1000 })).toString('base64url');
 return payload + '.' + sign(payload, secret);
}

function readCookie(request, name, purpose, secret) {
 const value = (request.headers.cookie || '').split(';').map(part => part.trim())
  .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
 if (!value || value.length > 3000) return null;
 const [payload, signature, extra] = value.split('.');
 if (!payload || !signature || extra !== undefined) return null;
 const expected = Buffer.from(sign(payload, secret));
 const actual = Buffer.from(signature);
 if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
 try {
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.purpose === purpose && data.expires > Date.now() ? data : null;
 } catch {
  return null;
 }
}

function cookie(name, value, seconds) {
 return `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
}

export default async function handler(request, response) {
 response.setHeader('Cache-Control', 'no-store');
 const settings = configuration();
 const action = new URL(request.url, ORIGIN).searchParams.get('action') || 'session';

 if (action === 'session' && request.method === 'GET') {
  const session = settings && readCookie(request, SESSION, 'email-session', settings.secret);
  return response.status(200).json({
   configured: Boolean(settings),
   flow: settings ? { projectId: settings.projectId, baseUrl: settings.provider } : null,
   user: session ? { id: session.id, email: session.email || null } : null
  });
 }
 if (request.method !== 'POST' || request.headers.origin !== ORIGIN) return response.status(403).end();
 if (action === 'logout') {
  response.setHeader('Set-Cookie', cookie(SESSION, '', 0));
  response.setHeader('Location', '/sign-in');
  return response.status(303).end();
 }
 if (action !== 'exchange') return response.status(404).end();
 if (!settings) return response.status(503).json({ error: 'Sign-in is temporarily unavailable.' });
 const token = request.body?.sessionJwt;
 if (typeof token !== 'string' || !token || token.length > 16000) {
  return response.status(400).json({ error: 'Sign-in could not be verified. Please try again.' });
 }

 try {
  const descope = DescopeClient({ projectId: settings.projectId, baseUrl: settings.provider });
  const { token: claims } = await descope.validateSession(token);
  if (typeof claims?.sub !== 'string' || !claims.sub || claims.sub.length > 160) {
   return response.status(401).json({ error: 'Sign-in could not be verified. Please try again.' });
  }
  const email = typeof claims.email === 'string' && claims.email.length <= 254 ? claims.email : null;
  const ticket = encode({ id: claims.sub, email }, 'email-session', SESSION_SECONDS, settings.secret);
  response.setHeader('Set-Cookie', cookie(SESSION, ticket, SESSION_SECONDS));
  return response.status(200).json({ signedIn: true });
 } catch {
  console.warn('Descope session exchange failed validation.');
  return response.status(401).json({ error: 'Sign-in could not be verified. Please try again.' });
 }
}
