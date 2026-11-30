# SPDX-License-Identifier: AGPL-3.0-only
.PHONY: install test e2e build dev

install:
	npm ci

# The locked dependencies, installed the first time they are needed.
node_modules: package-lock.json
	npm ci
	touch node_modules

test: node_modules
	npx vitest run

# Needs the sibling checkouts: nfse-agent (make integration builds its test
# binary), cascalho-server (bundle install) and libnfse; plus softhsm2,
# pkcs11-tool and openssl, as nfse-agent's integration tests do.
e2e: node_modules
	npx playwright test

build: node_modules
	npx vite build

dev: node_modules
	npx vite
