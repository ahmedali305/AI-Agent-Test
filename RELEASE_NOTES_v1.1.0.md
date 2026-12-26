# Nemo AI v1.1.0

Cumulative release on top of v1.0.0 (which was never sent to Ahmed;
its independent visual review scored 8.1/10). This version fixes
those visual defects and builds the strongest honest version of
the frontier-gap list. **Not pushed to GitHub yet** — packaging
and instructions are ready; publishing is Ahmed's step.

## Download / run

- **Ready app (after the GitHub Release is published):** open
  https://github.com/ahmedali305/AI-Agent-Test/releases and
  download `Nemo-AI-Setup-1.1.0-x64.exe` (Windows),
  `Nemo-AI-1.1.0-*.dmg` (macOS), or `Nemo-AI-1.1.0-*.AppImage`
  (Linux). No Terminal, no npm for normal users.
- **Source zip (this package):** unzip over the existing folder,
  keep `node_modules` and `.git`, then `npm.cmd start` on Windows
  (`npm start` elsewhere). No install needed if dependencies are
  already present.
- **Web/mobile PWA:** after GitHub Pages is enabled, open
  https://ahmedali305.github.io/AI-Agent-Test/ , install from the
  browser, import a key-free sync bundle. Viewer/search/sync
  companion — not a full chat, no API-key entry.
- The Windows installer and macOS build are **unsigned /
  unnotarized**: SmartScreen/Gatekeeper may warn. Only run builds
  downloaded from the official repository (**More info → Run
  anyway** on Windows).
- **In-app update:** Settings → General → Check for updates →
  Download update (progress) → Install update, from GitHub
  Releases of this repository.

## What's new in v1.1.0

1. **Visual fixes:** settings tab/card icons are inline SVG (no
   more white emoji tofu boxes), settings tabs are a 3×2 grid with
   readable labels, the composer no longer shows under open
   settings, update errors are friendly localized reasons (no raw
   "fetch failed"), PWA action buttons are equal-width, privacy
   card border is symmetric.
2. **Stronger brain use:** quality routing over configured brains
   (keyless cloud brains are never routed), plan → execute →
   verify card for long tasks with checkpoints and named failure
   reasons, self-check/retry (wrong name Neo, wrong language,
   false accuracy guarantee, unfinished), and an Arabic/English/
   code/info eval harness.
3. **Safer execution:** action risk classification (read-only /
   change / destructive / outward / system), exact-approval
   payloads, checkpoint journal, undo plans for file
   move/rename/create/organize, result verification, secret scan.
4. **Memory v2:** cross-chat ranking without repeats, near-
   duplicate dedupe (Settings → Connectors), per-project context
   («افتكر لمشروع X: …»), key-free memory bundle export,
   per-device isolation with a device id.
5. **Local connectors (no credentials):** Settings → Connectors —
   import calendar `.ics`, exported email `.eml`, RSS/Atom file
   or public HTTPS feed, each behind an explicit permission that
   is off by default. Recall in chat: «آخر أخبار RSS»,
   «مواعيدي», «آخر إيميل مستورد». **No live Gmail/WhatsApp** —
   those need account authorization on a hosted service.
6. **Voice/media:** realtime-feel voice state flow with barge-in
   statuses, image/video verification against the request
   (size/aspect/duration), honest animated-fallback labeling.
7. **Distribution prep:** this file, README download/run, tag +
   Pages instructions below, in-app update, PWA sync bundle,
   unsigned-installer note, legal/name/icon checklist
   (`RELEASE_CHECKLIST.md`).
8. **Security/evals:** secret-pattern scan, permission boundaries
   (default-off connectors, needs-account connectors cannot be
   enabled), regression tests for Ahmed's reported bugs, eval
   cases in Arabic/English/code/info.

## Publish steps (Ahmed, when ready — not done by this build)

```bash
git add -A && git commit -m "Nemo AI v1.1.0"
git tag v1.1.0 && git push origin main --tags
```

The included GitHub Actions workflow builds Windows/macOS/Linux
assets and creates the Release on the tag. Enable GitHub Pages
(Settings → Pages → GitHub Actions) for the PWA. Then verify the
Release asset names match this file before announcing.

## Honest ceilings — deferred, not faked

- **Own frontier model:** Nemo has none. It uses the brains the
  user configures (free/paid cloud or local Ollama); quality
  routing + self-check reduce silent failure, they do not create
  a frontier model, and accuracy is never guaranteed.
- **Live Gmail/WhatsApp/Drive:** needs the user's account
  authorization and a hosted service. Local `.ics`/`.eml`/RSS
  import is the honest buildable version today.
- **Free real-motion video:** still needs a provider key
  (Gemini/Veo); otherwise an honestly labeled animated fallback
  at the exact requested duration.
- **Paid code signing / notarization:** installer stays unsigned
  (SmartScreen warning) until certificates are bought.
- **Hosted accounts / cloud sync / store approval:** no accounts,
  no cloud sync, no Play/Microsoft Store listing yet; sync is an
  explicit key-free bundle between the user's own devices.
- **Other-device testing:** Windows behavior, microphone/hardware,
  and key-only features are unconfirmed on Ahmed's device until
  he runs the checks in the delivery message.

> Key-storage disclosure: API keys are stored locally on the user
> device in app settings storage, not in a hardware keychain and
> not encrypted with Electron safeStorage yet. They are never
> exported or synced, but anyone with access to that device
> profile may be able to read them. Use provider keys with limits
> and revoke them if the device is shared or lost.
