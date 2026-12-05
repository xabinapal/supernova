# Supernova

A reusable starting point for a static Astro website.

## Development

Install the Node.js and npm versions pinned in `mise.toml`:

```sh
mise install
mise exec -- npm ci
mise exec -- npm run dev
```

You can also use `make help` for repository shortcuts (`make dev`, `make fmt`,
`make fmt-check`, `make lint`, `make security`, `make test`, `make test-browser`,
`make build`, `make preview`, `make ci`).

To run browser checks locally:

```sh
mise exec -- npm exec -- playwright install --only-shell chromium
mise exec -- npm run test:browser
```

## Structure

- `src/pages/` — Astro routes (`index.astro`, `404.astro`)
- `src/layouts/` — shared page layouts (`Site.astro`)
- `src/lib/` — shared site helpers (`site.ts`)
- `src/styles/` — stylesheets (`global.css`)
- `test/` — static artifact (`site.test.mjs`) and Playwright (`http.spec.mjs`) checks

## Using the template

1. Set a project-specific package name and refresh the lockfile:

   ```sh
   npm pkg set name=your-project-name
   npm install --package-lock-only
   ```

2. Replace the placeholder layout, pages, and styles in `src/`, and update
   `test/site.test.mjs` and `test/http.spec.mjs` as routes change.
3. For local builds, `ASTRO_SITE_ORIGIN` defaults to `https://example.com` and
   `ASTRO_BASE_PATH` defaults to `/`. You can test a project subpath locally:

   ```sh
   ASTRO_SITE_ORIGIN=https://example.com ASTRO_BASE_PATH=/project make test
   ```

## Deployment

Pull requests run formatting, linting, Astro typechecking, dependency security,
static artifact verification, and Playwright browser checks. Pushes to `main`
(and manual workflow dispatches) automatically build with the GitHub Pages
origin and base path and deploy `dist/` to GitHub Pages.

In repository **Settings → Pages**, set the publishing source to **GitHub
Actions**.

## License

Apache License 2.0. See [LICENSE](LICENSE).
