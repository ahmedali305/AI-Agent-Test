# GitHub Release + Pages — exact preparation (do not publish without Ahmed)

Verified 2026-12-26: repo `ahmedali305/AI-Agent-Test` has the v1.1.0 code/README, but **Releases: 0, Tags: 0** — a visitor cannot download a ready app yet.

## One-time
1. Repo → Settings → Pages → Source: **GitHub Actions** (workflow `.github/workflows/pages.yml` already prepared).
2. Repo → Settings → Actions → General → Workflow permissions: **Read and write**.

## Each release (example v1.1.3)
1. Confirm `package.json` version, `RELEASE_NOTES_v1.1.3.md`, and the zip version all match. Run `npm test`.
2. Commit and push `main` (Ahmed does this; check `git status --short` first — no secrets, no `node_modules`).
3. Tag and push the tag:
   `git tag v1.1.3` then `git push origin v1.1.3`
4. `.github/workflows/build.yml` builds Windows NSIS `.exe`, macOS `.dmg`/`.zip`, Linux `.AppImage` (+ blockmaps, `latest*.yml`), then creates the GitHub Release with `RELEASE_NOTES_v1.1.3.md`.
5. Verify the Release page lists the assets and the Windows asset name matches README. Download it once on a clean machine and run it.
6. Pages deploys the PWA from `src/pwa` on push to `main` when those files change (or run the workflow manually). No mobile app work is included right now, per Ahmed.

## Signing readiness
Unsigned until a paid code-signing certificate exists — SmartScreen will warn (More info → Run anyway). When a certificate is bought, add repo secrets `CSC_LINK` (base64 .pfx or URL) and `CSC_KEY_PASSWORD`; the workflow already passes them to electron-builder. macOS additionally needs Apple Developer ID + notarization secrets. Never commit certificates or passwords.
