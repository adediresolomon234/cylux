import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, LockKeyhole } from 'lucide-react';
import { deliveryFee, pickupAddress, states } from './delivery';
import { api, Link, money, navigate, orderDate, storeEmail } from './lib';
import { payWithPaystack } from './paystack';
import './checkout.css';
import './account.css';

const feeText = (fee) => fee === null || fee === undefined ? 'To be confirmed' : fee === 0 ? 'Free' : money(fee);

function Steps({ current }) {
  return <ol className="co-steps">{['Bag', 'Your details', 'Confirmation'].map((label, index) => <li key={label} className={index <= current ? 'is-reached' : ''} aria-current={index === current ? 'step' : undefined}>
    <span>{index < current ? <Check size={14} /> : index + 1}</span>{label}
  </li>)}</ol>;
}

function Totals({ subtotal, method, fee }) {
  return <dl className="co-totals">
    <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
    <div><dt>{method === 'pickup' ? 'Store pickup' : 'Delivery'}</dt><dd>{feeText(fee)}</dd></div>
    <div className="is-total"><dt>Total</dt><dd>{money(subtotal + (fee || 0))}</dd></div>
  </dl>;
}

const submitToProvider = ({ action, fields }) => {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  Object.entries(fields).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden'; input.name = name; input.value = value;
    form.append(input);
  });
  document.body.append(form);
  form.submit();
};

// Set when an order has just been placed, so its payment window opens by itself once.
let payNow = '';

const testKey = (config) => config?.paystackPublicKey?.startsWith('pk_test_');

