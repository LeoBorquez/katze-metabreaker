SHELL := /bin/sh

.PHONY: data refresh japan dev build test

data:
	# Rebuild the graph and the website's data files from graph/events.
	python3 graph/meta.py build
	python3 graph/meta.py export
	python3 graph/meta.py sprites
	python3 graph/meta.py pictures

refresh:
	# Download new tournaments, look up new cards, then rebuild.
	python3 graph/meta.py fetch
	python3 graph/meta.py build
	python3 graph/meta.py cards
	python3 graph/meta.py export
	python3 graph/meta.py sprites
	python3 graph/meta.py pictures

japan:
	# Save the City League lists for the dates in graph/config.json, then rebuild.
	python3 graph/meta.py japan
	python3 graph/meta.py export
	python3 graph/meta.py sprites
	python3 graph/meta.py pictures

dev:
	pnpm dev

build:
	pnpm build

test:
	cd graph && python3 -m unittest
	pnpm lint
	pnpm typecheck
	pnpm test
