import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import ProductGrid from './ProductGrid';
import { brands } from './brands';
import { Link, money, shopPath } from './lib';

export default function ProductPage({ id, products, addToCart }) {
  const [quantity, setQuantity] = useState(1);
  const active = products.filter((item) => item.status !== 'archived');
  const product = active.find((item) => item.id === id);
  if (!product) return <main className="product-page"><div className="empty-results"><p>We couldn’t find that product.</p><Link className="button button-dark" to="/shop">See all products</Link></div></main>;

  const brand = brands.find((item) => item.name === product.brand);
  const unpriced = product.price < 1;
  const soldOut = unpriced || product.stock < 1;
  const barcode = product.image.match(/^\/products\/(\d+)\.jpg$/)?.[1];
  const others = active.filter((item) => item.id !== id);
  const related = [...others.filter((item) => item.category === product.category), ...others.filter((item) => item.category !== product.category)].slice(0, 4);
  return <main className="product-page">
    <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to={shopPath(product.category)}>{product.category}</Link></nav>
    <section className="product-main">
      <figure>
        <img src={product.image} alt={product.name} />
        {barcode && <figcaption>Photo: <a href={`https://world.openbeautyfacts.org/product/${barcode}`} target="_blank" rel="noreferrer">Open Beauty Facts</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>, resized</figcaption>}
      </figure>
      <div>
        {brand && <Link className="product-brand" to={`/shop?brand=${brand.slug}`}>{brand.name}</Link>}
        <h1>{product.name}</h1>
        <p className="price">{product.old_price && <s>{money(product.old_price)}</s>}{unpriced ? 'Price coming soon' : money(product.price)}</p>
        <p className="about">{product.description}</p>
        {!unpriced && <p className="stock">{soldOut ? 'Sold out' : product.stock < 5 ? `Only ${product.stock} left` : 'In stock'}</p>}
        <div className="buy-row">
          {!soldOut && <div className="quantity-stepper">
            <button onClick={() => setQuantity(quantity - 1)} disabled={quantity <= 1} aria-label="Remove one"><Minus size={16} /></button>
            <span aria-live="polite">{quantity}</span>
            <button onClick={() => setQuantity(quantity + 1)} disabled={quantity >= Math.min(product.stock, 20)} aria-label="Add one"><Plus size={16} /></button>
          </div>}
          <button className="button button-dark" disabled={soldOut} onClick={() => addToCart(product, quantity)}>{unpriced ? 'Coming soon' : soldOut ? 'Sold out' : 'Add to bag'}</button>
        </div>
        <p className="delivery-note">Delivery across Nigeria, arranged at checkout.</p>
      </div>
    </section>
    {related.length > 0 && <section className="related"><h2>You may also need</h2><ProductGrid products={related} addToCart={addToCart} /></section>}
  </main>;
}
