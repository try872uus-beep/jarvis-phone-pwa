# J.A.R.V.I.S. Mobile HUD (PWA)

An installable, offline-capable Progressive Web App version of the **J.A.R.V.I.S. Local HUD**, designed specifically for Android portrait screens — no `server.py` required.

## Included Files
- `index.html` — Mobile-first portrait shell with bottom tab bar (`Core`, `Focus`, `Tasks`, `Sync`) and slide-over Settings drawer.
- `style.css` — Touch-friendly controls (`44px+`), safe-area insets, zero horizontal scroll, and responsive desktop fallback.
- `app.js` — Standalone client logic, Service Worker registration, Android `Add to Home screen` prompt handler, EN/HI Web Speech API voice commands, `localStorage` tasks, Pomodoro timer, and optional configurable HTTPS endpoint URLs (**no API keys in frontend files**).
- `manifest.json` — Standalone portrait PWA manifest.
- `sw.js` — Offline app-shell caching service worker.
- `icons/` — Crisp Arc Reactor app icons (`192x192`, `512x512`, `maskable 512x512`, and `icon.svg`).

## Free HTTPS Deploy Checklist (for Mobile Mic Access)
Android Chrome requires **HTTPS** for both PWA installation and Web Speech API microphone permissions:

1. **Pick a free static host**: **Cloudflare Pages**, **Netlify Drop**, or **GitHub Pages** (all give free automatic HTTPS).
2. **Upload ONLY `jarvis-phone-pwa/`** as the site root (never upload `.env` or `server.py` from `jarvis-local-hud/`).
3. **Verify HTTPS URL** opens cleanly with no console errors and loads `manifest.json` + `sw.js`.
4. **Open on Android Chrome**, tap the **⋮ menu → "Add to Home screen"** (or **Settings ⚙ → INSTALL APP**).
5. **Tap the Mic button** and allow Microphone permission when Android prompts.
6. *(Optional later)* Host a CORS-enabled HTTPS backend for `/api/briefing` or `/api/tts` (keeping all API keys on the server), then paste those URLs into **Settings ⚙**.
