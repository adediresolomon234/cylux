import { deliveryFee, pickupAddress, states } from '../src/delivery.js';
import { brandNames } from '../src/brands.js';
import { categoryNames, sampleProducts as products } from '../src/catalogue.js';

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
  const { results } = await env.DB.prepare(`SELECT id, customer_name, email, phone, address, notes, delivery_method, delivery_fee, total, payment_method, payment_status, order_status, provider_reference, created_at FROM orders ORDER BY created_at DESC`).all();
  for (const order of results) {
    const items = await env.DB.prepare('SELECT product_id AS id, quantity, unit_price FROM order_items WHERE order_id = ?').bind(order.id).all();
    order.items = items.results;
  }
  return results;
}

async function markOrderPaid(env, orderId, methods) {
  const allowed = methods.map(() => '?').join(',');
  const result = await env.DB.prepare(`UPDATE orders SET payment_status = 'paid', order_status = 'processing' WHERE id = ? AND payment_status = 'pending' AND payment_method IN (${allowed})`)
    .bind(orderId, ...methods).run();
  if (!result.meta.changes) return false;
  await env.DB.batch([
    env.DB.prepare(`UPDATE products SET stock = MAX(0, stock - (SELECT quantity FROM order_items WHERE order_id = ? AND product_id = products.id)) WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ?) AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND payment_status = 'paid' AND inventory_committed_at IS NULL)`).bind(orderId, orderId, orderId),
    env.DB.prepare(`UPDATE orders SET inventory_committed_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status = 'paid' AND inventory_committed_at IS NULL`).bind(orderId),
  ]);
  return true;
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
        opayReady: false,
      });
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

    const publicOrderMatch = url.pathname.match(/^\/api\/orders\/(CY-[A-Z0-9]+)$/);
    if (publicOrderMatch && request.method === 'GET' && env.DB) {
      const order = await env.DB.prepare('SELECT id, total, payment_method, payment_status, order_status FROM orders WHERE id = ?').bind(publicOrderMatch[1]).first();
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
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Provide valid product details.' }, 400);
        const name = typeof body?.name === 'string' ? body.name.trim() : '';
        const category = String(body?.category || '');
        const brand = String(body?.brand || '');
        const description = typeof body?.description === 'string' ? body.description.trim() : '';
        const image = typeof body?.image === 'string' ? body.image.trim() : '';
        let imageUrl;
        try { imageUrl = new URL(image); } catch {}
        if (!name || name.length > 120 || !categoryNames.includes(category)) return json({ error: 'Enter a product name and valid category.' }, 400);
        if (brand && !brandNames.includes(brand)) return json({ error: 'Choose a brand from the list.' }, 400);
        if (!Number.isSafeInteger(body.price) || body.price < 1 || body.price > 100000000) return json({ error: 'Enter a valid product price.' }, 400);
        if (body.old_price !== null && body.old_price !== undefined && (!Number.isSafeInteger(body.old_price) || body.old_price <= body.price || body.old_price > 100000000)) return json({ error: 'The original price must be greater than the sale price.' }, 400);
        if (!Number.isInteger(body.stock) || body.stock < 0 || body.stock > 100000) return json({ error: 'Enter a valid stock quantity.' }, 400);
        if (description.length > 1000 || !imageUrl || imageUrl.protocol !== 'https:' || image.length > 2048) return json({ error: 'Enter a description under 1,000 characters and a valid HTTPS image URL.' }, 400);
        const slug = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'product';
        const id = `${slug}-${crypto.randomUUID().slice(0, 8)}`;
        const product = { id, name, category, brand, price: body.price, old_price: body.old_price ?? null, description, image, stock: body.stock, status: 'active' };
        await env.DB.prepare('INSERT INTO products (id, name, category, brand, price, old_price, description, image, stock, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(product.id, product.name, product.category, product.brand, product.price, product.old_price, product.description, product.image, product.stock, product.status).run();
        return json(product, 201);
      }
      const productMatch = url.pathname.match(/^\/api\/admin\/products\/([\w-]+)$/);
      if (productMatch && request.method === 'PUT') {
        const body = await request.json().catch(() => null);
        const changes = [];
        if (body?.stock !== undefined) {
          if (!Number.isInteger(body.stock) || body.stock < 0 || body.stock > 100000) return json({ error: 'Enter a valid stock quantity.' }, 400);
          changes.push(['stock', body.stock]);
        }
        if (body?.price !== undefined) {
          if (!Number.isInteger(body.price) || body.price < 1 || body.price > 100000000) return json({ error: 'Enter a valid product price.' }, 400);
          changes.push(['price', body.price]);
        }
        if (!changes.length) return json({ error: 'Enter a stock quantity or a price.' }, 400);
        const result = await env.DB.prepare(`UPDATE products SET ${changes.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ?`).bind(...changes.map(([, value]) => value), productMatch[1]).run();
        return result.meta.changes ? json({ ok: true }) : json({ error: 'Product not found.' }, 404);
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
      if (!['opay', 'interswitch', 'bank_transfer'].includes(method)) return json({ error: 'Choose a supported payment method.' }, 400);
      if (method === 'opay') return json({ error: 'OPay checkout is not connected yet. OPay must provide the merchant-specific endpoint and credentials before it can accept payments.' }, 503);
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
      await env.DB.prepare('INSERT INTO orders (id, customer_name, email, phone, address, notes, delivery_method, delivery_fee, total, payment_method, provider_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, customer.name, customer.email, customer.phone, address, delivery.notes, delivery.method, fee, total, method, reference).run();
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