.PHONY: check
check:
	lake build
	lake env lean Audit.lean | diff -u audit.expected -
	node web/diff-test.mjs

.PHONY: audit
audit:
	lake build
	lake env lean Audit.lean > audit.expected

.PHONY: serve
serve:
	python3 -m http.server 8765 --directory web
