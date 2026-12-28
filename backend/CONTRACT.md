# Egy Cloud • public catalog v1

Codex owns backend/ on feature/egycloud-backend. Muse owns index.html, assets/ and frontend/ on feature/egycloud-frontend. Base both on main. No direct pushes to main. Coordinate contract changes in the PR before changing either side.

## Frontend integration

- Today use the committed snapshot at ./backend/catalog.v1.json relative to the document, never /backend/... at the domain root. Before merge use the backend branch fixture from a local checkout, or preview a temporary combined branch. Do not copy backend files into the frontend PR.
- Optional hosted endpoint GET /api/v1/catalog on a separately deployed backend origin. No server runs on GitHub Pages. No credentials. No hosted API assumed. Keep the existing UI usable if fetch fails.
- Read schemaVersion 1, generatedAt (UTC), partial and items. Match by id (msryyn, fitness, khutwa, bobo). Keep descriptive and translated content on the frontend. The planned showcase has no verified source yet. Never enumerate private projects. Never infer progress from commits.
- Item fields: id, repository, updatedAt (GitHub push time, nullable), releasesUrl, releaseStatus, releases, latest. Release fields: tag, publishedAt, url, assets[{name,bytes,url}]. Latest means most recently published stable entry among the 30 records requested, not semantic version sorting.
- available = display real entries. empty = no stable release found in the returned window. unavailable = temporary failure, offer retry. latest may be null. Missing item = no verified public response. A partial response must not erase unrelated cards. On HTTP 503 respect Retry-After. If using a fallback snapshot show its timestamp and mark it as saved data.
- Prefer the release page. Only show download buttons after independent file verification. Asset metadata is not installation or signature verification. No debug links presented as stable. Do not invent version history or percentages. Render external data as text and validate HTTPS GitHub destinations. No tokens or private owner data in browser code.
- The public catalog stays read-only. See OWNER-API.md for the separate private Worker routes. Until configured keep drafts local and clearly identified. Public vs private labels are not access control.

## Running and reviewing

Node 22+ with no dependencies. From repo root run:

    node --test backend/test.mjs
    node backend/serve.mjs

Open http://127.0.0.1:8787/api/v1/catalog locally. For a refreshed snapshot run node backend/snapshot.mjs, review changes and submit via PR. No automatic publication. Only the server caches GitHub results in memory for 15 minutes on success or 60 seconds on errors. No persistent secrets. Use a single local origin or the snapshot for frontend development. The optional cross-origin API allows https://svuru.github.io for public reads.
