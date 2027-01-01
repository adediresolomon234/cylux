const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const COOKIE = 'cyluxe_customer';
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
const ITERATIONS = 100000; // The most Cloudflare Workers allow.
const encoder = new TextEncoder();
const hex = (buffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const sha256 = async (value) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

async function hashPassword(password, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return `${salt}:${hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: ITERATIONS }, key, 256))}`;
}
async function passwordMatches(password, stored) {
  const actual = await hashPassword(password, stored.split(':')[0]);
  let difference = actual.length ^ stored.length;
  for (let index = 0; index < actual.length; index += 1) difference |= actual.charCodeAt(index) ^ stored.charCodeAt(index);
  return difference === 0;
}
const passwordError = (password) => typeof password !== 'string' || password.length < 8 || password.length > 200 ? 'Use a password with at least 8 characters.' : '';

async function createToken(env, customerId, kind, lifetime) {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO customer_tokens (token_hash, customer_id, kind, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), customerId, kind, Date.now() + lifetime).run();
  return token;
}
// Secure cookies are refused on plain http, which only the local test site uses.
const cookie = (url, token, maxAge) => ({ 'set-cookie': `${COOKIE}=${token}; HttpOnly; ${url.protocol === 'https:' ? 'Secure; ' : ''}SameSite=Lax; Path=/api; Max-Age=${maxAge}` });
const readToken = (request) => (request.headers.get('cookie') || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export async function currentCustomer(request, env) {
  const token = readToken(request);
  if (!token || !env.DB) return null;
  return env.DB.prepare(`SELECT customers.* FROM customer_tokens JOIN customers ON customers.id = customer_id WHERE token_hash = ? AND kind = 'session' AND expires_at > ?`).bind(await sha256(token), Date.now()).first();
}

const ORDER_FIELDS = 'id, customer_name, email, phone, address, notes, delivery_method, delivery_fee, total, payment_method, payment_status, order_status, cancel_request, paid_at, shipped_at, delivered_at, cancelled_at, refunded_at, created_at';
async function readOrders(env, column, value) {
  const [orders, items] = await env.DB.batch([
    env.DB.prepare(`SELECT ${ORDER_FIELDS} FROM orders WHERE ${column} = ? ORDER BY created_at DESC`).bind(value),
    env.DB.prepare(`SELECT order_id, product_id AS id, quantity, unit_price, products.name, products.image FROM order_items JOIN orders ON orders.id = order_id LEFT JOIN products ON products.id = product_id WHERE orders.${column} = ?`).bind(value),
  ]);
  return orders.results.map((order) => ({ ...order, items: items.results.filter((item) => item.order_id === order.id).map(({ order_id, ...item }) => item) }));
}
const profile = ({ id, name, email, phone }) => ({ id, name, email, phone });
const accountBody = async (env, customer) => ({ customer: profile(customer), orders: await readOrders(env, 'customer_id', customer.id) });

// 0803..., 803... and +234 803... are the same number.
const phoneKey = (value) => { const digits = String(value || '').replace(/\D/g, ''); return digits.length >= 10 ? digits.slice(-10) : ''; };
const contactMatches = (order, contact) => {
  if (typeof contact !== 'string' || !contact.trim()) return false;
  if (contact.includes('@')) return contact.trim().toLowerCase() === order.email.trim().toLowerCase();
  return Boolean(phoneKey(contact)) && phoneKey(contact) === phoneKey(order.phone);
};

const details = (body) => {
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 121) : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim().slice(0, 24) : '';
  return { name, phone, error: !name ? 'Enter your name.' : !/^[0-9+\s-]{7,}$/.test(phone) ? 'Enter a valid phone number.' : '' };
};

