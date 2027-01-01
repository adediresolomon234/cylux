import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, LockKeyhole, Menu, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, Sparkles, X,
} from 'lucide-react';
import Admin from './Admin';
import Landing from './Landing';
import ProductGrid from './ProductGrid';
import { api, money } from './lib';
import './styles.css';

const seedProducts = [
  { id: 'silk-press', name: 'Silk Press Bundles', category: 'Bundles', price: 78500, old_price: 92000, description: 'Soft, full-bodied virgin hair with a natural lustre.', image: 'https://images.pexels.com/photos/36200018/pexels-photo-36200018.jpeg?auto=compress&cs=tinysrgb&w=900', stock: 12, status: 'active' },
  { id: 'soft-life', name: 'Soft Life Closure Wig', category: 'Wigs', price: 148000, old_price: null, description: 'Ready-to-wear body wave, made for your everyday.', image: 'https://images.pexels.com/photos/27411737/pexels-photo-27411737.jpeg?auto=compress&cs=tinysrgb&w=900', stock: 7, status: 'active' },
  { id: 'curl-cream', name: 'Cloud Nine Curl Cream', category: 'Care', price: 18500, old_price: null, description: 'A creamy, nourishing definition for curls and coils.', image: 'https://images.pexels.com/photos/30345423/pexels-photo-30345423.jpeg?auto=compress&cs=tinysrgb&w=900', stock: 24, status: 'active' },
  { id: 'everyday-clip', name: 'Everyday Clip-In Set', category: 'Extensions', price: 49000, old_price: null, description: 'Five easy pieces for a little extra length and volume.', image: 'https://images.pexels.com/photos/18642707/pexels-photo-18642707.jpeg?auto=compress&cs=tinysrgb&w=900', stock: 9, status: 'active' },
  { id: 'scalp-serum', name: 'Root Ritual Scalp Serum', category: 'Care', price: 22000, old_price: null, description: 'A lightweight botanical oil to nourish your scalp.', image: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=85', stock: 18, status: 'active' },
  { id: 'deep-wave', name: 'Deep Wave Bundle', category: 'Bundles', price: 67500, old_price: null, description: 'Defined, touchable waves with beautiful movement.', image: 'https://images.unsplash.com/photo-1582328555849-f56e78425d1d?auto=format&fit=crop&w=900&q=85', stock: 0, status: 'active' },
];
const categories = ['All hair', 'Wigs', 'Bundles', 'Extensions', 'Care'];
const readLocal = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
// Browsers that visited before keep a product copy with the old starter photos.
const refreshStarterImages = (products) => products.map((product) => {
  const starter = seedProducts.find((item) => item.id === product.id);
  return starter && product.image.startsWith('https://images.unsplash.com/') ? { ...product, image: starter.image } : product;
});
const saveLocal = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const routeFromPath = () => {
  const path = window.location.pathname.replace(/\/$/, '');
  return path === '/admin' ? 'admin' : path === '/shop' ? 'catalog' : 'landing';
};

function App() {
  const [products, setProducts] = useState(() => refreshStarterImages(readLocal('cyluxe-products', seedProducts)));
  const [cart, setCart] = useState(() => readLocal('cyluxe-cart', []));
  const [orders, setOrders] = useState(() => readLocal('cyluxe-orders', []));
  const [activeCategory, setActiveCategory] = useState('All hair');
  const [search, setSearch] = useState('');
  const [view, setViewState] = useState(routeFromPath);
  const [currentPage, setCurrentPage] = useState(1);
  const [panel, setPanel] = useState('');
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState('featured');
  const [demoMode, setDemoMode] = useState(import.meta.env.DEV);
  const [isAdmin, setIsAdmin] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [paymentReturn, setPaymentReturn] = useState(null);

  const setView = (nextView) => {
    const resolvedView = nextView === 'admin' ? 'admin' : nextView === 'catalog' ? 'catalog' : 'landing';
    const path = resolvedView === 'admin' ? '/admin' : resolvedView === 'catalog' ? '/shop' : '/';
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setViewState(resolvedView);
    setCurrentPage(1);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    const syncView = () => { setViewState(routeFromPath()); setCurrentPage(1); };
    window.addEventListener('popstate', syncView);
    return () => window.removeEventListener('popstate', syncView);
  }, []);

  useEffect(() => {
    api('products').then((rows) => { if (rows.length) setProducts(rows); }).catch(() => {});
    api('payment-config').then(setPaymentConfig).catch(() => {});
    api('admin/me').then(() => setIsAdmin(true)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!isAdmin || demoMode) return;
    api('admin/orders').then(setOrders).catch((error) => setNotice(error.message));
    api('admin/products').then(setProducts).catch((error) => setNotice(error.message));
  }, [isAdmin, demoMode]);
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
  useEffect(() => saveLocal('cyluxe-products', products), [products]);
  useEffect(() => saveLocal('cyluxe-cart', cart), [cart]);
  useEffect(() => saveLocal('cyluxe-orders', orders), [orders]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 3400);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = products.filter((item) => item.status !== 'archived' &&
    (activeCategory === 'All hair' || item.category === activeCategory) &&
    `${item.name} ${item.category}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : 0);
  const pageSize = 4;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageProducts = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const updateCategory = (category) => { setActiveCategory(category); setCurrentPage(1); };
  const updateSearch = (value) => { setSearch(value); setCurrentPage(1); };
  const updateSort = (value) => { setSort(value); setCurrentPage(1); };
  const openCategory = (category) => { updateCategory(category); setView('catalog'); };
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const addToCart = (product) => {
    setCart((items) => {
      const found = items.find((item) => item.product.id === product.id);
      return found ? items.map((item) => item.product.id === product.id ? { ...item, quantity: Math.min(item.quantity + 1, product.stock || 20) } : item) : [...items, { product, quantity: 1 }];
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
  const markPaid = async (order) => {
    try {
      if (!demoMode) await api(`admin/orders/${order.id}/verify`, { method: 'POST' });
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, payment_status: 'paid', order_status: 'processing' } : item));
      setNotice(`Payment verified for ${order.id}`);
    } catch (error) { setNotice(error.message); }
  };
  const signOut = async () => {
    try { await api('admin/logout', { method: 'POST' }); }
    catch (error) { setNotice(error.message); return; }
    setIsAdmin(false);
    setOrders([]);
  };
  const finishOrder = async (details) => {
    const order = {
      id: `CY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      ...details,
      items: cart.map((item) => ({ id: item.product.id, quantity: item.quantity, name: item.product.name })),
      total: subtotal,
      payment_status: 'pending',
      order_status: 'awaiting_payment',
      created_at: new Date().toISOString(),
    };
    if (!demoMode) {
      try {
        const result = await api('orders', { method: 'POST', body: JSON.stringify({ ...details, items: cart.map(({ product, quantity }) => ({ id: product.id, quantity })) }) });
        Object.assign(order, result);
      } catch (error) { setNotice(error.message); return null; }
    }
    setOrders((current) => [order, ...current]);
    setCart([]);
    setPanel('confirmation');
    return order;
  };
  return <>
    {view !== 'admin' && <>
      <div className="announcement">Free delivery on orders over ₦100,000</div>
      <header className="site-header">
      <button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setPanel('menu')}><Menu size={21} /></button>
      <button className="wordmark" aria-label="Cyluxe Co. home" onClick={() => { setView('landing'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><BrandLogo /></button>
      <nav className="main-nav" aria-label="Main navigation">
        <button onClick={() => openCategory('All hair')}>Shop all</button>
        <button onClick={() => openCategory('Wigs')}>Wigs</button>
        <button onClick={() => openCategory('Bundles')}>Bundles</button>
        <button onClick={() => openCategory('Extensions')}>Extensions</button>
        <button onClick={() => openCategory('Care')}>Hair care</button>
      </nav>
      <div className="header-actions">
        <button className="icon-button bag-button" aria-label={`Shopping bag, ${cartCount} items`} onClick={() => setPanel('cart')}><ShoppingBag size={20} /><span className="bag-count">{cartCount}</span></button>
      </div>
      </header>
    </>}

    {view === 'landing' ? <>
      <Landing products={products} addToCart={addToCart} openShop={() => openCategory('All hair')} openCategory={openCategory} onHelp={() => setPanel('help')} />
      <Footer onHelp={() => setPanel('help')} openCategory={openCategory} paymentConfig={paymentConfig} />
    </> : view === 'catalog' ? <>
      <CatalogPage products={filtered} pageProducts={pageProducts} pageCount={pageCount} currentPage={currentPage} setCurrentPage={setCurrentPage} activeCategory={activeCategory} setActiveCategory={updateCategory} search={search} setSearch={updateSearch} sort={sort} setSort={updateSort} addToCart={addToCart} />
      <Footer onHelp={() => setPanel('help')} openCategory={openCategory} paymentConfig={paymentConfig} />
    </> : <Admin products={products} orders={orders} setView={setView} updateStock={updateStock} addProduct={addProduct} markPaid={markPaid} isAdmin={isAdmin} demoMode={demoMode} setDemoMode={setDemoMode} setIsAdmin={setIsAdmin} onSignOut={signOut} />}

    {notice && <div className="toast"><Check size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    {panel && view !== 'admin' && <SidePanel panel={panel} cart={cart} subtotal={subtotal} changeQuantity={changeQuantity} onClose={() => setPanel('')} onCheckout={finishOrder} onNotice={setNotice} paymentConfig={paymentConfig} demoMode={demoMode} paymentReturn={paymentReturn} openCategory={openCategory} />}
  </>;
}

function CatalogPage({ products, pageProducts, pageCount, currentPage, setCurrentPage, activeCategory, setActiveCategory, search, setSearch, sort, setSort, addToCart }) {
  return <main className="catalog-page">
    <section className="shop-section" id="shop">
      <div className="shop-heading"><div><p className="eyebrow">THE CYLUXE COLLECTION</p><h1>Find your <em>feel-good.</em></h1></div><p className="shop-intro">Browse our full edit of hair, extensions and everyday care.</p></div>
      <div className="shop-toolbar">
        <div className="category-tabs" role="tablist" aria-label="Product categories">
          {categories.map((category) => <button key={category} role="tab" aria-selected={activeCategory === category} className={activeCategory === category ? 'selected' : ''} onClick={() => setActiveCategory(category)}>{category}</button>)}
        </div>
        <div className="shop-tools">
          <label className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find your thing" aria-label="Search products" />{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</label>
          <label className="sort-box"><SlidersHorizontal size={15} /><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products"><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select><ChevronDown size={14} /></label>
        </div>
      </div>
      <ProductGrid products={pageProducts} addToCart={addToCart} onReset={() => { setSearch(''); setActiveCategory('All hair'); }} />
      <div className="catalogue-end"><span>SHOWING {pageProducts.length} OF {products.length} FINDS</span><span className="end-line" /><span>PAGE {currentPage} / {pageCount}</span></div>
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

function Footer({ onHelp, openCategory, paymentConfig }) {
  const payments = [(!paymentConfig || paymentConfig.bankTransferReady) && 'Bank transfer', (!paymentConfig || paymentConfig.interswitchReady) && 'Interswitch', paymentConfig?.opayReady && 'OPay'].filter(Boolean);
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-brand"><div className="wordmark footer-wordmark"><BrandLogo /></div><p>Hair, made personal.<br />Made with love in Lagos.</p></div>
      <div className="footer-links">
        <div><b>Shop</b>{categories.map((category) => <button key={category} onClick={() => openCategory(category)}>{category}</button>)}</div>
        <div><b>Help</b><button onClick={onHelp}>Contact us</button><a href="mailto:hello@cyluxe.ng">hello@cyluxe.ng</a><span>Monday to Saturday<br />9:00 am – 6:00 pm</span></div>
        {payments.length > 0 && <div><b>Ways to pay</b>{payments.map((name) => <span key={name}>{name}</span>)}</div>}
      </div>
    </div>
    <div className="footer-bottom"><span>© 2026 Cyluxe Co.</span><span>Prices in Nigerian naira (₦)</span></div>
  </footer>;
}

function SidePanel({ panel, cart, subtotal, changeQuantity, onClose, onCheckout, onNotice, paymentConfig, demoMode, paymentReturn, openCategory }) {
  const [step, setStep] = useState(panel === 'cart' ? 'cart' : panel);
  const [order, setOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const methods = {
    opay: demoMode || Boolean(paymentConfig?.opayReady),
    interswitch: demoMode || Boolean(paymentConfig?.interswitchReady),
    bank_transfer: demoMode || Boolean(paymentConfig?.bankTransferReady),
  };
  const canPay = Boolean(methods[paymentMethod]);
  const title = { cart: 'Your bag', checkout: 'Checkout', confirmation: 'Thank you, lovely.', help: 'Get in touch', menu: 'Shop', 'payment-return': paymentReturn?.payment_status === 'paid' ? 'Payment confirmed' : 'Checking your payment' }[step];

  useEffect(() => {
    if (step === 'checkout' && !demoMode) setPaymentMethod(paymentConfig?.bankTransferReady ? 'bank_transfer' : paymentConfig?.interswitchReady ? 'interswitch' : '');
  }, [step, demoMode, paymentConfig]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    const details = { customer_name: data.get('name'), email: data.get('email'), phone: data.get('phone'), address: data.get('address'), payment_method: paymentMethod };
    const created = await onCheckout(details);
    setBusy(false);
    if (created?.checkout) {
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = created.checkout.action;
      Object.entries(created.checkout.fields).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden'; input.name = name; input.value = value;
        form.append(input);
      });
      document.body.append(form);
      form.submit();
      return;
    }
    if (created) { setOrder(created); setStep('confirmation'); }
    else setError('We could not place that order. Check your connection and try again.');
  };

  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="side-panel" aria-label={title}>
      <div className="panel-top"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
      {step === 'cart' && <>
        {!cart.length ? <div className="cart-empty"><ShoppingBag size={29} /><p>Your bag is taking a little breather.</p><button className="button button-dark" onClick={onClose}>Find something lovely <ArrowRight size={15} /></button></div> : <>
          <div className="cart-list">{cart.map(({ product, quantity }) => <div className="cart-item" key={product.id}><img src={product.image} alt="" /><div className="cart-item-info"><span>{product.category}</span><b>{product.name}</b><strong>{money(product.price)}</strong><div className="quantity-stepper"><button onClick={() => changeQuantity(product.id, -1)} aria-label="Remove one"><Minus size={13} /></button><span>{quantity}</span><button onClick={() => changeQuantity(product.id, 1)} aria-label="Add one"><Plus size={13} /></button></div></div><span className="item-total">{money(product.price * quantity)}</span></div>)}</div>
          <div className="cart-summary"><div><span>Subtotal</span><b>{money(subtotal)}</b></div><small>Delivery is calculated after your address. Complimentary over ₦100,000.</small><button className="button button-dark checkout-button" onClick={() => setStep('checkout')}>Continue to checkout <ArrowRight size={16} /></button><button className="continue-link" onClick={onClose}>Keep looking <ArrowRight size={14} /></button></div>
        </>}
      </>}
      {step === 'checkout' && <form className="checkout-form" onSubmit={submit}>
        <button className="back-link" type="button" onClick={() => setStep('cart')}><ArrowLeft size={14} /> Back to your bag</button>
        <div className="checkout-total"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} pieces</span><b>{money(subtotal)}</b></div>
        <label>Your name<input name="name" autoComplete="name" required placeholder="Name on your delivery" /></label>
        <div className="form-two"><label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" required placeholder="080 0000 0000" /></label></div>
        <label>Delivery address<textarea name="address" autoComplete="street-address" required rows="2" placeholder="Street, area, city" /></label>
        <fieldset className="payment-options"><legend>Choose how to pay</legend>
          <label className={`${paymentMethod === 'opay' ? 'payment-selected' : ''} ${methods.opay ? '' : 'payment-disabled'}`}><input type="radio" name="payment" checked={paymentMethod === 'opay'} disabled={!methods.opay} onChange={() => setPaymentMethod('opay')} /><span className="payment-logo opay-logo">O</span><span><b>OPay</b><small>{methods.opay ? 'Pay securely with OPay' : 'Merchant setup required'}</small></span><span className="radio-dot" /></label>
          <label className={`${paymentMethod === 'interswitch' ? 'payment-selected' : ''} ${methods.interswitch ? '' : 'payment-disabled'}`}><input type="radio" name="payment" checked={paymentMethod === 'interswitch'} disabled={!methods.interswitch} onChange={() => setPaymentMethod('interswitch')} /><span className="payment-logo switch-logo">i</span><span><b>Interswitch</b><small>{methods.interswitch ? 'Card, USSD or bank app' : 'Merchant setup required'}</small></span><span className="radio-dot" /></label>
          <label className={`${paymentMethod === 'bank_transfer' ? 'payment-selected' : ''} ${methods.bank_transfer ? '' : 'payment-disabled'}`}><input type="radio" name="payment" checked={paymentMethod === 'bank_transfer'} disabled={!methods.bank_transfer} onChange={() => setPaymentMethod('bank_transfer')} /><span className="payment-logo bank-logo">₦</span><span><b>Bank transfer</b><small>{methods.bank_transfer ? 'We verify your payment manually' : 'Add store bank details to enable'}</small></span><span className="radio-dot" /></label>
        </fieldset>
        {!canPay && <p className="payment-unavailable">Payment methods are still being set up. Please contact the store to place an order.</p>}
        {error && <p className="form-error">{error}</p>}
        <button className="button button-dark checkout-button" disabled={busy || !canPay}>{busy ? 'Placing your order…' : <>Place your order <LockKeyhole size={15} /></>}</button>
        <p className="secure-note"><LockKeyhole size={12} /> Your details stay private and protected.</p>
      </form>}
      {step === 'confirmation' && <div className="confirmation"><span className="confirmation-check"><Check size={24} /></span><p>Your order <b>{order?.id || 'is in'}</b> is in. We’ll be in touch with the next steps.</p>{order?.payment_method === 'bank_transfer' && <div className="transfer-note"><b>Bank transfer · {order.total ? money(order.total) : ''}</b>{paymentConfig?.bank ? <><span>{paymentConfig.bank.name}</span><span>{paymentConfig.bank.account_name}</span><strong>{paymentConfig.bank.account_number}</strong><span>Use {order.id} as your transfer reference. Your payment status will update once our team verifies the transfer.</span></> : <span>This is a local demo order. No real payment was made.</span>}</div>}{order?.payment_method !== 'bank_transfer' && <div className="transfer-note"><b>{order?.payment_method === 'opay' ? 'OPay' : 'Interswitch'} · Demo order</b><span>This local demo does not collect real payments. Connect the merchant account before accepting live orders.</span></div>}<button className="button button-dark" onClick={onClose}>Back to the shop <ArrowRight size={16} /></button></div>}
      {step === 'payment-return' && <div className="confirmation"><span className="confirmation-check"><Check size={24} /></span><p>Order <b>{paymentReturn?.id}</b></p><div className="transfer-note"><b>{paymentReturn?.payment_status === 'paid' ? 'Payment verified' : 'Payment not confirmed yet'}</b><span>{paymentReturn?.payment_status === 'paid' ? `We received ${money(paymentReturn.total)}. Your order is now being prepared.` : 'We could not confirm payment yet. Your order remains pending; contact the store with your order number if you completed payment.'}</span></div><button className="button button-dark" onClick={onClose}>Back to the shop <ArrowRight size={16} /></button></div>}
      {step === 'help' && <div className="help-content"><p>We’d love to help you find your feel-good. Drop us a note and our team will be in touch.</p><a href="mailto:hello@cyluxe.ng">hello@cyluxe.ng <ArrowUpRight size={15} /></a><p className="help-hours">Monday – Saturday<br />9:00 am – 6:00 pm WAT</p></div>}
      {step === 'menu' && <div className="mobile-panel-links">{categories.map((category) => <button key={category} onClick={() => { onClose(); openCategory(category); }}>{category} <ArrowRight size={18} /></button>)}</div>}
    </aside>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);