function PaystackPayment({ order, publicKey, demoMode, updateOrder }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const pay = async () => {
    setError(''); setStatus('opening');
    try {
      // Paystack refuses a reference it has seen before, so every attempt gets a new one.
      const getReference = async () => demoMode ? `${order.id}-${Math.random().toString(36).slice(2, 10)}` : (await api('payments/paystack/start', { method: 'POST', body: JSON.stringify({ order_id: order.id }) })).reference;
      const reference = await payWithPaystack({ key: publicKey, order, getReference });
      if (!reference) { setStatus(''); return; }
      if (demoMode) { updateOrder(order.id, { payment_status: 'paid', order_status: 'processing', provider_reference: reference, paid_at: new Date().toISOString() }); return; }
      setStatus('checking');
      const result = await api('payments/paystack/verify', { method: 'POST', body: JSON.stringify({ reference }) });
      if (result.payment_status === 'paid') updateOrder(order.id, { payment_status: 'paid', order_status: 'processing', paid_at: new Date().toISOString() });
      else setStatus('waiting');
    } catch (problem) {
      if (problem.opened === false) { setError(problem.message); setStatus(''); } else setStatus('waiting');
    }
  };
  useEffect(() => {
    if (payNow !== order.id) return;
    payNow = '';
    pay();
  }, []);
  return <section className="co-transfer">
    <h2>{status === 'waiting' ? 'We’re confirming your payment' : `Pay ${money(order.total)} to finish`}</h2>
    {status === 'waiting' ? <p>This can take a few minutes. Please don’t pay again. Refresh this page to see the latest, or contact us with your order number.</p> : <>
      <p>Choose how to pay in Paystack’s secure window. To use OPay, pick Bank, then OPay. We start preparing your order once the payment is confirmed.</p>
      {publicKey.startsWith('pk_test_') && <p><b>Test mode:</b> no real money is taken.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-dark" disabled={Boolean(status)} onClick={pay}>{status === 'checking' ? 'Confirming payment…' : status === 'opening' ? 'Opening Paystack…' : `Pay ${money(order.total)}`}</button>
    </>}
  </section>;
}

export function CheckoutPage({ account, ...props }) {
  // The form starts from the customer’s details, so wait until we know who they are.
  return account.ready ? <CheckoutForm key={account.customer?.id || 'guest'} account={account} {...props} /> : <main className="co-page" aria-busy="true"><h1>Checkout</h1></main>;
}

function CheckoutForm({ account: { customer, orders }, cart, subtotal, paymentConfig, demoMode, placeOrder, openBag }) {
  const [method, setMethod] = useState('delivery');
  const [first, ...rest] = (customer?.name || '').split(' ');
  // Saved addresses read "street, city, state", and only the street can hold extra commas.
  const [lastOrder] = useState(() => orders.find((order) => order.delivery_method === 'delivery')?.address?.split(', ') || []);
  const [lastState, lastCity] = [lastOrder.at(-1), lastOrder.at(-2)];
  const [state, setState] = useState(states.includes(lastState) ? lastState : 'Lagos');
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paystack = paymentConfig?.paystackReady || (demoMode && testKey(paymentConfig));
  const payments = [
    { id: 'paystack', ready: paystack, name: 'Pay online', text: 'Choose how to pay in Paystack’s secure window' },
    { id: 'interswitch', ready: paymentConfig?.interswitchReady, name: 'Interswitch', text: 'Card, USSD or bank app, through Interswitch' },
    { id: 'bank_transfer', ready: paymentConfig?.bankTransferReady || (demoMode && !paystack), name: 'Transfer to our account', text: 'You’ll get our account details after you place the order' },
  ].filter((item) => item.ready);
  const payment = payments.some((item) => item.id === chosen) ? chosen : payments[0]?.id;
  const fee = deliveryFee(method, state);

  if (!cart.length && !busy) return <main className="co-page"><div className="empty-results"><p>Your bag is empty.</p><Link className="button button-dark" to="/shop">See all products</Link></div></main>;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    const value = (name) => String(data.get(name) || '').trim();
    const result = await placeOrder({
      customer_name: `${value('first_name')} ${value('last_name')}`, email: value('email'), phone: value('phone'),
      delivery_method: method, street: value('street'), city: value('city'), state: method === 'pickup' ? '' : state, notes: value('notes'),
      payment_method: payment,
    });
    if (result.error) { setError(result.error); setBusy(false); return; }
    if (result.order.checkout) submitToProvider(result.order.checkout);
    else {
      if (payment === 'paystack') payNow = result.order.id;
      navigate(`/order/${result.order.id}`);
    }
  };

  return <main className="co-page">
    <Steps current={1} />
    <h1>Checkout</h1>
    <form className="co-grid" onSubmit={submit}>
      <div className="co-details">
        <section>
          <div className="co-side-head"><h2>Contact details</h2>{!customer && !demoMode && <Link className="text-link" to="/account?next=checkout">Sign in</Link>}</div>
          <div className="co-row">
            <label>First name<input name="first_name" defaultValue={first} autoComplete="given-name" required maxLength="60" pattern=".*\S.*" /></label>
            <label>Last name<input name="last_name" defaultValue={rest.join(' ')} autoComplete="family-name" required maxLength="60" pattern=".*\S.*" /></label>
          </div>
          <div className="co-row">
            <label>Phone number<input name="phone" defaultValue={customer?.phone} type="tel" autoComplete="tel" required maxLength="24" pattern="[0-9+\s\-]{7,}" title="Enter a phone number, for example 080 1234 5678" /></label>
            <label>Email address<input name="email" defaultValue={customer?.email} type="email" autoComplete="email" required maxLength="160" /></label>
          </div>
        </section>
        <section>
          <h2>{pickupAddress ? 'Delivery or pickup' : 'Delivery address'}</h2>
          {pickupAddress && <div className="co-options">
            <label className="co-option"><input type="radio" name="delivery" checked={method === 'delivery'} onChange={() => setMethod('delivery')} /><span><b>Deliver to me</b><small>Anywhere in Nigeria</small></span></label>
            <label className="co-option"><input type="radio" name="delivery" checked={method === 'pickup'} onChange={() => setMethod('pickup')} /><span><b>Store pickup</b><small>{pickupAddress}</small></span></label>
          </div>}
          {method === 'delivery' && <>
            <label>Street address<input name="street" defaultValue={lastOrder.slice(0, -2).join(', ')} autoComplete="street-address" required maxLength="200" pattern=".*\S.*" placeholder="House number, street and any landmark" /></label>
            <div className="co-row">
              <label>Town or city<input name="city" defaultValue={lastCity} autoComplete="address-level2" required maxLength="80" pattern=".*\S.*" /></label>
              <label>State<select name="state" autoComplete="address-level1" value={state} onChange={(event) => setState(event.target.value)}>{states.map((name) => <option key={name}>{name}</option>)}</select></label>
            </div>
          </>}
          <label>Order notes (optional)<textarea name="notes" rows="3" maxLength="500" placeholder="Anything we should know about your order or delivery" /></label>
        </section>
      </div>

      <aside className="co-side">
        <section>
          <div className="co-side-head"><h2>Your order</h2><button type="button" className="text-link" onClick={openBag}>Edit bag</button></div>
          <ul className="co-items">{cart.map(({ product, quantity }) => <li key={product.id}><img src={product.image} alt="" /><span><b>{product.name}</b><small>Quantity {quantity}</small></span><strong>{money(product.price * quantity)}</strong></li>)}</ul>
          <Totals subtotal={subtotal} method={method} fee={fee} />
          {fee === null && <p className="co-hint">The total doesn’t include delivery. We’ll contact you to confirm the fee before we send your order.</p>}
        </section>
        <section>
          <h2>Payment</h2>
          {payments.length === 1 ? <p className="co-hint">{payments[0].text}.</p> : payments.length ? <div className="co-options">{payments.map((item) => <label className="co-option" key={item.id}><input type="radio" name="payment" checked={payment === item.id} onChange={() => setChosen(item.id)} /><span><b>{item.name}</b><small>{item.text}</small></span></label>)}</div>
            : <p className="co-hint">Online ordering isn’t open yet. Please <a href={`mailto:${storeEmail}`}>contact us</a> to place an order.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark" disabled={busy || !payment}>{busy ? 'Placing your order…' : <><LockKeyhole size={16} /> {['paystack', 'interswitch'].includes(payment) ? 'Continue to payment' : 'Place order'}</>}</button>
        </section>
      </aside>
    </form>
  </main>;
}

function Tracker({ order }) {
  const sent = ['shipped', 'delivered'].includes(order.order_status);
  const steps = [
    ['Order placed', true, order.created_at],
    ['Payment confirmed', order.payment_status === 'paid', order.paid_at],
    ['Sent', sent, order.shipped_at],
    ['Delivered', order.order_status === 'delivered', order.delivered_at],
  ];
  return <ol className="ac-track" aria-label="Order progress">{steps.map(([label, done, date]) => <li key={label} className={done ? 'is-done' : ''}>
    <i>{done && <Check size={14} />}</i><b>{label}</b><small>{done ? date && orderDate(date) : 'Not yet'}</small>
  </li>)}</ol>;
}

function CancelOrder({ order, cancelOrder, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paid = order.payment_status === 'paid';
  const confirm = async () => {
    setBusy(true); setError('');
    try { await cancelOrder(order); onClose(); }
    catch (problem) { setError(problem.message); setBusy(false); }
  };
  return <section className="ac-cancel">
    <h2>{paid ? 'Ask us to cancel this order?' : 'Cancel this order?'}</h2>
    <p>{paid ? `You’ve paid ${money(order.total)}. We’ll check that the order hasn’t been sent, then cancel it and refund you.` : order.payment_method === 'bank_transfer' ? 'This can’t be undone. If you’ve already sent the transfer, keep the order and contact us instead.' : 'You haven’t been charged. This can’t be undone.'}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="ac-actions"><button className="button button-dark" disabled={busy} onClick={confirm}>{busy ? 'Please wait…' : paid ? 'Ask to cancel' : 'Cancel order'}</button><button className="text-link" disabled={busy} onClick={onClose}>Keep my order</button></div>
  </section>;
}

export function OrderPage({ id, embedded, account, orders, paymentConfig, demoMode, updateOrder, cancelOrder }) {
  const [cancelling, setCancelling] = useState(false);
  const order = account.orders.find((item) => item.id === id) || orders.find((item) => item.id === id);
  const found = Boolean(order);
  const contact = <a href={`mailto:${storeEmail}`}>contact us</a>;
  // Keeps the page up to date while it is open.
  useEffect(() => {
    if (demoMode || !found) return undefined;
    const refresh = () => api(`orders/${encodeURIComponent(id)}`).then((latest) => updateOrder(id, latest)).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [id, found, demoMode]);
  if (!order && !account.ready) return <main className="co-page" aria-busy="true" />;
  if (!order) return <main className="co-page"><div className="empty-results"><p>We couldn’t find that order on this device.</p><Link className="button button-dark" to={`/track?id=${encodeURIComponent(id)}`}>Track your order</Link></div></main>;
  const bank = paymentConfig?.bank;
  const fee = order.delivery_fee;
  const paid = order.payment_status === 'paid';
  const cancelled = order.order_status === 'cancelled';
  const sent = ['shipped', 'delivered'].includes(order.order_status);
  const title = cancelled ? 'This order was cancelled' : { shipped: 'Your order is on its way', delivered: 'Your order has been delivered' }[order.order_status] || 'Thank you, we have your order';
  // A signed-in customer sees this inside the Orders part of their account.
  const [Page, Title] = embedded ? ['div', 'h2'] : ['main', 'h1'];
  return <Page className={embedded ? 'ac-order' : 'co-page co-done'}>
    {embedded && <Link className="ac-back" to="/account/orders"><ArrowLeft size={16} />All orders</Link>}
    <Title>{title}</Title>
    <p className="co-lead">Your order number is <b>{order.id}</b>.{!cancelled && !account.customer && ' Keep it, so you can track your order.'}</p>
    {!cancelled && <Tracker order={order} />}
    {cancelled && paid && <section className="co-transfer"><h2>{order.refunded_at ? `We refunded ${money(order.total)}` : `We owe you a refund of ${money(order.total)}`}</h2><p>{order.refunded_at ? 'It can take a few working days to reach your account.' : 'We’ll send it back to you. This page will show when it’s done.'} If you have a question, please {contact}.</p></section>}
    {order.cancel_request === 'requested' && !cancelled && <section className="co-transfer"><h2>You asked us to cancel this order</h2><p>We’ll check it and update this page. To change your mind, please {contact}.</p></section>}
    {order.cancel_request === 'declined' && !cancelled && <section className="co-transfer"><h2>We couldn’t cancel this order</h2><p>It’s {sent ? 'already been sent' : 'going ahead'}. If this is a problem, please {contact}.</p></section>}
    {!cancelled && !paid && order.payment_method === 'bank_transfer' && <section className="co-transfer">
      <h2>Transfer {money(order.total)} to finish</h2>
      {bank ? <>
        <dl><div><dt>Bank</dt><dd>{bank.name}</dd></div><div><dt>Account name</dt><dd>{bank.account_name}</dd></div><div><dt>Account number</dt><dd>{bank.account_number}</dd></div><div><dt>Reference</dt><dd>{order.id}</dd></div></dl>
        <p>Please send the exact amount with the reference above. We start preparing your order once we see the payment.</p>
      </> : <p>{demoMode ? 'This is a test order, so no payment is needed. The store’s bank details will appear here.' : 'Contact us for the account details.'}</p>}
    </section>}
    {paid && !cancelled && !sent && !order.cancel_request && <section className="co-transfer"><h2>Payment received</h2><p>We’ve received your {money(order.total)} and will start preparing your order.</p></section>}
    {!cancelled && !paid && order.payment_method === 'paystack' && paymentConfig?.paystackPublicKey && <PaystackPayment order={order} publicKey={paymentConfig.paystackPublicKey} demoMode={demoMode} updateOrder={updateOrder} />}
    {order.payment_method === 'interswitch' && demoMode && <section className="co-transfer"><h2>Test order</h2><p>No payment was taken. Real customers go to Interswitch to pay.</p></section>}
    <section className="co-recap">
      <ul className="co-items">{(order.items || []).map((item) => <li key={item.id}>{item.image && <img src={item.image} alt="" />}<span><b>{item.name}</b><small>Quantity {item.quantity}</small></span>{item.unit_price !== undefined && <strong>{money(item.unit_price * item.quantity)}</strong>}</li>)}</ul>
      <Totals subtotal={order.total - (fee || 0)} method={order.delivery_method} fee={fee} />
      {!cancelled && (fee === null || fee === undefined) && <p className="co-hint">We’ll contact you on {order.phone} to confirm the delivery fee.</p>}
      {order.address && order.delivery_method !== 'pickup' && <p className="co-hint">Delivery address: {order.address}</p>}
    </section>
    {cancelling && !cancelled && !sent && !order.cancel_request ? <CancelOrder order={order} cancelOrder={cancelOrder} onClose={() => setCancelling(false)} /> : <div className="ac-actions">
      {!embedded && <Link className="button button-dark" to="/shop">Back to the shop</Link>}
      {!account.customer && !demoMode && <Link className="text-link" to="/account?new">Create an account to keep your orders together</Link>}
      {!cancelled && !sent && !order.cancel_request && <button className="text-link" onClick={() => setCancelling(true)}>Cancel order</button>}
    </div>}
  </Page>;
}
