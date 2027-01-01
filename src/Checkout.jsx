import React, { useState } from 'react';
import { Check, LockKeyhole } from 'lucide-react';
import { deliveryFee, pickupAddress, states } from './delivery';
import { Link, money, navigate } from './lib';
import './checkout.css';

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

export function CheckoutPage({ cart, subtotal, paymentConfig, demoMode, placeOrder, openBag }) {
  const [method, setMethod] = useState('delivery');
  const [state, setState] = useState('Lagos');
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const payments = [
    { id: 'interswitch', ready: demoMode || paymentConfig?.interswitchReady, name: 'Pay online', text: 'Card, USSD or bank app, through Interswitch' },
    { id: 'bank_transfer', ready: demoMode || paymentConfig?.bankTransferReady, name: 'Bank transfer', text: 'You’ll get our account details after you place the order' },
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
      delivery_method: method, street: value('street'), city: value('city'), state: method === 'pickup' ? '' : state, notes: value('notes'), payment_method: payment,
    });
    if (result.error) { setError(result.error); setBusy(false); return; }
    if (result.order.checkout) submitToProvider(result.order.checkout);
    else navigate(`/order/${result.order.id}`);
  };

  return <main className="co-page">
    <Steps current={1} />
    <h1>Checkout</h1>
    <form className="co-grid" onSubmit={submit}>
      <div className="co-details">
        <section>
          <h2>Contact details</h2>
          <div className="co-row">
            <label>First name<input name="first_name" autoComplete="given-name" required maxLength="60" pattern=".*\S.*" /></label>
            <label>Last name<input name="last_name" autoComplete="family-name" required maxLength="60" pattern=".*\S.*" /></label>
          </div>
          <div className="co-row">
            <label>Phone number<input name="phone" type="tel" autoComplete="tel" required maxLength="24" pattern="[0-9+\s\-]{7,}" title="Enter a phone number, for example 080 1234 5678" /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength="160" /></label>
          </div>
        </section>
        <section>
          <h2>{pickupAddress ? 'Delivery or pickup' : 'Delivery address'}</h2>
          {pickupAddress && <div className="co-options">
            <label className="co-option"><input type="radio" name="delivery" checked={method === 'delivery'} onChange={() => setMethod('delivery')} /><span><b>Deliver to me</b><small>Anywhere in Nigeria</small></span></label>
            <label className="co-option"><input type="radio" name="delivery" checked={method === 'pickup'} onChange={() => setMethod('pickup')} /><span><b>Store pickup</b><small>{pickupAddress}</small></span></label>
          </div>}
          {method === 'delivery' && <>
            <label>Street address<input name="street" autoComplete="street-address" required maxLength="200" pattern=".*\S.*" placeholder="House number, street and any landmark" /></label>
            <div className="co-row">
              <label>Town or city<input name="city" autoComplete="address-level2" required maxLength="80" pattern=".*\S.*" /></label>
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
          {payments.length ? <div className="co-options">{payments.map((item) => <label className="co-option" key={item.id}><input type="radio" name="payment" checked={payment === item.id} onChange={() => setChosen(item.id)} /><span><b>{item.name}</b><small>{item.text}</small></span></label>)}</div>
            : <p className="co-hint">Online ordering isn’t open yet. Please <a href="mailto:hello@cyluxe.ng">contact us</a> to place an order.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark" disabled={busy || !payment}>{busy ? 'Placing your order…' : <><LockKeyhole size={16} /> {payment === 'interswitch' ? 'Continue to payment' : 'Place order'}</>}</button>
        </section>
      </aside>
    </form>
  </main>;
}

export function OrderPage({ id, orders, paymentConfig, demoMode }) {
  const order = orders.find((item) => item.id === id);
  if (!order) return <main className="co-page"><div className="empty-results"><p>We couldn’t find that order on this device.</p><Link className="button button-dark" to="/shop">Back to the shop</Link></div></main>;
  const bank = paymentConfig?.bank;
  const fee = order.delivery_fee;
  return <main className="co-page co-done">
    <Steps current={3} />
    <h1>Thank you, we have your order</h1>
    <p className="co-lead">Your order number is <b>{order.id}</b>. Keep it in case you need to contact us.</p>
    {order.payment_method === 'bank_transfer' && order.payment_status !== 'paid' && <section className="co-transfer">
      <h2>Transfer {money(order.total)} to finish</h2>
      {bank ? <>
        <dl><div><dt>Bank</dt><dd>{bank.name}</dd></div><div><dt>Account name</dt><dd>{bank.account_name}</dd></div><div><dt>Account number</dt><dd>{bank.account_number}</dd></div><div><dt>Reference</dt><dd>{order.id}</dd></div></dl>
        <p>Please send the exact amount with the reference above. We start preparing your order once we see the payment.</p>
      </> : <p>{demoMode ? 'This is a test order, so no payment is needed. The store’s bank details will appear here.' : 'Contact us for the account details.'}</p>}
    </section>}
    {order.payment_method === 'interswitch' && demoMode && <section className="co-transfer"><h2>Test order</h2><p>No payment was taken. Real customers go to Interswitch to pay.</p></section>}
    <section className="co-recap">
      <ul className="co-items">{(order.items || []).map((item) => <li key={item.id}><span><b>{item.name}</b><small>Quantity {item.quantity}</small></span>{item.unit_price !== undefined && <strong>{money(item.unit_price * item.quantity)}</strong>}</li>)}</ul>
      <Totals subtotal={order.total - (fee || 0)} method={order.delivery_method} fee={fee} />
      {(fee === null || fee === undefined) && <p className="co-hint">We’ll contact you on {order.phone} to confirm the delivery fee.</p>}
    </section>
    <Link className="button button-dark" to="/shop">Back to the shop</Link>
  </main>;
}
