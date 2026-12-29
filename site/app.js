'use strict';
var PRODUCTS = [];
var productsLoaded = false;
var cart = loadCart();
var wishlist = loadStoredList('demo-shop-wishlist');
var recent = loadStoredList('demo-shop-recent');
var orders = loadStoredList('demo-shop-orders');
var promoApplied = false;
var shipping = loadStoredString('demo-shop-shipping', 'standard');
var activeModal = null;
var pendingProduct = null;
var productQty = 1;
var filters = { category: 'all', sort: 'featured', query: '' };
var SHIPPING_COSTS = { standard: 0, express: 12.5 };
var GIFT_WRAP_COST = 4.99;

function readStorage(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw === null ? fallback : raw;
  } catch (e) {
    return fallback;
  }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* storage disabled */ }
}
function loadCart() {
  try { return JSON.parse(readStorage('demo-shop-cart', '{}')) || {}; } catch (e) { return {}; }
}
function loadStoredList(key) {
  try {
    var parsed = JSON.parse(readStorage(key, '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}
function saveList(key, list) { writeStorage(key, JSON.stringify(list)); }
function loadStoredString(key, fallback) {
  var value = readStorage(key, null);
  return value === null ? fallback : value;
}
function saveCart() { writeStorage('demo-shop-cart', JSON.stringify(cart)); renderCartBadge(); }
function findProduct(id) {
  return PRODUCTS.find(function (p) { return p.id === id; }) || null;
}
function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function cartLines() {
  return Object.keys(cart).map(function (id) {
    var p = findProduct(id);
    return p ? { product: p, qty: cart[id] } : null;
  }).filter(Boolean);
}
function cartSubtotal() {
  return cartLines().reduce(function (sum, l) { return sum + l.product.price * l.qty; }, 0);
}
function shippingCost() {
  if (!Object.keys(cart).length) return 0;
  return SHIPPING_COSTS[shipping] || 0;
}
function money(n) { return '$' + n.toFixed(2); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function showToast(msg, kind) {
  var root = document.getElementById('toast-root');
  while (root.children.length >= 3) root.removeChild(root.firstChild);
  var t = document.createElement('div');
  t.className = 'toast ' + (kind || 'success');
  t.textContent = msg;
  t.setAttribute('data-testid', 'toast');
  root.appendChild(t);
  setTimeout(function () { t.remove(); }, 4000);
}

function openModal(html, kind) {
  var root = document.getElementById('modal-root');
  document.getElementById('modal-content').innerHTML = html;
  root.querySelector('.modal').classList.toggle('wide', kind === 'product');
  activeModal = kind || 'generic';
  root.classList.remove('hidden');
}
function closeModal(silent) {
  var root = document.getElementById('modal-root');
  if (root.classList.contains('hidden')) return;
  root.classList.add('hidden');
  document.getElementById('modal-content').innerHTML = '';
  root.querySelector('.modal').classList.remove('wide');
  var wasProduct = activeModal === 'product';
  activeModal = null;
  if (!silent && wasProduct && location.hash.indexOf('#/product/') === 0) {
    location.hash = '#/catalog';
  }
}

function preferredTheme() {
  var explicit = document.documentElement.getAttribute('data-theme');
  if (explicit === 'dark' || explicit === 'light') return explicit;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function updateThemeButton() {
  var btn = document.getElementById('theme-toggle');
  if (!btn) return;
  var theme = preferredTheme();
  btn.textContent = theme === 'dark' ? 'Light' : 'Dark';
  btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
}
function applyStoredTheme() {
  var stored = loadStoredString('demo-shop-theme', '');
  if (stored === 'dark' || stored === 'light') document.documentElement.setAttribute('data-theme', stored);
  updateThemeButton();
}
function toggleTheme() {
  var next = preferredTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  writeStorage('demo-shop-theme', next);
  updateThemeButton();
}

function parseRoute() {
  var raw = location.hash || '#/catalog';
  var parts = raw.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'product' && parts[1]) {
    return { tab: 'catalog', product: decodeURIComponent(parts[1]) };
  }
  var tabs = ['catalog', 'cart', 'checkout', 'account'];
  return { tab: tabs.indexOf(parts[0]) === -1 ? 'catalog' : parts[0], product: null };
}

function route() {
  var info = parseRoute();
  ['catalog', 'cart', 'checkout', 'account'].forEach(function (name) {
    document.getElementById('view-' + name).classList.toggle('hidden', name !== info.tab);
    document.querySelector('[data-tab="' + name + '"]').classList.toggle('active', name === info.tab);
  });
  if (info.tab === 'cart') renderCart();
  if (info.tab === 'checkout') {
    document.getElementById('checkout-form').classList.remove('hidden');
    document.getElementById('checkout-summary').classList.remove('hidden');
    document.getElementById('order-confirmation').classList.add('hidden');
    renderCheckoutSummary();
  }
  if (info.tab === 'account') renderAccount();
  if (info.tab === 'catalog') {
    renderCategoryChips();
    renderProducts();
    renderRecentlyViewed();
  }
  if (info.product) {
    pendingProduct = info.product;
    if (PRODUCTS.length) {
      pendingProduct = null;
      openProduct(info.product);
    }
  } else if (activeModal === 'product') {
    closeModal(true);
  }
}

function productSkeleton() {
  var html = '';
  for (var i = 0; i < 6; i += 1) {
    html += '<div class="skeleton-card" aria-hidden="true"><div class="skeleton-media"></div>' +
      '<div class="skeleton-line"></div><div class="skeleton-line short"></div></div>';
  }
  return html;
}

function renderCatalog() {
  var grid = document.getElementById('product-grid');
  var status = document.getElementById('catalog-status');
  var err = document.getElementById('catalog-error');
  err.classList.add('hidden');
  status.innerHTML = '';
  productsLoaded = false;
  grid.innerHTML = productSkeleton();
  fetch('/products.json', { cache: 'no-cache' }).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }).then(function (data) {
    PRODUCTS = Array.isArray(data) ? data : [];
    productsLoaded = true;
    renderCategoryChips();
    renderProducts();
    renderRecentlyViewed();
    renderWishlist();
    if (pendingProduct) {
      var wanted = pendingProduct;
      pendingProduct = null;
      openProduct(wanted);
    }
  }).catch(function () {
    productsLoaded = false;
    grid.innerHTML = '';
    err.classList.remove('hidden');
  });
}

function filteredProducts() {
  var query = filters.query.trim().toLowerCase();
  var list = PRODUCTS.filter(function (p) {
    if (filters.category !== 'all' && slug(p.category) !== filters.category) return false;
    if (!query) return true;
    var haystack = [p.name, p.category, p.tagline, p.description].concat(p.specs || []).join(' ').toLowerCase();
    return haystack.indexOf(query) !== -1;
  });
  var sorted = list.slice();
  if (filters.sort === 'price-asc') sorted.sort(function (a, b) { return a.price - b.price; });
  else if (filters.sort === 'price-desc') sorted.sort(function (a, b) { return b.price - a.price; });
  else if (filters.sort === 'rating') sorted.sort(function (a, b) { return b.rating - a.rating; });
  else if (filters.sort === 'name') sorted.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return sorted;
}

function starsHtml(p) {
  return '<span class="stars" aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span>' +
    '<span>' + Number(p.rating).toFixed(1) + '</span><span>(' + p.reviews + ')</span>';
}
function stockPillHtml(p) {
  var stock = Number(p.stock) || 0;
  if (stock <= 5) return '<span class="stock-pill low">Only ' + stock + ' left</span>';
  return '<span class="stock-pill">In stock</span>';
}
function productCardHtml(p) {
  var saved = wishlist.indexOf(p.id) !== -1;
  return '<article class="product-card" data-testid="product-' + p.id + '">' +
    '<div class="product-media">' +
      '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" loading="lazy">' +
      stockPillHtml(p) +
      '<button type="button" class="wishlist-btn" data-wishlist="' + p.id + '" data-testid="wishlist-' + p.id + '" ' +
        'aria-pressed="' + (saved ? 'true' : 'false') + '" aria-label="Save ' + escapeHtml(p.name) + ' for later">&#9829;</button>' +
    '</div>' +
    '<span class="category-chip">' + escapeHtml(p.category) + '</span>' +
    '<h3>' + escapeHtml(p.name) + '</h3>' +
    '<p class="product-tagline">' + escapeHtml(p.tagline || '') + '</p>' +
    '<div class="rating">' + starsHtml(p) + '</div>' +
    '<div class="price-row"><span class="price">' + money(p.price) + '</span></div>' +
    '<div class="product-actions">' +
      '<button type="button" class="button primary" data-add="' + p.id + '" data-testid="add-to-cart-' + p.id + '">Add to cart</button>' +
      '<button type="button" class="button" data-details="' + p.id + '" data-testid="details-' + p.id + '">Details</button>' +
    '</div>' +
  '</article>';
}

function renderProducts() {
  var grid = document.getElementById('product-grid');
  var empty = document.getElementById('catalog-empty');
  var count = document.getElementById('catalog-count');
  if (!productsLoaded) {
    grid.innerHTML = productSkeleton();
    empty.classList.add('hidden');
    count.textContent = '';
    return;
  }
  var list = filteredProducts();
  grid.innerHTML = list.map(productCardHtml).join('');
  empty.classList.toggle('hidden', list.length !== 0);
  count.textContent = list.length + ' of ' + PRODUCTS.length + ' product' + (PRODUCTS.length === 1 ? '' : 's');
}

function renderCategoryChips() {
  var host = document.getElementById('category-chips');
  if (!host) return;
  if (!productsLoaded) {
    host.innerHTML = '';
    return;
  }
  var cats = [{ slug: 'all', label: 'All' }];
  PRODUCTS.forEach(function (p) {
    var s = slug(p.category);
    if (!cats.some(function (c) { return c.slug === s; })) cats.push({ slug: s, label: p.category });
  });
  host.innerHTML = cats.map(function (c) {
    return '<button type="button" class="chip" data-category="' + c.slug + '" data-testid="category-' + c.slug + '" ' +
      'aria-pressed="' + (filters.category === c.slug ? 'true' : 'false') + '">' + escapeHtml(c.label) + '</button>';
  }).join('');
}

function rememberRecent(id) {
  recent = recent.filter(function (item) { return item !== id; });
  recent.unshift(id);
  recent = recent.slice(0, 4);
  saveList('demo-shop-recent', recent);
}

function renderRecentlyViewed() {
  var section = document.getElementById('recently-viewed');
  var grid = document.getElementById('recent-grid');
  if (!section || !grid) return;
  var items = recent.map(findProduct).filter(Boolean);
  if (!items.length) {
    section.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }
  section.classList.remove('hidden');
  grid.innerHTML = items.map(function (p) {
    return '<button type="button" class="recent-card" data-details="' + p.id + '" data-testid="recent-' + p.id + '">' +
      '<img src="' + escapeHtml(p.image) + '" alt="" loading="lazy">' +
      '<span class="recent-name">' + escapeHtml(p.name) + '</span>' +
      '<span class="price">' + money(p.price) + '</span>' +
    '</button>';
  }).join('');
}

function productModalHtml(p) {
  var stock = Number(p.stock) || 0;
  return '<div class="product-modal" data-testid="product-modal">' +
    '<div class="product-modal-media"><img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '"></div>' +
    '<div class="product-modal-body">' +
      '<span class="category-chip">' + escapeHtml(p.category) + '</span>' +
      '<h2>' + escapeHtml(p.name) + '</h2>' +
      '<p class="muted">' + escapeHtml(p.description || '') + '</p>' +
      '<div class="rating">' + starsHtml(p) + '</div>' +
      '<p class="price">' + money(p.price) + '</p>' +
      '<p class="stock-line' + (stock <= 5 ? ' low' : '') + '">' +
        (stock <= 5 ? 'Only ' + stock + ' left' : 'In stock — ' + stock + ' available') + '</p>' +
      '<ul class="specs">' + (p.specs || []).map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('') + '</ul>' +
      '<div class="stepper">' +
        '<button type="button" data-modal-qty-dec data-testid="modal-qty-dec" aria-label="Decrease quantity">&minus;</button>' +
        '<span data-testid="modal-qty">1</span>' +
        '<button type="button" data-modal-qty-inc data-testid="modal-qty-inc" aria-label="Increase quantity">+</button>' +
      '</div>' +
      '<button type="button" class="button primary" data-modal-add="' + p.id + '" data-testid="modal-add-to-cart">Add to cart</button>' +
    '</div>' +
  '</div>';
}

function openProduct(id) {
  var p = findProduct(id);
  if (!p) return;
  productQty = 1;
  rememberRecent(id);
  renderRecentlyViewed();
  openModal(productModalHtml(p), 'product');
}
function updateModalQty() {
  var el = document.querySelector('[data-testid="modal-qty"]');
  if (el) el.textContent = String(productQty);
}

function renderCartBadge() {
  var count = Object.values(cart).reduce(function (a, b) { return a + b; }, 0);
  document.querySelector('[data-testid="cart-count"]').textContent = count;
}

function addToCart(id, qty) {
  var product = findProduct(id);
  if (!product) return;
  var amount = qty || 1;
  cart[id] = (cart[id] || 0) + amount;
  saveCart();
  renderCart();
  showToast(amount > 1 ? 'Added ' + amount + ' \u00d7 ' + product.name : 'Added to cart', 'success');
}

function renderCart() {
  var lines = cartLines();
  var empty = document.getElementById('cart-empty');
  var table = document.getElementById('cart-table');
  var summary = document.getElementById('cart-summary');
  empty.classList.toggle('hidden', lines.length !== 0);
  table.classList.toggle('hidden', lines.length === 0);
  summary.classList.toggle('hidden', lines.length === 0);
  var shippingSelect = document.getElementById('shipping-method');
  if (shippingSelect) shippingSelect.value = shipping;
  var tbody = document.getElementById('cart-lines');
  tbody.innerHTML = lines.map(function (l) {
    var p = l.product;
    return '<tr data-testid="cart-line-' + p.id + '">' +
      '<td><div class="cart-item"><img class="cart-thumb" src="' + escapeHtml(p.image || '') + '" alt="">' +
        '<span>' + escapeHtml(p.name) + '</span></div></td>' +
      '<td>' + money(p.price) + '</td>' +
      '<td><button class="qty-btn" data-dec="' + p.id + '" data-testid="qty-dec-' + p.id + '">-</button> ' +
      '<span data-testid="qty-' + p.id + '">' + l.qty + '</span> ' +
      '<button class="qty-btn" data-inc="' + p.id + '" data-testid="qty-inc-' + p.id + '">+</button></td>' +
      '<td>' + money(p.price * l.qty) + '</td>' +
      '<td><button class="button sm" data-remove="' + p.id + '" data-testid="remove-' + p.id + '">Remove</button></td></tr>';
  }).join('');
  var sub = cartSubtotal();
  var discount = promoApplied ? sub * 0.10 : 0;
  var ship = shippingCost();
  document.getElementById('cart-subtotal').textContent = money(sub);
  document.getElementById('cart-discount').textContent = '-' + money(discount);
  document.getElementById('cart-shipping').textContent = money(ship);
  document.getElementById('cart-total').textContent = money(Math.max(0, sub - discount) + ship);
  document.getElementById('promo-applied').classList.toggle('hidden', !promoApplied);
  renderCartBadge();
  if (!document.getElementById('view-checkout').classList.contains('hidden')) renderCheckoutSummary();
}

function toggleWishlist(id) {
  var index = wishlist.indexOf(id);
  if (index === -1) {
    wishlist.push(id);
    showToast('Saved to wishlist', 'success');
  } else {
    wishlist.splice(index, 1);
    showToast('Removed from wishlist', 'success');
  }
  saveList('demo-shop-wishlist', wishlist);
  syncWishlistButtons();
  renderWishlist();
}
function syncWishlistButtons() {
  document.querySelectorAll('[data-wishlist]').forEach(function (btn) {
    var saved = wishlist.indexOf(btn.getAttribute('data-wishlist')) !== -1;
    btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
  });
}
function renderWishlist() {
  var empty = document.getElementById('wishlist-empty');
  var host = document.getElementById('wishlist-list');
  if (!host || !empty) return;
  var items = wishlist.map(findProduct).filter(Boolean);
  empty.classList.toggle('hidden', items.length !== 0);
  host.innerHTML = items.map(function (p) {
    return '<div class="wishlist-item" data-testid="wishlist-item-' + p.id + '">' +
      '<img src="' + escapeHtml(p.image) + '" alt="">' +
      '<div class="meta"><strong>' + escapeHtml(p.name) + '</strong>' +
        '<span class="muted">' + money(p.price) + '</span></div>' +
      '<div class="row-actions">' +
        '<button type="button" class="button sm" data-wishlist-add="' + p.id + '" data-testid="wishlist-add-' + p.id + '">Add to cart</button>' +
        '<button type="button" class="button sm" data-wishlist-remove="' + p.id + '" data-testid="wishlist-remove-' + p.id + '">Remove</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function saveOrder(order) {
  orders.unshift(order);
  orders = orders.slice(0, 10);
  saveList('demo-shop-orders', orders);
}
function renderOrders() {
  var empty = document.getElementById('order-history-empty');
  var host = document.getElementById('order-history');
  if (!host || !empty) return;
  empty.classList.toggle('hidden', orders.length !== 0);
  host.innerHTML = orders.map(function (o) {
    return '<div class="order-row" data-testid="order-row-' + o.number + '">' +
      '<span class="order-num">' + escapeHtml(o.number) + '</span>' +
      '<span class="muted">' + escapeHtml(o.date) + '</span>' +
      '<span>' + o.items + ' item' + (o.items === 1 ? '' : 's') + '</span>' +
      '<span class="order-total">' + money(o.total) + '</span>' +
    '</div>';
  }).join('');
}

function giftWrapSelected() {
  var box = document.getElementById('f-giftwrap');
  return Boolean(box && box.checked);
}
function renderCheckoutSummary() {
  var linesHost = document.getElementById('checkout-summary-lines');
  if (!linesHost) return;
  var lines = cartLines();
  linesHost.innerHTML = lines.length
    ? lines.map(function (l) {
        return '<div class="summary-line" data-testid="summary-line-' + l.product.id + '">' +
          '<span>' + escapeHtml(l.product.name) + ' \u00d7 ' + l.qty + '</span>' +
          '<span>' + money(l.product.price * l.qty) + '</span></div>';
      }).join('')
    : '<p class="muted">Your cart is empty.</p>';
  var sub = cartSubtotal();
  var discount = promoApplied ? sub * 0.10 : 0;
  var ship = shippingCost();
  var gift = giftWrapSelected() ? GIFT_WRAP_COST : 0;
  document.getElementById('summary-subtotal').textContent = money(sub);
  document.getElementById('summary-discount').textContent = '-' + money(discount);
  document.getElementById('summary-shipping').textContent = money(ship);
  document.getElementById('summary-gift-row').classList.toggle('hidden', gift === 0);
  document.getElementById('summary-gift').textContent = money(GIFT_WRAP_COST);
  document.getElementById('summary-total').textContent = money(Math.max(0, sub - discount) + ship + gift);
}

var COUNTRIES = {
  'US': ['California', 'New York', 'Texas', 'Washington'],
  'CA': ['Ontario', 'Quebec', 'British Columbia', 'Alberta'],
  'GB': ['England', 'Scotland', 'Wales', 'Northern Ireland'],
  'DE': ['Bavaria', 'Berlin', 'Hesse', 'Saxony']
};
function populateCountries() {
  var sel = document.getElementById('f-country');
  Object.keys(COUNTRIES).forEach(function (code) {
    var opt = document.createElement('option');
    opt.value = code;
    opt.textContent = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', DE: 'Germany' }[code];
    sel.appendChild(opt);
  });
}
function populateStates(country) {
  var sel = document.getElementById('f-state');
  sel.innerHTML = '';
  var states = COUNTRIES[country] || [];
  if (!states.length) {
    sel.disabled = true;
    sel.innerHTML = '<option value="">Select a country first</option>';
    return;
  }
  sel.disabled = false;
  sel.innerHTML = '<option value="">Select a state/region</option>' +
    states.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('');
}

function luhnValid(num) {
  var digits = num.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  var sum = 0, alt = false;
  for (var i = digits.length - 1; i >= 0; i--) {
    var d = digits.charCodeAt(i) - 48;
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}
function expiryValid(v) {
  var m = /^(\d{2})\/(\d{2})$/.exec(v.trim());
  if (!m) return false;
  var mm = +m[1], yy = 2000 + +m[2];
  if (mm < 1 || mm > 12) return false;
  var now = new Date();
  var end = new Date(yy, mm, 0, 23, 59, 59);
  return end >= now;
}
function emailValid(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); }

function setFieldError(id, msg) {
  var input = document.getElementById(id);
  var err = document.querySelector('[data-testid="error-' + id.replace('f-', '') + '"]');
  if (err) { err.textContent = msg || ''; err.classList.toggle('hidden', !msg); }
  if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
}
var FIELD_RULES = {
  'f-name': function () { return document.getElementById('f-name').value.trim() ? '' : 'Name is required.'; },
  'f-email': function () { return emailValid(document.getElementById('f-email').value) ? '' : 'Enter a valid email address.'; },
  'f-address': function () { return document.getElementById('f-address').value.trim() ? '' : 'Address is required.'; },
  'f-country': function () { return document.getElementById('f-country').value ? '' : 'Select a country.'; },
  'f-state': function () { return document.getElementById('f-state').value ? '' : 'Select a state/region.'; },
  'f-card': function () { return luhnValid(document.getElementById('f-card').value) ? '' : 'Enter a valid card number.'; },
  'f-expiry': function () { return expiryValid(document.getElementById('f-expiry').value) ? '' : 'Expiry must be a future MM/YY date.'; },
  'f-cvc': function () { return /^\d{3,4}$/.test(document.getElementById('f-cvc').value.trim()) ? '' : 'CVC must be 3-4 digits.'; }
};
function validateField(id) { return setFieldError(id, FIELD_RULES[id]()); }
function validateCheckout() {
  var ok = true;
  Object.keys(FIELD_RULES).forEach(function (id) { ok = validateField(id) && ok; });
  return ok;
}

function updateCardBrand(digits) {
  var brandEl = document.getElementById('card-brand');
  if (!brandEl) return;
  var brand = '';
  if (/^4/.test(digits)) brand = 'Visa';
  else if (/^(5[1-5]|2[2-7])/.test(digits)) brand = 'Mastercard';
  else if (/^3[47]/.test(digits)) brand = 'Amex';
  else if (digits.length >= 2) brand = 'Card';
  brandEl.textContent = brand;
  brandEl.classList.toggle('hidden', !brand);
}

function isSignedIn() { return sessionStorage.getItem('demo-shop-session') === 'demo'; }
function renderAccount() {
  document.getElementById('account-signed-out').classList.toggle('hidden', isSignedIn());
  document.getElementById('account-signed-in').classList.toggle('hidden', !isSignedIn());
  renderWishlist();
  renderOrders();
}
function openLoginModal() {
  openModal(
    '<h2>Sign in</h2>' +
    '<form id="login-form" data-testid="login-form">' +
    '<div class="field"><label for="login-user">Username</label><input id="login-user" data-testid="login-username" autocomplete="username"></div>' +
    '<div class="field"><label for="login-pass">Password</label><input id="login-pass" type="password" data-testid="login-password" autocomplete="current-password"></div>' +
    '<div id="login-error" class="field-error hidden" data-testid="login-error">Invalid credentials.</div>' +
    '<button type="submit" class="button primary" data-testid="login-submit">Sign in</button>' +
    '</form>', 'login');
  document.getElementById('login-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var u = document.getElementById('login-user').value.trim();
    var p = document.getElementById('login-pass').value;
    if (u === 'demo' && p === 'demo1234') {
      sessionStorage.setItem('demo-shop-session', 'demo');
      closeModal();
      renderAccount();
      showToast('Signed in as demo', 'success');
    } else {
      document.getElementById('login-error').classList.remove('hidden');
    }
  });
}
function openLogoutModal() {
  var html = '<h2>Log out?</h2><p>Still shopping?</p><div class="field-row">' +
    '<button type="button" class="button" id="stay-btn" data-testid="stay-shopping">Keep shopping</button>' +
    '<button type="button" class="button primary" id="confirm-logout" data-testid="confirm-logout">Log out</button></div>';
  openModal(html, 'logout');
  document.getElementById('stay-btn').addEventListener('click', function () { closeModal(); });
  document.getElementById('confirm-logout').addEventListener('click', function () {
    sessionStorage.removeItem('demo-shop-session');
    closeModal();
    renderAccount();
    showToast('Signed out', 'success');
  });
}

var FAQ = [
  { q: 'Do you ship internationally?', a: 'This is a demo shop; no orders are actually shipped.' },
  { q: 'What is your return policy?', a: 'Returns are accepted within 30 days for unused items.' },
  { q: 'Which payment methods are accepted?', a: 'We accept all major cards. Card numbers are validated locally only.' },
  { q: 'Can I save products for later?', a: 'Yes — tap the heart on a product to add it to your wishlist, then find it under Account.' },
  { q: 'How do promo codes work?', a: 'Enter TESTSIGHT10 in the cart to take 10% off the subtotal. Unknown codes show an error.' }
];
function renderFaq() {
  document.getElementById('faq-accordion').innerHTML = FAQ.map(function (item, i) {
    return '<div class="accordion-item"><button type="button" class="accordion-toggle" data-testid="faq-toggle-' + i + '" ' +
      'aria-expanded="false" data-faq="' + i + '">' + escapeHtml(item.q) + '</button>' +
      '<div class="accordion-panel hidden" data-testid="faq-panel-' + i + '"><p>' + escapeHtml(item.a) + '</p></div></div>';
  }).join('');
}

document.addEventListener('click', function (ev) {
  var t = ev.target;
  if (!(t instanceof Element)) return;
  var wish = t.closest('[data-wishlist]');
  if (wish) { toggleWishlist(wish.getAttribute('data-wishlist')); return; }
  var wishAdd = t.closest('[data-wishlist-add]');
  if (wishAdd) { addToCart(wishAdd.getAttribute('data-wishlist-add'), 1); return; }
  var wishRemove = t.closest('[data-wishlist-remove]');
  if (wishRemove) { toggleWishlist(wishRemove.getAttribute('data-wishlist-remove')); return; }
  var add = t.closest('[data-add]');
  if (add) { addToCart(add.getAttribute('data-add'), 1); return; }
  var details = t.closest('[data-details]');
  if (details) {
    var detailId = details.getAttribute('data-details');
    var targetHash = '#/product/' + detailId;
    if (location.hash === targetHash) openProduct(detailId);
    else location.hash = targetHash;
    return;
  }
  var mInc = t.closest('[data-modal-qty-inc]');
  if (mInc) { productQty = Math.min(99, productQty + 1); updateModalQty(); return; }
  var mDec = t.closest('[data-modal-qty-dec]');
  if (mDec) { productQty = Math.max(1, productQty - 1); updateModalQty(); return; }
  var mAdd = t.closest('[data-modal-add]');
  if (mAdd) { addToCart(mAdd.getAttribute('data-modal-add'), productQty); closeModal(); return; }
  var chip = t.closest('[data-category]');
  if (chip) {
    filters.category = chip.getAttribute('data-category');
    renderCategoryChips();
    renderProducts();
    return;
  }
  var inc = t.closest('[data-inc]');
  if (inc) { cart[inc.getAttribute('data-inc')]++; saveCart(); renderCart(); return; }
  var dec = t.closest('[data-dec]');
  if (dec) {
    var decId = dec.getAttribute('data-dec');
    cart[decId]--;
    if (cart[decId] <= 0) delete cart[decId];
    saveCart();
    renderCart();
    return;
  }
  var rem = t.closest('[data-remove]');
  if (rem) { delete cart[rem.getAttribute('data-remove')]; saveCart(); renderCart(); return; }
  var faq = t.closest('[data-faq]');
  if (faq) {
    var panel = faq.parentElement.querySelector('.accordion-panel');
    panel.classList.toggle('hidden');
    faq.setAttribute('aria-expanded', String(!panel.classList.contains('hidden')));
    return;
  }
  if (t.closest('#catalog-retry')) { renderCatalog(); return; }
  if (t.closest('#catalog-clear')) {
    filters = { category: 'all', sort: 'featured', query: '' };
    document.getElementById('catalog-search').value = '';
    document.getElementById('catalog-sort').value = 'featured';
    renderCategoryChips();
    renderProducts();
    return;
  }
  if (t.closest('#promo-apply')) {
    var val = document.getElementById('promo-input').value.trim().toUpperCase();
    var err = document.getElementById('promo-error');
    if (val === 'TESTSIGHT10') {
      promoApplied = true;
      err.classList.add('hidden');
      showToast('Promo applied', 'success');
    } else {
      promoApplied = false;
      err.textContent = 'Unknown promo code.';
      err.classList.remove('hidden');
    }
    renderCart();
    return;
  }
  if (t.closest('#open-login')) { openLoginModal(); return; }
  if (t.closest('#logout-btn')) { openLogoutModal(); return; }
  if (t.closest('#theme-toggle')) { toggleTheme(); return; }
  if (t.closest('#modal-close') || t.classList.contains('modal-backdrop')) { closeModal(); }
});

document.addEventListener('error', function (ev) {
  var img = ev.target;
  if (img && img.tagName === 'IMG' && img.closest('.product-media, .product-modal-media, .recent-card')) {
    img.style.visibility = 'hidden';
  }
}, true);

document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape' && activeModal) {
    ev.preventDefault();
    closeModal();
    return;
  }
  if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    var tag = ((ev.target && ev.target.tagName) || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (activeModal) return;
    if (document.getElementById('view-catalog').classList.contains('hidden')) return;
    var search = document.getElementById('catalog-search');
    if (search) {
      ev.preventDefault();
      search.focus();
    }
  }
});

document.getElementById('catalog-search').addEventListener('input', function (ev) {
  filters.query = ev.target.value;
  renderProducts();
});
document.getElementById('catalog-sort').addEventListener('change', function (ev) {
  filters.sort = ev.target.value;
  renderProducts();
});
document.getElementById('shipping-method').addEventListener('change', function (ev) {
  shipping = ev.target.value === 'express' ? 'express' : 'standard';
  writeStorage('demo-shop-shipping', shipping);
  renderCart();
});
document.getElementById('f-country').addEventListener('change', function (ev) { populateStates(ev.target.value); });
document.getElementById('f-giftwrap').addEventListener('change', function (ev) {
  document.getElementById('gift-message-wrap').classList.toggle('hidden', !ev.target.checked);
  renderCheckoutSummary();
});
var cardInput = document.getElementById('f-card');
cardInput.addEventListener('input', function () {
  var digits = cardInput.value.replace(/\D/g, '').slice(0, 16);
  cardInput.value = digits.replace(/(.{4})/g, '$1 ').trim();
  updateCardBrand(digits);
});
var expiryInput = document.getElementById('f-expiry');
expiryInput.addEventListener('input', function () {
  var digits = expiryInput.value.replace(/\D/g, '').slice(0, 4);
  expiryInput.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
});
var cvcInput = document.getElementById('f-cvc');
cvcInput.addEventListener('input', function () {
  cvcInput.value = cvcInput.value.replace(/\D/g, '').slice(0, 4);
});
Object.keys(FIELD_RULES).forEach(function (id) {
  document.getElementById(id).addEventListener('blur', function () { validateField(id); });
});
document.getElementById('checkout-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  if (!validateCheckout()) {
    showToast('Please fix the highlighted fields.', 'error');
    return;
  }
  var lines = cartLines();
  var sub = cartSubtotal();
  var discount = promoApplied ? sub * 0.10 : 0;
  var ship = shippingCost();
  var gift = giftWrapSelected() ? GIFT_WRAP_COST : 0;
  var total = Math.max(0, sub - discount) + ship + gift;
  var itemCount = lines.reduce(function (sum, l) { return sum + l.qty; }, 0);
  var orderNumber = 'DS-' + Date.now().toString(36).toUpperCase();
  saveOrder({
    number: orderNumber,
    date: new Date().toISOString().slice(0, 10),
    items: itemCount,
    total: total
  });
  cart = {};
  promoApplied = false;
  saveCart();
  document.getElementById('checkout-form').classList.add('hidden');
  document.getElementById('checkout-summary').classList.add('hidden');
  var conf = document.getElementById('order-confirmation');
  document.getElementById('order-number').textContent = orderNumber;
  document.getElementById('order-summary-line').textContent =
    itemCount + ' item' + (itemCount === 1 ? '' : 's') + ' \u00b7 ' + money(total);
  conf.classList.remove('hidden');
  renderCart();
  renderOrders();
  showToast('Order placed', 'success');
});

window.addEventListener('hashchange', route);
applyStoredTheme();
populateCountries();
renderFaq();
renderCartBadge();
route();
renderCatalog();
