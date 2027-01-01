import React from 'react';
import { categories } from './catalogue';

export const money = (amount) => `₦${Number(amount || 0).toLocaleString('en-NG')}`;
export const api = async (path, options = {}) => {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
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
