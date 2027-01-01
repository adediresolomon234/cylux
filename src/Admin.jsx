import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote, Bell, Check, Download, ExternalLink, EyeOff, ImagePlus, LayoutDashboard, LockKeyhole, LogOut, Menu, MessageCircle, Minus,
  Package, Plus, Search, ShoppingCart, TriangleAlert, Users, X,
} from 'lucide-react';
import { brandNames, plain } from './brands';
import { categoryNames } from './catalogue';
import { api, money } from './lib';
import { downloadCsv, orderMessage, shrinkPhoto, whatsappLink } from './adminTools';
import './admin.css';

const LOW_STOCK = 5;
const METHOD_LABELS = { bank_transfer: 'Bank transfer', paystack: 'Paystack', interswitch: 'Interswitch', opay: 'OPay' };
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
// One word for where an order is, from its payment and progress together.
const stageOf = (order) => order.order_status === 'cancelled' ? (isPaid(order) && !order.refunded_at ? 'refund' : 'cancelled') : !isPaid(order) ? 'pending' : ['shipped', 'delivered'].includes(order.order_status) ? order.order_status : 'processing';
const STAGES = { pending: ['Awaiting payment', 'is-warn'], processing: ['To prepare', 'is-paid'], shipped: ['Sent', 'is-good'], delivered: ['Delivered', 'is-good'], refund: ['Refund due', 'is-warn'], cancelled: ['Cancelled', 'is-bad'] };
const wantsCancel = (order) => order.cancel_request === 'requested' && order.order_status !== 'cancelled';
const isSale = (order) => isPaid(order) && order.order_status !== 'cancelled';
const DATE_TIME = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
const sumTotals = (orders) => orders.reduce((sum, order) => sum + order.total, 0);
const stockState = (stock) => stock < 1 ? 'out' : stock < LOW_STOCK ? 'low' : 'in';
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
// Orders stay "new" on this device until someone opens them, and count as new again once they are paid.
const SEEN_KEY = 'cyluxe-admin-seen';
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; } };
const seenKey = (order) => stageOf(order) === 'refund' ? `refund:${order.id}` : wantsCancel(order) ? `cancel:${order.id}` : isPaid(order) ? order.id : `new:${order.id}`;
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

