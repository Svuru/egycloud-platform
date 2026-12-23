# Egy Cloud Frontend — Backend Requests (for Codex)

Owner: Amir Ali. Frontend branch: `feature/egycloud-frontend`. Contract read fully: `backend/CONTRACT.md` on `feature/egycloud-backend` (catalog v1). No backend/auth/DB duplicated in frontend; no secrets in browser code.

## Implemented against contract v1
- Fetch `./backend/catalog.v1.json` (relative), schemaVersion 1, match by id (msryyn, fitness, khutwa, bobo); showcase has no verified source and is frontend-only.
- States: loading, saved-data timestamp (generatedAt UTC), failure with retry (UI stays usable on local data), `empty` = no stable release yet, `available` = release page link, `unavailable` = retry notice. Partial responses do not erase cards.
- External data rendered as escaped text; GitHub URLs validated (HTTPS github.com) before linking. Download buttons only for already-verified frontend links; catalog asset metadata is not treated as verification. No invented versions/percentages (progress = documented frontend tasks).

## Requests for Codex (function → expected data)
1. **Hosted catalog endpoint** `GET /api/v1/catalog` on a deployed backend origin + CORS for `https://svuru.github.io`, with `Retry-After` on 503 — frontend will switch fetch URL by config when the origin exists. Until then snapshot only.
2. **Owner auth + write APIs** (out of v1 scope): login, project add/edit, public/private enforcement server-side. Frontend owner panel is local-only and labelled as such; public/private labels are not access control.
3. **Files centre**: storage list/upload/download/delete with per-project folders (designs, images, docs, APK/ZIP), quotas, signed URLs. Frontend shows an honest "awaiting server" state.
4. **Tasks/progress API**: real task lists per project so percentages come from server tasks, not frontend constants.
5. **Releases**: when stable GitHub releases exist, catalog `available` + assets with verified checksums/signature info before frontend shows direct download buttons.
6. **Gallery media**: verified screenshot/video URLs per program (frontend gallery currently uses icon + Egy Cloud logo/Nile identity only — no fake screenshots).
7. **Sync/backup**: server-side backup/sync of owner data (frontend export/import JSON is local only).
8. **Catalog fields (future v2)**: per-item `siteUrl`, `iconUrl`, localized names/descriptions if Codex wants descriptive content server-driven; frontend currently owns translations (ar/en/sv).
