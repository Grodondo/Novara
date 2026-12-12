# Releasing Novara

## Build an installer locally (Windows)

```sh
npm run tauri build -- --bundles nsis   # src-tauri/target/release/bundle/nsis/Novara_<version>_x64-setup.exe
npm run tauri build                     # also builds the .msi (needs the WiX tools; Tauri downloads them)
```

The NSIS setup installs for the current user (no administrator rights needed) or for everyone, lets the user pick a language (English, Spanish, German, French, Portuguese, Italian, Chinese, Japanese), which the app then starts in (it reads the choice the installer saves under `HKCU\Software\Novara contributors\Novara`; keep `publisher` and `productName` in `tauri.conf.json` in step with `installer_language` in `src-tauri/src/lib.rs`), adds Start-menu and desktop shortcuts, installs the WebView2 runtime if Windows lacks it, and uninstalls cleanly. Books are never touched by the uninstaller.

The plain `novara.exe` in `src-tauri/target/release` also runs on its own, with no installer.

## Publish a release (all systems)

1. Raise the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Commit, then tag and push: `git tag v1.0.0 && git push origin v1.0.0`.
3. The **Release** workflow builds Windows (.exe, .msi), macOS (.dmg for Apple Silicon and Intel) and Linux (.AppImage, .deb) installers and attaches them to a **draft** release on GitHub. Read it over, then publish.

The **CI** workflow runs the tests on every push and pull request.

## Code signing (recommended before a wide release)

Unsigned installers work, but Windows SmartScreen and macOS Gatekeeper warn about them until the program has a reputation.

- **Windows:** buy a code-signing certificate (an EV certificate removes the SmartScreen warning at once; a standard one builds reputation over time, and Azure Trusted Signing is a cheaper route). Add it to `bundle.windows` in `tauri.conf.json` (`certificateThumbprint` or a `signCommand`) and the matching secrets to the repository. See the Tauri guide "Windows Code Signing".
- **macOS:** an Apple Developer account ($99/year) gives the certificate and notarization. Set the `APPLE_*` secrets that `release.yml` already reads.
- **Linux:** no signing is needed.

## Automatic updates (later)

Tauri's updater plugin can offer new versions from the GitHub release. It needs a signing key pair for the update files (`npm run tauri signer generate`) and a manifest; it is not set up yet.
