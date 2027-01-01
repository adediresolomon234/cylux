import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, Menu, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, Sparkles, UserRound, X,
} from 'lucide-react';
import Admin from './Admin';
import Landing from './Landing';
import ProductGrid from './ProductGrid';
import ProductPage from './ProductPage';
import { CheckoutPage, OrderPage } from './Checkout';
import { AccountPage, ResetPage, TrackPage } from './Account';
import { deliveryFee } from './delivery';
import BrandsPage from './BrandsPage';
import { brands, plain } from './brands';
import { categories, sampleProducts } from './catalogue';
import { Link, api, money, navigate, shopPath, storeEmail, storePhone, storePhoneText, storeWhatsapp } from './lib';
import './styles.css';

const readLocal = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const saveLocal = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is full or blocked: the page still works, it just won’t remember. */ }
};
const readRoute = () => {
  const path = window.location.pathname.replace(/\/$/, '');
  const params = new URLSearchParams(window.location.search);
  if (path === '/admin') return { view: 'admin' };
  if (path === '/shop') return { view: 'catalog', category: categories.find((item) => item.slug === params.get('category')), brand: brands.find((item) => item.slug === params.get('brand')), query: params.get('q') || '' };
  if (path === '/brands') return { view: 'brands' };
  if (path.startsWith('/product/')) return { view: 'product', id: path.slice('/product/'.length) };
  if (path === '/checkout') return { view: 'checkout' };
  if (path.startsWith('/order/')) return { view: 'order', id: path.slice('/order/'.length) };
  if (path === '/account/orders' || path === '/account/settings') return { view: 'account', section: path.slice('/account/'.length) };
  if (path === '/account' || path === '/track' || path === '/reset') return { view: path.slice(1) };
  return { view: 'landing' };
};

