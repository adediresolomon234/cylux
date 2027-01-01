import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote, Check, ExternalLink, LayoutDashboard, LockKeyhole, LogOut, Menu, Minus,
  Package, Plus, Search, ShoppingCart, TriangleAlert, Users, X,
} from 'lucide-react';
import { brandNames, plain } from './brands';
import { categoryNames } from './catalogue';
import { api, money } from './lib';
import './admin.css';

const LOW_STOCK = 5;
const METHOD_LABELS = { bank_transfer: 'Bank transfer', interswitch: 'Interswitch', opay: 'OPay' };
const PAGES = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'customers', label: 'Customers', icon: Users },
];

// D1 returns "YYYY-MM-DD HH:MM:SS" in UTC; demo orders are already ISO strings.
const parseDate = (value) => new Date(/^\d{4}-\d\d-\d\d \d/.test(value || '') ? `${value.replace(' ', 'T')}Z` : value);
const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => parseDate(value).toLocaleDateString('en-NG', options);
const isPaid = (order) => order.payment_status === 'paid';
const sumTotals = (orders) => orders.reduce((sum, order) => sum + order.total, 0);
const stockState = (stock) => stock < 1 ? 'out' : stock < LOW_STOCK ? 'low' : 'in';
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const pageFromHash = () => {
  const id = window.location.hash.slice(1);
  return PAGES.some((page) => page.id === id) ? id : 'overview';
};

export default function Admin(props) {
  if (!props.isAdmin && !props.demoMode) return <Login onSignedIn={() => props.setIsAdmin(true)} setView={props.setView} />;
  return <Workspace {...props} />;
}

function Login({ onSignedIn, setView }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      onSignedIn();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };
  return <main className="adm adm-login">
    <form className="adm-card" onSubmit={submit}>
      <span className="adm-logo"><LockKeyhole size={18} /></span>
      <h1>Sign in to Cyluxe Admin</h1>
      <label className="adm-field">Password
        <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </label>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <button className="adm-btn adm-btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <button className="adm-link" type="button" onClick={() => setView('shop')}>Back to store</button>
    </form>
  </main>;
}

