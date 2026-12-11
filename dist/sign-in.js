const status = document.querySelector('#sign-in-status');
const container = document.querySelector('#auth-flow');
const workspace = document.querySelector('#open-workspace');

async function exchange(event) {
 status.textContent = 'Opening your contributions…';
 try {
  const response = await fetch('/api/auth?action=exchange', {
   method: 'POST',
   headers: { 'Content-Type': 'application/json' },
   body: JSON.stringify({ sessionJwt: event.detail.sessionJwt })
  });
  if (!response.ok) throw new Error('Could not exchange session');
  location.replace('/#pipeline');
 } catch {
  status.textContent = 'Could not finish signing in. Reload and try again.';
 }
}

try {
 const response = await fetch('/api/auth', { cache: 'no-store' });
 if (!response.ok) throw new Error('Session unavailable');
 const { flow, user } = await response.json();
 if (user) {
  status.textContent = user.email ? 'Signed in as ' + user.email + '.' : 'Signed in.';
  workspace.hidden = false;
 } else if (flow) {
  const element = document.createElement('descope-wc');
  element.setAttribute('project-id', flow.projectId);
  element.setAttribute('base-url', flow.baseUrl);
  element.setAttribute('flow-id', 'sign-up-or-in');
  element.addEventListener('success', exchange);
  element.addEventListener('error', () => {
   status.textContent = 'Sign-in could not finish. Check the form and try again.';
  });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Form timed out')), 10000));
  await Promise.race([customElements.whenDefined('descope-wc'), timeout]);
  container.append(element);
  status.textContent = '';
 } else {
  status.textContent = 'Sign-in is temporarily unavailable. You can still browse opportunities.';
 }
} catch {
 status.textContent = 'Sign-in is temporarily unavailable. You can still browse opportunities.';
}
