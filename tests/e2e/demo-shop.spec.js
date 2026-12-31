const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'https://demo-shop.testsight.dev';

function futureExpiry() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear() % 100).padStart(2, '0');
  return mm + '/' + yy;
}

test('catalog loads with six products', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  const grid = page.locator('[data-testid="product-grid"]');
  await expect(grid.locator('.product-card')).toHaveCount(6);
  await expect(page.locator('[data-testid="product-sku-001"] .price')).toHaveText('$99.99');
});

test('add to cart updates badge and cart line', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="add-to-cart-sku-001"]').click();
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('1');
  await page.goto(BASE_URL + '/#/cart');
  await expect(page.locator('[data-testid="cart-line-sku-001"]')).toBeVisible();
  await expect(page.locator('[data-testid="cart-subtotal"]')).toHaveText('$99.99');
});

test('quantity increment and decrement and remove', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  const add = page.locator('[data-testid="add-to-cart-sku-002"]');
  await add.click();
  await add.click();
  await page.goto(BASE_URL + '/#/cart');
  await expect(page.locator('[data-testid="qty-sku-002"]')).toHaveText('2');
  await page.locator('[data-testid="qty-dec-sku-002"]').click();
  await expect(page.locator('[data-testid="qty-sku-002"]')).toHaveText('1');
  await page.locator('[data-testid="remove-sku-002"]').click();
  await expect(page.locator('[data-testid="cart-empty"]')).toBeVisible();
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('0');
});

test('promo code applies 10% discount', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="add-to-cart-sku-001"]').click();
  await page.goto(BASE_URL + '/#/cart');
  await page.locator('[data-testid="promo-input"]').fill('TESTSIGHT10');
  await page.locator('[data-testid="promo-apply"]').click();
  await expect(page.locator('[data-testid="promo-applied"]')).toBeVisible();
  await expect(page.locator('[data-testid="cart-subtotal"]')).toHaveText('$99.99');
  await expect(page.locator('[data-testid="cart-discount"]')).toHaveText('-$10.00');
  await expect(page.locator('[data-testid="cart-total"]')).toHaveText('$89.99');
});

test('invalid promo code shows error', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="add-to-cart-sku-001"]').click();
  await page.goto(BASE_URL + '/#/cart');
  await page.locator('[data-testid="promo-input"]').fill('BOGUS');
  await page.locator('[data-testid="promo-apply"]').click();
  await expect(page.locator('[data-testid="promo-error"]')).toBeVisible();
  await expect(page.locator('[data-testid="promo-error"]')).toHaveText('Unknown promo code.');
  await expect(page.locator('[data-testid="cart-discount"]')).toHaveText('-$0.00');
});

test('checkout validation blocks empty submit', async ({ page }) => {
  await page.goto(BASE_URL + '/#/checkout');
  await page.locator('[data-testid="place-order"]').click();
  await expect(page.locator('[data-testid="error-name"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-email"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-address"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-country"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-state"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-card"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-expiry"]')).toBeVisible();
  await expect(page.locator('[data-testid="error-cvc"]')).toBeVisible();
  await expect(page.locator('[data-testid="order-confirmation"]')).toBeHidden();
});

test('country selection enables state dropdown', async ({ page }) => {
  await page.goto(BASE_URL + '/#/checkout');
  await expect(page.locator('[data-testid="field-state"]')).toBeDisabled();
  await page.locator('[data-testid="field-country"]').selectOption('US');
  await expect(page.locator('[data-testid="field-state"]')).toBeEnabled();
  await expect(page.locator('[data-testid="field-state"]')).toContainText('California');
});

test('happy path checkout places order', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="add-to-cart-sku-003"]').click();
  await page.goto(BASE_URL + '/#/checkout');
  await page.locator('[data-testid="field-name"]').fill('Demo Shopper');
  await page.locator('[data-testid="field-email"]').fill('demo@example.com');
  await page.locator('[data-testid="field-address"]').fill('1 Test Way');
  await page.locator('[data-testid="field-country"]').selectOption('US');
  await page.locator('[data-testid="field-state"]').selectOption('California');
  await page.locator('[data-testid="field-card"]').fill('4242 4242 4242 4242');
  await page.locator('[data-testid="field-expiry"]').fill(futureExpiry());
  await page.locator('[data-testid="field-cvc"]').fill('123');
  await page.locator('[data-testid="place-order"]').click();
  await expect(page.locator('[data-testid="order-confirmation"]')).toBeVisible();
  await expect(page.locator('[data-testid="order-number"]')).toHaveText(/^DS-/);
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('0');
});

test('back to catalog from order confirmation', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="add-to-cart-sku-005"]').click();
  await page.goto(BASE_URL + '/#/checkout');
  await page.locator('[data-testid="field-name"]').fill('Demo Shopper');
  await page.locator('[data-testid="field-email"]').fill('demo@example.com');
  await page.locator('[data-testid="field-address"]').fill('1 Test Way');
  await page.locator('[data-testid="field-country"]').selectOption('US');
  await page.locator('[data-testid="field-state"]').selectOption('California');
  await page.locator('[data-testid="field-card"]').fill('4242 4242 4242 4242');
  await page.locator('[data-testid="field-expiry"]').fill(futureExpiry());
  await page.locator('[data-testid="field-cvc"]').fill('123');
  await page.locator('[data-testid="place-order"]').click();
  await expect(page.locator('[data-testid="order-confirmation"]')).toBeVisible();
  await page.locator('[data-testid="back-to-catalog"]').click();
  await expect(page.locator('[data-testid="product-grid"]')).toBeVisible();
});

test('search and category filter narrow the catalog', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="catalog-search"]').fill('keyboard');
  await expect(page.locator('[data-testid="product-grid"] .product-card')).toHaveCount(1);
  await expect(page.locator('[data-testid="product-sku-001"]')).toBeVisible();
  await page.locator('[data-testid="catalog-search"]').fill('');
  await page.locator('[data-testid="category-mice"]').click();
  await expect(page.locator('[data-testid="product-grid"] .product-card')).toHaveCount(1);
  await expect(page.locator('[data-testid="product-sku-002"]')).toBeVisible();
});

test('product details modal adds multiple quantity', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="details-sku-001"]').click();
  await expect(page.locator('[data-testid="product-modal"]')).toBeVisible();
  await page.locator('[data-testid="modal-qty-inc"]').click();
  await expect(page.locator('[data-testid="modal-qty"]')).toHaveText('2');
  await page.locator('[data-testid="modal-add-to-cart"]').click();
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('2');
  await expect(page.locator('[data-testid="product-modal"]')).toBeHidden();
});

test('wishlist saves a product for later', async ({ page }) => {
  await page.goto(BASE_URL + '/#/catalog');
  await page.locator('[data-testid="wishlist-sku-003"]').click();
  await expect(page.locator('[data-testid="wishlist-sku-003"]')).toHaveAttribute('aria-pressed', 'true');
  await page.goto(BASE_URL + '/#/account');
  await expect(page.locator('[data-testid="wishlist-item-sku-003"]')).toBeVisible();
});