function Workspace({ products, orders, setView, updateStock, updatePrice, addProduct, markPaid, isAdmin, demoMode, setDemoMode, setIsAdmin, onSignOut }) {
  const [page, setPage] = useState(pageFromHash);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openOrderId, setOpenOrderId] = useState(null);
  const [addingProduct, setAddingProduct] = useState(false);

  useEffect(() => {
    const sync = () => setPage(pageFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const go = (id) => { window.location.hash = id; setPage(id); setMenuOpen(false); window.scrollTo(0, 0); };
  const pending = orders.filter((order) => !isPaid(order)).length;
  const current = PAGES.find((item) => item.id === page);
  const openOrder = orders.find((order) => order.id === openOrderId);

  return <div className="adm adm-shell">
    {menuOpen && <div className="adm-scrim adm-menu-scrim" onClick={() => setMenuOpen(false)} />}
    <aside className={`adm-sidebar ${menuOpen ? 'is-open' : ''}`}>
      <div className="adm-brand"><span className="adm-logo">C</span><span><b>Cyluxe Co.</b><small>Admin</small></span></div>
      <nav aria-label="Admin">
        {PAGES.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'is-active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
          <Icon size={18} />{label}{id === 'orders' && pending > 0 && <span className="adm-count" title="Awaiting payment">{pending}</span>}
        </button>)}
      </nav>
      <div className="adm-sidebar-foot">
        <button onClick={() => setView('shop')}><ExternalLink size={18} />View store</button>
        {isAdmin && !demoMode && <button onClick={onSignOut}><LogOut size={18} />Sign out</button>}
      </div>
    </aside>

    <div className="adm-main">
      <header className="adm-topbar">
        <button className="adm-icon-btn adm-burger" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
        <h1>{current.label}</h1>
        {demoMode && <div className="adm-demo"><span className="adm-badge is-warn">Demo data</span><button className="adm-link" onClick={() => { setDemoMode(false); setIsAdmin(false); }}>Connect live store</button></div>}
        <button className="adm-btn adm-btn-primary" onClick={() => setAddingProduct(true)}><Plus size={16} /><span>Add product</span></button>
      </header>
      <main className="adm-content">
        {page === 'overview' && <Overview products={products} orders={orders} go={go} onOpenOrder={setOpenOrderId} />}
        {page === 'orders' && <Orders orders={orders} onOpenOrder={setOpenOrderId} />}
        {page === 'products' && <Products products={products} updateStock={updateStock} updatePrice={updatePrice} />}
        {page === 'customers' && <Customers orders={orders} />}
      </main>
    </div>

    {openOrder && <OrderDrawer order={openOrder} products={products} markPaid={markPaid} onClose={() => setOpenOrderId(null)} />}
    {addingProduct && <ProductDrawer addProduct={addProduct} onClose={() => setAddingProduct(false)} onSaved={() => { setAddingProduct(false); go('products'); }} />}
  </div>;
}

function Overview({ products, orders, go, onOpenOrder }) {
  const [days, setDays] = useState(30);
  const paid = orders.filter(isPaid);
  const pending = orders.filter((order) => !isPaid(order));
  const lowStock = products.filter((product) => product.price > 0 && product.stock < LOW_STOCK).sort((a, b) => a.stock - b.stock);
  return <>
    <div className="adm-stats">
      <Stat icon={Banknote} label="Paid revenue" value={money(sumTotals(paid))} note={`From ${plural(paid.length, 'paid order')}`} />
      <Stat icon={ShoppingCart} label="Total orders" value={orders.length} note={`${pending.length} awaiting payment`} />
      <Stat icon={Package} label="Products" value={products.length} note={`${products.reduce((sum, item) => sum + item.stock, 0).toLocaleString('en-NG')} units on hand`} />
      <Stat icon={TriangleAlert} label="Low stock" value={lowStock.length} note={`Fewer than ${LOW_STOCK} left`} />
    </div>
    <div className="adm-grid">
      <section className="adm-card">
        <div className="adm-card-head"><h2>Sales</h2><Segments label="Sales period" value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days']]} /></div>
        <SalesChart orders={paid} days={days} />
      </section>
      <section className="adm-card">
        <div className="adm-card-head"><h2>Low stock</h2><button className="adm-link" onClick={() => go('products')}>View products</button></div>
        {lowStock.length ? <ul className="adm-stock-list">{lowStock.slice(0, 5).map((item) => <li key={item.id}>
          <img src={item.image} alt="" /><span><b>{item.name}</b><small>{item.category}</small></span><StockBadge stock={item.stock} />
        </li>)}</ul> : <Empty title="Stock levels look good" text={`Products with fewer than ${LOW_STOCK} units will show here.`} />}
      </section>
    </div>
    <section className="adm-card">
      <div className="adm-card-head"><h2>Recent orders</h2><button className="adm-link" onClick={() => go('orders')}>View all</button></div>
      <OrdersTable orders={orders.slice(0, 5)} onOpenOrder={onOpenOrder} />
    </section>
  </>;
}

function Stat({ icon: Icon, label, value, note }) {
  return <article className="adm-card adm-stat"><div><span>{label}</span><Icon size={18} /></div><strong>{value}</strong><small>{note}</small></article>;
}

function SalesChart({ orders, days }) {
  const [active, setActive] = useState(null);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(today); date.setDate(date.getDate() - (days - 1 - index));
    const matching = orders.filter((order) => parseDate(order.created_at).toDateString() === date.toDateString());
    return { date, total: sumTotals(matching), count: matching.length };
  });
  const total = buckets.reduce((sum, bucket) => sum + bucket.total, 0);
  const peak = Math.max(...buckets.map((bucket) => bucket.total));
  const magnitude = 10 ** Math.floor(Math.log10(peak || 1));
  const top = [1, 2, 4, 5, 10].map((step) => step * magnitude).find((step) => step >= peak);
  const compact = (value) => `₦${value.toLocaleString('en-NG', { notation: 'compact', maximumFractionDigits: 1 })}`;
  const label = (date) => date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  const every = days > 7 ? 7 : 1;
  return <div className="adm-chart">
    <p className="adm-chart-total"><strong>{money(total)}</strong> paid sales in the last {days} days</p>
    {total === 0 ? <Empty title="No paid sales in this period" text="Sales appear here once an order’s payment is verified." /> : <div className="adm-plot">
      <div className="adm-axis" aria-hidden="true"><span>{compact(top)}</span><span>{compact(top / 2)}</span><span>₦0</span></div>
      <div className="adm-bars" onMouseLeave={() => setActive(null)}>
        {buckets.map((bucket, index) => <div key={bucket.date.getTime()} className="adm-bar" tabIndex={0} role="img" aria-label={`${label(bucket.date)}: ${money(bucket.total)}, ${plural(bucket.count, 'order')}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
          <i style={{ height: `${(bucket.total / top) * 100}%` }} />
          {(days - 1 - index) % every === 0 && <span aria-hidden="true">{label(bucket.date)}</span>}
        </div>)}
        {active !== null && buckets[active] && <div className="adm-tip" style={{ left: `${Math.min(88, Math.max(12, ((active + 0.5) / days) * 100))}%` }}><b>{money(buckets[active].total)}</b><span>{label(buckets[active].date)} · {plural(buckets[active].count, 'order')}</span></div>}
      </div>
    </div>}
  </div>;
}

function Orders({ orders, onOpenOrder }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const pending = orders.filter((order) => !isPaid(order)).length;
  const rows = orders.filter((order) => (filter === 'all' || (filter === 'paid') === isPaid(order)) &&
    `${order.id} ${order.customer_name} ${order.email} ${order.phone}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="adm-card">
    <div className="adm-toolbar">
      <Segments label="Filter orders" value={filter} onChange={setFilter} options={[['all', `All (${orders.length})`], ['pending', `Awaiting payment (${pending})`], ['paid', `Paid (${orders.length - pending})`]]} />
      <SearchBox value={query} onChange={setQuery} placeholder="Search orders or customers" />
    </div>
    <OrdersTable orders={rows} onOpenOrder={onOpenOrder} filtered={orders.length > 0} />
  </section>;
}

function OrdersTable({ orders, onOpenOrder, filtered }) {
  if (!orders.length) return filtered ? <Empty title="No matching orders" text="Try a different search or filter." /> : <Empty title="No orders yet" text="New orders will appear here as customers check out." />;
  return <div className="adm-table-wrap"><table className="adm-table">
    <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Method</th><th>Payment</th><th className="is-num">Total</th></tr></thead>
    <tbody>{orders.map((order) => <tr key={order.id} className="is-clickable" onClick={() => onOpenOrder(order.id)}>
      <td><button className="adm-row-link">{order.id}</button></td>
      <td>{formatDate(order.created_at)}</td>
      <td><b>{order.customer_name || 'Customer'}</b><small>{order.email}</small></td>
      <td>{METHOD_LABELS[order.payment_method] || order.payment_method}</td>
      <td><PaymentBadge order={order} /></td>
      <td className="is-num">{money(order.total)}</td>
    </tr>)}</tbody>
  </table></div>;
}

function Products({ products, updateStock, updatePrice }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [stock, setStock] = useState('all');
  const rows = products.filter((item) => (category === 'all' || item.category === category) &&
    (stock === 'all' || stockState(item.stock) === stock) && plain(`${item.brand || ''} ${item.name}`).includes(plain(query).trim()));
  return <section className="adm-card">
    <div className="adm-toolbar">
      <SearchBox value={query} onChange={setQuery} placeholder="Search products" />
      <div className="adm-selects">
        <select className="adm-select" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All categories</option>{categoryNames.map((name) => <option key={name}>{name}</option>)}</select>
        <select className="adm-select" aria-label="Stock status" value={stock} onChange={(event) => setStock(event.target.value)}><option value="all">All stock levels</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Sold out</option></select>
      </div>
    </div>
    {rows.length ? <div className="adm-table-wrap"><table className="adm-table">
      <thead><tr><th>Product</th><th>Category</th><th>Status</th><th>Stock</th><th className="is-num">Price</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.id}>
        <td><div className="adm-product"><img src={item.image} alt="" /><b>{item.name}</b></div></td>
        <td>{item.category}{item.brand && <small>{item.brand}</small>}</td>
        <td>{item.price < 1 ? <span className="adm-badge is-warn">Needs a price</span> : <StockBadge stock={item.stock} />}</td>
        <td><StockEditor item={item} updateStock={updateStock} /></td>
        <td className="is-num"><PriceEditor item={item} updatePrice={updatePrice} />{item.old_price && <small><s>{money(item.old_price)}</s></small>}</td>
      </tr>)}</tbody>
    </table></div> : <Empty title="No matching products" text="Try a different search or filter." />}
    <p className="adm-table-foot">Showing {rows.length} of {plural(products.length, 'product')}</p>
  </section>;
}

