import { deliveryFee, pickupAddress, states } from '../src/delivery.js';
import { brandNames } from '../src/brands.js';
import { categoryNames, sampleProducts as products } from '../src/catalogue.js';
import { createResetLink, currentCustomer, handleAccounts } from './accounts.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8' },
});

const cookieName = 'cyluxe_admin';
const encoder = new TextEncoder();

async function signature(value, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(signed))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function safeEqual(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function isAdmin(request, env) {
  if (!env.SESSION_SECRET) return false;
  const cookie = request.headers.get('cookie') || '';
  const token = cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token) return false;
  const [expires, provided] = token.split('.');
  if (!expires || !provided || Number(expires) < Date.now()) return false;
  return safeEqual(await signature(expires, env.SESSION_SECRET), provided);
}

const adminCookie = (token, maxAge) => `${cookieName}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}`;

async function adminOrders(env) {
  const [orders, items] = await env.DB.batch([
    env.DB.prepare(`SELECT id, customer_name, email, phone, address, notes, admin_note, delivery_method, delivery_fee, total, payment_method, payment_status, order_status, cancel_request, provider_reference, paid_at, shipped_at, delivered_at, cancelled_at, refunded_at, created_at FROM orders ORDER BY created_at DESC`),
    env.DB.prepare('SELECT order_id, product_id AS id, quantity, unit_price FROM order_items'),
  ]);
  const byOrder = new Map(orders.results.map((order) => [order.id, { ...order, items: [] }]));
  for (const { order_id, ...item } of items.results) byOrder.get(order_id)?.items.push(item);
  return [...byOrder.values()];
}

// Shared by adding and editing. Returns { error } or { product }. Price 0 means "not set yet".
function readProduct(body, { allowNoPrice }) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Provide valid product details.' };
  const text = (key) => typeof body[key] === 'string' ? body[key].trim() : '';
  const product = { name: text('name'), category: text('category'), brand: text('brand'), price: body.price, old_price: body.old_price ?? null, description: text('description'), image: text('image'), stock: body.stock };
  if (!product.name || product.name.length > 120 || !categoryNames.includes(product.category)) return { error: 'Enter a product name and valid category.' };
  if (product.brand && !brandNames.includes(product.brand)) return { error: 'Choose a brand from the list.' };
  if (!Number.isSafeInteger(product.price) || product.price < (allowNoPrice ? 0 : 1) || product.price > 100000000) return { error: 'Enter a valid product price.' };
  if (product.old_price !== null && (!Number.isSafeInteger(product.old_price) || product.old_price <= product.price || product.old_price > 100000000)) return { error: 'The original price must be greater than the sale price.' };
  if (!Number.isInteger(product.stock) || product.stock < 0 || product.stock > 100000) return { error: 'Enter a valid stock quantity.' };
  const ownImage = /^\/(products|api\/images)\/[\w-]+\.(jpg|svg)$/.test(product.image);
  if (product.description.length > 1000 || product.image.length > 2048 || !(ownImage || (URL.canParse(product.image) && new URL(product.image).protocol === 'https:'))) return { error: 'Enter a description under 1,000 characters and a valid photo.' };
  return { product };
}

// A payment that arrives after the order was cancelled is recorded, but the order stays cancelled so it can be refunded.
async function markOrderPaid(env, orderId, methods) {
  const allowed = methods.map(() => '?').join(',');
  const result = await env.DB.prepare(`UPDATE orders SET payment_status = 'paid', order_status = CASE WHEN order_status = 'cancelled' THEN 'cancelled' ELSE 'processing' END, paid_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status = 'pending' AND payment_method IN (${allowed})`)
    .bind(orderId, ...methods).run();
  if (!result.meta.changes) return false;
  await env.DB.batch([
    env.DB.prepare(`UPDATE products SET stock = MAX(0, stock - (SELECT quantity FROM order_items WHERE order_id = ? AND product_id = products.id)) WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ?) AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND payment_status = 'paid' AND order_status != 'cancelled' AND inventory_committed_at IS NULL)`).bind(orderId, orderId, orderId),
    env.DB.prepare(`UPDATE orders SET inventory_committed_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status = 'paid' AND order_status != 'cancelled' AND inventory_committed_at IS NULL`).bind(orderId),
  ]);
  return true;
}

