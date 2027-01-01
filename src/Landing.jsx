import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import ProductGrid from './ProductGrid';
import { brands } from './brands';
import { categories } from './catalogue';
import { Link, shopPath } from './lib';
import './landing.css';

const photo = (id, width) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
const jobs = [
  { label: 'Installing a wig', from: ['Wig Installation Essentials', 'Hair Styling Tools'] },
  { label: 'Making a wig', from: ['Wig Making Essentials', 'Colour Essentials'] },
  { label: 'Colouring', from: ['Colour Essentials', 'Hair Care & Treatment'] },
  { label: 'Everyday styling', from: ['Hair Styling Tools', 'Hair Styling Products', 'Hair Accessories'] },
  { label: 'Caring for my hair', from: ['Hair Care & Treatment', 'Hair Styling Products'] },
];
// Take turns between the categories so every one of them gets a place.
const pick = (products, names) => {
  const groups = names.map((name) => products.filter((product) => product.category === name));
  return [0, 1, 2, 3].flatMap((index) => groups.map((group) => group[index])).filter(Boolean).slice(0, 4);
};

export default function Landing({ products, addToCart, onHelp }) {
  const [job, setJob] = useState(jobs[0]);
  const available = products.filter((product) => product.status !== 'archived' && product.stock > 0);
  const picks = pick(available, job.from);
  return <main className="landing">
    <section className="lp-hero">
      <div className="lp-hero-copy">
        <h1>Everything behind a good hair day.</h1>
        <p>Styling tools, wig essentials, colour and care, delivered to your door anywhere in Nigeria.</p>
        <div className="lp-actions">
          <Link className="button button-dark" to="/shop">Shop all products <ArrowRight size={18} /></Link>
          <Link className="button lp-button-line" to={shopPath('Wig Installation Essentials')}>Shop wig essentials</Link>
        </div>
      </div>
      <img className="lp-hero-image" src={photo(973406, 1400)} srcSet={[700, 1000, 1400, 2000].map((width) => `${photo(973406, width)} ${width}w`).join(', ')} sizes="(max-width: 760px) 100vw, 56vw" fetchPriority="high" alt="Silver hair dryer held up against a pink background" />
    </section>

    <section className="lp-section">
      <h2>Shop by category</h2>
      <div className="lp-tiles">
        {categories.map(({ name, slug, text, image, position }) => <Link className="lp-tile" key={slug} to={shopPath(name)}>
          <img src={image} alt="" loading="lazy" style={{ objectPosition: position }} />
          <b>{name}</b><small>{text}</small>
        </Link>)}
      </div>
    </section>

    <section className="lp-section lp-jobs">
      <h2>What are you working on?</h2>
      <div className="lp-pills" role="group" aria-label="Choose what you are working on">
        {jobs.map((item) => <button key={item.label} aria-pressed={item === job} onClick={() => setJob(item)}>{item.label}</button>)}
      </div>
      <ProductGrid key={job.label} products={picks} addToCart={addToCart} />
    </section>

    <section className="lp-section lp-brands">
      <div className="lp-section-head"><h2>Shop by brand</h2><Link className="text-link" to="/brands">See all {brands.length} brands <ArrowRight size={16} /></Link></div>
      <ul>{brands.slice(0, 15).map((brand) => <li key={brand.slug}><Link to={`/shop?brand=${brand.slug}`}>{brand.name}</Link></li>)}</ul>
    </section>

    <section className="lp-story">
      <img src={photo(33202156, 1200)} alt="Laughing woman with full, natural curls" loading="lazy" />
      <div>
        <h2>Not sure what you need?</h2>
        <p>Tell us about your hair or the wig you’re working on, and our team will help you choose.</p>
        <button className="button button-dark" onClick={onHelp}>Ask our team <ArrowRight size={18} /></button>
      </div>
    </section>
  </main>;
}
