# demo-shop

Static demo shop (catalog, cart, checkout, fake login) used for Testsight automation demos, served at
https://demo-shop.testsight.dev. Pull requests are previewed at
https://demo-shop-staging.testsight.dev before merge.

## Structure

- `site/` — site source (HTML, CSS, JS, product data, SVG assets).
- `scripts/stamp-assets.py` — copies `site/` to an output dir and adds `?v=<sha256[:10]>` cache-busting
  stamps to asset references in HTML. Run during every image build.
- `nginx/default.conf` — nginx server config baked into the image (no-cache HTML, immutable assets).
- `deploy/k8s/` — Kustomize base and `staging` / `prod` overlays. The `staging` and `prod` Git branches
  are deployment pointers updated by CI; Argo CD syncs them into the `demo-shop-staging` and
  `demo-shop-system` namespaces.
- `deploy/argocd/apps/` — Argo CD Applications synced by the `demo-shop-root` Application.
- `.github/actions/` — local composite actions shared by the staging and production workflows
  (image build/push, Kustomize tag update, rollout wait, Testsight run).
- `tests/e2e/demo-shop.spec.js` — Playwright tests (CommonJS, reads `BASE_URL`).

## Local build and run

```bash
docker build -t demo-shop-dev .
docker run --rm -p 8090:8080 demo-shop-dev
```

Then open http://localhost:8090/. Verify the stamped HTML and build version with:

```bash
docker run --rm demo-shop-dev cat /usr/share/nginx/html/index.html
curl -fsS http://localhost:8090/version.txt
```

## Deployment flow

The image is built and pushed to `ghcr.io/markw77/demo-shop:<12-char-sha>`; the tag is immutable per
commit and the build version is served at `/version.txt` so CI can wait for the rollout to finish.

1. **PR → staging** (`.github/workflows/ci.yml`): builds the PR head image, force-updates the
   `staging` branch with the staging overlay pinned to that image, waits for
   `https://demo-shop-staging.testsight.dev/version.txt` to match, then runs `testsight-ci run` in
   inline project mode against staging. No saved test is written from a PR.
2. **Merge → production** (`.github/workflows/release.yml`): builds/reuses the main commit image,
   merges main into the `prod` branch with the production overlay pinned to that image, waits for
   `https://demo-shop.testsight.dev/version.txt` to match, then runs
   `testsight-ci run --save-on-pass --test-id "$TESTSIGHT_TEST_ID"` against production. Only a
   passing production run updates the saved test.

Rollback is a Git revert on the `prod` branch (or an Argo CD rollback); Argo CD reconciles the
previous image.

## Testsight CI setup

Repository secrets and variables:

- `TESTSIGHT_API_KEY` — `ts_...` tenant key.
- `TESTSIGHT_TEST_ID` (variable) — saved test updated on a passing production run.

The staging run uses inline project mode so the PR's test changes are exercised; the saved test keeps
the production base URL and is only updated from `main`.
