import React from 'react';
import { Plus, Search } from 'lucide-react';
import { Link, money } from './lib';

export default function ProductGrid({ products, addToCart }) {
  return <div className="product-grid">
    {products.map((product, index) => <article className="product-card" key={product.id} style={{ '--delay': `${Math.min(index, 7) * 55}ms` }}>
      <div className="product-image-wrap">
        <Link className="product-image-link" to={`/product/${product.id}`} tabIndex={-1} aria-hidden="true"><img src={product.image} alt="" loading="lazy" /></Link>
        {product.old_price && <span className="product-tag">Sale</span>}
        {product.price > 0 && <button className="quick-add" disabled={product.stock < 1} aria-label={product.stock < 1 ? `${product.name} is sold out` : `Add ${product.name} to bag`} onClick={() => addToCart(product)}>{product.stock < 1 ? 'Sold out' : <>Add to bag <Plus size={16} /></>}</button>}
      </div>
      <div className="product-title-row">{product.brand && <p className="product-brand">{product.brand}</p>}<h3><Link to={`/product/${product.id}`}>{product.name}</Link></h3><span className="product-price">{product.old_price && <s>{money(product.old_price)}</s>} {product.price < 1 ? 'Price coming soon' : money(product.price)}</span></div>
    </article>)}
    {!products.length && <div className="empty-results"><Search size={22} /><p>Nothing here yet.</p><Link className="button button-dark" to="/shop">See all products</Link></div>}
  </div>;
}
