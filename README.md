# demo-shop

Static demo shop (catalog, cart, checkout, fake login) used for Testsight automation demos, served at
https://demo-shop.testsight.dev.

## Structure

- `site/` — site source (HTML, CSS, JS, product data, SVG assets).
- `scripts/stamp-assets.py` — copies `site/` to an output dir and adds `?v=<sha256[:10]>` cache-busting
  stamps to asset references in HTML. Run during every image build.
- `nginx/default.conf` — nginx server config baked into the image (no-cache HTML, immutable assets).
- `tests/e2e/demo-shop.spec.js` — Playwright tests (CommonJS, reads `BASE_URL`, defaults to the live site).

## Local build and run

```bash
docker build -t demo-shop-dev .
docker run --rm -p 8090:8080 demo-shop-dev
```

Then open http://localhost:8090/. Verify the stamped HTML with:

```bash
docker run --rm demo-shop-dev cat /usr/share/nginx/html/index.html
```

## Deployment

CI builds and pushes `ghcr.io/markw77/demo-shop:<12-char-sha>` on every push to `main` (no `:latest`).
`markw77/testsight` pins the image tag in `deploy/argocd/apps/demo-shop/deployment.yaml`; bumping that
tag is a manual change and Argo CD deploys it.

## Testsight CI

`.github/workflows/ci.yml` runs `testsight-ci` in inline project mode against the live deployed site
(`TESTSIGHT_PROJECT_DIR=tests/e2e`, `TESTSIGHT_BASE_URL=https://demo-shop.testsight.dev`) using the
default hosted controller/collector URLs. It needs the `TESTSIGHT_API_KEY` repository secret (a `ts_...`
tenant key) and the `TESTSIGHT_TEST_ID` repository variable pointing at a saved test.

On a passing run, `testsight-ci run --save-on-pass --test-id "$TESTSIGHT_TEST_ID"` updates that saved
test in place, so the latest CI-verified payload can be rerun from the dashboard without creating
duplicates. Failed runs leave the saved test unchanged.

Because the tests target the live deployment, a push verifies the currently deployed image, not the image
built from that commit. The workflow turns green after the image tag is bumped in `markw77/testsight` and
Argo CD syncs.

Run locally without the workflow:

```bash
TESTSIGHT_API_KEY=ts_... TESTSIGHT_PROJECT_DIR=tests/e2e \
  TESTSIGHT_BASE_URL=https://demo-shop.testsight.dev testsight-ci run
```
