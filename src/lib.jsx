import React from 'react';
import { categories } from './catalogue';

// The store’s contact details, shown across the site.
export const storeEmail = 'hello.cyluxeco@gmail.com';
export const storePhone = '+2349122812326';
export const storePhoneText = '+234 912 281 2326';
export const storeWhatsapp = `https://wa.me/${storePhone.slice(1)}`;

export const money = (amount) => `₦${Number(amount || 0).toLocaleString('en-NG')}`;
export const api = async (path, options = {}) => {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
};

// The app re-reads the URL on popstate, so links, search and the back button share one path.
export const navigate = (path) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' });
};
export const shopPath = (name) => `/shop?category=${categories.find((category) => category.name === name)?.slug || ''}`;
export function Link({ to, onClick, ...props }) {
  return <a href={to} {...props} onClick={(event) => {
    onClick?.(event);
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }} />;
}

// The database saves times as "YYYY-MM-DD HH:MM:SS" in UTC.
export const orderDate = (value) => new Date(/^\d{4}-\d\d-\d\d \d/.test(value || '') ? `${value.replace(' ', 'T')}Z` : value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
// What a customer reads about where their order is.
export const orderLabel = (order) => {
  const paid = order.payment_status === 'paid';
  if (order.order_status === 'cancelled') return !paid ? 'Cancelled' : order.refunded_at ? 'Cancelled and refunded' : 'Cancelled, refund due';
  if (order.cancel_request === 'requested') return 'Cancellation requested';
  return order.order_status === 'delivered' ? 'Delivered' : order.order_status === 'shipped' ? 'On its way' : paid ? 'Being prepared' : 'Waiting for payment';
};
