# Nemo AI release checklist

Use this before commercial publication, app-store submission, or charging money.

## Name and legal

- [ ] Search the exact name **Nemo AI** and the mascot/logo in trademark databases for Egypt, the United States, the European Union, and every country where the app will be sold.
- [ ] Search app stores, GitHub, domains, and social handles for confusingly similar AI products named Nemo.
- [ ] Confirm the dinosaur mascot and icon are original or fully licensed for commercial use; keep source files and license receipts.
- [ ] Review the MIT license text and third-party licenses for Electron, models, fonts, icons, datasets, and bundled libraries.
- [ ] Publish a privacy policy and terms that match reality: local per-device data, optional cloud brains, user-provided API keys, device-health permission, terminal/device control approvals, and sync bundles without keys.
- [ ] Add medical, legal, financial, and Islamic-content source/disclaimer review before marketing those features as authoritative.
- [ ] Confirm no pirated books, datasets, images, voices, or model weights are bundled or advertised.

## Icon and store assets

- [ ] Final icon is square, full-bleed, readable at 16×16, 32×32, 192×192 and 512×512.
- [ ] PWA icons exist at 192×192 and 512×512; verify maskable safe-zone cropping on Android before declaring `purpose: maskable`.
- [ ] Windows `.ico`, macOS `.icns`, Linux/AppImage icon, favicon, social preview, screenshots and feature graphic use the same final mascot.
- [ ] Screenshots contain no real API keys, chats, names, device identifiers, or private files.

## Signing and distribution

- [ ] Windows installer is code-signed; until then it is explicitly **unsigned** and SmartScreen may warn.
- [ ] macOS build is signed and notarized before public macOS distribution.
- [ ] Linux AppImage is tested on a clean Ubuntu machine.
- [ ] GitHub Release contains Windows `.exe`, macOS `.dmg`/`.zip`, Linux `.AppImage`, blockmaps and `latest*.yml` update metadata.
- [ ] Auto-update is tested from the previous public version to the new version on each OS.
- [ ] Download instructions in README match the actual asset names in the Release.

## Privacy and safety verification

- [ ] Fresh install starts with empty chats/memories/settings on that device.
- [ ] Two devices/users cannot see each other's memory, settings or keys.
- [ ] Export and sync bundles contain no API keys, tokens, passwords, cookies or credentials, including secrets typed in chat.
- [ ] Import never imports API keys, even from a hand-edited bundle.
- [ ] Device health, terminal, file organization, cleanup and installer opening require explicit user action/approval.
- [ ] No analytics or cloud sync is enabled silently.

## Final QA

- [ ] `npm test` passes from source and from the extracted source zip.
- [ ] Live Electron test passes with screenshots.
- [ ] Independent visual/code review is at least 9/10.
- [ ] Version inside `package.json`, the app, the zip, the tag and the Release notes all match.
- [ ] Known device-only checks are listed honestly in the release notes.
