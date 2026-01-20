# Repository Guidelines

## Project Structure & Module Organization
- `src/` houses the TypeScript React app; key folders include `components/` for UI atoms, `context/` for providers such as auth/theme sync, `services/` for Chrome extension APIs, and `utils/` for helpers.
- Chrome extension surfaces live in `background.js`, `sidepanel.html`, and `public/manifest.json`; build artifacts land in `dist/`.
- Shared styling lives in `src/globals.css` and Tailwind config via `tailwind.config.js`; static assets belong to `src/assets/`.
- Playwright specs sit in `tests/`, while packaging helpers and automation scripts live in `scripts/`.

## Build, Test, and Development Commands
- `npm install` sets up all project dependencies (Node 18+ recommended).
- `npm run dev` launches Vite on `http://localhost:5173` for live reloading; use this before UI or E2E work.
- `npm run build` runs TypeScript project references then produces a production bundle in `dist/`.
- `npm run lint` enforces the ESLint configuration across `.ts` and `.tsx` files.
- `npx playwright test` executes the UI regression suite in headless mode (defaults from `playwright.config.js`).
- `npm run package` builds, verifies icons, and zips the extension into `packages/yt-playlist-extension-v1.0.0.zip`; use `npm run zip` for a quick archive without prompts.

## Coding Style & Naming Conventions
- Rely on ESLint defaults from `eslint.config.js`; prefer 2-space indentation and double-quoted JSX attributes to match existing files.
- Components and contexts use PascalCase (`SyncProvider`), hooks and helpers use camelCase (`useAuth`, `formatDuration`).
- Co-locate component styles by leaning on Tailwind utility classes; avoid ad-hoc inline styles unless necessary.
- Keep modules focused: group shared logic in `lib/` or `utils/` instead of deep component imports.

## Testing Guidelines
- Add Playwright specs under `tests/` with the `*.spec.mjs` suffix; mirror app flows like login or playlist sync.
- Before running tests, start the dev server (`npm run dev`) or point `baseURL` to a staged build.
- Capture new screenshots or artifacts in `test-results/` for debugging; clean stale assets when they no longer describe current behavior.
- Aim for critical interaction coverage (auth, theme toggle, playlist actions) when submitting changes.

## Commit & Pull Request Guidelines
- This snapshot ships without repository history; follow Conventional Commits (e.g., `feat: improve playlist dedupe flow`) and write imperative subject lines under 75 characters.
- Reference related issues in the body, list manual test steps, and attach relevant screenshots (sidepanel or background flows) in pull requests.
- Ensure PR descriptions call out extension-specific impacts (permissions, manifest updates) and note if re-packaging is required.

## Extension Packaging & Release
- Regenerate the build before submission (`npm run build`) and verify required icons exist in `dist/` (16/48/128 px variants).
- Upload the `packages/` zip via the Chrome Web Store dashboard; document version bumps in `manifest.json` and communicate review status to maintainers.
