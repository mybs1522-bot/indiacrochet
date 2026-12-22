// Creates the Razorpay order. The browser only says whether the kit is wanted; the amount is set here.
import { razorpay, COURSE, KIT, CURRENCY, PRODUCT, json, validEmail } from './_lib/shop.js';

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const kit = b?.kit === true;
  const name = clean(b?.name, 80), email = clean(b?.email, 254).toLowerCase();
  const phone = String(b?.phone ?? '').replace(/\D/g, '').replace(/^(0|91)(?=\d{10}$)/, '');
  if (!name) return json({ error: 'Please enter your name.' }, 400);
  if (!/^[6-9]\d{9}$/.test(phone)) return json({ error: 'Please enter a valid 10-digit mobile number.' }, 400);
  if (!validEmail(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  const notes = { product: PRODUCT, name, email, phone, kit: kit ? '1' : '0' };
  if (kit) {
    const address = clean(b.address, 240), city = clean(b.city, 60), state = clean(b.state, 60), pincode = clean(b.pincode, 6);
    if (address.length < 8 || !city || !state) return json({ error: 'Please fill in the full delivery address for your kit.' }, 400);
    if (!/^[1-9]\d{5}$/.test(pincode)) return json({ error: 'Please enter a valid 6-digit PIN code.' }, 400);
    Object.assign(notes, { address, city, state, pincode });
  }
  try {
    const order = await razorpay('POST', '/orders', { amount: COURSE + (kit ? KIT : 0), currency: CURRENCY, notes });
    return json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (e) {
    console.error('create-order', e.message);
    return json({ error: 'Payment could not be started. Please try again in a moment.' }, 500);
  }
}
