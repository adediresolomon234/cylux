import React from 'react';
import { Plus, Search } from 'lucide-react';
import { money } from './lib';

export default function ProductGrid({ products, addToCart, onReset }) {
  return <div className="product-grid">
    {products.map((product, index) => <article className="product-card" key={product.id} style={{ '--delay': `${index * 55}ms` }}>
      <div className="product-image-wrap">
        <img src={product.image} alt={product.name} loading="lazy" />
        {product.old_price && <span className="product-tag">Sale</span>}
        <button className="quick-add" disabled={product.stock < 1} aria-label={product.stock < 1 ? `${product.name} is sold out` : `Add ${product.name} to bag`} onClick={() => addToCart(product)}>{product.stock < 1 ? 'Sold out' : <>Add to bag <Plus size={16} /></>}</button>
      </div>
      <div className="product-title-row"><h3>{product.name}</h3><span className="product-price">{product.old_price && <s>{money(product.old_price)}</s>} {money(product.price)}</span></div>
      <p className="product-description">{product.description}</p>
    </article>)}
    {!products.length && <div className="empty-results"><Search size={22} /><p>No hair found for that search.</p><button onClick={onReset}>Show me everything</button></div>}
  </div>;
}
