# Egy Cloud • Workers Free only

Use wrangler.free.jsonc explicitly. The original wrangler.jsonc binds R2 and is not the zero-budget deployment. This free configuration starts a separate empty SQLite Durable Object on Workers Free. Do not enable billing, upgrade Workers, or attach a paid service. Stop if the dashboard is not Workers Free. No provisioned R2 resources or stored production data are required.

1. Run npm ci, npm test and node smoke.mjs --free from backend/. Use the feature/egycloud-backend branch until reviewed. Deploy with npx wrangler deploy --config wrangler.free.jsonc on the confirmed free account. Do not overwrite any unrelated Worker. The public catalog responds at /api/v1/catalog. Private routes stay locked by default. Check /api/v1/health.
2. In Google Auth Platform create a Web client for the exact HTTPS Worker origin (no path) with basic identity only. Only add the trusted frontend origin after approval. Keep separate origins for privileged UI and unrelated apps. In Worker settings add GOOGLE_CLIENT_ID as a secret binding so configuration-only deploys retain it. Never send the OAuth client secret, passwords or ID tokens.
3. The owner signs into /setup on that Worker. Enter the displayed Google subject directly into the Worker OWNER_SUB secret, never in a public repo. Reload /setup and verify owner. Only add other roles intentionally. The optional DOWNLOAD_SECRET is disabled by default. Viewer can see private data. Confirm a second account cannot read /sync.
4. Smoke-test /me, /sync, project and file round-trip, visibility and concurrency using two devices. Keep public Pages fallback until this passes. No changes to main required to validate the Worker.

Free storage limits configured here are 8 MiB per file, 256 MiB retained files, 4 MiB manifest including ten previous revisions. Runtime CPU and quota limits may reduce practical file size. Large public APKs belong in verified GitHub Releases. Archived bytes count towards quota. This storage is independent of the R2 option and does not migrate it. No promise of availability after plan limits.

## Windows helper

Extract the entire GitHub archive. With Node 24 LTS installed, open backend/Start-EgyCloud.cmd. This runs clean dependency installation, local tests and a Wrangler 4.92.0 dry run before interactive login. Verify the account and plan in Cloudflare yourself before typing FREE. Do not select FREE if egycloud-api-free already exists. RESUME skips deploy. Verify the workers.dev address printed by Wrangler before entering it. The helper opens Google's client setup and the deployed /setup page. Use only a Web Client ID and your own verified subject at the two Wrangler prompts. Never paste passwords or tokens into chat. Stop if billing is requested.
