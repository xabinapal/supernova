# AGENTS.md

## Purpose and authority

This repository is a reusable Astro website template. When Starlight is
installed, it also renders documentation. Keep the
bootstrap content generic until adapting the template for a project. When
adapting it, base project-specific claims and instructions on verified sources.

This file is the repository-wide operating contract for coding agents. Follow
more specific `AGENTS.md` files only within their subtree.

## Structure and workflows

- `src/pages/` contains Astro pages; when Starlight is installed,
  `src/content/docs/docs/` contains documentation served under `/docs/`.
  `src/components/site/` and `src/layouts/` contain shared components;
  `src/data/` contains example content; `src/lib/` contains shared helpers and
  build configuration, with browser code under `src/lib/browser/`.
  `src/assets/` contains image assets, `src/styles/` contains styling, and
  `public/_headers` configures Cloudflare asset response headers.
  `test/` contains TypeScript checks and their integration runner. Hosting
  constraints and dependency overrides are documented in `README.md`.
- Use Node.js 26.13.1+ in the Node 26 line and npm 12.2.3+ in the npm 12 line. `make dev` installs locked
  dependencies if needed and starts the development server.
- Run `make help` for repository commands. Validate the nearest affected behavior,
  then run applicable formatting, lint, security, test, and build checks. Use
  `make release-gates` for the full site release gate, including browser checks.
  Install Chromium with `npx playwright install --only-shell chromium` first.
  Integration checks use non-delivering fixtures and a temporary build.
- `dist/`, `.astro/`, `.wrangler/`, and `node_modules/` are generated; do not
  commit them.
  `.tmp/` contains temporary test output; do not commit it. Keep npm's lockfile
  synchronized using npm when dependencies change.
- GitHub Actions runs the release checks before deploying to Cloudflare or
  creating a preview; see `README.md`.

## Working discipline

- Inspect the working tree and relevant source before editing. Preserve unrelated
  user changes and keep changes bounded to the requested outcome.
- Do not deploy, publish, change remote settings or DNS, commit, amend, rebase,
  push, or rewrite history unless explicitly authorized.
- Keep local secrets out of source, generated output, logs, and fixtures. Avoid
  committing machine-local configuration.
- Reuse suitable capabilities. Review the maintenance, license, security,
  transitive impact, and operational cost of dependency changes.
- Keep documentation, configuration, Make targets, and CI synchronized when
  their behavior changes. Public claims and instructions must be verifiable.
- Preserve accessible semantic markup, keyboard navigation, focus visibility,
  readable contrast, responsive layouts, and reduced-motion behavior.

## Commits and completion

Use lowercase Conventional Commit titles without scopes: `feat`, `fix`, `docs`,
`refactor`, `perf`, `test`, `build`, `ci`, `chore`, or `revert`. Use `!` only
for intentional breaking changes. Do not add AI attribution or generated-by
statements. Commit only when authorized and at validated checkpoints.

Before declaring work complete, run applicable checks, confirm generated output
and the working tree contain no accidental files or secrets, update affected
documentation, and report checks not run and remaining risks. Update this file
when stable repository boundaries or workflows change.
