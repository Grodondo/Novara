# Branding

Put your own artwork here. Two files matter:

| File | Used for |
|---|---|
| `icon.png` | The program icon (taskbar, window, `.exe`, installers). A PNG with a transparent background; it can be taller than wide (it is centred in the square that Windows icons need). |
| `logo.png` | The small logo in the top-left of the app and the About box. Cropped to the artwork, about 160 px wide, so it keeps the icon's proportions. |

## Applying the icon

After you change `branding/icon.png`, run:

```sh
npm run icons
```

This regenerates every icon size and format in `src-tauri/icons/`. Then rebuild the app:

```sh
npm run tauri build -- --no-bundle
```

`logo.png` is picked up automatically the next time you run or build the app. To make a new one from `icon.png`, crop away the transparent margin and scale it to about 160 px wide.
