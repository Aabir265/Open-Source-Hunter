import { REPOS, escapeHtml, pullRequestStatus } from './core.js';

export async function loadSession() {
 const response = await fetch('/api/auth', { cache: 'no-store' });
 if (!response.ok) throw new Error('Could not check sign-in');
 return response.json();
}

export function validGitHubUsername(value) {
 return /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(value);
}

export async function loadPullRequests(username) {
 if (!validGitHubUsername(username)) throw new Error('Enter a valid GitHub username.');
 const query = new URLSearchParams({
  q: `is:pr is:public author:${username}`, sort: 'updated', order: 'desc', per_page: '30'
 });
 const response = await fetch('https://api.github.com/search/issues?' + query, {
  headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000)
 });
 if (!response.ok) throw new Error('GitHub could not refresh your PRs. Try again in a minute.');
 const { items, total_count: total } = await response.json();
 return {
  total,
  items: items.filter(pr => pr.pull_request && pr.user?.login?.toLowerCase() === username.toLowerCase()).flatMap(pr => {
   const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/([1-9]\d*)$/.exec(pr.html_url);
   if (!match) return [];
   const [, repository, number] = match;
   const area = REPOS.find(repo => repo.id.toLowerCase() === repository.toLowerCase())?.area;
   return [{
    repository, number, area, url: pr.html_url, title: pr.title,
    updatedAt: pr.updated_at, status: pullRequestStatus(pr)
   }];
  })
 };
}

export function accountPanel(session, pullRequests, username) {
 if (!session?.user) return `<section class="content-card account-panel">
  <h2>Your GitHub pull requests</h2>
  <p>Sign in with email to open your PR dashboard.</p>
  <a class="btn primary" href="/sign-in">Sign in with email</a>
 </section>`;

 const { items = [], total = 0, loading, error, loaded } = pullRequests;
 return `<section class="content-card account-panel">
  <div class="account-heading">
   <div><h2>Your GitHub pull requests</h2><p>${session.user.email ? `Signed in as ${escapeHtml(session.user.email)}.` : 'Signed in.'}</p></div>
   ${username ? `<button class="btn" id="refresh-prs" ${loading ? 'disabled' : ''}>${loading ? 'Checking GitHub…' : 'Refresh PRs'}</button>` : ''}
  </div>
  <p>Enter a GitHub username to see its latest 30 public PRs. Your username choice is saved in this browser.</p>
  <form id="pr-username-form" class="form-row">
   <label class="form-field"><span>GitHub username</span><input name="username" value="${escapeHtml(username)}" maxlength="39" required></label>
   <button class="btn" type="submit">Track public PRs</button>
  </form>
  ${error ? `<p role="status">${escapeHtml(error)}</p>` : ''}
  ${loaded && !items.length && !error ? '<p>No public PRs found for this account yet.</p>' : ''}
  ${items.length ? `<div class="tags">${['Draft','Open','Closed','Merged'].map(status => `<span class="stage-badge">${status} · ${items.filter(pr => pr.status === status).length}</span>`).join('')}</div>
  <ul class="pull-requests">${items.map(pr => `<li><div>
   <a href="${escapeHtml(pr.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(pr.title)}</a>
   <small>${escapeHtml(pr.repository)} #${pr.number} ${pr.area ? '· ' + escapeHtml(pr.area) : ''}</small>
  </div><span class="stage-badge">${pr.status}</span></li>`).join('')}</ul>
  ${total > items.length ? '<p>See your GitHub profile for older pull requests.</p>' : ''}` : ''}
 </section>`;
}
