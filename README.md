# Open Source Hunter

An open source contribution radar for AI engineering, machine learning, and deep learning. Public GitHub searches include scikit-learn, XGBoost, PyTorch, and Keras. Features include repository and effort filters, dated live/snapshot states, a local contribution tracker, checklist and notes, JSON export/import, and a source-linked program calendar.

Run `npm run dev` and open http://127.0.0.1:4173. No dependencies or API keys are required. Run `npm test` for issue filtering, query, ranking, deadline, and content safety checks.

The site is a static app in `dist/`. It searches the public GitHub API directly from the visitor’s browser. GitHub rate limits and browser connectivity apply. Automatic browser refresh runs only while the page is open, until its 30-day window ends. Daily background discovery is handled separately by the confirmed Codex chat automation; changing site filters does not change that automation.

Saved contributions live in localStorage on the current device. Export a backup to move progress. The signed-in PR view pulls the latest 30 public PRs authored by your GitHub account. Saved issue stages and notes are stored separately in the browser. The app does not post comments, create PRs, or merge code.

Effort estimates are heuristic and exclude setup, compute costs, and review. Beginner labels are not guarantees of simplicity or availability. A scan collects up to 50 recently updated issues per label; it is not an exhaustive issue index. Verify latest project policies and linked PRs before beginning.

Official research sources checked 10 December 2026:

- https://opensource.guide/how-to-contribute/
- https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project
- https://developers.google.com/open-source/gsoc/timeline
- https://hacktoberfest.com/
- Each repository’s contribution guide, linked in the product.

The 2027 GSoC contributor window is March 15–30 at 18:00 UTC. The 2026 Hacktoberfest edition has ended and no longer rewarded PR counts; 2027 details are not assumed.

## GitHub sign-in on Vercel

The radar works for guests. To enable GitHub sign-in, register a GitHub OAuth app with homepage `https://open-source-hunter.vercel.app` and callback `https://open-source-hunter.vercel.app/api/auth?action=callback`. In Vercel Production settings, set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and a random `HUNTER_SESSION_SECRET` of at least 32 characters. Redeploy after saving. Keep secret values in Vercel. The callback requests no GitHub repository privileges and uses the access token only to verify identity.