function Workspace({ products, orders, setView, updateStock, updatePrice, addProduct, changeProduct, uploadPhoto, changeOrder, checkPayment, notify, markPaid, isAdmin, demoMode, setDemoMode, setIsAdmin, onSignOut }) {
  const [page, setPage] = useState(pageFromHash);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openOrderId, setOpenOrderId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [seen, setSeen] = useState(readSeen);
  const announced = useRef(null);
  const unseen = orders.filter((order) => ['pending', 'processing', 'refund'].includes(stageOf(order)) && !seen.includes(seenKey(order)));
  const fresh = unseen.filter((order) => isSale(order) && !wantsCancel(order));

  useEffect(() => {
    const sync = () => setPage(pageFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const go = (id) => { window.location.hash = id; setPage(id); setMenuOpen(false); window.scrollTo(0, 0); };
  const markSeen = (opened) => setSeen((list) => {
    const next = [...new Set([...list, ...opened.map(seenKey)])];
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* Kept for this visit only. */ }
    return next;
  });
  const openOrderById = (id) => { const order = orders.find((item) => item.id === id); if (order) markSeen([order]); setOpenOrderId(id); };

  const unseenKeys = unseen.map(seenKey).join();
  useEffect(() => {
    const before = announced.current;
    announced.current = new Set([...(before || []), ...unseen.map(seenKey)]);
    const arrived = before ? unseen.filter((order) => !before.has(seenKey(order))) : [];
    if (!arrived.length) return;
    const [first] = arrived;
    const text = arrived.length > 1 ? `${arrived.length} orders need your attention`
      : stageOf(first) === 'refund' ? `Refund due: ${money(first.total)} to ${first.customer_name} (${first.id})`
      : wantsCancel(first) ? `${first.customer_name} asked to cancel a paid order (${first.id})`
      : isPaid(first) ? `Payment received: ${money(first.total)} from ${first.customer_name} (${first.id})`
        : `New order: ${money(first.total)} from ${first.customer_name} (${first.id}), awaiting payment`;
    notify(text);
    // Some phones only allow alerts from installed apps; the message on the page still shows.
    try { if (window.Notification?.permission === 'granted') new Notification('Cyluxe Co.', { body: text }); } catch { /* Not supported here. */ }
  }, [unseenKeys]);
  useEffect(() => {
    const title = document.title;
    document.title = `${unseen.length ? `(${unseen.length}) ` : ''}Cyluxe Admin`;
    return () => { document.title = title; };
  }, [unseen.length]);

  const current = PAGES.find((item) => item.id === page);
  const openOrder = orders.find((order) => order.id === openOrderId);

  return <div className="adm adm-shell">
    {menuOpen && <div className="adm-scrim adm-menu-scrim" onClick={() => setMenuOpen(false)} />}
    <aside className={`adm-sidebar ${menuOpen ? 'is-open' : ''}`}>
      <div className="adm-brand"><span className="adm-logo">C</span><span><b>Cyluxe Co.</b><small>Admin</small></span></div>
      <nav aria-label="Admin">
        {PAGES.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'is-active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
          <Icon size={18} />{label}{id === 'orders' && unseen.length > 0 && <span className="adm-count" title={plural(unseen.length, 'new order')}>{unseen.length}</span>}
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
        <button className="adm-icon-btn adm-orders-btn" aria-label={unseen.length ? `Orders, ${unseen.length} new` : 'Orders'} title={unseen.length ? plural(unseen.length, 'new order') : 'No new orders'} onClick={() => go('orders')}><ShoppingCart size={20} />{unseen.length > 0 && <span>{unseen.length > 99 ? '99+' : unseen.length}</span>}</button>
        <button className="adm-btn adm-btn-primary" onClick={() => setEditing('new')}><Plus size={16} /><span>Add product</span></button>
      </header>
      <main className="adm-content">
        {page === 'overview' && <Overview products={products} orders={orders} fresh={fresh} unseen={unseen} markSeen={markSeen} go={go} onOpenOrder={openOrderById} />}
        {page === 'orders' && <Orders orders={orders} unseen={unseen} markSeen={markSeen} products={products} onOpenOrder={openOrderById} />}
        {page === 'products' && <Products products={products} updateStock={updateStock} updatePrice={updatePrice} onEdit={setEditing} />}
        {page === 'customers' && <Customers orders={orders} demoMode={demoMode} notify={notify} />}
      </main>
    </div>

    {openOrder && <OrderDrawer order={openOrder} products={products} key={openOrder.id} markPaid={async (order) => { markSeen([{ ...order, payment_status: 'paid' }]); await markPaid(order); }} changeOrder={(order, changes) => { if (changes.order_status === 'cancelled') markSeen([{ ...order, order_status: 'cancelled' }]); return changeOrder(order, changes); }} checkPayment={checkPayment} onClose={() => setOpenOrderId(null)} />}
    {editing && <ProductDrawer product={editing === 'new' ? null : editing} addProduct={addProduct} changeProduct={changeProduct} uploadPhoto={uploadPhoto} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); if (page !== 'products') go('products'); }} />}
  </div>;
}

function NewPayments({ fresh, markSeen, onOpenOrder }) {
  const [permission, setPermission] = useState(window.Notification?.permission);
  if (!fresh.length && permission !== 'default') return null;
  return <section className={`adm-card adm-new ${fresh.length ? 'has-new' : ''}`}>
    <div className="adm-card-head">
      <h2>{fresh.length ? `${plural(fresh.length, 'new payment')}` : 'No new payments'}</h2>
      <div className="adm-actions">
        {permission === 'default' && <button className="adm-link" onClick={() => Notification.requestPermission().then(setPermission)}><Bell size={14} /> Alert me on this device</button>}
        {fresh.length > 1 && <button className="adm-link" onClick={() => markSeen(fresh)}>Mark all as seen</button>}
      </div>
    </div>
    {fresh.length > 0 && <ul>{fresh.slice(0, 5).map((order) => <li key={order.id}>
      <span><b>{money(order.total)} from {order.customer_name}</b><small>{order.id} · {METHOD_LABELS[order.payment_method] || order.payment_method} · {formatDate(order.paid_at || order.created_at, DATE_TIME)}</small></span>
      <button className="adm-btn" onClick={() => onOpenOrder(order.id)}>View order</button>
    </li>)}</ul>}
  </section>;
}

