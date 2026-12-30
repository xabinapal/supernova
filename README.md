# Astro website starter

A reusable static website built with Astro. When Starlight is installed, the
starter also provides documentation at `/docs/`. Replace the sample content and
assets when adapting it for a project.

## Get started

Use Node.js 26.13.1 or later in the Node 26 line, npm 12.2.3 or later in the
npm 12 line, and Make. If you use mise, `mise install` installs the versions in
[mise.toml](mise.toml); prefix the commands below with `mise exec --`.

```sh
make dev
```

This installs dependencies when needed and starts the site at
`http://localhost:4321`.

## Customize

- Set the site details, colors, navigation and labels in `src/lib/site.ts`.
- Set the social image and any critical font preloads in `src/lib/site-assets.ts`.
  System fonts need no preloads.
- Edit website pages in `src/pages/`. When Starlight is installed, edit
  documentation in `src/content/docs/docs/`.
- Reuse the components in `src/components/site/` and layouts in `src/layouts/`.
- Replace images and icons in `src/assets/`, including `og-image.png`, and
  adjust the styles in `src/styles/`. Import images before passing them to
  shared components.

## Configuration

Copy `.env.example` to `.env` for optional settings. Analytics is disabled by
default. To enable it, set `PUBLIC_ENABLE_CONSENT=true` and
`PUBLIC_GA_MEASUREMENT_ID`, then update the consent inventory in
`src/data/cookies.ts` and your site's privacy information. `PUBLIC_*` values
are included in the generated site and must not contain secrets.

`PUBLIC_CLOUDFLARE_COOKIE` lists `cf_clearance` under necessary cookies. It
defaults to `false` on GitHub Pages and `true` on Cloudflare. Set it to `true`
for GitHub Pages behind Cloudflare. Cloudflare controls when it sets the cookie.

Production builds generate `/sitemap.xml` and `/llms.txt`, with Markdown
alternatives for indexable pages such as `/features.md`. Add
`data-llms-ignore` to an element to exclude it from the Markdown. Run
`make build` and `make preview` to view these files locally; the development
server does not generate them.

`SITE_NOINDEX=true` adds an `X-Robots-Tag: noindex` header on Cloudflare
without changing the pages or disabling integrations. To exclude individual
pages, add their paths to `noindexPaths` in `src/lib/indexing.ts`.

Export `ASTRO_SITE_ORIGIN` and `ASTRO_BASE_PATH` to set the public URL and
path. They default to `https://example.com` and `/` for local builds.

## Build and check

```sh
make build          # Build the site in dist/
make preview        # Preview the existing build
make test           # Check the built site
make release-gates  # Run all checks, including browser tests
```

Browser checks require Chromium: `npx playwright install --only-shell chromium`.
On Linux, Playwright may also need system dependencies (`--with-deps`). Default
builds are tested with the local Cloudflare Worker. Run `make help` to see all
available commands.

CI runs the full suite for the configured path. The extra `/project` build
runs the artifact checks and browser tests marked `@subpath`.

## Deploy

Change the Worker name in `wrangler.jsonc`. In GitHub Actions settings, add:

- The repository variable `ASTRO_SITE_ORIGIN`, set to the public site origin.
  Add `ASTRO_BASE_PATH` and the `PUBLIC_*` variables if needed.
- The secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Create a
  scoped token using Cloudflare's **Edit Cloudflare Workers** template.

For a custom domain, [add it to `routes` in `wrangler.jsonc`](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/#set-up-a-custom-domain-in-your-wrangler-configuration-file).
Setting `ASTRO_SITE_ORIGIN` alone does not attach the domain. Preview URLs use
your Cloudflare account's `workers.dev` subdomain.

GitHub Actions deploys the checked build to Cloudflare after all checks pass:
`main` goes to production, and `develop` and same-repository pull requests get
previews when deployment settings are available. Pull requests without those
settings still run checks. All deployments use the same single-line `PUBLIC_*`
repository variables. Previews set `SITE_NOINDEX=true` and remain publicly
accessible.

Disable Cloudflare Workers Builds production and preview triggers if the
repository is connected there; otherwise they can deploy without these checks.

The site is served from `/` by default. For a subpath, set `ASTRO_BASE_PATH`
and `assets.base_path` in `wrangler.jsonc` to the same prefix. Run
`npx wrangler dev` after building to preview Cloudflare's asset routing and
headers locally. GitHub Actions runs checks for pull requests and pushes to
`main`, `develop`, and `cloudflare`.

## Maintenance

The temporary SVGO overrides in `package.json` address vulnerable selector
dependencies. Review the [upstream update](https://github.com/svg/svgo/pull/2357)
before removing them, and rerun the audit and SVG, artifact, and browser checks.

## License

Apache License 2.0. See [LICENSE](LICENSE).
