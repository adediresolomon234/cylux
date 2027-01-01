// Every way to pay is offered inside Paystack's window, in this order. OPay is one of the banks in "bank".
// Paystack leaves out any channel the store hasn't got, so QR and Apple Pay show once they are switched on.
const channels = ['card', 'bank', 'bank_transfer', 'ussd', 'payattitude', 'qr', 'apple_pay'];

let loading;
const loadPaystack = () => {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.onload = resolve;
    script.onerror = () => { loading = undefined; script.remove(); reject(new Error('blocked')); };
    document.head.append(script);
  });
  return loading;
};

const notOpened = (message) => Object.assign(new Error(message), { opened: false });

// Resolves with the payment reference, or '' if the customer closes the window.
export async function payWithPaystack({ key, order, getReference }) {
  try { await loadPaystack(); }
  catch { throw notOpened('We couldn’t open Paystack. Check your connection and try again.'); }
  let reference;
  try { reference = await getReference(); }
  catch (error) { throw notOpened(error.message); }
  return new Promise((resolve, reject) => {
    new window.PaystackPop().newTransaction({
      key,
      email: order.email,
      amount: order.total * 100,
      currency: 'NGN',
      reference,
      channels,
      onSuccess: () => resolve(reference),
      onCancel: () => resolve(''),
      onError: (error) => reject(notOpened(error?.message || 'Paystack couldn’t start this payment. Please try again.')),
    });
  });
}
