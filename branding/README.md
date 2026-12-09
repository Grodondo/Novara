# Branding

Put your own artwork here. Two files matter:

| File | Used for |
|---|---|
| `logo.svg` | The logo in the top-left of the app. Replace the placeholder with yours (square works best). |
| `app-icon.png` | The program icon (taskbar, window, `.exe`, installers). A square PNG, ideally 1024 × 1024 with a transparent background. |

## Applying the icon

After you add `branding/app-icon.png`, run:

```sh
npm run icons
```

This regenerates every icon size and format in `src-tauri/icons/`. Then rebuild the app:

```sh
npm run tauri build -- --no-bundle
```

`logo.svg` is picked up automatically the next time you run or build the app.
