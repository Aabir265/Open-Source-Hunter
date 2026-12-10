const status = document.querySelector('#sign-in-status');
const button = document.querySelector('#github-sign-in');
const workspace = document.querySelector('#open-workspace');
const error = new URLSearchParams(location.search).get('error');

try {
 const response = await fetch('/api/auth', { cache: 'no-store' });
 if (!response.ok) throw new Error('Session unavailable');
 const { configured, user } = await response.json();
 if (user) {
  status.textContent = 'Signed in as @' + user.login + '.';
  workspace.hidden = false;
 } else if (configured) {
  button.hidden = false;
  status.textContent = error
   ? 'Sign-in did not finish. Try again from this page.'
   : 'Use your GitHub account to load your public PRs. Repository write access is not requested.';
 } else {
  status.textContent = 'GitHub sign-in is waiting for setup. You can still browse opportunities.';
 }
} catch {
 status.textContent = 'GitHub sign-in is temporarily unavailable. You can still browse opportunities.';
}
