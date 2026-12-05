.DEFAULT_GOAL := help

.PHONY: help bootstrap dev fmt fmt-check lint security test test-browser build preview ci

help: ## Show the canonical repository commands.
	@awk 'BEGIN {FS = ":.*## "; print "Repository commands:"} /^[a-zA-Z0-9_-]+:.*## / {printf "  %-18s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

bootstrap: ## Install locked project dependencies.
	@npm ci

node_modules/.package-lock.json: package.json package-lock.json
	@$(MAKE) bootstrap

dev: node_modules/.package-lock.json ## Install dependencies if needed and start the local development server.
	@npm run dev

fmt: ## Format supported files with Biome.
	@npm run format

fmt-check: ## Check formatting with Biome.
	@npm run format:check

lint: ## Run Biome lint and Astro diagnostics.
	@npm run lint
	@npm run check

security: ## Check dependencies for known vulnerabilities.
	@npm audit --audit-level=high

test: build ## Test the built website routes and URLs.
	@npm test

test-browser: build ## Run Playwright browser checks against Astro preview.
	@npm run test:browser

build: ## Build the static website.
	@npm run build

preview: ## Preview the production build locally.
	@npm run preview

ci: fmt-check lint security test ## Run the website checks used in CI.
