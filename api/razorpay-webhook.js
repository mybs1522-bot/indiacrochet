// Razorpay webhook: sends the emails as soon as a payment succeeds, even if the buyer closes the tab.
// Razorpay Dashboard → Account & Settings → Webhooks → https://YOUR-SITE/api/razorpay-webhook, event order.paid.
import { paidOrder, deliverOnce, validWebhook } from './_lib/shop.js';

export async function POST(request) {
  const raw = await request.text();
  if (!validWebhook(raw, request.headers.get('x-razorpay-signature'))) return new Response('Bad signature', { status: 400 });
  const event = JSON.parse(raw);
  if (event.event !== 'order.paid') return new Response('ignored');
  try {
    const order = await paidOrder(event.payload?.order?.entity?.id);   // fresh copy, so the "already emailed" flags are current
    if (order) await deliverOnce(order);
  } catch (e) {
    console.error('webhook', e.message);
    return new Response('Retry', { status: 500 });   // 500 → Razorpay retries
  }
  return new Response('ok');
}
