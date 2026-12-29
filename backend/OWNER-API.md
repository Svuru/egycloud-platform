# Owner API • handoff to Muse

This is a tested implementation on PR #1, not a hosted service. Never point production at a placeholder. Keep backend origin unset until verified. GitHub Pages serves the relative JSON catalog, not this Worker. No change to public catalog v1.

## Connection and roles

Base URL is the approved HTTPS Worker origin plus /api/v1. Use Google Identity Services with an approved Web client. Send the Google ID credential (not an OAuth access token or email) in Authorization: Bearer on each private request. Keep it in memory only. Do not send tokens in query parameters or to analytics. On logout discard the credential, private data and any object URLs. On 401 prompt again, on 403 show access denied. Do not embed private data in Pages or fall back to local privileges. One shared team workspace per bucket. No automatic registration. Only explicitly trusted members may read the entire private workspace.

- GET /me → {role,expiresAt} (epoch seconds). A valid verified Google subject must also be on the server allowlist.
- Viewer: can read ALL workspace data and files including private drafts. Do not grant this to ordinary visitors.
- Editor: viewer plus create and edit private drafts, upload and update tasks on private projects. Omit visible. Cannot publish, delete, sign links, restore or edit public projects.
- Owner: all of the above plus publishing, deletion, sharing and recovery.
- GET /public/projects without a token → {items:[{id,name,description,progress}]}. Only explicitly visible projects. No task text, files, people, or drafts. Visibility here does not change public GitHub repositories or static catalog entries. Use plain text rendering, not innerHTML.

## Synchronization

GET /sync returns ETag (including quotes) and {revision,updatedAt,quotaBytes,usedBytes,backups,projects}. Each project has {id,name,description,visible,tasks,files,progress}. Progress is null without tasks, otherwise rounded percentage completed. File records contain {id,filename,size,createdAt}. Time fields are UTC. Empty workspace starts at revision 0. No automatic import of local drafts.

1. Fetch after login and on focus. When visible, poll every 60s with If-None-Match set to the last ETag. HTTP 304 means keep current state. Pause polling when offline, after logout, or while editing. Discard out-of-order responses with an older revision.
2. All mutations below except ticket creation require If-Match with that exact ETag. Successful writes return a new snapshot and ETag. Serialize uploads and mutations. On 428 missing or 412 stale, fetch fresh state, preserve unsaved input, show differences and ask before reapplying. Do not blindly replay a timed-out upload.
3. All ids use lowercase ASCII letters, digits, hyphens and underscores, beginning with a letter or digit, up to 63 characters. Use the existing public card id for linked projects. Send application/json for JSON bodies.

| Method and route | Input or behavior |
| --- | --- |
| PUT /projects/:id | {name,description,visible?}. Full replacement of descriptive fields. Defaults to private for new projects. |
| PUT /projects/:id/tasks/:task | {title,done} with a Boolean. |
| DELETE /projects/:id/tasks/:task | Owner only. |
| POST /projects/:id/files | Raw File as body, X-Filename set to encodeURIComponent(file.name). Browser supplies length. No multipart. |
| GET /projects/:id/files/:file | Authenticated binary download. Use fetch and revoke object URL after download. |
| POST /projects/:id/files/:file/ticket | Owner only. Returns {path,expiresIn}. Resolve path against API origin, not base path. Link gives its holder download access for 60s. Never store or log it. Prefer authenticated download. |
| DELETE /projects/:id/files/:file | Owner only. Removes from active list, retains bytes for recovery. |
| POST /restore/:revision | Owner only. Restores workspace metadata from one of last 10 revisions as a new revision. Restored projects default to private. Confirm in UI. |

Limits: 90 MiB/file, default 512 MiB retained files per workspace, 4 MiB total manifest including history, 8 KiB JSON input. Allowed file extensions apk, zip, pdf, md, txt, docx, png, jpg, jpeg, webp, mp4, fig, json. Extension checks do not certify safety. Only upload non-secret material. No permanent purge endpoint. Archived files count toward quota even after the history window. Recovery history is not a separate disaster-recovery backup. For an independent backup export /sync and download referenced files privately. Storage failures require reconciliation with /sync. HTTP 413 indicates size or quota, 503 means provider unavailable or unconfigured.

## Operator checklist

From backend/ use Node 22+, npm ci, npm test and npm run smoke. The tests use isolated Miniflare R2 and ephemeral signing keys. The smoke test bundles the real Worker and substitutes a local Google public-key response. No Google account, production bucket or charges are involved. serve.mjs remains a public catalog helper only.

For a separate approved staging deployment configure a private R2 bucket named as in wrangler.jsonc, remove any public bucket access, and use independent staging and production resources. Use the provider's secret manager for OWNER_SUB, optional comma-separated EDITOR_SUBS and VIEWER_SUBS, and optional DOWNLOAD_SECRET (at least 32 random bytes). Configure GOOGLE_CLIENT_ID for the exact frontend origin and set FRONTEND_ORIGIN. Obtain the stable owner subject from a verified sign-in controlled by the owner. Never commit credentials or tokens. Do not use a public email as an identity. Google authorized JavaScript origin is the origin only. All Pages apps at svuru.github.io share an origin, so isolate privileged UI on a dedicated trusted origin before production. Restrict logs so tickets and credentials cannot be retained.

Deploy only after the owner approves the target and any plan requirements. Validate real login and logout, unauthorized denial, private visibility, quota and conflict recovery on two devices. Keep a separate encrypted recovery copy. Workspaces with many files need a retention and cleanup policy before scaling. The deployment does not include scheduled imports, antivirus scanning, direct APK certification or a Muse provider API.

## BOBO family progress on the free Worker

On the isolated Worker origin, /setup exposes manual backup controls only after the owner signs in. Export BOBO-progress.json from the V55 parent panel. Choose the file and confirm the upload. To move progress to another device, download the private JSON, open the parent panel and preview the merge before confirmation. This is manual transfer. The app does not send data in the background.

GET /api/v1/bobo-progress returns the current owner's file or 404. PUT requires the same origin, an owner bearer token, application/json, at most 500000 bytes and either If-None-Match: * for creation or If-Match with the downloaded ETag. A 412 requires a fresh download. One snapshot per owner, stored separately from project files. Recordings, drawings, credentials and app settings are excluded from the app export. Keep the downloaded copy private.

Run node --test family-backup.test.mjs workspace-client.test.mjs using Node 24 for the SQLite checks. Live Google sign-in, Workers configuration and cross-device verification remain deployment steps.
