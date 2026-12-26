# Nemo AI v1.1.1

- Custom dark dropdowns app-wide: options clearly visible, hover highlight, selected stays blue (fixes white/invisible native popup on Windows).
- Faster live mic writing: whisper-base draft model, first draft after ~0.9s of speech, updates every ~0.7s, VAD silence trim, rolling 15s window, warm-up at launch and mic hover. Final transcription quality/language detection unchanged. First use downloads the ~145MB draft model once in the background.
- Avatar drag fixed: absolute cursor-anchored positioning (grab point stays under the mouse), no resize during drag, clamped to the work area.

Update: copy the zip contents over your existing folder, keeping `node_modules` and `.git`, then `npm.cmd start` (Windows) / `npm start`.
Unsigned build: Windows SmartScreen may warn — More info → Run anyway.
- First-run onboarding (optional/skippable): introduce yourself — name, language, interests/work, brain setup, mic permission, privacy. Saved to local memory only, editable later.
- Anti-hang: brain requests time out (cloud 30s / local 90s first response, 30s stream stall) and fall back to the next brain; Whisper/vision workers time out and respawn instead of freezing the app. Offline with no local brain answers honestly and immediately.
- OAuth connector framework (Google/Microsoft/GitHub, PKCE, your own Client ID) in Settings → Connectors. No access until you create the OAuth app and approve in the browser.
- Optional self-host sync/accounts server in `server/` (zero dependencies, key-free bundles only). Nemo stays per-device private without it.
- GitHub Release/Pages preparation fixed and documented in `docs/GITHUB_RELEASE.md`; signing secrets wired in the workflow (certificate is paid/external — unsigned until then, SmartScreen may warn).
- No mobile version work in this release, per Ahmed.