function App() {
  const [products, setProducts] = useState(() => readLocal('cyluxe-products-v4', sampleProducts));
  const [cart, setCart] = useState(() => readLocal('cyluxe-cart', []));
  const [orders, setOrders] = useState(() => readLocal('cyluxe-orders', []));
  // Everyone’s orders, for the admin only. `orders` above holds just the ones made on this device.
  const [storeOrders, setStoreOrders] = useState([]);
  const [route, setRoute] = useState(readRoute);
  const [currentPage, setCurrentPage] = useState(1);
  const [panel, setPanel] = useState('');
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState('featured');
  // Development starts with pretend orders, then switches to the local server once it can take real (test) ones.
  const [demoMode, setDemoMode] = useState(import.meta.env.DEV);
  const [account, setAccount] = useState({ ready: false, customer: null, orders: [] });
  const [isAdmin, setIsAdmin] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [paymentReturn, setPaymentReturn] = useState(null);

  const { view } = route;
  const setView = (nextView) => navigate(nextView === 'admin' ? '/admin' : '/');

  useEffect(() => {
    const syncRoute = () => { setRoute(readRoute()); setCurrentPage(1); };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    api('products').then((rows) => { 
      if (!rows.length) return;
      setProducts(rows);
      // Saved bags keep a copy of each product: refresh prices and drop anything no longer sold.
      setCart((items) => items.flatMap((item) => {
        const product = rows.find((row) => row.id === item.product.id);
        return product ? [{ ...item, product }] : [];
      }));
    }).catch(() => {});
    api('payment-config').then((config) => {
      setPaymentConfig(config);
      if (config.paystackReady || config.bankTransferReady || config.interswitchReady) setDemoMode(false);
    }).catch(() => {});
    api('account').then((result) => setAccount({ ready: true, ...result })).catch(() => setAccount((current) => ({ ...current, ready: true })));
    api('admin/me').then(() => setIsAdmin(true)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!isAdmin || demoMode) return;
    const loadOrders = () => api('admin/orders').then(setStoreOrders);
    loadOrders().catch((error) => setNotice(error.message));
    api('admin/products').then(setProducts).catch((error) => setNotice(error.message));
    if (view !== 'admin') return;
    // Keeps checking while the admin is open, so new payments appear by themselves.
    const timer = setInterval(() => loadOrders().catch((error) => { if (error.status === 401) setIsAdmin(false); }), 30000);
    return () => clearInterval(timer);
  }, [isAdmin, demoMode, view]);
  useEffect(() => {
    if (!demoMode) return;
    // Demo orders live in this browser, so pick up ones placed in another tab.
    const sync = (event) => { if (event.key === 'cyluxe-orders') setOrders(readLocal('cyluxe-orders', [])); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [demoMode]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('order');
    if (!params.has('payment') || !reference) return;
    api(`orders/${encodeURIComponent(reference)}`).then((result) => {
      setPaymentReturn(result);
      setPanel('payment-return');
    }).catch(() => setNotice('We could not confirm that payment yet. Contact the store with your order number.'));
    window.history.replaceState({}, '', window.location.pathname);
  }, []);
  useEffect(() => saveLocal('cyluxe-products-v4', products), [products]);
  useEffect(() => saveLocal('cyluxe-cart', cart), [cart]);
  useEffect(() => saveLocal('cyluxe-orders', orders), [orders]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 3400);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = products.filter((item) => item.status === 'active' &&
    (!route.category || item.category === route.category.name) &&
    (!route.brand || item.brand === route.brand.name) &&
    plain(`${item.brand || ''} ${item.name} ${item.category} ${item.description}`).includes(plain(route.query).trim()))
    .sort((a, b) => sort === 'price-low' ? (a.price || Infinity) - (b.price || Infinity) || 0 : sort === 'price-high' ? b.price - a.price : 0);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageProducts = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const updateSort = (value) => { setSort(value); setCurrentPage(1); };
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const addToCart = (product, quantity = 1) => {
    setCart((items) => {
      const found = items.find((item) => item.product.id === product.id);
      return found ? items.map((item) => item.product.id === product.id ? { ...item, quantity: Math.min(item.quantity + quantity, product.stock || 20) } : item) : [...items, { product, quantity }];
    });
    setNotice(`${product.name} added to your bag`);
  };
  const changeQuantity = (id, delta) => setCart((items) => items.map((item) => item.product.id === id ? { ...item, quantity: item.quantity + delta } : item).filter((item) => item.quantity > 0));
  const updateStock = async (id, change) => {
    const item = products.find((product) => product.id === id);
    const stock = Math.max(0, item.stock + change);
    setProducts((current) => current.map((product) => product.id === id ? { ...product, stock } : product));
    if (!demoMode && isAdmin) {
      try { await api(`admin/products/${id}`, { method: 'PUT', body: JSON.stringify({ stock }) }); }
      catch (error) { setNotice(error.message); }
    }
  };
  const updatePrice = async (id, price) => {
    if (!demoMode && isAdmin) {
      try { await api(`admin/products/${id}`, { method: 'PUT', body: JSON.stringify({ price }) }); }
      catch (error) { setNotice(error.message); return false; }
    }
    setProducts((current) => current.map((product) => product.id === id ? { ...product, price } : product));
    return true;
  };
  const addProduct = async (details) => {
    let product;
    if (!demoMode && isAdmin) {
      try { product = await api('admin/products', { method: 'POST', body: JSON.stringify(details) }); }
      catch (error) { setNotice(error.message); return null; }
    } else {
      const slug = details.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'product';
      product = { ...details, id: `${slug}-${Math.random().toString(36).slice(2, 8)}`, status: 'active', created_at: new Date().toISOString() };
    }
    setProducts((current) => [product, ...current]);
    setNotice(`${product.name} added to inventory`);
    return product;
  };
  const updateOrder = (id, changes) => {
    const update = (list) => list.map((item) => item.id === id ? { ...item, ...changes } : item);
    setOrders(update);
    setStoreOrders(update);
    setAccount((current) => ({ ...current, orders: update(current.orders) }));
  };
  // Also brings in orders made on this device with the same email before signing in.
  const signedIn = async (result) => {
    setAccount({ ready: true, ...result });
    const earlier = orders.filter((order) => order.email?.toLowerCase() === result.customer.email && !result.orders.some((item) => item.id === order.id)).slice(0, 20);
    if (demoMode || !earlier.length) return;
    await Promise.all(earlier.map((order) => api('orders/track', { method: 'POST', body: JSON.stringify({ id: order.id, contact: order.email }) }).catch(() => {})));
    await api('account').then((next) => setAccount({ ready: true, ...next })).catch(() => {});
  };
  const customerSignOut = async () => {
    try { await api('account/logout', { method: 'POST' }); }
    catch (error) { setNotice(error.message); return; }
    // The next person on this device should not see these orders.
    const mine = new Set(account.orders.map((order) => order.id));
    setOrders((current) => current.filter((order) => !mine.has(order.id)));
    setAccount({ ready: true, customer: null, orders: [] });
    navigate('/account');
  };
  const trackOrder = async ({ id, contact }) => {
    if (demoMode) {
      const found = orders.find((order) => order.id === id.trim().toUpperCase() && [order.email, order.phone].includes(contact.trim()));
      if (!found) throw new Error('We couldn’t find an order with those details.');
      return found;
    }
    const order = await api('orders/track', { method: 'POST', body: JSON.stringify({ id, contact }) });
    setOrders((current) => [order, ...current.filter((item) => item.id !== order.id)]);
    // Tracking adds the order to the account, so wait for it before showing the order there.
    if (account.customer) await api('account').then((next) => setAccount({ ready: true, ...next })).catch(() => {});
    return order;
  };
  // Unpaid orders are cancelled at once. Paid ones ask the store, because money has to go back.
  const cancelOrder = async (order) => {
    if (demoMode) { updateOrder(order.id, order.payment_status === 'paid' ? { cancel_request: 'requested' } : { order_status: 'cancelled', cancelled_at: new Date().toISOString() }); return; }
    const { items, ...changes } = await api(`orders/${order.id}/cancel`, { method: 'POST', body: JSON.stringify({ contact: order.email }) });
    updateOrder(order.id, changes);
  };
  const markPaid = async (order) => {
    try {
      if (!demoMode) await api(`admin/orders/${order.id}/verify`, { method: 'POST' });
      updateOrder(order.id, { payment_status: 'paid', order_status: 'processing', paid_at: new Date().toISOString() });
      setNotice(`Payment verified for ${order.id}`);
    } catch (error) { setNotice(error.message); }
  };
  const changeOrder = async (order, changes) => {
    try { if (!demoMode) await api(`admin/orders/${order.id}`, { method: 'PUT', body: JSON.stringify(changes) }); }
    catch (error) { setNotice(error.message); return false; }
    const stamp = { shipped: 'shipped_at', delivered: 'delivered_at', cancelled: 'cancelled_at' }[changes.order_status];
    updateOrder(order.id, { ...changes, ...(stamp && { [stamp]: new Date().toISOString() }), ...(['shipped', 'delivered'].includes(changes.order_status) && order.cancel_request === 'requested' && { cancel_request: 'declined' }) });
    if (!demoMode && changes.order_status === 'cancelled') api('admin/products').then(setProducts).catch(() => {});
    return true;
  };
  const checkPayment = async (order) => {
    if (demoMode) { setNotice('Test orders update by themselves. This asks Paystack once the store is live.'); return; }
    try {
      const result = await api(`admin/orders/${order.id}/check`, { method: 'POST' });
      if (result.payment_status === 'paid') setStoreOrders(await api('admin/orders'));
      else setNotice(result.attempts ? 'Paystack has no completed payment for this order.' : 'The customer hasn’t opened Paystack for this order yet.');
    } catch (error) { setNotice(error.message); }
  };
  const changeProduct = async (id, changes) => {
    try { if (!demoMode) await api(`admin/products/${id}`, { method: 'PUT', body: JSON.stringify(changes) }); }
    catch (error) { setNotice(error.message); return false; }
    setProducts((current) => current.map((product) => product.id === id ? { ...product, ...changes } : product).filter((product) => product.status !== 'archived'));
    return true;
  };
  const uploadPhoto = async (blob) => {
    if (demoMode) return new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
    return (await api('admin/images', { method: 'POST', body: blob, headers: { 'content-type': 'image/jpeg' } })).image;
  };
  const signOut = async () => {
    try { await api('admin/logout', { method: 'POST' }); }
    catch (error) { setNotice(error.message); return; }
    setIsAdmin(false);
    setStoreOrders([]);
  };
  const placeOrder = async (details) => {
    const items = cart.map(({ product, quantity }) => ({ id: product.id, quantity, name: product.name, unit_price: product.price }));
    const fee = deliveryFee(details.delivery_method, details.state);
    const order = {
      id: `CY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      ...details,
      address: details.delivery_method === 'pickup' ? 'Store pickup' : [details.street, details.city, details.state].join(', '),
      items,
      delivery_fee: fee,
      total: subtotal + (fee || 0),
      payment_status: 'pending',
      order_status: 'awaiting_payment',
      created_at: new Date().toISOString(),
    };
    if (!demoMode) {
      try { Object.assign(order, await api('orders', { method: 'POST', body: JSON.stringify({ ...details, expected_total: order.total, items }) })); }
      catch (error) { return { error: error.message }; }
    }
    setOrders((current) => [order, ...current]);
    if (account.customer) setAccount((current) => ({ ...current, orders: [{ ...order, items: items.map((item) => ({ ...item, image: products.find((product) => product.id === item.id)?.image })) }, ...current.orders] }));
    setCart([]);
    return { order };
  };
  const ownOrder = view === 'order' && account.customer && account.orders.some((order) => order.id === route.id);
  const orderPage = view === 'order' && <OrderPage key={route.id} id={route.id} embedded={ownOrder} account={account} cancelOrder={cancelOrder} orders={orders} paymentConfig={paymentConfig} demoMode={demoMode} updateOrder={updateOrder} />;
  return <>
    {view !== 'admin' && <>
      <Header route={route} customer={account.customer} cartCount={cartCount} openPanel={setPanel} />
    </>}

    {view !== 'admin' ? <>
      {view === 'landing' && <Landing products={products} addToCart={addToCart} onHelp={() => setPanel('help')} />}
      {view === 'catalog' && <CatalogPage route={route} products={filtered} pageProducts={pageProducts} pageCount={pageCount} currentPage={currentPage} setCurrentPage={setCurrentPage} sort={sort} setSort={updateSort} addToCart={addToCart} />}
      {view === 'brands' && <BrandsPage />}
      {view === 'product' && <ProductPage key={route.id} id={route.id} products={products} addToCart={addToCart} />}
      {view === 'checkout' && <CheckoutPage account={account} cart={cart} subtotal={subtotal} paymentConfig={paymentConfig} demoMode={demoMode} placeOrder={placeOrder} openBag={() => setPanel('cart')} />}
      {!ownOrder && orderPage}
      {(view === 'account' || ownOrder) && <AccountPage section={ownOrder ? 'orders' : route.section || 'profile'} trackOrder={trackOrder} account={account} onSignedIn={signedIn} onSignOut={customerSignOut} onCustomer={(customer) => setAccount((current) => ({ ...current, customer }))} notify={setNotice}>{ownOrder && orderPage}</AccountPage>}
      {view === 'track' && <TrackPage trackOrder={trackOrder} />}
      {view === 'reset' && <ResetPage onSignedIn={signedIn} notify={setNotice} />}
      <Footer onHelp={() => setPanel('help')} paymentConfig={paymentConfig} />
    </> : <Admin products={products} orders={demoMode ? orders : storeOrders} setView={setView} updateStock={updateStock} updatePrice={updatePrice} addProduct={addProduct} changeProduct={changeProduct} uploadPhoto={uploadPhoto} changeOrder={changeOrder} checkPayment={checkPayment} notify={setNotice} markPaid={markPaid} isAdmin={isAdmin} demoMode={demoMode} setDemoMode={setDemoMode} setIsAdmin={setIsAdmin} onSignOut={signOut} />}

    {notice && <div className="toast" popover="manual" ref={(element) => { if (element && !element.matches(':popover-open')) element.showPopover?.(); }}><Check size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    {panel && view !== 'admin' && <SidePanel panel={panel} cart={cart} subtotal={subtotal} changeQuantity={changeQuantity} onClose={() => setPanel('')} paymentReturn={paymentReturn} />}
  </>;
}

function Header({ route, customer, cartCount, openPanel }) {
  const bar = useRef(null);
  useEffect(() => {
    const current = bar.current?.querySelector('[aria-current]');
    if (current) bar.current.scrollLeft = current.offsetLeft - bar.current.offsetLeft - 20;
  }, [route.category, route.view]);
  const submit = (event) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('q').trim();
    navigate(query ? `/shop?q=${encodeURIComponent(query)}` : '/shop');
  };
  return <>
    <header className="site-header">
      <button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => openPanel('menu')}><Menu size={21} /></button>
      <Link className="wordmark" aria-label="Cyluxe Co. home" to="/"><BrandLogo /></Link>
      <form className="site-search" role="search" onSubmit={submit}>
        <input key={route.query || ''} name="q" type="search" defaultValue={route.query || ''} placeholder="Search products" aria-label="Search products" />
        <button aria-label="Search"><Search size={19} /></button>
      </form>
      <div className="header-actions">
      <Link className="icon-button account-button" to="/account" aria-label={customer ? 'Your account' : 'Sign in'} title={customer ? 'Your account' : 'Sign in'}><UserRound size={22} /></Link>
      <button className="icon-button bag-button" aria-label={`Shopping bag, ${cartCount} items`} onClick={() => openPanel('cart')}><ShoppingBag size={22} />{cartCount > 0 && <span className="bag-count">{cartCount}</span>}</button>
      </div>
    </header>
    <nav className="category-bar" aria-label="Product categories" ref={bar}>
      <Link to="/brands" aria-current={route.view === 'brands' ? 'page' : undefined}>Brands</Link>
      {categories.map((category) => <Link key={category.slug} to={shopPath(category.name)} aria-current={route.category === category ? 'page' : undefined}>{category.name}</Link>)}
    </nav>
  </>;
}

function CatalogPage({ route, products, pageProducts, pageCount, currentPage, setCurrentPage, sort, setSort, addToCart }) {
  const { category, brand, query } = route;
  return <main className="catalog-page">
    <section className="shop-section" id="shop">
      <div className="shop-toolbar">
        <div><h1>{query ? `Results for “${query}”` : brand?.name || category?.name || 'All products'}</h1><p>{category && !brand && !query ? `${category.text}. ` : ''}{products.length} {products.length === 1 ? 'product' : 'products'}</p></div>
        <label className="sort-box"><SlidersHorizontal size={15} /><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products"><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select><ChevronDown size={14} /></label>
      </div>
      {brand && !products.length ? <div className="empty-results"><p>{brand.name} products are coming soon.</p><Link className="button button-dark" to="/brands">See all brands</Link></div>
        : <ProductGrid products={pageProducts} addToCart={addToCart} />}
      {pageCount > 1 && <nav className="catalog-pagination" aria-label="Product pages">
        <button className="page-direction" disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}><ArrowLeft size={14} /> Previous</button>
        <div className="page-numbers">{Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => <button key={page} className={page === currentPage ? 'current' : ''} aria-current={page === currentPage ? 'page' : undefined} aria-label={`Page ${page}`} onClick={() => setCurrentPage(page)}>{page}</button>)}</div>
        <button className="page-direction" disabled={currentPage === pageCount} onClick={() => setCurrentPage(currentPage + 1)}>Next <ArrowRight size={14} /></button>
      </nav>}
    </section>
  </main>;
}

function BrandLogo() {
  return <span className="brand-logo"><Sparkles className="brand-sparkle" size={14} /><span className="brand-script">Cyluxe</span><span className="brand-co">CO.</span></span>;
}

function Footer({ onHelp, paymentConfig }) {
  const payments = [(!paymentConfig || paymentConfig.bankTransferReady) && !paymentConfig?.paystackReady && 'Bank transfer', paymentConfig?.paystackReady && 'Paystack', paymentConfig?.interswitchReady && 'Interswitch'].filter(Boolean);
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-brand"><div className="wordmark footer-wordmark"><BrandLogo /></div><p>Hair, made personal.<br />Made with love in Lagos.</p></div>
      <div className="footer-links">
        <div><b>Shop</b><Link to="/shop">All products</Link><Link to="/brands">Brands</Link>{categories.map((category) => <Link key={category.slug} to={shopPath(category.name)}>{category.name}</Link>)}</div>
        <div><b>Help</b><Link to="/track">Track your order</Link><Link to="/account">Your account</Link><button onClick={onHelp}>Contact us</button><a href={`mailto:${storeEmail}`}>{storeEmail.split('@')[0]}<wbr />@{storeEmail.split('@')[1]}</a><a href={`tel:${storePhone}`}>{storePhoneText}</a><a href={storeWhatsapp} target="_blank" rel="noreferrer">WhatsApp</a><span>Monday to Saturday<br />9:00 am – 6:00 pm</span></div>
        {payments.length > 0 && <div><b>Ways to pay</b>{payments.map((name) => <span key={name}>{name}</span>)}</div>}
      </div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Cyluxe Co.</span><span>Prices in Nigerian naira (₦)</span></div>
  </footer>;
}

function SidePanel({ panel, cart, subtotal, changeQuantity, onClose, paymentReturn }) {
  const step = panel;
  const title = { cart: 'Your bag', help: 'Get in touch', menu: 'Shop', 'payment-return': paymentReturn?.payment_status === 'paid' ? 'Payment confirmed' : 'Checking your payment' }[step];

  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="side-panel" aria-label={title}>
      <div className="panel-top"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
      {step === 'cart' && <>
        {!cart.length ? <div className="cart-empty"><ShoppingBag size={29} /><p>Your bag is taking a little breather.</p><button className="button button-dark" onClick={onClose}>Find something lovely <ArrowRight size={15} /></button></div> : <>
          <div className="cart-list">{cart.map(({ product, quantity }) => <div className="cart-item" key={product.id}><img src={product.image} alt="" /><div className="cart-item-info"><span>{product.category}</span><b>{product.name}</b><strong>{money(product.price)}</strong><div className="quantity-stepper"><button onClick={() => changeQuantity(product.id, -1)} aria-label="Remove one"><Minus size={13} /></button><span>{quantity}</span><button onClick={() => changeQuantity(product.id, 1)} aria-label="Add one"><Plus size={13} /></button></div></div><span className="item-total">{money(product.price * quantity)}</span></div>)}</div>
          <div className="cart-summary"><div><span>Subtotal</span><b>{money(subtotal)}</b></div><small>Delivery is not included in this subtotal.</small><button className="button button-dark checkout-button" onClick={() => { onClose(); navigate('/checkout'); }}>Continue to checkout <ArrowRight size={16} /></button><button className="continue-link" onClick={onClose}>Keep looking <ArrowRight size={14} /></button></div>
        </>}
      </>}
      {step === 'payment-return' && <div className="confirmation"><span className="confirmation-check"><Check size={24} /></span><p>Order <b>{paymentReturn?.id}</b></p><div className="transfer-note"><b>{paymentReturn?.payment_status === 'paid' ? 'Payment verified' : 'Payment not confirmed yet'}</b><span>{paymentReturn?.payment_status === 'paid' ? `We received ${money(paymentReturn.total)}. Your order is now being prepared.` : 'We could not confirm payment yet. Your order remains pending; contact the store with your order number if you completed payment.'}</span></div><button className="button button-dark" onClick={onClose}>Back to the shop <ArrowRight size={16} /></button></div>}
      {step === 'help' && <div className="help-content"><p>We’d love to help you find your feel-good. Call us or send a message and our team will be in touch.</p><div className="help-links"><a href={storeWhatsapp} target="_blank" rel="noreferrer">Chat on WhatsApp <ArrowUpRight size={15} /></a><a href={`tel:${storePhone}`}>{storePhoneText}</a><a href={`mailto:${storeEmail}`}>{storeEmail}</a></div><p className="help-hours">Monday – Saturday<br />9:00 am – 6:00 pm WAT</p></div>}
      {step === 'menu' && <div className="mobile-panel-links"><Link to="/shop" onClick={onClose}>All products <ArrowRight size={18} /></Link><Link to="/brands" onClick={onClose}>Brands <ArrowRight size={18} /></Link>{categories.map((category) => <Link key={category.slug} to={shopPath(category.name)} onClick={onClose}>{category.name} <ArrowRight size={18} /></Link>)}<Link to="/track" onClick={onClose}>Track your order <ArrowRight size={18} /></Link><Link to="/account" onClick={onClose}>Your account <ArrowRight size={18} /></Link></div>}
    </aside>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);