function StockEditor({ item, updateStock }) {
  const [draft, setDraft] = useState(String(item.stock));
  useEffect(() => setDraft(String(item.stock)), [item.stock]);
  const commit = () => {
    const next = Number(draft);
    if (draft === '' || !Number.isInteger(next) || next < 0 || next > 100000) setDraft(String(item.stock));
    else if (next !== item.stock) updateStock(item.id, next - item.stock);
  };
  return <div className="adm-stepper">
    <button aria-label={`Remove one ${item.name}`} disabled={item.stock < 1} onClick={() => updateStock(item.id, -1)}><Minus size={14} /></button>
    <input aria-label={`Stock for ${item.name}`} inputMode="numeric" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
    <button aria-label={`Add one ${item.name}`} onClick={() => updateStock(item.id, 1)}><Plus size={14} /></button>
  </div>;
}

function PriceEditor({ item, updatePrice }) {
  const [draft, setDraft] = useState(String(item.price || ''));
  useEffect(() => setDraft(String(item.price || '')), [item.price]);
  const commit = async () => {
    const next = Number(draft);
    const reset = () => setDraft(String(item.price || ''));
    if (!Number.isInteger(next) || next < 1 || next > 100000000 || (item.old_price && next >= item.old_price)) reset();
    else if (next !== item.price && !await updatePrice(item.id, next)) reset();
  };
  return <label className="adm-price">₦<input aria-label={`Price for ${item.name}`} inputMode="numeric" placeholder="Set price" value={draft} onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, ''))} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>;
}