// Both keys must be set and from the same mode, so a test key can never pair with a live one.
function paystackReady(env) {
  const mode = String(env.PAYSTACK_PUBLIC_KEY || '').match(/^pk_(test|live)_/)?.[1];
  return Boolean(mode && String(env.PAYSTACK_SECRET_KEY || '').startsWith(`sk_${mode}_`));
}

// References look like CY-1234ABCD-k3j9x2: the order number, then a new ending for each payment attempt.
const paystackOrderId = (reference) => String(reference || '').match(/^(CY-[A-Z0-9]+)-[a-z0-9]+$/)?.[1];

// Never trust the browser or the webhook body: ask Paystack, then compare with the saved order.
async function confirmPaystack(env, reference) {
  const order = await env.DB.prepare(`SELECT id, total, payment_status FROM orders WHERE id = ? AND payment_method = 'paystack'`).bind(paystackOrderId(reference) || '').first();
  if (!order) return null;
  if (order.payment_status === 'paid') return 'paid';
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` } });
  if (response.status >= 500) throw new Error('Paystack is not responding.');
  const { data } = await response.json().catch(() => ({}));
  const paid = data?.status === 'success' && data.reference === reference && data.currency === 'NGN' && data.amount === order.total * 100;
  if (!paid) return order.payment_status;
  await markOrderPaid(env, order.id, ['paystack']);
  await env.DB.prepare('UPDATE orders SET provider_reference = ? WHERE id = ?').bind(reference, order.id).run();
  return 'paid';
}

// Asks Paystack about every time the customer opened its window for this order.
async function findPaystackPayment(env, orderId) {
  const { results } = await env.DB.prepare('SELECT reference FROM payment_attempts WHERE order_id = ? ORDER BY created_at DESC LIMIT 30').bind(orderId).all();
  for (const { reference } of results) if (await confirmPaystack(env, reference) === 'paid') return { payment_status: 'paid', attempts: results.length };
  return { payment_status: 'pending', attempts: results.length };
}

async function paystackSignature(body, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getProducts(env) {
  if (!env.DB) return products;
  const rows = await env.DB.prepare('SELECT * FROM products WHERE status = ? ORDER BY created_at DESC').bind('active').all();
  if (rows.results.length) return rows.results;
  return products;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/products' && request.method === 'GET') return json(await getProducts(env));
    if (url.pathname === '/api/health') return json({ ok: true });
    if (url.pathname === '/api/payment-config' && request.method === 'GET') {
      const bankTransferReady = Boolean(env.BANK_NAME && env.BANK_ACCOUNT_NAME && env.BANK_ACCOUNT_NUMBER);
      const interswitchReady = Boolean(env.INTERSWITCH_MERCHANT_CODE && env.INTERSWITCH_PAY_ITEM_ID);
      return json({
        bankTransferReady,
        bank: bankTransferReady ? { name: env.BANK_NAME, account_name: env.BANK_ACCOUNT_NAME, account_number: env.BANK_ACCOUNT_NUMBER } : null,
        interswitchReady,
        paystackReady: paystackReady(env),
        paystackPublicKey: env.PAYSTACK_PUBLIC_KEY || null,
      });
    }

    const imageMatch = url.pathname.match(/^\/api\/images\/([\w-]+)\.jpg$/);
    if (imageMatch && request.method === 'GET' && env.DB) {
      const row = await env.DB.prepare('SELECT data FROM images WHERE id = ?').bind(imageMatch[1]).first();
      if (!row) return json({ error: 'Not found' }, 404);
      return new Response(new Uint8Array(row.data), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' } });
    }

    if (url.pathname === '/api/payments/paystack/start' && request.method === 'POST') {
      if (!env.DB || !paystackReady(env)) return json({ error: 'Paystack is not configured.' }, 503);
      const body = await request.json().catch(() => null);
      const order = await env.DB.prepare(`SELECT id, payment_status, order_status, (SELECT COUNT(*) FROM payment_attempts WHERE order_id = orders.id) AS attempts FROM orders WHERE id = ? AND payment_method = 'paystack'`).bind(String(body?.order_id || '')).first();
      if (!order) return json({ error: 'Order not found.' }, 404);
      if (order.payment_status === 'paid') return json({ error: 'This order is already paid. Refresh the page to see it.' }, 409);
      if (order.order_status === 'cancelled') return json({ error: 'This order was cancelled. Please contact us.' }, 409);
      if (order.attempts >= 30) return json({ error: 'Too many payment attempts for this order. Please contact us.' }, 429);
      const reference = `${order.id}-${crypto.randomUUID().slice(0, 8)}`;
      await env.DB.prepare('INSERT INTO payment_attempts (reference, order_id) VALUES (?, ?)').bind(reference, order.id).run();
      return json({ reference });
    }

    if (url.pathname === '/api/payments/paystack/verify' && request.method === 'POST') {
      if (!env.DB || !paystackReady(env)) return json({ error: 'Paystack is not configured.' }, 503);
      const body = await request.json().catch(() => null);
      try {
        const status = await confirmPaystack(env, body?.reference);
        return status ? json({ payment_status: status }) : json({ error: 'Order not found.' }, 404);
      } catch { return json({ error: 'We could not reach Paystack to confirm this payment yet.' }, 502); }
    }

    if (url.pathname === '/api/payments/paystack/webhook' && request.method === 'POST') {
      if (!env.DB || !paystackReady(env)) return json({ error: 'Paystack is not configured.' }, 503);
      const raw = await request.text();
      if (!safeEqual(await paystackSignature(raw, env.PAYSTACK_SECRET_KEY), request.headers.get('x-paystack-signature') || '')) return json({ error: 'Invalid signature.' }, 401);
      let event;
      try { event = JSON.parse(raw); } catch { return json({ error: 'Invalid event.' }, 400); }
      // An error here makes Paystack send the event again later.
      try { if (event?.event === 'charge.success') await confirmPaystack(env, event.data?.reference); }
      catch { return json({ error: 'Could not confirm yet.' }, 502); }
      return json({ ok: true });
    }

    if (url.pathname === '/api/payments/interswitch/return' && request.method === 'POST') {
      const data = await request.formData();
      const orderId = String(data.get('txnref') || '');
      const base = String(env.INTERSWITCH_MODE || 'TEST').toUpperCase() === 'LIVE' ? 'https://webpay.interswitchng.com' : 'https://sandbox.interswitchng.com';
      let paid = false;
      if (env.DB && env.INTERSWITCH_MERCHANT_CODE && orderId) {
        const order = await env.DB.prepare(`SELECT id, total FROM orders WHERE id = ? AND payment_method = 'interswitch' AND payment_status = 'pending'`).bind(orderId).first();
        if (order) {
          const query = new URL(`${base}/collections/api/v1/gettransaction.json`);
          query.searchParams.set('merchantcode', env.INTERSWITCH_MERCHANT_CODE);
          query.searchParams.set('transactionreference', order.id);
          query.searchParams.set('amount', String(order.total * 100));
          const verification = await fetch(query, { headers: { accept: 'application/json' } }).then((response) => response.json()).catch(() => null);
          if (verification?.ResponseCode === '00' && Number(verification.Amount) === order.total * 100) paid = await markOrderPaid(env, order.id, ['interswitch']);
        }
      }
      const resultUrl = new URL('/', url.origin);
      resultUrl.searchParams.set('payment', paid ? 'success' : 'pending');
      if (orderId) resultUrl.searchParams.set('order', orderId);
      return Response.redirect(resultUrl, 303);
    }

    const accountResponse = await handleAccounts(request, env, url, { findPayment: (orderId) => paystackReady(env) ? findPaystackPayment(env, orderId) : null });
    if (accountResponse) return accountResponse;

    const publicOrderMatch = url.pathname.match(/^\/api\/orders\/(CY-[A-Z0-9]+)$/);
    if (publicOrderMatch && request.method === 'GET' && env.DB) {
      const order = await env.DB.prepare('SELECT id, total, payment_method, payment_status, order_status, cancel_request, paid_at, shipped_at, delivered_at, cancelled_at, refunded_at FROM orders WHERE id = ?').bind(publicOrderMatch[1]).first();
      return order ? json(order) : json({ error: 'Order not found.' }, 404);
    }

    if (url.pathname === '/api/admin/login' && request.method === 'POST') {
      if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({ error: 'Admin sign-in is not configured.' }, 503);
      const body = await request.json().catch(() => null);
      if (!body?.password || !safeEqual(String(body.password), String(env.ADMIN_PASSWORD))) return json({ error: 'That password did not match.' }, 401);
      const expires = String(Date.now() + 8 * 60 * 60 * 1000);
      const token = `${expires}.${await signature(expires, env.SESSION_SECRET)}`;
      return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': adminCookie(token, 28800) } });
    }
    if (url.pathname === '/api/admin/logout' && request.method === 'POST') return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': adminCookie('', 0) } });
    if (url.pathname.startsWith('/api/admin/')) {
      if (!await isAdmin(request, env)) return json({ error: 'Please sign in to manage your store.' }, 401);
      if (!env.DB) return json({ error: 'Store database is not configured.' }, 503);
      if (url.pathname === '/api/admin/me' && request.method === 'GET') return json({ ok: true });
      if (url.pathname === '/api/admin/orders' && request.method === 'GET') return json(await adminOrders(env));
      if (url.pathname === '/api/admin/products' && request.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM products WHERE status != ? ORDER BY name').bind('archived').all();
        return json(results);
      }
      if (url.pathname === '/api/admin/products' && request.method === 'POST') {
        const { error, product: details } = readProduct(await request.json().catch(() => null), { allowNoPrice: false });
        if (error) return json({ error }, 400);
        const slug = details.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'product';
        const id = `${slug}-${crypto.randomUUID().slice(0, 8)}`;
        const product = { id, ...details, status: 'active' };
        await env.DB.prepare('INSERT INTO products (id, name, category, brand, price, old_price, description, image, stock, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(product.id, product.name, product.category, product.brand, product.price, product.old_price, product.description, product.image, product.stock, product.status).run();
        return json(product, 201);
      }
      const productMatch = url.pathname.match(/^\/api\/admin\/products\/([\w-]+)$/);
      if (productMatch && request.method === 'PUT') {
        const body = await request.json().catch(() => null);
        const current = await env.DB.prepare(`SELECT * FROM products WHERE id = ? AND status != 'archived'`).bind(productMatch[1]).first();
        if (!current) return json({ error: 'Product not found.' }, 404);
        const fields = ['name', 'category', 'brand', 'price', 'old_price', 'description', 'image', 'stock', 'status'].filter((key) => body?.[key] !== undefined);
        if (!fields.length) return json({ error: 'Nothing to change.' }, 400);
        const merged = { ...current, ...Object.fromEntries(fields.map((key) => [key, body[key]])) };
        if (!['active', 'hidden', 'archived'].includes(merged.status)) return json({ error: 'Choose whether the product is shown or hidden.' }, 400);
        const { error, product } = readProduct(merged, { allowNoPrice: current.price === 0 || body.price === undefined });
        if (error) return json({ error }, 400);
        const next = { ...product, status: merged.status };
        // Only write what was sent, so editing a product cannot undo a sale that happened meanwhile.
        await env.DB.prepare(`UPDATE products SET ${fields.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`).bind(...fields.map((key) => next[key]), current.id).run();
        return json({ ...current, ...Object.fromEntries(fields.map((key) => [key, next[key]])) });
      }
      if (url.pathname === '/api/admin/images' && request.method === 'POST') {
        const data = new Uint8Array(await request.arrayBuffer());
        if (data.length > 800000) return json({ error: 'That photo is too large. Choose a smaller one.' }, 413);
        if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return json({ error: 'That file is not a photo we can use.' }, 400);
        const id = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO images (id, data) VALUES (?, ?)').bind(id, data).run();
        return json({ image: `/api/images/${id}.jpg` }, 201);
      }
      if (url.pathname === '/api/admin/customers' && request.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, name, email, phone, created_at FROM customers ORDER BY created_at DESC').all();
        return json(results);
      }
      const resetMatch = url.pathname.match(/^\/api\/admin\/customers\/([\w-]+)\/reset$/);
      if (resetMatch && request.method === 'POST') {
        // Behind the local dev server the browser's own address is the one the customer can open.
        const link = await createResetLink(env, resetMatch[1], request.headers.get('origin') || url.origin);
        return link ? json({ link }) : json({ error: 'Customer not found.' }, 404);
      }
      const orderMatch = url.pathname.match(/^\/api\/admin\/orders\/(CY-[A-Z0-9]+)$/);
      if (orderMatch && request.method === 'PUT') {
        const body = await request.json().catch(() => null);
        const order = await env.DB.prepare('SELECT id, payment_status, order_status, cancel_request, inventory_committed_at FROM orders WHERE id = ?').bind(orderMatch[1]).first();
        if (!order) return json({ error: 'Order not found.' }, 404);
        if (body?.admin_note !== undefined) {
          if (typeof body.admin_note !== 'string' || body.admin_note.length > 1000) return json({ error: 'Keep the note under 1,000 characters.' }, 400);
          await env.DB.prepare('UPDATE orders SET admin_note = ? WHERE id = ?').bind(body.admin_note.trim(), order.id).run();
        }
        if (body?.refunded_at) {
          if (order.order_status !== 'cancelled' || order.payment_status !== 'paid') return json({ error: 'Only a cancelled order that was paid can be refunded.' }, 409);
          await env.DB.prepare('UPDATE orders SET refunded_at = CURRENT_TIMESTAMP WHERE id = ? AND refunded_at IS NULL').bind(order.id).run();
        }
        if (body?.cancel_request !== undefined) {
          if (body.cancel_request !== 'declined' || order.cancel_request !== 'requested') return json({ error: 'The customer has not asked to cancel this order.' }, 409);
          await env.DB.prepare(`UPDATE orders SET cancel_request = 'declined' WHERE id = ?`).bind(order.id).run();
        }
        if (body?.order_status !== undefined) {
          const allowed = order.payment_status === 'paid' ? ['processing', 'shipped', 'delivered', 'cancelled'] : ['cancelled'];
          if (!allowed.includes(body.order_status)) return json({ error: 'This order has to be paid first.' }, 409);
          if (order.order_status === 'cancelled') return json({ error: 'This order was cancelled.' }, 409);
          const stamp = { shipped: 'shipped_at', delivered: 'delivered_at', cancelled: 'cancelled_at' }[body.order_status];
          // Sending an order answers any request to cancel it.
          const changes = [env.DB.prepare(`UPDATE orders SET order_status = ?${stamp ? `, ${stamp} = CURRENT_TIMESTAMP` : ''}${['shipped', 'delivered'].includes(body.order_status) ? `, cancel_request = CASE WHEN cancel_request = 'requested' THEN 'declined' ELSE cancel_request END` : ''} WHERE id = ?`).bind(body.order_status, order.id)];
          // A cancelled paid order puts its items back in stock, once.
          if (body.order_status === 'cancelled' && order.inventory_committed_at) changes.unshift(
            env.DB.prepare(`UPDATE products SET stock = stock + (SELECT quantity FROM order_items WHERE order_id = ? AND product_id = products.id) WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ?) AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND inventory_committed_at IS NOT NULL)`).bind(order.id, order.id, order.id),
            env.DB.prepare('UPDATE orders SET inventory_committed_at = NULL WHERE id = ?').bind(order.id));
          await env.DB.batch(changes);
        }
        return json({ ok: true });
      }
      const checkMatch = url.pathname.match(/^\/api\/admin\/orders\/(CY-[A-Z0-9]+)\/check$/);
      if (checkMatch && request.method === 'POST') {
        if (!paystackReady(env)) return json({ error: 'Add the Paystack secret key first.' }, 503);
        try { return json(await findPaystackPayment(env, checkMatch[1])); }
        catch { return json({ error: 'We could not reach Paystack. Try again in a minute.' }, 502); }
      }
      const verifyMatch = url.pathname.match(/^\/api\/admin\/orders\/(CY-[A-Z0-9]+)\/verify$/);
      if (verifyMatch && request.method === 'POST') {
        const verified = await markOrderPaid(env, verifyMatch[1], ['bank_transfer']);
        if (!verified) return json({ error: 'This transfer is already verified, or the order is not a bank transfer.' }, 409);
        return json({ ok: true, payment_status: 'paid', order_status: 'processing' });
      }
      return json({ error: 'Not found' }, 404);
    }

    if (url.pathname === '/api/orders' && request.method === 'POST') {
      if (!env.DB) return json({ error: 'Store database is not configured.' }, 503);
      const body = await request.json().catch(() => null);
      const text = (name, max) => typeof body?.[name] === 'string' ? body[name].trim().slice(0, max) : '';
      const customer = { name: text('customer_name', 121), email: text('email', 160), phone: text('phone', 24) };
      const delivery = { method: body?.delivery_method, street: text('street', 200), city: text('city', 80), state: text('state', 40), notes: text('notes', 500) };
      if (!customer.name || !/^\S+@\S+\.\S+$/.test(customer.email) || !/^[0-9+\s-]{7,}$/.test(customer.phone) || !Array.isArray(body.items)) {
        return json({ error: 'Check your name, email address and phone number.' }, 400);
      }
      if (delivery.method !== 'delivery' && !(delivery.method === 'pickup' && pickupAddress)) return json({ error: 'Choose how you want to get your order.' }, 400);
      if (delivery.method === 'delivery' && (!delivery.street || !delivery.city || !states.includes(delivery.state))) return json({ error: 'Enter your full delivery address.' }, 400);
      const method = body.payment_method;
      if (!['paystack', 'interswitch', 'bank_transfer'].includes(method)) return json({ error: 'Choose a supported payment method.' }, 400);
      if (method === 'paystack' && !paystackReady(env)) return json({ error: 'Online payment is not set up yet. Choose another way to pay or contact us.' }, 503);
      if (method === 'interswitch' && (!env.INTERSWITCH_MERCHANT_CODE || !env.INTERSWITCH_PAY_ITEM_ID)) return json({ error: 'Interswitch checkout is not configured. Add your merchant code and pay item ID first.' }, 503);
      if (method === 'bank_transfer' && (!env.BANK_NAME || !env.BANK_ACCOUNT_NAME || !env.BANK_ACCOUNT_NUMBER)) return json({ error: 'Bank transfer is not configured. Add the store bank account details first.' }, 503);
      const ids = body.items.map((item) => item.id);
      if (!ids.length || body.items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20)) {
        return json({ error: 'Your basket has invalid quantities.' }, 400);
      }
      const rows = await env.DB.prepare(`SELECT id, name, price, stock FROM products WHERE status = 'active' AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
      const byId = new Map(rows.results.map((item) => [item.id, item]));
      const orderItems = body.items.map(({ id, quantity }) => ({ product: byId.get(id), quantity }));
      if (orderItems.some(({ product, quantity }) => !product || product.price < 1 || product.stock < quantity)) return json({ error: 'One or more items are no longer available in that quantity.' }, 409);
      const fee = deliveryFee(delivery.method, delivery.state);
      const total = orderItems.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0) + (fee || 0);
      if (body.expected_total !== total) return json({ error: 'A price in your bag has changed. Refresh the page to see the new total.' }, 409);
      const address = delivery.method === 'pickup' ? 'Store pickup' : [delivery.street, delivery.city, delivery.state].join(', ');
      const id = `CY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const reference = id;
      const account = await currentCustomer(request, env);
      await env.DB.prepare('INSERT INTO orders (id, customer_name, email, phone, address, notes, delivery_method, delivery_fee, total, payment_method, provider_reference, customer_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, customer.name, customer.email, customer.phone, address, delivery.notes, delivery.method, fee, total, method, reference, account?.id || null).run();
      for (const { product, quantity } of orderItems) {
        await env.DB.prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)').bind(id, product.id, quantity, product.price).run();
      }
      const response = { id, total, delivery_fee: fee, payment_method: method, payment_status: 'pending', order_status: 'awaiting_payment' };
      if (method === 'interswitch') {
        response.checkout = {
          action: String(env.INTERSWITCH_MODE || 'TEST').toUpperCase() === 'LIVE' ? 'https://newwebpay.interswitchng.com/collections/w/pay' : 'https://newwebpay-sandbox.interswitchng.com/collections/w/pay',
          fields: {
            merchant_code: env.INTERSWITCH_MERCHANT_CODE,
            pay_item_id: env.INTERSWITCH_PAY_ITEM_ID,
            site_redirect_url: `${url.origin}/api/payments/interswitch/return`,
            txn_ref: id,
            amount: String(total * 100),
            currency: '566',
            cust_name: customer.name,
            cust_email: customer.email,
            cust_mobile_no: customer.phone,
            pay_item_name: 'Cyluxe hair order',
          },
        };
      }
      return json(response, 201);
    }

    return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Not found' }, 404);
  },
};