// Shared by the storefront, the admin and the Worker.
export const brandNames = [
  'Love Beauty', 'Salon Maxx', 'Lottabody', 'Adore', 'Crème of Nature', 'BBL Professional', 'Lourich', 'Keroa', 'Hawaiian Silky', 'Aunt Jackie’s',
  'TRESemmé', 'Ultra Set', 'Sonar', 'LAC', 'Delofil', 'Olive Oil', 'Argan Oil', 'Nature’s Field', 'Elan', 'Macadamia Nut', 'Above', 'Colisi',
  'Silicon Mix', 'Motions', 'Cloud Nine Plus', 'OGM', 'Fantasia', 'CHI', 'Got2b', 'Augeas', 'Gorilla', 'Originals', 'Kuura', 'Texture My Way',
  'Mielle', 'MegaGrowth', 'Ebin', 'Argan Darich', 'HTC', 'Oraimo', 'Highmaxx',
];

// Lets "creme" find "Crème" and "jackies" find "Jackie’s".
export const plain = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();

export const brands = brandNames.map((name) => ({ name, slug: plain(name).replace(/[^a-z0-9]+/g, '-') }));
