LEANFRAN ?= leanfran

.PHONY: check
check:
	lake build --wfail
	leankeel --output text source check-source --config leankeel.toml --paths Pekopuzzle.lean Pekopuzzle VerifyCli.lean Audit.lean
	lake env lean Audit.lean | diff -u audit.expected -
	cd web && npm run build && node --test *.test.ts && node verify.ts

.PHONY: generate
generate:
	lake build
	$(LEANFRAN) generate

.PHONY: audit
audit:
	lake build
	lake env lean Audit.lean > audit.expected

.PHONY: serve
serve:
	cd web && npm run preview

.PHONY: deploy
deploy:
	cd web && npm run build && cf deploy --profile personal dist
