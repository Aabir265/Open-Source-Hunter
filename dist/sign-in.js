const status = document.querySelector('#sign-in-status');
const emailForm = document.querySelector('#email-form');
const codeForm = document.querySelector('#code-form');
const workspace = document.querySelector('#open-workspace');

async function request(action, body) {
 const response = await fetch('/api/auth?action=' + action, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
 });
 const result = await response.json();
 if (!response.ok) throw new Error(result.error || 'Please try again.');
 return result;
}

function bind(form, action, field, success) {
 form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  status.textContent = action === 'send' ? 'Sending your code…' : 'Checking your code…';
  try {
   const value = form.elements[field].value;
   await request(action, { [field]: value });
   success(value);
  } catch (error) {
   status.textContent = error.message || 'Please try again.';
  } finally {
   submit.disabled = false;
  }
 });
}

bind(emailForm, 'send', 'email', email => {
 emailForm.hidden = true;
 codeForm.hidden = false;
 codeForm.reset();
 status.textContent = 'Code sent to ' + email.trim() + '. Check your inbox and spam folder.';
 codeForm.elements.code.focus();
});

bind(codeForm, 'verify', 'code', () => location.replace('/#pipeline'));

document.querySelector('#change-email').addEventListener('click', () => {
 codeForm.hidden = true;
 emailForm.hidden = false;
 status.textContent = 'Enter your email to request a new code.';
 emailForm.elements.email.focus();
});

try {
 const response = await fetch('/api/auth', { cache: 'no-store' });
 if (!response.ok) throw new Error('Session unavailable');
 const { configured, user } = await response.json();
 if (user) {
  status.textContent = 'Signed in as ' + user.email + '.';
  workspace.hidden = false;
 } else if (configured) {
  emailForm.hidden = false;
  status.textContent = '';
 } else {
  status.textContent = 'Email sign-in is temporarily unavailable. You can still browse opportunities.';
 }
} catch {
 status.textContent = 'Email sign-in is temporarily unavailable. You can still browse opportunities.';
}
