import React, { useState } from 'react';
import { LogOut, Package, Settings, UserRound } from 'lucide-react';
import { api, Link, money, navigate, orderDate, orderLabel, storeEmail } from './lib';
import './checkout.css';
import './account.css';

function useForm(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setError('');
    try { await action(Object.fromEntries(new FormData(form)), form); }
    catch (problem) { setError(problem.message); }
    setBusy(false);
  };
  return { busy, error: error && <p className="form-error" role="alert">{error}</p>, onSubmit };
}
const post = (path, body, method = 'POST') => api(path, { method, body: JSON.stringify(body) });
const nameInput = { name: 'name', autoComplete: 'name', required: true, maxLength: 121, pattern: '.*\\S.*' };
const phoneInput = { name: 'phone', type: 'tel', autoComplete: 'tel', required: true, maxLength: 24, pattern: '[0-9+\\s\\-]{7,}', title: 'Enter a phone number, for example 080 1234 5678' };
const newPassword = { name: 'password', type: 'password', autoComplete: 'new-password', required: true, minLength: 8, maxLength: 200 };

export function AccountPage({ account, onSignedIn, ...props }) {
  if (!account.ready) return <main className="co-page ac-page" aria-busy="true"><h1>Your account</h1></main>;
  if (!account.customer) return <SignIn onSignedIn={onSignedIn} />;
  return <Dashboard {...account} {...props} />;
}

