LEANFRAN ?= leanfran

.PHONY: check
check:
	@expected=$$(sed 's#^.*:v\{0,1\}##; s/[[:space:]]//g' lean-toolchain); \
	actual=$$(lean --version | sed -n 's/^Lean (version \([^, )]*\).*/\1/p' | head -n 1); \
	test -n "$$expected" && test "$$actual" = "$$expected" || { \
		echo "Lean version mismatch: lean-toolchain expects $$expected, got $$actual" >&2; \
		exit 1; \
	}
	lake build --wfail
	$(MAKE) check-generate
	leankeel --output text source check-source --config leankeel.toml --paths Pekopuzzle.lean Pekopuzzle VerifyCli.lean Audit.lean
	lake env lean Audit.lean | diff -u audit.expected -
	npm --prefix web run build
	node --test --test-concurrency=2 web/*.test.ts
	node web/verify.ts

.PHONY: check-generate
check-generate:
	lake build --wfail
	$(LEANFRAN) generate
	git diff --exit-code -- web/src/_lean
	test -z "$$(git status --porcelain -- web/src/_lean)"

.PHONY: generate
generate:
	lake build
	$(LEANFRAN) generate

.PHONY: audit
audit:
	lake build
	lake env lean Audit.lean > audit.expected

# Mutation audit of the executable checkers in the separate Lake package `audit/`.
.PHONY: assay
assay:
	lake -d audit build --wfail

# Browser smoke check of the production build. Set CHROMIUM_PATH to use a browser other than
# the installed Google Chrome.
.PHONY: e2e
e2e:
	npm --prefix web run build
	node web/e2e/smoke.ts

.PHONY: serve
serve:
	npm --prefix web run preview

.PHONY: deploy
deploy: check
	npm --prefix web run build && cd web && cf --profile personal deploy dist
