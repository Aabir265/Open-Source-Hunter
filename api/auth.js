import { createHmac, timingSafeEqual } from 'node:crypto';

const ORIGIN = 'https://open-source-hunter.vercel.app';
const SESSION = '__Host-hunter_email_session';
const CHALLENGE = '__Host-hunter_email_challenge';
const SESSION_SECONDS = 60 * 60 * 24;
const CHALLENGE_SECONDS = 600;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

async function providerRequest(settings, endpoint, body) {
 return fetch(settings.provider + '/v1/auth/otp/' + endpoint + '/email', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + settings.projectId, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  redirect: 'error',
  signal: AbortSignal.timeout(10000)
 });
}

export default async function handler(request, response) {
 response.setHeader('Cache-Control', 'no-store');
 const settings = configuration();
 const action = new URL(request.url, ORIGIN).searchParams.get('action') || 'session';

 if (action === 'session' && request.method === 'GET') {
  const session = settings && readCookie(request, SESSION, 'email-session', settings.secret);
  return response.status(200).json({ configured: Boolean(settings), user: session ? { id: session.id, email: session.email } : null });
 }

 if (request.method !== 'POST' || request.headers.origin !== ORIGIN) return response.status(403).end();
 if (action === 'logout') {
  response.setHeader('Set-Cookie', [cookie(SESSION, '', 0), cookie(CHALLENGE, '', 0)]);
  response.setHeader('Location', '/sign-in');
  return response.status(303).end();
 }
 if (!settings) return response.status(503).json({ error: 'Email sign-in is temporarily unavailable.' });
 if (!['send', 'verify'].includes(action)) return response.status(404).end();

 try {
  const challenge = readCookie(request, CHALLENGE, 'email-challenge', settings.secret);
  if (action === 'send') {
   const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
   if (email.length > 254 || !EMAIL.test(email)) return response.status(400).json({ error: 'Enter a valid email address.' });
   if (challenge && Date.now() - challenge.sentAt < 30000) {
    return response.status(429).json({ error: 'Wait 30 seconds before requesting another code.' });
   }
   const delivery = await providerRequest(settings, 'signup-in', { loginId: email });
   if (!delivery.ok) {
    console.warn('Email code delivery status: ' + delivery.status);
    return response.status(delivery.status === 429 ? 429 : 502).json({ error: 'Could not send a code. Wait a moment and try again.' });
   }
   const ticket = encode({ email, sentAt: Date.now() }, 'email-challenge', CHALLENGE_SECONDS, settings.secret);
   response.setHeader('Set-Cookie', cookie(CHALLENGE, ticket, CHALLENGE_SECONDS));
   return response.status(200).json({ sent: true });
  }

  if (!challenge) return response.status(400).json({ error: 'Request a new code and try again.' });
  const code = typeof request.body?.code === 'string' ? request.body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) return response.status(400).json({ error: 'Enter the six-digit code from your email.' });
  const verified = await providerRequest(settings, 'verify', { loginId: challenge.email, code });
  if (!verified.ok) {
   console.warn('Email code verification status: ' + verified.status);
   return response.status(400).json({ error: 'The code is incorrect or expired. Try again or request a new code.' });
  }
  const { user, sessionJwt } = await verified.json();
  if (!sessionJwt || !user?.verifiedEmail || typeof user.userId !== 'string' || !user.userId ||
      user.email?.toLowerCase() !== challenge.email) {
   console.warn('Email verification returned no matching verified identity.');
   return response.status(502).json({ error: 'Could not finish signing in. Request a new code.' });
  }
  const ticket = encode({ id: user.userId, email: challenge.email }, 'email-session', SESSION_SECONDS, settings.secret);
  response.setHeader('Set-Cookie', [cookie(CHALLENGE, '', 0), cookie(SESSION, ticket, SESSION_SECONDS)]);
  return response.status(200).json({ signedIn: true });
 } catch (error) {
  console.warn('Email sign-in request failed: ' + (error?.name === 'TimeoutError' ? 'provider timeout' : 'unavailable'));
  return response.status(502).json({ error: 'Email sign-in is temporarily unavailable. Try again shortly.' });
 }
}
