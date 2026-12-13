# List all commands
default:
    @just --list

# Install dependencies from the lockfile
install:
    npm ci

# Dev server at http://localhost:4321
run:
    npm run dev

# Unit tests only
test:
    npm test

# Check external links
links:
    npm run links

# Tests + coverage gate
coverage:
    npm run coverage

# Full gate: coverage + static build
check:
    npm run check

# Static build into dist/ (runs the gate first)
build:
    npm run build

# Manual deploy (Cloudflare auto-deploys on push; use only if needed)
deploy:
    npm run deploy
