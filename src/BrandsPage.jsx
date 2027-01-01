import React from 'react';
import { brands } from './brands';
import { Link } from './lib';

const sorted = [...brands].sort((a, b) => a.name.localeCompare(b.name, 'en'));
const letters = [...new Set(sorted.map((brand) => brand.slug[0].toUpperCase()))];

export default function BrandsPage() {
  return <main className="brands-page">
    <h1>Shop by brand</h1>
    <div className="brand-index">{letters.map((letter) => <section key={letter}>
      <h2>{letter}</h2>
      <ul>{sorted.filter((brand) => brand.slug[0].toUpperCase() === letter).map((brand) => <li key={brand.slug}><Link to={`/shop?brand=${brand.slug}`}>{brand.name}</Link></li>)}</ul>
    </section>)}</div>
  </main>;
}