function Overview({ products, orders, fresh, unseen, markSeen, go, onOpenOrder }) {
  const [days, setDays] = useState(30);
  const paid = orders.filter(isSale);
  const count = (stage) => orders.filter((order) => stageOf(order) === stage).length;
  const lowStock = products.filter((product) => product.price > 0 && product.stock < LOW_STOCK).sort((a, b) => a.stock - b.stock);
  return <>
    <NewPayments fresh={fresh} markSeen={markSeen} onOpenOrder={onOpenOrder} />
    <div className="adm-stats">
      <Stat icon={Banknote} label="Paid revenue" value={money(sumTotals(paid))} note={`From ${plural(paid.length, 'paid order')}`} />
      <Stat icon={ShoppingCart} label="Orders to prepare" value={count('processing')} note={`${count('pending')} awaiting payment`} />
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
      <OrdersTable unseen={unseen} orders={orders.slice(0, 5)} onOpenOrder={onOpenOrder} />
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

function Orders({ orders, unseen, markSeen, products, onOpenOrder }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const rows = orders.filter((order) => (filter === 'all' || stageOf(order) === filter) &&
    `${order.id} ${order.customer_name} ${order.email} ${order.phone} ${order.provider_reference || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const exportRows = () => downloadCsv(`cyluxe-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Order', 'Placed', 'Status', 'Paid on', 'Customer', 'Phone', 'Email', 'Address', 'Items', 'Delivery fee', 'Total', 'Payment method', 'Payment reference', 'Customer notes', 'Your notes'],
    ...rows.map((order) => [order.id, formatDate(order.created_at, DATE_TIME), STAGES[stageOf(order)][0], order.paid_at ? formatDate(order.paid_at, DATE_TIME) : '', order.customer_name, order.phone, order.email, order.address,
      (order.items || []).map((item) => `${item.quantity} x ${products.find((product) => product.id === item.id)?.name || item.name || item.id}`).join('; '), order.delivery_fee ?? '', order.total, METHOD_LABELS[order.payment_method] || order.payment_method, order.provider_reference || '', order.notes, order.admin_note]),
  ]);
  return <section className="adm-card">
    {unseen.length > 0 && <div className="adm-new-bar"><ShoppingCart size={18} /><b>{plural(unseen.length, 'new order')}</b><button className="adm-link" onClick={() => markSeen(unseen)}>Mark all as seen</button></div>}
    <div className="adm-toolbar">
      <Segments label="Filter orders" value={filter} onChange={setFilter} options={[['all', `All (${orders.length})`], ...Object.entries(STAGES).map(([id, [name]]) => [id, `${name} (${orders.filter((order) => stageOf(order) === id).length})`])]} />
      <div className="adm-actions">
        <SearchBox value={query} onChange={setQuery} placeholder="Search orders or customers" />
        <button className="adm-btn" disabled={!rows.length} onClick={exportRows}><Download size={16} />Download</button>
      </div>
    </div>
    <OrdersTable unseen={unseen} orders={rows} onOpenOrder={onOpenOrder} filtered={orders.length > 0} />
  </section>;
}

function OrdersTable({ orders, unseen, onOpenOrder, filtered }) {
  if (!orders.length) return filtered ? <Empty title="No matching orders" text="Try a different search or filter." /> : <Empty title="No orders yet" text="New orders will appear here as customers check out." />;
  return <div className="adm-table-wrap"><table className="adm-table">
    <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Method</th><th>Status</th><th className="is-num">Total</th></tr></thead>
    <tbody>{orders.map((order) => <tr key={order.id} className="is-clickable" onClick={() => onOpenOrder(order.id)}>
      <td><button className="adm-row-link">{order.id}</button>{unseen.includes(order) && <span className="adm-dot">New</span>}</td>
      <td>{formatDate(order.created_at)}</td>
      <td><b>{order.customer_name || 'Customer'}</b><small>{order.email}</small></td>
      <td>{METHOD_LABELS[order.payment_method] || order.payment_method}</td>
      <td><StageBadge order={order} />{wantsCancel(order) && <small className="adm-wants">Wants to cancel</small>}</td>
      <td className="is-num">{money(order.total)}</td>
    </tr>)}</tbody>
  </table></div>;
}