function Customers({ orders }) {
  const [query, setQuery] = useState('');
  const byEmail = new Map();
  orders.forEach((order) => {
    const key = (order.email || order.id).toLowerCase();
    const entry = byEmail.get(key) || { key, name: order.customer_name, email: order.email, phone: order.phone, orders: 0, spent: 0, last: order.created_at };
    entry.orders += 1;
    if (isPaid(order)) entry.spent += order.total;
    if (parseDate(order.created_at) > parseDate(entry.last)) entry.last = order.created_at;
    byEmail.set(key, entry);
  });
  const rows = [...byEmail.values()].filter((item) => `${item.name} ${item.email} ${item.phone}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="adm-card">
    <div className="adm-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Search customers" /></div>
    {rows.length ? <div className="adm-table-wrap"><table className="adm-table">
      <thead><tr><th>Customer</th><th>Phone</th><th>Last order</th><th className="is-num">Orders</th><th className="is-num">Total paid</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.key}><td><b>{item.name || 'Customer'}</b><small>{item.email}</small></td><td>{item.phone}</td><td>{formatDate(item.last)}</td><td className="is-num">{item.orders}</td><td className="is-num">{money(item.spent)}</td></tr>)}</tbody>
    </table></div> : byEmail.size ? <Empty title="No matching customers" text="Try a different search." /> : <Empty title="No customers yet" text="Customers are added automatically with their first order." />}
  </section>;
}

function Drawer({ title, onClose, children, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="adm-drawer" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }} onMouseDown={(event) => { if (event.target === ref.current) onClose(); }}>
    <div className="adm-drawer-inner">
      <header><h2>{title}</h2><button className="adm-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      <div className="adm-drawer-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  </dialog>;
}

function OrderDrawer({ order, products, markPaid, onClose }) {
  const [busy, setBusy] = useState(false);
  const canVerify = !isPaid(order) && order.payment_method === 'bank_transfer';
  const verify = async () => { setBusy(true); await markPaid(order); setBusy(false); };
  return <Drawer title={`Order ${order.id}`} onClose={onClose} footer={canVerify && <><p>Confirm the transfer on your bank statement first.</p><button className="adm-btn adm-btn-primary" disabled={busy} onClick={verify}><Check size={16} />{busy ? 'Saving…' : 'Mark as paid'}</button></>}>
    <div className="adm-order-meta"><PaymentBadge order={order} /><span>{formatDate(order.created_at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
    <h3>Items</h3>
    <ul className="adm-items">{(order.items || []).map((item) => {
      const product = products.find((entry) => entry.id === item.id);
      const price = item.unit_price ?? product?.price;
      return <li key={item.id}>{product && <img src={product.image} alt="" />}<span><b>{product?.name || item.name || item.id}</b><small>Qty {item.quantity}</small></span>{price !== undefined && <span>{money(price * item.quantity)}</span>}</li>;
    })}</ul>
    <div className="adm-total"><span>{order.delivery_method === 'pickup' ? 'Store pickup' : 'Delivery'}</span><span>{order.delivery_fee === null || order.delivery_fee === undefined ? 'Fee to be confirmed' : money(order.delivery_fee)}</span></div>
    <div className="adm-total"><span>Total</span><strong>{money(order.total)}</strong></div>
    <h3>Customer</h3>
    <dl className="adm-details">
      <dt>Name</dt><dd>{order.customer_name}</dd>
      <dt>Email</dt><dd><a href={`mailto:${order.email}`}>{order.email}</a></dd>
      <dt>Phone</dt><dd><a href={`tel:${order.phone}`}>{order.phone}</a></dd>
      <dt>Address</dt><dd>{order.address}</dd>
      {order.notes && <><dt>Notes</dt><dd>{order.notes}</dd></>}
    </dl>
    <h3>Payment</h3>
    <dl className="adm-details"><dt>Method</dt><dd>{METHOD_LABELS[order.payment_method] || order.payment_method}</dd></dl>
  </Drawer>;
}

function ProductDrawer({ addProduct, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const price = Number(data.get('price'));
    const oldPrice = data.get('old_price') ? Number(data.get('old_price')) : null;
    if (oldPrice !== null && oldPrice <= price) { setError('The original price must be higher than the current price.'); return; }
    setSaving(true);
    setError('');
    const product = await addProduct({
      name: data.get('name').trim(), category: data.get('category'), brand: data.get('brand'), price, old_price: oldPrice,
      stock: Number(data.get('stock')), image: data.get('image').trim(), description: data.get('description').trim(),
    });
    if (product) onSaved();
    else { setSaving(false); setError('The product could not be saved. Check the details and try again.'); }
  };
  return <Drawer title="Add product" onClose={onClose} footer={<><button className="adm-btn" type="button" onClick={onClose}>Cancel</button><button className="adm-btn adm-btn-primary" form="adm-product-form" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button></>}>
    <form id="adm-product-form" className="adm-form" onSubmit={submit}>
      <label className="adm-field">Product name<input name="name" required maxLength="120" pattern=".*\S.*" /></label>
      <label className="adm-field">Brand<select name="brand"><option value="">No brand</option>{[...brandNames].sort((a, b) => a.localeCompare(b, 'en')).map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className="adm-field">Description<textarea name="description" rows="4" maxLength="1000" /></label>
      <label className="adm-field">Image URL<input name="image" type="url" pattern="https://.*" required placeholder="https://" /></label>
      <div className="adm-form-row">
        <label className="adm-field">Category<select name="category">{categoryNames.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className="adm-field">Stock<input name="stock" type="number" min="0" max="100000" required defaultValue="0" /></label>
      </div>
      <div className="adm-form-row">
        <label className="adm-field">Price (₦)<input name="price" type="number" min="1" max="100000000" required /></label>
        <label className="adm-field">Original price (₦)<input name="old_price" type="number" min="1" max="100000000" placeholder="Optional" /></label>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <p className="adm-hint">The product goes live in your store as soon as you save it.</p>
    </form>
  </Drawer>;
}

function Segments({ label, value, onChange, options }) {
  return <div className="adm-segments" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>;
}
function SearchBox({ value, onChange, placeholder }) {
  return <label className="adm-search"><Search size={16} /><input type="search" aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}
function PaymentBadge({ order }) {
  return <span className={`adm-badge ${isPaid(order) ? 'is-good' : 'is-warn'}`}>{isPaid(order) ? 'Paid' : 'Awaiting payment'}</span>;
}
function StockBadge({ stock }) {
  const state = stockState(stock);
  return <span className={`adm-badge ${{ in: 'is-good', low: 'is-warn', out: 'is-bad' }[state]}`}>{{ in: 'In stock', low: `${stock} left`, out: 'Sold out' }[state]}</span>;
}
function Empty({ title, text }) { return <div className="adm-empty"><b>{title}</b><p>{text}</p></div>; }
