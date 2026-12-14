# Browser (Playwright) tests

These tests exercise routing against the **built** site served by `scripts/pages-preview.js`,
which mimics GitHub Pages (exact file → `.html` → directory index → `404.html` with status 404).

## Run locally

Requires Node 22.12+.

```bash
npm ci
npx playwright install chromium      # first time only
cp web.json public/web.json && npm run analyze
npm run build
npm run test:e2e
```

Playwright starts `npm run preview:pages` on port 4173 automatically.

## Run against a deployed site

Tests tagged `@prod` are safe to run against production:

```bash
PLAYWRIGHT_BASE_URL=https://findjes.us npx playwright test --grep @prod
```

When `PLAYWRIGHT_BASE_URL` is set no local server is started.

## Notes

- `fixtures.js` blocks Google Analytics and Google Translate and fails a test on first-party
  console or page errors.
- Use the `paths` helper (built from `src/utils/routePaths.js`) instead of hard-coding book and
  chapter URLs, so the trailing-slash setting stays in one place.
- On failure in CI, the HTML report is uploaded as the `playwright-report` artifact.
