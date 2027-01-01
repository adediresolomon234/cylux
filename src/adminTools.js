import { money } from './lib';

// WhatsApp needs the full international number: 0803... becomes 234803...
export const whatsappLink = (phone, text) => {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^00/, '').replace(/^2340/, '234').replace(/^0/, '234');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

export const orderMessage = (order, stage) => {
  const hello = `Hello ${String(order.customer_name || '').split(' ')[0]}, this is Cyluxe Co. about your order ${order.id}.`;
  return `${hello} ${{
    pending: `We haven’t received your payment of ${money(order.total)} yet. Do you need any help?`,
    processing: `We’ve received your payment of ${money(order.total)} and are preparing your order.`,
    shipped: 'Your order is on its way.',
    delivered: 'Your order has been delivered. Thank you for shopping with us.',
    refund: `Your order has been cancelled and we are refunding your ${money(order.total)}.`,
    cancelled: 'Your order has been cancelled.',
  }[stage]}`;
};

export const downloadCsv = (name, rows) => {
  // A leading =, +, - or @ would run as a formula in Excel, so those cells start with an apostrophe.
  const cell = (value) => `"${String(value ?? '').replace(/^([=+\-@\t\r])/, "'$1").replaceAll('"', '""')}"`;
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Phone photos are several megabytes, so shrink them before they are saved.
export const shrinkPhoto = async (file) => {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('We can’t read that file. Choose a JPG or PNG photo.'); });
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
};
