// Called by the thank-you page: asks Razorpay whether the order is really paid, then shows access.
// Also sends the emails if the webhook has not done it yet.
import { paidOrder, deliverOnce, access, hasKit, json } from './_lib/shop.js';

const mask = e => e.replace(/^(.)(.*)(@.*)$/, (m, a, b, c) => a + '•'.repeat(Math.min(b.length, 6)) + c);

export async function GET(request) {
  try {
    const order = await paidOrder(new URL(request.url).searchParams.get('order_id'));
    if (!order) return json({ ok: false }, 404);
    try { await deliverOnce(order); } catch (e) { console.error('verify delivery', e.message); }
    return json({ ok: true, name: order.notes.name, email: mask(order.notes.email), emailed: Boolean(order.notes.access_emailed), kit: hasKit(order), amount: order.amount, currency: order.currency, ...access() });
  } catch (e) {
    console.error('verify', e.message);
    return json({ ok: false }, 502);
  }
}