function SignIn({ onSignedIn }) {
  const params = new URLSearchParams(window.location.search);
  const [creating, setCreating] = useState(params.has('new'));
  const [forgot, setForgot] = useState(false);
  const form = useForm(async (data) => {
    await onSignedIn(await post(creating ? 'account/register' : 'account/login', data));
    if (params.get('next') === 'checkout') navigate('/checkout');
  });
  return <main className="co-page ac-narrow">
    <h1>{creating ? 'Create your account' : 'Sign in'}</h1>
    <p className="co-lead">{creating ? 'See all your orders in one place, follow them and cancel if you need to.' : 'See your orders, follow them or cancel one.'}</p>
    <form className="co-details ac-form" onSubmit={form.onSubmit} key={creating ? 'new' : 'old'}>
      {creating && <><label>Full name<input {...nameInput} /></label><label>Phone number<input {...phoneInput} /></label></>}
      <label>Email address<input name="email" type="email" autoComplete="email" required maxLength="160" /></label>
      <label>Password{creating && <small>At least 8 characters</small>}<input {...(creating ? newPassword : { name: 'password', type: 'password', autoComplete: 'current-password', required: true })} /></label>
      {form.error}
      <button className="button button-dark" disabled={form.busy}>{form.busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
    </form>
    <div className="ac-links">
      <button className="text-link" onClick={() => { setCreating(!creating); setForgot(false); }}>{creating ? 'I already have an account' : 'Create an account'}</button>
      {!creating && <button className="text-link" onClick={() => setForgot(true)}>Forgot your password?</button>}
      <Link className="text-link" to="/track">Track an order without an account</Link>
    </div>
    {forgot && <p className="co-hint ac-note" role="status">Email <a href={`mailto:${storeEmail}?subject=Password%20help`}>{storeEmail}</a> with the email address on your account. We’ll send a link for a new password to the phone number on your account.</p>}
  </main>;
}

const SECTIONS = [
  { id: 'profile', path: '/account', label: 'Profile', icon: UserRound },
  { id: 'orders', path: '/account/orders', label: 'Orders', icon: Package },
  { id: 'settings', path: '/account/settings', label: 'Settings', icon: Settings },
];

// One page with a menu. An open order is passed in as children and shows inside Orders.
function Dashboard({ customer, orders, section, onSignOut, onCustomer, trackOrder, notify, children }) {
  return <main className="co-page ac-page">
    <h1>Hello, {customer.name.split(' ')[0]}</h1>
    <div className="ac-layout">
      <nav className="ac-nav" aria-label="Your account">
        {SECTIONS.map(({ id, path, label, icon: Icon }) => <Link key={id} to={path} aria-current={section === id ? 'page' : undefined}><Icon size={18} />{label}</Link>)}
        <button onClick={onSignOut}><LogOut size={18} />Log out</button>
      </nav>
      <div className="ac-panel">
        {children || (section === 'orders' ? <Orders orders={orders} trackOrder={trackOrder} /> : section === 'settings' ? <Password notify={notify} /> : <Profile customer={customer} onCustomer={onCustomer} notify={notify} />)}
      </div>
    </div>
  </main>;
}

function Profile({ customer, onCustomer, notify }) {
  const form = useForm(async (data) => { onCustomer((await post('account', data, 'PUT')).customer); notify('Your details are saved'); });
  return <section><h2>Profile</h2><form className="co-details ac-form" onSubmit={form.onSubmit}>
    <label>Full name<input {...nameInput} defaultValue={customer.name} /></label>
    <label>Phone number<input {...phoneInput} defaultValue={customer.phone} /></label>
    <label>Email address<small>You sign in with this, so it can’t be changed here</small><input value={customer.email} readOnly /></label>
    {form.error}<button className="button button-dark" disabled={form.busy}>{form.busy ? 'Saving…' : 'Save details'}</button>
  </form></section>;
}

function Password({ notify }) {
  const form = useForm(async (data, element) => { await post('account/password', data, 'PUT'); element.reset(); notify('Your password is changed'); });
  return <section><h2>Change password</h2><p className="co-hint">This logs you out on your other devices.</p><form className="co-details ac-form" onSubmit={form.onSubmit}>
    <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
    <label>New password<small>At least 8 characters</small><input {...newPassword} /></label>
    {form.error}<button className="button button-dark" disabled={form.busy}>{form.busy ? 'Saving…' : 'Change password'}</button>
  </form></section>;
}

function Orders({ orders, trackOrder }) {
  return <>
    <section>
      <h2>Orders</h2>
      {orders.length ? <ul className="ac-orders">{orders.map((order) => <li key={order.id}><Link to={`/order/${order.id}`}>
        <span className="ac-photos">{order.items.slice(0, 3).map((item) => item.image && <img key={item.id} src={item.image} alt="" />)}</span>
        <span className="ac-order-text"><b>{order.items.map((item) => item.name).filter(Boolean).join(', ') || 'Order'}</b><small>{order.id} · {orderDate(order.created_at)} · {money(order.total)}</small></span>
        <span className="ac-order-state"><b>{orderLabel(order)}</b><small>{order.order_status === 'cancelled' ? 'View order' : 'Track order'}</small></span>
      </Link></li>)}</ul> : <div className="ac-empty"><p>You have no orders yet.</p><Link className="button button-dark" to="/shop">Start shopping</Link></div>}
    </section>
    <section className="ac-find">
      <h2>Track another order</h2>
      <p className="co-hint">Ordered without signing in? Find it here and we’ll add it to your account.</p>
      <TrackForm trackOrder={trackOrder} />
    </section>
  </>;
}

function TrackForm({ trackOrder }) {
  const params = new URLSearchParams(window.location.search);
  const form = useForm(async (data) => { const order = await trackOrder(data); navigate(`/order/${order.id}`); });
  return <form className="co-details ac-form" onSubmit={form.onSubmit}>
    <label>Order number<input name="id" required maxLength="20" placeholder="CY-1234ABCD" autoCapitalize="characters" autoComplete="off" defaultValue={params.get('id') || ''} /></label>
    <label>Email address or phone number<small>The one you used for the order</small><input name="contact" required maxLength="160" /></label>
    {form.error}
    <button className="button button-dark" disabled={form.busy}>{form.busy ? 'Looking…' : 'Track order'}</button>
  </form>;
}

export function TrackPage({ trackOrder }) {
  return <main className="co-page ac-narrow">
    <h1>Track your order</h1>
    <p className="co-lead">See where your order is, or cancel it.</p>
    <TrackForm trackOrder={trackOrder} />
  </main>;
}

export function ResetPage({ onSignedIn, notify }) {
  const token = window.location.hash.slice(1);
  const form = useForm(async ({ password }) => { await onSignedIn(await post('account/reset', { token, password })); notify('Your new password is saved'); navigate('/account'); });
  return <main className="co-page ac-narrow">
    <h1>Choose a new password</h1>
    <form className="co-details ac-form" onSubmit={form.onSubmit}>
      <label>New password<small>At least 8 characters</small><input {...newPassword} /></label>
      {form.error}
      <button className="button button-dark" disabled={form.busy}>{form.busy ? 'Saving…' : 'Save and sign in'}</button>
    </form>
  </main>;
}
