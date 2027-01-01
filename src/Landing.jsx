import React from 'react';
import { ArrowRight } from 'lucide-react';
import ProductGrid from './ProductGrid';
import './landing.css';

const photo = (id, width) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
const srcSet = (id, widths) => widths.map((width) => `${photo(id, width)} ${width}w`).join(', ');

const tiles = [
  { category: 'Wigs', text: 'Ready to wear', image: 12510834, alt: 'Smiling woman with long, straight black hair', position: '50% 12%' },
  { category: 'Bundles', text: 'For your next install', image: 14730876, alt: 'Tied bundles of wavy hair on a pink background', position: '50% 40%' },
  { category: 'Extensions', text: 'Instant length and volume', image: 37165759, alt: 'Laughing woman with very long dark hair', position: '50% 42%' },
  { category: 'Care', text: 'Keep it soft and healthy', image: 7670764, alt: 'White hair care bottles on a neutral background', position: '50% 50%' },
];

export default function Landing({ products, addToCart, openShop, openCategory, onHelp }) {
  const featured = products.filter((product) => product.status !== 'archived' && product.stock > 0).slice(0, 4);
  return <main className="landing">
    <section className="lp-hero">
      <div className="lp-hero-copy">
        <h1>Good hair days, on your terms.</h1>
        <p>Wigs, bundles, extensions and everyday hair care, delivered to your door anywhere in Nigeria.</p>
        <div className="lp-actions">
          <button className="button button-dark" onClick={openShop}>Shop all hair <ArrowRight size={18} /></button>
          <button className="button lp-button-line" onClick={() => openCategory('Wigs')}>Shop wigs</button>
        </div>
      </div>
      <img className="lp-hero-image" src={photo(33202156, 1200)} srcSet={srcSet(33202156, [600, 900, 1200, 1800])} sizes="(max-width: 760px) 100vw, 56vw" fetchPriority="high" alt="Laughing woman with full, natural curls" />
    </section>

    <section className="lp-facts" aria-label="Good to know">
      <p><b>Free delivery</b> on orders over ₦100,000</p>
      <p><b>Delivery across Nigeria,</b> straight to your door</p>
      <p><b>Not sure what to pick?</b> <button onClick={onHelp}>Ask our team</button></p>
    </section>

    <section className="lp-section">
      <h2>Shop by category</h2>
      <div className="lp-tiles">
        {tiles.map(({ category, text, image, alt, position }) => <button className="lp-tile" key={category} onClick={() => openCategory(category)}>
          <img src={photo(image, 700)} alt={alt} loading="lazy" style={{ objectPosition: position }} />
          <span><b>{category}</b><small>{text}</small></span>
          <ArrowRight size={18} />
        </button>)}
      </div>
    </section>

    {featured.length > 0 && <section className="lp-section lp-featured">
      <div className="lp-section-head"><h2>Featured</h2><button className="text-link" onClick={openShop}>View all products <ArrowRight size={16} /></button></div>
      <ProductGrid products={featured} addToCart={addToCart} />
    </section>}

    <section className="lp-story">
      <img src={photo(31729232, 1200)} alt="Woman laughing, with soft shoulder-length waves" loading="lazy" />
      <div>
        <h2>It should feel like you.</h2>
        <p>The best hair isn’t about changing who you are. It’s about making more room to be yourself. That’s why every texture and every formula gets a lot of love before it gets to you.</p>
        <button className="button lp-button-light" onClick={openShop}>Find your new look <ArrowRight size={18} /></button>
      </div>
    </section>
  </main>;
}
