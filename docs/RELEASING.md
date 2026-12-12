# Releasing Novara

## One-time setup

1. **Updater signing key.** Installed copies only accept updates signed with this key, so it must never be lost or leaked: back up the private key (a password manager is a good place) and never commit it.
   - The key pair lives in `~/.tauri/novara-updater.key` (private) and `~/.tauri/novara-updater.key.pub` (public, already in `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`). To make a new pair: `npm run tauri signer generate -- -w ~/.tauri/novara-updater.key`, then put the new public key in `tauri.conf.json`. A new key means copies installed with the old one can no longer update themselves.
   - On GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add `TAURI_SIGNING_PRIVATE_KEY` with the full contents of the private key file. If the key has a password, also add `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
2. **Names that must not change after the first public release:**
   - `identifier` (`org.novara.app`): the app's own settings (library list, language, theme) are stored under it, so changing it makes every user start over.
   - `publisher` and `productName`: the installer and the app's language detection use them (`HKCU\Software\Novara contributors\Novara`; keep `installer_language` in `src-tauri/src/lib.rs` in step).
   - The updater endpoint (`https://github.com/Grodondo/Novara/releases/latest/download/latest.json`): moving or renaming the repository breaks updates for copies already installed (GitHub redirects renamed repositories, but do not rely on it).
3. **Repository settings (recommended):** a description, website and topics under *About*; under **Settings → Branches**, protect `main` and require the CI checks to pass.

## Publish a release

1. Merge everything for the release into `main` and push it. Wait for the **CI** workflow to pass.
2. Raise the version in `package.json` (the app, the installer and the updater read it from there; `tauri.conf.json` points to it) and in `src-tauri/Cargo.toml`. Use plain numbers such as `1.0.0` or `1.2.3`: the Windows `.msi` cannot be built for versions like `1.0.0-beta`.
3. Commit, then tag and push: `git tag v1.0.0 && git push origin v1.0.0`.
4. The **Release** workflow runs the tests, refreshes the third-party license list, and builds:
   - Windows: the setup `.exe`, the `.msi` and the standalone `novara.exe`;
   - macOS: `.dmg` for Apple Silicon (`aarch64`) and Intel (`x64`);
   - Linux: `.AppImage` and `.deb`;
   - the update files (`.sig` signatures and `latest.json`).

   All of them are attached to a **draft** release.
5. Open the draft under **Releases**, write what is new, download and try at least the Windows setup, then press **Publish release**.

Only published releases count for updates: installed copies read `latest.json` from the latest published release, so a draft never reaches anyone. Once published, Novara offers the new version a few seconds after it starts (Help → Check for updates does the same on demand; Help → Check for updates automatically turns the start-up check off).

## Build locally

```sh
npm run exe                              # the standalone src-tauri/target/release/novara.exe (no installer)
npm run tauri build -- --bundles nsis    # the setup .exe in src-tauri/target/release/bundle/nsis/
```

Building installers also signs the update files, so set the key first (PowerShell):

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content -Raw "$HOME\.tauri\novara-updater.key"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
```

The NSIS setup installs for the current user (no administrator rights needed) or for everyone, lets the user pick a language (English, Spanish, German, French, Portuguese, Italian, Chinese, Japanese), which the app then starts in, adds Start-menu and desktop shortcuts, installs the WebView2 runtime if Windows lacks it, and uninstalls cleanly. Books are never touched by the uninstaller.

After adding or updating dependencies, run `npm run licenses` to refresh `public/third-party-licenses.txt` (the release workflow also does it), and update `NOTICE.md` if fonts or dictionaries changed.

## Code signing (recommended before a wide release)

Unsigned installers work, but Windows SmartScreen ("Windows protected your PC") and macOS Gatekeeper warn about them. The release notes tell users how to get past the warnings.

- **Windows:** options, from cheapest:
  - [SignPath Foundation](https://signpath.org) signs open-source projects for free (apply with the repository).
  - Azure Trusted Signing, a few dollars a month.
  - A code-signing certificate from a certificate authority.

  Then add the signing step to `bundle.windows` in `tauri.conf.json` (`signCommand` or `certificateThumbprint`) and the matching secrets to the repository. See the Tauri guide "Windows Code Signing". Signed builds still need some downloads before SmartScreen trusts them fully.
- **macOS:** an Apple Developer account ($99/year) gives the certificate and notarization. Add the `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID` secrets; the release workflow uses them only when they are set. Without them, users must run `xattr -cr /Applications/Novara.app` once.
- **Linux:** no signing is needed.
