# Nemo AI v1.1.2

Cumulative hotfix on v1.1.1 — fixes the GitHub Actions release build.

## Fixed
- GitHub Actions `npm test` failed on the Windows runner at
  `tests/chats.test.js:264` ("delete-all closes sidebar and refocuses
  composer"). Root cause: the test asserted a literal LF (`\n`) inside
  `src/app.js`, but Windows checkouts use CRLF line endings, so the
  literal never matched even though the delete-all behavior itself was
  correct. The same latent bug existed in `reply-actions`,
  `sidebar-settings`, and `work-panel` tests.
- Those tests now normalize CRLF → LF before source-string assertions,
  and `.gitattributes` pins `* text=auto eol=lf` so every OS checks out
  identical line endings. A new `tests/release-v112.test.js` regression
  simulates a CRLF checkout and proves the old literal fails while the
  normalized assertion passes.
- macOS build also failed in electron-builder: an empty `CSC_LINK`
  secret was passed as a certificate path. Signing env is now only set
  when a certificate secret exists; otherwise the build is explicitly
  unsigned (`CSC_IDENTITY_AUTO_DISCOVERY=false`) on all OSes.
- Linux build failed in `npm ci`: onnxruntime-node's postinstall timed
  out downloading optional CUDA/TensorRT GPU providers. Nemo runs on
  CPU and the CPU binaries ship in the npm package, so CI sets
  `ONNXRUNTIME_NODE_INSTALL=skip`, retries `npm ci` up to 3 times,
  caches npm/electron downloads, and verifies the onnxruntime CPU
  binaries and runtime deps are present before packaging.
- No app behavior changed: delete-all still keeps the current chat,
  closes the sidebar, and refocuses the composer (verified live in
  Electron).

## Includes everything from v1.1.1
Faster live microphone writing, clearer dropdown colors, avatar drag
fixed to the mouse, first-run introduction, offline anti-freeze fixes,
OAuth connectors, optional sync server, and GitHub release preparation.
No mobile version yet, per Ahmed.

## Download
Windows: `Nemo-AI-Setup-1.1.2-x64.exe` from GitHub Releases.
The installer is unsigned, so SmartScreen may warn:
**More info → Run anyway** only if you downloaded it from this
official repository. macOS `.dmg` and Linux `.AppImage` are also built
by the same workflow.

## Publish steps (Ahmed)
1. Copy this version over `E:\nemo-ai` (keep `node_modules` and `.git`),
   run `npm.cmd start`, quick-check delete-all + typing.
2. `git status --short` (no secrets, no `node_modules`), then
   `git add .`, `git commit -m "Nemo AI v1.1.2"`, `git push`.
3. Create tag `v1.1.2` (GitHub Release page or
   `git tag v1.1.2 && git push origin v1.1.2`). The workflow builds
   Windows/macOS/Linux and uploads the installers to the Release.
4. Verify the Release page lists `Nemo-AI-Setup-1.1.2-x64.exe`,
   download it once, and run it.
