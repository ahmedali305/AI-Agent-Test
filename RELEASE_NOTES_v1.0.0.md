# Nemo AI v1.0.0

Nemo AI is a private personal AI assistant for Windows, macOS, Linux, web and mobile PWA.

## Download the app

Open the **Releases** page and download the file for your device:

- **Windows:** `Nemo-AI-Setup-1.0.0-x64.exe`
- **macOS:** `Nemo-AI-1.0.0-*.dmg`
- **Linux:** `Nemo-AI-1.0.0-*.AppImage`

The Windows installer and macOS build are currently **unsigned/unnotarized**, so Windows SmartScreen may warn. If you downloaded it from this official GitHub repository, choose **More info → Run anyway**.

## Private per device

Every person and every device is separate:

- Chats, explicit memories, prompts, reminders, tasks, databases and settings stay on that device.
- API keys stay only in that device's Nemo settings.
- Export and sync bundles never include API keys, tokens, passwords or credentials.
- There is no shared memory between people who download Nemo.
- Sync is explicit: export a key-free bundle on one device and import it on another device or the PWA.

## What's new in v1.0.0

- Full GitHub Releases update flow: check, download with progress, then install.
- Packaged builds use `electron-updater` when available; otherwise Nemo downloads the exact platform asset from this repository and opens the installer after you press **Install update**.
- Improved web/mobile PWA: install prompt, offline cache, search, merge import, export back, and clear-this-device data.
- Stronger secret stripping in export/sync, including secrets typed inside chats.
- GitHub-ready release workflow for Windows, macOS and Linux assets.
- Legal/name/icon release checklist.

## Honest limits

- Real-motion free video generation still needs a provider key such as Gemini/Veo; otherwise Nemo makes an honest animated fallback.
- The Windows installer and macOS build are unsigned/unnotarized until signing certificates are added; macOS Gatekeeper may warn and Intel Macs need an Intel build asset.
- Before commercial/store publication, complete the legal/name/icon checklist in `RELEASE_CHECKLIST.md`.


> Key-storage disclosure: in this release API keys are stored locally on the user device in app settings storage, not in a hardware keychain and not encrypted with Electron safeStorage yet. They are never exported or synced, but anyone with access to that device profile may be able to read them. Use provider keys with limits and revoke them if the device is shared or lost.
