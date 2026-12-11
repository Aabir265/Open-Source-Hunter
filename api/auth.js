import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ORIGIN = 'https://open-source-hunter.vercel.app';
const FLOW = '__Host-hunter_oauth';
const SESSION = '__Host-hunter_session';
const TOKEN_LIFETIME = 60 * 60 * 24 * 7;
const PROFILE = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

function config() {
 const { GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret, HUNTER_SESSION_SECRET: key } = process.env;
 return id?.trim() && secret?.trim() && key?.length >= 32 ? { id: id.trim(), secret: secret.trim(), key } : null;
}

function mac(value, key) {
 return createHmac('sha256', key).update(value).digest('base64url');
}

function pack(data, key) {
 const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
 return payload + '.' + mac(payload, key);
}

function unpack(token, key, purpose) {
 if (!token || token.length > 3000) return null;
 const [payload, signature, extra] = token.split('.');
 if (!payload || !signature || extra !== undefined) return null;
 const expected = Buffer.from(mac(payload, key));
 const actual = Buffer.from(signature);
 if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
 try {
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  return data.purpose === purpose && data.expires > Date.now() ? data : null;
 } catch {
  return null;
 }
}

function cookie(request, name) {
 return (request.headers.cookie || '').split(';').map(part => part.trim())
  .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
}

function setCookie(name, value, maxAge) {
 return `${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
}

function redirect(response, location) {
 response.statusCode = 303;
 response.setHeader('Location', location);
 response.end();
}

class OAuthError extends Error {}

async function githubUser(code, verifier, settings, callback) {
 const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
  method: 'POST',
  headers: { Accept: 'application/json' },
  body: new URLSearchParams({
   client_id: settings.id, client_secret: settings.secret, code,
   redirect_uri: callback, code_verifier: verifier
  }),
  signal: AbortSignal.timeout(10000)
 });
 const { access_token: token, error } = await tokenResponse.json().catch(() => ({}));
 if (!tokenResponse.ok || typeof token !== 'string' || !token) {
  const knownErrors = ['incorrect_client_credentials', 'redirect_uri_mismatch', 'bad_verification_code', 'unverified_user_email', 'unsupported_grant_type'];
  throw new OAuthError('token_' + (knownErrors.includes(error) ? error : tokenResponse.status));
 }

 const userResponse = await fetch('https://api.github.com/user', {
  headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'Open-Source-Hunter' },
  signal: AbortSignal.timeout(10000)
 });
 if (!userResponse.ok) throw new OAuthError('github_user_http_' + userResponse.status);
 const { id, login } = await userResponse.json();
 if (!Number.isSafeInteger(id) || id < 1 || !PROFILE.test(login ?? '')) throw new OAuthError('github_user_invalid_identity');
 return { id, login };
}

export default async function handler(request, response) {
 response.setHeader('Cache-Control', 'no-store');
 response.setHeader('Referrer-Policy', 'no-referrer');
 const url = new URL(request.url, ORIGIN);
 const action = url.searchParams.get('action') || 'session';
 const settings = config();
 const session = settings && unpack(cookie(request, SESSION), settings.key, 'session');

 if (action === 'logout') {
  if (request.method !== 'POST' || request.headers.origin !== ORIGIN) return response.status(403).end();
  response.setHeader('Set-Cookie', [setCookie(SESSION, '', 0), setCookie(FLOW, '', 0)]);
  return redirect(response, '/sign-in');
 }
 if (request.method !== 'GET') return response.status(405).end();
 if (action === 'session') {
  return response.status(200).json({
   configured: Boolean(settings),
   user: session ? { id: session.id, login: session.login } : null
  });
 }
 if (!['start', 'callback'].includes(action)) return response.status(404).end();
 if (!settings) return redirect(response, ORIGIN + '/sign-in?error=unavailable');
 if (request.headers.host?.toLowerCase() !== new URL(ORIGIN).host) {
  return redirect(response, ORIGIN + '/sign-in');
 }
 const callback = ORIGIN + '/api/auth?action=callback';

 if (action === 'start') {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  response.setHeader('Set-Cookie', setCookie(FLOW, pack({
   purpose: 'oauth', state, verifier, expires: Date.now() + 600000
  }, settings.key), 600));
  const params = new URLSearchParams({
   client_id: settings.id, redirect_uri: callback, state,
   code_challenge: challenge, code_challenge_method: 'S256', scope: '', prompt: 'select_account'
  });
  return redirect(response, 'https://github.com/login/oauth/authorize?' + params);
 }

 response.setHeader('Set-Cookie', setCookie(FLOW, '', 0));
 const flow = unpack(cookie(request, FLOW), settings.key, 'oauth');
 const code = url.searchParams.get('code');
 if (!flow || !code || flow.state !== url.searchParams.get('state')) {
  return redirect(response, '/sign-in?error=denied');
 }
 try {
  const user = await githubUser(code, flow.verifier, settings, callback);
  const ticket = pack({ purpose: 'session', ...user, expires: Date.now() + TOKEN_LIFETIME * 1000 }, settings.key);
  response.setHeader('Set-Cookie', [setCookie(FLOW, '', 0), setCookie(SESSION, ticket, TOKEN_LIFETIME)]);
  return redirect(response, '/#pipeline');
 } catch (error) {
  const reason = error instanceof OAuthError ? error.message : error?.name === 'TimeoutError' ? 'provider_timeout' : 'unexpected';
  console.warn('GitHub sign-in failed: ' + reason);
  return redirect(response, '/sign-in?error=failed');
 }
}
