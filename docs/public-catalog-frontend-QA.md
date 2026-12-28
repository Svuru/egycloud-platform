# Public catalog frontend handoff (not a deployment)

Base: Svuru/egycloud-platform public main 1f6352a28db26dc3c46d1ff9540fc151031bef3b (index.html blob b88ba909336d821bad21942aab0503d18e817ee1).
Backend contract: feature/egycloud-backend, exact backend/catalog.v1.json blob d6ce598f01bb33025fcf986d2cb9f07bfe57525d, generated 2026-12-23T17:51:24.810Z. The saved source has no stable release in the requested windows for public fitness-sport, khutwa-freelance and bobo-kids. This says nothing about private projects, present availability, APK installation, or signing.

The frontend uses only the relative saved snapshot path ./backend/catalog.v1.json per CONTRACT.md. Do not copy backend source into a frontend-only PR. In a combined test checkout, supply the existing backend branch snapshot at that path. If absent or invalid, the original project cards and links remain usable and affected cards say release information is unavailable. No hosted API or auth provider is assumed. The tests include a fixture derived from that exact snapshot, with only the three targeted public projects. The excluded Egyptians in Sweden project's card/repository data was not modified.

Run:
- node --test tests/public-catalog.test.cjs
- EGYCLOUD_CATALOG_FIXTURE=/path/to/backend/catalog.v1.json node --test tests/public-catalog.test.cjs (exact backend fixture)

The frontend only opens an exact expected public GitHub release page. It never uses asset metadata as a verified download, never reads private/local projects, and never overwrites the original card version or progress. Existing older APK links for the scoped projects are labelled unverified; global counts and copy say listed links, not guaranteed current release.

Validation: 6 offline frontend-entry regression tests with mocked browser storage/fetch; exact backend snapshot also exercised. Actual desktop Chrome isolated preview with existing logo/background, Arabic details, Swedish/English language switches, listed-APK filter, and 360x640 portrait frame. Mobile content width 345/345 (including scrollbar); detail dialog 307 CSS px, evidence panel 242 px, scrollable content with no horizontal overflow. External font prefetch and Kemet warm-up were disabled only in the temporary preview. No production site, public branch, auth, personal data or paid service changed. Current public main does not contain the backend snapshot, so the new renderer gracefully reports unavailable there until a separately reviewed combined checkout includes the existing file.

Verified application: baseline 0/6, standalone applied candidate 6/6. Applied after the separately reviewed EgyCloud-owner-backup-safety.patch, both suites pass 14/14; apply the backup patch first if combining them.