// Handles /api/account/*, order tracking and cancelling. Returns null for anything else.
export async function handleAccounts(request, env, url, { findPayment }) {
  const path = url.pathname;
  const cancelMatch = path.match(/^\/api\/orders\/(CY-[A-Z0-9]+)\/cancel$/);
  const isAccount = path === '/api/account' || path.startsWith('/api/account/');
  if (!isAccount && path !== '/api/orders/track' && !cancelMatch) return null;
  if (!env.DB) return json({ error: 'Store database is not configured.' }, 503);
  const body = request.method === 'GET' ? null : await request.json().catch(() => null);
  const route = `${request.method} ${path}`;
  const signedIn = async (customer, status = 200) => json(await accountBody(env, customer), status, cookie(url, await createToken(env, customer.id, 'session', SESSION_DAYS * DAY), SESSION_DAYS * 86400));
  const find = (column, value) => env.DB.prepare(`SELECT * FROM customers WHERE ${column} = ?`).bind(value).first();

  if (route === 'POST /api/account/register') {
    const { name, phone, error } = details(body);
    const email = String(body.email || '').trim().toLowerCase();
    if (error) return json({ error }, 400);
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 160) return json({ error: 'Enter a valid email address.' }, 400);
    if (passwordError(body.password)) return json({ error: passwordError(body.password) }, 400);
    const id = crypto.randomUUID();
    const added = await env.DB.prepare('INSERT OR IGNORE INTO customers (id, name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)').bind(id, name, email, phone, await hashPassword(body.password)).run();
    if (!added.meta.changes) return json({ error: 'That email already has an account. Sign in instead.' }, 409);
    return signedIn({ id, name, email, phone }, 201);
  }

  if (route === 'POST /api/account/login') {
    const customer = await find('email', String(body?.email || '').trim().toLowerCase());
    if (customer && customer.locked_until > Date.now()) return json({ error: 'Too many wrong passwords. Wait 15 minutes, then try again.' }, 429);
    // An unknown email takes as long as a wrong password, so the reply time gives nothing away.
    const matches = await passwordMatches(String(body?.password || '').slice(0, 200), customer?.password_hash || `none:${'0'.repeat(64)}`);
    if (!customer || !matches) {
      if (customer) await env.DB.prepare('UPDATE customers SET locked_until = CASE WHEN failed_logins >= 9 THEN ? ELSE 0 END, failed_logins = CASE WHEN failed_logins >= 9 THEN 0 ELSE failed_logins + 1 END WHERE id = ?').bind(Date.now() + 15 * 60 * 1000, customer.id).run();
      return json({ error: 'That email and password don’t match.' }, 401);
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE customers SET failed_logins = 0, locked_until = 0 WHERE id = ?').bind(customer.id),
      env.DB.prepare('DELETE FROM customer_tokens WHERE expires_at < ?').bind(Date.now()),
    ]);
    return signedIn(customer);
  }

  if (route === 'POST /api/account/reset') {
    if (passwordError(body?.password)) return json({ error: passwordError(body?.password) }, 400);
    // Deleting the link first means it can only ever be used once.
    const link = await env.DB.prepare(`DELETE FROM customer_tokens WHERE token_hash = ? AND kind = 'reset' AND expires_at > ? RETURNING customer_id`).bind(await sha256(String(body.token || '')), Date.now()).first();
    if (!link) return json({ error: 'This link has expired or was already used. Ask us for a new one.' }, 400);
    await env.DB.batch([
      env.DB.prepare('UPDATE customers SET password_hash = ?, failed_logins = 0, locked_until = 0 WHERE id = ?').bind(await hashPassword(body.password), link.customer_id),
      env.DB.prepare('DELETE FROM customer_tokens WHERE customer_id = ?').bind(link.customer_id),
    ]);
    return signedIn(await find('id', link.customer_id));
  }

  const customer = await currentCustomer(request, env);

  if (path === '/api/orders/track' && request.method === 'POST') {
    const id = String(body?.id || '').trim().toUpperCase();
    const order = await env.DB.prepare('SELECT id, email, phone, customer_id FROM orders WHERE id = ?').bind(id).first();
    if (!order || !contactMatches(order, body?.contact)) return json({ error: 'We couldn’t find an order with those details. Check the order number, and use the email or phone number from the order.' }, 404);
    if (customer) await env.DB.prepare('UPDATE orders SET customer_id = ? WHERE id = ? AND customer_id IS NULL').bind(customer.id, order.id).run();
    return json((await readOrders(env, 'id', order.id))[0]);
  }

  if (cancelMatch && request.method === 'POST') {
    const read = () => env.DB.prepare('SELECT id, email, phone, customer_id, payment_method, payment_status, order_status, cancel_request FROM orders WHERE id = ?').bind(cancelMatch[1]).first();
    let order = await read();
    if (!order || !((customer && order.customer_id === customer.id) || contactMatches(order, body?.contact))) return json({ error: 'Order not found.' }, 404);
    if (order.payment_status !== 'paid' && order.order_status !== 'cancelled' && order.payment_method === 'paystack') {
      try { await findPayment(order.id); } catch { return json({ error: 'We couldn’t check your payment just now. Try again in a minute.' }, 502); }
      order = await read();
      if (order.payment_status === 'paid') return json({ error: 'Your payment has just come through, so this order is now paid. You can still ask us to cancel it.', payment_status: 'paid' }, 409);
    }
    if (order.order_status === 'cancelled') return json({ error: 'This order is already cancelled.' }, 409);
    if (['shipped', 'delivered'].includes(order.order_status)) return json({ error: 'This order has already been sent, so it can’t be cancelled here. Please contact us.' }, 409);
    if (order.cancel_request) return json({ error: order.cancel_request === 'requested' ? 'You’ve already asked us to cancel this order.' : 'We couldn’t cancel this order. Please contact us.' }, 409);
    // The conditions are repeated here in case the order was paid or sent a moment ago.
    const done = order.payment_status === 'paid'
      ? await env.DB.prepare(`UPDATE orders SET cancel_request = 'requested' WHERE id = ? AND payment_status = 'paid' AND order_status = 'processing' AND cancel_request = ''`).bind(order.id).run()
      : await env.DB.prepare(`UPDATE orders SET order_status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status = 'pending' AND order_status != 'cancelled'`).bind(order.id).run();
    if (!done.meta.changes) return json({ error: 'This order has just changed. Refresh the page to see the latest.' }, 409);
    return json((await readOrders(env, 'id', order.id))[0]);
  }

  if (route === 'GET /api/account') return json(customer ? await accountBody(env, customer) : { customer: null, orders: [] });
  if (route === 'POST /api/account/logout') {
    await env.DB.prepare('DELETE FROM customer_tokens WHERE token_hash = ?').bind(await sha256(readToken(request) || '')).run();
    return json({ ok: true }, 200, cookie(url, '', 0));
  }
  if (!customer) return json({ error: 'Please sign in.' }, 401);
  if (route === 'PUT /api/account') {
    const { name, phone, error } = details(body);
    if (error) return json({ error }, 400);
    await env.DB.prepare('UPDATE customers SET name = ?, phone = ? WHERE id = ?').bind(name, phone, customer.id).run();
    return json({ customer: profile({ ...customer, name, phone }) });
  }
  if (route === 'PUT /api/account/password') {
    if (passwordError(body?.password)) return json({ error: passwordError(body?.password) }, 400);
    if (!await passwordMatches(String(body.current || '').slice(0, 200), customer.password_hash)) return json({ error: 'Your current password is wrong.' }, 403);
    // Signs out every other device.
    await env.DB.batch([
      env.DB.prepare('UPDATE customers SET password_hash = ? WHERE id = ?').bind(await hashPassword(body.password), customer.id),
      env.DB.prepare('DELETE FROM customer_tokens WHERE customer_id = ? AND token_hash != ?').bind(customer.id, await sha256(readToken(request))),
    ]);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

// The store sends this link to the customer, because the site does not send emails.
export async function createResetLink(env, customerId, origin) {
  const customer = await env.DB.prepare('SELECT id FROM customers WHERE id = ?').bind(customerId).first();
  if (!customer) return null;
  await env.DB.prepare(`DELETE FROM customer_tokens WHERE customer_id = ? AND kind = 'reset'`).bind(customerId).run();
  return `${origin}/reset#${await createToken(env, customerId, 'reset', DAY)}`;
}