function Products({ products, updateStock, updatePrice, onEdit }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [stock, setStock] = useState('all');
  const rows = products.filter((item) => (category === 'all' || item.category === category) &&
    (stock === 'all' || (stock === 'hidden' ? item.status === 'hidden' : stock === 'no-price' ? item.price < 1 : stock === 'no-photo' ? item.image.endsWith('/no-photo.svg') : stockState(item.stock) === stock)) && plain(`${item.brand || ''} ${item.name}`).includes(plain(query).trim()));
  return <section className="adm-card">
    <div className="adm-toolbar">
      <SearchBox value={query} onChange={setQuery} placeholder="Search products" />
      <div className="adm-selects">
        <select className="adm-select" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All categories</option>{categoryNames.map((name) => <option key={name}>{name}</option>)}</select>
        <select className="adm-select" aria-label="Show" value={stock} onChange={(event) => setStock(event.target.value)}><option value="all">All products</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Sold out</option><option value="no-price">Needs a price</option><option value="no-photo">Needs a photo</option><option value="hidden">Hidden</option></select>
      </div>
    </div>
    {rows.length ? <div className="adm-table-wrap"><table className="adm-table">
      <thead><tr><th>Product</th><th>Category</th><th>Status</th><th>Stock</th><th className="is-num">Price</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.id}>
        <td><div className="adm-product"><img src={item.image} alt="" /><button className="adm-row-link" title="Edit product" onClick={() => onEdit(item)}>{item.name}</button></div></td>
        <td>{item.category}{item.brand && <small>{item.brand}</small>}</td>
        <td>{item.status === 'hidden' ? <span className="adm-badge is-good"><EyeOff size={12} /> Hidden</span> : item.price < 1 ? <span className="adm-badge is-warn">Needs a price</span> : <StockBadge stock={item.stock} />}</td>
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

function Customers({ orders, demoMode, notify }) {
  const [query, setQuery] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [link, setLink] = useState(null);
  useEffect(() => { if (!demoMode) api('admin/customers').then(setAccounts).catch((error) => notify(error.message)); }, [demoMode]);
  const makeLink = async (account) => {
    try { setLink({ account, url: (await api(`admin/customers/${account.id}/reset`, { method: 'POST' })).link }); }
    catch (error) { notify(error.message); }
  };
  const byEmail = new Map(accounts.map((account) => [account.email, { key: account.email, name: account.name, email: account.email, phone: account.phone, orders: 0, spent: 0, last: '', account }]));
  orders.forEach((order) => {
    const key = (order.email || order.id).toLowerCase();
    const entry = byEmail.get(key) || { key, name: order.customer_name, email: order.email, phone: order.phone, orders: 0, spent: 0, last: order.created_at };
    entry.orders += 1;
    if (isSale(order)) entry.spent += order.total;
    if (!entry.last || parseDate(order.created_at) > parseDate(entry.last)) entry.last = order.created_at;
    byEmail.set(key, entry);
  });
  const rows = [...byEmail.values()].filter((item) => `${item.name} ${item.email} ${item.phone}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="adm-card">
    <div className="adm-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Search customers" /></div>
    {link && <div className="adm-new-bar"><span>New password link for <b>{link.account.name}</b>, {link.account.phone}. It works once, for 24 hours. Send it only to this number.</span><a className="adm-btn" href={whatsappLink(link.account.phone, `Hello ${link.account.name.split(' ')[0]}, this is Cyluxe Co. Use this link to choose a new password. It works once, for 24 hours: ${link.url}`)} target="_blank" rel="noreferrer"><MessageCircle size={16} />Send on WhatsApp</a></div>}
    {rows.length ? <div className="adm-table-wrap"><table className="adm-table">
      <thead><tr><th>Customer</th><th>Phone</th><th>Last order</th><th className="is-num">Orders</th><th className="is-num">Total paid</th><th>Account</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.key}><td><b>{item.name || 'Customer'}</b><small>{item.email}</small></td><td>{item.phone}<small><a href={whatsappLink(item.phone, `Hello ${String(item.name || '').split(' ')[0]}, this is Cyluxe Co.`)} target="_blank" rel="noreferrer">WhatsApp</a></small></td><td>{item.last ? formatDate(item.last) : 'None yet'}</td><td className="is-num">{item.orders}</td><td className="is-num">{money(item.spent)}</td><td>{item.account ? <button className="adm-link" onClick={() => makeLink(item.account)}>New password link</button> : 'Guest'}</td></tr>)}</tbody>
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

function OrderDrawer({ order, products, markPaid, changeOrder, checkPayment, onClose }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(order.admin_note || '');
  const stage = stageOf(order);
  const paid = isPaid(order);
  const run = (action) => async () => { setBusy(true); await action(); setBusy(false); };
  const cancel = () => {
    const question = paid ? `Cancel order ${order.id}? The items go back into stock. This does not refund the customer: send the ${money(order.total)} back yourself, for example from your Paystack dashboard.` : `Cancel order ${order.id}? This can’t be undone.`;
    return window.confirm(question) && changeOrder(order, { order_status: 'cancelled' });
  };
  const next = { processing: ['shipped', 'Mark as sent'], shipped: ['delivered', 'Mark as delivered'] }[stage];
  const footer = stage === 'pending' && order.payment_method === 'bank_transfer' ? <><p>Confirm the transfer on your bank statement first.</p><button className="adm-btn adm-btn-primary" disabled={busy} onClick={run(() => markPaid(order))}><Check size={16} />Mark as paid</button></>
    : stage === 'pending' && order.payment_method === 'paystack' ? <><p>Paid orders update by themselves.</p><button className="adm-btn adm-btn-primary" disabled={busy} onClick={run(() => checkPayment(order))}>{busy ? 'Checking…' : 'Check with Paystack'}</button></>
      : stage === 'refund' ? <><p>Send {money(order.total)} back first, for example from your Paystack dashboard.</p><button className="adm-btn adm-btn-primary" disabled={busy} onClick={run(() => changeOrder(order, { refunded_at: new Date().toISOString() }))}><Check size={16} />Mark as refunded</button></>
      : next && <button className="adm-btn adm-btn-primary" disabled={busy} onClick={run(() => changeOrder(order, { order_status: next[0] }))}><Check size={16} />{next[1]}</button>;
  return <Drawer title={`Order ${order.id}`} onClose={onClose} footer={footer}>
    <div className="adm-order-meta"><StageBadge order={order} /><span>Placed {formatDate(order.created_at, DATE_TIME)}</span></div>
    {wantsCancel(order) && <div className="adm-request"><b>The customer wants to cancel</b><p>If you haven’t sent it, cancel the order and refund {money(order.total)}.</p><div><button className="adm-btn" disabled={busy} onClick={run(cancel)}>Cancel order</button><button className="adm-btn" disabled={busy} onClick={run(() => changeOrder(order, { cancel_request: 'declined' }))}>Keep the order</button></div></div>}
    <div className={`adm-payment ${paid ? 'is-paid' : ''}`}>
      <b>{paid ? `${money(order.total)} received` : stage === 'cancelled' ? 'No payment received' : `Waiting for ${money(order.total)}`}</b>
      <dl className="adm-details">
        <dt>Method</dt><dd>{METHOD_LABELS[order.payment_method] || order.payment_method}</dd>
        {paid && order.paid_at && <><dt>Paid on</dt><dd>{formatDate(order.paid_at, DATE_TIME)}</dd></>}
        {paid && <><dt>Confirmed</dt><dd>{order.payment_method === 'bank_transfer' ? 'By you, from the bank statement' : `Automatically by ${METHOD_LABELS[order.payment_method] || order.payment_method}`}</dd></>}
        {order.refunded_at && <><dt>Refunded</dt><dd>{formatDate(order.refunded_at, DATE_TIME)}</dd></>}
        {paid && order.provider_reference && <><dt>Reference</dt><dd>{order.provider_reference}</dd></>}
      </dl>
    </div>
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
    <a className="adm-btn adm-whatsapp" href={whatsappLink(order.phone, orderMessage(order, stage))} target="_blank" rel="noreferrer"><MessageCircle size={16} />Message on WhatsApp</a>
    <h3>Your notes</h3>
    <form className="adm-form" onSubmit={(event) => { event.preventDefault(); run(() => changeOrder(order, { admin_note: note.trim() }))(); }}>
      <label className="adm-field"><textarea aria-label="Your notes" rows="3" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Rider’s number, tracking code or anything to remember. Customers can’t see this." /></label>
      {note.trim() !== (order.admin_note || '') && <button className="adm-btn" disabled={busy}>Save note</button>}
    </form>
    {!['cancelled', 'refund', 'delivered'].includes(stage) && !wantsCancel(order) && <button className="adm-link adm-danger" disabled={busy} onClick={run(cancel)}>Cancel order</button>}
  </Drawer>;
}

function ProductDrawer({ product, addProduct, changeProduct, uploadPhoto, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState(product?.image || '');
  const [uploading, setUploading] = useState(false);
  const upload = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true); setError('');
    try { setImage(await uploadPhoto(await shrinkPhoto(file))); }
    catch (problem) { setError(problem.message); }
    setUploading(false);
  };
  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key) => String(data.get(key) || '').trim();
    const price = Number(data.get('price') || 0);
    const oldPrice = data.get('old_price') ? Number(data.get('old_price')) : null;
    if (!image) { setError('Add a photo first.'); return; }
    if (oldPrice !== null && oldPrice <= price) { setError('The original price must be higher than the current price.'); return; }
    setSaving(true);
    setError('');
    const details = { name: text('name'), category: text('category'), brand: text('brand'), price, old_price: oldPrice, stock: Number(data.get('stock')), image, description: text('description') };
    // Send only what changed, so a sale made while this form was open keeps its stock count.
    const changes = product && Object.fromEntries(Object.entries({ ...details, status: data.get('hidden') ? 'hidden' : 'active' }).filter(([key, value]) => value !== (product[key] ?? null)));
    const saved = product ? !Object.keys(changes).length || await changeProduct(product.id, changes) : await addProduct(details);
    if (saved) onSaved();
    else { setSaving(false); setError('The product could not be saved. Check the details and try again.'); }
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${product.name}? It leaves the store and this list. Past orders keep it.`)) return;
    setSaving(true);
    if (await changeProduct(product.id, { status: 'archived' })) onSaved();
    else setSaving(false);
  };
  return <Drawer title={product ? 'Edit product' : 'Add product'} onClose={onClose} footer={<><button className="adm-btn" type="button" onClick={onClose}>Cancel</button><button className="adm-btn adm-btn-primary" form="adm-product-form" disabled={saving || uploading}>{saving ? 'Saving…' : product ? 'Save changes' : 'Save product'}</button></>}>
    <form id="adm-product-form" className="adm-form" onSubmit={submit}>
      <div className="adm-photo">
        {image ? <img src={image} alt="" /> : <span><ImagePlus size={22} /></span>}
        <div>
          <label className="adm-btn"><ImagePlus size={16} />{uploading ? 'Adding photo…' : image ? 'Change photo' : 'Upload photo'}<input type="file" accept="image/*" disabled={uploading} onChange={upload} /></label>
          <p className="adm-hint">A clear photo of the front label works best.</p>
        </div>
      </div>
      <label className="adm-field">Or paste a photo link<input type="url" pattern="https://.*" placeholder="https://" value={image.startsWith('https://') ? image : ''} onChange={(event) => setImage(event.target.value.trim())} /></label>
      <label className="adm-field">Product name<input name="name" required maxLength="120" pattern=".*\S.*" defaultValue={product?.name} /></label>
      <label className="adm-field">Brand<select name="brand" defaultValue={product?.brand || ''}><option value="">No brand</option>{[...brandNames].sort((a, b) => a.localeCompare(b, 'en')).map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className="adm-field">Description<textarea name="description" rows="4" maxLength="1000" defaultValue={product?.description} /></label>
      <div className="adm-form-row">
        <label className="adm-field">Category<select name="category" defaultValue={product?.category}>{categoryNames.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className="adm-field">Stock<input name="stock" type="number" min="0" max="100000" required defaultValue={product?.stock ?? 0} /></label>
      </div>
      <div className="adm-form-row">
        <label className="adm-field">Price (₦)<input name="price" type="number" min="1" max="100000000" required={product?.price !== 0} defaultValue={product?.price || ''} /></label>
        <label className="adm-field">Original price (₦)<input name="old_price" type="number" min="1" max="100000000" placeholder="Only for a sale" defaultValue={product?.old_price || ''} /></label>
      </div>
      {product && <label className="adm-check"><input type="checkbox" name="hidden" defaultChecked={product.status === 'hidden'} /><span>Hide from the store<small>Customers can’t see or buy it until you show it again.</small></span></label>}
      {error && <p className="adm-error" role="alert">{error}</p>}
      {product ? <button type="button" className="adm-link adm-danger" disabled={saving} onClick={remove}>Delete product</button> : <p className="adm-hint">The product goes live in your store as soon as you save it.</p>}
    </form>
  </Drawer>;
}

function Segments({ label, value, onChange, options }) {
  return <div className="adm-segments" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>;
}
function SearchBox({ value, onChange, placeholder }) {
  return <label className="adm-search"><Search size={16} /><input type="search" aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}
function StageBadge({ order }) {
  const [label, tone] = STAGES[stageOf(order)];
  return <span className={`adm-badge ${tone}`}>{label}</span>;
}
function StockBadge({ stock }) {
  const state = stockState(stock);
  return <span className={`adm-badge ${{ in: 'is-good', low: 'is-warn', out: 'is-bad' }[state]}`}>{{ in: 'In stock', low: `${stock} left`, out: 'Sold out' }[state]}</span>;
}
function Empty({ title, text }) { return <div className="adm-empty"><b>{title}</b><p>{text}</p></div>; }
